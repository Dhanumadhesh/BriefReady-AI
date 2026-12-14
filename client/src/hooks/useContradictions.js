import { useEffect, useRef, useState } from "react";
import { detectContradictions } from "../api";
import { createContradictions } from "../lib/contradictions";

// Runs the one AI call for contradiction detection, with loading, error and cancel.
// The call happens only when the user asks for it, and the result is saved with the project.
export function useContradictions({ requestText, previous, onUpdate }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef(null);

  // Leaving the workspace cancels the call, so a late answer never lands on another project
  useEffect(() => () => abortRef.current?.abort(), []);

  async function detect() {
    if (loading) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError("");
    try {
      const data = await detectContradictions(requestText, { signal: controller.signal });
      if (!controller.signal.aborted) onUpdate({ contradictions: createContradictions(data, previous) });
    } catch (err) {
      if (!err.cancelled) setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return { loading, error, detect, cancel: () => abortRef.current?.abort() };
}
