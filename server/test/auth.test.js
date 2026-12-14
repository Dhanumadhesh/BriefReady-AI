import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { createInMemoryModels } from "./inMemoryModels.js";

process.env.GROQ_API_KEY = "test-key-not-real";
process.env.JWT_SECRET = "test-jwt-secret-key-at-least-32-chars";
process.env.FRONTEND_URL = "http://localhost:5173";
process.env.RATE_LIMIT_PER_MIN = "1000";
process.env.AUTH_RATE_LIMIT_PER_MIN = "1000";

let models, app, server, base;

function extractCookie(res) {
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) return "";
  return setCookie.split(";")[0];
}

const request = (path, { method = "GET", body, cookie, headers = {} } = {}) =>
  fetch(base + path, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

const SAMPLE_PROJECT = {
  title: "Bakery Portal",
  requestText: "We need a simple website for our bakery with menu and contact pages.",
  analysis: {
    is_project_request: true,
    confirmed: [{ requirement: "Menu and contact pages", source_quote: "menu and contact pages" }],
    unclear: [],
    missing: [{ decision: "Budget", why_needed: "Not provided." }],
    vague_terms: [{ term: "simple", source_quote: "simple website", clarification: "Define scope." }],
    project_brief: {
      objective: "Build a bakery website",
      target_users: "To be confirmed",
      features: ["Menu page", "Contact page"],
      constraints: [],
      timeline: "To be confirmed",
      deliverables: ["Website"],
    },
    checklist: ["Menu page", "Contact page"],
    clarification_questions: [{ priority: "High", question: "What is your budget?" }],
  },
  meta: { removedItems: 0, model: "groq-test" },
  brief: {
    objective: "Build a bakery website",
    target_users: "To be confirmed",
    features: ["Menu page", "Contact page"],
    constraints: [],
    timeline: "To be confirmed",
    deliverables: ["Website"],
  },
  checklist: [
    { id: "k0", text: "Menu page", done: false },
    { id: "k1", text: "Contact page", done: false },
  ],
  answeredQuestions: [],
};

before(async () => {
  models = createInMemoryModels();
  const { createApp } = await import("../app.js");
  app = createApp({ models });
  await new Promise((r) => (server = app.listen(0, "127.0.0.1", r)));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
});

beforeEach(() => {
  models.User._reset();
  models.Project._reset();
});

test("1. successful registration hashes password and returns public user without passwordHash", async () => {
  const res = await request("/api/auth/register", {
    method: "POST",
    body: {
      name: "Alex Morgan",
      email: "Alex@Example.com",
      password: "Password123",
      confirmPassword: "Password123",
    },
  });
  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.user.name, "Alex Morgan");
  assert.equal(data.user.email, "alex@example.com");
  assert.equal(data.user.passwordHash, undefined);
  assert.equal(data.user.password, undefined);

  const stored = models.User._rawUsers[0];
  assert.ok(stored.passwordHash.startsWith("$2b$"));
  assert.notEqual(stored.passwordHash, "Password123");
});

test("2. duplicate email registration is rejected with 409", async () => {
  const payload = {
    name: "Alex Morgan",
    email: "alex@example.com",
    password: "Password123",
    confirmPassword: "Password123",
  };
  assert.equal((await request("/api/auth/register", { method: "POST", body: payload })).status, 201);

  const dup = await request("/api/auth/register", {
    method: "POST",
    body: { ...payload, email: "ALEX@example.com" },
  });
  assert.equal(dup.status, 409);
  assert.match((await dup.json()).error, /already exists/i);
});

test("3. invalid email and missing fields are rejected", async () => {
  const badEmail = await request("/api/auth/register", {
    method: "POST",
    body: { name: "Alex", email: "not-an-email", password: "Password123", confirmPassword: "Password123" },
  });
  assert.equal(badEmail.status, 400);
  assert.match((await badEmail.json()).error, /valid email/i);

  const missingName = await request("/api/auth/register", {
    method: "POST",
    body: { name: "   ", email: "a@b.com", password: "Password123", confirmPassword: "Password123" },
  });
  assert.equal(missingName.status, 400);
});

test("4. password mismatch is rejected", async () => {
  const res = await request("/api/auth/register", {
    method: "POST",
    body: {
      name: "Alex",
      email: "alex@example.com",
      password: "Password123",
      confirmPassword: "Password456",
    },
  });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /do not match/i);
});

