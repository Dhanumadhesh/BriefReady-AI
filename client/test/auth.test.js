import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { getPasswordStrength, validateLoginForm, validateRegisterForm } from "../src/lib/validation.js";
import {
  KEYS,
  clearLegacyLocalProjects,
  getLegacyDismissedKey,
  getLegacyLocalProjects,
  getUserActiveKey,
} from "../src/lib/storage.js";

// Lightweight localStorage polyfill for Node unit tests
function installMockStorage() {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
}

beforeEach(() => {
  installMockStorage();
});

test("validateRegisterForm accepts valid registration fields", () => {
  const res = validateRegisterForm({
    name: "Alex Morgan",
    email: "alex@studio.com",
    password: "Password123",
    confirmPassword: "Password123",
  });
  assert.equal(res.valid, true);
  assert.deepEqual(res.errors, {});
});

test("validateRegisterForm catches missing fields, invalid email, weak password, and mismatch", () => {
  const empty = validateRegisterForm({ name: "", email: "", password: "", confirmPassword: "" });
  assert.equal(empty.valid, false);
  assert.ok(empty.errors.name);
  assert.ok(empty.errors.email);
  assert.ok(empty.errors.password);
  assert.ok(empty.errors.confirmPassword);

  const badEmail = validateRegisterForm({
    name: "Alex",
    email: "invalid-email",
    password: "Password123",
    confirmPassword: "Password123",
  });
  assert.equal(badEmail.valid, false);
  assert.match(badEmail.errors.email, /valid email/i);

  const weakPw = validateRegisterForm({
    name: "Alex",
    email: "alex@studio.com",
    password: "weak",
    confirmPassword: "weak",
  });
  assert.equal(weakPw.valid, false);
  assert.ok(weakPw.errors.password);

  const mismatch = validateRegisterForm({
    name: "Alex",
    email: "alex@studio.com",
    password: "Password123",
    confirmPassword: "Password456",
  });
  assert.equal(mismatch.valid, false);
  assert.match(mismatch.errors.confirmPassword, /match/i);
});

test("getPasswordStrength scores password rules accurately", () => {
  assert.equal(getPasswordStrength("abc").score, 1);
  assert.equal(getPasswordStrength("Password1").score, 4);
  assert.equal(getPasswordStrength("Password1").label, "Strong");
});

test("validateLoginForm validates email and password", () => {
  assert.equal(validateLoginForm({ email: "alex@studio.com", password: "secret" }).valid, true);
  const bad = validateLoginForm({ email: "bad", password: "" });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.email);
  assert.ok(bad.errors.password);
});

test("legacy localStorage helper preserves Round 2 sessions and scopes active project keys by user", () => {
  const validSession = {
    id: "old-1",
    requestText: "Need a bakery site with menu and Stripe checkout.",
    analysis: {
      confirmed: [],
      unclear: [],
      missing: [],
      vague_terms: [],
      clarification_questions: [],
      project_brief: { objective: "Bakery site" },
      checklist: [],
    },
    brief: { objective: "Bakery site" },
    checklist: [],
  };
  localStorage.setItem(KEYS.history, JSON.stringify([validSession]));

  const found = getLegacyLocalProjects();
  assert.equal(found.length, 1);
  assert.equal(found[0].id, "old-1");

  // Keys are isolated per user ID
  assert.notEqual(getUserActiveKey("userA"), getUserActiveKey("userB"));
  assert.notEqual(getLegacyDismissedKey("userA"), getLegacyDismissedKey("userB"));

  // Explicit clear removes legacy keys only when invoked
  clearLegacyLocalProjects();
  assert.equal(getLegacyLocalProjects().length, 0);
});
