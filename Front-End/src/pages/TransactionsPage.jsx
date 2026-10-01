import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { Pagination } from '../components/Pagination.jsx';
import { TransactionList } from '../components/TransactionList.jsx';
import { money } from '../lib/formatters.js';

export function TransactionsPage({ entries, customer, open, type }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('Active');
  const [p, setP] = useState(0);
  const [date, setDate] = useState('');
  const rows = entries.filter(
    (e) =>
      (filter === 'All' || (filter === 'Voided' ? !!e.voidedAt : !e.voidedAt)) &&
      (!date || e.date === date) &&
      `${customer(e.customerId)?.name || ''} ${e.notes} ${e.category} ${e.amount}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <section className="panel">
      <div className="list-toolbar">
        <div className="search-box">
          <Search size={18} />
          <input
            aria-label={'Search ' + type.toLowerCase()}
            placeholder={'Search ' + type.toLowerCase() + '…'}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setP(0);
            }}
          />
        </div>
        <input
          aria-label="Filter by date"
          type="date"
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            setP(0);
          }}
        />
        <select
          aria-label="Record status"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setP(0);
          }}
        >
          {['Active', 'Voided', 'All'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <div className="list-summary">
        <span>{rows.length} records</span>
        <strong>
          {money(rows.filter((e) => !e.voidedAt).reduce((s, e) => s + e.amount, 0))} active total
        </strong>
      </div>
      <TransactionList entries={rows.slice(p * 10, p * 10 + 10)} customer={customer} open={open} />
      <Pagination p={p} setP={setP} count={rows.length} />
    </section>
  );
}
