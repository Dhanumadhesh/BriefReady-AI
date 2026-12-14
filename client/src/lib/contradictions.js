// Contradiction Detection data: stored in the session as `contradictions`, so it is saved,
// restored and kept with the correct project like the brief, checklist and acceptance criteria.
// The AI only proposes conflicts. Status and notes are set by the user and never inferred.
// No imports on purpose, so `npm test` can run this file directly in Node.

export const MAX_NOTE_LENGTH = 500;
export const SEVERITIES = ["High", "Medium", "Low"];
export const STATUSES = ["unresolved", "resolved"];

const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase();

// The same conflict, whichever statement is listed first
export const pairKey = (item) => [norm(item.statement_a), norm(item.statement_b)].sort().join("||");

// Turns the API response into the editable structure.
// `previous` is the earlier result (if any): status and notes are kept for conflicts found again.
export function createContradictions(data, previous = null) {
  if (!Array.isArray(data?.items)) {
    throw new Error("The server sent an unexpected response. Please try again.");
  }
  const earlier = isValidContradictions(previous) ? previous.items : [];

  return {
    generatedAt: Date.now(),
    insufficient: Boolean(data.insufficient),
    removedItems: data.meta?.removedItems ?? 0,
    items: data.items.map((item, index) => {
      const old = earlier.find((e) => pairKey(e) === pairKey(item));
      return {
        id: `contradiction-${index}`,
        label: String(item.id ?? `C${index + 1}`),
        statement_a: item.statement_a,
        statement_b: item.statement_b,
        explanation: item.explanation,
        affected_requirement: item.affected_requirement ?? "",
        severity: SEVERITIES.includes(item.severity) ? item.severity : "Medium",
        clarification_question: item.clarification_question,
        // Always starts unresolved. Only the user can change it.
        status: old?.status === "resolved" ? "resolved" : "unresolved",
        note: old?.note ?? "",
      };
    }),
  };
}

export function isValidContradictions(c) {
  return Boolean(
    c &&
      Array.isArray(c.items) &&
      c.items.every(
        (i) =>
          typeof i?.id === "string" &&
          typeof i.statement_a === "string" &&
          typeof i.statement_b === "string" &&
          typeof i.explanation === "string" &&
          typeof i.clarification_question === "string" &&
          STATUSES.includes(i.status) &&
          typeof i.note === "string"
      )
  );
}

// Every change returns a new object and touches only the named item.
const updateItem = (c, id, change) => ({ ...c, items: c.items.map((i) => (i.id === id ? { ...i, ...change } : i)) });

export const setStatus = (c, id, status) => (STATUSES.includes(status) ? updateItem(c, id, { status }) : c);
export const setNote = (c, id, note) => updateItem(c, id, { note: String(note).slice(0, MAX_NOTE_LENGTH) });

export const unresolvedItems = (c) => (isValidContradictions(c) ? c.items.filter((i) => i.status === "unresolved") : []);
export const countUnresolved = (c) => unresolvedItems(c).length;
export const countOpenHigh = (c) => unresolvedItems(c).filter((i) => i.severity === "High").length;

// Has the user already done work that a re-check could replace?
export const hasUserWork = (c) => isValidContradictions(c) && c.items.some((i) => i.status === "resolved" || i.note.trim());

// What the criteria generator needs: only UNRESOLVED conflicts, only the evidence.
export const conflictsForCriteria = (c) =>
  unresolvedItems(c).map((i) => ({ statement_a: i.statement_a, statement_b: i.statement_b, explanation: i.explanation }));

// A short fingerprint of which conflicts are open. Lets the criteria tab notice that
// contradictions changed after the criteria were drafted.
export const conflictSignature = (c) =>
  unresolvedItems(c)
    .map(pairKey)
    .sort()
    .join("##");
