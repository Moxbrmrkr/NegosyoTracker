export function summarizeLedger(state) {
  const active = state.entries.filter((e) => !e.voidedAt);
  const customer = (id) => state.customers.find((c) => c.id === id);
  const balance = (d) =>
    Math.round(
      (d.amount -
        state.allocations
          .filter((a) => a.debtId === d.id && active.some((e) => e.id === a.paymentId))
          .reduce((s, a) => s + a.amount, 0)) *
        100,
    ) / 100;
  const debts = active.filter((e) => ['Debt', 'Opening'].includes(e.kind));
  const outstanding = debts.reduce((s, d) => s + balance(d), 0);
  const customerBalance = (id) =>
    debts.filter((d) => d.customerId === id).reduce((s, d) => s + balance(d), 0);
  const overdue = debts.filter((d) => d.dueDate < state.today && balance(d) > 0);
  const today = active.filter((e) => e.date === state.today);
  const total = (kind) => today.filter((e) => e.kind === kind).reduce((s, e) => s + e.amount, 0);

  return { active, customer, balance, debts, outstanding, customerBalance, overdue, total };
}
