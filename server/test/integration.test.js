// End-to-end journey through the real HTTP API (in-memory models, no network, no Groq key).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createInMemoryModels } from "./inMemoryModels.js";

process.env.JWT_SECRET = "test-jwt-secret-key-at-least-32-chars";
process.env.REVIEW_RATE_LIMIT_PER_MIN = "500";
let server, base;

before(async () => {
  const { createApp } = await import("../app.js");
  server = createApp({ models: createInMemoryModels() }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

async function call(path, { body, cookie, token, method } = {}) {
  const res = await fetch(base + path, {
    method: method ?? (body ? "POST" : "GET"),
    headers: { "Content-Type": "application/json", "X-Requested-With": "BriefReady", ...(cookie && { Cookie: cookie }), ...(token && { "X-Review-Token": token }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})), cookie: res.headers.get("set-cookie")?.split(";")[0] };
}
async function signIn(email) {
  const password = "Passw0rd!234";
  assert.equal((await call("/auth/register", { body: { name: "User", email, password, confirmPassword: password } })).status, 201);
  const login = await call("/auth/login", { body: { email, password } });
  assert.equal(login.status, 200);
  return login.cookie;
}
const analysis = {
  confirmed: [{ requirement: "Users can register", source_quote: "register" }, { requirement: "Users can login", source_quote: "login" }, { requirement: "Users can pay", source_quote: "pay" }],
  unclear: [], missing: [{ decision: "Budget", why_needed: "Cost" }], vague_terms: [], clarification_questions: [],
};

test("full journey: project, trace, client approval, activity, risks, scope, isolation", async () => {
  const owner = await signIn("int-owner@example.com");
  const other = await signIn("int-other@example.com");
  assert.equal((await call("/auth/me", { cookie: owner })).data.user?.email ?? (await call("/auth/me", { cookie: owner })).data.email, "int-owner@example.com");

  // Project creation and refresh (re-fetch returns the same saved data)
  const created = await call("/projects", { cookie: owner, body: { title: "Shop", requestText: "register login pay", analysis, brief: {} } });
  assert.equal(created.status, 201);
  const id = created.data.project.id;
  assert.equal((await call(`/projects/${id}`, { cookie: owner })).data.project.title, "Shop");
  assert.equal((await call("/projects", { cookie: owner })).data.projects.length, 1);
  assert.equal((await call("/projects", { cookie: other })).data.projects.length, 0, "lists are per user");

  // Requirement editing and version history
  const trace = `/projects/${id}/trace`;
  assert.equal((await call(trace, { cookie: owner, body: { action: "edit", reqId: "REQ-001", title: "Register by email", description: "Email signup", status: "Open" } })).status, 200);
  const reqs = (await call(trace, { cookie: owner })).data.trace.reqs;
  assert.equal(reqs.find((r) => r.id === "REQ-001").versions.length, 2);
  assert.equal((await call(trace, { cookie: owner, body: { action: "edit", reqId: "REQ-999", title: "x", description: "y", status: "Open" } })).status, 404, "unknown requirement is refused cleanly");

  // Client review: approve REQ-001 and REQ-002, leave REQ-003 unapproved
  const collab = `/projects/${id}/collab`;
  const { token } = (await call(collab, { cookie: owner, body: { action: "createLink", reqIds: ["REQ-001", "REQ-002"], days: 7 } })).data;
  const view = await call("/review", { token });
  assert.equal(view.status, 200);
  assert.equal((await call("/review", { token: "not-a-real-token" })).status >= 400, true, "bad token refused");
  const rev = (r) => view.data.requirements.find((x) => x.id === r).rev;
  assert.equal((await call("/review", { token, body: { action: "approve", reqId: "REQ-001", name: "Ravi", rev: rev("REQ-001") } })).status, 200);
  assert.equal((await call("/review", { token, body: { action: "approve", reqId: "REQ-001", name: "Ravi", rev: rev("REQ-001") } })).status, 409, "repeat approval is refused");
  assert.equal((await call("/review", { token, body: { action: "approve", reqId: "REQ-003", name: "Ravi" } })).status, 404, "client cannot approve outside the link");

  // Activity timeline and risks
  const acts = (await call(`/projects/${id}/activity`, { cookie: owner })).data.activities;
  assert.ok(acts.length > 0);
  assert.equal((await call(`/projects/${id}/changes`, { cookie: owner })).status, 200);
  assert.ok(Array.isArray((await call(`/projects/${id}/changes`, { cookie: owner })).data.risks));

  // Scope freeze through the API: every bypass attempt is rejected and nothing is frozen
  const scope = `/projects/${id}/scope`;
  const post = (body, cookie = owner) => call(scope, { cookie, body });
  const frozen = async () => (await call(scope, { cookie: owner })).data.versions.length;
  assert.equal((await post({ action: "freeze", reqIds: ["REQ-003"] })).status, 422, "never approved");
  assert.equal((await post({ action: "freeze", reqIds: ["REQ-002"] })).status, 422, "link shared but not approved");
  assert.equal((await post({ action: "freeze", reqIds: ["REQ-001", "REQ-003"] })).status, 422, "mixed selection");
  assert.equal((await post({ action: "freeze", reqIds: [] })).status, 400);
  assert.equal((await post({ action: "freeze", reqIds: "REQ-001" })).status, 400, "non-array");
  assert.equal((await post({ action: "freeze" })).status, 400);
  assert.equal((await post({ action: "freeze", reqIds: ["REQ-404"] })).status, 400, "unknown id");
  assert.equal((await post({ action: "nonsense" })).status, 400);
  assert.equal(await frozen(), 0);

  // An approval goes stale once the wording changes: REQ-001 was approved at rev 1, then edited above, so it must not freeze.
  const stale = await post({ action: "freeze", reqIds: ["REQ-001"] });
  assert.equal(stale.status, 422, "edited after approval");
  assert.match(stale.data.error, /REQ-001/);
  assert.equal(await frozen(), 0);

  // Re-share, re-approve, then freeze succeeds. Duplicate ids are tolerated.
  await call(collab, { cookie: owner, body: { action: "share", reqId: "REQ-001" } });
  await call(trace, { cookie: owner, body: { action: "reviewed", reqId: "REQ-001" } });
  const v2 = await call("/review", { token });
  const r1 = v2.data.requirements.find((x) => x.id === "REQ-001");
  await call("/review", { token, body: { action: "approve", reqId: "REQ-001", name: "Ravi", rev: r1.rev } });
  const ok = await post({ action: "freeze", reqIds: ["REQ-001", "REQ-001"] });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.deepEqual(ok.data.versions[0].requirements.map((r) => r.id), ["REQ-001"]);
  assert.equal((await post({ action: "freeze", reqIds: ["REQ-001"] })).status, 409, "repeated freeze");
  assert.equal(await frozen(), 1, "refresh shows a single baseline");

  // Change request validation
  const bad = (b) => post({ action: "request", ...b });
  assert.equal((await bad({ kind: "modify", reqId: "REQ-001", title: "", description: "", reason: "r" })).status, 400);
  assert.equal((await bad({ kind: "modify", reqId: "REQ-001", title: "T", description: "D", reason: "" })).status, 400);
  assert.equal((await bad({ kind: "bogus", reason: "r" })).status, 400);
  assert.equal((await bad({ kind: "remove", reqId: "REQ-003", reason: "r" })).status, 404, "not in frozen scope");
  assert.equal((await post({ action: "approve", requestId: "SCR-999", reason: "r" })).status, 404);

  // Data isolation: another user is refused on every owner endpoint
  for (const path of [`/projects/${id}`, trace, collab, scope, `/projects/${id}/changes`, `/projects/${id}/activity`]) {
    assert.equal((await call(path, { cookie: other })).status, 403, path);
  }
  assert.equal((await post({ action: "freeze", reqIds: ["REQ-001"] }, other)).status, 403);
  assert.equal((await call(`/projects/${id}`, { cookie: other, method: "DELETE" })).status, 403);
  assert.equal((await call(`/projects/${id}`, { cookie: owner })).status, 200, "owner project survives");
  assert.equal((await call(scope)).status, 401);
});
