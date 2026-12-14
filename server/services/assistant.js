import { generateText } from "./groq.js";
import { ASK_SYSTEM_PROMPT, buildAskUserContent } from "./prompts.js";
import { AppError } from "../utils/AppError.js";

// The answer may be read aloud, so remove any Markdown the model adds anyway.
function cleanForSpeech(text) {
  return text
    .replace(/[*#`]/g, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .trim();
}

export async function answerQuestion({ question, requestText, analysis, history }) {
  const raw = await generateText({
    systemInstruction: ASK_SYSTEM_PROMPT,
    userText: buildAskUserContent({ question, requestText, analysis, history }),
  });

  const answer = cleanForSpeech(raw);
  if (!answer) {
    throw new AppError(502, "The assistant returned an empty answer. Please try again.");
  }
  return answer;
}