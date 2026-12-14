import { Router } from "express";
import { AppError } from "../utils/AppError.js";

// Read and append only: there is deliberately no way to edit or delete a record.
export function createActivityRouter({ Project, Activity, requireAuth, log }) {
  const router = Router();
  const handle = (fn) => (req, res, next) => fn(req, res).catch(next);

  const owned = async (req) => {
    const doc = await Project.findById(req.params.id).catch((err) => {
      if (err?.name === "CastError") return null;
      throw err;
    });
    if (!doc) throw new AppError(404, "Project not found.");
    if (String(doc.userId) !== String(req.user.id)) throw new AppError(403, "You do not have permission to access this project.");
    return doc;
  };
  const list = async (query) => (await Activity.find(query).sort({ at: -1 }).limit(500)).reverse().map((a) => ({
    id: String(a._id), projectTitle: a.projectTitle, actor: a.actor, role: a.role, type: a.type,
    action: a.action, detail: a.detail, reqId: a.reqId, reason: a.reason, at: a.at,
  }));

  router.get("/activity", requireAuth, handle(async (req, res) => res.json({ activities: await list({ userId: req.user.id }) })));

  router.get("/projects/:id/activity", requireAuth, handle(async (req, res) => {
    await owned(req);
    res.json({ activities: await list({ userId: req.user.id, projectId: req.params.id }) });
  }));

  router.post("/projects/:id/activity", requireAuth, handle(async (req, res) => {
    const doc = await owned(req);
    const { decision, reason, reqId = "" } = req.body ?? {};
    const valid = (v, max) => typeof v === "string" && v.trim() && v.trim().length <= max;
    if (!valid(decision, 200) || !valid(reason, 2000)) throw new AppError(400, "A decision and its reason are required.");
    if (reqId && !doc.trace?.reqs?.some((r) => r.id === reqId)) throw new AppError(400, "Unknown requirement.");
    await log(doc, { name: req.user.name }, { type: "decision", action: decision.trim(), reason: reason.trim(), reqId });
    res.status(201).json({ activities: await list({ userId: req.user.id, projectId: req.params.id }) });
  }));

  return router;
}
