// Safe localStorage helpers. Storage can be blocked (private mode), so every call is guarded.
export const KEYS = {
  current: "briefready:current",
  history: "briefready:history",
  theme: "briefready:theme",
  lang: "briefready:voice-lang",
  profile: "briefready:profile",
};

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore: storage full or blocked */
  }
}

export function remove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

// A saved session must have the shape the UI expects, otherwise ignore it.
export function isValidSession(s) {
  const a = s?.analysis;
  return Boolean(
    s &&
      typeof s.requestText === "string" &&
      a &&
      ["confirmed", "unclear", "missing", "vague_terms", "clarification_questions"].every((k) => Array.isArray(a[k])) &&
      s.brief &&
      Array.isArray(s.checklist)
  );
}

const MAX_HISTORY = 50;

export function getSessionTitle(session) {
  if (session?.title && typeof session.title === "string" && session.title.trim()) {
    return session.title.trim();
  }
  const obj = session?.brief?.objective || session?.analysis?.project_brief?.objective;
  if (obj && obj.trim() && obj.trim() !== "To be confirmed") {
    return obj.trim().length > 64 ? `${obj.trim().slice(0, 61)}…` : obj.trim();
  }
  const raw = (session?.requestText || "").trim().replace(/\s+/g, " ");
  if (!raw) return "Untitled project";
  return raw.length > 56 ? `${raw.slice(0, 53)}…` : raw;
}

export function loadHistory() {
  return load(KEYS.history, []).filter(isValidSession);
}

export function upsertHistory(session) {
  const next = [session, ...loadHistory().filter((s) => s.id !== session.id)].slice(0, MAX_HISTORY);
  save(KEYS.history, next);
  return next;
}

export function deleteFromHistory(id) {
  const next = loadHistory().filter((s) => s.id !== id);
  save(KEYS.history, next);
  return next;
}

// Scoped active-project pointer per authenticated user (never stores private project payloads globally)
export function getUserActiveKey(userId) {
  return `briefready:active:${userId}`;
}

export function getLegacyDismissedKey(userId) {
  return `briefready:legacy-dismissed:${userId}`;
}

/**
 * Reads any pre-authentication Round 2 projects still sitting in localStorage.
 * Does not mutate or delete existing data.
 */
export function getLegacyLocalProjects() {
  const hist = loadHistory();
  const current = load(KEYS.current, null);
  const combined = [...hist];
  if (isValidSession(current) && !combined.some((h) => h.id === current.id)) {
    combined.unshift(current);
  }
  return combined.slice(0, MAX_HISTORY);
}

export function clearLegacyLocalProjects() {
  remove(KEYS.current);
  remove(KEYS.history);
}
