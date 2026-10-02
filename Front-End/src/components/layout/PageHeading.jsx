import React from 'react';
import { Plus } from 'lucide-react';
import { Button } from '../ui.jsx';

export function PageHeading({ page, selected, state, open }) {
  return (
    <div className="page-heading">
      <div>
        <span className="eyebrow">
          {page === 'Dashboard' ? 'LET’S MAKE TODAY COUNT' : 'YOUR BUSINESS RECORDS'}
        </span>
        <h1>
          {selected
            ? selected.name
            : page === 'Dashboard'
              ? `Hello, ${state.business.ownerName.split(' ')[0]}.`
              : page === 'Customers'
                ? 'Customers & utang'
                : page === 'Activity'
                  ? 'Activity history'
                  : page}
        </h1>
        <p>
          {page === 'Dashboard'
            ? 'Here’s how your business is doing today.'
            : selected
              ? 'Every utang and payment, in one place.'
              : page === 'Sales'
                ? 'Product and service sales, paid or unpaid. Money lent is tracked under utang.'
                : page === 'Expenses'
                  ? 'Keep an eye on your everyday spending.'
                  : page === 'Customers'
                    ? 'A clear view of who owes you and what’s due.'
                    : page === 'Reports'
                      ? 'Understand the money coming in and going out.'
                      : page === 'Settings'
                        ? 'Make this workspace feel like your business.'
                        : 'A record of changes made to your business.'}
        </p>
      </div>
      {['Sales', 'Expenses', 'Customers'].includes(page) && (
        <Button
          kind="primary"
          icon={Plus}
          onClick={() =>
            open(
              page === 'Sales'
                ? 'Sale'
                : page === 'Expenses'
                  ? 'Expense'
                  : selected
                    ? 'Payment'
                    : 'Customer',
              { customerId: selected?.id },
            )
          }
        >
          {page === 'Sales'
            ? 'Add sale'
            : page === 'Expenses'
              ? 'Add expense'
              : selected
                ? 'Record payment'
                : 'Add customer'}
        </Button>
      )}
    </div>
  );
}
