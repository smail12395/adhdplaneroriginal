import { Component } from "react";

/**
 * Error Boundary that catches unexpected rendering errors in the app tree.
 * Ordinary JavaScript/runtime errors are shown as application errors, not
 * authentication failures. Authentication/session failures are handled
 * separately by the api unauthenticated handler (401/expired refresh token)
 * which clears the session and redirects to login.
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
            An unexpected error occurred while rendering this page. Please try
            refreshing the page.
          </p>
          <button
            onClick={() => {
              window.location.reload();
            }}
            style={{
              padding: "8px 16px",
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            Refresh page
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
