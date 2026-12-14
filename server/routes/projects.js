import { Router } from "express";
import { AppError } from "../utils/AppError.js";
import { syncTrace, applyAction } from "../services/trace.js";
import { projectChanges, newRequirements, traceChanges } from "../services/activity.js";
import { locked } from "./review.js";
import { toClientProject } from "../models/Project.js";

const REQUIRED_ANALYSIS_ARRAYS = [
  "confirmed",
  "unclear",
  "missing",
  "vague_terms",
  "clarification_questions",
];

function isValidProjectPayload(body) {
  const a = body?.analysis;
  return Boolean(
    body &&
      typeof body.requestText === "string" &&
      body.requestText.trim().length > 0 &&
      body.requestText.length <= 8000 &&
      a &&
      typeof a === "object" &&
      REQUIRED_ANALYSIS_ARRAYS.every((k) => Array.isArray(a[k])) &&
      body.brief &&
      typeof body.brief === "object"
  );
}

function cleanTitle(title) {
  if (typeof title !== "string") return undefined;
  const trimmed = title.trim().slice(0, 120);
  return trimmed || undefined;
}

function buildProjectFields(body) {
  return {
    ...(typeof body.clientId === "string" && body.clientId.trim()
      ? { clientId: body.clientId.trim().slice(0, 100) }
      : {}),
    title: cleanTitle(body.title),
    requestText: body.requestText,
    analysis: body.analysis,
    meta: body.meta && typeof body.meta === "object" ? body.meta : {},
    brief: body.brief,
    checklist: Array.isArray(body.checklist) ? body.checklist.slice(0, 100) : [],
    answeredQuestions: Array.isArray(body.answeredQuestions)
      ? body.answeredQuestions.filter((n) => Number.isInteger(n) && n >= 0)
      : [],
    contradictions: body.contradictions ?? null,
    acceptance: body.acceptance ?? null,
  };
}

async function findOwnedProject(Project, id, userId) {
  let doc;
  try {
    doc = await Project.findById(id);
  } catch (err) {
    if (err?.name === "CastError") {
      throw new AppError(404, "Project not found.");
    }
    throw err;
  }

  if (!doc) {
    throw new AppError(404, "Project not found.");
  }
  if (String(doc.userId) !== String(userId)) {
    throw new AppError(403, "You do not have permission to access this project.");
  }
  return doc;
}

