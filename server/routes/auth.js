import { Router } from "express";
import bcrypt from "bcrypt";
import { AppError } from "../utils/AppError.js";
import { toPublicUser } from "../models/User.js";
import {
  BCRYPT_ROUNDS,
  COOKIE_NAME,
  getAuthCookieOptions,
  getClearCookieOptions,
  isValidEmail,
  normalizeEmail,
  signAuthToken,
  validatePasswordStrength,
} from "../utils/auth.js";

// Pre-computed dummy hash so failed logins for unknown emails still pay a bcrypt compare cost.
const DUMMY_HASH = "$2b$10$CwTycUXWue0Thq9StjUM0uJ8uY2lA8r8rP8r6c7N5rU5dY3W5g5S6";
const ALLOWED_LANGS = new Set(["en-US", "en-GB", "en-IN"]);

export function createAuthRouter({ User, requireAuth }) {
  const router = Router();

  router.post("/auth/register", async (req, res, next) => {
    try {
      const { name, email, password, confirmPassword } = req.body ?? {};

      const cleanName = typeof name === "string" ? name.trim() : "";
      if (!cleanName) {
        throw new AppError(400, "Full name is required.");
      }
      if (cleanName.length < 2) {
        throw new AppError(400, "Full name must be at least 2 characters.");
      }
      if (cleanName.length > 80) {
        throw new AppError(400, "Full name cannot exceed 80 characters.");
      }

      const cleanEmail = normalizeEmail(email);
      if (!cleanEmail) {
        throw new AppError(400, "Email address is required.");
      }
      if (!isValidEmail(cleanEmail)) {
        throw new AppError(400, "Please enter a valid email address.");
      }

      if (typeof password !== "string" || !password) {
        throw new AppError(400, "Password is required.");
      }
      const pwCheck = validatePasswordStrength(password);
      if (!pwCheck.ok) {
        throw new AppError(400, pwCheck.error);
      }

      if (typeof confirmPassword !== "string" || !confirmPassword) {
        throw new AppError(400, "Please confirm your password.");
      }
      if (password !== confirmPassword) {
        throw new AppError(400, "Passwords do not match.");
      }

      const existing = await User.findOne({ email: cleanEmail });
      if (existing) {
        throw new AppError(409, "An account with this email already exists.");
      }

      const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
      let user;
      try {
        user = await User.create({
          name: cleanName,
          email: cleanEmail,
          passwordHash,
        });
      } catch (err) {
        if (err?.code === 11000) {
          throw new AppError(409, "An account with this email already exists.");
        }
        throw err;
      }

      res.status(201).json({
        message: "Account created successfully. Please sign in.",
        user: toPublicUser(user),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post("/auth/login", async (req, res, next) => {
    try {
      const { email, password } = req.body ?? {};

      const cleanEmail = normalizeEmail(email);
      if (!cleanEmail || typeof password !== "string" || !password) {
        throw new AppError(400, "Please enter both your email address and password.");
      }
      if (!isValidEmail(cleanEmail)) {
        throw new AppError(400, "Please enter a valid email address.");
      }

      const user = await User.findOne({ email: cleanEmail }).select("+passwordHash");
      if (!user || !user.passwordHash) {
        await bcrypt.compare(password, DUMMY_HASH);
        throw new AppError(401, "Invalid email or password.");
      }

      const matches = await bcrypt.compare(password, user.passwordHash);
      if (!matches) {
        throw new AppError(401, "Invalid email or password.");
      }

      const token = signAuthToken(user);
      res.cookie(COOKIE_NAME, token, getAuthCookieOptions());
      res.json({ user: toPublicUser(user) });
    } catch (err) {
      next(err);
    }
  });

  router.post("/auth/logout", (req, res) => {
    res.clearCookie(COOKIE_NAME, getClearCookieOptions());
    res.json({ message: "Logged out successfully." });
  });

  router.get("/auth/me", requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  router.patch("/auth/me", requireAuth, async (req, res, next) => {
    try {
      const { name, role, voiceLang } = req.body ?? {};
      const updates = {};

      if (name !== undefined) {
        const cleanName = typeof name === "string" ? name.trim() : "";
        if (cleanName.length < 2 || cleanName.length > 80) {
          throw new AppError(400, "Full name must be between 2 and 80 characters.");
        }
        updates.name = cleanName;
      }

      if (role !== undefined) {
        if (typeof role !== "string" || role.trim().length > 60) {
          throw new AppError(400, "Role must be 60 characters or fewer.");
        }
        updates.role = role.trim() || "Freelance Developer";
      }

      if (voiceLang !== undefined) {
        if (!ALLOWED_LANGS.has(voiceLang)) {
          throw new AppError(400, "Unsupported voice assistant language.");
        }
        updates.voiceLang = voiceLang;
      }

      const updated = await User.findByIdAndUpdate(req.user.id, updates, {
        new: true,
        runValidators: true,
      });
      if (!updated) {
        throw new AppError(404, "User account not found.");
      }

      res.json({ user: toPublicUser(updated) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
