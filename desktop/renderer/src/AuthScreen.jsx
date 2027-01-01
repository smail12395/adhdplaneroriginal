import React, { useState } from 'react';
import { Icon } from './Icons';

function validateLogin(form) {
  const errors = {};
  if (!form.email.trim()) errors.email = 'Email is required.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    errors.email = 'Enter a valid email address.';
  }
  if (!form.password) errors.password = 'Password is required.';
  return errors;
}

function validateRegister(form) {
  const errors = {};
  if (!form.name.trim()) errors.name = 'Name is required.';
  if (!form.email.trim()) errors.email = 'Email is required.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    errors.email = 'Enter a valid email address.';
  }
  if (!form.password) errors.password = 'Password is required.';
  else if (form.password.length < 6) errors.password = 'Password must be at least 6 characters.';
  if (form.password !== form.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }
  return errors;
}

export default function AuthScreen({ onAuthenticated, notice = '' }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((current) => {
        const next = { ...current };
        delete next[field];
        return next;
      });
    }
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setFieldErrors({});
    setSubmitError('');
  }

  async function submit(event) {
    event.preventDefault();
    setFieldErrors({});
    setSubmitError('');

    const errors = mode === 'login' ? validateLogin(form) : validateRegister(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setLoading(true);
    try {
      const result = mode === 'login'
        ? await window.adhd.auth.login({
            email: form.email.trim(),
            password: form.password
          })
        : await window.adhd.auth.register({
            name: form.name.trim(),
            email: form.email.trim(),
            password: form.password
          });

      if (!result || !result.ok) {
        setSubmitError((result && result.error) || 'Authentication failed. Please try again.');
        return;
      }
      await onAuthenticated(result);
    } catch (error) {
      setSubmitError(error.message || 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function signInWithGoogle() {
    setSubmitError('');
    setLoading(true);
    try {
      const result = await window.adhd.auth.googleLogin();
      if (!result || !result.ok) {
        setSubmitError((result && result.error) || 'Google sign-in failed. Please try again.');
        return;
      }
      await onAuthenticated(result);
    } catch (error) {
      setSubmitError(error.message || 'Google sign-in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  const isLogin = mode === 'login';

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <div className="brand-mark"><Icon name="wind" size={26}/></div>
          <div className="auth-brand">daylight</div>
          <h1>{isLogin ? 'Welcome back' : 'Create an account'}</h1>
          <p>{isLogin ? 'Sign in to your planner' : 'Join your personal planner'}</p>
        </div>

        <div className="auth-tabs" role="tablist" aria-label="Authentication">
          <button
            type="button"
            role="tab"
            aria-selected={isLogin}
            className={isLogin ? 'active' : ''}
            onClick={() => switchMode('login')}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!isLogin}
            className={!isLogin ? 'active' : ''}
            onClick={() => switchMode('register')}
          >
            Create account
          </button>
        </div>

        <form onSubmit={submit} noValidate>
          {!isLogin && (
            <div className="field">
              <label htmlFor="desktop-name">Name</label>
              <input
                id="desktop-name"
                type="text"
                autoComplete="name"
                value={form.name}
                onChange={(event) => updateField('name', event.target.value)}
                aria-invalid={Boolean(fieldErrors.name)}
                className={fieldErrors.name ? 'invalid' : ''}
                placeholder="Your name"
              />
              {fieldErrors.name && <span className="error">{fieldErrors.name}</span>}
            </div>
          )}

          <div className="field">
            <label htmlFor="desktop-email">Email</label>
            <input
              id="desktop-email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(event) => updateField('email', event.target.value)}
              aria-invalid={Boolean(fieldErrors.email)}
              className={fieldErrors.email ? 'invalid' : ''}
              placeholder="you@example.com"
            />
            {fieldErrors.email && <span className="error">{fieldErrors.email}</span>}
          </div>

          <div className="field">
            <label htmlFor="desktop-password">Password</label>
            <div className="password-wrap">
              <input
                id="desktop-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                value={form.password}
                onChange={(event) => updateField('password', event.target.value)}
                aria-invalid={Boolean(fieldErrors.password)}
                className={fieldErrors.password ? 'invalid' : ''}
                placeholder="••••••••"
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            {fieldErrors.password && <span className="error">{fieldErrors.password}</span>}
          </div>

          {!isLogin && (
            <>
              <div className="field">
                <label htmlFor="desktop-confirm-password">Confirm password</label>
                <input
                  id="desktop-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={form.confirmPassword}
                  onChange={(event) => updateField('confirmPassword', event.target.value)}
                  aria-invalid={Boolean(fieldErrors.confirmPassword)}
                  className={fieldErrors.confirmPassword ? 'invalid' : ''}
                  placeholder="••••••••"
                />
                {fieldErrors.confirmPassword && (
                  <span className="error">{fieldErrors.confirmPassword}</span>
                )}
              </div>
              <p className="hint">Password must be at least 6 characters.</p>
            </>
          )}

          {submitError && <div className="alert error" role="alert">{submitError}</div>}
          {notice && <div className="alert info" role="status">{notice}</div>}

          <button type="submit" className="primary-button full" disabled={loading}>
            {loading
              ? (isLogin ? 'Signing in…' : 'Creating account…')
              : (isLogin ? 'Sign in' : 'Create account')}
          </button>
        </form>

        <div className="divider"><span>Or continue with</span></div>

        <button
          type="button"
          className="google-button full"
          onClick={signInWithGoogle}
          disabled={loading}
        >
          {loading ? 'Opening Google…' : 'Continue with Google'}
        </button>

        <p className="auth-footer">
          {isLogin ? "Don't have an account? " : 'Already have an account? '}
          <button
            type="button"
            className="link"
            onClick={() => switchMode(isLogin ? 'register' : 'login')}
          >
            {isLogin ? 'Create an account' : 'Sign in'}
          </button>
        </p>

        <p className="auth-security">
          Your access token stays in memory. Your refresh token is stored in Windows Credential Manager.
        </p>
      </div>
    </div>
  );
}