import { Router } from "express";
import { analyzeRequest } from "../services/analyzer.js";
import { getModelName } from "../services/groq.js";
import { AppError } from "../utils/AppError.js";

const router = Router();
const MIN_LENGTH = 20;
const MAX_LENGTH = 8000;

router.post("/analyze", async (req, res, next) => {
  try {
    const { requestText } = req.body ?? {};

    // ----- Input validation -----
    if (typeof requestText !== "string" || !requestText.trim()) {
      throw new AppError(400, "Please paste a client request to analyse.");
    }
    const text = requestText.trim();
    if (text.length < MIN_LENGTH) {
      throw new AppError(400, `The request is too short. Please enter at least ${MIN_LENGTH} characters.`);
    }
    if (text.length > MAX_LENGTH) {
      throw new AppError(400, `The request is too long. The limit is ${MAX_LENGTH} characters.`);
    }

    // ----- Analyse -----
    const { analysis, removedItems } = await analyzeRequest(text);

    if (!analysis.is_project_request) {
      throw new AppError(422, "This doesn't look like a project request. Please paste a message from a client.");
    }

    // Log sizes only, never the client's text
    console.log(`Analysed ${text.length} chars: ${analysis.confirmed.length} confirmed, ${removedItems} removed`);

    res.json({ analysis, meta: { removedItems, model: getModelName() } });
  } catch (err) {
    next(err); // sends it to the error handler in index.js
  }
});

export default router;