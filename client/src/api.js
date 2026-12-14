import { API_URL } from "./config";

let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = typeof fn === "function" ? fn : null;
}

// Shared fetch helper.
// - Always sends HttpOnly auth cookies (credentials: "include") and CSRF marker header.
// - Always throws an Error whose message is safe to show to the user.
// - Supports cancelling (AbortSignal) and a timeout.
async function requestJSON(
  path,
  { method = "GET", body, signal, timeoutMs = 70_000, skipUnauthorizedHandler = false, extraHeaders = {} } = {}
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException("Timed out", "TimeoutError")), timeoutMs);
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener("abort", () => controller.abort(signal.reason), { once: true });
  }

  const headers = { "X-Requested-With": "BriefReady", ...extraHeaders };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      credentials: "include",
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    if (signal?.aborted) {
      const cancelled = new Error("Cancelled", { cause: err });
      cancelled.cancelled = true;
      throw cancelled;
    }
    if (err?.name === "TimeoutError" || controller.signal.reason?.name === "TimeoutError") {
      throw new Error("That took too long. Please try again.", { cause: err });
    }
    throw new Error("Cannot reach the server. Check that the backend is running and the API URL is correct.", {
      cause: err,
    });
  } finally {
    clearTimeout(timer);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && !skipUnauthorizedHandler && unauthorizedHandler) {
      unauthorizedHandler(data.error || "Your session has expired. Please sign in again.");
    }
    const error = new Error(data.error || "Something went wrong. Please try again.");
    error.status = response.status;
    throw error;
  }
  return data;
}

function postJSON(path, body, options = {}) {
  return requestJSON(path, { method: "POST", body, ...options });
}

// ---------------- Auth ----------------
export function registerUser({ name, email, password, confirmPassword }) {
  return postJSON(
    "/api/auth/register",
    { name, email, password, confirmPassword },
    { timeoutMs: 20_000, skipUnauthorizedHandler: true }
  );
}

export function loginUser({ email, password }) {
  return postJSON(
    "/api/auth/login",
    { email, password },
    { timeoutMs: 20_000, skipUnauthorizedHandler: true }
  );
}

export function logoutUser() {
  return postJSON("/api/auth/logout", {}, { timeoutMs: 15_000, skipUnauthorizedHandler: true });
}

export function fetchCurrentUser() {
  return requestJSON("/api/auth/me", {
    method: "GET",
    timeoutMs: 15_000,
    skipUnauthorizedHandler: true,
  });
}

export function updateUserProfile(updates) {
  return requestJSON("/api/auth/me", {
    method: "PATCH",
    body: updates,
    timeoutMs: 15_000,
  });
}

// ---------------- Projects (User-isolated MongoDB persistence) ----------------
export function fetchProjects() {
  return requestJSON("/api/projects", { method: "GET", timeoutMs: 20_000 });
}

export function createProject(project) {
  return postJSON("/api/projects", project, { timeoutMs: 20_000 });
}

export function updateProject(id, patch) {
  return requestJSON(`/api/projects/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: patch,
    timeoutMs: 20_000,
  });
}

export function fetchTrace(id) {
  return requestJSON(`/api/projects/${encodeURIComponent(id)}/trace`, { timeoutMs: 20_000 });
}

export function changeTrace(id, change) {
  return postJSON(`/api/projects/${encodeURIComponent(id)}/trace`, change, { timeoutMs: 20_000 });
}

export function collabRequest(id, change) {
  return requestJSON(`/api/projects/${encodeURIComponent(id)}/collab`, { method: change ? "POST" : "GET", body: change, timeoutMs: 20_000 });
}

export function reviewRequest(token, change) {
  return requestJSON("/api/review", { method: change ? "POST" : "GET", body: change, timeoutMs: 20_000, skipUnauthorizedHandler: true, extraHeaders: { "X-Review-Token": token } });
}

export function activityRequest(id, decision, all = false) {
  const path = all ? "/api/activity" : `/api/projects/${encodeURIComponent(id)}/activity`;
  return requestJSON(path, { method: decision ? "POST" : "GET", body: decision, timeoutMs: 20_000 });
}

export function changeRequest(id, body) {
  return requestJSON(`/api/projects/${encodeURIComponent(id)}/changes`, { method: body ? "POST" : "GET", body, timeoutMs: 70_000 });
}

export function scopeRequest(id, body) {
  return requestJSON(`/api/projects/${encodeURIComponent(id)}/scope`, { method: body ? "POST" : "GET", body, timeoutMs: 20_000 });
}

export function deleteProject(id) {
  return requestJSON(`/api/projects/${encodeURIComponent(id)}`, {
    method: "DELETE",
    timeoutMs: 20_000,
  });
}

export function importProjects(projects) {
  return postJSON("/api/projects/import", { projects }, { timeoutMs: 30_000 });
}

// ---------------- AI Analysis & Assistant ----------------
// Sends the client request to the backend. Returns { analysis, meta }.
export function analyzeRequest(requestText, options) {
  return postJSON("/api/analyze", { requestText }, options);
}

// Drafts acceptance criteria for the confirmed requirements. Returns { items, meta }.
// `contradictions` (optional) lists the UNRESOLVED conflicts, so no criterion silently picks a side.
export function generateCriteria({ requestText, analysis, contradictions = [] }, options) {
  return postJSON("/api/criteria", { requestText, analysis, contradictions }, options);
}

// Looks for potential contradictions in the client's request. Returns { items, insufficient, meta }.
export function detectContradictions(requestText, options) {
  return postJSON("/api/contradictions", { requestText }, options);
}

// Asks the project-aware assistant. Returns { answer }.
export function askQuestion({ question, requestText, analysis, history }, options) {
  return postJSON("/api/ask", { question, requestText, analysis, history }, { timeoutMs: 50_000, ...options });
}
