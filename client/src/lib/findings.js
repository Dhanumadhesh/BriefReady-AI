import { findQuoteRange } from "./quotes";

// Display info for the four kinds of finding. Used by every component, so
// colours, labels and the "who said it" badge stay consistent.
export const CATEGORIES = {
  confirmed: {
    label: "Confirmed",
    short: "Confirmed",
    sub: "Firmly stated by the client",
    icon: "check-circle",
    source: "client",
    detailLabel: null,
  },
  unclear: {
    label: "Unclear",
    short: "Unclear",
    sub: "Mentioned, but too vague to build",
    icon: "help-circle",
    source: "client",
    detailLabel: "Why it's unclear",
  },
  vague: {
    label: "Vague terms",
    short: "Vague",
    sub: "Words people read differently",
    icon: "wave",
    source: "client",
    detailLabel: "Ask the client",
  },
  missing: {
    label: "Missing",
    short: "Missing",
    sub: "Not in the message at all",
    icon: "alert-triangle",
    source: "ai",
    detailLabel: "Why it's needed",
  },
};

export const CATEGORY_ORDER = ["confirmed", "unclear", "vague", "missing"];

// Turns the analysis JSON into one flat list the UI can filter and highlight.
export function buildFindings(analysis, requestText) {
  const withRange = (quote) => {
    const range = findQuoteRange(requestText, quote);
    return range ? { start: range[0], end: range[1] } : null;
  };

  return [
    ...analysis.confirmed.map((f, i) => ({
      id: `confirmed-${i}`,
      cat: "confirmed",
      title: f.requirement,
      quote: f.source_quote,
      detail: null,
      range: withRange(f.source_quote),
    })),
    ...analysis.unclear.map((f, i) => ({
      id: `unclear-${i}`,
      cat: "unclear",
      title: f.requirement,
      quote: f.source_quote,
      detail: f.why_unclear,
      range: withRange(f.source_quote),
    })),
    ...analysis.vague_terms.map((f, i) => ({
      id: `vague-${i}`,
      cat: "vague",
      title: f.term,
      quote: f.source_quote,
      detail: f.clarification,
      range: withRange(f.source_quote),
    })),
    ...analysis.missing.map((f, i) => ({
      id: `missing-${i}`,
      cat: "missing",
      title: f.decision,
      quote: null,
      detail: f.why_needed,
      range: null,
    })),
  ];
}

// "Clarity": how much of everything found is firmly confirmed. A simple,
// transparent heuristic (not an AI score) so it is easy to explain.
export function clarityScore(analysis) {
  const confirmed = analysis.confirmed.length;
  const total = confirmed + analysis.unclear.length + analysis.missing.length + analysis.vague_terms.length;
  return { confirmed, total, percent: total === 0 ? 0 : Math.round((confirmed / total) * 100) };
}
