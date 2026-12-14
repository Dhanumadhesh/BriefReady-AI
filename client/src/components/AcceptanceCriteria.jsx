import { useRef, useState } from "react";
import { Icon } from "./Icons";
import ErrorBanner from "./ErrorBanner";
import { MAX_CRITERION_LENGTH, addCriterion, deleteCriterion, editCriterion, restoreCriterion, setVerified } from "../lib/criteria";

function Criterion({ criterion, number, onEdit, onRestore, onVerify, onDelete }) {
  const before = useRef(criterion);
  const label = `Criterion ${number}`;

  return (
    <li>
      <span className="crit-num">{number}.</span>
      <div className="crit-body">
        <textarea
          className="crit-text"
          rows={2}
          maxLength={MAX_CRITERION_LENGTH}
          value={criterion.text}
          aria-label={label}
          onFocus={() => (before.current = criterion)}
          onChange={(e) => onEdit(e.target.value)}
          // An emptied criterion goes back to its old wording (use the bin to delete)
          onBlur={() => !criterion.text.trim() && onRestore(before.current)}
        />
        <div className="crit-meta">
          <label className={criterion.verified ? "is-verified" : ""}>
            <input type="checkbox" checked={Boolean(criterion.verified)} onChange={(e) => onVerify(e.target.checked)} />
            {criterion.verified ? "Verified" : "Not verified"}
          </label>
          <span>{criterion.origin === "user" ? "Added by you" : criterion.edited ? "AI draft, edited by you" : "AI draft"}</span>
        </div>
      </div>
      <button className="btn btn-icon btn-sm" onClick={onDelete} aria-label={`Delete ${label.toLowerCase()}`} title="Delete">
        <Icon name="trash" size={15} />
      </button>
    </li>
  );
}

function AddCriterion({ onAdd, name }) {
  const [draft, setDraft] = useState("");

  function submit(e) {
    e.preventDefault();
    if (!draft.trim()) return;
    onAdd(draft);
    setDraft("");
  }

  return (
    <form className="add-row" onSubmit={submit}>
      <input
        className="input"
        value={draft}
        maxLength={MAX_CRITERION_LENGTH}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Add a criterion"
        aria-label={`New criterion for ${name}`}
      />
      <button className="btn btn-secondary" type="submit" disabled={!draft.trim()}>
        <Icon name="plus" /> Add
      </button>
    </form>
  );
}

export default function AcceptanceCriteria({ confirmed, openConflicts = 0, outdated = false, onShowContradictions, acceptance, loading, error, onGenerate, onCancel, onChange }) {
  // Regenerating replaces the user's edits, so it takes a second click
  const [confirming, setConfirming] = useState(false);

  // Before generation, list the confirmed requirements that will be used
  const items =
    acceptance?.items ??
    confirmed.map((c, index) => ({ id: `confirmed-${index}`, index, requirement: c.requirement, quote: c.source_quote, criteria: [] }));

  function regenerate() {
    setConfirming(false);
    onGenerate();
  }

  return (
    <section className="criteria" aria-labelledby="criteria-title">
      <header className="section-head">
        <div>
          <h3 id="criteria-title">Acceptance Criteria</h3>
          <p>Drafted by AI from confirmed requirements only. Review them before you share or test against them.</p>
        </div>
        {confirmed.length > 0 && !loading && !confirming && (
          <button
            className={`btn ${acceptance ? "btn-secondary" : "btn-primary"}`}
            onClick={acceptance ? () => setConfirming(true) : onGenerate}
          >
            <Icon name={acceptance ? "refresh" : "sparkles"} /> {acceptance ? "Regenerate" : "Generate criteria"}
          </button>
        )}
      </header>

      {confirming && !loading && (
        <div className="criteria-status" role="alert">
          <span>Regenerating replaces all criteria here, including your edits and ticks.</span>
          <button className="btn btn-secondary btn-sm" onClick={regenerate}>Replace them</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setConfirming(false)}>Keep current</button>
        </div>
      )}

      {loading && (
        <div className="criteria-status" role="status">
          <span className="spinner" /> Drafting acceptance criteria
          <button className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel</button>
        </div>
      )}

      {openConflicts > 0 && (
        <p className="criteria-status" role="status">
          <Icon name="alert-triangle" size={16} />
          <span>
            {openConflicts} unresolved {openConflicts === 1 ? "contradiction" : "contradictions"}. Requirements that are part of one get no
            criteria until you resolve it, so no side is assumed.{" "}
            <button className="link-btn" onClick={onShowContradictions}>Review</button>
          </span>
        </p>
      )}

      {acceptance && outdated && !loading && (
        <p className="criteria-status" role="status">
          <Icon name="refresh" size={16} />
          <span>The open contradictions have changed since these criteria were drafted. Regenerate to update them.</span>
        </p>
      )}

      {error && !loading && <ErrorBanner title="Acceptance criteria could not be generated" message={error} onRetry={onGenerate} />}

      {acceptance?.removedCriteria > 0 && (
        <p className="criteria-status">
          {acceptance.removedCriteria} AI {acceptance.removedCriteria === 1 ? "criterion was" : "criteria were"} removed for
          using numbers the client never gave.
        </p>
      )}

      {confirmed.length === 0 && (
        <p className="empty">
          There are no confirmed requirements yet, so there is nothing to write criteria for. Get answers from the client, then
          analyse the updated message.
        </p>
      )}

      {items.map((item) => (
        <article className="req" key={item.id} aria-labelledby={`req-${item.id}`}>
          <p className="req-id">Confirmed requirement {item.index + 1}</p>
          <h4 id={`req-${item.id}`}>{item.requirement}</h4>
          <q className="quote">{item.quote}</q>

          {acceptance && (
            <>
              {(item.status === "insufficient" || item.status === "empty" || item.status === "conflict") && item.criteria.length === 0 && (
                <p className="req-note">{item.reason}</p>
              )}
              <ol className="crit-list">
                {item.criteria.map((c, n) => (
                  <Criterion
                    key={c.id}
                    criterion={c}
                    number={n + 1}
                    onEdit={(text) => onChange(editCriterion(acceptance, item.id, c.id, text))}
                    onRestore={(previous) => onChange(restoreCriterion(acceptance, item.id, previous))}
                    onVerify={(v) => onChange(setVerified(acceptance, item.id, c.id, v))}
                    onDelete={() => onChange(deleteCriterion(acceptance, item.id, c.id))}
                  />
                ))}
              </ol>
              <AddCriterion name={item.requirement} onAdd={(text) => onChange(addCriterion(acceptance, item.id, text))} />
            </>
          )}
        </article>
      ))}
    </section>
  );
}
