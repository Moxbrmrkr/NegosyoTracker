import React, { useId, useState, useContext, createContext } from 'react';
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

const ValidationContext = createContext(null);
export function ValidatedForm({
  validate,
  onSubmit,
  onAttempt,
  serverErrors = {},
  children,
  ...props
}) {
  const [errors, setErrors] = useState({});
  async function submit(event) {
    event.preventDefault();
    onAttempt?.();
    const next = validate();
    setErrors(next);
    if (Object.keys(next).length) {
      const field = Array.from(event.currentTarget.elements).find((element) => next[element.name]);
      field?.focus?.();
      return;
    }
    await onSubmit(event);
  }
  return (
    <ValidationContext.Provider value={{ ...errors, ...serverErrors }}>
      <form {...props} noValidate onSubmit={submit}>
        {children}
      </form>
    </ValidationContext.Provider>
  );
}
export function FieldError({ name }) {
  const errors = useContext(ValidationContext);
  return errors?.[name] ? (
    <span className="field-error" id={name + '-error'} role="alert">
      {errors[name]}
    </span>
  ) : null;
}
export function Field({ label, children, ...props }) {
  const generatedId = useId();
  const errors = useContext(ValidationContext);
  const id = props.id || generatedId;
  const error = errors?.[props.name];
  const errorId = id + '-error';
  const inputProps = { ...props, id, 'aria-invalid': error ? true : undefined };
  if (error)
    inputProps['aria-describedby'] = [props['aria-describedby'], errorId].filter(Boolean).join(' ');
  if (errors !== null) {
    delete inputProps.maxLength;
    delete inputProps.minLength;
  }
  const content = children ? (
    React.Children.map(children, (child) => {
      if (!React.isValidElement(child) || !['input', 'select', 'textarea'].includes(child.type))
        return child;
      const attributes = { id, name: props.name, 'aria-invalid': error ? true : undefined };
      if (error)
        attributes['aria-describedby'] = [child.props['aria-describedby'], errorId]
          .filter(Boolean)
          .join(' ');
      if (errors !== null) {
        attributes.maxLength = undefined;
        attributes.minLength = undefined;
      }
      return React.cloneElement(child, attributes);
    })
  ) : props.type === 'password' ? (
    <PasswordInput {...inputProps} />
  ) : props.type === 'date' ? (
    <DateInput {...inputProps} />
  ) : (
    <input {...inputProps} />
  );
  return (
    <div className="field">
      <span>
        <label htmlFor={id}>{label}</label>
      </span>
      {content}
      {error && (
        <span className="field-error" id={errorId} role="alert">
          {error}
        </span>
      )}
    </div>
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
