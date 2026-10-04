// Pure rules shared by submit validation and offline writes. Never alter passwords.
export const cleanText = (value) =>
  String(value ?? '')
    .normalize('NFC')
    .trim();
const controls = /[\p{Cc}\p{Cf}\p{Cs}]/u;
const textControls = /[\p{Cc}\p{Cf}\p{Cs}]/u;
export function textError(value, limit, label, required = false, multiline = false) {
  const raw = String(value ?? '');
  const text = cleanText(raw);
  if (required && !text) return `${label} is required.`;
  if (text.length > limit) return `${label} must be ${limit} characters or fewer.`;
  if (textControls.test(multiline ? raw.replace(/[\r\n\t]/g, '') : raw))
    return `${label} contains unsupported hidden or control characters.`;
  return '';
}
export function nameError(value, business = false) {
  const label = business ? 'Business name' : 'Name';
  const basic = textError(value, 100, label, true);
  if (basic) return basic;
  const text = cleanText(value);
  const allowed = business ? /^[\p{L}\p{M}\p{N} .,'’&()/#:+%$₱!–—-]+$/u : /^[\p{L}\p{M} .'’–—-]+$/u;
  if (!allowed.test(text) || !/\p{L}/u.test(text))
    return business
      ? 'Use letters, numbers and ordinary business punctuation.'
      : 'Use letters, spaces, apostrophes, hyphens or periods; no numbers or other symbols.';
  return '';
}
export function emailError(value, required = true) {
  const basic = textError(value, 254, 'Email address', required);
  if (basic) return basic;
  const text = cleanText(value);
  if (!text) return '';
  const pieces = text.split('@');
  if (pieces.length !== 2) return 'Enter a valid email address.';
  const [local, domain] = pieces;
  const labels = domain.split('.');
  if (
    local.length > 64 ||
    !/^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(local) ||
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..') ||
    labels.length < 2 ||
    labels.some((label) => !/^[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?$/u.test(label))
  )
    return 'Enter a valid email address, such as name@example.com.';
  return '';
}
export function phoneError(value) {
  const basic = textError(value, 40, 'Phone number');
  if (basic) return basic;
  const text = cleanText(value);
  if (!text) return '';
  const digits = text.replace(/[^0-9]/g, '');
  let depth = 0;
  for (const c of text) {
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (depth < 0 || depth > 1) return 'Enter a valid phone number.';
  }
  return /^\+?[0-9 ()-]+$/.test(text) && digits.length >= 7 && digits.length <= 15 && depth === 0
    ? ''
    : 'Use 7–15 digits, with an optional leading +, spaces, hyphens or parentheses.';
}
export function passwordError(value, fresh = true) {
  const text = String(value ?? '');
  if (!text) return 'Password is required.';
  if (!fresh) return '';
  if (controls.test(text)) return 'Password contains unsupported hidden or control characters.';
  if (
    text.length < 10 ||
    text.length > 128 ||
    !/[A-Z]/.test(text) ||
    !/[a-z]/.test(text) ||
    !/[0-9]/.test(text) ||
    !/[^A-Za-z0-9]/.test(text)
  )
    return 'Use 10–128 characters, including uppercase, lowercase, a number and a symbol.';
  return '';
}
export function categoriesError(value) {
  const basic = textError(value, 256, 'Expense categories', true);
  if (basic) return basic;
  return cleanText(value)
    .split(',')
    .some((category) => !cleanText(category) || cleanText(category).length > 80)
    ? 'Each category must contain 1–80 characters; separate categories with commas.'
    : '';
}
export function moneyError(value, zero = false) {
  const text = String(value ?? '');
  const number = Number(text);
  if (
    !/^[0-9]+(?:\.[0-9]{1,2})?$/.test(text) ||
    !Number.isFinite(number) ||
    number < (zero ? 0 : 0.01) ||
    number > 999999999
  )
    return `Enter an amount from ${zero ? '0' : '0.01'} to 999,999,999, with at most two decimal places.`;
  return '';
}
export const validDate = (value) =>
  /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value || '') &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;
export const dateError = (value, today) =>
  !validDate(value) || value < '2000-01-01' || value > today
    ? 'Choose a valid date between January 1, 2000 and today.'
    : '';
const collect = (fields) =>
  Object.fromEntries(Object.entries(fields).filter(([, message]) => message));
