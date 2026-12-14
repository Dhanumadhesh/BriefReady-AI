import { AppError } from "../utils/AppError.js";

// Tiny in-memory rate limiter (no extra dependency).
// Good enough for a single-instance demo; it protects the free Groq quota
// from being drained if the public URL is shared.
export function rateLimit({ windowMs = 60_000, max = 20 } = {}) {
  const hits = new Map(); // ip -> { count, resetAt }

  // Clean old entries so the Map can't grow forever
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of hits) if (entry.resetAt <= now) hits.delete(ip);
  }, windowMs);
  timer.unref();

  return (req, res, next) => {
    const now = Date.now();
    const ip = req.ip || "unknown";
    let entry = hits.get(ip);

    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(ip, entry);
    }
    entry.count += 1;

    if (entry.count > max) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.set("Retry-After", String(retryAfter));
      return next(new AppError(429, `Too many requests. Please wait ${retryAfter} seconds and try again.`));
    }
    next();
  };
}
