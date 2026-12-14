// Scope baselines and change requests. Versions and decided requests are only ever appended to.
import { AppError } from "../utils/AppError.js";
import { applyAction } from "./trace.js";
import { analyzeImpact } from "./risk.js";
import { live, linkState, statusOf } from "./collab.js";

const bad = (msg, status = 400) => { throw new AppError(status, msg); };
const clean = (v, max) => (typeof v === "string" && v.trim().length <= max ? v.trim() : "");
const sid = (p, n) => `${p}-${String(n).padStart(3, "0")}`;
const sameText = (a, b) => a.title === b.title && a.description === b.description;

export const emptyScope = () => ({ versions: [], requests: [] });
export const latest = (scope) => scope.versions.at(-1) ?? null;
const entry = (project, trace, id) => {
  const { title, description, criteria } = live(project, trace, id);
  return { id, title, description, criteria };
};

// Single approval rule shared by freeze() validation and the client selection (ownerScope):
// the client's approval must exist, still match the current wording, and the requirement must not await owner review.
export function isClientApproved(project, trace, collab, reqId) {
  const r = trace.reqs.find((x) => x.id === reqId);
  const item = collab?.items?.[reqId];
  if (!r || !item || r.review) return false;
  return statusOf(item, live(project, trace, reqId)) === "Approved by Client";
}

export function freeze(project, trace, scope, reqIds, user, now = Date.now(), collab = project.collab) {
  if (scope.versions.length) bad("The scope is already frozen. Use a change request.", 409);
  const ids = [...new Set(Array.isArray(reqIds) ? reqIds : [])];
  if (!ids.length || ids.some((id) => !trace.reqs.some((r) => r.id === id))) bad("Select requirements from this project.");
  const unapproved = ids.filter((id) => !isClientApproved(project, trace, collab, id));
  if (unapproved.length) bad(`Cannot freeze the scope: ${unapproved.join(", ")} ${unapproved.length === 1 ? "has" : "have"} not been approved by the client. Only client-approved requirements can be frozen.`, 422);
  scope.versions.push({
    v: 1, at: now, by: user.name, source: "Initial freeze",
    requirements: ids.map((id) => entry(project, trace, id)),
    brief: structuredClone(project.brief),
  });
  trace.reqs.forEach((r) => { if (ids.includes(r.id)) r.frozen = true; });
}

export function createRequest(project, trace, scope, body, who, now = Date.now()) {
  const base = latest(scope) ?? bad("Freeze the scope before requesting changes.", 409);
  if (!["modify", "add", "remove"].includes(body.kind)) bad("Choose modify, add or remove.");
  if (scope.requests.length >= 200) bad("This project has reached its change request limit.");
  const original = body.kind === "add" ? null : base.requirements.find((r) => r.id === body.reqId) ?? bad("That requirement is not in the frozen scope.", 404);
  const reason = clean(body.reason, 2000) || bad("Give a reason for the change.");
  let proposed = null;
  if (body.kind !== "remove") {
    proposed = { title: clean(body.title, 600), description: clean(body.description, 2000) };
    if (!proposed.title || !proposed.description) bad("Title and description are required.");
    if (original && sameText(original, proposed)) bad("The request does not change anything.");
  }
  const target = original
    ? trace.reqs.find((r) => r.id === original.id)
    : { id: "NEW", ...proposed, deps: [], sections: [], status: "Open" };
  const impact = analyzeImpact(project, trace, project.collab, target, proposed ?? original);
  impact.scopeSize = { before: base.requirements.length, after: base.requirements.length + (body.kind === "add" ? 1 : body.kind === "remove" ? -1 : 0) };
  const request = {
    id: sid("SCR", scope.requests.length + 1), kind: body.kind, reqId: original?.id ?? null, baseVersion: base.v,
    original: original && { title: original.title, description: original.description },
    proposed, reason, by: who.name, role: who.role, at: now, status: "Pending",
    fromLink: who.linkId ?? null, sentTo: null, clientDecision: null, impact,
  };
  scope.requests.push(request);
  return request;
}

const pending = (scope, id) => scope.requests.find((r) => r.id === id && r.status === "Pending") ?? bad("Pending change request not found.", 404);
const close = (request, status, reason, who, now) =>
  Object.assign(request, { status, decisionReason: reason, decidedBy: who, decidedAt: now });

export function sendToClient(scope, collab, body, now = Date.now()) {
  const request = pending(scope, body.requestId);
  if (request.role === "client") bad("The client submitted this request.");
  const link = collab?.links.find((l) => l.id === body.linkId && linkState(l, now) === "Active") ?? bad("Choose an active review link.");
  if (request.reqId && !link.reqIds.includes(request.reqId)) bad("That link does not include this requirement.");
  request.sentTo = link.id;
  request.clientDecision = null;
  return request;
}

