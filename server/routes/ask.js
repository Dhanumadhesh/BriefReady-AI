import { Router } from "express";
import { answerQuestion } from "../services/assistant.js";
import { validateAnalysis } from "../services/validateAnalysis.js";
import { getModelName } from "../services/groq.js";
import { AppError } from "../utils/AppError.js";

const router = Router();
const MIN_QUESTION = 3;
const MAX_QUESTION = 500;
const MAX_REQUEST = 8000;
const MAX_HISTORY = 6; // last few turns, so follow-up questions make sense
const MAX_TURN_LENGTH = 800;

router.post("/ask", async (req, res, next) => {
  try {
    const { question, requestText, analysis, history } = req.body ?? {};

    // ----- Validate the question -----
    if (typeof question !== "string" || !question.trim()) {
      throw new AppError(400, "Please enter a question.");
    }
    const q = question.trim();
    if (q.length < MIN_QUESTION) {
      throw new AppError(400, "Your question is too short.");
    }
    if (q.length > MAX_QUESTION) {
      throw new AppError(400, `Your question is too long. The limit is ${MAX_QUESTION} characters.`);
    }

    // ----- Validate the project context -----
    if (typeof requestText !== "string" || !requestText.trim()) {
      throw new AppError(400, "No project found. Please analyse a client request first.");
    }
    const text = requestText.trim();
    if (text.length > MAX_REQUEST) {
      throw new AppError(400, "The project request is too long.");
    }
    if (!analysis || typeof analysis !== "object") {
      throw new AppError(400, "No analysis found. Please analyse a client request first.");
    }

    // Re-clean the context: it came from the browser, so we don't trust it blindly
    let cleanAnalysis;
    try {
      cleanAnalysis = validateAnalysis(analysis, text).analysis;
    } catch {
      throw new AppError(400, "The project analysis is invalid. Please analyse the request again.");
    }

    // Preserve optional contradictions and acceptance criteria summaries when provided
    if (Array.isArray(analysis.contradictions) && analysis.contradictions.length > 0) {
      cleanAnalysis.contradictions = analysis.contradictions.slice(0, 8).map((c) => ({
        statement_a: typeof c?.statement_a === "string" ? c.statement_a.slice(0, 300) : "",
        statement_b: typeof c?.statement_b === "string" ? c.statement_b.slice(0, 300) : "",
        explanation: typeof c?.explanation === "string" ? c.explanation.slice(0, 300) : "",
        severity: typeof c?.severity === "string" ? c.severity.slice(0, 20) : "Medium",
        status: c?.status === "resolved" ? "resolved" : "unresolved",
        note: typeof c?.note === "string" ? c.note.slice(0, 300) : "",
      }));
    }
    if (Array.isArray(analysis.acceptance_criteria) && analysis.acceptance_criteria.length > 0) {
      cleanAnalysis.acceptance_criteria = analysis.acceptance_criteria.slice(0, 20).map((r) => ({
        requirement: typeof r?.requirement === "string" ? r.requirement.slice(0, 200) : "",
        status: typeof r?.status === "string" ? r.status.slice(0, 30) : "",
        criteria: Array.isArray(r?.criteria)
          ? r.criteria.slice(0, 8).map((c) => (typeof c === "string" ? c : c?.text || "")).filter(Boolean)
          : [],
      }));
    }

    // ----- Clean the optional conversation history -----
    const cleanHistory = (Array.isArray(history) ? history : [])
      .filter((t) => t && (t.role === "user" || t.role === "assistant") && typeof t.text === "string" && t.text.trim())
      .slice(-MAX_HISTORY)
      .map((t) => ({ role: t.role, text: t.text.trim().slice(0, MAX_TURN_LENGTH) }));

    // ----- Ask the AI -----
    const answer = await answerQuestion({
      question: q,
      requestText: text,
      analysis: cleanAnalysis,
      history: cleanHistory,
    });

    // Log sizes only, never the question or the request
    console.log(`Answered a ${q.length}-char question with ${answer.length} chars`);

    res.json({ answer, meta: { model: getModelName() } });
  } catch (err) {
    next(err);
  }
});

export default router;