import jwt from "jsonwebtoken";
import { AppError } from "./AppError.js";

export const COOKIE_NAME = "briefready_token";
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const BCRYPT_ROUNDS = 10;

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new AppError(500, "Server authentication is not configured.");
  }
  return secret;
}

export function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function isValidEmail(email) {
  return typeof email === "string" && email.length <= 160 && EMAIL_REGEX.test(email);
}

/**
 * Enforces reasonable password strength:
 * - 8 to 128 characters
 * - At least one lowercase letter, one uppercase letter, and one digit
 */
export function validatePasswordStrength(password) {
  if (typeof password !== "string" || password.length < 8) {
    return { ok: false, error: "Password must be at least 8 characters long." };
  }
  if (password.length > 128) {
    return { ok: false, error: "Password cannot exceed 128 characters." };
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    return {
      ok: false,
      error: "Password must include at least one uppercase letter, one lowercase letter, and one number.",
    };
  }
  return { ok: true };
}

export function signAuthToken(user) {
  const userId = String(user._id || user.id);
  return jwt.sign(
    { sub: userId, email: user.email },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}

export function verifyAuthToken(token) {
  return jwt.verify(token, getJwtSecret());
}

export function getAuthCookieOptions() {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? "none" : "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

export function getClearCookieOptions() {
  const { maxAge: _omit, ...rest } = getAuthCookieOptions();
  return rest;
}
