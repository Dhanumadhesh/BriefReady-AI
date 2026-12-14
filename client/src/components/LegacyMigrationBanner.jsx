import { Icon } from "./Icons";

export default function LegacyMigrationBanner({ count, importing, onImport, onDismiss }) {
  if (!count) return null;

  return (
    <div className="migration-banner" role="region" aria-label="Local project migration">
      <div className="migration-banner-copy">
        <Icon name="info" size={18} />
        <div>
          <strong>
            Found {count} local project{count === 1 ? "" : "s"} saved in this browser
          </strong>
          <p>
            Import {count === 1 ? "this project" : "these projects"} into your BriefReady account so{" "}
            {count === 1 ? "it is" : "they are"} safely backed up and accessible whenever you sign in.
          </p>
        </div>
      </div>
      <div className="migration-banner-actions">
        <button type="button" className="btn btn-primary btn-sm" onClick={onImport} disabled={importing}>
          {importing ? (
            <>
              <span className="spinner spinner-sm" aria-hidden="true" /> Importing…
            </>
          ) : (
            <>
              <Icon name="check" size={15} /> Import to Account
            </>
          )}
        </button>
        {onDismiss && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onDismiss} disabled={importing}>
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}
