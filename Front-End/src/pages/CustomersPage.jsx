import React, { useState } from 'react';
import { Plus, Search, ChevronRight } from 'lucide-react';
import { Button, Empty, Badge } from '../components/ui.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { money } from '../lib/formatters.js';

export function CustomersPage({ state, customerBalance, overdue, select, open }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [p, setP] = useState(0);
  const rows = state.customers.filter(
    (c) =>
      (filter === 'Archived' ? c.archived : !c.archived) &&
      c.name.toLowerCase().includes(query.toLowerCase()) &&
      (filter === 'Unpaid'
        ? customerBalance(c.id) > 0
        : filter === 'Paid'
          ? customerBalance(c.id) === 0
          : filter === 'Overdue'
            ? overdue.some((d) => d.customerId === c.id)
            : true),
  );
  return (
    <>
      <div className="customer-summary">
        <span>
          <strong>{state.customers.filter((c) => !c.archived).length}</strong> customers
        </span>
        <span>
          <strong>{state.customers.filter((c) => customerBalance(c.id) > 0).length}</strong> with
          unpaid balances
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
        {rows.length ? (
          <div className="customer-list">
            {rows.slice(p * 10, p * 10 + 10).map((c) => (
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
                      : overdue.some((d) => d.customerId === c.id)
                        ? 'red'
                        : customerBalance(c.id) > 0
                          ? 'amber'
                          : 'green'
                  }
                >
                  {c.archived
                    ? 'Archived'
                    : overdue.some((d) => d.customerId === c.id)
                      ? 'Overdue'
                      : customerBalance(c.id) > 0
                        ? 'Unpaid'
                        : 'Settled'}
                </Badge>
                <span className="customer-money">{money(customerBalance(c.id))}</span>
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
        )}
        <Pagination p={p} setP={setP} count={rows.length} />
      </section>
    </>
  );
}
