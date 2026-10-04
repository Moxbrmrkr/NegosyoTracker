import { exportReport } from '../services/api/reportApi.js';
import React, { useState, useEffect } from 'react';
import { validateRange } from '../lib/validation.js';
import { Download, ShoppingBag, ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react';
import { Button, Field, ValidatedForm } from '../components/ui.jsx';
import { Stat } from '../components/StatCard.jsx';
import { Chart } from '../components/CashChart.jsx';
import { money, shortDate } from '../lib/formatters.js';

export function ReportsPage({
  state,
  range,
  period,
  setRange,
  setPeriod,
  datePreset,
  report,
  reportBusy,
  reportError,
}) {
  const [draft, setDraft] = useState(range);
  useEffect(() => {
    setDraft(range);
  }, [range]);
  const changed = draft?.from !== range?.from || draft?.to !== range?.to;
  return (
    <>
      <ValidatedForm
        className="panel report-controls"
        validate={() => validateRange(draft?.from, draft?.to, state.today)}
        onSubmit={() => {
          setPeriod('Custom');
          setRange(draft);
        }}
      >
        <div className="segments">
          {['Today', 'This week', 'This month'].map((p) => (
            <button
              key={p}
              className={period === p ? 'selected' : ''}
              type="button"
              onClick={() => datePreset(p)}
            >
              {p}
            </button>
          ))}
        </div>
        <div className="date-range-controls">
          <div className="date-fields">
            <Field
              name="from"
              label="From"
              type="date"
              value={draft?.from || ''}
              max={state.today}
              onChange={(e) => {
                setDraft((r) => ({ ...r, from: e.target.value }));
              }}
            />
            <Field
              name="to"
              label="To"
              type="date"
              value={draft?.to || ''}
              max={state.today}
              onChange={(e) => {
                setDraft((r) => ({ ...r, to: e.target.value }));
              }}
            />
          </div>
          <Button type="submit">Apply dates</Button>
        </div>
        <Button
          type="button"
          icon={Download}
          className="button report-export"
          disabled={!report || reportBusy || changed}
          onClick={() => exportReport(range.from, range.to)}
        >
          Export CSV
        </Button>
      </ValidatedForm>
      {reportError && <div className="notice error">{reportError}</div>}
      {reportBusy ? (
        <div className="loading-inline">Calculating your report…</div>
      ) : (
        report && (
          <>
            <div className="stat-grid">
              <Stat
                label="Sales payments received"
                value={report.salesReceived}
                icon={ShoppingBag}
                tone="green"
                foot="Paid at sale; excludes unpaid utang"
              />
              <Stat
                label="Money received"
                value={report.received}
                icon={ArrowDownLeft}
                tone="blue"
                foot="Received in selected period"
              />
              <Stat
                label="Expenses paid"
                value={report.expenses}
                icon={ArrowUpRight}
                tone="orange"
                foot="Paid in selected period"
              />
              <Stat
                label="Net cash movement"
                value={report.netCash}
                icon={Wallet}
                tone="purple"
                foot="Money received − expenses − money lent"
              />
            </div>
            <section className="panel">
              <div className="panel-heading">
                <h2>Money received vs. money out</h2>
                <span className="muted">
                  {shortDate(range.from)} – {shortDate(range.to)}
                </span>
              </div>
              <Chart days={report.days} />
            </section>
            <div className="balance-summary">
              <div>
                <span>Total product/service sales (paid + credit)</span>
                <strong>{money(report.sales)}</strong>
              </div>
              <div>
                <span>Utang collections in this period</span>
                <strong>{money(report.collections)}</strong>
              </div>
              <div>
                <span>Money lent in this period</span>
                <strong>{money(report.loansGiven)}</strong>
              </div>
              <div>
                <span>Outstanding utang as of {shortDate(range.to)}</span>
                <strong>{money(report.outstanding)}</strong>
              </div>
              <div>
                <span>Overdue utang as of {shortDate(range.to)}</span>
                <strong>{money(report.overdue)}</strong>
              </div>
            </div>
            <p className="report-note">
              Net cash movement is money received minus recorded expenses and money lent. Loans are
              not product sales or expenses. Collections include loan principal repayments, which
              are not sales or profit. This is not your bank balance or accounting profit. Past
              reports reflect corrections and voids currently in your records.
            </p>
          </>
        )
      )}
    </>
  );
}
