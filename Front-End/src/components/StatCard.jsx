import React from 'react';
import { Icon } from './ui.jsx';
import { money } from '../lib/formatters.js';

export function Stat({ label, value, icon, tone, foot }) {
  return (
    <section className="stat-card">
      <div className="stat-top">
        <span>{label}</span>
        <span className={'stat-icon ' + tone}>
          <Icon icon={icon} />
        </span>
      </div>
      <strong>{money(value)}</strong>
      <span className="stat-foot">{foot}</span>
    </section>
  );
}
