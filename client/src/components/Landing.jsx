import { useState } from "react";
import { Icon } from "./Icons";
import ErrorBanner from "./ErrorBanner";
import LoadingState from "./LoadingState";
import { EXAMPLES } from "../data/examples";
import { MIN_LENGTH, MAX_LENGTH } from "../config";

// A static illustration of how a message gets marked (clearly labelled as an example).
function HeroSample() {
  return (
    <figure className="hero-sample" aria-label="Example of a marked-up client message">
      <figcaption>How BriefReady marks a message</figcaption>
      <p>
        Hi! We need a <mark className="mk mk-vague">modern</mark> website <mark className="mk mk-vague">ASAP</mark>. It should have{" "}
        <mark className="mk mk-confirmed">a menu page</mark> and let people <mark className="mk mk-unclear">order online somehow</mark>.
      </p>
      <ul className="legend">
        <li><span className="swatch sw-confirmed" /> Confirmed</li>
        <li><span className="swatch sw-unclear" /> Unclear</li>
        <li><span className="swatch sw-vague" /> Vague</li>
      </ul>
    </figure>
  );
}

export default function Landing({ value, onChange, onSubmit, status, error, onCancel, history, onOpenHistory, onDeleteHistory }) {
  const [activeExample, setActiveExample] = useState(null);
  const loading = status === "loading";
  const length = value.trim().length;
  const tooShort = length < MIN_LENGTH;
  const tooLong = value.length > MAX_LENGTH;
  const disabled = loading || tooShort || tooLong;

  let hint = "";
  if (length > 0 && tooShort) hint = `Enter at least ${MIN_LENGTH} characters`;
  if (tooLong) hint = `Over the ${MAX_LENGTH} character limit`;

  function handleKeyDown(e) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !disabled) onSubmit();
  }

  return (
    <div className="landing">
      <section className="hero">
        <div className="hero-copy">
          <h2>Find out what the client actually asked for</h2>
          <p>
            Paste a client&rsquo;s email or chat message. BriefReady marks what is confirmed, what is unclear and what is
            missing, then drafts the brief and the questions to send back, before you write any code.
          </p>
          <p className="trust">
            <Icon name="shield" size={16} /> Every quote is checked against the original message. Nothing is invented.
          </p>
        </div>
        <HeroSample />
      </section>

      {status === "error" && <ErrorBanner message={error} onRetry={disabled ? undefined : onSubmit} />}

      <section className="panel" aria-labelledby="request-title">
        <div className="panel-head">
          <div>
            <h3 id="request-title">Client message</h3>
            <p>Paste the email or chat you received, or start from an example.</p>
          </div>
        </div>

        <div className="chips" role="group" aria-label="Example requests">
          {EXAMPLES.map((ex) => (
            <button
              key={ex.id}
              className={`chip ${activeExample === ex.id && value === ex.text ? "chip-on" : ""}`}
              onClick={() => { setActiveExample(ex.id); onChange(ex.text); }}
              disabled={loading}
              title={ex.hint}
            >
              <Icon name="file" size={14} /> {ex.label}
            </button>
          ))}
        </div>

        <textarea
          className="textarea"
          rows={9}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="e.g. Hi, we need a website for our business. It should look modern and let customers order online..."
          disabled={loading}
          aria-label="Client project request"
        />

        <div className="panel-footer">
          <span className={`counter ${tooLong ? "over" : ""}`}>
            {value.length} / {MAX_LENGTH}
            {hint && <> &middot; {hint}</>}
          </span>
          <button className="btn btn-primary btn-lg" onClick={onSubmit} disabled={disabled}>
            {loading ? (
              <>
                <span className="spinner" /> Analysing
              </>
            ) : (
              <>
                <Icon name="sparkles" /> Analyse requirements
              </>
            )}
          </button>
        </div>
        {!loading && <p className="shortcut">Tip: press Ctrl + Enter to analyse.</p>}
      </section>

      {loading && <LoadingState onCancel={onCancel} />}

      {!loading && history.length > 0 && (
        <section className="history" aria-labelledby="history-title">
          <h3 id="history-title"><Icon name="clock" size={17} /> Recent analyses</h3>
          <ul>
            {history.map((s) => (
              <li key={s.id}>
                <button className="history-open" onClick={() => onOpenHistory(s)}>
                  <span className="history-text">{s.requestText.slice(0, 90)}{s.requestText.length > 90 ? "…" : ""}</span>
                  <span className="history-meta">
                    {s.analysis.confirmed.length} confirmed, {s.analysis.unclear.length + s.analysis.vague_terms.length} to clarify,{" "}
                    {s.analysis.missing.length} missing
                  </span>
                </button>
                <button className="btn btn-icon btn-sm" onClick={() => onDeleteHistory(s.id)} aria-label="Delete this saved analysis" title="Delete">
                  <Icon name="trash" size={15} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
