import { useEffect } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import Workspace from "../components/Workspace";
import { Icon } from "../components/Icons";

export default function WorkspacePage({
  projects,
  activeSession,
  onSelectProject,
  onUpdateProject,
  forcedTab = null,
}) {
  const { id } = useParams();
  const [searchParams] = useSearchParams();

  const target = id
    ? projects.find((p) => p.id === id) || (activeSession?.id === id ? activeSession : null)
    : activeSession || projects[0] || null;

  useEffect(() => {
    if (target && target.id !== activeSession?.id) {
      onSelectProject(target);
    }
  }, [target, activeSession?.id, onSelectProject]);

  if (!target) {
    return (
      <div className="page-stack">
        <section className="empty-card">
          <div className="empty-icon"><Icon name="file" size={28} /></div>
          <h2>No project selected</h2>
          <p>Choose a project from My Projects or start a new requirement analysis to open the workspace. Use New Analysis at the top to begin.</p>
          <div className="empty-actions">
            <Link className="btn btn-secondary" to="/projects">
              <Icon name="folder" size={16} /> My Projects
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const initialTab = forcedTab || searchParams.get("tab") || "analysis";

  return (
    <Workspace
      key={`${target.id}-${initialTab}`}
      session={target}
      initialTab={initialTab}
      onUpdate={(patch) => onUpdateProject(target.id, patch)}
    />
  );
}
