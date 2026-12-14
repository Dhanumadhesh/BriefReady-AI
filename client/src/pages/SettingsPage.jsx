import { useState } from "react";
import { Icon } from "../components/Icons";
import { useToast } from "../hooks/toast-context";
import { KEYS, load, save } from "../lib/storage";

export default function SettingsPage({
  theme,
  onToggleTheme,
  profile,
  onUpdateProfile,
  projectCount,
  onClearAllProjects,
  onLogout,
  legacyCount = 0,
  importingLegacy = false,
  onImportLegacy,
}) {
  const toast = useToast();
  const [name, setName] = useState(profile?.name || "");
  const [role, setRole] = useState(profile?.role || "Freelance Developer");
  const [voiceLang, setVoiceLang] = useState(() => profile?.voiceLang || load(KEYS.lang, "en-US"));
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (saving) return;
    if (name.trim().length < 2) {
      toast("Display name must be at least 2 characters", "error");
      return;
    }
    setSaving(true);
    try {
      await onUpdateProfile({
        name: name.trim(),
        role: role.trim() || "Freelance Developer",
        voiceLang,
      });
      save(KEYS.lang, voiceLang);
      toast("Profile & preferences saved");
    } catch (err) {
      toast(err.message || "Could not save profile", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-stack">
      <header className="page-head">
        <div>
          <h1>Settings &amp; Profile</h1>
          <p>Manage your BriefReady account, workspace preferences, and appearance.</p>
        </div>
      </header>

      <div className="settings-grid">
        <section className="panel" aria-labelledby="profile-heading">
          <div className="panel-head">
            <h2 id="profile-heading">Profile</h2>
            <p>Your profile details sync securely with your BriefReady account.</p>
          </div>
          <form onSubmit={handleSaveProfile}>
            <div className="field">
              <label className="field-label" htmlFor="prof-name">Display name</label>
              <input
                id="prof-name"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Alex Morgan"
                maxLength={80}
                disabled={saving}
                required
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="prof-role">Role</label>
              <input
                id="prof-role"
                className="input"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Product Engineer / Freelancer"
                maxLength={60}
                disabled={saving}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="prof-email">Account email</label>
              <input
                id="prof-email"
                type="email"
                className="input"
                value={profile?.email || ""}
                disabled
                readOnly
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="prof-lang">Default voice assistant language</label>
              <select
                id="prof-lang"
                className="select-input select-full"
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value)}
                disabled={saving}
              >
                <option value="en-US">English (US)</option>
                <option value="en-GB">English (UK)</option>
                <option value="en-IN">English (India)</option>
              </select>
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? (
                <>
                  <span className="spinner spinner-sm" aria-hidden="true" /> Saving…
                </>
              ) : (
                <>
                  <Icon name="check" size={16} /> Save Preferences
                </>
              )}
            </button>
          </form>
        </section>

        <div className="page-stack">
          <section className="panel" aria-labelledby="appearance-heading">
            <div className="panel-head">
              <h2 id="appearance-heading">Appearance</h2>
              <p>Switch between the ivory daylight theme and deep navy dark mode.</p>
            </div>
            <div className="setting-row">
              <div>
                <strong>Color theme</strong>
                <p className="detail">Currently using {theme === "dark" ? "Dark" : "Light"} mode.</p>
              </div>
              <button type="button" className="btn btn-secondary" onClick={onToggleTheme}>
                <Icon name={theme === "dark" ? "sun" : "moon"} size={16} />
                Switch to {theme === "dark" ? "Light" : "Dark"}
              </button>
            </div>
          </section>

          <section className="panel" aria-labelledby="account-heading">
            <div className="panel-head">
              <h2 id="account-heading">Account &amp; Cloud Sync</h2>
              <p>
                Signed in as <strong>{profile?.email}</strong> ({projectCount} saved project{projectCount === 1 ? "" : "s"}).
              </p>
            </div>
            <div className="info-callout">
              <Icon name="shield" size={17} />
              <p>
                Your projects and analyses are stored privately under your authenticated account in MongoDB Atlas.
              </p>
            </div>

            {legacyCount > 0 && (
              <div className="setting-row" style={{ marginTop: "16px" }}>
                <div>
                  <strong>Import local browser projects ({legacyCount})</strong>
                  <p className="detail">Move pre-login Round 2 projects from browser storage into your account.</p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={importingLegacy}
                  onClick={onImportLegacy}
                >
                  {importingLegacy ? "Importing…" : "Import Projects"}
                </button>
              </div>
            )}

            <div className="setting-row" style={{ marginTop: "16px" }}>
              <div>
                <strong>Session</strong>
                <p className="detail">Sign out of your BriefReady workspace on this device.</p>
              </div>
              <button type="button" className="btn btn-secondary" onClick={onLogout}>
                <Icon name="log-out" size={15} /> Log out
              </button>
            </div>

            <div className="setting-row" style={{ marginTop: "16px" }}>
              <div>
                <strong>Delete all account projects</strong>
                <p className="detail">Permanently remove all saved analyses from your account.</p>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={projectCount === 0}
                onClick={() => setConfirmClear(true)}
              >
                <Icon name="trash" size={15} /> Clear All
              </button>
            </div>
          </section>
        </div>
      </div>

      {confirmClear && (
        <div className="modal-backdrop" role="presentation" onClick={() => setConfirmClear(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="clear-title" onClick={(e) => e.stopPropagation()}>
            <header className="modal-head">
              <h3 id="clear-title">Delete all saved projects?</h3>
              <button type="button" className="btn btn-icon btn-sm" onClick={() => setConfirmClear(false)} aria-label="Close modal">
                <Icon name="x" size={16} />
              </button>
            </header>
            <p className="modal-body-text">
              This will permanently remove all {projectCount} saved project{projectCount === 1 ? "" : "s"} from your account.
            </p>
            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmClear(false)} disabled={clearing}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={clearing}
                onClick={async () => {
                  setClearing(true);
                  try {
                    await onClearAllProjects();
                    setConfirmClear(false);
                    toast("All saved projects deleted");
                  } catch (err) {
                    toast(err.message || "Could not delete all projects", "error");
                  } finally {
                    setClearing(false);
                  }
                }}
              >
                {clearing ? "Deleting…" : "Delete All"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
