import React from 'react';

import { Field } from '../ui.jsx';

export function CustomerFields({ form, set, existing }) {
  return (
    <>
      <Field
        label="Customer name"
        value={form.name}
        onChange={(e) => set('name', e.target.value)}
        required
        maxLength={100}
      />
      <Field
        label="Phone number (optional)"
        type="tel"
        value={form.phone}
        onChange={(e) => set('phone', e.target.value)}
        maxLength={40}
      />
      <Field
        label="Email address (optional)"
        type="email"
        value={form.email}
        onChange={(e) => set('email', e.target.value)}
        maxLength={254}
      />
      <Field label="Notes (optional)">
        <textarea
          value={form.customerNotes}
          onChange={(e) => set('customerNotes', e.target.value)}
          maxLength={1000}
        />
      </Field>
      {existing && (
        <label className="checkbox">
          <input
            type="checkbox"
            checked={form.archived}
            onChange={(e) => set('archived', e.target.checked)}
          />
          Archive customer (balance must be settled)
        </label>
      )}
    </>
  );
}
