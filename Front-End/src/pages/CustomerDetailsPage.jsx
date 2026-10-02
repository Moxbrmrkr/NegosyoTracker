import React from 'react';
import { Settings, Plus, ArrowDownLeft } from 'lucide-react';
import { Button, Empty, Badge } from '../components/ui.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { TransactionsPage } from './TransactionsPage.jsx';
import { PageStatus } from '../components/PageStatus.jsx';
import { usePagedData } from '../hooks/usePagedData.js';
import { getCustomerDebtPage } from '../services/api/customerApi.js';
import { money, shortDate } from '../lib/formatters.js';

export function CustomerDetail({ customer, state, open, back }) {
  const page = usePagedData(
    (number) => getCustomerDebtPage(customer.id, number, 10),
    [customer.id, state],
  );
  const mine = page.data.items;
  const total = customer.outstanding;
  const balance = (debt) => debt.outstanding;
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
          <PageStatus busy={page.busy} error={page.error} retry={page.retry} />
          {!page.busy &&
            !page.error &&
            (mine.length ? (
              <div className="debt-list">
                {mine.map((d) => (
                  <div key={d.id}>
                    <div>
                      <strong>
                        {d.kind === 'Opening'
                          ? 'Existing balance'
                          : d.kind === 'Loan'
                            ? 'Money lent'
                            : 'Products / services on credit'}
                      </strong>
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
                        aria-label={`Pay this balance of ${money(balance(d))}, due ${shortDate(d.dueDate)}`}
                        onClick={() =>
                          open('Payment', {
                            customerId: customer.id,
                            debtId: d.id,
                          })
                        }
                      >
                        Pay this balance
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <Empty
                title="No utang recorded"
                text="Unpaid products, money lent and existing balances will appear here."
              />
            ))}
          <Pagination
            p={page.p}
            setP={page.setP}
            count={page.data.totalCount}
            busy={page.busy || !!page.error}
          />
        </section>
      </div>
      <section className="panel">
        <div className="panel-heading">
          <h2>Transaction history</h2>
        </div>
        <TransactionsPage
          type="History"
          embedded
          customerId={customer.id}
          refreshKey={state}
          customer={() => customer}
          open={open}
        />
      </section>
    </>
  );
}
