import { Router } from "express";
import { detectContradictions } from "../services/contradictions.js";
import { getModelName } from "../services/groq.js";
import { AppError } from "../utils/AppError.js";

const router = Router();
const MIN_LENGTH = 20;
const MAX_LENGTH = 8000;

// Only the client's request is needed: the check looks for conflicts between the client's own statements.
router.post("/contradictions", async (req, res, next) => {
  try {
    const { requestText } = req.body ?? {};
    if (typeof requestText !== "string" || !requestText.trim()) {
      throw new AppError(400, "No project found. Please analyse a client request first.");
    }
    const text = requestText.trim();
    if (text.length < MIN_LENGTH) throw new AppError(400, `The request is too short. Please enter at least ${MIN_LENGTH} characters.`);
    if (text.length > MAX_LENGTH) throw new AppError(400, `The request is too long. The limit is ${MAX_LENGTH} characters.`);

    const { items, insufficient, removed, removedItems } = await detectContradictions(text);

    // Log counts only, never the client's text
    console.log(`Checked ${text.length} chars: ${items.length} contradictions, ${removedItems} removed`);
    res.json({ items, insufficient, meta: { removedItems, removed, model: getModelName() } });
  } catch (err) {
    next(err);
  }
});

export default router;