test("5. weak passwords are rejected", async () => {
  for (const pw of ["short1A", "alllowercase1", "ALLUPPERCASE1", "NoNumbersHere"]) {
    const res = await request("/api/auth/register", {
      method: "POST",
      body: { name: "Alex", email: "alex@example.com", password: pw, confirmPassword: pw },
    });
    assert.equal(res.status, 400);
  }
});

test("6. successful login sets HttpOnly SameSite cookie and persists session across requests", async () => {
  await request("/api/auth/register", {
    method: "POST",
    body: { name: "Alex", email: "alex@example.com", password: "Password123", confirmPassword: "Password123" },
  });

  const loginRes = await request("/api/auth/login", {
    method: "POST",
    body: { email: "alex@example.com", password: "Password123" },
  });
  assert.equal(loginRes.status, 200);
  const setCookie = loginRes.headers.get("set-cookie") || "";
  assert.match(setCookie, /briefready_token=/);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);

  const cookie = extractCookie(loginRes);
  const meRes = await request("/api/auth/me", { cookie });
  assert.equal(meRes.status, 200);
  const me = await meRes.json();
  assert.equal(me.user.email, "alex@example.com");
  assert.equal(me.user.passwordHash, undefined);
});

test("7. invalid login credentials return identical generic 401 without leaking account existence", async () => {
  await request("/api/auth/register", {
    method: "POST",
    body: { name: "Alex", email: "alex@example.com", password: "Password123", confirmPassword: "Password123" },
  });

  const wrongEmail = await request("/api/auth/login", {
    method: "POST",
    body: { email: "unknown@example.com", password: "Password123" },
  });
  const wrongPw = await request("/api/auth/login", {
    method: "POST",
    body: { email: "alex@example.com", password: "WrongPassword123" },
  });

  assert.equal(wrongEmail.status, 401);
  assert.equal(wrongPw.status, 401);
  assert.equal((await wrongEmail.json()).error, "Invalid email or password.");
  assert.equal((await wrongPw.json()).error, "Invalid email or password.");
});

test("8. logout clears the session cookie", async () => {
  await request("/api/auth/register", {
    method: "POST",
    body: { name: "Alex", email: "alex@example.com", password: "Password123", confirmPassword: "Password123" },
  });
  const loginRes = await request("/api/auth/login", {
    method: "POST",
    body: { email: "alex@example.com", password: "Password123" },
  });
  const cookie = extractCookie(loginRes);

  const logoutRes = await request("/api/auth/logout", { method: "POST", cookie });
  assert.equal(logoutRes.status, 200);
  const clearedHeader = logoutRes.headers.get("set-cookie") || "";
  assert.match(clearedHeader, /briefready_token=;/);
});

test("9. unauthenticated requests to protected endpoints return 401", async () => {
  for (const [method, path] of [
    ["GET", "/api/auth/me"],
    ["PATCH", "/api/auth/me"],
    ["GET", "/api/projects"],
    ["POST", "/api/projects"],
    ["POST", "/api/analyze"],
    ["POST", "/api/ask"],
    ["POST", "/api/criteria"],
    ["POST", "/api/contradictions"],
  ]) {
    const res = await request(path, { method, body: method === "GET" ? undefined : {} });
    assert.equal(res.status, 401, `${method} ${path} should require auth`);
  }
});

test("10. expired or invalid JWT cookies are rejected gracefully with 401 and cleared", async () => {
  const expiredToken = jwt.sign(
    { sub: "507f1f77bcf86cd799439011", email: "alex@example.com" },
    process.env.JWT_SECRET,
    { expiresIn: -10 }
  );
  const expRes = await request("/api/auth/me", { cookie: `briefready_token=${expiredToken}` });
  assert.equal(expRes.status, 401);
  assert.match((await expRes.json()).error, /expired/i);
  assert.match(expRes.headers.get("set-cookie") || "", /briefready_token=;/);

  const badRes = await request("/api/auth/me", { cookie: "briefready_token=not.a.valid.jwt" });
  assert.equal(badRes.status, 401);
  assert.match((await badRes.json()).error, /invalid session/i);
});