export function createProjectsRouter({ Project, requireAuth, log }) {
  const router = Router();
  const author = (req) => ({ name: req.user.name || req.user.email || String(req.user.id) });

  // New projects get requirement IDs immediately, so creation is recorded when it happens.
  const createProject = async (req, fields, action) => {
    const trace = syncTrace(fields, author(req));
    const doc = await Project.create({ userId: req.user.id, ...fields, trace });
    await log(doc, author(req), { type: "project", action });
    const added = newRequirements(null, trace);
    if (added) await log(doc, author(req), added);
    return doc;
  };
  router.use("/projects", requireAuth);

  router.get("/projects", async (req, res, next) => {
    try {
      const docs = await Project.find({ userId: req.user.id }).sort({ updatedAt: -1 }).limit(100);
      res.json({ projects: docs.map(toClientProject) });
    } catch (err) {
      next(err);
    }
  });

  router.post("/projects", async (req, res, next) => {
    try {
      if (!isValidProjectPayload(req.body)) {
        throw new AppError(400, "Invalid project data.");
      }

      const doc = await createProject(req, buildProjectFields(req.body), "Project created");
      res.status(201).json({ project: toClientProject(doc) });
    } catch (err) {
      next(err);
    }
  });

  router.post("/projects/import", async (req, res, next) => {
    try {
      const items = req.body?.projects;
      if (!Array.isArray(items)) {
        throw new AppError(400, "Please provide an array of projects to import.");
      }

      const validItems = items.slice(0, 50).filter(isValidProjectPayload);
      const existingDocs = await Project.find({ userId: req.user.id }).sort({ updatedAt: -1 }).limit(100);
      const existingClientIds = new Set(existingDocs.map((d) => d.clientId).filter(Boolean));

      let importedCount = 0;
      for (const item of validItems) {
        const clientId = typeof item.id === "string" && item.id.trim() ? item.id.trim().slice(0, 100) : undefined;
        if (clientId && existingClientIds.has(clientId)) continue;

        await createProject(req, buildProjectFields({ ...item, clientId }), "Project imported");
        if (clientId) existingClientIds.add(clientId);
        importedCount += 1;
      }

      const allDocs = await Project.find({ userId: req.user.id }).sort({ updatedAt: -1 }).limit(100);
      res.json({ importedCount, projects: allDocs.map(toClientProject) });
    } catch (err) {
      next(err);
    }
  });

  router.get("/projects/:id", async (req, res, next) => {
    try {
      const doc = await findOwnedProject(Project, req.params.id, req.user.id);
      res.json({ project: toClientProject(doc) });
    } catch (err) {
      next(err);
    }
  });

  router.patch("/projects/:id", async (req, res, next) => {
    try {
      const before = await findOwnedProject(Project, req.params.id, req.user.id);
      const snapshot = structuredClone(typeof before.toObject === "function" ? before.toObject() : before);

      const body = req.body ?? {};
      const updates = {};

      if (body.title !== undefined) {
        updates.title = cleanTitle(body.title) ?? "";
      }
      if (body.brief !== undefined) {
        if (!body.brief || typeof body.brief !== "object" || Array.isArray(body.brief)) {
          throw new AppError(400, "Invalid project brief payload.");
        }
        updates.brief = body.brief;
      }
      if (body.checklist !== undefined) {
        if (!Array.isArray(body.checklist)) {
          throw new AppError(400, "Invalid checklist payload.");
        }
        updates.checklist = body.checklist.slice(0, 100);
      }
      if (body.answeredQuestions !== undefined) {
        if (!Array.isArray(body.answeredQuestions)) {
          throw new AppError(400, "Invalid answeredQuestions payload.");
        }
        updates.answeredQuestions = body.answeredQuestions.filter((n) => Number.isInteger(n) && n >= 0);
      }
      if (body.analysis !== undefined) {
        if (
          !body.analysis ||
          typeof body.analysis !== "object" ||
          !REQUIRED_ANALYSIS_ARRAYS.every((k) => Array.isArray(body.analysis[k]))
        ) {
          throw new AppError(400, "Invalid analysis payload.");
        }
        updates.analysis = body.analysis;
      }
      if (body.contradictions !== undefined) {
        updates.contradictions = body.contradictions;
      }
      if (body.acceptance !== undefined) {
        updates.acceptance = body.acceptance;
      }

      const updated = await Project.findByIdAndUpdate(
        req.params.id,
        { $set: updates },
        { new: true }
      );
      for (const entry of projectChanges(snapshot, updates)) await log(updated, author(req), entry);
      res.json({ project: toClientProject(updated) });
    } catch (err) {
      next(err);
    }
  });

  // GET assigns any missing IDs; POST applies one change. The author comes from the session.
  const trace = async (req, res, next) => {
    try {
      const doc = await findOwnedProject(Project, req.params.id, req.user.id);
      const user = { name: req.user.name || req.user.email || String(req.user.id) };
      const data = syncTrace(doc, user);
      const added = newRequirements(doc.trace, data);
      let changes = [];
      if (req.method === "POST") {
        const old = structuredClone(data.reqs.find((r) => r.id === req.body?.reqId));
        applyAction(data, req.body ?? {}, user);
        changes = traceChanges(old, data.reqs.find((r) => r.id === old.id), req.body);
      }
      await Project.findByIdAndUpdate(req.params.id, { $set: { trace: data } }, { new: true });
      for (const entry of [added, ...changes].filter(Boolean)) await log(doc, user, entry);
      res.json({ trace: data });
    } catch (err) {
      next(err);
    }
  };
  const lockedTrace = (req, res, next) => locked(req.params.id, () => trace(req, res, next));
  router.route("/projects/:id/trace").get(lockedTrace).post(lockedTrace);

  router.delete("/projects/:id", async (req, res, next) => {
    try {
      const doc = await findOwnedProject(Project, req.params.id, req.user.id);
      await Project.findByIdAndDelete(req.params.id);
      await log(doc, author(req), { type: "project", action: "Project deleted" });
      res.json({ deletedId: req.params.id });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
