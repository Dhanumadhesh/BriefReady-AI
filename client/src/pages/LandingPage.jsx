import { Link } from "react-router-dom";
import { Icon } from "../components/Icons";

const NINE_FEATURES = [
  {
    icon: "search",
    tone: "blue",
    title: "Annotated Client Message",
    desc: "Every finding is highlighted directly inside the original email or chat. Click any highlight to inspect its reasoning.",
  },
  {
    icon: "layers",
    tone: "violet",
    title: "4-Way Requirement Classification",
    desc: "Separates Confirmed, Unclear, Vague, and Missing items—always labelling client facts apart from AI suggestions.",
  },
  {
    icon: "shield",
    tone: "ok",
    title: "Strict Quote Verification",
    desc: "Every source quote is verified character-for-character against the client's message. Unsupported claims are dropped.",
  },
  {
    icon: "file",
    tone: "blue",
    title: "Editable Project Brief",
    desc: "Drafted strictly from confirmed requirements. Unknown fields stay marked 'To be confirmed' with live Markdown export.",
  },
  {
    icon: "list-check",
    tone: "ok",
    title: "Deliverables Checklist",
    desc: "Actionable deliverables derived from confirmed scope. Check off, edit, add, or reorder tasks as you build.",
  },
  {
    icon: "help-circle",
    tone: "warn",
    title: "Clarification Questions",
    desc: "Prioritized High to Low with clear reasoning. Select the questions to send and customize a ready-to-copy client message.",
  },
  {
    icon: "gauge",
    tone: "violet",
    title: "Project Readiness Score",
    desc: "Transparent 0–100 rule-based readiness indicator with a point breakdown, open blockers, and concrete next actions.",
  },
  {
    icon: "check-circle",
    tone: "ok",
    title: "Acceptance Criteria",
    desc: "Testable pass/fail criteria generated on demand for confirmed requirements, automatically paused on conflicting items.",
  },
  {
    icon: "alert-triangle",
    tone: "warn",
    title: "Contradiction Detection",
    desc: "Surfaces conflicting client statements side-by-side with severity ratings, neutral questions, and resolution notes.",
  },
];

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Paste the raw client message",
    desc: "Drop in an email, Slack thread, or discovery call summary—no formatting required.",
  },
  {
    step: "02",
    title: "Review verified gaps & conflicts",
    desc: "BriefReady highlights confirmed facts, vague terms, missing decisions, and potential contradictions.",
  },
  {
    step: "03",
    title: "Send questions & lock the brief",
    desc: "Copy prioritized clarification questions, refine the brief, and start development with zero assumptions.",
  },
];

const BENEFITS = [
  {
    icon: "zap",
    title: "Stop scope creep before it starts",
    desc: "Catch ambiguous phrases like 'modern', 'ASAP', or 'let people pay somehow' before writing a single line of code.",
  },
  {
    icon: "shield",
    title: "Zero hallucinated requirements",
    desc: "Every extracted requirement links to an exact verified quote from the client, keeping facts and assumptions separate.",
  },
  {
    icon: "mic",
    title: "Project-aware voice assistant",
    desc: "Ask spoken or typed questions about your project brief, missing details, and edits—grounded only in your workspace.",
  },
];

