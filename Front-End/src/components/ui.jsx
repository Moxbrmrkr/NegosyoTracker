import React, { useId, useState } from 'react';
import { CalendarDays, Eye, EyeOff, Receipt } from 'lucide-react';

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
export function PasswordInput(props) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="password-input">
      <input {...props} type={visible ? 'text' : 'password'} />
      <button
        type="button"
        className="password-toggle"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-controls={props.id}
        aria-pressed={visible}
        disabled={props.disabled}
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
      </button>
    </span>
  );
}

export function Field({ label, children, ...props }) {
  const generatedId = useId();
  if (!children && props.type === 'password') {
    const id = props.id || generatedId;
    return (
      <div className="field">
        <span>
          <label htmlFor={id}>{label}</label>
        </span>
        <PasswordInput {...props} id={id} />
      </div>
    );
  }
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
