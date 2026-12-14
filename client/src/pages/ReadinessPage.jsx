import { Link, useNavigate } from "react-router-dom";
import { Icon } from "../components/Icons";
import Readiness from "../components/Readiness";
import { computeReadiness } from "../lib/readiness";
import { countOpenHigh, isValidContradictions } from "../lib/contradictions";
import { getSessionTitle } from "../lib/storage";

export default function ReadinessPage({ projects, activeSession, onSelectProject }) {
  const navigate = useNavigate();
  const session = activeSession || projects[0] || null;

  if (!session) {
    return (
      <div className="page-stack">
        <header className="page-head">
          <div>
            <h1>Readiness Insights</h1>
            <p>Rule-based 0–100 clarity scoring across your client briefs.</p>
          </div>
        </header>
        <section className="empty-card">
          <div className="empty-icon"><Icon name="gauge" size={28} /></div>
          <h2>No readiness data yet</h2>
          <p>Analyze a client request to calculate its readiness score, point deductions, and next actions. Use New Analysis at the top to begin.</p>
        </section>
      </div>
    );
  }

  const contradictions = isValidContradictions(session.contradictions) ? session.contradictions : null;
  const readiness = computeReadiness(session.analysis, {
    checked: Boolean(contradictions),
    openHigh: countOpenHigh(contradictions),
  });

  return (
    <div className="page-stack">
      <header className="page-head">
        <div>
          <h1>Readiness Insights</h1>
          <p>Transparent breakdown of what is blocking sign-off and what to clarify next.</p>
        </div>
        {projects.length > 0 && (
          <div className="page-head-actions">
            <select
              className="select-input"
              value={session.id}
              onChange={(e) => {
                const found = projects.find((p) => p.id === e.target.value);
                if (found) onSelectProject(found);
              }}
              aria-label="Select project for readiness insights"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{getSessionTitle(p)}</option>
              ))}
            </select>
            <Link className="btn btn-secondary" to={`/workspace/${session.id}`}>
              Open Workspace
            </Link>
          </div>
        )}
      </header>

      <Readiness
        readiness={readiness}
        onShowQuestions={() => navigate(`/workspace/${session.id}?tab=questions`)}
        onShowContradictions={() => navigate(`/workspace/${session.id}?tab=contradictions`)}
      />
    </div>
  );
}
