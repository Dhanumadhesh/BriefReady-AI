import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createInMemoryModels } from "./inMemoryModels.js";

process.env.JWT_SECRET = "test-jwt-secret-key-at-least-32-chars";
let server, base;

before(async () => {
  const { createApp } = await import("../app.js");
  server = createApp({ models: createInMemoryModels() }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

async function call(path, { method, body, cookie, token } = {}) {
  const res = await fetch(base + path, {
    method: method ?? (body ? "POST" : "GET"),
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

test("real actions are recorded, owner-only, append-only and survive deletion", async () => {
  const cookie = await signIn("o@example.com");
  const stranger = await signIn("s@example.com");
  const analysis = { confirmed: [{ requirement: "Register", source_quote: "register" }], unclear: [], missing: [], vague_terms: [], clarification_questions: [] };
  const { id } = (await call("/projects", { cookie, body: { title: "Shop", requestText: "register", analysis, brief: { objective: "a" } } })).data.project;
  const project = `/projects/${id}`;
  const patch = (body) => call(project, { method: "PATCH", cookie, body });

  await patch({ title: "Store" });
  await patch({ brief: { objective: "b" } });
  await patch({ brief: { objective: "c" } });
  await patch({ brief: { objective: "c" } });
  await call(`${project}/trace`, { cookie, body: { action: "edit", reqId: "REQ-001", title: "Sign up", description: "By email", status: "Completed" } });
  const { token } = (await call(`${project}/collab`, { cookie, body: { action: "createLink", reqIds: ["REQ-001"], days: 7 } })).data;
  await call("/review", { token, body: { action: "approve", reqId: "REQ-001", name: "Ravi", rev: 1 } });
  assert.equal((await call(`${project}/activity`, { cookie, body: { decision: "Use email", reason: "" } })).status, 400);
  await call(`${project}/activity`, { cookie, body: { decision: "Use email", reason: "Simpler", reqId: "REQ-001" } });

  const { activities } = (await call(`${project}/activity`, { cookie })).data;
  assert.deepEqual(activities.map((a) => a.action), [
    "Project created", "Requirements created", "Project renamed", "Brief updated",
    "Requirement edited", "Requirement status changed", "Review link created", "Client approved requirement", "Use email",
  ]);
  assert.equal(activities.at(-2).actor, "Ravi");
  assert.equal(activities.at(-1).reason, "Simpler");

  assert.equal((await call(`${project}/activity`)).status, 401);
  assert.equal((await call(`${project}/activity`, { cookie: stranger })).status, 403);
  assert.deepEqual((await call("/activity", { cookie: stranger })).data.activities, []);
  for (const method of ["PATCH", "DELETE"]) assert.equal((await call(`${project}/activity`, { method, cookie })).status, 404);

  await call(project, { method: "DELETE", cookie });
  const after = (await call("/activity", { cookie })).data.activities;
  assert.equal(after.length, 10);
  assert.equal(after.at(-1).action, "Project deleted");
});
