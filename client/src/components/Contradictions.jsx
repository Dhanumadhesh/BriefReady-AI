import { useMemo, useState } from "react";
import { Icon } from "./Icons";
import ErrorBanner from "./ErrorBanner";
import { buildSegments, findQuoteRange } from "../lib/quotes";
import { MAX_NOTE_LENGTH, hasUserWork, setNote, setStatus } from "../lib/contradictions";
import { copyText } from "../lib/export";
import { useToast } from "../hooks/toast-context";

// The client's original message with both conflicting statements marked, so the freelancer can re-read them in context.
function MessageExcerpt({ requestText, item }) {
  const segments = useMemo(() => {
    const ranges = [];
    const a = findQuoteRange(requestText, item.statement_a);
    const b = findQuoteRange(requestText, item.statement_b);
    if (a) ranges.push({ id: "a", start: a[0], end: a[1], cat: "a" });
    if (b) ranges.push({ id: "b", start: b[0], end: b[1], cat: "b" });
    return { list: buildSegments(requestText, ranges), found: ranges.length };
  }, [requestText, item.statement_a, item.statement_b]);

  return (
    <div className="cx-excerpt">
      {segments.found < 2 && <p className="req-note">One of the statements could not be located in the message text.</p>}
      <p className="cx-excerpt-text">
        {segments.list.map((s) =>
          s.ids.length ? (
            <mark key={s.start} className={`mk ${s.ids.includes("a") ? "mk-a" : "mk-b"}`}>
              {s.text}
              <sup className="mk-tag">{s.ids.map((i) => i.toUpperCase()).join("+")}</sup>
            </mark>
          ) : (
            <span key={s.start}>{s.text}</span>
          )
        )}
      </p>
    </div>
  );
}

function ContradictionCard({ item, requestText, onStatus, onNote }) {
  const toast = useToast();
  const [showMessage, setShowMessage] = useState(false);
  const resolved = item.status === "resolved";
  const sev = item.severity.toLowerCase();

  async function copyQuestion() {
    toast((await copyText(item.clarification_question)) ? "Question copied" : "Could not copy", "ok");
  }

  return (
    <article className={`cx cx-${sev} ${resolved ? "is-resolved" : ""}`} aria-labelledby={`cx-${item.id}`}>
      <header className="cx-head">
        <h4 id={`cx-${item.id}`}>
          <span className="cx-id">{item.label}</span>
          {item.affected_requirement && <span className="cx-affected">{item.affected_requirement}</span>}
        </h4>
        <div className="cx-badges">
          <span className={`severity severity-${sev}`}>
            <Icon name="alert-triangle" size={13} /> {item.severity} severity
          </span>
          <span className={`status-pill ${resolved ? "status-resolved" : "status-open"}`}>{resolved ? "Resolved" : "Unresolved"}</span>
        </div>
      </header>

      <div className="cx-statements">
        <figure className="cx-statement">
          <figcaption>Statement A</figcaption>
          <q className="quote">{item.statement_a}</q>
        </figure>
        <span className="cx-vs" aria-hidden="true">vs</span>
        <figure className="cx-statement">
          <figcaption>Statement B</figcaption>
          <q className="quote">{item.statement_b}</q>
        </figure>
      </div>

      <p className="detail">
        <span className="detail-label">Why these may conflict</span>
        {item.explanation}
      </p>

      <div className="cx-question">
        <span className="detail-label">Suggested question for the client</span>
        <div className="cx-question-row">
          <p>{item.clarification_question}</p>
          <button className="btn btn-icon btn-sm" onClick={copyQuestion} aria-label={`Copy question for ${item.label}`} title="Copy">
            <Icon name="copy" size={15} />
          </button>
        </div>
      </div>

      <label className="cx-note">
        <span className="detail-label">Your clarification note</span>
        <textarea
          className="textarea"
          rows={2}
          maxLength={MAX_NOTE_LENGTH}
          value={item.note}
          onChange={(e) => onNote(e.target.value)}
          placeholder="Write down what the client said, or what you still need to ask."
        />
      </label>

      <div className="cx-actions">
        <div className="seg" role="group" aria-label={`Status of ${item.label}`}>
          <button className={`seg-btn ${!resolved ? "is-on" : ""}`} aria-pressed={!resolved} onClick={() => onStatus("unresolved")}>
            Unresolved
          </button>
          <button className={`seg-btn seg-ok ${resolved ? "is-on" : ""}`} aria-pressed={resolved} onClick={() => onStatus("resolved")}>
            <Icon name="check" size={14} /> Resolved
          </button>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={() => setShowMessage((v) => !v)} aria-expanded={showMessage}>
          <Icon name="search" size={15} /> {showMessage ? "Hide original message" : "Show in original message"}
        </button>
      </div>
      <p className="cx-hint">Only you can mark this resolved. The client&rsquo;s original request is never changed.</p>

      {showMessage && <MessageExcerpt requestText={requestText} item={item} />}
    </article>
  );
}