export function validateCustomer(form, existing) {
  const changed = (key) => !existing || cleanText(form[key]) !== cleanText(existing[key]);
  return collect({
    name: changed('name') ? nameError(form.name) : '',
    phone: changed('phone') ? phoneError(form.phone) : '',
    email:
      changed('email') || (form.emailRemindersEnabled && !existing?.emailRemindersEnabled)
        ? emailError(form.email, !!form.emailRemindersEnabled)
        : '',
    customerNotes: textError(form.customerNotes, 1000, 'Notes', false, true),
    archived:
      form.archived && existing?.outstanding > 0
        ? 'Settle the balance before archiving this customer.'
        : '',
  });
}
export const validateAuth = (form, mode) =>
  collect({
    email: emailError(form.email),
    password: ['forgot', 'verify'].includes(mode)
      ? ''
      : passwordError(form.password, mode !== 'login'),
    ownerName: mode === 'register' ? nameError(form.ownerName) : '',
    businessName: mode === 'register' ? nameError(form.businessName, true) : '',
  });
export const validateBusiness = (form, existing) =>
  collect({
    name: cleanText(form.name) !== cleanText(existing?.name) ? nameError(form.name, true) : '',
    ownerName:
      cleanText(form.ownerName) !== cleanText(existing?.ownerName) ? nameError(form.ownerName) : '',
    categories: categoriesError(form.categories),
  });
export const validatePasswords = (form) =>
  collect({
    currentPassword: passwordError(form.currentPassword, false),
    newPassword: passwordError(form.newPassword),
  });
export const validateNotes = (notes) =>
  collect({ notes: textError(notes, 1000, 'Notes', false, true) });
export function validateVoid(reason) {
  const basic = textError(reason, 500, 'Reason', true, true);
  return collect({
    reason:
      basic || (cleanText(reason).length < 3 ? 'Provide a reason of at least 3 characters.' : ''),
  });
}
export function validateTransaction(form, kind, type, state, available) {
  const paid = kind === 'Utang' ? 0 : Number(form.paidNow);
  const needsCustomer = type !== 'Expense' && (type !== 'Sale' || paid < Number(form.amount));
  const needsDue =
    ['Opening', 'Loan'].includes(type) || (type === 'Sale' && paid < Number(form.amount));
  const needsMethod =
    ['Expense', 'Payment', 'Loan'].includes(type) || (type === 'Sale' && paid > 0);
  const errors = {
    amount: moneyError(form.amount),
    date: dateError(form.date, state.today),
    paidNow:
      kind === 'Sale'
        ? moneyError(form.paidNow, true) ||
          (paid > Number(form.amount) ? 'Amount paid cannot exceed the sale amount.' : '')
        : '',
    customerId:
      needsCustomer && !form.customerId
        ? 'Choose a customer.'
        : form.customerId && !state.customers.some((c) => c.id === form.customerId && !c.archived)
          ? 'Choose an active customer.'
          : '',
    dueDate:
      needsDue && (!validDate(form.dueDate) || form.dueDate < form.date)
        ? 'Choose a due date on or after the transaction date.'
        : '',
    method:
      needsMethod &&
      !['Cash', 'GCash', 'Bank transfer', 'Credit card', 'Debit card'].includes(form.method)
        ? 'Choose a valid payment method.'
        : '',
    category:
      type === 'Expense' && !state.business.categories.split(',').includes(form.category)
        ? 'Choose a configured category.'
        : '',
    notes: textError(form.notes, 1000, 'Notes', false, true),
    kind: !['Sale', 'Expense', 'Payment', 'Loan', 'Opening'].includes(type)
      ? 'Choose a valid transaction type.'
      : '',
  };
  if (type === 'Payment' && !errors.amount && Number(form.amount) > available)
    errors.amount = 'Payment exceeds the outstanding balance available on this date.';
  return collect(errors);
}
export function validateRange(from, to, today) {
  return collect({
    from: dateError(from, today),
    to:
      dateError(to, today) ||
      (to < from
        ? 'End date cannot precede the start date.'
        : (Date.parse(to) - Date.parse(from)) / 86400000 >= 366
          ? 'Choose a range of 366 days or fewer.'
          : ''),
  });
}
export const validateSearch = (value) =>
  collect({ keyword: textError(value, 100, 'Search', false) });
export function requireValid(errors) {
  if (Object.keys(errors).length)
    throw Object.assign(new Error(Object.values(errors)[0]), { fields: errors });
}
