import { test } from "node:test";
import assert from "node:assert/strict";
import { computeReadiness } from "../src/lib/readiness.js";

const analysis = (over = {}) => ({
  confirmed: [], unclear: [], missing: [], vague_terms: [], clarification_questions: [], ...over,
});
const confirmed = (n) => Array.from({ length: n }, (_, i) => ({ requirement: `Feature ${i}` }));
const missing = (decision, issue_key) => ({ decision, why_needed: "Needed.", issue_key });
const unclear = (requirement, source_quote, issue_key) => ({ requirement, source_quote, why_unclear: "Vague.", issue_key });
const ask = (question, priority = "High", issue_key) => ({ question, priority, issue_key });

test("fully confirmed project scores 100 and is Ready", () => {
  const r = computeReadiness(analysis({ confirmed: confirmed(4) }));
  assert.equal(r.score, 100);
  assert.equal(r.level.id, "ready");
});

test("each category deducts, confirmed gives credit", () => {
  const r = computeReadiness(analysis({
    confirmed: confirmed(2),
    missing: [missing("Budget")],
    unclear: [unclear("Payments", "pay somehow")],
    vague_terms: [{ term: "modern", source_quote: "a modern site", clarification: "Ask." }],
  }));
  assert.equal(r.score, 100 - 6 - 5 - 2 + 4);
});

test("same issue_key across categories and questions is deducted once", () => {
  const r = computeReadiness(analysis({
    confirmed: confirmed(1),
    missing: [missing("Launch date", "deadline")],
    unclear: [unclear("Timing", "soon", "deadline")],
    vague_terms: [{ term: "ASAP", source_quote: "ASAP", clarification: "Ask.", issue_key: "deadline" }],
    clarification_questions: [ask("By when?", "High", "deadline"), ask("Is the date firm?", "High", "deadline")],
  }));
  assert.equal(r.issues.length, 1);
  assert.equal(r.score, 100 - 6 - 4 + 2);
});

test("older analyses without keys are matched by wording", () => {
  const r = computeReadiness(analysis({
    confirmed: confirmed(1),
    missing: [missing("Budget")],
    unclear: [unclear("Payment method", "pay somehow")],
    vague_terms: [{ term: "somehow", source_quote: "somehow", clarification: "Ask." }],
    clarification_questions: [ask("What is your budget?"), ask("Which payment method should customers use?")],
  }));
  assert.equal(r.issues.length, 2);
  assert.equal(r.score, 100 - 6 - 5 - 8 + 2);
});

test("two entries in one category are never merged", () => {
  const r = computeReadiness(analysis({ missing: [missing("Budget", "x"), missing("Hosting", "x")] }));
  assert.equal(r.issues.length, 2);
});

test("unlinked High question costs only the extra; unlinked Low costs nothing", () => {
  const r = computeReadiness(analysis({
    confirmed: confirmed(1),
    clarification_questions: [ask("Who owns the domain?"), ask("Favourite colour?", "Low")],
  }));
  assert.equal(r.score, 100 - 4 + 2);
});

test("a high score with an open High question is not Ready", () => {
  const r = computeReadiness(analysis({ confirmed: confirmed(5), clarification_questions: [ask("Who hosts it?")] }));
  assert.equal(r.score, 100);
  assert.equal(r.level.id, "clarify");
});

test("score stays within 0 to 100 and the breakdown adds up", () => {
  const cases = [
    analysis(),
    analysis({ missing: Array.from({ length: 15 }, (_, i) => missing(`Topic${i}`)), clarification_questions: [] }),
    analysis({ confirmed: confirmed(20), missing: Array.from({ length: 40 }, (_, i) => missing(`Topic${i}`)) }),
    analysis({ confirmed: confirmed(3), unclear: [unclear("Search", "search")] }),
  ];
  for (const input of cases) {
    const r = computeReadiness(input);
    assert.ok(r.score >= 0 && r.score <= 100);
    const sum = 100 + r.rows.reduce((s, row) => s + row.points, 0) + r.credit + (r.adjustment?.points ?? 0);
    assert.equal(sum, r.score);
  }
});

test("nothing confirmed is capped at 40 and Not Ready", () => {
  const r = computeReadiness(analysis());
  assert.equal(r.score, 40);
  assert.equal(r.level.id, "not-ready");
});

test("damaged data returns null; junk entries are ignored", () => {
  assert.equal(computeReadiness(null), null);
  assert.equal(computeReadiness({ confirmed: [] }), null);
  const r = computeReadiness(analysis({ confirmed: [null], missing: [null, {}], clarification_questions: [null] }));
  assert.equal(r.issues.length, 0);
});