test("11. user isolation: User A cannot view, modify, or delete User B's projects", async () => {
  await request("/api/auth/register", {
    method: "POST",
    body: { name: "User A", email: "usera@example.com", password: "Password123", confirmPassword: "Password123" },
  });
  await request("/api/auth/register", {
    method: "POST",
    body: { name: "User B", email: "userb@example.com", password: "Password123", confirmPassword: "Password123" },
  });

  const cookieA = extractCookie(
    await request("/api/auth/login", { method: "POST", body: { email: "usera@example.com", password: "Password123" } })
  );
  const cookieB = extractCookie(
    await request("/api/auth/login", { method: "POST", body: { email: "userb@example.com", password: "Password123" } })
  );

  // User A creates a project
  const createRes = await request("/api/projects", { method: "POST", cookie: cookieA, body: SAMPLE_PROJECT });
  assert.equal(createRes.status, 201);
  const { project: projA } = await createRes.json();

  // User B's list does NOT contain User A's project
  const listB = await (await request("/api/projects", { cookie: cookieB })).json();
  assert.equal(listB.projects.length, 0);

  // User B cannot GET, PATCH, or DELETE User A's project
  assert.equal((await request(`/api/projects/${projA.id}`, { cookie: cookieB })).status, 403);
  assert.equal(
    (await request(`/api/projects/${projA.id}`, { method: "PATCH", cookie: cookieB, body: { title: "Hacked" } })).status,
    403
  );
  assert.equal((await request(`/api/projects/${projA.id}`, { method: "DELETE", cookie: cookieB })).status, 403);

  // User A still sees and can update/delete their own project
  const getA = await request(`/api/projects/${projA.id}`, { cookie: cookieA });
  assert.equal(getA.status, 200);
  const patchA = await request(`/api/projects/${projA.id}`, {
    method: "PATCH",
    cookie: cookieA,
    body: { title: "Updated Bakery Portal" },
  });
  assert.equal(patchA.status, 200);
  assert.equal((await patchA.json()).project.title, "Updated Bakery Portal");
});

test("12. safe localStorage import avoids duplicates and isolates imported projects to the authenticated user", async () => {
  await request("/api/auth/register", {
    method: "POST",
    body: { name: "Alex", email: "alex@example.com", password: "Password123", confirmPassword: "Password123" },
  });
  const cookie = extractCookie(
    await request("/api/auth/login", { method: "POST", body: { email: "alex@example.com", password: "Password123" } })
  );

  const first = await request("/api/projects/import", {
    method: "POST",
    cookie,
    body: { projects: [{ ...SAMPLE_PROJECT, id: "legacy-1" }] },
  });
  assert.equal(first.status, 200);
  assert.equal((await first.json()).importedCount, 1);

  // Re-importing the same legacy-1 id should skip the duplicate
  const second = await request("/api/projects/import", {
    method: "POST",
    cookie,
    body: { projects: [{ ...SAMPLE_PROJECT, id: "legacy-1" }] },
  });
  assert.equal(second.status, 200);
  const secondData = await second.json();
  assert.equal(secondData.importedCount, 0);
  assert.equal(secondData.projects.length, 1);
});

test("13. CSRF guard blocks state-changing requests from disallowed browser origins", async () => {
  const res = await request("/api/auth/login", {
    method: "POST",
    body: { email: "alex@example.com", password: "Password123" },
    headers: { Origin: "https://evil.example" },
  });
  assert.equal(res.status, 403);
});

test("trace persists, records the session user and is owner-only", async () => {
  const signIn = async (email) =>
  {
    await request("/api/auth/register", { method: "POST", body: { name: "Asha", email, password: "Passw0rd!234", confirmPassword: "Passw0rd!234" } });
    return extractCookie(await request("/api/auth/login", { method: "POST", body: { email, password: "Passw0rd!234" } }));
  };
  const headers = { "X-Requested-With": "BriefReady" };
  const owner = await signIn("owner@example.com");
  const other = await signIn("other@example.com");
  const created = await request("/api/projects", { method: "POST", cookie: owner, headers, body: SAMPLE_PROJECT });
  const { project, error } = await created.json();
  assert.equal(created.status, 201, error);
  const path = `/api/projects/${project.id}/trace`;
  const change = { action: "edit", reqId: "REQ-001", title: "Pages", description: "Menu and contact", status: "Open", by: "Forged" };
  assert.equal((await request(path, { method: "POST", cookie: owner, headers, body: change })).status, 200);
  const { trace } = await (await request(path, { cookie: owner })).json();
  assert.equal(trace.reqs[0].versions.length, 2);
  assert.equal(trace.reqs[0].versions[1].by, "Asha");
  assert.equal((await request(path, { cookie: other })).status, 403);
  assert.equal((await request(path, { method: "POST", cookie: other, headers, body: change })).status, 403);
  assert.equal((await request(path)).status, 401);
});
