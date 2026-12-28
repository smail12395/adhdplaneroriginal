import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore.js";
import { GoogleLogin } from "../components/GoogleLogin.jsx";

export default function Login() {
  const navigate = useNavigate();
  const login = useAuthStore((state) => state.login);
  const loginWithGoogle = useAuthStore((state) => state.loginWithGoogle);
  const isLoading = useAuthStore((state) => state.isLoading);
  const error = useAuthStore((state) => state.error);

  const [form, setForm] = useState({ email: "", password: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setFieldErrors({});
    setSubmitError("");

    const errors = {};
    if (!form.email.trim()) errors.email = "Email is required.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      errors.email = "Enter a valid email address.";
    }
    if (!form.password) errors.password = "Password is required.";
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      return;
    }

    const result = await login(form.email, form.password);
    if (result.ok) {
      navigate("/");
    } else {
      setSubmitError(result.error || "Login failed. Please try again.");
    }
  }

  async function handleGoogleSuccess(idToken) {
    setSubmitError("");
    const result = await loginWithGoogle(idToken);
    if (result.ok) {
      navigate("/");
    } else {
      setSubmitError(result.error || "Google sign-in failed. Please try again.");
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <div className="brand-mark"><span className="brand-letter">D</span></div>
          <h1>Welcome back</h1>
          <p>Sign in to your planner</p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form" noValidate>
          <div className="field">
            <label>Email</label>
            <input
              type="email"
              autoComplete="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className={`input ${fieldErrors.email ? "invalid" : ""}`}
              placeholder="you@example.com"
            />
            {fieldErrors.email && <span className="error">{fieldErrors.email}</span>}
          </div>

          <div className="field">
            <label>Password</label>
            <input
              type="password"
              autoComplete="current-password"
              required
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className={`input ${fieldErrors.password ? "invalid" : ""}`}
              placeholder="••••••••"
            />
            {fieldErrors.password && <span className="error">{fieldErrors.password}</span>}
          </div>

          {submitError && <div className="alert error">{submitError}</div>}
          {error && <div className="alert error">{error}</div>}

          <button
            type="submit"
            className="primary-button full"
            disabled={isLoading}
          >
            {isLoading ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <div className="divider"><span>Or continue with</span></div>

        <GoogleLogin onSuccess={handleGoogleSuccess} />

        <p className="auth-footer">
          Don't have an account?{" "}
          <a href="/register" className="link">
            Create an account
          </a>
        </p>
      </div>
    </div>
  );
}