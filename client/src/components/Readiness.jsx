import { Icon } from "./Icons";
import { CLARIFY_MIN, READY_MIN, WEIGHTS } from "../lib/readiness";

const CATEGORY_LABEL = { missing: "Missing", unclear: "Unclear", vague: "Vague", question: "Open question" };

const ROW_LABEL = {
  missing: "Missing decisions",
  unclear: "Unclear requirements",
  vague: "Vague terms",
  highQuestion: "High-priority questions",
};

const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

// Circular 0–100 indicator. The number inside is real text, so it is readable by everyone.
function ScoreRing({ score, size = "sm" }) {
  return (
    <span className={`ring ring-${size}`} style={{ "--score": score }}>
      <span>
        <strong>{score}</strong>
        <small>/100</small>
      </span>
    </span>
  );
}

// Small version for the workspace summary bar. Opens the full breakdown.
export function ReadinessBadge({ readiness, onOpen }) {
  if (!readiness) return null; // the Readiness tab explains the problem
  return (
    <button className={`readiness-badge level-${readiness.level.id}`} onClick={onOpen}>
      <ScoreRing score={readiness.score} />
      <span className="readiness-badge-text">
        <span>Project readiness</span>
        <strong>{readiness.level.label}</strong>
      </span>
    </button>
  );
}

function levelReason({ level, score, openHigh, openHighContradictions, confirmed }) {
  if (level.id === "ready") return "The requirements look clear enough to plan the work. Check any remaining items before you quote.";
  if (confirmed === 0) return "Nothing is firmly confirmed yet, so there is no agreed scope to build.";
  if (level.id === "not-ready") return "Too many decisions are still open. Get answers before you quote or start.";
  if (score >= READY_MIN) {
    const parts = [];
    if (openHigh > 0) parts.push(`${openHigh} high-priority ${openHigh === 1 ? "question is" : "questions are"} still open`);
    if (openHighContradictions > 0) {
      parts.push(`${openHighContradictions} high-severity ${openHighContradictions === 1 ? "contradiction is" : "contradictions are"} unresolved`);
    }
    return `The score is high, but ${parts.join(" and ")}.`;
  }
  return "Some important points are still open. Clarify them before you commit to scope or price.";
}

// Full view for the "Readiness" tab.
export default function Readiness({ readiness, onShowQuestions, onShowContradictions }) {
  if (!readiness) {
    return (
      <p className="empty" role="alert">
        The readiness score can&rsquo;t be calculated because this saved analysis is incomplete. Analyse the client message again.
      </p>
    );
  }

  const { score, level, confirmed, credit, rows, adjustment, issues, openHighContradictions, contradictionsChecked } = readiness;

  return (
    <div className="split">
      <section aria-labelledby="readiness-title">
        <div className={`score-head level-${level.id}`}>
          <ScoreRing score={score} size="lg" />
          <div>
            <h3 id="readiness-title">Project Readiness Score</h3>
            <span className="level-pill">{level.label}</span>
            <p>{levelReason(readiness)}</p>
          </div>
        </div>
        <p className="score-note">
          This is an application-level readiness indicator, not a scientifically validated prediction.
        </p>

        {/* Contradictions never change the number, so nothing is counted twice. They can only hold the level back. */}
        {openHighContradictions > 0 ? (
          <p className="contradiction-note" role="status">
            <Icon name="alert-triangle" size={16} />
            <span>
              {openHighContradictions} high-severity {openHighContradictions === 1 ? "contradiction is" : "contradictions are"} unresolved, so this
              project can&rsquo;t be marked Ready. The score number is not changed.{" "}
              <button className="link-btn" onClick={onShowContradictions}>Review contradictions</button>
            </span>
          </p>
        ) : !contradictionsChecked ? (
          <p className="contradiction-note" role="status">
            <Icon name="alert-triangle" size={16} />
            <span>
              Contradictions have not been checked yet, so this score does not reflect them.{" "}
              <button className="link-btn" onClick={onShowContradictions}>Check now</button>
            </span>
          </p>
        ) : null}

        <h4 className="score-sub">How it was calculated</h4>
        <table className="breakdown">
          <tbody>
            <tr>
              <th scope="row">Starting score</th>
              <td>100</td>
            </tr>
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row">
                  {ROW_LABEL[r.id]}
                  <small>
                    {r.count} × {r.each} points
                    {r.merged > 0 && `, ${r.merged} repeat${r.merged === 1 ? "" : "s"} not counted twice`}
                  </small>
                </th>
                <td>{signed(r.points)}</td>
              </tr>
            ))}
            <tr>
              <th scope="row">
                Confirmed requirements
                <small>
                  {confirmed} confirmed, {WEIGHTS.confirmedCredit} points back each, up to {WEIGHTS.maxConfirmedCredit}
                </small>
              </th>
              <td>{signed(credit)}</td>
            </tr>
            {adjustment && (
              <tr>
                <th scope="row">{adjustment.reason}</th>
                <td>{signed(adjustment.points)}</td>
              </tr>
            )}
            <tr className="breakdown-total">
              <th scope="row">Readiness score</th>
              <td>{score}</td>
            </tr>
          </tbody>
        </table>
        <p className="score-note">
          Ready: {READY_MIN} or more with no open high-priority question. Needs Clarification: {CLARIFY_MIN} or more.
          Not Ready: below {CLARIFY_MIN}, or nothing confirmed.
        </p>
      </section>

      <section aria-labelledby="issues-title">
        <header className="section-head">
          <div>
            <h3 id="issues-title">What&rsquo;s affecting the score</h3>
            <p>
              {issues.length === 0
                ? "No unresolved issues were found."
                : `${issues.length} unresolved ${issues.length === 1 ? "issue" : "issues"}, biggest first.`}
            </p>
          </div>
        </header>

        <ul className="rows">
          {issues.map((issue) => (
            <li key={issue.id} className={`issue issue-${issue.category}`}>
              <div className="issue-head">
                <strong>{issue.title}</strong>
                <span className="issue-points">{signed(-issue.points)}</span>
              </div>
              <p className="issue-tags">
                {[...new Set(issue.categories.length ? issue.categories : ["question"])].map((c) => CATEGORY_LABEL[c]).join(", ")}
                {issue.highPriority && <span className="priority priority-high">High priority</span>}
              </p>
              {issue.detail && <p className="detail">{issue.detail}</p>}
              <p className="issue-action">{issue.action}</p>
            </li>
          ))}
        </ul>

        <h4 className="score-sub">How to improve the score</h4>
        <ol className="improve">
          {issues.length > 0 ? (
            <>
              <li>Send the client the questions above, starting with the high-priority ones.</li>
              <li>Add their answers to the original message.</li>
              <li>Press New analysis, paste the updated message and analyse it again. The score is recalculated.</li>
            </>
          ) : (
            <li>Confirm the scope with the client in writing, and analyse again if anything changes.</li>
          )}
        </ol>
        <div className="actions">
          <button className="btn btn-secondary" onClick={onShowQuestions}>
            <Icon name="help-circle" /> Go to questions
          </button>
        </div>
      </section>
    </div>
  );
}
