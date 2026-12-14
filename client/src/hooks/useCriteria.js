import { useEffect, useRef, useState } from "react";
import { generateCriteria } from "../api";
import { createAcceptance } from "../lib/criteria";
import { conflictSignature, conflictsForCriteria } from "../lib/contradictions";

// Runs the one AI call for acceptance criteria, with loading, error and cancel.
// `contradictions` (optional) is the saved Contradiction Detection result: its unresolved
// conflicts are sent along so the criteria never silently pick one side.
export function useCriteria({ requestText, analysis, contradictions, onUpdate }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef(null);

  // Leaving the workspace cancels the call, so a late answer never lands on another project
  useEffect(() => () => abortRef.current?.abort(), []);

  async function generate() {
    if (loading) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError("");
    try {
      const data = await generateCriteria(
        { requestText, analysis, contradictions: conflictsForCriteria(contradictions) },
        { signal: controller.signal }
      );
      if (!controller.signal.aborted) onUpdate({ acceptance: createAcceptance(data, conflictSignature(contradictions)) });
    } catch (err) {
      if (!err.cancelled) setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return { loading, error, generate, cancel: () => abortRef.current?.abort() };
}
