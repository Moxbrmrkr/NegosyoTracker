import { validateBusiness, validatePasswords } from '../lib/validation.js';
import React, { useState } from 'react';
import { useTheme } from '../components/ThemeProvider.jsx';
import { Button, Field, ValidatedForm } from '../components/ui.jsx';
import { changePassword } from '../services/api/authApi.js';
import { updateBusiness } from '../services/api/businessApi.js';

export function SettingsPage({ state, reload, notify }) {
  const { preference, chooseTheme } = useTheme();
  const [form, setForm] = useState({
    name: state.business.name,
    ownerName: state.business.ownerName,
    categories: state.business.categories,
  });
  const [password, setPassword] = useState({
    currentPassword: '',
    newPassword: '',
  });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  async function save(e, kind) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (kind === 'business') await updateBusiness(form);
      else await changePassword(password);
      if (kind === 'password') setPassword({ currentPassword: '', newPassword: '' });
      await reload();
      notify(kind === 'business' ? 'Business settings saved' : 'Password changed');
    } catch (e) {
      setFieldErrors(e.fields || {});
      setError(Object.keys(e.fields || {}).length ? '' : e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="settings-grid">
      {error && <div className="notice error">{error}</div>}
      <section className="panel settings-panel appearance-panel">
        <h2>Appearance</h2>
        <label className="field">
          <span>Color theme</span>
          <select value={preference} onChange={(event) => chooseTheme(event.target.value)}>
            <option value="system">Use device setting</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
        <p className="muted">Saved in this browser. Your choice applies to all screens.</p>
      </section>
      <section className="panel settings-panel">
        <h2>Business details</h2>
        <p className="muted">An internet connection is required to change business settings.</p>
        <ValidatedForm
          onSubmit={(e) => save(e, 'business')}
          validate={() => validateBusiness(form, state.business)}
          serverErrors={fieldErrors}
          onAttempt={() => {
            setFieldErrors({});
            setError('');
          }}
        >
          <Field
            name="name"
            label="Business name"
            value={form.name}
            required
            maxLength={100}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <Field
            name="ownerName"
            label="Owner name"
            value={form.ownerName}
            required
            maxLength={100}
            onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
          />
          <Field
            name="categories"
            label="Expense categories"
            value={form.categories}
            maxLength={256}
            required
            onChange={(e) => setForm({ ...form, categories: e.target.value })}
          />
          <p className="field-help">
            Separate categories with commas. Existing expense records keep their original
            categories.
          </p>
          <div className="fixed-settings">
            <span>
              Currency <strong>PHP · Philippine peso</strong>
            </span>
            <span>
              Time zone <strong>Asia/Manila</strong>
            </span>
          </div>
          <Button kind="primary" disabled={busy}>
            Save settings
          </Button>
        </ValidatedForm>
      </section>
      <section className="panel settings-panel">
        <h2>Account security</h2>
        <p className="muted">{state.email}</p>
        <ValidatedForm
          onSubmit={(e) => save(e, 'password')}
          validate={() => validatePasswords(password)}
          serverErrors={fieldErrors}
          onAttempt={() => {
            setFieldErrors({});
            setError('');
          }}
        >
          <Field
            name="currentPassword"
            label="Current password"
            type="password"
            autoComplete="current-password"
            value={password.currentPassword}
            required
            onChange={(e) => setPassword({ ...password, currentPassword: e.target.value })}
          />
          <Field
            name="newPassword"
            label="New password"
            type="password"
            autoComplete="new-password"
            minLength={10}
            value={password.newPassword}
            required
            onChange={(e) => setPassword({ ...password, newPassword: e.target.value })}
          />
          <Button disabled={busy}>Change password</Button>
        </ValidatedForm>
      </section>
    </div>
  );
}
