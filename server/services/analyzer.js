import { generateJSON } from "./groq.js";
import { ANALYZE_SYSTEM_PROMPT, buildAnalyzeUserContent } from "./prompts.js";
import { validateAnalysis } from "./validateAnalysis.js";
import { AppError } from "../utils/AppError.js";

// Removes ```json fences if the model adds them despite our instructions.
function parseModelJson(raw) {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(cleaned); // throws SyntaxError if invalid
}

// Asks the AI for JSON and validates it. `validate` throws SyntaxError if unusable.
export async function generateValidatedJSON({ systemInstruction, userText, validate }) {
  const MAX_ATTEMPTS = 2; // one automatic retry if the AI returns broken JSON

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const raw = await generateJSON({ systemInstruction, userText });

    try {
      return validate(parseModelJson(raw));
    } catch (err) {
      if (!(err instanceof SyntaxError)) throw err;
      console.warn(`Attempt ${attempt}: AI returned unusable JSON`);
    }
  }

  throw new AppError(502, "The AI returned an unreadable response. Please try again.");
}

export function analyzeRequest(requestText) {
  return generateValidatedJSON({
    systemInstruction: ANALYZE_SYSTEM_PROMPT,
    userText: buildAnalyzeUserContent(requestText),
    validate: (json) => validateAnalysis(json, requestText),
  });
}
