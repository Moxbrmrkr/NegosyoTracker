import React from 'react';
import { Settings, History, LogOut, Store } from 'lucide-react';
import { Icon } from '../ui.jsx';

import { LayoutDashboard, ShoppingBag, Wallet, Users, ChartNoAxesCombined } from 'lucide-react';

export function Sidebar({
  state,
  mobile,
  page,
  outstanding,
  customerBalance,
  changePage,
  onSignOut,
}) {
  const nav = [
    ['Dashboard', LayoutDashboard],
    ['Sales', ShoppingBag],
    ['Expenses', Wallet],
    ['Customers', Users],
    ['Reports', ChartNoAxesCombined],
  ];
  return (
    <aside className={'sidebar ' + (mobile ? 'mobile-open' : '')}>
      <div className="brand">
        <span className="brand-mark">N</span>
        <div>
          Negosyo<span>Tracker</span>
        </div>
      </div>
      <div className="business-switch">
        <div className="business-icon">
          <Store size={20} />
        </div>
        <div>
          <strong>{state.business.name}</strong>
          <small>Owner workspace</small>
        </div>
      </div>
      <div className="nav-caption">WORKSPACE</div>
      <nav>
        {nav.map(([name, I]) => (
          <button
            key={name}
            className={page === name ? 'active' : ''}
            onClick={() => changePage(name)}
          >
            <Icon icon={I} />
            {name}
            {name === 'Customers' && outstanding > 0 && (
              <span className="nav-count">
                {state.customers.filter((c) => customerBalance(c.id) > 0).length}
              </span>
            )}
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <nav>
          <button
            className={page === 'Activity' ? 'active' : ''}
            onClick={() => changePage('Activity')}
          >
            <Icon icon={History} /> Activity history
          </button>
          <button
            className={page === 'Settings' ? 'active' : ''}
            onClick={() => changePage('Settings')}
          >
            <Icon icon={Settings} /> Settings
          </button>
        </nav>
        <div className="owner">
          <div className="avatar">{state.business.ownerName.slice(0, 1).toUpperCase()}</div>
          <div>
            <strong>{state.business.ownerName}</strong>
            <small>Business owner</small>
          </div>
          <button aria-label="Sign out" onClick={onSignOut}>
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </aside>
  );
}
