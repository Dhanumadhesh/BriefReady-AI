import "dotenv/config";
import { createApp } from "./app.js";
import { connectDB } from "./config/db.js";

const PORT = process.env.PORT || 5000;

if (!process.env.GROQ_API_KEY) {
  console.warn("⚠  GROQ_API_KEY is not set. Add it to server/.env, otherwise AI requests will fail.");
}
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
  console.warn("⚠  JWT_SECRET is missing or too short (min 16 chars). Add it to server/.env.");
}

async function start() {
  try {
    await connectDB();
    createApp().listen(PORT, () => {
      console.log(`BriefReady API running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("Failed to start BriefReady API:", err.message);
    process.exit(1);
  }
}

start();
