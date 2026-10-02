import React from 'react';
import { ChevronRight, Menu, CalendarDays } from 'lucide-react';
import { ThemeToggle } from '../ThemeToggle.jsx';
import { shortDate } from '../../lib/formatters.js';

export function Topbar({ page, today, setMobile }) {
  return (
    <header className="topbar">
      <div>
        <button
          className="mobile-toggle"
          aria-label="Open navigation"
          onClick={() => setMobile(true)}
        >
          <Menu />
        </button>
        <span className="breadcrumb">
          Workspace <ChevronRight size={14} /> <strong>{page}</strong>
        </span>
      </div>
      <div className="topbar-actions">
        <ThemeToggle />
        <span className="header-date">
          <CalendarDays size={16} />
          {shortDate(today)}
        </span>
      </div>
    </header>
  );
}
