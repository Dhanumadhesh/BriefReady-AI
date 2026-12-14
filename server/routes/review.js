import { Router } from "express";
import { AppError } from "../utils/AppError.js";
import { syncTrace } from "../services/trace.js";
import { ownerAction, clientAction, ownerView, clientView, emptyCollab, linkState, hashToken } from "../services/collab.js";
import { newRequirements, ownerEvent, clientEvent } from "../services/activity.js";
import { createRequest, clientDecide, clientScope, emptyScope } from "../services/scope.js";
import { rateLimit } from "../middleware/rateLimit.js";

// Serialises read-modify-write per project so two messages cannot overwrite each other.
// In-process only: a multi-instance deployment would need a database-level guard.
const queues = new Map();
export function locked(id, work) {
  const run = (queues.get(id) ?? Promise.resolve()).then(work);
  const tail = run.catch(() => {}).then(() => queues.get(id) === tail && queues.delete(id));
  queues.set(id, tail);
  return run;
}

const load = (Project, id) => Project.findById(id).catch((err) => {
  if (err?.name === "CastError") return null;
  throw err;
});
const save = (Project, id, fields) => Project.findByIdAndUpdate(id, { $set: fields }, { new: true });
const handle = (fn) => (req, res, next) => fn(req, res).catch(next);

export function createReviewRouter({ Project, requireAuth, log }) {
  const router = Router();

  const owner = handle((req, res) => locked(req.params.id, async () => {
    const doc = await load(Project, req.params.id);
    if (!doc) throw new AppError(404, "Project not found.");
    if (String(doc.userId) !== String(req.user.id)) throw new AppError(403, "You do not have permission to access this project.");
    const user = { name: req.user.name || "Freelancer" };
    const trace = syncTrace(doc, user);
    const collab = structuredClone(doc.collab ?? emptyCollab());
    const token = req.method === "POST" ? ownerAction(doc, trace, collab, req.body ?? {}, user) : undefined;
    const added = newRequirements(doc.trace, trace);
    await save(Project, req.params.id, { trace, collab });
    if (added) await log(doc, user, added);
    if (req.method === "POST") await log(doc, user, ownerEvent(req.body, collab));
    res.json({ ...ownerView(doc, trace, collab), token });
  }));
  router.route("/projects/:id/collab").all(requireAuth).get(owner).post(owner);

  // Public: the token is the only credential. It travels in a header so it stays out of URL logs.
  const client = handle((req, res) => {
    const token = String(req.get("X-Review-Token") ?? "");
    const id = token.split(".")[0];
    const invalid = () => { throw new AppError(404, "This review link is not valid."); };
    if (!/^[a-f0-9]{24}$/i.test(id) || token.length > 120) invalid();
    return locked(id, async () => {
      const doc = await load(Project, id);
      const hash = hashToken(token);
      const collab = structuredClone(doc?.collab ?? emptyCollab());
      const link = collab.links.find((l) => l.hash === hash) ?? invalid();
      if (linkState(link) !== "Active") throw new AppError(410, `This review link has ${linkState(link) === "Revoked" ? "been revoked" : "expired"}.`);
      const trace = syncTrace(doc, { name: "System" });
      const scope = structuredClone(doc.scope ?? emptyScope());
      const view = () => ({ ...clientView(doc, trace, collab, link), scope: clientScope(scope, link) });
      const body = req.body ?? {};
      if (req.method === "POST" && (body.action === "requestChange" || body.action === "decideChange")) {
        const name = String(body.name ?? "").trim().slice(0, 80);
        if (!name) throw new AppError(400, "Enter your name.");
        let request;
        if (body.action === "requestChange") {
          if (body.kind !== "add" && !link.reqIds.includes(body.reqId)) throw new AppError(404, "That requirement is not part of this review.");
          if (scope.requests.filter((r) => r.fromLink === link.id && r.status === "Pending").length >= 20) throw new AppError(400, "Too many pending requests.");
          request = createRequest(doc, trace, scope, body, { name, role: "client", linkId: link.id });
        } else {
          request = clientDecide(scope, link, body);
        }
        await save(Project, id, { scope });
        const action = body.action === "requestChange" ? "Change request created" : `Client ${body.approve ? "approved" : "rejected"} change request`;
        await log(doc, { name, role: "client" }, { type: "scope", action, detail: request.id, reqId: request.reqId ?? "", reason: body.action === "requestChange" ? request.reason : request.clientDecision.comment });
        return res.json(view());
      }
      if (req.method === "POST") {
        clientAction(doc, trace, collab, link, req.body ?? {});
        await save(Project, id, { collab }); // clients never write requirement data
        const version = collab.items[req.body.reqId].shared.version;
        await log(doc, { name: String(req.body.name).trim().slice(0, 80), role: "client" }, clientEvent(req.body, version));
      }
      res.json(view());
    });
  });
  router.route("/review").all(rateLimit({ max: Number(process.env.REVIEW_RATE_LIMIT_PER_MIN) || 30 })).get(client).post(client);

  return router;
}
