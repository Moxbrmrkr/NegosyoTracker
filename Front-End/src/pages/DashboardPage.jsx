import React from 'react';
import {
  ShoppingBag,
  Wallet,
  Users,
  ChevronRight,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '../components/ui.jsx';
import { Stat } from '../components/StatCard.jsx';
import { Chart } from '../components/CashChart.jsx';
import { TransactionList } from '../components/TransactionList.jsx';
import { money } from '../lib/formatters.js';

export function DashboardPage({
  state,
  total,
  open,
  changePage,
  selectCustomer,
  customer,
  outstanding,
  overdue,
  customerBalance,
  balance,
  report,
  reportBusy,
  reportError,
}) {
  const quick = [
    { kind: 'Sale', label: 'Add sale', icon: ShoppingBag },
    { kind: 'Expense', label: 'Add expense', icon: Wallet },
    { kind: 'Utang', label: 'Add utang', icon: Users },
    { kind: 'Payment', label: 'Record payment', icon: ArrowDownLeft },
  ];
  return (
    <>
      <div className="stat-grid">
        <Stat
          label="Sales today"
          value={total('Sale')}
          icon={ShoppingBag}
          tone="green"
          foot="Includes paid and credit sales"
        />
        <Stat
          label="Money received"
          value={total('Payment')}
          icon={ArrowDownLeft}
          tone="blue"
          foot="Sales payments + collections"
        />
        <Stat
          label="Expenses paid"
          value={total('Expense')}
          icon={ArrowUpRight}
          tone="orange"
          foot="Business spending today"
        />
        <Stat
          label="Net cash movement"
          value={total('Payment') - total('Expense')}
          icon={Wallet}
          tone="purple"
          foot="Money received − expenses"
        />
      </div>
      <div className="quick-actions">
        <div>
          <h3>Quick entry</h3>
          <span className="muted">A little record keeping goes a long way.</span>
        </div>
        <div className="quick-buttons">
          {quick.map((q) => (
            <Button key={q.kind} icon={q.icon} onClick={() => open(q.kind)}>
              {q.label}
            </Button>
          ))}
        </div>
      </div>
      <div className="dashboard-columns">
        <section className="panel">
          <div className="panel-heading">
            <h2>Recent activity</h2>
            <button className="text-link" onClick={() => changePage('Activity')}>
              View history <ChevronRight size={16} />
            </button>
          </div>
          <TransactionList
            entries={state.entries.filter((e) => e.kind !== 'Debt' && !e.voidedAt).slice(0, 6)}
            customer={customer}
            open={open}
            compact
          />
          <div className="panel-footer">
            <ShieldCheck size={15} /> Records stay with your business account.
          </div>
        </section>
        <section className="utang-panel">
          <div className="utang-heading">
            <span>Customers still owe you</span>
            <Users size={22} />
          </div>
          <div className="utang-number">{money(outstanding)}</div>
          <p>
            {state.customers.filter((c) => customerBalance(c.id) > 0).length} customers with an
            unpaid balance
          </p>
          <div className="utang-divider" />
          <div className="due-summary">
            <span>Overdue balances</span>
            <strong>{money(overdue.reduce((s, d) => s + balance(d), 0))}</strong>
          </div>
          {overdue.length ? (
            <div className="overdue-list">
              {[...new Set(overdue.map((d) => d.customerId))].slice(0, 3).map((id) => (
                <button
                  key={id}
                  onClick={() => {
                    selectCustomer(id);
                  }}
                >
                  <span className="avatar small">{customer(id)?.name.charAt(0)}</span>
                  <span>{customer(id)?.name}</span>
                  <ChevronRight size={16} />
                </button>
              ))}
            </div>
          ) : (
            <div className="no-overdue">
              <Check size={18} /> No overdue balances today
            </div>
          )}
          <Button kind="light full" onClick={() => changePage('Customers')}>
            View customers
          </Button>
        </section>
      </div>
      <section className="panel trend-panel">
        <div className="panel-heading">
          <div>
            <h2>Money at a glance</h2>
            <p className="muted">Cash received and expenses this month</p>
          </div>
          <button className="text-link" onClick={() => changePage('Reports')}>
            Open reports <ChevronRight size={16} />
          </button>
        </div>
        {reportBusy ? (
          <p className="loading-inline">Loading report…</p>
        ) : report ? (
          <Chart days={report.days} />
        ) : (
          <p className="notice error">{reportError}</p>
        )}
      </section>
    </>
  );
}
