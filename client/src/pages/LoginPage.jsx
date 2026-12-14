import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Icon } from "../components/Icons";
import { useAuth } from "../hooks/auth-context";
import { validateLoginForm } from "../lib/validation";

export default function LoginPage({ theme, onToggleTheme }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, sessionNotice, clearSessionNotice } = useAuth();

  const initialEmail = location.state?.registeredEmail || "";
  const successMessage = location.state?.successMessage || "";
  const redirectTarget = location.state?.from?.pathname
    ? `${location.state.from.pathname}${location.state.from.search || ""}`
    : "/dashboard";

  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function handleEmailChange(value) {
    setEmail(value);
    if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: "" }));
    if (serverError) setServerError("");
  }

  function handlePasswordChange(value) {
    setPassword(value);
    if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: "" }));
    if (serverError) setServerError("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) return;

    const { valid, errors } = validateLoginForm({ email, password });
    if (!valid) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    setServerError("");
    clearSessionNotice();
    try {
      await login({ email: email.trim().toLowerCase(), password });
      navigate(redirectTarget, { replace: true });
    } catch (err) {
      setServerError(err.message || "Invalid email or password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-shell">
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
            <Link className="btn btn-primary btn-sm" to="/register">
              Create Account
            </Link>
          </div>
        </div>
      </header>

      <main className="auth-main">
        <div className="auth-card panel">
          <header className="auth-head">
            <span className="lp-pill">
              <Icon name="lock" size={14} /> Secure Workspace Sign In
            </span>
            <h1>Sign in to BriefReady</h1>
            <p>Access your saved client analyses, briefs, readiness insights, and AI assistant.</p>
          </header>

          {successMessage && !serverError && (
            <div className="banner banner-success" role="status">
              <Icon name="check-circle" size={18} />
              <div className="banner-body">
                <p>{successMessage}</p>
              </div>
            </div>
          )}

          {sessionNotice && !serverError && (
            <div className="banner banner-warn" role="alert">
              <Icon name="alert-triangle" size={18} />
              <div className="banner-body">
                <p>{sessionNotice}</p>
              </div>
            </div>
          )}

          {serverError && (
            <div className="banner banner-error" role="alert">
              <Icon name="alert-circle" size={18} />
              <div className="banner-body">
                <p>{serverError}</p>
              </div>
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label className="field-label" htmlFor="login-email">Email Address</label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                className={`input ${fieldErrors.email ? "input-error" : ""}`}
                placeholder="you@studio.com"
                value={email}
                onChange={(e) => handleEmailChange(e.target.value)}
                disabled={submitting}
                maxLength={160}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? "login-email-err" : undefined}
              />
              {fieldErrors.email && (
                <p id="login-email-err" className="field-error" role="alert">{fieldErrors.email}</p>
              )}
            </div>

            <div className="field">
              <label className="field-label" htmlFor="login-password">Password</label>
              <div className="password-wrap">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  className={`input input-password ${fieldErrors.password ? "input-error" : ""}`}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => handlePasswordChange(e.target.value)}
                  disabled={submitting}
                  maxLength={128}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? "login-password-err" : undefined}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  title={showPassword ? "Hide password" : "Show password"}
                  disabled={submitting}
                >
                  <Icon name={showPassword ? "eye-off" : "eye"} size={17} />
                </button>
              </div>
              {fieldErrors.password && (
                <p id="login-password-err" className="field-error" role="alert">{fieldErrors.password}</p>
              )}
            </div>

            <button type="submit" className="btn btn-primary btn-lg auth-submit" disabled={submitting}>
              {submitting ? (
                <>
                  <span className="spinner" aria-hidden="true" /> Signing in…
                </>
              ) : (
                <>
                  <Icon name="log-in" size={18} /> Sign In
                </>
              )}
            </button>
          </form>

          <footer className="auth-footer">
            <p>
              New to BriefReady?{" "}
              <Link className="auth-link" to="/register">
                Create an account
              </Link>
            </p>
          </footer>
        </div>
      </main>
    </div>
  );
}
