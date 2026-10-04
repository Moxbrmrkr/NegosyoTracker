import React from 'react';

import { Field, FieldError } from '../ui.jsx';

export function CustomerFields({ form, set, existing }) {
  return (
    <>
      <Field
        name="name"
        label="Customer name"
        value={form.name}
        onChange={(e) => set('name', e.target.value)}
        required
        maxLength={100}
      />
      <Field
        name="phone"
        label="Phone number (optional)"
        type="tel"
        value={form.phone}
        onChange={(e) => set('phone', e.target.value)}
        maxLength={40}
      />
      <Field
        name="email"
        label={
          form.emailRemindersEnabled
            ? 'Email address (required for reminders)'
            : 'Email address (optional)'
        }
        type="email"
        value={form.email}
        onChange={(e) => set('email', e.target.value)}
        required={form.emailRemindersEnabled}
        maxLength={254}
      />
      <label className="reminder-option">
        <input
          type="checkbox"
          checked={form.emailRemindersEnabled}
          onChange={(e) => set('emailRemindersEnabled', e.target.checked)}
        />
        <span className="reminder-option-copy">
          <strong>Email due-date reminders</strong>
          <span>
            Send 3 days before, on the due date, then 3 and 7 days overdue and weekly until paid.
          </span>
          <span>Enable only with the customer's agreement. Requires an email address.</span>
        </span>
      </label>
      <Field name="customerNotes" label="Notes (optional)">
        <textarea
          value={form.customerNotes}
          onChange={(e) => set('customerNotes', e.target.value)}
          maxLength={1000}
        />
      </Field>
      {existing && (
        <>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={form.archived}
              onChange={(e) => set('archived', e.target.checked)}
            />
            Archive customer (balance must be settled)
          </label>
          <FieldError name="archived" />
        </>
      )}
    </>
  );
}
