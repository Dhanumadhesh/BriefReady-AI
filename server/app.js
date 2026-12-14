import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import analyzeRouter from "./routes/analyze.js";
import askRouter from "./routes/ask.js";
import criteriaRouter from "./routes/criteria.js";
import contradictionsRouter from "./routes/contradictions.js";
import { createAuthRouter } from "./routes/auth.js";
import { createProjectsRouter } from "./routes/projects.js";
import { createReviewRouter } from "./routes/review.js";
import { createActivityRouter } from "./routes/activity.js";
import { createLogger } from "./services/activity.js";
import { Activity as DefaultActivity } from "./models/Activity.js";
import { createChangesRouter } from "./routes/changes.js";
import { rateLimit } from "./middleware/rateLimit.js";
import { createAuthMiddleware } from "./middleware/auth.js";
import { createCsrfOriginGuard } from "./middleware/csrf.js";
import { User as DefaultUser } from "./models/User.js";
import { Project as DefaultProject } from "./models/Project.js";

// Builds the Express app. Kept separate from index.js so tests can start it on any port.
export function createApp({ models } = {}) {
  const app = express();
  const { User, Project } = models || { User: DefaultUser, Project: DefaultProject };
  const Activity = models?.Activity ?? DefaultActivity;
  const log = createLogger(Activity);
  const requireAuth = createAuthMiddleware({ User });

  app.disable("x-powered-by");
  app.set("trust proxy", 1); // behind Render/Vercel proxies, so req.ip is the real client

  // ---------- CORS ----------
  // FRONTEND_URL / CLIENT_URL may hold several origins separated by commas.
  const rawOrigins = [process.env.FRONTEND_URL, process.env.CLIENT_URL].filter(Boolean).join(",");
  const allowedOrigins = (rawOrigins || "http://localhost:5173")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        // No Origin header = curl, Postman, server-to-server: allow
        if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
        callback(null, false); // browser will block the response
      },
      credentials: true,
      allowedHeaders: ["Content-Type", "X-Requested-With", "X-Review-Token"],
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: "512kb" }));

  // ---------- Basic security headers ----------
  app.use((req, res, next) => {
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Cache-Control", "no-store");
    next();
  });

  // ---------- CSRF Origin Check ----------
  app.use(createCsrfOriginGuard(allowedOrigins));

  // ---------- Routes ----------
  app.get("/api/health", (req, res) => {
    res.json({
      status: "ok",
      service: "BriefReady API",
      aiConfigured: Boolean(process.env.GROQ_API_KEY),
      authConfigured: Boolean(process.env.JWT_SECRET),
      time: new Date().toISOString(),
    });
  });

  const authLimiter = rateLimit({ max: Number(process.env.AUTH_RATE_LIMIT_PER_MIN) || 60 });
  app.use("/api/auth/login", authLimiter);
  app.use("/api/auth/register", authLimiter);
  app.use("/api", createAuthRouter({ User, requireAuth }));
  app.use("/api", createReviewRouter({ Project, requireAuth, log }));
  app.use("/api", createChangesRouter({ Project, requireAuth, log }));
  app.use("/api", createActivityRouter({ Project, Activity, requireAuth, log }));
  app.use("/api", createProjectsRouter({ Project, requireAuth, log }));

  const limiter = rateLimit({ max: Number(process.env.RATE_LIMIT_PER_MIN) || 20 });
  app.use("/api/analyze", limiter, requireAuth);
  app.use("/api/ask", limiter, requireAuth);
  app.use("/api/criteria", limiter, requireAuth);
  app.use("/api/contradictions", limiter, requireAuth);
  app.use("/api", analyzeRouter);
  app.use("/api", askRouter);
  app.use("/api", criteriaRouter);
  app.use("/api", contradictionsRouter);

  // ---------- Errors ----------
  app.use((req, res) => {
    res.status(404).json({ error: "Route not found" });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Invalid JSON in request body." });
    }
    if (err.type === "entity.too.large") {
      return res.status(413).json({ error: "Request is too large." });
    }
    if (err.expose) {
      return res.status(err.status).json({ error: err.message }); // safe, intentional message
    }
    console.error("Server error:", err.message); // message only, never request bodies
    res.status(500).json({ error: "Something went wrong on the server." });
  });

  return app;
}
