import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createInMemoryModels } from "./inMemoryModels.js";

process.env.JWT_SECRET = "test-jwt-secret-key-at-least-32-chars";
process.env.REVIEW_RATE_LIMIT_PER_MIN = "200";
let models, server, base;

before(async () => {
  models = createInMemoryModels();
  const { createApp } = await import("../app.js");
  server = createApp({ models }).listen(0, "127.0.0.1");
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

test("review links, client responses, versioned approval and access control", async () => {
  const owner = await signIn("o@example.com");
  const stranger = await signIn("s@example.com");
  const analysis = {
    confirmed: [{ requirement: "Register", source_quote: "register" }, { requirement: "SECRET", source_quote: "pay" }],
    unclear: [], missing: [], vague_terms: [], clarification_questions: [],
  };
  const { id } = (await call("/projects", { cookie: owner, body: { title: "Shop", requestText: "register and pay", analysis, brief: {} } })).data.project;
  const collab = `/projects/${id}/collab`;
  const share = { action: "createLink", reqIds: ["REQ-001"], days: 7, includeCriteria: true };

  assert.equal((await call(collab)).status, 401);
  assert.equal((await call(collab, { cookie: stranger })).status, 403);
  assert.equal((await call(collab, { cookie: stranger, body: share })).status, 403);

  const made = (await call(collab, { cookie: owner, body: share })).data;
  const { token } = made;
  assert.ok(token.length > 60);
  assert.ok(!JSON.stringify((await models.Project.findById(id)).collab).includes(token), "only the hash is stored");

  const view = await call("/review", { token });
  assert.equal(view.status, 200);
  assert.ok(!JSON.stringify(view.data).includes("SECRET"));
  assert.equal((await call("/review", { token: `${token}x` })).status, 404);

  const respond = (body) => call("/review", { token, body: { reqId: "REQ-001", name: "Ravi", rev: 1, ...body } });
  assert.equal((await respond({ action: "approve", reqId: "REQ-002" })).status, 404);
  assert.equal((await respond({ action: "clarify", text: "Email only?" })).data.requirements[0].status, "Pending Clarification");
  const replied = (await call(collab, { cookie: owner, body: { action: "reply", reqId: "REQ-001", text: "Yes" } })).data.items[0];
  assert.equal(replied.status, "Clarified");
  assert.equal(replied.approvals.length, 0);
  assert.equal((await respond({ action: "modify", text: "Add phone" })).data.requirements[0].status, "Modification Requested");
  assert.equal((await respond({ action: "comment", text: "Thanks" })).data.requirements[0].messages.length, 4);
  assert.equal((await respond({ action: "approve" })).data.requirements[0].status, "Approved by Client");

  await call(`/projects/${id}/trace`, { cookie: owner, body: { action: "edit", reqId: "REQ-001", title: "Register by phone", description: "Phone", status: "Open" } });
  const stale = (await call("/review", { token })).data.requirements[0];
  assert.equal(stale.status, "Re-review Required");
  assert.equal(stale.title, "Register", "unshared wording stays private");
  assert.equal((await respond({ action: "approve" })).status, 409);
  await call(collab, { cookie: owner, body: { action: "share", reqId: "REQ-001" } });
  assert.equal((await respond({ action: "approve" })).status, 409, "old revision is refused");
  await respond({ action: "approve", rev: 2 });
  const item = (await call(collab, { cookie: owner })).data.items[0];
  assert.deepEqual(item.approvals.map((a) => [a.version, a.title]), [[1, "Register"], [2, "Register by phone"]]);
  assert.equal(item.messages.length, 6);

  const doc = await models.Project.findById(id);
  doc.collab.links[0].expiresAt = Date.now() - 1;
  await models.Project.findByIdAndUpdate(id, { $set: { collab: doc.collab } });
  assert.equal((await call("/review", { token })).status, 410);

  const second = (await call(collab, { cookie: owner, body: share })).data;
  await call(collab, { cookie: owner, body: { action: "revoke", linkId: second.links[1].id } });
  assert.equal((await call("/review", { token: second.token })).status, 410);
});
