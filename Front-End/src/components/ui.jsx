import React from 'react';
import { CalendarDays, Receipt } from 'lucide-react';

export function Icon({ icon: I, ...props }) {
  return <I size={20} strokeWidth={1.8} {...props} />;
}

export function Button({ children, icon, kind = '', ...props }) {
  return (
    <button className={'button ' + kind} {...props}>
      {icon && <Icon icon={icon} />} {children}
    </button>
  );
}

export function DateInput({ value = '', placeholder = 'Select date', ...props }) {
  const display = value
    ? new Intl.DateTimeFormat(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(new Date(value + 'T00:00:00'))
    : placeholder;
  return (
    <span className="date-input">
      <input {...props} type="date" value={value} />
      <span className={'date-input-text' + (value ? '' : ' is-empty')} aria-hidden="true">
        {display}
      </span>
      <CalendarDays size={18} aria-hidden="true" />
    </span>
  );
}
export function Field({ label, children, ...props }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children || (props.type === 'date' ? <DateInput {...props} /> : <input {...props} />)}
    </label>
  );
}

export function Empty({ title = 'Nothing here yet', text, action }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Receipt size={30} />
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}

export function Badge({ children, tone = '' }) {
  return <span className={'badge ' + tone}>{children}</span>;
}
