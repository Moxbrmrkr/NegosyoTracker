import React, { useEffect, useRef, useState } from 'react';
import { X, Check, LoaderCircle } from 'lucide-react';
import { Button } from './ui.jsx';
import { addDays } from '../lib/formatters.js';
import { createCustomer, updateCustomer } from '../services/api/customerApi.js';
import {
  createTransaction,
  voidTransaction,
  updateTransactionNotes,
} from '../services/api/transactionApi.js';

import { CustomerFields } from './forms/CustomerFields.jsx';
import { TransactionFields } from './forms/TransactionFields.jsx';
import { TransactionDetails } from './forms/TransactionDetails.jsx';

export function Drawer({ drawer, state, balance, onClose, onSaved }) {
  const kind = drawer.kind;
  const existing = drawer.customer;
  const [type, setType] = useState(kind === 'Utang' ? 'Sale' : kind);
  const [form, setForm] = useState({
    amount: '',
    date: state.today,
    customerId: drawer.customerId || '',
    dueDate: addDays(state.today, 7),
    paidNow: '0',
    method: 'Cash',
    category: state.business.categories.split(',')[0],
    notes: drawer.entry?.notes || '',
    debtId: drawer.debtId || '',
    name: existing?.name || '',
    phone: existing?.phone || '',
    email: existing?.email || '',
    customerNotes: existing?.notes || '',
    archived: existing?.archived || false,
    reason: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [voidMode, setVoidMode] = useState(false);
  const submission = useRef({ key: crypto.randomUUID(), payload: '' });
  const panel = useRef();
  const priorFocus = useRef(document.activeElement);
  useEffect(() => {
    panel.current?.querySelector('input,select,button')?.focus();
    const handler = (e) => {
      if (e.key === 'Escape' && !busy) onClose();
      if (e.key === 'Tab') {
        const nodes = Array.from(
          panel.current?.querySelectorAll(
            'button:not([disabled]), input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]',
          ) || [],
        );
        const first = nodes[0],
          last = nodes.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener('keydown', handler);
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handler);
      document.body.style.overflow = old;
      priorFocus.current?.focus();
    };
  }, [busy]);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const customers = state.customers.filter((c) => !c.archived);
  const debts = state.entries.filter(
    (d) =>
      !d.voidedAt &&
      ['Debt', 'Opening'].includes(d.kind) &&
      d.customerId === form.customerId &&
      balance(d) > 0,
  );
  const pending = Number(form.amount || 0) - Number(form.paidNow || 0);
  const entry = drawer.entry;
  const salePayment =
    entry?.kind === 'Sale'
      ? state.entries
          .filter((e) => e.saleId === entry.id && e.kind === 'Payment' && !e.voidedAt)
          .reduce((s, e) => s + e.amount, 0)
      : 0;
  const saveNotes = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await updateTransactionNotes(entry.id, form.notes);
      await onSaved();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (kind === 'Customer') {
        const body = {
          name: form.name,
          phone: form.phone,
          email: form.email,
          notes: form.customerNotes,
          archived: form.archived,
        };
        if (existing) await updateCustomer(existing.id, body);
        else await createCustomer(body);
      } else if (kind === 'Details') {
        await voidTransaction(entry.id, form.reason);
      } else {
        const body = {
          kind: type,
          amount: Number(form.amount),
          date: form.date,
          customerId: form.customerId || null,
          dueDate: form.dueDate || null,
          paidNow: type === 'Sale' ? (kind === 'Utang' ? 0 : Number(form.paidNow)) : 0,
          method: form.method,
          category: form.category,
          notes: form.notes,
          debtId: type === 'Payment' ? form.debtId || null : null,
        };
        const payload = JSON.stringify(body);
        if (submission.current.payload && submission.current.payload !== payload)
          submission.current.key = crypto.randomUUID();
        submission.current.payload = payload;
        await createTransaction(body, submission.current.key);
      }
      await onSaved();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const title =
    kind === 'Details'
      ? 'Transaction details'
      : kind === 'Customer'
        ? existing
          ? 'Edit customer'
          : 'Add customer'
        : kind === 'Payment'
          ? 'Record payment'
          : kind === 'Utang'
            ? 'Add utang'
            : kind === 'Expense'
              ? 'Add expense'
              : 'Add sale';
  return (
    <div className="drawer-layer">
      <div className="drawer-overlay" onClick={() => !busy && onClose()} />
      <section
        className="drawer"
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
      >
        <div className="drawer-heading">
          <div>
            <span className="eyebrow">NEGOSYO TRACKER</span>
            <h2 id="drawer-title">{title}</h2>
          </div>
          <button className="icon-button" aria-label="Close form" onClick={onClose} disabled={busy}>
            <X />
          </button>
        </div>
        <div className="drawer-content">
          {error && (
            <div className="notice error" role="alert">
              {error}
            </div>
          )}
          {kind === 'Details' ? (
            <TransactionDetails
              entry={entry}
              state={state}
              salePayment={salePayment}
              form={form}
              set={set}
              busy={busy}
              voidMode={voidMode}
              setVoidMode={setVoidMode}
              submit={submit}
              onSaveNotes={saveNotes}
            />
          ) : (
            <form onSubmit={submit}>
              {kind === 'Customer' ? (
                <CustomerFields form={form} set={set} existing={existing} />
              ) : (
                <TransactionFields
                  kind={kind}
                  type={type}
                  setType={setType}
                  form={form}
                  set={set}
                  setForm={setForm}
                  state={state}
                  customers={customers}
                  debts={debts}
                  balance={balance}
                  pending={pending}
                />
              )}
              <div className="drawer-form-actions">
                <Button kind="primary full" icon={busy ? LoaderCircle : Check} disabled={busy}>
                  {busy
                    ? 'Saving…'
                    : kind === 'Customer'
                      ? 'Save customer'
                      : kind === 'Payment'
                        ? 'Save payment'
                        : 'Save entry'}
                </Button>
                <Button kind="full" type="button" disabled={busy} onClick={onClose}>
                  Cancel
                </Button>
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
