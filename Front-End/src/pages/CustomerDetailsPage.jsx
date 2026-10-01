import React, { useState } from 'react';
import { Settings, Plus, ArrowDownLeft } from 'lucide-react';
import { Button, Empty, Badge } from '../components/ui.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { TransactionList } from '../components/TransactionList.jsx';
import { money, shortDate } from '../lib/formatters.js';

export function CustomerDetail({ customer, state, debts, balance, open, back }) {
  const mine = debts.filter((d) => d.customerId === customer.id);
  const total = mine.reduce((s, d) => s + balance(d), 0);
  return (
    <>
      <button className="text-link back" onClick={back}>
        Back to customers
      </button>
      <div className="customer-detail-grid">
        <section className="panel customer-profile">
          <div className="avatar large">{customer.name[0].toUpperCase()}</div>
          <h2>{customer.name}</h2>
          <p>{customer.phone || 'No phone number'}</p>
          <p>{customer.email || 'No email address'}</p>
          {customer.notes && <p className="profile-notes">{customer.notes}</p>}
          <Badge tone={customer.archived ? 'neutral' : 'green'}>
            {customer.archived ? 'Archived' : 'Active customer'}
          </Badge>
          <Button icon={Settings} onClick={() => open('Customer', { customer })}>
            Edit customer
          </Button>
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h2>Outstanding balance</h2>
            <strong className="balance-large">{money(total)}</strong>
          </div>
          <div className="detail-actions">
            <Button
              icon={Plus}
              disabled={customer.archived}
              onClick={() => open('Utang', { customerId: customer.id })}
            >
              Add utang
            </Button>
            <Button
              kind="primary"
              icon={ArrowDownLeft}
              disabled={customer.archived || total <= 0}
              onClick={() => open('Payment', { customerId: customer.id })}
            >
              Record payment
            </Button>
          </div>
          {mine.length ? (
            <div className="debt-list">
              {mine.map((d) => (
                <div key={d.id}>
                  <div>
                    <strong>{d.kind === 'Opening' ? 'Existing balance' : 'Credit sale'}</strong>
                    <span>Due {shortDate(d.dueDate)}</span>
                  </div>
                  <Badge
                    tone={balance(d) === 0 ? 'green' : d.dueDate < state.today ? 'red' : 'amber'}
                  >
                    {balance(d) === 0 ? 'Paid' : d.dueDate < state.today ? 'Overdue' : 'Upcoming'}
                  </Badge>
                  <strong>{money(balance(d))}</strong>
                  {balance(d) > 0 && !customer.archived && (
                    <button
                      className="text-link"
                      onClick={() =>
                        open('Payment', {
                          customerId: customer.id,
                          debtId: d.id,
                        })
                      }
                    >
                      Pay
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <Empty
              title="No utang recorded"
              text="Credit sales and existing balances will appear here."
            />
          )}
        </section>
      </div>
      <section className="panel">
        <div className="panel-heading">
          <h2>Transaction history</h2>
        </div>
        <CustomerHistory
          entries={state.entries.filter((e) => e.customerId === customer.id && e.kind !== 'Debt')}
          customer={() => customer}
          open={open}
        />
      </section>
    </>
  );
}

export function CustomerHistory({ entries, customer, open }) {
  const [p, setP] = useState(0);
  return (
    <>
      <TransactionList
        entries={entries.slice(p * 10, p * 10 + 10)}
        customer={customer}
        open={open}
      />
      <Pagination p={p} setP={setP} count={entries.length} />
    </>
  );
}
