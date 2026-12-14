// Finds where a source quote sits inside the client's original message,
// so the UI can highlight it. The backend verified the quote ignoring case,
// spacing and smart quotes, so we match the same way here.

const escapeChar = (ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function charPattern(ch) {
  if ("'’‘".includes(ch)) return "['’‘]";
  if ('"“”'.includes(ch)) return '["“”]';
  if ("-–—".includes(ch)) return "[-–—]";
  return escapeChar(ch);
}

// Returns [start, end] or null
export function findQuoteRange(text, quote) {
  const q = (quote || "").trim();
  if (!q || !text) return null;

  const exact = text.indexOf(q);
  if (exact !== -1) return [exact, exact + q.length];

  const pattern = q
    .split(/\s+/)
    .map((token) => token.split("").map(charPattern).join(""))
    .join("\\s+");
  try {
    const match = new RegExp(pattern, "i").exec(text);
    if (match) return [match.index, match.index + match[0].length];
  } catch {
    /* ignore bad pattern */
  }
  return null;
}

// Splits the text into segments. Each segment knows which findings cover it,
// so overlapping highlights (the same words used twice) still render correctly.
export function buildSegments(text, ranges) {
  const points = new Set([0, text.length]);
  ranges.forEach((r) => {
    points.add(r.start);
    points.add(r.end);
  });
  const sorted = [...points].sort((a, b) => a - b);

  const segments = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const start = sorted[i];
    const end = sorted[i + 1];
    if (start === end) continue;
    const covering = ranges.filter((r) => r.start <= start && r.end >= end);
    segments.push({
      start,
      text: text.slice(start, end),
      ids: covering.map((r) => r.id),
      cats: covering.map((r) => r.cat),
    });
  }
  return segments;
}
