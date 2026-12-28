import { useEffect, useCallback, useRef, useState } from "react";
import { api } from "../lib/api.js";

const VITE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

/**
 * "Continue with Google" button using Google's official OAuth/OIDC
 * Identity Services SDK. The frontend never trusts a Google user ID or email
 * directly — it obtains an ID token from Google and sends it to the backend
 * for verification via POST /api/v1/auth/google.
 */
export function GoogleLogin({ onSuccess }) {
  const [clientId, setClientId] = useState(VITE_CLIENT_ID ?? "");
  const [configLoading, setConfigLoading] = useState(!VITE_CLIENT_ID);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleError, setGoogleError] = useState("");
  const [showFallback, setShowFallback] = useState(false);
  const [showRedirectFallback, setShowRedirectFallback] = useState(false);
  const onSuccessRef = useRef(onSuccess);
  const initializedClientIdRef = useRef(null);
  const fallbackRef = useRef(null);
  const promptTimerRef = useRef(null);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);

  useEffect(() => {
    let active = true;

    if (VITE_CLIENT_ID) {
      setConfigLoading(false);
      return () => {
        active = false;
      };
    }

    api.getGoogleConfig()
      .then((result) => {
        if (active) setClientId(result.data.clientId || "");
      })
      .catch(() => {
        if (active) setClientId("");
      })
      .finally(() => {
        if (active) setConfigLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!clientId) return;
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => setReady(true);
    script.onerror = () => {
      setGoogleError("Google Sign-In could not load. Check your connection or browser privacy settings.");
      setReady(false);
    };
    document.head.appendChild(script);
    return () => {
      try {
        document.head.removeChild(script);
      } catch {
        /* ignore */
      }
    };
  }, [clientId]);

  const handleCredential = useCallback(
    async (credentialResponse) => {
      try {
        await onSuccessRef.current(credentialResponse.credential);
      } catch {
        // Errors are surfaced by the caller (onSuccess handles them).
      } finally {
        if (promptTimerRef.current) {
          window.clearTimeout(promptTimerRef.current);
          promptTimerRef.current = null;
        }
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (
      !window.google ||
      !ready ||
      initializedClientIdRef.current === clientId
    ) {
      return;
    }
    try {
      google.accounts.id.initialize({
        client_id: clientId,
        callback: handleCredential
      });
    } catch {
      setGoogleError("Google Sign-In is unavailable in this browser.");
      return;
    }
    initializedClientIdRef.current = clientId;
  }, [ready, handleCredential, clientId]);

  useEffect(() => {
    if (!showFallback || !window.google || !ready || !fallbackRef.current) return;
    try {
      fallbackRef.current.replaceChildren();
      google.accounts.id.renderButton(fallbackRef.current, {
        theme: "outline",
        size: "large",
        shape: "pill",
        text: "continue_with",
        width: 280
      });
    } catch {
      setGoogleError("Google Sign-In was blocked by this browser.");
    }
  }, [showFallback, ready]);

  const handleClick = () => {
    setGoogleError("");
    if (!window.google?.accounts?.id?.prompt || loading) {
      setGoogleError("Google Sign-In is unavailable. Check browser privacy settings.");
      setShowFallback(true);
      return;
    }
    setLoading(true);
    setShowRedirectFallback(false);
    promptTimerRef.current = window.setTimeout(() => {
      setShowRedirectFallback(true);
      setLoading(false);
    }, 2500);
    try {
      google.accounts.id.prompt();
    } catch {
      setGoogleError("Google Sign-In was blocked. Use the fallback button below.");
      setShowFallback(true);
      setShowRedirectFallback(true);
      if (promptTimerRef.current) {
        window.clearTimeout(promptTimerRef.current);
        promptTimerRef.current = null;
      }
    }
    setLoading(false);
  };

  if (configLoading) {
    return (
      <button className="google-button" disabled>
        Loading Google Sign-In…
      </button>
    );
  }

  if (!clientId) {
    return (
      <button className="google-button" disabled>
        Google Sign-In not configured
      </button>
    );
  }

  return (
    <>
      <button
        className="google-button"
        onClick={handleClick}
        disabled={loading || !ready}
        aria-label="Continue with Google"
      >
        {loading ? "Signing in with Google…" : "Continue with Google"}
      </button>
      {googleError && <div className="google-error" role="alert">{googleError}</div>}
      {showFallback && (
        <div className="google-fallback" ref={fallbackRef} aria-label="Google fallback sign-in" />
      )}
      {showRedirectFallback && (
        <button
          type="button"
          className="google-redirect-button"
          onClick={() => {
            window.location.assign(api.googleStartUrl());
          }}
        >
          Continue with Google in a secure window
        </button>
      )}
    </>
  );
}