const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const REPEAT_WINDOW = 5 * 60_000; // autosave sends many small edits; record a burst once

export function createLogger(Activity) {
  // Logging must never break the action that already succeeded.
  return async function log(project, who, entry) {
    try {
      const record = {
        userId: project.userId, projectId: String(project._id ?? project.id),
        projectTitle: project.title || "Untitled project",
        actor: who.name || "Unknown", role: who.role || "freelancer",
        detail: "", reqId: "", reason: "", ...entry, at: Date.now(),
      };
      if (entry.coalesce) {
        const [last] = await Activity.find({ userId: record.userId, projectId: record.projectId }).sort({ at: -1 }).limit(1);
        if (last && record.at - last.at < REPEAT_WINDOW && ["actor", "action", "detail"].every((k) => last[k] === record[k])) return;
      }
      delete record.coalesce;
      await Activity.create(record);
    } catch (err) {
      console.error("Activity log failed:", err.message);
    }
  };
}

// What a PATCH really changed, compared with the saved project.
export function projectChanges(before, updates) {
  const out = [];
  const changed = (k) => updates[k] !== undefined && !same(before[k], updates[k]);
  if (updates.title !== undefined && (before.title ?? "") !== updates.title) {
    out.push({ type: "project", action: "Project renamed", detail: `${before.title || "Untitled"} → ${updates.title || "Untitled"}` });
  }
  if (changed("brief")) {
    const fields = Object.keys({ ...before.brief, ...updates.brief }).filter((k) => !same(before.brief?.[k], updates.brief[k]));
    out.push({ type: "brief", action: "Brief updated", detail: fields.join(", ").replaceAll("_", " "), coalesce: true });
  }
  for (const [key, type, action] of [
    ["acceptance", "brief", "Acceptance criteria updated"],
    ["checklist", "brief", "Checklist updated"],
    ["answeredQuestions", "brief", "Answered questions updated"],
    ["analysis", "brief", "Clarification questions or analysis updated"],
    ["contradictions", "brief", "Contradiction review updated"],
  ]) {
    if (changed(key)) out.push({ type, action, coalesce: true });
  }
  return out;
}

// Requirements that received an ID for the first time.
export function newRequirements(before, after) {
  const known = new Set(before?.reqs?.map((r) => r.id));
  const ids = after.reqs.map((r) => r.id).filter((id) => !known.has(id));
  return ids.length ? { type: "requirement", action: "Requirements created", detail: ids.join(", ") } : null;
}

// Describes one accepted traceability change.
export function traceChanges(old, next, body) {
  const base = { type: "requirement", reqId: next.id };
  if (body.action === "addDep" || body.action === "removeDep") {
    return [{ ...base, action: "Dependency updated", detail: `${body.action === "addDep" ? "Added" : "Removed"} prerequisite ${body.dependsOn}` }];
  }
  if (body.action === "sections" && !same(old.sections, next.sections)) return [{ ...base, type: "brief", action: "Brief links updated" }];
  if (body.action === "reviewed" && old.review) return [{ ...base, action: "Requirement marked reviewed" }];
  if (next.versions.length === old.versions.length) return [];
  const version = `version ${next.versions.length}`;
  if (body.action === "restore") return [{ ...base, action: "Requirement restored", detail: `Restored version ${body.version} as ${version}` }];
  const out = [];
  if (old.title !== next.title || old.description !== next.description) out.push({ ...base, action: "Requirement edited", detail: `${version}: ${next.versions.at(-1).summary}` });
  if (old.status !== next.status) out.push({ ...base, action: "Requirement status changed", detail: `${old.status} → ${next.status}` });
  return out;
}

const CLIENT = {
  approve: ["decision", "Client approved requirement"],
  modify: ["decision", "Client requested modification"],
  clarify: ["client", "Client asked for clarification"],
  comment: ["client", "Client commented"],
};
export function clientEvent(body, version) {
  const [type, action] = CLIENT[body.action];
  return { type, action, reqId: body.reqId, detail: `Version ${version}`, reason: String(body.text ?? "").trim().slice(0, 2000) };
}

export function ownerEvent(body, collab) {
  if (body.action === "createLink") {
    const link = collab.links.at(-1);
    return { type: "client", action: "Review link created", detail: `${link.reqIds.join(", ")}; expires in ${body.days} day(s)` };
  }
  if (body.action === "revoke") return { type: "client", action: "Review link revoked", detail: collab.links.find((l) => l.id === body.linkId).reqIds.join(", ") };
  const reply = body.action === "reply";
  return { type: "client", action: reply ? "Freelancer replied" : "Updated version shared", reqId: body.reqId, reason: reply ? body.text.trim().slice(0, 2000) : "" };
}
