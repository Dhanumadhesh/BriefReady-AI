// Single place for the backend URL.
// Locally it falls back to localhost; in production Vercel/Netlify supplies VITE_API_URL.
export const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");

// Must match the limits in server/routes/analyze.js and server/routes/ask.js
export const MIN_LENGTH = 20;
export const MAX_LENGTH = 8000;
export const MAX_QUESTION_LENGTH = 500;
