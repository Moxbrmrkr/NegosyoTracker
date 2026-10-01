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
