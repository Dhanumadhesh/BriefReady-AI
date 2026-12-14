import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_NOTE_LENGTH, conflictSignature, conflictsForCriteria, countOpenHigh, countUnresolved, createContradictions,
  hasUserWork, isValidContradictions, setNote, setStatus,
} from "../src/lib/contradictions.js";
import { computeReadiness } from "../src/lib/readiness.js";
import { createAcceptance } from "../src/lib/criteria.js";

const A = "The website should be accessible only to registered users.";
const B = "Visitors should be able to purchase products without creating an account.";
const C = "The shop must work offline.";
const D = "All features need an active internet connection.";

const item = (over = {}) => ({
  id: "C1", statement_a: A, statement_b: B, explanation: "May conflict.", affected_requirement: "Checkout",
  severity: "High", clarification_question: "Which one applies?", ...over,
});
const response = (items = [item(), item({ id: "C2", statement_a: C, statement_b: D, severity: "Low" })]) => ({ items, insufficient: false, meta: { removedItems: 2 } });

test("creates a structure where nothing starts resolved and the quotes are untouched", () => {
  const c = createContradictions(response());
  assert.equal(isValidContradictions(c), true);
  assert.deepEqual(c.items.map((i) => [i.label, i.status, i.note]), [["C1", "unresolved", ""], ["C2", "unresolved", ""]]);
  assert.equal(c.items[0].statement_a, A);
  assert.equal(c.items[0].statement_b, B);
  assert.equal(c.removedItems, 2);
  assert.equal(countUnresolved(c), 2);
});

test("an AI response can never arrive pre-resolved, and a bad severity becomes Medium", () => {
  const c = createContradictions(response([item({ status: "resolved", note: "AI wrote this", severity: "Huge" })]));
  assert.equal(c.items[0].status, "unresolved");
  assert.equal(c.items[0].note, "");
  assert.equal(c.items[0].severity, "Medium");
});

test("an unexpected response shape is rejected with a friendly message", () => {
  for (const bad of [null, {}, { items: "x" }]) assert.throws(() => createContradictions(bad), /unexpected response/i);
});

test("marking Resolved / Unresolved is manual, changes only that item, and ignores invalid values", () => {
  const c = createContradictions(response());
  const resolved = setStatus(c, c.items[0].id, "resolved");
  assert.deepEqual(resolved.items.map((i) => i.status), ["resolved", "unresolved"]);
  assert.equal(c.items[0].status, "unresolved"); // original not mutated
  assert.deepEqual(setStatus(resolved, c.items[0].id, "unresolved").items.map((i) => i.status), ["unresolved", "unresolved"]);
  assert.equal(setStatus(c, c.items[0].id, "maybe"), c);
  assert.equal(resolved.items[0].statement_a, A); // the client's words are never edited
});

test("clarification notes can be written, edited and cleared, and are length limited", () => {
  let c = createContradictions(response());
  const id = c.items[1].id;
  c = setNote(c, id, "Client said guests may buy.");
  assert.equal(c.items[1].note, "Client said guests may buy.");
  assert.equal(c.items[0].note, "");
  c = setNote(c, id, "Client confirmed: registered only.");
  assert.equal(c.items[1].note, "Client confirmed: registered only.");
  c = setNote(c, id, "");
  assert.equal(c.items[1].note, "");
  assert.equal(setNote(c, id, "x".repeat(MAX_NOTE_LENGTH + 50)).items[1].note.length, MAX_NOTE_LENGTH);
});

test("checking again keeps status and notes for conflicts found again, even if A and B swap, and drops the rest", () => {
  let c = createContradictions(response());
  c = setNote(setStatus(c, c.items[0].id, "resolved"), c.items[0].id, "Confirmed by phone.");
  c = setNote(c, c.items[1].id, "Ask next week.");

  const again = createContradictions(response([item({ statement_a: B, statement_b: A, id: "C1" }), item({ id: "C2", statement_a: A, statement_b: D })]), c);
  assert.deepEqual([again.items[0].status, again.items[0].note], ["resolved", "Confirmed by phone."]);
  assert.deepEqual([again.items[1].status, again.items[1].note], ["unresolved", ""]); // a new conflict starts open
});

test("hasUserWork detects resolved items or notes only", () => {
  const c = createContradictions(response());
  assert.equal(hasUserWork(c), false);
  assert.equal(hasUserWork(setNote(c, c.items[0].id, "x")), true);
  assert.equal(hasUserWork(setStatus(c, c.items[0].id, "resolved")), true);
  assert.equal(hasUserWork(null), false);
});

