import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createInMemoryModels } from "./inMemoryModels.js";

process.env.JWT_SECRET = "test-jwt-secret-key-at-least-32-chars";
process.env.REVIEW_RATE_LIMIT_PER_MIN = "200";
let server, base;

before(async () => {
  const { createApp } = await import("../app.js");
  server = createApp({ models: createInMemoryModels() }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

async function call(path, { body, cookie, token } = {}) {
  const res = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-Requested-With": "BriefReady", ...(cookie && { Cookie: cookie }), ...(token && { "X-Review-Token": token }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json(), cookie: res.headers.get("set-cookie")?.split(";")[0] };
}

async function signIn(email) {
  const password = "Passw0rd!234";
  await call("/auth/register", { body: { name: "Asha", email, password, confirmPassword: password } });
  return (await call("/auth/login", { body: { email, password } })).cookie;
}

test("freeze, change requests, client approval and baseline history", async () => {
  const cookie = await signIn("o@example.com");
  const stranger = await signIn("s@example.com");
  const analysis = { confirmed: [{ requirement: "Register", source_quote: "register" }, { requirement: "Login", source_quote: "login" }], unclear: [], missing: [], vague_terms: [], clarification_questions: [] };
  const { id } = (await call("/projects", { cookie, body: { title: "Shop", requestText: "register login", analysis, brief: {} } })).data.project;
  const path = `/projects/${id}/scope`;
  const post = (body) => call(path, { cookie, body });
  const edit = (extra) => call(`/projects/${id}/trace`, { cookie, body: { action: "edit", reqId: "REQ-001", title: "Register", description: "Register", status: "Open", ...extra } });

  assert.equal((await call(path)).status, 401);
  assert.equal((await call(path, { cookie: stranger })).status, 403);
  const { token } = (await call(`/projects/${id}/collab`, { cookie, body: { action: "createLink", reqIds: ["REQ-001"], days: 7 } })).data;
  const respondFirst = (body) => call("/review", { token, body: { name: "Ravi", ...body } });
  // Unapproved requirements are rejected by the backend, with a message naming them; nothing is frozen.
  const none = await post({ action: "freeze", reqIds: ["REQ-001"] });
  assert.equal(none.status, 422);
  assert.match(none.data.error ?? none.data.message, /REQ-001.*not been approved by the client/);
  assert.equal((await call(path, { cookie })).data.versions.length, 0);
  assert.equal((await respondFirst({ action: "approve", reqId: "REQ-001", rev: 1 })).status, 200);
  const mixed = await post({ action: "freeze", reqIds: ["REQ-001", "REQ-002"] });
  assert.equal(mixed.status, 422, "one unapproved requirement rejects the whole freeze");
  assert.match(mixed.data.error ?? mixed.data.message, /REQ-002/);
  assert.doesNotMatch(mixed.data.error ?? mixed.data.message, /REQ-001/);
  assert.equal((await call(path, { cookie })).data.versions.length, 0);
  const owner = (await call(path, { cookie })).data.requirements;
  assert.deepEqual(owner.map((r) => r.approved), [true, false], "frontend selection uses the same rule");
  assert.equal((await post({ action: "freeze", reqIds: ["REQ-001"] })).status, 200);
  assert.equal((await post({ action: "freeze", reqIds: ["REQ-001"] })).status, 409);
  assert.equal((await edit({ title: "Silent" })).status, 409);
  assert.equal((await edit({ status: "In progress" })).status, 200);

  const change = { kind: "modify", reqId: "REQ-001", title: "Register by phone", description: "Phone", reason: "New need" };
  await post({ action: "request", ...change });
  const rejected = (await post({ action: "reject", requestId: "SCR-001", reason: "Too late" })).data;
  assert.equal(rejected.versions.length, 1);

  await post({ action: "request", ...change });
  const { links } = (await call(path, { cookie })).data;
  await post({ action: "sendToClient", requestId: "SCR-002", linkId: links[0].id });
  assert.equal((await post({ action: "approve", requestId: "SCR-002", reason: "ok" })).status, 409);
  const respond = (body) => call("/review", { token, body: { name: "Ravi", ...body } });
  assert.equal((await respond({ action: "requestChange", ...change, reqId: "REQ-002" })).status, 404);
  assert.equal((await respond({ action: "decideChange", requestId: "SCR-002", approve: true })).status, 200);
  const approved = (await post({ action: "approve", requestId: "SCR-002", reason: "Agreed" })).data;
  assert.deepEqual(approved.versions.map((v) => v.requirements[0].title), ["Register", "Register by phone"]);

  const view = (await respond({ action: "requestChange", kind: "add", title: "Reset password", description: "By SMS", reason: "Needed" })).data;
  assert.equal(view.scope.requests.at(-1).status, "Pending");
  const added = (await post({ action: "approve", requestId: "SCR-003", reason: "Yes" })).data;
  assert.equal(added.versions.at(-1).requirements.at(-1).id, "REQ-003");
  assert.equal(added.versions[0].requirements.length, 1, "history is untouched");

  const actions = (await call(`/projects/${id}/activity`, { cookie })).data.activities.map((a) => a.action);
  for (const a of ["Scope frozen", "Change request created", "Change request rejected", "Change request approved", "New scope baseline created"]) assert.ok(actions.includes(a), a);
});
