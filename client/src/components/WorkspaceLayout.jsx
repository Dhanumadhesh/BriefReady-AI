import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Icon } from "./Icons";
import ErrorBoundary from "./ErrorBoundary";
import { getSessionTitle } from "../lib/storage";

const NAV_ITEMS = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/projects", label: "Projects" },
  { to: "/new", label: "Requirement Analysis" },
  { to: "/brief", label: "Brief" },
  { to: "/assistant", label: "Assistant" },
  { to: "/readiness", label: "Readiness" },
];

function Menu({ label, trigger, children }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (e.key === "Escape" || (e.type === "pointerdown" && !ref.current.contains(e.target))) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <div className="menu" ref={ref}>
      <button type="button" className="menu-trigger" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}>
        {trigger}
      </button>
      {open && (
        <div className="menu-panel" onClick={(e) => e.target.closest("a") && setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  );
}

function getBreadcrumbs(pathname, activeSession) {
  const crumbs = [{ label: "Dashboard", to: "/dashboard" }];
  if (pathname === "/dashboard") return [{ label: "Dashboard", to: null }];
  if (pathname === "/projects") return [...crumbs, { label: "My Projects", to: null }];
  if (pathname === "/new") return [...crumbs, { label: "New Analysis", to: null }];
  if (pathname === "/assistant") return [...crumbs, { label: "AI Assistant", to: null }];
  if (pathname === "/readiness") return [...crumbs, { label: "Readiness Insights", to: null }];
  if (pathname === "/settings") return [...crumbs, { label: "Settings", to: null }];
  if (pathname === "/brief") {
    if (activeSession) {
      return [
        ...crumbs,
        { label: "My Projects", to: "/projects" },
        { label: getSessionTitle(activeSession), to: `/workspace/${activeSession.id}` },
        { label: "Project Brief", to: null },
      ];
    }
    return [...crumbs, { label: "Project Brief", to: null }];
  }
  if (pathname.startsWith("/workspace")) {
    return [
      ...crumbs,
      { label: "My Projects", to: "/projects" },
      { label: activeSession ? getSessionTitle(activeSession) : "Workspace", to: null },
    ];
  }
  return crumbs;
}

export default function WorkspaceLayout({ children, theme, onToggleTheme, activeSession, user, projects = [], onLogout }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const location = useLocation();
  const breadcrumbs = getBreadcrumbs(location.pathname, activeSession);
  const recent = [...projects].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 5);

  async function handleLogoutClick() {
    if (loggingOut || !onLogout) return;
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="app-top">
        <div className="app-top-inner">
          <button type="button" className="btn btn-icon app-burger" aria-expanded={mobileOpen} aria-label="Toggle navigation" onClick={() => setMobileOpen(!mobileOpen)}>
            <Icon name={mobileOpen ? "x" : "menu"} size={20} />
          </button>
          <Link className="app-brand" to="/">
            <img src="/favicon.svg" alt="" width="28" height="28" />
            <span>BriefReady</span>
          </Link>
          <nav className={`app-nav ${mobileOpen ? "is-open" : ""}`} aria-label="Main">
            {NAV_ITEMS.map((item) => (
              <NavLink key={item.to} to={item.to} onClick={() => setMobileOpen(false)}>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="app-actions">
            <button type="button" className="btn btn-icon" onClick={onToggleTheme} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}>
              <Icon name={theme === "dark" ? "sun" : "moon"} size={18} />
            </button>
            <Menu label="Recent activity" trigger={<span>Activity</span>}>
              {recent.length === 0 && <p>No project activity yet.</p>}
              {recent.map((p) => (
                <Link key={p.id} to={`/workspace/${p.id}`}>
                  <strong>{getSessionTitle(p)}</strong>
                  <small>Updated {new Date(p.updatedAt || p.createdAt).toLocaleDateString()}</small>
                </Link>
              ))}
            </Menu>
            <Menu label="Account menu" trigger={<span className="app-avatar">{(user?.name || user?.email || "U").charAt(0).toUpperCase()}</span>}>
              <p><strong>{user?.name}</strong><small>{user?.email}</small></p>
              <Link to="/settings">Settings</Link>
              <Link to="/">Landing page</Link>
              {onLogout && (
                <button type="button" onClick={handleLogoutClick} disabled={loggingOut}>
                  {loggingOut ? "Signing out…" : "Log out"}
                </button>
              )}
            </Menu>
          </div>
        </div>
      </header>

      <main className="ws-content">
        {location.pathname !== "/dashboard" && (
          <nav className="ws-breadcrumbs" aria-label="Breadcrumb">
            <ol>
              {breadcrumbs.map((c, idx) => (
                <li key={`${c.label}-${idx}`}>
                  {idx > 0 && <Icon name="chevron-right" size={14} />}
                  {c.to ? <Link to={c.to}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}
                </li>
              ))}
            </ol>
          </nav>
        )}
        <ErrorBoundary key={location.pathname}>{children}</ErrorBoundary>
      </main>
    </div>
  );
}