test("damaged saved data is detected instead of crashing", () => {
  for (const bad of [null, {}, { items: [null] }, { items: [{ id: "x" }] }, { items: [{ ...createContradictions(response()).items[0], status: "done" }] }]) {
    assert.equal(isValidContradictions(bad), false);
  }
  assert.equal(countUnresolved(null), 0);
  assert.deepEqual(conflictsForCriteria(undefined), []);
});

test("only UNRESOLVED conflicts go to the criteria generator, and only their evidence", () => {
  let c = createContradictions(response());
  c = setStatus(c, c.items[0].id, "resolved");
  assert.deepEqual(conflictsForCriteria(c), [{ statement_a: C, statement_b: D, explanation: "May conflict." }]);
});

test("the open-conflict signature changes when a status changes, whatever the order", () => {
  const c = createContradictions(response());
  const before = conflictSignature(c);
  assert.notEqual(before, "");
  assert.notEqual(conflictSignature(setStatus(c, c.items[0].id, "resolved")), before);
  assert.equal(conflictSignature(null), "");
  assert.equal(conflictSignature(setStatus(setStatus(c, c.items[0].id, "resolved"), c.items[0].id, "unresolved")), before);
});

// ---------------- Project Readiness Score still works, and is not double-counted ----------------
const analysis = (over = {}) => ({
  confirmed: [{ requirement: "Feature 1" }, { requirement: "Feature 2" }], unclear: [], missing: [], vague_terms: [], clarification_questions: [], ...over,
});

test("readiness: with no contradiction input the result is exactly as before", () => {
  const r = computeReadiness(analysis());
  assert.equal(r.score, 100);
  assert.equal(r.level.id, "ready");
  assert.equal(r.openHighContradictions, 0);
  assert.equal(r.contradictionsChecked, false);
});

test("readiness: an unresolved High contradiction never changes the score, but blocks 'Ready'", () => {
  const base = computeReadiness(analysis({ missing: [{ decision: "Budget", why_needed: "x" }] }));
  const withHigh = computeReadiness(analysis({ missing: [{ decision: "Budget", why_needed: "x" }] }), { checked: true, openHigh: 2 });
  assert.equal(withHigh.score, base.score);
  assert.deepEqual(withHigh.rows, base.rows);

  const clean = computeReadiness(analysis(), { checked: true, openHigh: 0 });
  assert.equal(clean.level.id, "ready");
  const blocked = computeReadiness(analysis(), { checked: true, openHigh: 1 });
  assert.equal(blocked.score, 100);
  assert.equal(blocked.level.id, "clarify");
  assert.equal(blocked.openHighContradictions, 1);
});

test("readiness: resolving the contradiction restores 'Ready'; Medium/Low never block", () => {
  let c = createContradictions(response([item(), item({ id: "C2", statement_a: C, statement_b: D, severity: "Medium" })]));
  assert.equal(computeReadiness(analysis(), { checked: true, openHigh: countOpenHigh(c) }).level.id, "clarify");
  c = setStatus(c, c.items[0].id, "resolved");
  assert.equal(countOpenHigh(c), 0);
  assert.equal(computeReadiness(analysis(), { checked: true, openHigh: countOpenHigh(c) }).level.id, "ready");
});

test("readiness: bad contradiction input is ignored and Not Ready stays Not Ready", () => {
  assert.equal(computeReadiness(analysis(), { openHigh: "lots" }).level.id, "ready");
  assert.equal(computeReadiness(analysis(), { openHigh: -3 }).openHighContradictions, 0);
  assert.equal(computeReadiness(analysis({ confirmed: [] }), { checked: true, openHigh: 1 }).level.id, "not-ready");
  assert.equal(computeReadiness(null, { openHigh: 1 }), null);
});

// ---------------- Acceptance criteria ----------------
test("criteria: conflict-held items keep their reason, and the contradiction fingerprint is stored", () => {
  const a = createAcceptance(
    { items: [{ index: 0, requirement: "Registered only", source_quote: A, status: "conflict", reason: "Held back.", criteria: [] }], meta: {} },
    "sig"
  );
  assert.equal(a.conflictSig, "sig");
  assert.equal(a.items[0].status, "conflict");
  assert.equal(a.items[0].reason, "Held back.");
  assert.deepEqual(a.items[0].criteria, []);
  assert.equal(createAcceptance({ items: [] }).conflictSig, "");
});
