import { validateAuth } from '../lib/validation.js';
import React, { useState } from 'react';
import { Check, ShieldCheck, LoaderCircle } from 'lucide-react';
import { ThemeToggle } from '../components/ThemeToggle.jsx';
import { Button, Field, ValidatedForm } from '../components/ui.jsx';
import {
  login,
  registerAccount,
  requestPasswordReset,
  verifyEmail,
  resetPassword,
} from '../services/api/authApi.js';

export function Auth({ onLogin }) {
  const params = new URLSearchParams(location.search);
  const initial = params.get('action');
  const [mode, setMode] = useState(
    initial === 'reset' ? 'reset' : initial === 'verify' ? 'verify' : 'login',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [message, setMessage] = useState('');
  const [form, setForm] = useState({
    email: params.get('email') || '',
    password: '',
    businessName: '',
    ownerName: '',
  });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (mode === 'login') {
        await login({
          email: form.email,
          password: form.password,
        });
        history.replaceState({}, '', location.pathname);
        await onLogin();
      } else if (mode === 'register') {
        const r = await registerAccount(form);
        setMessage(r.message);
        setMode('login');
      } else if (mode === 'forgot') {
        const r = await requestPasswordReset(form.email);
        setMessage(r.message);
      } else {
        const completeAction = mode === 'verify' ? verifyEmail : resetPassword;
        const r = await completeAction({
          email: form.email,
          token: params.get('token') || '',
          password: form.password,
        });
        setMessage(r.message);
        history.replaceState({}, '', location.pathname);
        setMode('login');
      }
    } catch (e) {
      setFieldErrors(e.fields || {});
      setError(Object.keys(e.fields || {}).length ? '' : e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-shell">
      <section className="auth-brand">
        <div className="brand">
          <span className="brand-mark">N</span> Negosyo<span>Tracker</span>
        </div>
        <div>
          <span className="eyebrow">YOUR EVERYDAY BUSINESS COMPANION</span>
          <h1>
            A clearer picture
            <br />
            of your negosyo.
          </h1>
          <p>
            Keep track of your sales, expenses, and customer utang. One simple place for the numbers
            that matter.
          </p>
          <div className="auth-features">
            <span>
              <Check /> Record sales in seconds
            </span>
            <span>
              <Check /> Know who still owes you
            </span>
            <span>
              <Check /> See where your money goes
            </span>
          </div>
        </div>
        <div className="auth-bottom">
          <ShieldCheck size={18} /> Your business. Your records.
        </div>
      </section>
      <section className="auth-form">
        <div className="auth-theme-toggle">
          <ThemeToggle />
        </div>
        <div className="auth-form-inner">
          <span className="eyebrow">NEGOSYO TRACKER</span>
          <h2>
            {mode === 'login'
              ? 'Welcome back'
              : mode === 'register'
                ? 'Start your business record'
                : mode === 'forgot'
                  ? 'Recover your account'
                  : mode === 'verify'
                    ? 'Verify your email'
                    : 'Set a new password'}
          </h2>
          <p className="muted">
            {mode === 'login'
              ? 'Sign in to see how your business is doing.'
              : mode === 'register'
                ? 'A few details, and you’re ready to get organized.'
                : mode === 'verify'
                  ? 'Confirm your email to activate your account.'
                  : 'We’ll help you get back to your business.'}
          </p>
          {message && <div className="notice success">{message}</div>}
          {error && (
            <div className="notice error" role="alert">
              {error}
            </div>
          )}
          <ValidatedForm
            key={mode}
            onSubmit={submit}
            onAttempt={() => {
              setFieldErrors({});
              setError('');
            }}
            serverErrors={fieldErrors}
            validate={() => validateAuth(form, mode)}
          >
            {mode === 'register' && (
              <>
                <Field
                  name="ownerName"
                  label="Your name"
                  value={form.ownerName}
                  onChange={(e) => set('ownerName', e.target.value)}
                  required
                  maxLength={100}
                />
                <Field
                  name="businessName"
                  label="Business name"
                  value={form.businessName}
                  onChange={(e) => set('businessName', e.target.value)}
                  required
                  maxLength={100}
                />
              </>
            )}
            <Field
              name="email"
              label="Email address"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
              required
            />
            {!['forgot', 'verify'].includes(mode) && (
              <Field
                name="password"
                label={mode === 'reset' ? 'New password' : 'Password'}
                key={mode}
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={form.password}
                onChange={(e) => set('password', e.target.value)}
                required
                minLength={mode === 'login' ? 1 : 10}
              />
            )}{' '}
            <Button kind="primary full" disabled={busy} icon={busy ? LoaderCircle : undefined}>
              {busy
                ? 'Please wait…'
                : mode === 'login'
                  ? 'Sign in'
                  : mode === 'register'
                    ? 'Create account'
                    : mode === 'forgot'
                      ? 'Send reset link'
                      : mode === 'verify'
                        ? 'Verify email'
                        : 'Reset password'}
            </Button>
          </ValidatedForm>
          <div className="auth-links">
            {mode === 'login' ? (
              <>
                <button
                  onClick={() => {
                    setMode('forgot');
                    setError('');
                    setFieldErrors({});
                  }}
                >
                  Forgot password?
                </button>
                <p>
                  New to Negosyo Tracker?{' '}
                  <button
                    onClick={() => {
                      setMode('register');
                      setError('');
                      setFieldErrors({});
                    }}
                  >
                    Create an account
                  </button>
                </p>
              </>
            ) : (
              <button
                onClick={() => {
                  setMode('login');
                  setError('');
                  setFieldErrors({});
                }}
              >
                Back to sign in
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
