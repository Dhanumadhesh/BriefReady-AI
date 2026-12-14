import { useEffect, useState } from "react";
import { Icon } from "./Icons";

// The pipeline really does these four things in order; the highlight moves
// on a timer so the wait feels purposeful.
const STEPS = [
  "Reading the client's message",
  "Separating confirmed from unclear",
  "Checking every quote against the original",
  "Drafting the brief and questions",
];

export default function LoadingState({ onCancel }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 3200);
    return () => clearInterval(timer);
  }, []);

  return (
    <section className="loading" role="status" aria-live="polite" aria-label="Analysing the request">
      <ol className="steps">
        {STEPS.map((label, i) => (
          <li key={label} className={i < step ? "done" : i === step ? "active" : ""}>
            <span className="step-dot">{i < step ? <Icon name="check" size={13} /> : i === step ? <span className="spinner spinner-sm" /> : null}</span>
            {label}
          </li>
        ))}
      </ol>
      <p className="loading-note">This usually takes 5 to 15 seconds.</p>
      <button className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel</button>
    </section>
  );
}
