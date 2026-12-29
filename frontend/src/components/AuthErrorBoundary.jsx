import { Component } from "react";

/**
 * Error Boundary that catches rendering errors anywhere in the auth-protected
 * tree so an authentication or API failure never produces a completely blank
 * page. On error it shows a recovery UI with a link to the login page.
 */
export class AuthErrorBoundary extends Component {
  state = { hasError: false, error: null };

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("[AuthErrorBoundary]", error.message, errorInfo.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            padding: 24,
            fontFamily: "system-ui, sans-serif",
            textAlign: "center",
          }}
        >
          <h2>Something went wrong</h2>
          <p>
            Your session could not be restored. Please sign in again.
          </p>
          <button
            onClick={() => {
              window.location.href = "/login";
            }}
            style={{
              padding: "8px 16px",
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            Go to login
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
