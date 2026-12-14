import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "../components/Icons";
import LegacyMigrationBanner from "../components/LegacyMigrationBanner";
import { computeReadiness } from "../lib/readiness";
import { countOpenHigh, isValidContradictions } from "../lib/contradictions";
import { getSessionTitle } from "../lib/storage";
import { useToast } from "../hooks/toast-context";

function formatDate(ts) {
  if (!ts) return "—";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(ts);
}

export default function ProjectsPage({
  projects,
  projectsLoading = false,
  onOpenProject,
  onRenameProject,
  onDeleteProject,
  legacyCount = 0,
  importingLegacy = false,
  onImportLegacy,
  onDismissLegacy,
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [editing, setEditing] = useState(null); // { id, title }
  const [confirmDelete, setConfirmDelete] = useState(null); // project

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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = enriched.filter((p) => {
      const matchesQ = !q || p.title.toLowerCase().includes(q) || p.requestText.toLowerCase().includes(q);
      const matchesStatus = statusFilter === "all" || p.readiness?.level?.label === statusFilter;
      return matchesQ && matchesStatus;
    });

    list.sort((a, b) => {
      if (sortBy === "newest") return (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt);
      if (sortBy === "score-desc") return (b.readiness?.score ?? 0) - (a.readiness?.score ?? 0);
      if (sortBy === "score-asc") return (a.readiness?.score ?? 0) - (b.readiness?.score ?? 0);
      return a.title.localeCompare(b.title);
    });
    return list;
  }, [enriched, search, statusFilter, sortBy]);

  async function handleSaveRename(e) {
    e.preventDefault();
    if (!editing || !editing.title.trim()) return;
    try {
      await onRenameProject(editing.id, editing.title.trim());
      toast("Project title updated");
      setEditing(null);
    } catch (err) {
      toast(err.message || "Could not update project title", "error");
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    try {
      await onDeleteProject(confirmDelete.id);
      toast("Project deleted");
      setConfirmDelete(null);
    } catch (err) {
      toast(err.message || "Could not delete project", "error");
    }
  }

  return (
    <div className="page-stack">
      <header className="page-head">
        <div>
          <h1>My Projects</h1>
          <p>Manage all analyzed client requests, track readiness, and reopen briefs anytime.</p>
        </div>
      </header>

      <LegacyMigrationBanner
        count={legacyCount}
        importing={importingLegacy}
        onImport={onImportLegacy}
        onDismiss={onDismissLegacy}
      />

      <section className="panel">
        <div className="toolbar toolbar-spread">
          <div className="search-box search-box-wide">
            <Icon name="search" size={16} />
            <input
              type="search"
              className="input input-search"
              placeholder="Search by project title or client message..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search projects"
            />
          </div>

          <div className="toolbar-group">
            <select
              className="select-input"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter projects by readiness status"
            >
              <option value="all">All statuses</option>
              <option value="Ready">Ready</option>
              <option value="Needs Clarification">Needs Clarification</option>
              <option value="Not Ready">Not Ready</option>
            </select>

            <select
              className="select-input"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort projects"
            >
              <option value="newest">Sort: Newest first</option>
              <option value="score-desc">Sort: Highest readiness</option>
              <option value="score-asc">Sort: Lowest readiness</option>
              <option value="title">Sort: Title (A–Z)</option>
            </select>
          </div>
        </div>

        {projectsLoading ? (
          <div className="empty-inline" role="status" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            <h3>Loading your projects…</h3>
            <p>Fetching your private workspace projects.</p>
          </div>
        ) : enriched.length === 0 ? (
          <div className="empty-inline">
            <Icon name="folder" size={28} />
            <h3>No saved projects yet</h3>
            <p>Start a new analysis to create your first project workspace.</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-inline">
            <h3>No matching projects</h3>
            <p>Try clearing your search query or changing the status filter.</p>
            <button type="button" className="btn btn-secondary" onClick={() => { setSearch(""); setStatusFilter("all"); }}>
              Clear filters
            </button>
          </div>
        ) : (
          <div className="projects-grid">
            {filtered.map((p) => {
              const lvl = p.readiness?.level?.label || "Not Ready";
              const lvlClass = lvl === "Ready" ? "status-resolved" : lvl === "Needs Clarification" ? "severity-medium" : "severity-high";
              const doneTasks = p.checklist.filter((c) => c.done).length;
              return (
                <article key={p.id} className="project-card">
                  <div className="project-card-top">
                    <span className={`status-pill ${lvlClass}`}>{lvl}</span>
                    <span className="project-score">{p.readiness?.score ?? 0}/100</span>
                  </div>
                  <h3>{p.title}</h3>
                  <p className="project-card-excerpt">
                    {p.requestText.slice(0, 130)}{p.requestText.length > 130 ? "…" : ""}
                  </p>
                  <div className="project-card-metrics">
                    <span>{p.analysis.confirmed.length} confirmed</span>
                    <span>{p.analysis.clarification_questions.length} questions</span>
                    <span>{doneTasks}/{p.checklist.length} tasks</span>
                  </div>
                  <div className="project-card-footer">
                    <span className="project-date">Updated {formatDate(p.updatedAt || p.createdAt)}</span>
                    <div className="project-card-actions">
                      <button
                        type="button"
                        className="btn btn-icon btn-sm"
                        onClick={() => setEditing({ id: p.id, title: p.title })}
                        aria-label={`Rename ${p.title}`}
                        title="Rename project"
                      >
                        <Icon name="edit" size={15} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-icon btn-sm"
                        onClick={() => setConfirmDelete(p)}
                        aria-label={`Delete ${p.title}`}
                        title="Delete project"
                      >
                        <Icon name="trash" size={15} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          onOpenProject(p);
                          navigate(`/workspace/${p.id}`);
                        }}
                      >
                        Open
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Rename Modal */}
      {editing && (
        <div className="modal-backdrop" role="presentation" onClick={() => setEditing(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="rename-title" onClick={(e) => e.stopPropagation()}>
            <header className="modal-head">
              <h3 id="rename-title">Rename Project</h3>
              <button type="button" className="btn btn-icon btn-sm" onClick={() => setEditing(null)} aria-label="Close modal">
                <Icon name="x" size={16} />
              </button>
            </header>
            <form onSubmit={handleSaveRename}>
              <div className="field">
                <label className="field-label" htmlFor="project-rename-input">Project title</label>
                <input
                  id="project-rename-input"
                  className="input"
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  maxLength={100}
                  autoFocus
                  required
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={!editing.title.trim()}>Save Title</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="modal-backdrop" role="presentation" onClick={() => setConfirmDelete(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="delete-title" onClick={(e) => e.stopPropagation()}>
            <header className="modal-head">
              <h3 id="delete-title">Delete Project?</h3>
              <button type="button" className="btn btn-icon btn-sm" onClick={() => setConfirmDelete(null)} aria-label="Close modal">
                <Icon name="x" size={16} />
              </button>
            </header>
            <p className="modal-body-text">
              Are you sure you want to delete <strong>{confirmDelete.title}</strong>? This permanently removes the project from your account and cannot be undone.
            </p>
            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmDelete(null)}>Cancel</button>
              <button type="button" className="btn btn-danger" onClick={handleConfirmDelete}>Delete Project</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
