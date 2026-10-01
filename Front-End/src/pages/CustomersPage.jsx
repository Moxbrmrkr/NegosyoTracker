import React, { useState } from 'react';
import { Plus, Search, ChevronRight } from 'lucide-react';
import { Button, Empty, Badge } from '../components/ui.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { PageStatus } from '../components/PageStatus.jsx';
import { usePagedData, useDebouncedValue } from '../hooks/usePagedData.js';
import { getCustomerPage } from '../services/api/customerApi.js';
import { money } from '../lib/formatters.js';

export function CustomersPage({ state, customerBalance, overdue, select, open }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const keyword = useDebouncedValue(query);
  const page = usePagedData(
    (number) => getCustomerPage(number, 10, { keyword, status: filter }),
    [keyword, filter, state],
  );
  const rows = page.data.items;
  const setP = page.setP;
  return (
    <>
      <div className="customer-summary">
        <span>
          <strong>{state.summary.activeCustomers}</strong> customers
        </span>
        <span>
          <strong>{state.summary.unpaidCustomers}</strong> with unpaid balances
        </span>
      </div>
      <section className="panel">
        <div className="list-toolbar">
          <div className="search-box">
            <Search size={18} />
            <input
              aria-label="Search customers"
              placeholder="Search a customer…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setP(0);
              }}
            />
          </div>
          <select
            aria-label="Customer status"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setP(0);
            }}
          >
            {['All', 'Unpaid', 'Overdue', 'Paid', 'Archived'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <PageStatus busy={page.busy} error={page.error} retry={page.retry} />
        {!page.busy &&
          !page.error &&
          (rows.length ? (
            <div className="customer-list">
              {rows.map((c) => (
                <button key={c.id} onClick={() => select(c.id)}>
                  <span className="avatar">{c.name[0].toUpperCase()}</span>
                  <span className="customer-name">
                    <strong>{c.name}</strong>
                    <span>{c.phone || c.email || 'No contact details'}</span>
                  </span>
                  <Badge
                    tone={
                      c.archived
                        ? 'neutral'
                        : c.overdue > 0
                          ? 'red'
                          : c.outstanding > 0
                            ? 'amber'
                            : 'green'
                    }
                  >
                    {c.archived
                      ? 'Archived'
                      : c.overdue > 0
                        ? 'Overdue'
                        : c.outstanding > 0
                          ? 'Unpaid'
                          : 'Settled'}
                  </Badge>
                  <span className="customer-money">{money(c.outstanding)}</span>
                  <ChevronRight size={18} />
                </button>
              ))}
            </div>
          ) : (
            <Empty
              title="No customers found"
              text="Add a customer to start keeping track of utang."
              action={
                <Button icon={Plus} onClick={() => open('Customer')}>
                  Add customer
                </Button>
              }
            />
          ))}
        <Pagination
          p={page.p}
          setP={setP}
          count={page.data.totalCount}
          busy={page.busy || !!page.error}
        />
      </section>
    </>
  );
}
