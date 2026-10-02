import React from 'react';
import { Empty } from './ui.jsx';
import { money, shortDate } from '../lib/formatters.js';

export function Chart({ days }) {
  const rows = days
    .map((d) => ({ ...d, moneyOut: d.expenses + (d.loansGiven || 0) }))
    .filter((d) => d.received || d.moneyOut);
  const max = Math.max(1, ...rows.flatMap((d) => [d.received, d.moneyOut]));
  if (!rows.length)
    return (
      <Empty
        title="Your numbers will tell a story"
        text="Record payments, expenses or money lent to see your cash activity."
      />
    );
  return (
    <div className="chart">
      <div className="chart-legend">
        <span>
          <i className="received-dot" /> Money received
        </span>
        <span>
          <i className="expense-dot" /> Expenses + money lent
        </span>
      </div>
      <div className="chart-rows">
        {rows.map((d) => (
          <div className="chart-row" key={d.date}>
            <span>{shortDate(d.date)}</span>
            <div>
              <div className="bar received-bar" style={{ width: `${(d.received / max) * 100}%` }} />
              <div className="bar expense-bar" style={{ width: `${(d.moneyOut / max) * 100}%` }} />
            </div>
            <span>
              <strong>{money(d.received)}</strong>
              <small>{money(d.moneyOut)}</small>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
