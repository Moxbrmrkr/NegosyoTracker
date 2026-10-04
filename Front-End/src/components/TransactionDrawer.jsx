import React, { useEffect, useRef, useState } from 'react';
import { X, Check, LoaderCircle } from 'lucide-react';
import {
  validateCustomer,
  validateTransaction,
  validateNotes,
  validateVoid,
} from '../lib/validation.js';
import { Button, ValidatedForm } from './ui.jsx';
import { addDays } from '../lib/formatters.js';
import { createCustomer, updateCustomer } from '../services/api/customerApi.js';
import {
  createTransaction,
  voidTransaction,
  updateTransactionNotes,
  getTransactionDetails,
} from '../services/api/transactionApi.js';

import { getCustomerDebtPage } from '../services/api/customerApi.js';
import { Pagination } from './Pagination.jsx';
import { PageStatus } from './PageStatus.jsx';
import { usePagedData, emptyPage } from '../hooks/usePagedData.js';
import { CustomerFields } from './forms/CustomerFields.jsx';
import { TransactionFields } from './forms/TransactionFields.jsx';
import { TransactionDetails } from './forms/TransactionDetails.jsx';

export function Drawer({ drawer, state, onClose, onSaved }) {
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
    emailRemindersEnabled: existing?.emailRemindersEnabled || false,
    customerNotes: existing?.notes || '',
    archived: existing?.archived || false,
    reason: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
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
  const [details, setDetails] = useState(null);
  const [detailsBusy, setDetailsBusy] = useState(kind === 'Details');
  const [detailsError, setDetailsError] = useState('');
  const [detailsRevision, setDetailsRevision] = useState(0);
  useEffect(() => {
    if (kind !== 'Details') return;
    let current = true;
    setDetailsBusy(true);
    setDetailsError('');
    getTransactionDetails(drawer.entry.id)
      .then((entry) => {
        if (current) {
          setDetails(entry);
          setForm((value) => ({ ...value, notes: entry.notes }));
        }
      })
      .catch((failure) => {
        if (current) setDetailsError(failure.message);
      })
      .finally(() => {
        if (current) setDetailsBusy(false);
      });
    return () => {
      current = false;
    };
  }, [kind, drawer.entry?.id, detailsRevision]);
  const debtPage = usePagedData(
    (number) =>
      kind === 'Payment' && form.customerId
        ? getCustomerDebtPage(form.customerId, number, 10, {
            status: 'Unpaid',
            date: form.date,
            debtId: form.debtId || undefined,
          })
        : Promise.resolve({ ...emptyPage, pageSize: 10 }),
    [kind, form.customerId, form.date, form.debtId],
  );
  const set = (key, value) => {
    setForm((current) => ({ ...current, [key]: value, ...(key === 'date' ? { debtId: '' } : {}) }));
    if (['date', 'debtId'].includes(key)) debtPage.setP(0);
  };
  const customers = state.customers.filter((customer) => !customer.archived);
  const debts = debtPage.data.items;
  const balance = (debt) => debt.outstanding;
  const pending = Number(form.amount || 0) - Number(form.paidNow || 0);
  const entry = details || drawer.entry;
  const salePayment = details?.salePaid || 0;
  const paymentUnavailable =
    kind === 'Payment' &&
    (debtPage.busy ||
      !!debtPage.error ||
      (form.debtId && !debts.some((debt) => debt.id === form.debtId)));
  const saveNotes = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await updateTransactionNotes(entry.id, form.notes);
      await onSaved();
    } catch (e) {
      setFieldErrors(
        kind === 'Customer' && e.fields?.notes
          ? { ...e.fields, customerNotes: e.fields.notes }
          : e.fields || {},
      );
      setError(Object.keys(e.fields || {}).length ? '' : e.message);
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
          emailRemindersEnabled: form.emailRemindersEnabled,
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
      setFieldErrors(
        kind === 'Customer' && e.fields?.notes
          ? { ...e.fields, customerNotes: e.fields.notes }
          : e.fields || {},
      );
      setError(Object.keys(e.fields || {}).length ? '' : e.message);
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
            detailsBusy || detailsError ? (
              <PageStatus
                busy={detailsBusy}
                error={detailsError}
                retry={() => setDetailsRevision((value) => value + 1)}
              />
            ) : (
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
                validateNotes={() => validateNotes(form.notes)}
                validateVoid={() => validateVoid(form.reason)}
                fieldErrors={fieldErrors}
                clearErrors={() => {
                  setFieldErrors({});
                  setError('');
                }}
              />
            )
          ) : (
            <ValidatedForm
              onSubmit={submit}
              onAttempt={() => {
                setFieldErrors({});
                setError('');
              }}
              serverErrors={fieldErrors}
              validate={() =>
                kind === 'Customer'
                  ? validateCustomer(form, existing)
                  : validateTransaction(form, kind, type, state, debtPage.data.activeTotal)
              }
            >
              {kind === 'Customer' ? (
                <CustomerFields form={form} set={set} existing={existing} />
              ) : (
                <TransactionFields
                  kind={kind}
                  type={type}
                  setType={setType}
                  form={form}
                  set={set}
                  setForm={(next) => {
                    setForm(next);
                    debtPage.setP(0);
                  }}
                  state={state}
                  customers={customers}
                  debts={debts}
                  balance={balance}
                  pending={pending}
                  availableOutstanding={debtPage.data.activeTotal}
                  balanceBusy={debtPage.busy}
                  balanceError={debtPage.error}
                  selectedBalanceUnavailable={
                    !!form.debtId && !debts.some((debt) => debt.id === form.debtId)
                  }
                />
              )}
              {kind === 'Payment' && (
                <>
                  <PageStatus busy={debtPage.busy} error={debtPage.error} retry={debtPage.retry} />
                  <Pagination
                    p={debtPage.p}
                    setP={debtPage.setP}
                    count={debtPage.data.totalCount}
                    busy={debtPage.busy || !!debtPage.error}
                  />
                </>
              )}
              <div className="drawer-form-actions">
                <Button
                  kind="primary full"
                  icon={busy ? LoaderCircle : Check}
                  disabled={busy || paymentUnavailable}
                >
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
            </ValidatedForm>
          )}
        </div>
      </section>
    </div>
  );
}