export default function LandingPage({ theme, onToggleTheme, projectCount = 0, user = null }) {
  const primaryTo = user ? "/new" : "/register";
  const secondaryTo = user ? "/dashboard" : "/login";
  return (
    <div className="landing-shell">
      <header className="lp-nav">
        <div className="lp-nav-inner">
          <Link className="brand" to="/" aria-label="BriefReady home">
            <span className="logo-mark" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <rect x="4" y="3" width="16" height="18" rx="3" fill="currentColor" opacity="0.22" />
                <path d="M8 9h8M8 13h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <path d="m14 17 2 2 4-5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span>
              <span className="brand-name">BriefReady</span>
              <span className="brand-tagline">AI Project Brief Review</span>
            </span>
          </Link>

          <nav className="lp-links" aria-label="Landing navigation">
            <a href="#features">Features</a>
            <a href="#how-it-works">How it works</a>
            <a href="#benefits">Benefits</a>
          </nav>

          <div className="lp-actions">
            <button
              type="button"
              className="btn btn-icon"
              onClick={onToggleTheme}
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              title={theme === "dark" ? "Light theme" : "Dark theme"}
            >
              <Icon name={theme === "dark" ? "sun" : "moon"} size={18} />
            </button>
            {user ? (
              <>
                <Link className="btn btn-secondary lp-nav-dash" to="/dashboard">
                  {projectCount > 0 ? `Dashboard (${projectCount})` : "Dashboard"}
                </Link>
                <Link className="btn btn-primary" to="/new">
                  Start Analyzing <Icon name="arrow-right" size={16} />
                </Link>
              </>
            ) : (
              <>
                <Link className="btn btn-secondary lp-nav-dash" to="/login">
                  Log in
                </Link>
                <Link className="btn btn-primary" to="/register">
                  Get Started <Icon name="arrow-right" size={16} />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="lp-hero">
          <div className="lp-hero-inner">
            <div className="lp-hero-copy">
              <span className="lp-pill">
                <Icon name="sparkles" size={14} /> Built for freelancers &amp; small product teams
              </span>
              <h1>Turn Unclear Requests Into Clear Project Plans.</h1>
              <p className="lp-lead">
                Paste any messy client email or chat message. BriefReady verifies what is actually confirmed, flags
                vague wording, missing decisions, and contradictions, and drafts an editable brief with prioritized
                clarification questions.
              </p>
              <div className="lp-cta-row">
                <Link className="btn btn-primary btn-lg" to={primaryTo}>
                  <Icon name="sparkles" size={18} /> {user ? "Start Analyzing" : "Get Started Free"}
                </Link>
                <a className="btn btn-secondary btn-lg" href="#features">
                  Explore Features
                </a>
              </div>
              <p className="lp-trust">
                <Icon name="shield" size={16} />
                Every quote is verified against the original message. Nothing is invented.
              </p>
            </div>

            {/* Product Preview Mockup using actual BriefReady UI tokens & classes */}
            <div className="lp-mockup" aria-label="BriefReady workspace preview">
              <div className="lp-mockup-bar">
                <span className="lp-dots"><i /><i /><i /></span>
                <span className="lp-mockup-title">BriefReady Workspace · Bakery Website</span>
                <span className="badge badge-client">Verified</span>
              </div>
              <div className="lp-mockup-body">
                <div className="lp-mock-card">
                  <div className="lp-mock-card-head">
                    <strong>Annotated Client Message</strong>
                    <span className="chip-count">4 findings</span>
                  </div>
                  <p className="lp-mock-text">
                    Hi! We need a <mark className="mk mk-vague">modern</mark> website{" "}
                    <mark className="mk mk-vague">ASAP</mark>. It should have{" "}
                    <mark className="mk mk-confirmed">a menu page</mark> and let people{" "}
                    <mark className="mk mk-unclear">order online somehow</mark>.
                  </p>
                  <ul className="legend">
                    <li><span className="swatch sw-confirmed" /> Confirmed</li>
                    <li><span className="swatch sw-unclear" /> Unclear</li>
                    <li><span className="swatch sw-vague" /> Vague</li>
                  </ul>
                </div>

                <div className="lp-mock-stats">
                  <div className="lp-mock-score level-clarify">
                    <div className="ring" style={{ "--score": 68 }} aria-hidden="true">
                      <span><strong>68</strong><small>/100</small></span>
                    </div>
                    <div>
                      <span className="detail-label">Readiness</span>
                      <strong>Needs Clarification</strong>
                    </div>
                  </div>
                  <div className="lp-mock-flags">
                    <div className="lp-mock-flag">
                      <span className="priority priority-high">High</span>
                      <span>Which payment gateway is required?</span>
                    </div>
                    <div className="lp-mock-flag">
                      <span className="priority priority-medium">Medium</span>
                      <span>Define target launch date (&ldquo;ASAP&rdquo;)</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Judge-friendly Trust & Architecture Strip */}
        <section className="lp-strip" aria-label="Key product guarantees">
          <div className="lp-wrap lp-strip-inner">
            <div className="lp-strip-item">
              <Icon name="shield" size={16} />
              <span><strong>Backend Quote Verification</strong> — unsupported AI claims are dropped automatically</span>
            </div>
            <div className="lp-strip-item">
              <Icon name="gauge" size={16} />
              <span><strong>Transparent Readiness Score</strong> — deterministic 0–100 rubric, never guessed</span>
            </div>
            <div className="lp-strip-item">
              <Icon name="alert-triangle" size={16} />
              <span><strong>Contradiction Guard</strong> — holds acceptance criteria on conflicting scope</span>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="lp-section lp-section-alt">
          <div className="lp-wrap">
            <header className="lp-section-head">
              <span className="lp-eyebrow">Workflow</span>
              <h2>From vague message to sign-off in minutes</h2>
              <p>A structured review flow that keeps client facts and AI suggestions strictly separated.</p>
            </header>
            <div className="lp-steps-grid">
              {HOW_IT_WORKS.map((item) => (
                <article key={item.step} className="lp-step-card">
                  <span className="lp-step-num">{item.step}</span>
                  <h3>{item.title}</h3>
                  <p>{item.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Nine Core Features */}
        <section id="features" className="lp-section">
          <div className="lp-wrap">
            <header className="lp-section-head">
              <span className="lp-eyebrow">Nine Core Capabilities</span>
              <h2>Everything you need to de-risk a project brief</h2>
              <p>Built around quote verification, clarity scoring, and actionable developer workflows.</p>
            </header>
            <div className="lp-features-grid">
              {NINE_FEATURES.map((f) => (
                <article key={f.title} className="lp-feature-card">
                  <div className={`lp-feature-icon tone-${f.tone}`}>
                    <Icon name={f.icon} size={20} />
                  </div>
                  <h3>{f.title}</h3>
                  <p>{f.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Benefits */}
        <section id="benefits" className="lp-section lp-section-alt">
          <div className="lp-wrap">
            <header className="lp-section-head">
              <span className="lp-eyebrow">Why BriefReady</span>
              <h2>Designed for real client discovery</h2>
              <p>Protect your margins, avoid mid-sprint surprises, and communicate with clarity.</p>
            </header>
            <div className="lp-benefits-grid">
              {BENEFITS.map((b) => (
                <article key={b.title} className="lp-benefit-card">
                  <div className="lp-feature-icon tone-blue">
                    <Icon name={b.icon} size={20} />
                  </div>
                  <h3>{b.title}</h3>
                  <p>{b.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="lp-final-cta">
          <div className="lp-wrap lp-cta-box">
            <div>
              <h2>Ready to review your next client brief?</h2>
              <p>Paste a client request and get verified findings, readiness score, and clarification questions.</p>
            </div>
            <div className="lp-cta-row">
              <Link className="btn btn-primary btn-lg" to={primaryTo}>
                {user ? "Start Analyzing" : "Create Free Account"} <Icon name="arrow-right" size={17} />
              </Link>
              <Link className="btn btn-secondary btn-lg" to={secondaryTo}>
                {user ? "Open Dashboard" : "Sign In"}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap lp-footer-inner">
          <div className="lp-footer-brand">
            <strong>BriefReady</strong>
            <span>AI-powered project brief review for freelancers and small teams.</span>
          </div>
          <div className="lp-footer-links">
            {user ? (
              <>
                <Link to="/dashboard">Dashboard</Link>
                <Link to="/projects">My Projects</Link>
                <Link to="/new">New Analysis</Link>
                <Link to="/settings">Settings</Link>
              </>
            ) : (
              <>
                <Link to="/login">Log in</Link>
                <Link to="/register">Create Account</Link>
                <a href="#features">Features</a>
                <a href="#how-it-works">How it works</a>
              </>
            )}
          </div>
          <p className="lp-footer-note">BriefReady helps you ask better questions. It never replaces the client&rsquo;s answers.</p>
        </div>
      </footer>
    </div>
  );
}