export function decide(project, trace, scope, body, user, now = Date.now()) {
  const request = pending(scope, body.requestId);
  const reason = clean(body.reason, 2000) || bad("Give a reason for the decision.");
  if (body.action === "reject") return { request: close(request, "Rejected", reason, user.name, now) };
  if (request.sentTo && !request.clientDecision?.approved) bad("Waiting for the client’s approval.", 409);

  const base = latest(scope);
  const current = base.requirements.find((r) => r.id === request.reqId);
  if (request.reqId && !(current && sameText(current, request.original))) bad("The baseline changed after this request. Reject it and submit a new one.", 409);

  let requirements = structuredClone(base.requirements);
  let reqId = request.reqId;
  const stamp = `Change request ${request.id}`;
  if (request.kind === "add") {
    reqId = sid("REQ", trace.nextReq++);
    const r = { id: reqId, key: `Added|${request.id}`, ...request.proposed, classification: "Added", status: "Open", quote: "", index: null, deps: [], sections: [], review: false };
    r.versions = [{ v: 1, title: r.title, description: r.description, status: r.status, at: now, by: user.name, summary: stamp }];
    r.frozen = true;
    trace.reqs.push(r);
    requirements.push(entry(project, trace, reqId));
  } else if (request.kind === "modify") {
    const r = trace.reqs.find((x) => x.id === reqId);
    applyAction(trace, { action: "edit", reqId, ...request.proposed, status: r.status, summary: stamp }, user, now, true);
    requirements = requirements.map((x) => (x.id === reqId ? entry(project, trace, reqId) : x));
  } else {
    const needed = trace.reqs.filter((x) => x.deps.includes(reqId) && requirements.some((b) => b.id === x.id));
    if (needed.length) bad(`Remove the dependency from ${needed.map((x) => x.id).join(", ")} first.`, 409);
    requirements = requirements.filter((x) => x.id !== reqId);
    trace.reqs.find((x) => x.id === reqId).frozen = false;
  }
  const version = { v: base.v + 1, at: now, by: user.name, source: request.id, requirements, brief: structuredClone(base.brief) };
  scope.versions.push(version);
  close(request, "Approved", reason, user.name, now);
  Object.assign(request, { reqId, resultVersion: version.v });
  return { request, version };
}

export function clientDecide(scope, link, body, now = Date.now()) {
  const request = pending(scope, body.requestId);
  if (request.sentTo !== link.id) bad("That request is not part of this review.", 404);
  if (request.clientDecision) bad("You have already answered this request.", 409);
  const name = clean(body.name, 80) || bad("Enter your name.");
  const approved = body.approve === true;
  const comment = clean(body.comment, 2000);
  if (!approved && !comment) bad("Say why you are declining.");
  request.clientDecision = { approved, comment, by: name, at: now };
  if (!approved) close(request, "Rejected", comment, name, now);
  return request;
}

export function ownerScope(project, trace, scope, collab) {
  const base = latest(scope);
  return {
    ...scope,
    requirements: trace.reqs.map((r) => ({ id: r.id, title: r.title, approved: isClientApproved(project, trace, collab, r.id) })),
    links: (collab?.links ?? []).filter((l) => linkState(l) === "Active").map(({ id, reqIds, expiresAt }) => ({ id, reqIds, expiresAt })),
    // Unapproved drift between the live project and the baseline, shown so it is never silent.
    drift: base ? [
      ...(JSON.stringify(base.brief) === JSON.stringify(project.brief) ? [] : ["The live brief differs from the baseline."]),
      ...base.requirements.filter((b) => {
        const now = live(project, trace, b.id);
        return JSON.stringify(now.criteria) !== JSON.stringify(b.criteria);
      }).map((b) => `Acceptance criteria of ${b.id} differ from the baseline.`),
    ] : [],
  };
}

// The client sees their own requests and those sent to their link, without impact analysis.
export function clientScope(scope, link) {
  const base = latest(scope);
  if (!base) return null;
  return {
    version: base.v, at: base.at,
    reqIds: base.requirements.map((r) => r.id).filter((id) => link.reqIds.includes(id)),
    requests: scope.requests.filter((r) => r.fromLink === link.id || r.sentTo === link.id).map((r) => ({
      id: r.id, kind: r.kind, reqId: r.reqId, proposed: r.proposed, reason: r.reason, status: r.status,
      original: r.sentTo === link.id ? r.original : null,
      needsAnswer: r.sentTo === link.id && r.status === "Pending" && !r.clientDecision,
      clientDecision: r.clientDecision, response: r.decisionReason ?? "",
    })),
  };
}
