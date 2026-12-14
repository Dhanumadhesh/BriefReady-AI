import { Router } from "express";
import { AppError } from "../utils/AppError.js";
import { syncTrace, applyAction } from "../services/trace.js";
import { detectRisks, analyzeImpact, assessChange } from "../services/risk.js";
import { newRequirements, traceChanges } from "../services/activity.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { locked } from "./review.js";
import { freeze, createRequest, sendToClient, decide, ownerScope, emptyScope } from "../services/scope.js";

export function createChangesRouter({ Project, requireAuth, log }) {
  const router = Router();
  const text = (v, max) => (typeof v === "string" && v.trim().length <= max ? v.trim() : "");
  const save = (id, fields) => Project.findByIdAndUpdate(id, { $set: fields }, { new: true });

  const load = async (req) => {
    const doc = await Project.findById(req.params.id).catch((err) => {
      if (err?.name === "CastError") return null;
      throw err;
    });
    if (!doc) throw new AppError(404, "Project not found.");
    if (String(doc.userId) !== String(req.user.id)) throw new AppError(403, "You do not have permission to access this project.");
    return doc;
  };

  const run = async (req, res) => {
    const user = { name: req.user.name || "Freelancer" };
    const body = req.body ?? {};
    let ai;
    // The AI call is slow, so it happens before taking the write lock.
    if (req.method === "POST" && body.action === "assess") {
      const doc = await load(req);
      const change = doc.changes?.find((c) => c.id === body.changeId);
      if (!change || change.status !== "Proposed") throw new AppError(404, "Open change not found.");
      ai = await assessChange(doc, change);
    }

    return locked(req.params.id, async () => {
      const doc = await load(req);
      const trace = syncTrace(doc, user);
      const changes = structuredClone([...(doc.changes ?? [])]); // a Mongoose array cannot be cloned directly
      const events = [];
      const added = newRequirements(doc.trace, trace);
      if (added) events.push(added);

      if (req.method === "POST" && body.action === "propose") {
        const r = trace.reqs.find((x) => x.id === body.reqId);
        const proposed = { title: text(body.title, 600), description: text(body.description, 2000) };
        const reason = text(body.reason, 2000);
        if (!r) throw new AppError(404, "Requirement not found.");
        if (!proposed.title || !proposed.description || !reason) throw new AppError(400, "Title, description and reason are required.");
        if (proposed.title === r.title && proposed.description === r.description) throw new AppError(400, "The proposal does not change anything.");
        if (changes.length >= 200) throw new AppError(400, "This project has reached its change limit.");
        const change = {
          id: `CHG-${String(changes.length + 1).padStart(3, "0")}`, reqId: r.id,
          original: { title: r.title, description: r.description }, proposed, reason,
          status: "Proposed", createdBy: user.name, createdAt: Date.now(), ai: null,
          impact: analyzeImpact(doc, trace, doc.collab, r, proposed),
        };
        changes.push(change);
        events.push({ type: "requirement", action: "Change proposed", reqId: r.id, detail: change.id, reason });
      } else if (req.method === "POST") {
        const change = changes.find((c) => c.id === body.changeId);
        if (!change || change.status !== "Proposed") throw new AppError(404, "Open change not found.");
        if (body.action === "assess") {
          change.ai = ai;
          events.push({ type: "requirement", action: "AI change assessment generated", reqId: change.reqId, detail: change.id });
        } else if (body.action === "accept" || body.action === "reject") {
          const reason = text(body.reason, 2000);
          if (!reason) throw new AppError(400, "Give a reason for the decision.");
          const accepted = body.action === "accept";
          if (accepted) {
            const r = trace.reqs.find((x) => x.id === change.reqId);
            if (r.title !== change.original.title || r.description !== change.original.description) {
              throw new AppError(409, "The requirement changed after this proposal. Reject it and propose again.");
            }
            const old = structuredClone(r);
            const edit = { action: "edit", reqId: r.id, ...change.proposed, status: r.status, summary: `Accepted change ${change.id}` };
            applyAction(trace, edit, user);
            events.push(...traceChanges(old, r, edit));
          }
          Object.assign(change, { status: accepted ? "Accepted" : "Rejected", decidedBy: user.name, decidedAt: Date.now(), decisionReason: reason });
          events.push({ type: "decision", action: `Change ${accepted ? "accepted" : "rejected"}`, reqId: change.reqId, detail: change.id, reason });
        } else {
          throw new AppError(400, "Unknown action.");
        }
      }

      await save(req.params.id, { trace, changes });
      for (const entry of events) await log(doc, user, entry);
      res.json({
        changes,
        risks: detectRisks(doc, trace, doc.collab),
        requirements: trace.reqs.map(({ id, title, description }) => ({ id, title, description })),
      });
    });
  };
  const handle = (req, res, next) => run(req, res).catch(next);

  const scopeRoute = (req, res, next) => locked(req.params.id, async () => {
    const doc = await load(req);
    const user = { name: req.user.name || "Freelancer" };
    const trace = syncTrace(doc, user);
    const scope = structuredClone(doc.scope ?? emptyScope());
    const body = req.body ?? {};
    const events = [];
    const added = newRequirements(doc.trace, trace);
    if (added) events.push(added);
    if (req.method === "POST") {
      const event = (action, detail, extra) => events.push({ type: "scope", action, detail, ...extra });
      if (body.action === "freeze") {
        freeze(doc, trace, scope, body.reqIds, user, Date.now(), doc.collab);
        event("Scope frozen", `Version 1: ${scope.versions[0].requirements.map((r) => r.id).join(", ")}`);
      } else if (body.action === "request") {
        const r = createRequest(doc, trace, scope, body, { ...user, role: "freelancer" });
        event("Change request created", r.id, { reqId: r.reqId ?? "", reason: r.reason });
      } else if (body.action === "sendToClient") {
        const r = sendToClient(scope, doc.collab, body);
        event("Change request sent for client approval", r.id, { reqId: r.reqId ?? "" });
      } else if (body.action === "approve" || body.action === "reject") {
        const { request, version } = decide(doc, trace, scope, body, user);
        const extra = { reqId: request.reqId ?? "", reason: request.decisionReason };
        event(`Change request ${request.status.toLowerCase()}`, request.id, extra);
        if (version) event("New scope baseline created", `Version ${version.v} from ${request.id}`, { reqId: request.reqId });
      } else {
        throw new AppError(400, "Unknown action.");
      }
    }
    await save(req.params.id, { trace, scope });
    for (const entry of events) await log(doc, user, entry);
    res.json(ownerScope(doc, trace, scope, doc.collab));
  }).catch(next);
  router.route("/projects/:id/scope").all(requireAuth).get(scopeRoute).post(scopeRoute);

  const aiLimit = rateLimit({ max: Number(process.env.RATE_LIMIT_PER_MIN) || 20 });
  router.route("/projects/:id/changes")
    .all(requireAuth)
    .get(handle)
    .post((req, res, next) => (req.body?.action === "assess" ? aiLimit(req, res, next) : next()), handle);
  return router;
}
