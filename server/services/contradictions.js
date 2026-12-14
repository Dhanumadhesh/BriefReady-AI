import { generateValidatedJSON } from "./analyzer.js";
import { CONTRADICTION_SYSTEM_PROMPT, buildContradictionUserContent } from "./prompts.js";
import { normalize } from "./validateAnalysis.js";

export const MAX_CONTRADICTIONS = 8;
const MAX_CONFLICTS_FOR_CRITERIA = 12;
const MIN_QUOTE = 8; // a few characters are not enough to prove a statement exists
const SEVERITIES = ["High", "Medium", "Low"];

const text = (v, max = 600) => (typeof v === "string" ? v.trim().slice(0, max) : "");

const escapeChar = (ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function charPattern(ch) {
  if ("'’‘".includes(ch)) return "['’‘]";
  if ('"“”'.includes(ch)) return '[“”"]';
  if ("-–—".includes(ch)) return "[-–—]";
  return escapeChar(ch);
}

/**
 * Finds a quote inside the client's request, ignoring case, spacing and smart quotes
 * (the same tolerance the analysis uses). Returns [start, end] or null.
 * The range lets us hand back the client's ORIGINAL characters, not the AI's copy.
 */
export function locateQuote(requestText, quote) {
  const q = text(quote, 1000);
  if (normalize(q).length < MIN_QUOTE || !normalize(requestText).includes(normalize(q))) return null;

  const exact = requestText.indexOf(q);
  if (exact !== -1) return [exact, exact + q.length];

  const pattern = q
    .split(/\s+/)
    .map((token) => token.split("").map(charPattern).join(""))
    .join("\\s+");
  try {
    const match = new RegExp(pattern, "i").exec(requestText);
    if (match) return [match.index, match.index + match[0].length];
  } catch {
    /* fall through */
  }
  return null;
}

const intersects = (a, b) => a[0] < b[1] && b[0] < a[1];

// Two conflicts are the same when both of their statements sit on the same text, in either order.
const samePair = (x, y) =>
  (intersects(x.rangeA, y.rangeA) && intersects(x.rangeB, y.rangeB)) ||
  (intersects(x.rangeA, y.rangeB) && intersects(x.rangeB, y.rangeA));

/**
 * Cleans the AI output. Every statement must really exist in the request and is replaced
 * by the client's original wording. Incomplete, unsupported and duplicate entries are dropped.
 * Throws SyntaxError if the structure is unusable (the caller retries).
 */
export function validateContradictions(raw, requestText) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || !Array.isArray(raw.contradictions)) {
    throw new SyntaxError("No contradictions list");
  }

  const removed = { unsupported: 0, incomplete: 0, duplicate: 0, overflow: 0 };
  const kept = [];

  for (const entry of raw.contradictions) {
    const explanation = text(entry?.explanation);
    const question = text(entry?.clarification_question);
    if (!explanation || !question) {
      removed.incomplete++;
      continue;
    }

    const first = locateQuote(requestText, entry?.statement_a);
    const second = locateQuote(requestText, entry?.statement_b);
    // Missing or invented evidence is never shown. Two statements on the same text are not a conflict.
    if (!first || !second || intersects(first, second)) {
      removed.unsupported++;
      continue;
    }

    // Always call the statement that comes first in the request "A"
    const [rangeA, rangeB] = first[0] <= second[0] ? [first, second] : [second, first];
    const candidate = {
      rangeA,
      rangeB,
      statement_a: requestText.slice(...rangeA),
      statement_b: requestText.slice(...rangeB),
      explanation,
      affected_requirement: text(entry?.affected_requirement, 120),
      severity: SEVERITIES.includes(entry?.severity) ? entry.severity : "Medium",
      clarification_question: question,
    };

    if (kept.some((k) => samePair(k, candidate))) {
      removed.duplicate++;
      continue;
    }
    kept.push(candidate);
  }

  kept.sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) || a.rangeA[0] - b.rangeA[0]);
  removed.overflow = Math.max(0, kept.length - MAX_CONTRADICTIONS);

  const items = kept.slice(0, MAX_CONTRADICTIONS).map(({ rangeA, rangeB, ...rest }, i) => {
    void rangeA;
    void rangeB;
    return { id: `C${i + 1}`, ...rest };
  });

  const removedItems = removed.unsupported + removed.incomplete + removed.duplicate + removed.overflow;
  return {
    items,
    // Only "insufficient" when the AI said so AND found nothing verifiable
    insufficient: raw.enough_information === false && items.length === 0,
    removed,
    removedItems,
  };
}

export function detectContradictions(requestText) {
  return generateValidatedJSON({
    systemInstruction: CONTRADICTION_SYSTEM_PROMPT,
    userText: buildContradictionUserContent(requestText),
    validate: (json) => validateContradictions(json, requestText),
  });
}

/**
 * Cleans the unresolved contradictions the browser sends along with a criteria request.
 * Statements that are not in the request are ignored. Returns [{ statement_a, statement_b, explanation, rangeA, rangeB }].
 */
export function cleanConflicts(list, requestText) {
  if (!Array.isArray(list)) return [];
  const result = [];
  for (const c of list.slice(0, MAX_CONFLICTS_FOR_CRITERIA)) {
    const rangeA = locateQuote(requestText, c?.statement_a);
    const rangeB = locateQuote(requestText, c?.statement_b);
    if (!rangeA || !rangeB) continue;
    result.push({
      statement_a: requestText.slice(...rangeA),
      statement_b: requestText.slice(...rangeB),
      explanation: text(c?.explanation, 300),
      rangeA,
      rangeB,
    });
  }
  return result;
}

// Does this confirmed requirement's quote touch either side of an unresolved contradiction?
export function conflictFor(quote, requestText, conflicts) {
  const range = locateQuote(requestText, quote);
  if (!range) return null;
  return conflicts.find((c) => intersects(range, c.rangeA) || intersects(range, c.rangeB)) ?? null;
}
