export function overviewSelectors(state) {
  const customers = new Map(state.customers.map((item) => [item.id, item]));
  const customer = (id) => customers.get(id);
  const customerBalance = (id) => customer(id)?.outstanding ?? 0;
  const overdue = state.customers.filter((item) => item.overdue > 0);
  const totals = {
    Sale: state.summary.sales,
    Payment: state.summary.received,
    Expense: state.summary.expenses,
  };
  return {
    customer,
    customerBalance,
    overdue,
    outstanding: state.summary.outstanding,
    total: (kind) => totals[kind] ?? 0,
  };
}
