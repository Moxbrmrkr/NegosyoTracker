import React from 'react';
import { ShoppingBag, Wallet, Users, ChevronRight, ArrowDownLeft } from 'lucide-react';
import { Empty, Badge } from './ui.jsx';
import { money, shortDate, paymentMethodLabel } from '../lib/formatters.js';

export function TransactionList({ entries, customer, open, compact = false }) {
  if (!entries.length)
    return (
      <Empty
        title="Your first entry starts here"
        text="Record a sale or expense and it will appear here."
      />
    );
  return (
    <div className={'transaction-list ' + (compact ? 'compact' : '')}>
      {entries.map((e) => {
        const I =
          e.kind === 'Sale'
            ? ShoppingBag
            : e.kind === 'Expense'
              ? Wallet
              : e.kind === 'Payment'
                ? ArrowDownLeft
                : Users;
        return (
          <button
            className={'transaction-row ' + (e.voidedAt ? 'voided' : '')}
            key={e.id}
            onClick={() => open('Details', { entry: e })}
          >
            <span className={'transaction-icon ' + e.kind.toLowerCase()}>
              <I size={20} />
            </span>
            <span className="transaction-main">
              <strong>
                {customer(e.customerId)?.name ||
                  e.category ||
                  e.notes ||
                  (e.kind === 'Sale'
                    ? 'Walk-in sale'
                    : e.kind === 'Opening'
                      ? 'Existing utang'
                      : e.kind)}
              </strong>
              {e._pending && <small className="pending-label">Pending sync</small>}
              <span>
                {e.kind === 'Opening'
                  ? 'Opening balance'
                  : e.kind === 'Loan'
                    ? 'Money lent'
                    : e.kind === 'Debt'
                      ? 'Products on credit'
                      : e.kind}{' '}
                · {shortDate(e.date)}
                {e.method ? ' · ' + paymentMethodLabel(e.method) : ''}
              </span>
            </span>
            <span className="transaction-amount">
              <strong>
                {e.kind === 'Expense' || e.kind === 'Loan' ? '−' : ''}
                {money(e.amount)}
              </strong>
              {e.voidedAt ? (
                <Badge tone="neutral">Voided</Badge>
              ) : (
                <small>
                  {e.kind === 'Payment'
                    ? 'Received'
                    : e.kind === 'Expense'
                      ? 'Paid'
                      : e.kind === 'Sale'
                        ? e.saleOutstanding > 0
                          ? e.saleOutstanding < e.amount
                            ? 'Partially paid'
                            : 'Unpaid'
                          : 'Paid'
                        : e.kind === 'Loan'
                          ? 'Utang created'
                          : e.kind === 'Opening'
                            ? 'Existing balance'
                            : 'Recorded'}
                </small>
              )}
            </span>
            <ChevronRight size={16} />
          </button>
        );
      })}
    </div>
  );
}
