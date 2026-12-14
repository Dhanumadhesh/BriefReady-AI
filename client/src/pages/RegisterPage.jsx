import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Icon } from "../components/Icons";
import { useAuth } from "../hooks/auth-context";
import { getPasswordStrength, validateRegisterForm } from "../lib/validation";

export default function RegisterPage({ theme, onToggleTheme }) {
  const navigate = useNavigate();
  const { register } = useAuth();

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const strength = useMemo(() => getPasswordStrength(form.password), [form.password]);

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (serverError) setServerError("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) return;

    const { valid, errors } = validateRegisterForm(form);
    if (!valid) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    setServerError("");
    try {
      const cleanEmail = form.email.trim().toLowerCase();
      await register({
        name: form.name.trim(),
        email: cleanEmail,
        password: form.password,
        confirmPassword: form.confirmPassword,
      });
      navigate("/login", {
        replace: true,
        state: {
          registeredEmail: cleanEmail,
          successMessage: "Account created successfully. Please sign in with your email and password.",
        },
      });
    } catch (err) {
      setServerError(err.message || "Could not create your account. Please try again.");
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
            <Link className="btn btn-secondary btn-sm" to="/login">
              Log in
            </Link>
          </div>
        </div>
      </header>

      <main className="auth-main">
        <div className="auth-card panel">
          <header className="auth-head">
            <span className="lp-pill">
              <Icon name="user-plus" size={14} /> Free Workspace Account
            </span>
            <h1>Create your BriefReady account</h1>
            <p>Save your client brief analyses, checklists, and readiness scores securely in your private workspace.</p>
          </header>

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
              <label className="field-label" htmlFor="reg-name">Full Name</label>
              <input
                id="reg-name"
                type="text"
                autoComplete="name"
                className={`input ${fieldErrors.name ? "input-error" : ""}`}
                placeholder="e.g. Alex Morgan"
                value={form.name}
                onChange={(e) => updateField("name", e.target.value)}
                disabled={submitting}
                maxLength={80}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? "reg-name-err" : undefined}
              />
              {fieldErrors.name && (
                <p id="reg-name-err" className="field-error" role="alert">{fieldErrors.name}</p>
              )}
            </div>

            <div className="field">
              <label className="field-label" htmlFor="reg-email">Email Address</label>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                className={`input ${fieldErrors.email ? "input-error" : ""}`}
                placeholder="you@studio.com"
                value={form.email}
                onChange={(e) => updateField("email", e.target.value)}
                disabled={submitting}
                maxLength={160}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? "reg-email-err" : undefined}
              />
              {fieldErrors.email && (
                <p id="reg-email-err" className="field-error" role="alert">{fieldErrors.email}</p>
              )}
            </div>

            <div className="field">
              <label className="field-label" htmlFor="reg-password">Password</label>
              <div className="password-wrap">
                <input
                  id="reg-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  className={`input input-password ${fieldErrors.password ? "input-error" : ""}`}
                  placeholder="Create a strong password"
                  value={form.password}
                  onChange={(e) => updateField("password", e.target.value)}
                  disabled={submitting}
                  maxLength={128}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby="reg-password-rules"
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
                <p className="field-error" role="alert">{fieldErrors.password}</p>
              )}

              <div id="reg-password-rules" className="pw-strength">
                <div className="pw-meter" aria-hidden="true">
                  <div
                    className={`pw-meter-fill pw-score-${strength.score}`}
                    style={{ width: `${(strength.score / 4) * 100}%` }}
                  />
                </div>
                <ul className="pw-rules">
                  <li className={strength.checks.length ? "is-met" : ""}>8+ characters</li>
                  <li className={strength.checks.upper ? "is-met" : ""}>Uppercase</li>
                  <li className={strength.checks.lower ? "is-met" : ""}>Lowercase</li>
                  <li className={strength.checks.number ? "is-met" : ""}>Number</li>
                </ul>
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="reg-confirm">Confirm Password</label>
              <div className="password-wrap">
                <input
                  id="reg-confirm"
                  type={showConfirm ? "text" : "password"}
                  autoComplete="new-password"
                  className={`input input-password ${fieldErrors.confirmPassword ? "input-error" : ""}`}
                  placeholder="Re-enter your password"
                  value={form.confirmPassword}
                  onChange={(e) => updateField("confirmPassword", e.target.value)}
                  disabled={submitting}
                  maxLength={128}
                  aria-invalid={Boolean(fieldErrors.confirmPassword)}
                  aria-describedby={fieldErrors.confirmPassword ? "reg-confirm-err" : undefined}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                  title={showConfirm ? "Hide confirm password" : "Show confirm password"}
                  disabled={submitting}
                >
                  <Icon name={showConfirm ? "eye-off" : "eye"} size={17} />
                </button>
              </div>
              {fieldErrors.confirmPassword && (
                <p id="reg-confirm-err" className="field-error" role="alert">{fieldErrors.confirmPassword}</p>
              )}
            </div>

            <button type="submit" className="btn btn-primary btn-lg auth-submit" disabled={submitting}>
              {submitting ? (
                <>
                  <span className="spinner" aria-hidden="true" /> Creating account…
                </>
              ) : (
                <>
                  <Icon name="user-plus" size={18} /> Create Account
                </>
              )}
            </button>
          </form>

          <footer className="auth-footer">
            <p>
              Already have an account?{" "}
              <Link className="auth-link" to="/login">
                Sign in
              </Link>
            </p>
          </footer>
        </div>
      </main>
    </div>
  );
}
