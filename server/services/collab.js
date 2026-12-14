// Client collaboration rules. Pure functions: routes own loading and saving.
// Messages and approvals are append-only; nothing here edits or removes them.
import { randomBytes, createHash } from "node:crypto";
import { AppError } from "../utils/AppError.js";

export const hashToken = (t) => createHash("sha256").update(t).digest("hex");
const bad = (msg, status = 400) => { throw new AppError(status, msg); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clean = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export const emptyCollab = () => ({ links: [], items: {} });
export const linkState = (l, now = Date.now()) => (l.revokedAt ? "Revoked" : l.expiresAt <= now ? "Expired" : "Active");

// Current content of a requirement. "version" is the version where this wording first appeared,
// so a status-only change does not invalidate an approval.
export function live(project, trace, reqId) {
  const r = trace.reqs.find((x) => x.id === reqId);
  if (!r) return null;
  let version = 1;
  r.versions.forEach((v, i) => {
    const p = r.versions[i - 1];
    if (p && (p.title !== v.title || p.description !== v.description)) version = v.v;
  });
  const criteria = (project.acceptance?.items ?? [])
    .flatMap((i) => i.criteria ?? [])
    .filter((c) => trace.criteria[c.id]?.req === reqId)
    .map((c) => ({ id: trace.criteria[c.id].id, text: c.text }));
  return { version, title: r.title, description: r.description, criteria };
}

const isStale = (shared, now) => shared.version !== now.version || Boolean(shared.criteria && !same(shared.criteria, now.criteria));
export const statusOf = (item, now) =>
  item.status === "Approved by Client" && isStale(item.shared, now) ? "Re-review Required" : item.status;

// Publishes the current wording to the client. Changed content reopens the review.
function share(collab, reqId, now, includeCriteria) {
  const item = (collab.items[reqId] ??= { status: "Awaiting Review", shared: null, messages: [], approvals: [] });
  const old = item.shared;
  const next = { version: now.version, title: now.title, description: now.description, criteria: includeCriteria || old?.criteria ? now.criteria : null };
  if (old && isStale(old, now)) item.status = item.approvals.length ? "Re-review Required" : "Awaiting Review";
  const { rev = 0, ...before } = old ?? {};
  item.shared = { ...next, rev: same(before, next) ? rev : rev + 1 };
}

const message = (item, fields, at) => item.messages.push({ ...fields, at, version: item.shared.version });

export function ownerAction(project, trace, collab, body, user, now = Date.now()) {
  if (body.action === "createLink") {
    const ids = [...new Set(Array.isArray(body.reqIds) ? body.reqIds : [])];
    if (!ids.length || ids.some((id) => !live(project, trace, id))) bad("Select requirements from this project.");
    if (![1, 7, 30].includes(body.days)) bad("Choose an expiry of 1, 7 or 30 days.");
    if (collab.links.length >= 100) bad("This project has reached its review link limit.");
    ids.forEach((id) => share(collab, id, live(project, trace, id), body.includeCriteria === true));
    const token = `${project._id ?? project.id}.${randomBytes(32).toString("base64url")}`;
    collab.links.push({ id: randomBytes(8).toString("hex"), hash: hashToken(token), reqIds: ids, includeCriteria: body.includeCriteria === true, createdAt: now, expiresAt: now + body.days * 86_400_000, revokedAt: null });
    return token;
  }
  if (body.action === "revoke") {
    const link = collab.links.find((l) => l.id === body.linkId) ?? bad("Link not found.", 404);
    link.revokedAt ??= now;
    return;
  }
  const item = collab.items[body.reqId] ?? bad("That requirement has not been shared.", 404);
  if (body.action === "reply") {
    const text = clean(body.text, 2000) || bad("Write a message first.");
    message(item, { author: user.name, role: "freelancer", kind: "comment", text }, now);
    if (item.status === "Pending Clarification") item.status = "Clarified";
  } else if (body.action === "share") {
    share(collab, body.reqId, live(project, trace, body.reqId), Boolean(item.shared.criteria));
  } else bad("Unknown action.");
}

const CLIENT_ACTIONS = { approve: "Approved by Client", modify: "Modification Requested", clarify: "Pending Clarification", comment: null };

export function clientAction(project, trace, collab, link, body, now = Date.now()) {
  if (!link.reqIds.includes(body.reqId)) bad("That requirement is not part of this review.", 404);
  if (!Object.hasOwn(CLIENT_ACTIONS, body.action)) bad("Unknown action.");
  const item = collab.items[body.reqId];
  const name = clean(body.name, 80) || bad("Enter your name.");
  const text = clean(body.text, 2000);
  if (!text && body.action !== "approve") bad("Write a message first.");
  if (item.messages.length >= 500) bad("This discussion is full.");
  if (body.action !== "comment") {
    if (body.rev !== item.shared.rev) bad("This requirement was updated. Reload and review it again.", 409);
    if (isStale(item.shared, live(project, trace, body.reqId))) bad("This requirement is being revised. Wait for the updated version.", 409);
    if (body.action === "approve") {
      if (item.status === "Approved by Client") bad("Already approved.", 409);
      const { version, title, description, criteria } = item.shared;
      item.approvals.push({ version, title, description, criteria: link.includeCriteria ? criteria : null, name, at: now, linkId: link.id });
    }
    item.status = CLIENT_ACTIONS[body.action];
  }
  message(item, { author: name, role: "client", kind: body.action, text: text || "Approved this version." }, now);
}

// What a client may see: only the requirements on their link, never quotes, emails or other project data.
export function clientView(project, trace, collab, link) {
  return {
    project: project.title || "Project review",
    expiresAt: link.expiresAt,
    requirements: link.reqIds.map((id) => {
      const item = collab.items[id];
      const now = live(project, trace, id);
      return {
        id,
        ...item.shared,
        criteria: link.includeCriteria ? item.shared.criteria : null,
        status: statusOf(item, now),
        revising: isStale(item.shared, now),
        messages: item.messages,
      };
    }),
  };
}

export function ownerView(project, trace, collab) {
  return {
    links: collab.links.map(({ hash: _hash, ...l }) => ({ ...l, state: linkState(l) })),
    requirements: trace.reqs.map((r) => ({ id: r.id, title: r.title })),
    items: Object.entries(collab.items).map(([id, item]) => {
      const now = live(project, trace, id);
      return { id, ...item, status: statusOf(item, now), changed: isStale(item.shared, now) };
    }),
  };
}
