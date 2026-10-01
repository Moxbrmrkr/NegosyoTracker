import React from 'react';
import { Receipt } from 'lucide-react';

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

export function Field({ label, children, ...props }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children || <input {...props} />}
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
