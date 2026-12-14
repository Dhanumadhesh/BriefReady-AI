import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createInMemoryModels } from "./inMemoryModels.js";
import { startFakeGroq } from "./fakeGroq.js";

process.env.JWT_SECRET = "test-jwt-secret-key-at-least-32-chars";
process.env.GROQ_API_KEY = "test-key-not-real";
let server, base, fake;

before(async () => {
  fake = await startFakeGroq();
  process.env.GROQ_BASE_URL = fake.url;
  const { createApp } = await import("../app.js");
  server = createApp({ models: createInMemoryModels() }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => { server.close(); fake.close(); });

async function call(path, { body, cookie } = {}) {
  const res = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-Requested-With": "BriefReady", ...(cookie && { Cookie: cookie }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json(), cookie: res.headers.get("set-cookie")?.split(";")[0] };
}

async function signIn(email) {
  const password = "Passw0rd!234";
  await call("/auth/register", { body: { name: "Asha", email, password, confirmPassword: password } });
  return (await call("/auth/login", { body: { email, password } })).cookie;
}

test("risks, impact, AI assessment and decisions", async () => {
  const cookie = await signIn("o@example.com");
  const stranger = await signIn("s@example.com");
  const analysis = {
    confirmed: [{ requirement: "Register", source_quote: "register" }, { requirement: "Login", source_quote: "login" }],
    unclear: [], missing: [{ decision: "Budget", why_needed: "Not given." }], vague_terms: [], clarification_questions: [],
  };
  const { id } = (await call("/projects", { cookie, body: { title: "Shop", requestText: "register login", analysis, brief: { deliverables: ["Register page"] } } })).data.project;
  await call(`/projects/${id}/trace`, { cookie, body: { action: "addDep", reqId: "REQ-002", dependsOn: "REQ-001" } });
  const path = `/projects/${id}/changes`;
  const post = (body) => call(path, { cookie, body });

  const first = (await call(path, { cookie })).data;
  assert.ok(first.risks.some((r) => r.title === "REQ-002 is blocked"));
  assert.ok(first.risks.some((r) => r.title === "Missing information: Budget"));
  assert.equal((await call(path)).status, 401);
  assert.equal((await call(path, { cookie: stranger })).status, 403);

  const proposal = { action: "propose", reqId: "REQ-001", title: "Register by phone", description: "Phone", reason: "Client call" };
  const [change] = (await post(proposal)).data.changes;
  assert.deepEqual(change.impact.dependents, ["REQ-002"]);
  assert.deepEqual(change.impact.deliverables, ["Register page"]);
  const title = async () => (await call(path, { cookie })).data.requirements[0].title;
  assert.equal(await title(), "Register", "proposing changes nothing");

  fake.state.handler = () => ({ text: JSON.stringify({ summary: "Phone replaces email.", questions: ["Is SMS needed?"], recommendations: [] }) });
  assert.deepEqual((await post({ action: "assess", changeId: "CHG-001" })).data.changes[0].ai.questions, ["Is SMS needed?"]);
  fake.state.handler = () => ({ text: "not json" });
  assert.equal((await post({ action: "assess", changeId: "CHG-001" })).status, 502);

  await post(proposal);
  assert.equal((await post({ action: "accept", changeId: "CHG-001", reason: "" })).status, 400);
  assert.equal((await post({ action: "accept", changeId: "CHG-001", reason: "Agreed" })).status, 200);
  assert.equal(await title(), "Register by phone");
  assert.equal((await post({ action: "accept", changeId: "CHG-002", reason: "Again" })).status, 409);
  assert.equal((await post({ action: "reject", changeId: "CHG-002", reason: "Duplicate" })).data.changes[1].status, "Rejected");

  const { trace } = (await call(`/projects/${id}/trace`, { cookie })).data;
  assert.deepEqual(trace.reqs[0].versions.map((v) => v.title), ["Register", "Register by phone"]);
  const actions = (await call(`/projects/${id}/activity`, { cookie })).data.activities.map((a) => a.action);
  for (const a of ["Change proposed", "Change accepted", "Change rejected", "Requirement edited"]) assert.ok(actions.includes(a), a);
});
