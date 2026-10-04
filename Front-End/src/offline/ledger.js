import {
  cleanText,
  textError,
  validateCustomer,
  validateNotes,
  validateVoid,
  requireValid,
} from '../lib/validation.js';
export const todayInManila = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
const fail = (message) => {
  throw new Error(message);
};
export const cents = (value) => Math.round(Number(value) * 100);
const text = (value, limit = 1000) => {
  const result = cleanText(value);
  const error = textError(value, limit, 'Text', false, true);
  if (error) fail(error);
  return result;
};
const amount = (value, zero = false) => {
  if (
    !Number.isFinite(value) ||
    value < (zero ? 0 : 0.01) ||
    value > 999999999 ||
    Math.abs(value * 100 - cents(value)) > 0.00001
  )
    fail('Enter a valid amount with at most two decimal places.');
  return cents(value);
};
export function debts(state, customerId, asOf = state.today, debtId) {
  const activePayments = new Set(
    state.entries
      .filter((e) => e.kind === 'Payment' && !e.voidedAt && e.date <= asOf)
      .map((e) => e.id),
  );
  const allocated = new Map();
  for (const a of state.allocations)
    if (activePayments.has(a.paymentId))
      allocated.set(a.debtId, (allocated.get(a.debtId) || 0) + cents(a.amount));
  return state.entries
    .filter(
      (e) =>
        ['Debt', 'Opening', 'Loan'].includes(e.kind) &&
        !e.voidedAt &&
        e.date <= asOf &&
        (customerId == null || e.customerId === customerId) &&
        (!debtId || e.id === debtId),
    )
    .map((e) => ({
      ...e,
      outstanding: (cents(e.amount) - (allocated.get(e.id) || 0)) / 100,
    }))
    .sort(
      (a, b) =>
        (a.dueDate || '9999').localeCompare(b.dueDate || '9999') ||
        a.date.localeCompare(b.date) ||
        (a.id > 0 && b.id > 0
          ? a.id - b.id
          : a.createdAt.localeCompare(b.createdAt) || b.id - a.id),
    );
}
const customerBody = (data) => ({
  name: text(data.name, 100),
  phone: text(data.phone, 40),
  email: text(data.email, 254),
  notes: text(data.notes),
  archived: !!data.archived,
  emailRemindersEnabled: !!data.emailRemindersEnabled,
});
export function applyCommand(state, command) {
  const data = command.data;
  if (command.kind.startsWith('customer-')) {
    const previous =
      command.kind === 'customer-update'
        ? state.customers.find((c) => c.id === command.entityId)
        : null;
    requireValid(validateCustomer({ ...data, customerNotes: data.notes }, previous));
    const body = customerBody(data);
    if (!body.name) fail('Customer name is required.');
    if (body.emailRemindersEnabled && !body.email)
      fail('Provide an email address before enabling reminders.');
    if (command.kind === 'customer-create')
      state.customers.push({ id: command.localCustomerId, ...body });
    else {
      const existing = state.customers.find((c) => c.id === command.entityId);
      if (!existing) fail('Customer is unavailable.');
      if (body.archived && debts(state, existing.id).some((d) => d.outstanding > 0))
        fail('Settle the balance before archiving.');
      Object.assign(existing, body);
    }
  } else if (command.kind === 'transaction-create') {
    const total = amount(data.amount);
    if (
      !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(data.date) ||
      !Number.isFinite(Date.parse(data.date)) ||
      new Date(data.date).toISOString().slice(0, 10) !== data.date ||
      data.date < '2000-01-01' ||
      data.date > state.today
    )
      fail('Choose a valid transaction date, not in the future.');
    const customer = state.customers.find((c) => c.id === data.customerId && !c.archived);
    if (data.customerId && !customer) fail('Customer is unavailable.');
    const method = () => {
      if (!['Cash', 'GCash', 'Bank transfer', 'Credit card', 'Debit card'].includes(data.method))
        fail('Choose a valid payment method.');
      return data.method;
    };
    const due = () => {
      if (
        !data.dueDate ||
        !Number.isFinite(Date.parse(data.dueDate)) ||
        new Date(data.dueDate).toISOString().slice(0, 10) !== data.dueDate ||
        data.dueDate < data.date
      )
        fail('Due date cannot be before the transaction date.');
      return data.dueDate;
    };
    const add = (kind, value, extra = {}) => {
      const entry = {
        id: command.localEntryIds[kind],
        businessId: state.business.id,
        kind,
        amount: value / 100,
        customerId: customer?.id ?? null,
        date: data.date,
        notes: text(data.notes),
        method: '',
        category: '',
        saleId: null,
        dueDate: null,
        createdAt: command.at,
        voidedAt: null,
        voidReason: '',
        ...extra,
      };
      state.entries.push(entry);
      return entry;
    };
    switch (data.kind) {
      case 'Sale': {
        const paid = amount(data.paidNow, true);
        if (paid > total) fail('Amount paid cannot exceed the sale.');
        if (paid < total && !customer) fail('Choose a customer for an unpaid sale.');
        const sale = add('Sale', total);
        if (paid) add('Payment', paid, { saleId: sale.id, method: method() });
        if (paid < total) add('Debt', total - paid, { saleId: sale.id, dueDate: due() });
        break;
      }
      case 'Opening':
      case 'Loan':
        if (!customer) fail('Choose a customer.');
        if (data.kind === 'Loan' && data.paidNow) fail('Record loan repayments separately.');
        add(data.kind, total, { dueDate: due(), method: data.kind === 'Loan' ? method() : '' });
        break;
      case 'Expense':
        if (!state.business.categories.split(',').includes(data.category))
          fail('Choose a configured expense category.');
        add('Expense', total, { customerId: null, category: data.category, method: method() });
        break;
      case 'Payment': {
        if (!customer) fail('Choose a customer.');
        const eligible = debts(state, customer.id, data.date, data.debtId).filter(
          (d) => d.outstanding > 0,
        );
        if (total > eligible.reduce((sum, d) => sum + cents(d.outstanding), 0))
          fail('Payment exceeds the outstanding balance available on this date.');
        const payment = add('Payment', total, { method: method() });
        let left = total;
        for (const debt of eligible) {
          const part = Math.min(left, cents(debt.outstanding));
          if (part <= 0) continue;
          state.allocations.push({
            id: `${command.key}:${debt.id}`,
            debtId: debt.id,
            paymentId: payment.id,
            amount: part / 100,
          });
          left -= part;
        }
        break;
      }
      default:
        fail('Unknown transaction type.');
    }
  } else {
    const entry = state.entries.find((e) => e.id === command.entityId);
    if (!entry) fail('Transaction is unavailable.');
    if (entry.voidedAt) fail('This transaction is already voided.');
    if (command.kind === 'notes') {
      requireValid(validateNotes(data.notes));
      entry.notes = text(data.notes);
    } else if (command.kind === 'void') {
      requireValid(validateVoid(data.reason));
      const reason = text(data.reason, 500);
      if (reason.length < 3) fail('Provide a reason for voiding.');
      if (entry.kind === 'Debt' || (entry.kind === 'Payment' && entry.saleId))
        fail('Void the original sale.');
      const related =
        entry.kind === 'Sale'
          ? state.entries.filter((e) => e.id === entry.id || e.saleId === entry.id)
          : [entry];
      const debtIds = related
        .filter((e) => ['Debt', 'Opening', 'Loan'].includes(e.kind))
        .map((e) => e.id);
      if (
        state.allocations.some(
          (a) =>
            debtIds.includes(a.debtId) &&
            state.entries.some((p) => p.id === a.paymentId && !p.voidedAt),
        )
      )
        fail('Void subsequent payments before voiding this sale or utang.');
      related.forEach((e) => {
        e.voidedAt = command.at;
        e.voidReason = reason;
      });
    } else fail('Unknown offline action.');
  }
  for (const entry of state.entries) {
    if (
      entry.id === command.entityId ||
      Object.values(command.localEntryIds || {}).includes(entry.id)
    )
      entry._pending = true;
  }
  state.audits.unshift({
    id: command.key,
    action: `Pending ${command.kind.replaceAll('-', ' ')}`,
    targetId:
      command.entityId || command.localCustomerId || Object.values(command.localEntryIds || {})[0],
    at: command.at,
    details: '',
  });
}
export function reportFor(state, from, to) {
  const validDate = (value) =>
    /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value;
  if (
    !validDate(from) ||
    !validDate(to) ||
    to < from ||
    (Date.parse(to) - Date.parse(from)) / 86400000 >= 366
  )
    fail('Choose a valid range of 366 days or fewer.');
  const rows = state.entries.filter((e) => !e.voidedAt && e.date >= from && e.date <= to);
  const sum = (kind, predicate = () => true) =>
    rows.filter((e) => e.kind === kind && predicate(e)).reduce((s, e) => s + cents(e.amount), 0) /
    100;
  const summary = {
    sales: sum('Sale'),
    salesReceived: sum('Payment', (e) => !!e.saleId),
    collections: sum('Payment', (e) => !e.saleId),
    loansGiven: sum('Loan'),
    received: sum('Payment'),
    expenses: sum('Expense'),
  };
  const remaining = debts(state, null, to);
  summary.outstanding = remaining.reduce((s, e) => s + cents(e.outstanding), 0) / 100;
  summary.overdue =
    remaining.filter((e) => e.dueDate < to).reduce((s, e) => s + cents(e.outstanding), 0) / 100;
  summary.netCash =
    (cents(summary.received) - cents(summary.expenses) - cents(summary.loansGiven)) / 100;
  summary.days = [];
  for (let date = from; date <= to;) {
    const entries = rows.filter((e) => e.date === date);
    const dailySum = (kind, test = () => true) =>
      entries.filter((e) => e.kind === kind && test(e)).reduce((s, e) => s + cents(e.amount), 0) /
      100;
    summary.days.push({
      date,
      sales: dailySum('Sale'),
      salesReceived: dailySum('Payment', (e) => !!e.saleId),
      collections: dailySum('Payment', (e) => !e.saleId),
      loansGiven: dailySum('Loan'),
      received: dailySum('Payment'),
      expenses: dailySum('Expense'),
    });
    const next = new Date(date + 'T12:00:00Z');
    next.setUTCDate(next.getUTCDate() + 1);
    date = next.toISOString().slice(0, 10);
  }
  return summary;
}
export function refreshState(state) {
  const remaining = debts(state);
  state.customers.forEach((c) => {
    const owed = remaining.filter((d) => d.customerId === c.id);
    c.outstanding = owed.reduce((sum, d) => sum + cents(d.outstanding), 0) / 100;
    c.overdue =
      owed
        .filter((d) => d.dueDate < state.today)
        .reduce((sum, d) => sum + cents(d.outstanding), 0) / 100;
  });
  state.entries.forEach((e) => {
    if (e.kind !== 'Sale') return;
    e.salePaid =
      state.entries
        .filter((p) => !p.voidedAt && p.kind === 'Payment' && p.saleId === e.id)
        .reduce((s, p) => s + cents(p.amount), 0) / 100;
    e.saleOutstanding =
      remaining.filter((d) => d.saleId === e.id).reduce((s, d) => s + cents(d.outstanding), 0) /
      100;
  });
  state.summary = {
    ...reportFor(state, state.today, state.today),
    activeCustomers: state.customers.filter((c) => !c.archived).length,
    unpaidCustomers: state.customers.filter((c) => c.outstanding > 0).length,
  };
  state.entries.sort(
    (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt) || b.id - a.id,
  );
  state.recentEntries = state.entries.filter((e) => e.kind !== 'Debt' && !e.voidedAt).slice(0, 6);
  return state;
}
export function translate(command, aliases) {
  const copy = structuredClone(command);
  const id = (value) => aliases[value] ?? value;
  copy.entityId = id(copy.entityId);
  for (const field of ['customerId', 'debtId'])
    if (copy.data[field]) copy.data[field] = id(copy.data[field]);
  return copy;
}
export function project(doc) {
  const state = structuredClone(doc.snapshot.state);
  state.today = todayInManila();
  for (const op of doc.queue) {
    if (
      op.received &&
      (op.localCustomerId
        ? state.customers.some((c) => c.id === doc.aliases[op.localCustomerId])
        : op.localEntryIds &&
          Object.values(op.localEntryIds).every((id) =>
            state.entries.some((e) => e.id === doc.aliases[id]),
          ))
    )
      continue;
    // Keep failed changes visible, while retaining invalid dependencies for explicit review.
    const next = structuredClone(state);
    try {
      applyCommand(next, translate(op, doc.aliases));
      Object.assign(state, next);
    } catch {
      /* Sync review retains the original action; never discard it silently. */
    }
  }
  return refreshState(state);
}
export function paginate(items, page = 1, pageSize = 10, activeTotal) {
  return {
    items: items.slice((page - 1) * pageSize, page * pageSize),
    page,
    pageSize,
    totalCount: items.length,
    activeTotal:
      activeTotal ??
      items.filter((e) => !e.voidedAt).reduce((s, e) => s + cents(e.amount || 0), 0) / 100,
    hasMore: page * pageSize < items.length,
  };
}
