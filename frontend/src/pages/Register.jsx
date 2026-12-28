import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore.js";
import { GoogleLogin } from "../components/GoogleLogin.jsx";

export default function Register() {
  const navigate = useNavigate();
  const register = useAuthStore((state) => state.register);
  const loginWithGoogle = useAuthStore((state) => state.loginWithGoogle);
  const isLoading = useAuthStore((state) => state.isLoading);
  const error = useAuthStore((state) => state.error);

  const [form, setForm] = useState({ name: "", email: "", password: "", confirmPassword: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setFieldErrors({});
    setSubmitError("");

    const errors = {};
    if (!form.name.trim()) errors.name = "Name is required.";
    if (!form.email.trim()) errors.email = "Email is required.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      errors.email = "Enter a valid email address.";
    }
    if (!form.password) errors.password = "Password is required.";
    else if (form.password.length < 6) {
      errors.password = "Password must be at least 6 characters.";
    }
    if (form.password !== form.confirmPassword) {
      errors.confirmPassword = "Passwords do not match.";
    }
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      return;
    }

    const result = await register(form.name, form.email, form.password);
    if (result.ok) {
      navigate("/");
    } else {
      setSubmitError(result.error || "Registration failed. Please try again.");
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
          <h1>Create an account</h1>
          <p>Join your personal planner</p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form" noValidate>
          <div className="field">
            <label>Name</label>
            <input
              type="text"
              autoComplete="name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={`input ${fieldErrors.name ? "invalid" : ""}`}
              placeholder="Your name"
            />
            {fieldErrors.name && <span className="error">{fieldErrors.name}</span>}
          </div>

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
              autoComplete="new-password"
              required
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className={`input ${fieldErrors.password ? "invalid" : ""}`}
              placeholder="••••••••"
            />
            {fieldErrors.password && <span className="error">{fieldErrors.password}</span>}
          </div>

          <div className="field">
            <label>Confirm password</label>
            <input
              type="password"
              autoComplete="new-password"
              required
              value={form.confirmPassword}
              onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
              className={`input ${fieldErrors.confirmPassword ? "invalid" : ""}`}
              placeholder="••••••••"
            />
            {fieldErrors.confirmPassword && (
              <span className="error">{fieldErrors.confirmPassword}</span>
            )}
          </div>

          {submitError && <div className="alert error">{submitError}</div>}
          {error && <div className="alert error">{error}</div>}

          <button
            type="submit"
            className="primary-button full"
            disabled={isLoading}
          >
            {isLoading ? "Creating account…" : "Create account"}
          </button>
        </form>

        <div className="divider"><span>Or continue with</span></div>

        <GoogleLogin onSuccess={handleGoogleSuccess} />

        <p className="auth-footer">
          Already have an account?{" "}
          <a href="/login" className="link">
            Sign in
          </a>
        </p>
      </div>
    </div>
  );
}