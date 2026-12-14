import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "../components/Icons";
import ErrorBanner from "../components/ErrorBanner";
import LoadingState from "../components/LoadingState";
import { EXAMPLES } from "../data/examples";
import { analyzeRequest } from "../api";
import { MAX_LENGTH, MIN_LENGTH } from "../config";

export default function NewAnalysisPage({ onCreated }) {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [activeExample, setActiveExample] = useState(null);
  const [status, setStatus] = useState("idle"); // "idle" | "loading" | "error"
  const [error, setError] = useState("");
  const abortRef = useRef(null);

  const loading = status === "loading";
  const length = text.trim().length;
  const tooShort = length < MIN_LENGTH;
  const tooLong = text.length > MAX_LENGTH;
  const disabled = loading || tooShort || tooLong;

  let hint = "";
  if (length > 0 && tooShort) hint = `Enter at least ${MIN_LENGTH} characters`;
  if (tooLong) hint = `Over the ${MAX_LENGTH} character limit`;

  async function handleAnalyse() {
    if (disabled) return;
    const requestText = text.trim();
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus("loading");
    setError("");
    try {
      const data = await analyzeRequest(requestText, { signal: controller.signal });
      const created = await onCreated(requestText, data, title.trim());
      setStatus("idle");
      navigate(`/workspace/${created.id}`);
    } catch (err) {
      if (err.cancelled) {
        setStatus("idle");
        return;
      }
      setError(err.message);
      setStatus("error");
    }
  }

  function handleCancel() {
    abortRef.current?.abort();
  }

  function handleKeyDown(e) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !disabled) {
      handleAnalyse();
    }
  }

  return (
    <div className="page-stack">
      <header className="page-head">
        <div>
          <h1>New Requirement Analysis</h1>
          <p>Paste a client email, chat thread, or discovery note to extract verified requirements and open gaps.</p>
        </div>
      </header>

      {status === "error" && <ErrorBanner message={error} onRetry={disabled ? undefined : handleAnalyse} />}

      <div className="new-grid">
        <section className="panel" aria-labelledby="new-request-title">
          <div className="field">
            <label className="field-label" htmlFor="project-title-input">
              Project title <span className="label-optional">(optional)</span>
            </label>
            <input
              id="project-title-input"
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Acme Bakery Online Ordering Portal"
              disabled={loading}
              maxLength={100}
            />
          </div>

          <div className="panel-head">
            <h2 id="new-request-title">Client request</h2>
            <p>Paste the exact message from the client, or load an example to test the workflow.</p>
          </div>

          <div className="chips" role="group" aria-label="Example requests">
            {EXAMPLES.map((ex) => (
              <button
                key={ex.id}
                type="button"
                className={`chip ${activeExample === ex.id && text === ex.text ? "chip-on" : ""}`}
                onClick={() => {
                  setActiveExample(ex.id);
                  setText(ex.text);
                  if (!title.trim()) setTitle(ex.label);
                }}
                disabled={loading}
                title={ex.hint}
              >
                <Icon name="file" size={14} /> {ex.label}
              </button>
            ))}
          </div>

          <textarea
            className="textarea"
            rows={11}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Hi, we need a web app for our studio where clients can book appointments, pay deposits online, and receive automated reminders. It needs to look modern and launch ASAP..."
            disabled={loading}
            aria-label="Client project request"
          />

          <div className="panel-footer">
            <span className={`counter ${tooLong ? "over" : ""}`}>
              {text.length} / {MAX_LENGTH}
              {hint && <> &middot; {hint}</>}
            </span>
            <button type="button" className="btn btn-primary btn-lg" onClick={handleAnalyse} disabled={disabled}>
              {loading ? (
                <>
                  <span className="spinner" /> Analysing
                </>
              ) : (
                <>
                  <Icon name="sparkles" size={18} /> Analyze Requirements
                </>
              )}
            </button>
          </div>
          {!loading && <p className="shortcut">Tip: press Ctrl + Enter to analyze.</p>}

          {loading && <LoadingState onCancel={handleCancel} />}
        </section>

        <aside className="panel guide-card" aria-label="Analysis instructions">
          <h3>How BriefReady analyzes your request</h3>
          <ul className="guide-list">
            <li>
              <Icon name="shield" size={16} />
              <div>
                <strong>Quote-verified extraction</strong>
                <p>Every confirmed, unclear, or vague item is matched back to the client&rsquo;s exact words.</p>
              </div>
            </li>
            <li>
              <Icon name="alert-triangle" size={16} />
              <div>
                <strong>Zero invented scope</strong>
                <p>Missing decisions are flagged separately so your team never assumes budgets or timelines.</p>
              </div>
            </li>
            <li>
              <Icon name="help-circle" size={16} />
              <div>
                <strong>Actionable next steps</strong>
                <p>Generates prioritized client questions, an editable brief, and a deliverables checklist.</p>
              </div>
            </li>
          </ul>
        </aside>
      </div>
    </div>
  );
}
