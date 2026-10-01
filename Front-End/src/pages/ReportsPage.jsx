import { getReportExportUrl } from '../services/api/reportApi.js';
import React from 'react';
import { Download, ShoppingBag, ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react';
import { Button, Field } from '../components/ui.jsx';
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
  return (
    <>
      <section className="panel report-controls">
        <div className="segments">
          {['Today', 'This week', 'This month'].map((p) => (
            <button
              key={p}
              className={period === p ? 'selected' : ''}
              onClick={() => datePreset(p)}
            >
              {p}
            </button>
          ))}
        </div>
        <div className="date-fields">
          <Field
            label="From"
            type="date"
            value={range?.from || ''}
            max={state.today}
            onChange={(e) => {
              setPeriod('Custom');
              setRange((r) => ({ ...r, from: e.target.value }));
            }}
          />
          <Field
            label="To"
            type="date"
            value={range?.to || ''}
            max={state.today}
            onChange={(e) => {
              setPeriod('Custom');
              setRange((r) => ({ ...r, to: e.target.value }));
            }}
          />
        </div>
        <Button
          icon={Download}
          disabled={!report || reportBusy}
          onClick={() => location.assign(getReportExportUrl(range.from, range.to))}
        >
          Export CSV
        </Button>
      </section>
      {reportError && <div className="notice error">{reportError}</div>}
      {reportBusy ? (
        <div className="loading-inline">Calculating your report…</div>
      ) : (
        report && (
          <>
            <div className="stat-grid">
              <Stat
                label="Sales"
                value={report.sales}
                icon={ShoppingBag}
                tone="green"
                foot="Recorded in selected period"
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
                foot="Money received − expenses"
              />
            </div>
            <section className="panel">
              <div className="panel-heading">
                <h2>Cash received vs. expenses</h2>
                <span className="muted">
                  {shortDate(range.from)} – {shortDate(range.to)}
                </span>
              </div>
              <Chart days={report.days} />
            </section>
            <div className="balance-summary">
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
              Net cash movement is money received minus recorded expenses. It is not your bank
              balance or accounting profit. Past reports reflect corrections and voids currently in
              your records.
            </p>
          </>
        )
      )}
    </>
  );
}
