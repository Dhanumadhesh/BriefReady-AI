import { Icon } from "./Icons";

export default function ErrorBanner({ message, onRetry, title = "The request could not be analysed" }) {
  return (
    <div className="banner banner-error" role="alert">
      <Icon name="alert-circle" size={20} />
      <div className="banner-body">
        <strong>{title}</strong>
        <p>{message}</p>
      </div>
      {onRetry && (
        <button className="btn btn-secondary btn-sm" onClick={onRetry}>
          <Icon name="refresh" size={15} /> Try again
        </button>
      )}
    </div>
  );
}
