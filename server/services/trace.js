// Requirement traceability. Pure functions: the route owns loading and saving.
import { AppError } from "../utils/AppError.js";
import { normalize } from "./validateAnalysis.js";

export const STATUSES = ["Open", "In progress", "Completed", "Needs clarification"];
const pad = (p, n) => `${p}-${String(n).padStart(3, "0")}`;
const snapshot = (r) => ({ title: r.title, description: r.description, status: r.status });
const bad = (msg) => { throw new AppError(400, msg); };

// Adds IDs for requirements and criteria not seen before. Existing IDs never change or get reused.
export function syncTrace(project, user, now = Date.now()) {
  const t = structuredClone(project.trace ?? { nextReq: 1, nextAc: 1, reqs: [], criteria: {} });
  const add = (kind, item, index) => {
    const title = String(item.requirement ?? "").trim();
    if (!title) return;
    const quote = item.source_quote ?? "";
    const key = `${kind}|${normalize(title)}|${normalize(quote)}`;
    let r = t.reqs.find((x) => x.key === key);
    if (!r) {
      const verified = quote && normalize(project.requestText).includes(normalize(quote));
      r = {
        id: pad("REQ", t.nextReq++), key, title, description: item.why_unclear ?? title,
        classification: kind, status: kind === "Unclear" ? "Needs clarification" : "Open",
        quote: verified ? quote : "", deps: [], sections: [], review: false,
      };
      r.versions = [{ v: 1, ...snapshot(r), at: now, by: user.name, summary: "Created from analysis" }];
      t.reqs.push(r);
    }
    r.index = kind === "Confirmed" ? index : null;
  };
  project.analysis.confirmed.forEach((i, n) => add("Confirmed", i, n));
  project.analysis.unclear.forEach((i, n) => add("Unclear", i, n));
  for (const item of project.acceptance?.items ?? []) {
    const r = t.reqs.find((x) => x.classification === "Confirmed" && x.index === item.index);
    if (!r) continue; // never attach criteria to unconfirmed requirements
    for (const c of item.criteria ?? []) t.criteria[c.id] ??= { id: pad("AC", t.nextAc++), req: r.id };
  }
  return t;
}

const reaches = (reqs, from, target, seen = new Set()) =>
  from === target ||
  (!seen.has(from) && Boolean(seen.add(from)) &&
    (reqs.find((r) => r.id === from)?.deps ?? []).some((d) => reaches(reqs, d, target, seen)));

export function applyAction(t, body, user, now = Date.now(), approvedChange = false) {
  const r = t.reqs.find((x) => x.id === body.reqId);
  if (!r) throw new AppError(404, "Requirement not found.");

  const commit = (next, summary) => {
    if (Object.entries(next).every(([k, v]) => r[k] === v)) return;
    const contentChanged = next.title !== r.title || next.description !== r.description;
    if (contentChanged && r.frozen && !approvedChange) throw new AppError(409, `${r.id} is in the frozen scope. Submit a change request instead.`);
    Object.assign(r, next);
    if (contentChanged) r.review = true;
    r.versions.push({ v: r.versions.length + 1, ...snapshot(r), at: now, by: user.name, summary });
  };

  if (body.action === "edit") {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    if (!title || title.length > 600 || !description || description.length > 2000) bad("Title and description are required and must not be too long.");
    if (!STATUSES.includes(body.status)) bad("Invalid status.");
    commit({ title, description, status: body.status }, String(body.summary || "Edited").slice(0, 200));
  } else if (body.action === "restore") {
    const old = r.versions.find((v) => v.v === body.version) ?? bad("Version not found.");
    commit(snapshot(old), `Restored version ${old.v}`);
  } else if (body.action === "addDep") {
    if (!t.reqs.some((x) => x.id === body.dependsOn)) bad("Unknown prerequisite.");
    if (body.dependsOn === r.id) bad("A requirement cannot depend on itself.");
    if (r.deps.includes(body.dependsOn)) bad("That dependency already exists.");
    if (reaches(t.reqs, body.dependsOn, r.id)) bad("That would create a circular dependency.");
    r.deps.push(body.dependsOn);
  } else if (body.action === "removeDep") {
    r.deps = r.deps.filter((d) => d !== body.dependsOn);
  } else if (body.action === "sections") {
    if (!Array.isArray(body.sections) || body.sections.length > 30 || body.sections.some((s) => typeof s !== "string" || s.length > 700)) bad("Invalid brief links.");
    r.sections = [...new Set(body.sections)];
  } else if (body.action === "reviewed") {
    r.review = false;
  } else bad("Unknown action.");
  return t;
}
