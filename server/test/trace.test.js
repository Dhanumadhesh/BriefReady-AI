import { test } from "node:test";
import assert from "node:assert/strict";
import { syncTrace, applyAction } from "../services/trace.js";

const user = { name: "Tester" };
const project = {
  requestText: "Users register. Users log in.",
  analysis: {
    confirmed: [{ requirement: "Register", source_quote: "Users register" }, { requirement: "Login", source_quote: "Users log in" }],
    unclear: [],
  },
  acceptance: { items: [{ index: 0, criteria: [{ id: "a", text: "x" }] }] },
};
const fresh = () => syncTrace(project, user);
const edit = (t, title) => applyAction(t, { action: "edit", reqId: "REQ-001", title, description: title, status: "Open" }, user);

test("IDs are stable across edits and re-sync", () => {
  const t = edit(fresh(), "Register by email");
  const again = syncTrace({ ...project, trace: t }, user);
  assert.deepEqual(again.reqs.map((r) => r.id), ["REQ-001", "REQ-002"]);
  assert.equal(again.reqs[0].title, "Register by email");
  assert.equal(again.criteria.a.id, "AC-001");
  assert.equal(again.reqs[0].quote, "Users register");
});

test("dependencies reject self, duplicate and circular links", () => {
  const t = fresh();
  const add = (reqId, dependsOn) => applyAction(t, { action: "addDep", reqId, dependsOn }, user);
  assert.throws(() => add("REQ-001", "REQ-001"), /itself/);
  add("REQ-002", "REQ-001");
  assert.throws(() => add("REQ-002", "REQ-001"), /already/);
  assert.throws(() => add("REQ-001", "REQ-002"), /circular/);
  applyAction(t, { action: "removeDep", reqId: "REQ-002", dependsOn: "REQ-001" }, user);
  assert.deepEqual(t.reqs[1].deps, []);
});

test("restore adds a version and keeps history", () => {
  const t = edit(edit(fresh(), "Two"), "Three");
  applyAction(t, { action: "restore", reqId: "REQ-001", version: 1 }, user);
  const r = t.reqs[0];
  assert.deepEqual(r.versions.map((v) => v.title), ["Register", "Two", "Three", "Register"]);
  assert.equal(r.quote, "Users register");
  assert.ok(r.review);
});
