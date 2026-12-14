import { Navigate } from "react-router-dom";
import { useAuth } from "../hooks/auth-context";

export default function PublicOnlyRoute({ children }) {
  const { user, authLoading } = useAuth();

  if (authLoading) {
    return (
      <div className="auth-loading-screen" role="status" aria-live="polite">
        <div className="auth-loading-card">
          <span className="spinner" aria-hidden="true" />
          <p>Checking session…</p>
        </div>
      </div>
    );
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}
