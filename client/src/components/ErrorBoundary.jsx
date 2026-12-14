import { Component } from "react";

// Shows a message instead of a blank screen if a page fails to render.
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="empty-card" role="alert">
        <h2>This page couldn’t be displayed</h2>
        <p>Your saved projects are safe. Reload the page, or open another section from the sidebar.</p>
        <button type="button" className="btn btn-secondary" onClick={() => window.location.reload()}>
          Reload page
        </button>
      </section>
    );
  }
}
