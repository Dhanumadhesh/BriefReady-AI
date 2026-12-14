// Project Readiness Score: a transparent, rule-based calculation (not an AI score).
// It uses only what is already in the analysis. Gemini never chooses the number.
//
//   score = 100 - deductions + confirmed credit, kept between 0 and 100
//
// No imports on purpose, so `npm test` can run this file directly in Node.

export const WEIGHTS = {
  missing: 6, // a decision the client never mentioned
  unclear: 5, // mentioned, but too vague to build
  vague: 2, // subjective wording
  highQuestion: 4, // extra, once per issue with a High-priority question
  confirmedCredit: 2, // given back per confirmed requirement...
  maxConfirmedCredit: 10, // ...up to this many points
};

export const READY_MIN = 80;
export const CLARIFY_MIN = 50;
export const NO_CONFIRMED_CAP = 40; // nothing confirmed = nothing to build yet

const REQUIRED_LISTS = ["confirmed", "unclear", "missing", "vague_terms", "clarification_questions"];

// Words too common to show that two entries are about the same thing
const STOP_WORDS = new Set(
  (
    "a an and are any as at be by can could do does for from have how i if in is it its like of on or our should so that the their them " +
    "there these this to we what when which who will with would you your need needed want please client project website site app " +
    "specific detail details information requirement requirements preference preferences method type"
  ).split(" ")
);

const str = (v) => (typeof v === "string" ? v.trim() : "");
const normalize = (v) => str(v).toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ");

// Significant words, with a very light plural trim ("payments" -> "payment")
function words(v) {
  const found = normalize(v).match(/[\p{L}\p{N}]+/gu) ?? [];
  return new Set(
    found
      .map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w))
      .filter((w) => w.length > 1 && !STOP_WORDS.has(w))
  );
}

const shared = (a, b) => [...a].filter((w) => b.has(w)).length;

// Fallback when labels are absent: do two short titles mostly use the same words?
function similarTitles(a, b) {
  const x = words(a);
  const y = words(b);
  const smallest = Math.min(x.size, y.size);
  return smallest > 0 && shared(x, y) / smallest >= 0.6;
}

// Is this entry the same problem as an issue we already have?
function sameIssue(issue, entry) {
  // One issue never absorbs two entries of one category: those are separate problems
  if (issue.parts.some((p) => p.cat === entry.cat)) return false;
  if (entry.key && issue.keys.has(entry.key)) return true;
  // Both labelled, but differently: trust the labels
  if (entry.key && issue.keys.size > 0) return false;

  return issue.parts.some((p) => {
    // A vague word that sits inside an unclear quote is the same problem
    const [vague, other] = entry.cat === "vague" ? [entry, p] : [p, entry];
    if (vague.cat === "vague" && other.cat === "unclear" && normalize(other.quote).includes(normalize(vague.title))) {
      return true;
    }
    return similarTitles(p.title, entry.title);
  });
}

// Which issue is this clarification question about? Returns undefined if none.
function issueForQuestion(issues, question) {
  if (question.key) {
    const byKey = issues.find((i) => i.keys.has(question.key));
    if (byKey) return byKey;
  }

  const q = words(question.text);
  let best;
  let bestScore = 0;
  for (const issue of issues) {
    if (question.key && issue.keys.size > 0) continue; // labelled differently
    for (const part of issue.parts) {
      const title = words(part.title);
      const hits = shared(title, q);
      const ratio = title.size ? hits / title.size : 0;
      if ((hits >= 2 || ratio >= 0.6) && hits + ratio > bestScore) {
        best = issue;
        bestScore = hits + ratio;
      }
    }
  }
  return best;
}

// Merge every finding and question into a list of distinct unresolved issues.
function collectIssues(analysis) {
  const entries = (items, cat, titleField, detailField) =>
    items
      .filter((i) => str(i?.[titleField]))
      .map((i) => ({
        cat,
        title: str(i[titleField]),
        detail: str(i[detailField]),
        quote: str(i.source_quote),
        key: normalize(i.issue_key),
      }));

  const issues = [];
  const addIssue = (part) => {
    const issue = { parts: part ? [part] : [], keys: new Set(), questions: [] };
    if (part?.key) issue.keys.add(part.key);
    issues.push(issue);
    return issue;
  };

  // Heaviest category first, so it leads the issue
  const all = [
    ...entries(analysis.missing, "missing", "decision", "why_needed"),
    ...entries(analysis.unclear, "unclear", "requirement", "why_unclear"),
    ...entries(analysis.vague_terms, "vague", "term", "clarification"),
  ];
  for (const entry of all) {
    const match = issues.find((i) => sameIssue(i, entry));
    if (!match) {
      addIssue(entry);
      continue;
    }
    match.parts.push(entry);
    if (entry.key) match.keys.add(entry.key);
  }

  for (const raw of analysis.clarification_questions) {
    const question = { text: str(raw?.question), priority: raw?.priority, key: normalize(raw?.issue_key) };
    if (!question.text) continue;

    let issue =
      issueForQuestion(issues, question) ??
      issues.find((i) => i.questions.some((q) => normalize(q.text) === normalize(question.text)));

    if (!issue) {
      if (question.priority !== "High") continue; // unlinked lower priority: no effect on the score
      issue = addIssue(null); // a High question that matches no finding is its own issue
      if (question.key) issue.keys.add(question.key);
    }
    issue.questions.push(question);
  }

  return issues;
}

