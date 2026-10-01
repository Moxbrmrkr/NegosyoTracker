import React from 'react';
import {
  LayoutDashboard,
  ShoppingBag,
  Users,
  ChartNoAxesCombined,
  MoreHorizontal,
} from 'lucide-react';

export function BottomNavigation({ page, changePage, setMobile }) {
  return (
    <nav className="bottom-nav">
      {[
        ['Dashboard', LayoutDashboard, 'Home'],
        ['Sales', ShoppingBag, 'Sales'],
        ['Customers', Users, 'Utang'],
        ['Reports', ChartNoAxesCombined, 'Reports'],
      ].map(([p, I, label]) => (
        <button key={p} className={page === p ? 'active' : ''} onClick={() => changePage(p)}>
          <I size={21} />
          {label}
        </button>
      ))}
      <button onClick={() => setMobile(true)}>
        <MoreHorizontal size={21} />
        More
      </button>
    </nav>
  );
}
