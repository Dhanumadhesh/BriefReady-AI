// Acceptance criteria data: stored in the session as `acceptance`, so it is saved,
// restored and kept with the correct analysis like the brief and checklist.
// No imports on purpose, so `npm test` can run this file directly in Node.

export const MAX_CRITERION_LENGTH = 300;

const newId = () => globalThis.crypto?.randomUUID?.() ?? `c${Date.now()}-${Math.random().toString(36).slice(2)}`;

const criterion = (text, origin) => ({ id: newId(), text, verified: false, origin, edited: false });

// Turns the API response into the editable structure.
// `conflictSig` records which contradictions were open when the criteria were drafted.
export function createAcceptance(data, conflictSig = "") {
  if (!Array.isArray(data?.items)) {
    throw new Error("The server sent an unexpected response. Please try again.");
  }
  return {
    generatedAt: Date.now(),
    conflictSig,
    removedCriteria: data.meta?.removedCriteria ?? 0,
    items: data.items.map((item) => ({
      id: `confirmed-${item.index}`, // same id the Analysis tab uses for this requirement
      index: item.index,
      requirement: item.requirement,
      quote: item.source_quote,
      status: item.status,
      reason: item.reason ?? "",
      criteria: item.criteria.map((text) => criterion(text, "ai")),
    })),
  };
}

export function isValidAcceptance(a) {
  return Boolean(
    Array.isArray(a?.items) &&
      a.items.every(
        (i) =>
          typeof i?.id === "string" &&
          typeof i.requirement === "string" &&
          Array.isArray(i.criteria) &&
          i.criteria.every((c) => typeof c?.id === "string" && typeof c.text === "string")
      )
  );
}

export const countCriteria = (acceptance) => acceptance.items.reduce((sum, i) => sum + i.criteria.length, 0);

// Every change returns a new object and touches only the named requirement.
const updateItem = (acceptance, itemId, change) => ({
  ...acceptance,
  items: acceptance.items.map((i) => (i.id === itemId ? { ...i, criteria: change(i.criteria) } : i)),
});

export function addCriterion(acceptance, itemId, text) {
  const value = text.trim().slice(0, MAX_CRITERION_LENGTH);
  if (!value) return acceptance;
  return updateItem(acceptance, itemId, (list) => [...list, criterion(value, "user")]);
}

// New wording has not been verified yet, so the tick is cleared.
export function editCriterion(acceptance, itemId, criterionId, text) {
  const value = text.slice(0, MAX_CRITERION_LENGTH);
  return updateItem(acceptance, itemId, (list) =>
    list.map((c) => (c.id === criterionId && c.text !== value ? { ...c, text: value, edited: true, verified: false } : c))
  );
}

// Puts a criterion back exactly as it was, including its tick.
export function restoreCriterion(acceptance, itemId, previous) {
  return updateItem(acceptance, itemId, (list) => list.map((c) => (c.id === previous.id ? previous : c)));
}

export function setVerified(acceptance, itemId, criterionId, verified) {
  return updateItem(acceptance, itemId, (list) => list.map((c) => (c.id === criterionId ? { ...c, verified } : c)));
}

export function deleteCriterion(acceptance, itemId, criterionId) {
  return updateItem(acceptance, itemId, (list) => list.filter((c) => c.id !== criterionId));
}
