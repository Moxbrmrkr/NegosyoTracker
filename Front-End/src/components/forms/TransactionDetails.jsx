import React from 'react';
import { Trash2 } from 'lucide-react';
import { Button, Field, Badge } from '../ui.jsx';
import { money, shortDate, paymentMethodLabel } from '../../lib/formatters.js';

export function TransactionDetails({
  entry,
  state,
  salePayment,
  form,
  set,
  busy,
  voidMode,
  setVoidMode,
  submit,
  onSaveNotes,
}) {
  return (
    <>
      <div className="detail-amount">
        {money(entry.amount)}
        <Badge tone={entry.voidedAt ? 'neutral' : 'green'}>
          {entry.voidedAt
            ? 'Voided'
            : entry.kind === 'Loan'
              ? 'Money lent'
              : entry.kind === 'Debt'
                ? 'Products on credit'
                : entry.kind}
        </Badge>
      </div>
      <dl className="detail-fields">
        <dt>Date</dt>
        <dd>{shortDate(entry.date)}</dd>
        <dt>Customer</dt>
        <dd>{state.customers.find((c) => c.id === entry.customerId)?.name || 'Walk-in / none'}</dd>
        {entry.method && (
          <>
            <dt>Payment method</dt>
            <dd>{paymentMethodLabel(entry.method)}</dd>
          </>
        )}
        {entry.kind === 'Sale' && (
          <>
            <dt>Paid at sale</dt>
            <dd>{money(salePayment)}</dd>
            <dt>Credit created</dt>
            <dd>{money(entry.amount - salePayment)}</dd>
            <dt>Remaining utang</dt>
            <dd>{money(entry.saleOutstanding)}</dd>
          </>
        )}
        {entry.dueDate && (
          <>
            <dt>Due date</dt>
            <dd>{shortDate(entry.dueDate)}</dd>
          </>
        )}
        {entry.category && (
          <>
            <dt>Category</dt>
            <dd>{entry.category}</dd>
          </>
        )}
        <dt>Notes</dt>
        <dd>{entry.notes || '—'}</dd>
        <dt>Record ID</dt>
        <dd className="record-id">{entry.id}</dd>
        {entry.voidedAt && (
          <>
            <dt>Void reason</dt>
            <dd>{entry.voidReason}</dd>
          </>
        )}
      </dl>
      <form onSubmit={onSaveNotes}>
        <Field label="Edit notes">
          <textarea
            value={form.notes}
            maxLength={1000}
            onChange={(e) => set('notes', e.target.value)}
          />
        </Field>
        <Button disabled={busy || form.notes === entry.notes}>Save notes</Button>
      </form>
      <div style={{ height: 24 }} />
      {!entry.voidedAt &&
        entry.kind !== 'Debt' &&
        !(entry.kind === 'Payment' && entry.saleId) &&
        (voidMode ? (
          <form onSubmit={submit}>
            <div className="notice warning">
              This reverses an incorrect entry and keeps its history. A real refund should be
              recorded through a separate refund workflow.
            </div>
            <Field
              label="Reason for voiding"
              required
              minLength={3}
              maxLength={500}
              value={form.reason}
              onChange={(e) => set('reason', e.target.value)}
            />
            <Button kind="danger full" disabled={busy}>
              Confirm void
            </Button>
          </form>
        ) : (
          <Button kind="danger" icon={Trash2} onClick={() => setVoidMode(true)}>
            Void incorrect entry
          </Button>
        ))}
    </>
  );
}
