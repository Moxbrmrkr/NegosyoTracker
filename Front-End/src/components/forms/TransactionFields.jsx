import React, { useEffect, useRef } from 'react';

import { Field } from '../ui.jsx';
import { money, shortDate } from '../../lib/formatters.js';

export function TransactionFields({
  kind,
  type,
  setType,
  form,
  set,
  setForm,
  state,
  customers,
  debts,
  balance,
  pending,
  availableOutstanding,
  balanceBusy,
  balanceError,
  selectedBalanceUnavailable,
}) {
  const customerSelect = useRef(null);
  const requiresCustomer = kind !== 'Sale' || pending > 0;
  const customerError = customers.length
    ? 'Choose a named customer so the unpaid balance can be tracked.'
    : 'Add a customer on the Customers page first. A walk-in sale must be fully paid.';

  useEffect(() => {
    const validCustomer = customers.some((customer) => customer.id === form.customerId);
    customerSelect.current?.setCustomValidity(
      requiresCustomer && !validCustomer ? customerError : '',
    );
  }, [requiresCustomer, form.customerId, customers, customerError]);

  return (
    <>
      {kind === 'Utang' && (
        <>
          <Field label="What did you give?">
            <select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="Sale">Products / services on credit</option>
              <option value="Loan">Money lent (cash loan)</option>
              <option value="Opening">Existing balance before using the app</option>
            </select>
          </Field>
          <p className="field-help">
            {type === 'Opening'
              ? 'An existing balance increases utang without adding to sales.'
              : type === 'Loan'
                ? 'Money lent increases utang and reduces cash. It does not add to product sales.'
                : 'Unpaid products increase utang and total product sales, but no money is received yet.'}
          </p>
        </>
      )}
      <Field
        label={kind === 'Payment' ? 'Amount received' : 'Amount (PHP)'}
        type="number"
        inputMode="decimal"
        min="0.01"
        max="999999999"
        step="0.01"
        placeholder="0.00"
        value={form.amount}
        onChange={(e) => set('amount', e.target.value)}
        required
      />
      <Field
        label="Date"
        type="date"
        min="2000-01-01"
        max={state.today}
        value={form.date}
        onChange={(e) => set('date', e.target.value)}
        required
      />
      {kind !== 'Expense' && (
        <Field label={kind === 'Sale' ? 'Customer (required for credit)' : 'Customer'}>
          <select
            ref={customerSelect}
            required={requiresCustomer}
            aria-describedby="transaction-customer-help"
            value={form.customerId}
            onChange={(e) =>
              setForm({
                ...form,
                customerId: e.target.value === '' ? '' : Number(e.target.value),
                debtId: '',
              })
            }
          >
            <option value="" disabled={requiresCustomer}>
              {requiresCustomer ? 'Choose a named customer' : 'Walk-in (fully paid)'}
            </option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <span id="transaction-customer-help" className="field-help">
            {requiresCustomer
              ? customers.length
                ? 'Select a customer name to track the balance. Walk-in is available for fully paid sales.'
                : 'No active customers yet. Add a customer on the Customers page first, or mark this sale as fully paid for a walk-in.'
              : 'A fully paid walk-in sale does not need a customer account.'}
          </span>
        </Field>
      )}
      {kind === 'Sale' && (
        <>
          <Field
            label="Amount paid now"
            type="number"
            min="0"
            max={form.amount || 0}
            step="0.01"
            value={form.paidNow}
            onChange={(e) => set('paidNow', e.target.value)}
            required
          />
          <button type="button" className="text-link" onClick={() => set('paidNow', form.amount)}>
            Mark as fully paid
          </button>
          <div className="amount-summary">
            <span>Remaining utang</span>
            <strong>{money(Math.max(0, pending))}</strong>
          </div>
        </>
      )}
      {(kind === 'Utang' || (kind === 'Sale' && pending > 0)) && (
        <Field
          label="Due date"
          type="date"
          min={form.date}
          value={form.dueDate}
          onChange={(e) => set('dueDate', e.target.value)}
          required
        />
      )}
      {kind === 'Payment' && (
        <>
          <Field label="Apply payment to">
            <select
              value={form.debtId}
              onChange={(e) => set('debtId', e.target.value === '' ? '' : Number(e.target.value))}
            >
              <option value="">Oldest due balance first</option>
              {selectedBalanceUnavailable && (
                <option value={form.debtId} disabled>
                  Selected balance is unavailable
                </option>
              )}
              {debts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.kind === 'Loan'
                    ? 'Money lent'
                    : d.kind === 'Opening'
                      ? 'Existing balance'
                      : 'Products / services'}{' '}
                  · {shortDate(d.dueDate)} · {money(balance(d))}
                </option>
              ))}
            </select>
          </Field>
          <div className="amount-summary">
            <span>Available outstanding balance</span>
            <strong>
              {balanceBusy
                ? 'Loading…'
                : balanceError
                  ? 'Unavailable'
                  : money(availableOutstanding)}
            </strong>
          </div>
          <p className="field-help">
            Payments reduce utang and increase money received. They do not add another sale.
          </p>
        </>
      )}
      {(kind === 'Expense' ||
        kind === 'Payment' ||
        type === 'Loan' ||
        (kind === 'Sale' && Number(form.paidNow) > 0)) && (
        <Field label={type === 'Loan' ? 'Money given via' : 'Payment method'}>
          <select value={form.method} onChange={(e) => set('method', e.target.value)}>
            <option>Cash</option>
            <option>GCash</option>
            <option value="Bank transfer">Bank Transfer</option>
            <option value="Credit card">Credit Card</option>
            <option value="Debit card">Debit Card</option>
          </select>
        </Field>
      )}
      {kind === 'Expense' && (
        <Field label="Category">
          <select value={form.category} onChange={(e) => set('category', e.target.value)}>
            {state.business.categories.split(',').map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Notes (optional)">
        <textarea
          value={form.notes}
          onChange={(e) => set('notes', e.target.value)}
          maxLength={1000}
          placeholder="What was this for?"
        />
      </Field>
    </>
  );
}
