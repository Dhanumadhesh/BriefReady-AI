import Groq from "groq-sdk";
import { AppError } from "../utils/AppError.js";

const DEFAULT_MODEL = "openai/gpt-oss-120b";

let client = null;

function getClient() {
  if (!process.env.GROQ_API_KEY) {
    throw new AppError(500, "The AI service is not configured on the server.");
  }
  if (!client) {
    client = new Groq({
      apiKey: process.env.GROQ_API_KEY,
      // No silent SDK retries: they can wait a long time on a rate limit.
      // The user gets a clear message straight away instead.
      maxRetries: 0,
      // The SDK also reads an optional GROQ_BASE_URL (used by the tests)
    });
  }
  return client;
}

export function getModelName() {
  return process.env.GROQ_MODEL || DEFAULT_MODEL;
}

// Turn low-level API failures into friendly messages.
// We log technical details to the terminal but NEVER the user's request text.
function toAppError(err) {
  const status = err?.status;
  const code = err?.error?.error?.code;
  // Error bodies can quote the model's output, so log only the status and error code
  console.error("Groq error:", err?.constructor?.name, status ?? "", code ?? "");

  if (err instanceof Groq.APIConnectionTimeoutError) {
    return new AppError(504, "The AI took too long to respond. Please try again.");
  }
  if (status === 429) {
    const seconds = Math.ceil(Number(err.headers?.get?.("retry-after")));
    const wait = seconds > 0 ? `Wait ${seconds} seconds` : "Wait a minute";
    return new AppError(429, `The AI service is busy or rate-limited. ${wait} and try again.`);
  }
  if (status === 413) {
    return new AppError(413, "This request is too large for the AI service's current limit. Shorten it and try again.");
  }
  if (status === 400 || status === 401 || status === 403 || status === 404) {
    return new AppError(502, "The AI service rejected the request. The server's API key or model may be misconfigured.");
  }
  if (status >= 500) {
    return new AppError(503, "The AI service is temporarily unavailable. Please try again.");
  }
  return new AppError(502, "Could not get a response from the AI service.");
}

async function complete({ systemInstruction, userText }, { timeout, ...options }) {
  const model = getModelName();
  const response = await getClient().chat.completions.create(
    {
      model,
      messages: [
        { role: "system", content: systemInstruction },
        { role: "user", content: userText },
      ],
      // GPT-OSS models reason before answering. Keep that short (it counts
      // against the token limit) and leave it out of the response.
      ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low", include_reasoning: false } : {}),
      ...options,
    },
    { timeout }
  );
  return response.choices?.[0]?.message?.content ?? "";
}

// Sends a prompt to Groq in JSON mode and returns the raw text.
export async function generateJSON(prompt) {
  try {
    return await complete(prompt, {
      response_format: { type: "json_object" }, // forces JSON output
      temperature: 0.2, // low = more consistent, less "creative"
      timeout: 60_000, // give up after 60 seconds
    });
  } catch (err) {
    if (err instanceof AppError) throw err;
    // Groq answers 400 when the model produced broken JSON. Return nothing, so
    // the caller treats it like any other unreadable reply (and can retry).
    if (err?.error?.error?.code === "json_validate_failed") return "";
    throw toAppError(err);
  }
}

// Like generateJSON, but returns plain text (used for the assistant's answers).
export async function generateText(prompt) {
  try {
    return (await complete(prompt, { temperature: 0.3, timeout: 45_000 })).trim();
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw toAppError(err);
  }
}