export default function Contradictions({ requestText, contradictions, loading, error, onDetect, onCancel, onChange }) {
  const [filter, setFilter] = useState("all");
  // Checking again can replace the list, so it takes a second click when the user has already done work
  const [confirming, setConfirming] = useState(false);

  const items = contradictions?.items ?? [];
  const open = items.filter((i) => i.status === "unresolved").length;
  const visible = items.filter((i) => filter === "all" || i.status === filter);
  const checked = Boolean(contradictions);

  function run() {
    setConfirming(false);
    onDetect();
  }

  return (
    <section className="contradictions" aria-labelledby="contradictions-title">
      <header className="section-head">
        <div>
          <h3 id="contradictions-title">Contradiction Detection</h3>
          <p>
            AI flags statements in the client&rsquo;s message that may conflict. It never decides which one is right. You decide what is
            resolved.
          </p>
        </div>
        {!loading && !confirming && (
          <button
            className={`btn ${checked ? "btn-secondary" : "btn-primary"}`}
            onClick={checked && hasUserWork(contradictions) ? () => setConfirming(true) : run}
          >
            <Icon name={checked ? "refresh" : "search"} /> {checked ? "Check again" : "Check for contradictions"}
          </button>
        )}
      </header>

      {confirming && !loading && (
        <div className="criteria-status" role="alert">
          <span>Checking again replaces the list. Status and notes are kept only for conflicts that are found again.</span>
          <button className="btn btn-secondary btn-sm" onClick={run}>Check again</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setConfirming(false)}>Keep current</button>
        </div>
      )}

      {loading && (
        <div className="criteria-status" role="status">
          <span className="spinner" /> Looking for contradictions
          <button className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel</button>
        </div>
      )}

      {error && !loading && <ErrorBanner title="Contradictions could not be checked" message={error} onRetry={onDetect} />}

      {!checked && !loading && !error && (
        <p className="empty">
          This message has not been checked yet. The check makes one AI call and the result is saved with this project. Until then,
          nothing here affects the readiness level or the acceptance criteria.
        </p>
      )}

      {checked && contradictions.removedItems > 0 && (
        <p className="criteria-status">
          {contradictions.removedItems} AI {contradictions.removedItems === 1 ? "suggestion was" : "suggestions were"} removed because its
          quotes could not be verified in the message, it was incomplete, or it repeated another.
        </p>
      )}

      {checked && contradictions.insufficient && (
        <p className="empty">
          There isn&rsquo;t enough information in this message to compare statements. Ask the client for more detail, then analyse the
          updated message.
        </p>
      )}

      {checked && !contradictions.insufficient && items.length === 0 && (
        <p className="empty cx-none">
          <Icon name="check-circle" size={18} /> No potential contradictions detected in this project request. This is a helpful check, not a
          guarantee.
        </p>
      )}

      {items.length > 0 && (
        <>
          <div className="chips" role="group" aria-label="Filter by status">
            <button className={`chip ${filter === "all" ? "chip-on" : ""}`} onClick={() => setFilter("all")}>
              All <span className="chip-count">{items.length}</span>
            </button>
            <button className={`chip ${filter === "unresolved" ? "chip-on" : ""}`} onClick={() => setFilter("unresolved")}>
              Unresolved <span className="chip-count">{open}</span>
            </button>
            <button className={`chip ${filter === "resolved" ? "chip-on" : ""}`} onClick={() => setFilter("resolved")}>
              Resolved <span className="chip-count">{items.length - open}</span>
            </button>
          </div>

          {visible.length === 0 && <p className="empty">Nothing in this group.</p>}

          {visible.map((item) => (
            <ContradictionCard
              key={item.id}
              item={item}
              requestText={requestText}
              onStatus={(status) => onChange(setStatus(contradictions, item.id, status))}
              onNote={(note) => onChange(setNote(contradictions, item.id, note))}
            />
          ))}
        </>
      )}
    </section>
  );
}
