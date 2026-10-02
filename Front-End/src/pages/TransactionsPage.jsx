import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { DateInput } from '../components/ui.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { TransactionList } from '../components/TransactionList.jsx';
import { PageStatus } from '../components/PageStatus.jsx';
import { usePagedData, useDebouncedValue } from '../hooks/usePagedData.js';
import { getTransactionPage } from '../services/api/transactionApi.js';
import { money } from '../lib/formatters.js';

export function TransactionsPage({
  customer,
  open,
  type,
  refreshKey,
  customerId,
  embedded = false,
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(type === 'History' ? 'All' : 'Active');
  const [date, setDate] = useState('');
  const keyword = useDebouncedValue(query);
  const kind = type === 'Sales' ? 'Sale' : type === 'Expenses' ? 'Expense' : undefined;
  const page = usePagedData(
    (number) =>
      getTransactionPage(number, 10, {
        kind,
        status: filter,
        keyword,
        date: date || undefined,
        customerId,
        excludeDebt: type === 'History',
      }),
    [kind, filter, keyword, date, customerId, type, refreshKey],
  );
  const change = (setter, value) => {
    setter(value);
    page.setP(0);
  };
  const content = (
    <>
      <div className="list-toolbar">
        <div className="search-box">
          <Search size={18} />
          <input
            aria-label={'Search ' + type.toLowerCase()}
            placeholder="Search customer, notes, category or exact amount…"
            value={query}
            onChange={(event) => change(setQuery, event.target.value)}
          />
        </div>
        <DateInput
          placeholder="All dates"
          aria-label="Filter by date"
          type="date"
          value={date}
          onChange={(event) => change(setDate, event.target.value)}
        />
        <select
          aria-label="Record status"
          value={filter}
          onChange={(event) => change(setFilter, event.target.value)}
        >
          {['Active', 'Voided', 'All'].map((status) => (
            <option key={status}>{status}</option>
          ))}
        </select>
      </div>
      <PageStatus busy={page.busy} error={page.error} retry={page.retry} />
      {!page.busy && !page.error && (
        <>
          <div className="list-summary">
            <span>{page.data.totalCount} records</span>
            <strong>
              {money(page.data.activeTotal)}{' '}
              {type === 'Sales' ? 'product sales (paid + credit)' : 'active total'}
            </strong>
          </div>
          <TransactionList entries={page.data.items} customer={customer} open={open} />
        </>
      )}
      <Pagination
        p={page.p}
        setP={page.setP}
        count={page.data.totalCount}
        busy={page.busy || !!page.error}
      />
    </>
  );
  return embedded ? content : <section className="panel">{content}</section>;
}
