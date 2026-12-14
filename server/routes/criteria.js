import { Router } from "express";
import { draftCriteria, MAX_REQUIREMENTS } from "../services/criteria.js";
import { validateAnalysis } from "../services/validateAnalysis.js";
import { cleanConflicts } from "../services/contradictions.js";
import { getModelName } from "../services/groq.js";
import { AppError } from "../utils/AppError.js";

const router = Router();
const MAX_REQUEST = 8000;
const INVALID = "The project analysis is invalid. Please analyse the request again.";

router.post("/criteria", async (req, res, next) => {
  try {
    const { requestText, analysis, contradictions } = req.body ?? {};

    if (typeof requestText !== "string" || !requestText.trim() || requestText.trim().length > MAX_REQUEST) {
      throw new AppError(400, "No project found. Please analyse a client request first.");
    }
    if (!analysis || !Array.isArray(analysis.confirmed)) {
      throw new AppError(400, "No analysis found. Please analyse a client request first.");
    }

    // The data came from the browser, so verify every quote again
    let clean;
    try {
      clean = validateAnalysis(analysis, requestText.trim()).analysis;
    } catch {
      throw new AppError(400, INVALID);
    }
    // A dropped item would shift the numbering and break traceability, so reject instead
    if (clean.confirmed.length !== analysis.confirmed.length) throw new AppError(400, INVALID);
    if (clean.confirmed.length > MAX_REQUIREMENTS) {
      throw new AppError(400, `Acceptance criteria can be generated for up to ${MAX_REQUIREMENTS} confirmed requirements.`);
    }

    // Optional: unresolved contradictions. Their statements are verified again, like every other quote.
    const conflicts = cleanConflicts(contradictions, requestText.trim());

    // Nothing confirmed: nothing to ask the AI
    const { items, removedCriteria } =
      clean.confirmed.length === 0
        ? { items: [], removedCriteria: 0 }
        : await draftCriteria(clean, { requestText: requestText.trim(), conflicts });

    console.log(`Drafted criteria for ${items.length} requirements, ${removedCriteria} removed`);
    res.json({ items, meta: { removedCriteria, model: getModelName() } });
  } catch (err) {
    next(err);
  }
});

export default router;
