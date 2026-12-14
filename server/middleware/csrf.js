import { AppError } from "../utils/AppError.js";

const STATE_CHANGING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Rejects state-changing browser requests whose Origin (or Referer origin) is outside
 * the configured allowedOrigins list. Protects cookie-authenticated endpoints from CSRF
 * while allowing non-browser API clients (curl, server-to-server, tests without Origin).
 */
export function createCsrfOriginGuard(allowedOrigins) {
  return (req, res, next) => {
    if (!STATE_CHANGING.has(req.method)) return next();

    const origin = req.headers.origin;
    if (origin) {
      if (!allowedOrigins.includes(origin)) {
        return next(new AppError(403, "Cross-origin request blocked."));
      }
      return next();
    }

    const referer = req.headers.referer;
    if (referer) {
      try {
        const refOrigin = new URL(referer).origin;
        if (!allowedOrigins.includes(refOrigin)) {
          return next(new AppError(403, "Cross-origin request blocked."));
        }
      } catch {
        return next(new AppError(403, "Invalid request origin."));
      }
    }

    return next();
  };
}
