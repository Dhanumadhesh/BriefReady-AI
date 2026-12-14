import { Icon } from "./Icons";

export default function Header({ onNew, showNew, theme, onToggleTheme }) {
  return (
    <header className="header">
      <div className="header-inner">
        <a className="brand" href="/" onClick={(e) => { e.preventDefault(); onNew(); }} aria-label="BriefReady home">
          <span className="logo-mark" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <rect x="4" y="3" width="16" height="18" rx="3" fill="currentColor" opacity="0.22" />
              <path d="M8 9h8M8 13h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <path d="m14 17 2 2 4-5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span>
            <span className="brand-name">BriefReady</span>
            <span className="brand-tagline">Know what the client wants before you build</span>
          </span>
        </a>

        <div className="header-actions">
          <button
            className="btn btn-icon"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            title={theme === "dark" ? "Light theme" : "Dark theme"}
          >
            <Icon name={theme === "dark" ? "sun" : "moon"} />
          </button>
          {showNew && (
            <button className="btn btn-secondary" onClick={onNew}>
              <Icon name="plus" /> New analysis
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
