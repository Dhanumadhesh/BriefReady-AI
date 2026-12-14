import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Icon } from "../components/Icons";
import LegacyMigrationBanner from "../components/LegacyMigrationBanner";
import { computeReadiness } from "../lib/readiness";
import { countOpenHigh, isValidContradictions } from "../lib/contradictions";
import { getSessionTitle } from "../lib/storage";

function formatDate(ts) {
  if (!ts) return "Just now";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(ts);
}

export default function DashboardPage({
  projects,
  projectsLoading = false,
  onOpenProject,
  profile,
  legacyCount = 0,
  importingLegacy = false,
  onImportLegacy,
  onDismissLegacy,
}) {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [levelFilter, setLevelFilter] = useState("all");

  const enriched = useMemo(() => {
    return projects.map((p) => {
      const contradictions = isValidContradictions(p.contradictions) ? p.contradictions : null;
      const readiness = computeReadiness(p.analysis, {
        checked: Boolean(contradictions),
        openHigh: countOpenHigh(contradictions),
      });
      return {
        ...p,
        title: getSessionTitle(p),
        readiness,
      };
    });
  }, [projects]);

  const stats = useMemo(() => {
    const total = enriched.length;
    const readyCount = enriched.filter((p) => p.readiness?.level?.label === "Ready").length;
    const avgReadiness = total
      ? Math.round(enriched.reduce((sum, p) => sum + (p.readiness?.score ?? 0), 0) / total)
      : 0;
    const count = (label) => enriched.filter((p) => p.readiness?.level?.label === label).length;
    const levels = ["Ready", "Needs Clarification", "Not Ready"].map((label) => ({ label, n: count(label) }));
    const pending = enriched.reduce((sum, p) => sum + (p.pendingApprovals || 0), 0);
    return { total, readyCount, avgReadiness, levels, pending };
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((p) => {
      const matchesQuery = !q || p.title.toLowerCase().includes(q) || p.requestText.toLowerCase().includes(q);
      const matchesLevel = levelFilter === "all" || p.readiness?.level?.label === levelFilter;
      return matchesQuery && matchesLevel;
    });
  }, [enriched, search, levelFilter]);

  const recentActivity = useMemo(() => {
    return [...enriched]
      .sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt))
      .slice(0, 5);
  }, [enriched]);

  return (
    <div className="page-stack">
      <header className="page-head">
        <div>
          <h1>Welcome back{profile?.name ? `, ${profile.name}` : ""}</h1>
          <p>Review client requirements, track readiness scores, and resolve ambiguities before building.</p>
        </div>
        <div className="page-head-actions">
          <Link className="btn btn-secondary" to="/projects">
            <Icon name="folder" size={16} /> View all projects
          </Link>
          <Link className="btn btn-secondary" to="/assistant"><Icon name="mic" size={16} /> Ask the assistant</Link>
          <Link className="btn btn-primary" to="/new"><Icon name="plus" size={16} /> New analysis</Link>
        </div>
      </header>

      <LegacyMigrationBanner
        count={legacyCount}
        importing={importingLegacy}
        onImport={onImportLegacy}
        onDismiss={onDismissLegacy}
      />

      {/* Statistics */}
      <section className="stats-grid" aria-label="Project statistics">
        <article className="stat-card">
          <div className="stat-icon tone-blue"><Icon name="folder" size={20} /></div>
          <div>
            <span className="stat-label">Total Projects</span>
            <strong className="stat-value">{stats.total}</strong>
          </div>
        </article>
        <article className="stat-card">
          <div className="stat-icon tone-warn"><Icon name="gauge" size={20} /></div>
          <div>
            <span className="stat-label">In progress (not yet ready)</span>
            <strong className="stat-value">{stats.total - stats.readyCount}</strong>
          </div>
        </article>
        <article className="stat-card">
          <div className="stat-icon tone-violet"><Icon name="help-circle" size={20} /></div>
          <div>
            <span className="stat-label">Pending client approvals</span>
            <strong className="stat-value">{stats.pending}</strong>
          </div>
        </article>
        <article className="stat-card">
          <div className="stat-icon tone-ok"><Icon name="check-circle" size={20} /></div>
          <div>
            <span className="stat-label">Ready to Build</span>
            <strong className="stat-value">{stats.readyCount}</strong>
          </div>
        </article>
        <article className="stat-card">
          <div className="stat-icon tone-violet"><Icon name="gauge" size={20} /></div>
          <div>
            <span className="stat-label">Average Readiness</span>
            <strong className="stat-value">{stats.total ? `${stats.avgReadiness}/100` : "—"}</strong>
          </div>
        </article>
      </section>

      {stats.total > 0 && (
        <section className="panel" aria-label="Requirement readiness overview">
          <h2>Requirement readiness</h2>
          <div className="ready-bar" aria-hidden="true">
            {stats.levels.map((l, i) => <span key={l.label} className={`lv-${i}`} style={{ flexGrow: l.n, display: l.n ? "block" : "none" }} />)}
          </div>
          <ul className="ready-key">
            {stats.levels.map((l, i) => <li key={l.label}><i className={`lv-${i}`} />{l.label}: <strong>{l.n}</strong></li>)}
          </ul>
        </section>
      )}

      {projectsLoading ? (
        <section className="empty-card" role="status" aria-live="polite">
          <span className="skeleton" aria-hidden="true" />
          <span className="skeleton" aria-hidden="true" />
          <h2>Loading your projects…</h2>
          <p>Syncing your saved analyses and project briefs.</p>
        </section>
      ) : enriched.length === 0 ? (
        <section className="empty-card" aria-label="Get started">
          <div className="empty-icon"><Icon name="sparkles" size={28} /></div>
          <h2>Analyze your first client request</h2>
          <p>
            Paste any client email or chat message to extract confirmed requirements, spot vague terms and missing
            decisions, and generate a ready-to-share project brief. Use New Analysis at the top to begin.
          </p>
        </section>
      ) : (
        <div className="dash-grid">
          <section className="panel" aria-labelledby="recent-projects-title">
            <div className="panel-head-row">
              <div>
                <h2 id="recent-projects-title">Recent Projects</h2>
                <p>Jump back into an active brief or filter by readiness.</p>
              </div>
              <div className="toolbar">
                <div className="search-box">
                  <Icon name="search" size={15} />
                  <input
                    type="search"
                    className="input input-search"
                    placeholder="Search projects..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    aria-label="Search recent projects"
                  />
                </div>
                <select
                  className="select-input"
                  value={levelFilter}
                  onChange={(e) => setLevelFilter(e.target.value)}
                  aria-label="Filter by readiness level"
                >
                  <option value="all">All statuses</option>
                  <option value="Ready">Ready</option>
                  <option value="Needs Clarification">Needs Clarification</option>
                  <option value="Not Ready">Not Ready</option>
                </select>
              </div>
            </div>

            {filtered.length === 0 ? (
              <p className="empty">No projects match your current filter.</p>
            ) : (
              <ul className="project-list">
                {filtered.slice(0, 6).map((p) => {
                  const lvl = p.readiness?.level?.label || "Not Ready";
                  const lvlClass = lvl === "Ready" ? "status-resolved" : lvl === "Needs Clarification" ? "severity-medium" : "severity-high";
                  return (
                    <li key={p.id} className="project-row">
                      <button
                        type="button"
                        className="project-row-btn"
                        onClick={() => {
                          onOpenProject(p);
                          navigate(`/workspace/${p.id}`);
                        }}
                      >
                        <div className="project-row-main">
                          <strong>{p.title}</strong>
                          <span className="project-row-snippet">
                            {p.requestText.slice(0, 100)}{p.requestText.length > 100 ? "…" : ""}
                          </span>
                        </div>
                        <div className="project-row-meta">
                          <span className={`status-pill ${lvlClass}`}>{lvl} ({p.readiness?.score ?? 0})</span>
                          <span className="project-date">{formatDate(p.updatedAt || p.createdAt)}</span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <aside className="panel" aria-labelledby="activity-title">
            <div className="panel-head">
              <h2 id="activity-title">Recent Activity</h2>
              <p>Latest project reviews and edits.</p>
            </div>
            <ul className="activity-list">
              {recentActivity.map((p) => (
                <li key={p.id} className="activity-item">
                  <span className="activity-dot" aria-hidden="true" />
                  <div>
                    <Link
                      to={`/workspace/${p.id}`}
                      onClick={() => onOpenProject(p)}
                      className="activity-title"
                    >
                      {p.title}
                    </Link>
                    <p className="activity-meta">
                      {p.analysis.confirmed.length} confirmed · {p.analysis.clarification_questions.length} questions · {formatDate(p.updatedAt || p.createdAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      )}
    </div>
  );
}
