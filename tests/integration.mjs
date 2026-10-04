import assert from "node:assert/strict";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
const origin = process.env.TEST_ORIGIN || "http://127.0.0.1:5087";
const mailDir = process.env.TEST_MAIL_DIR || resolve(import.meta.dirname, "../Back-End/Negosyo.API/dev-mail");
let checks = 0;
function check(value, message) {
  assert.ok(value, message);
  checks++;
  console.log("PASS " + message);
}
class Client {
  cookies = new Map();
  csrf = "";
  async call(path, body, method = "POST", key, expected = 200) {
    if (body !== undefined && !this.csrf)
      this.csrf = (await this.call("/csrf")).token;
    const r = await fetch(origin + "/api" + path, {
      method: body === undefined ? "GET" : method,
      headers: {
        Cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "),
        ...(body === undefined
          ? {}
          : { "Content-Type": "application/json", "X-CSRF-TOKEN": this.csrf }),
        ...(key ? { "Idempotency-Key": key } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const cookie of r.headers.getSetCookie()) {
      const [first] = cookie.split(";");
      const i = first.indexOf("=");
      this.cookies.set(first.slice(0, i), first.slice(i + 1));
    }
    const text = await r.text();
    const result = text ? JSON.parse(text) : null;
    assert.ok(
      (Array.isArray(expected) ? expected : [expected]).includes(r.status),
      `${path}: ${r.status} ${text}`,
    );
    return Array.isArray(expected)
      ? { status: r.status, data: result }
      : result;
  }
  tx(body, key = randomUUID(), expected = 200) {
    return this.call("/transactions", body, "POST", key, expected);
  }
}
async function link(email, action) {
  for (const name of (await readdir(mailDir)).reverse()) {
    const t = await readFile(resolve(mailDir, name), "utf8");
    if (t.includes("To: " + email) && t.includes("action=" + action)) {
      const u = new URL(t.split("\n").find((x) => x.startsWith("http")));
      return { email, token: u.searchParams.get("token") };
    }
  }
  throw Error("Development email not found");
}
async function owner(name) {
  const c = new Client();
  const email = `qa-${randomUUID()}@example.test`;
  const password = "Local-Preview!2026";
  await c.call("/auth/register", {
    email,
    password,
    businessName: name,
    ownerName: "Juan",
  });
  await c.call("/auth/login", { email, password }, "POST", null, 401);
  await c.call("/auth/verify", await link(email, "verify"));
  await c.call("/auth/login", { email, password });
  c.csrf = "";
  return { c, email, password };
}
const one = await owner("Luna’s Sari-Sari Store");
const two = await owner("Isolated test business");
const c = one.c;
const other = two.c;
const initial = await c.call("/state");
check(Number.isSafeInteger(initial.business.id) && initial.business.id > 0, "business IDs are positive integers");
const today = initial.today;
const yesterday = new Date(today + "T12:00:00Z");
yesterday.setUTCDate(yesterday.getUTCDate() - 1);
const prior = yesterday.toISOString().slice(0, 10);
const customer = (
  await c.call("/customers", {
    name: "Maria Santos",
    phone: "",
    email: "",
    notes: "Sample customer",
  })
).id;
check(Number.isSafeInteger(customer) && customer > 0, "customer creation returns a generated integer ID");
const beforeInvalidSale = await c.call("/state");
await c.call("/transactions?page=0&pageSize=50", undefined, "GET", null, 400);
await c.call("/transactions?page=1&pageSize=101", undefined, "GET", null, 400);
await c.call("/reports?from=2000-01-01&to=" + today, undefined, "GET", null, 400);
await c.call("/export?from=2000-01-01&to=" + today, undefined, "GET", null, 400);
check(true, "invalid pagination and oversized report/export ranges are rejected");
const retryKey = randomUUID();
await c.tx({ kind: "Sale", amount: 20, paidNow: 0, date: today, customerId: customer, dueDate: "1999-01-01", method: "Cash" }, retryKey, 400);
const afterInvalidSale = await c.call("/state");
check(afterInvalidSale.entries.length === beforeInvalidSale.entries.length && afterInvalidSale.audits.length === beforeInvalidSale.audits.length, "failed credit sale rolls back generated records and audit entries");
const body = {
  kind: "Sale",
  amount: 1000,
  date: today,
  customerId: customer,
  dueDate: today,
  paidNow: 400,
  method: "Cash",
  notes: "Groceries",
};
const key = randomUUID();
await c.tx(body, key);
await c.tx(body, key);
let s = await c.call("/state");
check(
  s.entries.filter((x) => x.kind === "Sale").length === 1,
  "duplicate submission creates one sale",
);
await c.tx({ ...body, amount: 1100 }, key, 409);
check(true, "reused submission key rejects changed payload");
let report = await c.call(`/reports?from=${today}&to=${today}`);
check(
  report.sales === 1000 &&
    report.received === 400 &&
    report.outstanding === 600,
  "partial sale keeps sales, receipts, and debt separate",
);
await c.tx({
  kind: "Opening",
  amount: 500,
  date: prior,
  customerId: customer,
  dueDate: prior,
  notes: "Existing balance",
});
report = await c.call(`/reports?from=${today}&to=${today}`);
check(
  report.sales === 1000 && report.outstanding === 1100,
  "opening balance does not inflate sales",
);
await c.tx({
  kind: "Payment",
  amount: 300,
  date: today,
  customerId: customer,
  method: "GCash",
});
s = await c.call("/state");
const oldDebt = s.entries.find((x) => x.kind === "Opening");
const collection = s.entries.find((x) => x.kind === "Payment" && !x.saleId);
check(
  s.allocations.some(
    (x) =>
      x.paymentId === collection.id &&
      x.debtId === oldDebt.id &&
      x.amount === 300,
  ),
  "collections allocate to oldest due debt",
);
report = await c.call(`/reports?from=${today}&to=${today}`);
check(
  report.sales === 1000 &&
    report.received === 700 &&
    report.outstanding === 800,
  "collection does not add another sale",
);
await c.tx(
  {
    kind: "Payment",
    amount: 801,
    date: today,
    customerId: customer,
    method: "Cash",
  },
  randomUUID(),
  400,
);
check(true, "overpayments rejected");
await c.call(
  "/transactions/" + oldDebt.id + "/void",
  { reason: "Incorrect opening balance" },
  "POST",
  null,
  400,
);
check(true, "debt with later collection cannot be voided");
await c.call("/transactions/" + collection.id + "/void", {
  reason: "Incorrect payment",
});
report = await c.call(`/reports?from=${today}&to=${today}`);
check(
  report.received === 400 && report.outstanding === 1100,
  "voided payment restores balance",
);
const sale = s.entries.find((x) => x.kind === "Sale");
await c.call("/transactions/" + sale.id + "/void", {
  reason: "Incorrect credit sale",
});
report = await c.call(`/reports?from=${today}&to=${today}`);
check(
  report.sales === 0 && report.received === 0 && report.outstanding === 500,
  "void sale reverses its receipt and generated debt",
);
await other.call(
  "/customers/" + customer,
  { name: "Tampered" },
  "PUT",
  null,
  404,
);
await other.tx(
  {
    kind: "Payment",
    amount: 1,
    date: today,
    customerId: customer,
    method: "Cash",
  },
  randomUUID(),
  400,
);
await other.call(
  "/transactions/" + oldDebt.id + "/void",
  { reason: "Cross-business attempt" },
  "POST",
  null,
  404,
);
check(true, "cross-business customer and transaction access denied");
check(
  (await other.call("/state")).entries.length === 0,
  "other business state is isolated",
);
await c.call(
  "/transactions/" + oldDebt.id + "/notes",
  { notes: "Corrected opening balance note" },
  "PUT",
);
await other.call(
  "/transactions/" + oldDebt.id + "/notes",
  { notes: "Cross-business attempt" },
  "PUT",
  null,
  404,
);
check(
  (await c.call("/state")).audits.some(
    (a) => a.action === "Edited transaction notes" && a.targetId === oldDebt.id,
  ),
  "note edits preserve audit history and ownership checks",
);
const concurrent = await Promise.allSettled([
  c.tx(
    {
      kind: "Payment",
      amount: 400,
      date: today,
      customerId: customer,
      method: "Cash",
    },
    randomUUID(),
    [200, 400],
  ),
  c.tx(
    {
      kind: "Payment",
      amount: 400,
      date: today,
      customerId: customer,
      method: "Cash",
    },
    randomUUID(),
    [200, 400],
  ),
]);
check(
  concurrent.every((r) => r.status === "fulfilled") &&
    concurrent
      .map((r) => r.value.status)
      .sort()
      .join(",") === "200,400",
  "concurrent payments cannot overdraw a debt",
);
await c.call(
  "/customers/" + customer,
  { name: "Maria Santos", archived: true },
  "PUT",
  null,
  400,
);
check(true, "customer with unpaid balance cannot be archived");
await c.tx(
  {
    kind: "Expense",
    amount: 1.001,
    date: today,
    category: "Other",
    method: "Cash",
  },
  randomUUID(),
  400,
);
await c.tx(
  {
    kind: "Expense",
    amount: 20,
    date: today,
    category: "Invalid",
    method: "Cash",
  },
  randomUUID(),
  400,
);
check(true, "invalid precision and categories rejected");
await c.tx({
  kind: "Expense",
  amount: 40,
  date: today,
  category: "Other",
  method: "Cash",
  notes: '=HYPERLINK("https://example.test")',
});
const csv = await fetch(origin + `/api/export?from=${today}&to=${today}`, {
  headers: { Cookie: [...c.cookies].map(([k, v]) => `${k}=${v}`).join("; ") },
}).then((r) => r.text());
const firstPage = await c.call("/transactions?page=1&pageSize=2");
const secondPage = await c.call("/transactions?page=2&pageSize=2");
const otherPage = await other.call("/transactions?page=1&pageSize=100");
check(firstPage.items.length === 2 && firstPage.hasMore && firstPage.pageSize === 2 &&
  secondPage.items.every(item => !firstPage.items.some(first => first.id === item.id)) &&
  otherPage.items.every(item => item.businessId !== initial.business.id),
  "transaction pagination is bounded, stable, and business-scoped");
check(csv.includes("'=HYPERLINK"), "CSV export neutralizes formula injection");
const noAuth = await fetch(origin + "/api/state");
check(noAuth.status === 401, "unauthenticated business requests rejected");
const noCsrf = await fetch(origin + "/api/customers", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Cookie: [...c.cookies].map(([k, v]) => `${k}=${v}`).join("; "),
  },
  body: JSON.stringify({ name: "Blocked" }),
});
check(noCsrf.status === 400, "missing CSRF token rejected");
const recovery = new Client();
await recovery.call("/auth/forgot", { email: two.email });
const reset = await link(two.email, "reset");
await recovery.call("/auth/reset", { ...reset, password: "Changed-Only!2026" });
await other.call("/state", undefined, "GET", null, 401);
check(true, "password reset invalidates existing sessions");
await recovery.call(
  "/auth/reset",
  { ...reset, password: "Changed-Again!2026" },
  "POST",
  null,
  400,
);
check(true, "password reset token cannot be replayed");
// Restore a useful sample business after the correction checks.
await c.tx({
  ...body,
  amount: 2350,
  paidNow: 1250,
  notes: "Today’s grocery sales",
});
await c.tx({
  kind: "Sale",
  amount: 1800,
  paidNow: 1800,
  date: today,
  method: "GCash",
  notes: "Walk-in sales",
});
await c.tx({
  kind: "Expense",
  amount: 650,
  date: today,
  category: "Supplies",
  method: "Cash",
  notes: "Store supplies",
});
const pedro = (
  await c.call("/customers", {
    name: "Pedro Cruz",
    phone: "",
    email: "",
    notes: "Sample customer",
  })
).id;
await c.tx({
  kind: "Opening",
  amount: 850,
  date: prior,
  customerId: pedro,
  dueDate: prior,
  notes: "Earlier grocery balance",
});
await c.call("/customers", {
  name: "Ana Reyes",
  phone: "",
  email: "",
  notes: "Sample customer",
});
// Compare SQL summaries with an independently calculated complete fixture ledger.
async function verifyOverview(client) {
  const snapshot = await client.call('/state');
  const overview = await client.call('/overview');
  const active = snapshot.entries.filter(entry => !entry.voidedAt);
  const cents = value => Math.round(value * 100);
  const activeIds = new Set(active.map(entry => entry.id));
  const balance = debt => cents(debt.amount) - snapshot.allocations
    .filter(item => item.debtId === debt.id && activeIds.has(item.paymentId))
    .reduce((sum, item) => sum + cents(item.amount), 0);
  const debts = active.filter(entry => ['Debt', 'Opening', 'Loan'].includes(entry.kind));
  assert.equal(cents(overview.summary.outstanding), debts.reduce((sum, debt) => sum + balance(debt), 0));
  assert.equal(cents(overview.summary.overdue), debts.filter(debt => debt.dueDate < today)
    .reduce((sum, debt) => sum + balance(debt), 0));
  for (const [kind, field] of [['Sale', 'sales'], ['Payment', 'received'], ['Expense', 'expenses'], ['Loan', 'loansGiven']])
    assert.equal(cents(overview.summary[field]), active.filter(entry => entry.kind === kind && entry.date === today)
      .reduce((sum, entry) => sum + cents(entry.amount), 0));
  assert.equal(cents(overview.summary.salesReceived), active.filter(entry => entry.kind === 'Payment' && entry.saleId && entry.date === today)
    .reduce((sum, entry) => sum + cents(entry.amount), 0));
  assert.equal(cents(overview.summary.collections), active.filter(entry => entry.kind === 'Payment' && !entry.saleId && entry.date === today)
    .reduce((sum, entry) => sum + cents(entry.amount), 0));
  for (const customer of overview.customers)
    assert.equal(cents(customer.outstanding), debts.filter(debt => debt.customerId === customer.id)
      .reduce((sum, debt) => sum + balance(debt), 0));
  assert.ok(!('entries' in overview) && !('allocations' in overview) && !('audits' in overview));
  assert.ok(overview.recentEntries.length <= 6);
  return overview;
}
await verifyOverview(c);
check(true, 'compact SQL overview matches the full ledger after payments, voids and corrections');
const historical = await c.call(`/reports?from=${prior}&to=${prior}`);
const historySnapshot = await c.call('/state');
const historicalActive = historySnapshot.entries.filter(entry => !entry.voidedAt && entry.date <= prior);
const historicalIds = new Set(historicalActive.map(entry => entry.id));
const historicalDebts = historicalActive.filter(entry => ['Debt', 'Opening'].includes(entry.kind));
const historicalOutstanding = historicalDebts.reduce((sum, debt) => sum + Math.round(debt.amount * 100) -
  historySnapshot.allocations.filter(item => item.debtId === debt.id && historicalIds.has(item.paymentId))
    .reduce((paid, item) => paid + Math.round(item.amount * 100), 0), 0);
check(Math.round(historical.outstanding * 100) === historicalOutstanding,
  'historical SQL report excludes later payments and later debts');
for (let index = 0; index < 12; index++) await c.tx({ kind: 'Sale', amount: 0.1, paidNow: 0.1,
  date: today, method: 'Cash', notes: 'Paging fixture exact cents' });
const filteredFirst = await c.call('/transactions?page=1&pageSize=10&kind=Sale&status=Active&keyword=Paging%20fixture');
const filteredLast = await c.call('/transactions?page=2&pageSize=10&kind=Sale&status=Active&keyword=Paging%20fixture');
check(filteredFirst.totalCount === 12 && filteredFirst.items.length === 10 && filteredLast.items.length === 2 &&
  filteredFirst.activeTotal === 1.2 && filteredLast.activeTotal === 1.2,
  'filtered transaction totals and counts cover every page with exact cents');
check(filteredLast.items.every(entry => !filteredFirst.items.some(first => first.id === entry.id)),
  'filtered transaction pages do not repeat records');
const beforeCorrection = filteredFirst.items[0];
await c.call(`/transactions/${beforeCorrection.id}/void`, { reason: 'Pagination correction test' });
const afterCorrection = await c.call('/transactions?kind=Sale&status=Active&keyword=Paging%20fixture');
check(afterCorrection.totalCount === 11 && afterCorrection.activeTotal === 1.1,
  'voiding updates the complete filtered total and record count');
const details = await c.call(`/transactions/${filteredFirst.items[1].id}`);
check(details.salePaid === 0.1, 'transaction details retrieve linked sale payments without a ledger download');
await other.call(`/transactions/${filteredFirst.items[1].id}`, undefined, 'GET', null, 401);
await recovery.call('/auth/login', { email: two.email, password: 'Changed-Only!2026' });
recovery.csrf = '';
await recovery.call(`/transactions/${filteredFirst.items[1].id}`, undefined, 'GET', null, 404);
await recovery.call(`/customers/${pedro}/debts`, undefined, 'GET', null, 404);
check(true, 'transaction details and customer balances reject cross-business IDs');
const debtCustomer = (await recovery.call('/customers', { name: 'Cent balance fixture', phone: '', email: '', notes: '' })).id;
for (let index = 0; index < 11; index++) await recovery.tx({ kind: 'Opening', amount: 0.01,
  customerId: debtCustomer, date: prior, dueDate: prior, notes: 'Paged debt fixture' });
const debtFirst = await recovery.call(`/customers/${debtCustomer}/debts?page=1&pageSize=10&status=Unpaid`);
const debtLast = await recovery.call(`/customers/${debtCustomer}/debts?page=2&pageSize=10&status=Unpaid`);
check(debtFirst.totalCount === 11 && debtFirst.items.length === 10 && debtLast.items.length === 1 &&
  debtFirst.activeTotal === 0.11 && debtLast.activeTotal === 0.11,
  'available payment balance includes debts beyond the current page');
const selectedDebt = debtLast.items[0];
const selectedBalance = await recovery.call(`/customers/${debtCustomer}/debts?status=Unpaid&debtId=${selectedDebt.id}`);
check(selectedBalance.activeTotal === 0.01 && selectedBalance.totalCount === 1,
  'selected-debt payment balance is scoped to that debt');
await recovery.tx({ kind: 'Payment', amount: 0.11, customerId: debtCustomer, date: today, method: 'Cash' });
const settled = await recovery.call(`/customers/${debtCustomer}/debts?status=Unpaid`);
check(settled.totalCount === 0 && settled.activeTotal === 0,
  'collection across multiple debt pages settles the complete balance');
const unpaidCustomers = await c.call('/customers?status=Unpaid&pageSize=1');
check(unpaidCustomers.items.length <= 1 && unpaidCustomers.items.every(customer => customer.outstanding > 0),
  'customer status filtering and balances are calculated on the server');
const customerHistory = await c.call(`/transactions?customerId=${pedro}&excludeDebt=true&pageSize=1`);
check(customerHistory.items.length <= 1 && customerHistory.items.every(entry => entry.customerId === pedro && entry.kind !== 'Debt'),
  'customer transaction history is paginated and business-scoped');
const auditFirst = await c.call('/audits?page=1&pageSize=10');
const auditNext = await c.call('/audits?page=2&pageSize=10');
check(auditFirst.totalCount > 10 && auditFirst.items.length === 10 &&
  auditNext.items.every(item => !auditFirst.items.some(first => first.id === item.id)),
  'activity history has stable server pages and complete record counts');
for (const path of ['/transactions?status=Invalid', '/transactions?kind=Invalid', '/customers?pageSize=101',
  `/customers/${pedro}/debts?page=0`, '/audits?page=0'])
  await c.call(path, undefined, 'GET', null, 400);
check(true, 'all new page endpoints validate page bounds and filters');
await verifyOverview(c);
check(true, 'overview remains accurate after paginated search fixtures and corrections');

// Cash loans are receivables and money out, never product sales or expenses.
const lendingOwner = await owner('Loans and product credit');
const lending = lendingOwner.c;
const borrower = (await lending.call('/customers', { name: 'John Paul' })).id;
await lending.tx({ kind: 'Sale', amount: 500, paidNow: 500, date: today, method: 'Bank transfer' });
const loanPayload = { kind: 'Loan', amount: 12500, date: today, customerId: borrower, dueDate: today, method: 'GCash' };
await lending.tx({ ...loanPayload, customerId: null }, undefined, 400);
await lending.tx({ ...loanPayload, dueDate: prior }, undefined, 400);
await lending.tx({ ...loanPayload, method: 'Unknown' }, undefined, 400);
await lending.tx({ ...loanPayload, paidNow: 100 }, undefined, 400);
const loanKey = randomUUID();
await lending.tx(loanPayload, loanKey);
await lending.tx(loanPayload, loanKey);
let loanReport = await lending.call(`/reports?from=${today}&to=${today}`);
check(loanReport.sales === 500 && loanReport.salesReceived === 500 && loanReport.collections === 0 &&
  loanReport.received === 500 && loanReport.loansGiven === 12500 && loanReport.expenses === 0 &&
  loanReport.netCash === -12000 && loanReport.outstanding === 12500,
  'cash loan reduces cash and creates utang without inflating sales, expenses or duplicate submissions');
let loanState = await lending.call('/state');
const moneyLoan = loanState.entries.find(entry => entry.kind === 'Loan');
check(loanState.entries.filter(entry => entry.kind === 'Loan').length === 1 &&
  (await lending.call(`/customers/${borrower}/debts?status=Unpaid`)).items[0].kind === 'Loan',
  'cash loans appear in payable customer balances');
await verifyOverview(lending);
const beforeLoanDay = await lending.call(`/reports?from=${prior}&to=${prior}`);
check(beforeLoanDay.loansGiven === 0 && beforeLoanDay.outstanding === 0 && beforeLoanDay.netCash === 0,
  'historical reports do not include later loan disbursements or outstanding balances');
const lendingOther = (await owner('Separate lending business')).c;
await lendingOther.call(`/transactions/${moneyLoan.id}`, undefined, 'GET', null, 404);
await lendingOther.tx({ kind: 'Payment', amount: 1, date: today, customerId: borrower, debtId: moneyLoan.id, method: 'Cash' }, undefined, 400);
await lending.tx({ kind: 'Payment', amount: 1000, date: today, customerId: borrower, debtId: moneyLoan.id, method: 'Bank transfer' });
loanReport = await lending.call(`/reports?from=${today}&to=${today}`);
check(loanReport.sales === 500 && loanReport.salesReceived === 500 && loanReport.collections === 1000 &&
  loanReport.received === 1500 && loanReport.outstanding === 11500 && loanReport.netCash === -11000,
  'loan principal collections increase money received and reduce utang without adding sales');
await lending.call(`/transactions/${moneyLoan.id}/void`, { reason: 'Incorrect loan' }, 'POST', null, 400);
loanState = await lending.call('/state');
const loanReceipt = loanState.entries.find(entry => entry.kind === 'Payment' && !entry.saleId);
await lending.call(`/transactions/${loanReceipt.id}/void`, { reason: 'Incorrect repayment' });
await lending.call(`/transactions/${moneyLoan.id}/void`, { reason: 'Incorrect loan' });
loanReport = await lending.call(`/reports?from=${today}&to=${today}`);
check(loanReport.loansGiven === 0 && loanReport.collections === 0 && loanReport.outstanding === 0 && loanReport.netCash === 500,
  'voiding a loan requires reversing collections and restores cash and outstanding totals');
await lending.tx({ kind: 'Sale', amount: 250, paidNow: 0, date: today, customerId: borrower, dueDate: today, method: 'Cash' });
let productSale = (await lending.call('/transactions?kind=Sale')).items.find(entry => entry.amount === 250);
check(productSale.saleOutstanding === 250 && (await lending.call(`/reports?from=${today}&to=${today}`)).salesReceived === 500,
  'unpaid products retain product sales while paid-at-sale totals and sale status stay separate');
const productDebt = (await lending.call(`/customers/${borrower}/debts?status=Unpaid`)).items[0];
await lending.tx({ kind: 'Payment', amount: 100, date: today, customerId: borrower, debtId: productDebt.id, method: 'Cash' });
productSale = await lending.call(`/transactions/${productSale.id}`);
check(productSale.saleOutstanding === 150 && productSale.salePaid === 0,
  'sale status includes subsequent partial collections without changing paid-at-sale amount');
await lending.tx({ kind: 'Payment', amount: 150, date: today, customerId: borrower, debtId: productDebt.id, method: 'Cash' });
check((await lending.call(`/transactions/${productSale.id}`)).saleOutstanding === 0 &&
  (await lending.call(`/reports?from=${today}&to=${today}`)).sales === 750,
  'fully collected product credit does not count as a second sale');
await lending.tx({ ...loanPayload, amount: 0.10 });
await lending.tx({ ...loanPayload, amount: 0.01 });
const exactLoanReport = await lending.call(`/reports?from=${today}&to=${today}`);
check(exactLoanReport.loansGiven === 0.11 && exactLoanReport.outstanding === 0.11 && exactLoanReport.netCash === 749.89,
  'money lent, outstanding and net cash retain exact cent precision');
await verifyOverview(lending);

if (process.env.TEST_REMINDER_KEY) {
  const reminderOwner = await owner('Friendly reminders');
  const reminderClient = reminderOwner.c;
  const targetEmail = `customer-${randomUUID()}@example.test`;
  await reminderClient.call('/customers', { name: 'Missing address', emailRemindersEnabled: true }, 'POST', null, 400);
  const recipient = (await reminderClient.call('/customers', {
    name: 'Reminder recipient', email: targetEmail, emailRemindersEnabled: true,
  })).id;
  const disabled = (await reminderClient.call('/customers', { name: 'No consent', email: targetEmail })).id;
  const day = offset => {
    const value = new Date(today + 'T12:00:00Z');
    value.setUTCDate(value.getUTCDate() + offset);
    return value.toISOString().slice(0, 10);
  };
  async function reminderDebt(amount, offset, id = recipient) {
    await reminderClient.tx({ kind: 'Opening', amount, date: prior, customerId: id, dueDate: day(offset) });
    return (await reminderClient.call('/state')).entries.find(entry => entry.kind === 'Opening' && entry.amount === amount);
  }
  const partial = await reminderDebt(100, 3);
  await reminderClient.tx({ kind: 'Loan', amount: 50, date: prior, customerId: recipient, dueDate: day(3), method: 'Cash' });
  await reminderDebt(80, 0);
  const paid = await reminderDebt(70, 0);
  const voided = await reminderDebt(60, 0);
  await reminderDebt(90, 2);
  await reminderDebt(110, -1);
  await reminderDebt(120, 3, disabled);
  await reminderClient.tx({ kind: 'Payment', amount: 25, date: today, customerId: recipient, debtId: partial.id, method: 'Cash' });
  await reminderClient.tx({ kind: 'Payment', amount: 70, date: today, customerId: recipient, debtId: paid.id, method: 'Cash' });
  await reminderClient.call(`/transactions/${voided.id}/void`, { reason: 'Incorrect fixture' });
  const list = (await reminderClient.call('/customers')).items;
  check(list.find(item => item.id === recipient).emailRemindersEnabled &&
    !list.find(item => item.id === disabled).emailRemindersEnabled,
    'reminder consent is persisted per customer and defaults off');
  const job = key => fetch(origin + '/api/jobs/due-reminders', {
    method: 'POST', headers: key ? { 'X-Reminder-Key': key } : {},
  });
  check((await job()).status === 401 && (await job('wrong-secret')).status === 401,
    'reminder jobs require a separate secret and reject anonymous browser requests');
  const firstJob = await job(process.env.TEST_REMINDER_KEY);
  assert.equal(firstJob.status, 200, await firstJob.clone().text());
  check((await firstJob.json()).sent === 2, 'due today and three-day reminders send once per customer and due date');
  const reminders = [];
  for (const file of await readdir(mailDir)) {
    const body = await readFile(resolve(mailDir, file), 'utf8');
    if (body.includes('To: ' + targetEmail) && body.includes('Subject: Payment reminder')) reminders.push(body);
  }
  check(reminders.length === 2 && reminders.some(body => body.includes('PHP 125.00') && body.includes('due in 3 days')) &&
    reminders.some(body => body.includes('PHP 80.00') && body.includes('due today')),
    'reminders aggregate partial balances and exclude paid, voided, overdue, other dates and non-consenting customers');
  const concurrent = await Promise.all([job(process.env.TEST_REMINDER_KEY), job(process.env.TEST_REMINDER_KEY)]);
  const responses = await Promise.all(concurrent.map(async response => ({ status: response.status, body: await response.json() })));
  check(responses.every(result => result.status === 409 || (result.status === 200 && result.body.sent === 0)),
    'repeated and overlapping reminder jobs do not resend completed milestones');
  await reminderClient.call(`/customers/${recipient}`, { name: 'Reminder recipient', email: targetEmail, emailRemindersEnabled: false }, 'PUT');
  await reminderDebt(15, 0);
  check((await (await job(process.env.TEST_REMINDER_KEY)).json()).sent === 0,
    'turning reminders off prevents further sends');
}


const offlineOwner = await owner('Offline sync checks');
const oc = offlineOwner.c;
const offlineSnapshot = await oc.call('/offline/snapshot');
check(offlineSnapshot.businessId === offlineSnapshot.state.business.id && offlineSnapshot.ownerId > 0,
  'offline snapshots bind a complete ledger to the authenticated account');
const syncCommand = async (kind, data, entityId = null, expected = null, key = randomUUID(), status = 200) =>
  oc.call('/offline/sync', { key, businessId: offlineSnapshot.businessId, kind, data, entityId, expected }, 'POST', null, status);
const customerKey = randomUUID();
const offlineCustomerData = { name: 'Offline customer', phone: '', email: '', notes: '', archived: false, emailRemindersEnabled: false };
const syncedCustomer = await syncCommand('customer-create', offlineCustomerData, null, null, customerKey);
const replayedCustomer = await syncCommand('customer-create', offlineCustomerData, null, null, customerKey);
check(syncedCustomer.customerId === replayedCustomer.customerId && (await oc.call('/state')).customers.length === 1,
  'customer sync retries return the original ID without adding a duplicate');
await syncCommand('customer-create', { ...offlineCustomerData, name: 'Changed payload' }, null, null, customerKey, 409);
const offlineOther = (await owner('Other offline business')).c;
await offlineOther.call('/offline/sync', { key: randomUUID(), businessId: offlineSnapshot.businessId, kind: 'customer-create', data: offlineCustomerData }, 'POST', null, 403);
check(true, 'sync rejects a reused key with changed data and rejects another business');
const credit = { kind: 'Sale', amount: 500, paidNow: 100, date: today, dueDate: today, customerId: syncedCustomer.customerId, method: 'Cash', category: '', notes: 'Offline groceries' };
const creditKey = randomUUID();
const creditResult = await syncCommand('transaction-create', credit, null, null, creditKey);
check(creditResult.entryIds.Sale > 0 && creditResult.entryIds.Debt > 0 && creditResult.entryIds.Payment > 0,
  'sync returns IDs for every sale, debt and payment created atomically');
await syncCommand('transaction-create', credit, null, null, creditKey);
check((await oc.call('/state')).entries.length === 3, 'a lost sale sync response can be retried without duplicate ledger entries');
const paymentData = { kind: 'Payment', amount: 300, date: today, customerId: syncedCustomer.customerId, debtId: creditResult.entryIds.Debt, method: 'Debit card', notes: '' };
const paymentResult = await syncCommand('transaction-create', paymentData);
await syncCommand('transaction-create', paymentData, null, null, randomUUID(), 400);
check((await oc.call('/state')).entries.length === 4, 'a competing offline payment exceeding the latest balance is rejected without partial writes');
let offlineState = (await oc.call('/offline/snapshot')).state;
const originalSale = offlineState.entries.find(e => e.id === creditResult.entryIds.Sale);
const notesKey = randomUUID();
await syncCommand('notes', { notes: 'Updated offline notes' }, originalSale.id, originalSale, notesKey);
await syncCommand('notes', { notes: 'Updated offline notes' }, originalSale.id, originalSale, notesKey);
await syncCommand('notes', { notes: 'Conflicting edit' }, originalSale.id, originalSale, randomUUID(), 409);
check((await oc.call(`/transactions/${originalSale.id}`)).notes === 'Updated offline notes',
  'note edits use atomic expected-value checks and completed edits remain idempotent');
const currentCustomer = offlineState.customers[0];
await syncCommand('customer-update', { ...offlineCustomerData, name: 'Customer changed' }, currentCustomer.id, currentCustomer);
await syncCommand('customer-update', { ...offlineCustomerData, name: 'Stale customer edit' }, currentCustomer.id, currentCustomer, randomUUID(), 409);
check((await oc.call('/state')).customers[0].name === 'Customer changed', 'concurrent customer edits cannot silently overwrite each other');
offlineState = (await oc.call('/offline/snapshot')).state;
const paymentToVoid = offlineState.entries.find(e => e.id === paymentResult.entryIds.Payment);
const voidKey = randomUUID();
await syncCommand('void', { reason: 'Testing correction' }, paymentToVoid.id, paymentToVoid, voidKey);
await syncCommand('void', { reason: 'Testing correction' }, paymentToVoid.id, paymentToVoid, voidKey);
check((await oc.call(`/customers/${syncedCustomer.customerId}/debts`)).activeTotal === 400,
  'void sync retries reverse a payment once and restore the correct utang balance');
const stranger = new Client();
await stranger.call('/offline/snapshot', undefined, 'GET', null, 401);
await oc.call('/offline/sync', { key: randomUUID(), businessId: offlineSnapshot.businessId, kind: 'notes', entityId: originalSale.id, data: null, expected: null }, 'POST', null, 400);
check(true, 'offline endpoints require authentication and reject malformed data');
// Submit validation is authoritative for direct API calls and offline sync.
const validated = (await owner('Validation checks')).c;
const rejectedCustomer = await validated.call('/customers', {name: 'J*h%hn G@br13l', phone: 'abc123', email: 'bad', notes: 'x'.repeat(1001)}, 'POST', null, 400);
check(rejectedCustomer.errors.name && rejectedCustomer.errors.phone && rejectedCustomer.errors.email && rejectedCustomer.errors.notes,
  'direct customer API returns field errors for symbols, phone, email and oversized notes');
check((await validated.call('/state')).customers.length === 0, 'invalid customer submissions leave no partial record');
const literal = "O'Connor paid ₱500. <script>alert(1)</script> '; DROP TABLE tb_customers; --";
const normalizedCustomer = (await validated.call('/customers', {name: 'Jo\u0301se\u0301 O’Connor', phone: '+63 912 345 6789', email: "o'connor+tag@example.test", notes: literal})).id;
const normalizedState = await validated.call('/state');
check(normalizedState.customers[0].name === 'Jósé O’Connor' && normalizedState.customers[0].notes === literal,
  'legitimate Unicode names and apostrophes are preserved; script and SQL-like notes remain literal data');
await validated.tx({kind: 'Sale', amount: 10, paidNow: 10, date: today, method: 'Cash', notes: literal});
const badAmount = await validated.tx({kind: 'Sale', amount: 1.001, paidNow: 0, customerId: normalizedCustomer, date: today, dueDate: today, notes: ''}, randomUUID(), 400);
check(!!badAmount.errors.amount && (await validated.call('/state')).entries.filter(e => e.kind === 'Sale').length === 1,
  'invalid money is rejected with an amount error and no partial ledger entries');
const validationSnapshot = await validated.call('/offline/snapshot');
const invalidKey = randomUUID();
const invalidWire = {key: invalidKey, businessId: validationSnapshot.businessId, kind: 'customer-create', data: {name: 'Invalid123', email: ''}, expected: null};
const badOffline = await validated.call('/offline/sync', invalidWire, 'POST', null, 400);
check(!!badOffline.errors.name, 'offline sync cannot bypass name validation');
await validated.call('/offline/sync', {...invalidWire, data: {name: 'Valid customer', email: ''}});
check((await validated.call('/state')).customers.length === 2, 'a rejected sync key can be corrected without a poisoned receipt');
const badNewPassword = await validated.call('/auth/password', {currentPassword: 'Local-Preview!2026', newPassword: 'Abc1!' + 'x'.repeat(124)}, 'POST', null, 400);
check(!!badNewPassword.errors.newPassword, 'password changes reject oversized new passwords without changing the current password');
const malformedEmail = await (new Client()).call('/auth/login', {email: 'not-an-email', password: 'existing'}, 'POST', null, 400);
check(!!malformedEmail.errors.email, 'authentication endpoints validate email syntax before login');
if (process.env.PREVIEW_LOGIN_FILE)
  await writeFile(
    process.env.PREVIEW_LOGIN_FILE,
    JSON.stringify({ email: one.email, password: one.password }),
  );
const finalState = await c.call("/state");
check(finalState.entries.every((entry) => Number.isSafeInteger(entry.id) && entry.id > 0) && finalState.allocations.every((allocation) => Number.isSafeInteger(allocation.id) && allocation.id > 0), "transactions and allocations use generated integer IDs");
check(finalState.audits.every((audit) => Number.isSafeInteger(audit.id) && audit.id > 0 && Number.isSafeInteger(audit.targetId) && audit.targetId > 0 && Number.isSafeInteger(audit.ownerId) && audit.ownerId > 0), "audit IDs and targets are integers including owner references");
console.log(
  `Completed ${checks} integration checks against ${origin}. Sample businesses contain fictional data.`,
);
