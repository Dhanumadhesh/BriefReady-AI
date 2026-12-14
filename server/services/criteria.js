import { generateValidatedJSON } from "./analyzer.js";
import { CRITERIA_SYSTEM_PROMPT, buildCriteriaUserContent } from "./prompts.js";
import { conflictFor } from "./contradictions.js";

export const MAX_REQUIREMENTS = 40;
const MAX_CRITERIA = 8;
const MAX_LENGTH = 300;

const text = (v) => (typeof v === "string" ? v.trim().slice(0, MAX_LENGTH) : "");
const numbersIn = (s) => String(s).replace(/(\d),(?=\d{3})/g, "$1").match(/\d+(?:\.\d+)?/g) ?? [];

/**
 * Cleans the AI output and ties every result back to its confirmed requirement.
 * The requirement text and quote come from OUR data, never from the AI.
 * Throws SyntaxError if nothing usable came back (the caller retries).
 */
export function validateCriteria(raw, confirmed, held = new Map()) {
  if (!Array.isArray(raw?.results)) throw new SyntaxError("No results list");

  const byId = new Map();
  for (const r of raw.results) {
    if (r && typeof r.id === "string" && !byId.has(r.id)) byId.set(r.id, r);
  }

  const seen = new Set(); // no repeated criterion, even across requirements
  let removedCriteria = 0;
  let answered = 0;

  const items = confirmed.map((req, index) => {
    const result = byId.get(`R${index + 1}`);
    const base = { index, requirement: req.requirement, source_quote: req.source_quote, criteria: [], reason: "" };

    // Part of an unresolved contradiction: writing criteria would silently pick a side
    if (held.has(index)) return { ...base, status: "conflict", reason: held.get(index) };

    if (result?.sufficient === false) {
      answered++;
      return { ...base, status: "insufficient", reason: text(result.reason) || "There is not enough detail to write a testable criterion." };
    }

    // A number the client never gave (such as "within 3 seconds") is an invented detail
    const allowed = new Set(numbersIn(`${req.requirement} ${req.source_quote}`));

    for (const entry of Array.isArray(result?.criteria) ? result.criteria : []) {
      const criterion = text(entry).replace(/^(?:\d+[.)]|[-*•])\s+/, "");
      const key = criterion.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      if (!key || seen.has(key)) continue;
      if (numbersIn(criterion).some((n) => !allowed.has(n))) {
        removedCriteria++;
        continue;
      }
      if (base.criteria.length >= MAX_CRITERIA) break;
      seen.add(key);
      base.criteria.push(criterion);
    }

    if (base.criteria.length === 0) {
      return { ...base, status: "empty", reason: "No usable criteria were returned for this requirement." };
    }
    answered++;
    return { ...base, status: "ok" };
  });

  if (answered === 0 && removedCriteria === 0 && held.size < confirmed.length) throw new SyntaxError("No result matched a requirement");

  return { items, removedCriteria };
}

export function draftCriteria(analysis, { requestText = "", conflicts = [] } = {}) {
  const confirmed = analysis.confirmed;

  // Requirements that touch an unresolved contradiction get no criteria until the user resolves it
  const held = new Map();
  confirmed.forEach((c, i) => {
    const conflict = conflictFor(c.source_quote, requestText, conflicts);
    if (conflict) {
      held.set(i, `Held back: this requirement is part of an unresolved contradiction (${conflict.explanation || "see the Contradiction Detection tab"}). Resolve it with the client first.`);
    }
  });

  const requirements = confirmed
    .map((c, i) => ({ id: `R${i + 1}`, requirement: c.requirement, source_quote: c.source_quote, index: i }))
    .filter((r) => !held.has(r.index))
    .map(({ index, ...r }) => { void index; return r; });

  // Nothing left to ask the AI about
  if (requirements.length === 0) {
    return Promise.resolve({ items: validateCriteria({ results: [] }, confirmed, held).items, removedCriteria: 0 });
  }

  // Sent only as a "do not decide these" list
  const openPoints = [
    ...analysis.unclear.map((u) => `${u.requirement}: ${u.why_unclear}`),
    ...analysis.vague_terms.map((v) => `Meaning of "${v.term}"`),
    ...analysis.missing.map((m) => m.decision),
    ...conflicts.map((c) => `Unresolved contradiction between "${c.statement_a}" and "${c.statement_b}"`),
  ];

  return generateValidatedJSON({
    systemInstruction: CRITERIA_SYSTEM_PROMPT,
    userText: buildCriteriaUserContent({ requirements, openPoints }),
    validate: (json) => validateCriteria(json, confirmed, held),
  });
}
