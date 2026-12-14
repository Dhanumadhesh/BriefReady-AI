import { AppError } from "../utils/AppError.js";
import { COOKIE_NAME, getClearCookieOptions, verifyAuthToken } from "../utils/auth.js";
import { toPublicUser } from "../models/User.js";

/**
 * Verifies the HttpOnly JWT session cookie and attaches `req.user`.
 */
export function createAuthMiddleware({ User }) {
  return async function requireAuth(req, res, next) {
    try {
      const token = req.cookies?.[COOKIE_NAME];
      if (!token || typeof token !== "string") {
        throw new AppError(401, "Authentication required. Please sign in.");
      }

      let payload;
      try {
        payload = verifyAuthToken(token);
      } catch (err) {
        res.clearCookie(COOKIE_NAME, getClearCookieOptions());
        if (err?.name === "TokenExpiredError") {
          throw new AppError(401, "Your session has expired. Please sign in again.");
        }
        throw new AppError(401, "Invalid session. Please sign in again.");
      }

      if (!payload?.sub) {
        res.clearCookie(COOKIE_NAME, getClearCookieOptions());
        throw new AppError(401, "Invalid session. Please sign in again.");
      }

      const user = await User.findById(payload.sub);
      if (!user) {
        res.clearCookie(COOKIE_NAME, getClearCookieOptions());
        throw new AppError(401, "Your session is no longer valid. Please sign in again.");
      }

      req.user = toPublicUser(user);
      next();
    } catch (err) {
      next(err);
    }
  };
}
