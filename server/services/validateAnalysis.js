const TBC = "To be confirmed";
const PRIORITY_ORDER = ["High", "Medium", "Low"];

// Make text comparable: unify smart quotes/dashes, collapse spaces, ignore case.
export function normalize(s) {
  return String(s)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const text = (v, max = 600) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const list = (v) => (Array.isArray(v) ? v : []);
const textList = (v, max = 20) =>
  list(v).map((x) => text(x)).filter(Boolean).slice(0, max);

// Optional label linking entries about the same decision (used by the readiness score).
// Left out entirely when the AI gives none, so older analyses keep their shape.
const issueKey = (v) => {
  const key = text(v, 60).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
  return key ? { issue_key: key } : {};
};

/**
 * Cleans the AI output and verifies quotes.
 * Returns { analysis, removedItems }.
 * Throws SyntaxError if the data is unusable (the caller may retry).
 */
export function validateAnalysis(raw, originalText) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new SyntaxError("Analysis is not an object");
  }

  const source = normalize(originalText);
  let removedItems = 0;

  // A quote is valid only if it truly appears in the client's request.
  const quoteIsReal = (quote) => {
    const q = normalize(quote);
    return q.length >= 3 && source.includes(q);
  };

  // Keep an item only if it passes the check; count the ones we drop.
  const keepIf = (items, check) =>
    items.filter((item) => {
      const ok = check(item);
      if (!ok) removedItems++;
      return ok;
    });

  const confirmed = keepIf(
    list(raw.confirmed).map((i) => ({
      requirement: text(i?.requirement),
      source_quote: text(i?.source_quote, 1000),
    })),
    (i) => i.requirement && quoteIsReal(i.source_quote)
  );

  const unclear = keepIf(
    list(raw.unclear).map((i) => ({
      requirement: text(i?.requirement),
      source_quote: text(i?.source_quote, 1000),
      why_unclear: text(i?.why_unclear),
      ...issueKey(i?.issue_key),
    })),
    (i) => i.requirement && i.why_unclear && quoteIsReal(i.source_quote)
  );

  const vagueTerms = keepIf(
    list(raw.vague_terms).map((i) => ({
      term: text(i?.term, 200),
      source_quote: text(i?.source_quote, 1000),
      clarification: text(i?.clarification),
      ...issueKey(i?.issue_key),
    })),
    (i) => i.term && i.clarification && quoteIsReal(i.source_quote)
  );

  // "Missing" items have no quote (they are NOT in the text), so we only check the shape.
  const missing = list(raw.missing)
    .map((i) => ({ decision: text(i?.decision, 200), why_needed: text(i?.why_needed), ...issueKey(i?.issue_key) }))
    .filter((i) => i.decision && i.why_needed)
    .slice(0, 15);

  const brief = raw.project_brief && typeof raw.project_brief === "object" ? raw.project_brief : {};
  const projectBrief = {
    objective: text(brief.objective) || TBC,
    target_users: text(brief.target_users) || TBC,
    features: textList(brief.features),
    constraints: textList(brief.constraints),
    timeline: text(brief.timeline) || TBC,
    deliverables: textList(brief.deliverables),
  };

  const questions = list(raw.clarification_questions)
    .map((q) => ({
      priority: PRIORITY_ORDER.includes(q?.priority) ? q.priority : "Medium",
      question: text(q?.question),
      ...issueKey(q?.issue_key),
    }))
    .filter((q) => q.question)
    .sort((a, b) => PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority))
    .slice(0, 10);

  return {
    analysis: {
      is_project_request: raw.is_project_request !== false,
      confirmed,
      unclear,
      missing,
      vague_terms: vagueTerms,
      project_brief: projectBrief,
      checklist: textList(raw.checklist),
      clarification_questions: questions,
    },
    removedItems,
  };
}