// Turns a merged issue into what the UI shows, including its deduction.
function describe(issue, index) {
  const lead = issue.parts[0];
  const highPriority = issue.questions.some((q) => q.priority === "High");
  const base = lead ? WEIGHTS[lead.cat] : 0; // only the heaviest category counts
  const extra = highPriority ? WEIGHTS.highQuestion : 0;
  const question = issue.questions.find((q) => q.priority === "High") ?? issue.questions[0];

  let action;
  if (question) action = `Ask the client: “${question.text}”`;
  else if (lead.cat === "missing") action = `Ask the client to decide: ${lead.title}.`;
  else if (lead.cat === "unclear") action = `Ask the client for the exact details of: ${lead.title}.`;
  else action = `Ask the client what they mean by “${lead.title}” and agree a measurable target.`;

  return {
    id: `issue-${index}`,
    title: lead ? lead.title : question.text,
    detail: lead?.detail ?? "",
    category: lead?.cat ?? "question",
    categories: issue.parts.map((p) => p.cat),
    highPriority,
    base,
    extra,
    points: base + extra,
    action,
  };
}

function levelFor(score, openHigh, confirmed, openHighContradictions = 0) {
  if (score < CLARIFY_MIN || confirmed === 0) return { id: "not-ready", label: "Not Ready" };
  // An unresolved high-severity contradiction blocks "Ready", just like an open high-priority question
  if (score < READY_MIN || openHigh > 0 || openHighContradictions > 0) return { id: "clarify", label: "Needs Clarification" };
  return { id: "ready", label: "Ready" };
}

/**
 * Returns the score, level, breakdown and unresolved issues,
 * or null if the analysis data is incomplete or damaged.
 *
 * `contradictions` is optional: { checked, openHigh }. It never changes the score number
 * (a contradiction is a different kind of problem, so nothing is counted twice). It only
 * stops the level from reading "Ready" while a high-severity contradiction is unresolved.
 */
export function computeReadiness(analysis, contradictions = {}) {
  if (!analysis || !REQUIRED_LISTS.every((k) => Array.isArray(analysis[k]))) return null;

  const issues = collectIssues(analysis)
    .map(describe)
    .sort((a, b) => b.points - a.points);
  const confirmed = analysis.confirmed.filter((c) => str(c?.requirement)).length;

  // One row per category. `merged` counts repeats that were NOT deducted again.
  const rows = ["missing", "unclear", "vague"].map((cat) => {
    const counted = issues.filter((i) => i.category === cat).length;
    const mentioned = issues.filter((i) => i.categories.includes(cat)).length;
    return { id: cat, count: counted, each: WEIGHTS[cat], points: -counted * WEIGHTS[cat], merged: mentioned - counted };
  });

  const openHigh = issues.filter((i) => i.highPriority).length;
  rows.push({ id: "highQuestion", count: openHigh, each: WEIGHTS.highQuestion, points: -openHigh * WEIGHTS.highQuestion, merged: 0 });

  const deducted = -rows.reduce((sum, r) => sum + r.points, 0);
  // Credit can offset deductions but never push the score above 100
  const credit = Math.min(confirmed * WEIGHTS.confirmedCredit, WEIGHTS.maxConfirmedCredit, deducted);
  const raw = 100 - deducted + credit;

  let score = Math.max(0, Math.min(100, raw));
  let adjustment = null;
  if (raw < 0) adjustment = { points: -raw, reason: "The score cannot go below 0" };
  if (confirmed === 0 && score > NO_CONFIRMED_CAP) {
    adjustment = { points: NO_CONFIRMED_CAP - score, reason: `No confirmed requirements, so the score is capped at ${NO_CONFIRMED_CAP}` };
    score = NO_CONFIRMED_CAP;
  }

  const openHighContradictions = Math.max(0, Number(contradictions?.openHigh) || 0);
  const contradictionsChecked = Boolean(contradictions?.checked);

  return {
    score,
    level: levelFor(score, openHigh, confirmed, openHighContradictions),
    confirmed,
    credit,
    rows,
    adjustment,
    issues,
    openHigh,
    openHighContradictions,
    contradictionsChecked,
  };
}
