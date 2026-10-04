# Negosyo Tracker

React frontend and ASP.NET Core 8 API with Entity Framework Core and MySQL. The app records sales, expenses, customer utang, payments, reports and activity history. Cash and GCash are recorded payment methods; no payment processing is integrated.

## Install on your phone

After deploying, open the app's root URL in Safari on iPhone and choose **Share → Add to Home Screen** (enable **Open as Web App** if shown). On Android, open it in Chrome and choose **Add to Home screen / Install app**. The app uses the existing N logo and opens in a standalone window. Browser and OS versions determine the available installation controls.

Transactions and records still require internet access. The service worker stores only a public offline notice; it does not cache business records, account tokens, app pages, or pending writes. Code updates load from the server when online. Render's free-service wake-up delay still applies. Open the site online once to register the production-only worker before testing its offline notice.

Run `node tests/pwa.mjs` to check the manifest, icon sizes, offline fallback, and exclusion of API traffic from the service worker. Test actual installation, login, transactions, and a return visit after redeploy on both iPhone and Android before inviting more users.

## Project structure

Open `NegosyoApp.sln` in Visual Studio and set `Negosyo.API` as the startup project. Open `Front-End` in VS Code for the React app.

`React screen → API module → Controller → Service → Repository → EF Core → MySQL`

| Project / folder | Responsibility |
| --- | --- |
| `Back-End/Negosyo.API` | Controllers, HTTP middleware, configuration and startup |
| `Back-End/Negosyo.Domain` | Entities, ViewModels, shared validation and ledger rules |
| `Back-End/Negosyo.Service` | Business operations and service interfaces |
| `Back-End/Negosyo.Repository` | EF context, feature repositories and UnitOfWork |
| `Front-End/src/pages` | Screens |
| `Front-End/src/components` | Shared UI and forms |
| `Front-End/src/services/api` | Named API functions and the shared Axios client |
| `Front-End/src/constants/apiEndpoints.js` | API endpoint definitions |
| `tests` | API integration checks and frontend API-client unit checks |

Only Negosyo.API is executable. API references Service, Repository and Domain; Service references Repository and Domain; Repository references Domain. All repositories and Identity share one scoped AppDb.

## Run locally

You need a compatible .NET 8 SDK, Node.js 24+ and a running MySQL server. This Desktop copy reads its local connection from `Back-End/Negosyo.API/.runtime/mysql.local.json`. Keep that file and `.runtime/keys` private.

Backend terminal, from the project root:

```powershell
cd Back-End/Negosyo.API
dotnet run
```

The launch profile sets Development and port 5087. You can also start Negosyo.API from Visual Studio. Stop an existing instance before starting another.

Frontend terminal:

```powershell
cd Front-End
npm install
npm run dev
```

Install dependencies only when missing or changed. Open http://127.0.0.1:5173; Vite proxies `/api` to port 5087. Use 127.0.0.1 consistently. Set `PublicOrigin` to http://127.0.0.1:5173 in the backend environment if verification links should open the Vite preview. Development emails are written to `Back-End/Negosyo.API/dev-mail`.

For a backend-hosted preview, run `npm run build` from Front-End, then start the backend and open http://127.0.0.1:5087. The minified `wwwroot` bundle is generated output; edit the React source and rebuild it.

A clean clone does not contain private MySQL configuration. Supply `ConnectionStrings__Default` for a configured MySQL database. For isolated Development checks, set `Database__Provider=Sqlite` and `ConnectionStrings__Default=Data Source=<new test file>` in the backend environment. SQLite is rejected outside Development.

## Appearance

Use the moon/sun button in the workspace header or sign-in screen to switch themes. Settings → Appearance offers Light, Dark and Use device setting. The default follows the device; an explicit choice is stored in this browser and shared across its tabs. The theme applies before the first paint and covers forms, navigation, reports and status notices. No account or database changes are needed.

## Checks

```powershell
dotnet build NegosyoApp.sln
node tests/frontend-api.mjs
```

From Front-End, use `npm run format:check`, `npm run lint` and `npm run build`.

`node tests/integration.mjs` tests a running Development API. Set `TEST_ORIGIN` and `TEST_MAIL_DIR` for a separate test server/database. These checks create fictional accounts and transactions; do not target the real business database. The integration suite covers authentication, business isolation, payment allocations, duplicate submissions, voids and financial validation.

## API protection and data limits

Limits use one-minute fixed windows with no queued requests:

| Budget | Default requests/minute |
| --- | ---: |
| All API requests per IP | 300 |
| All API requests per signed-in account | 240 |
| Writes per account (per IP before sign-in) | 60 |
| Reports and CSV exports combined per account | 20 |
| Authentication endpoints combined per IP | 15 |

Configure these under `Security:RateLimits` or equivalent environment variables, for example `Security__RateLimits__Reports`. Rejections return HTTP 429, a JSON error and `Retry-After` seconds. The frontend preserves this value in `ApiError.retryAfterSeconds`; it does not automatically retry financial writes. Counters are in memory per application instance. Multiple instances need a shared or edge limiter; application limits do not replace ingress bandwidth/connection limits.

Request bodies are limited to 64 KB, including chunked requests; oversized bodies return 413. Kestrel also limits headers to 16 KB and header arrival to 15 seconds. Configure equivalent limits at the reverse proxy/IIS and keep the ASP.NET runtime patched.

Forwarded headers are ignored by default. Configure `Security:KnownProxies` with the actual immediate proxy IP addresses before using TLS termination. One proxy hop is accepted. Restrict ingress to that proxy, strip client-supplied forwarded headers there, set `AllowedHosts` to the deployment hostname, and serve the frontend/API from the same HTTPS origin.

Reports and exports allow at most 366 inclusive days. CSV exports allow at most 10,000 records; larger selections return 422 and must be narrowed. Customer metadata used by form selectors is limited to 5,000 customers per business. A collection can allocate to at most 10,000 unpaid debts in one transaction. Oversized requests fail explicitly instead of truncating financial data.

## Server summaries and paginated screens

The React app loads `GET /api/overview` for business settings, customer metadata and balance summaries, today's totals and six recent transactions. It does not download the entire ledger to calculate balances. Reports and debt balances are aggregated in SQL, including active payment allocations; historical reports only include records dated on or before their cutoff. Monetary aggregation uses integer cents and converts to decimal amounts at the API boundary.

Sales, expenses, customer history, customer lists, debts and activity history load server pages. Search, date and status filters are applied before counting and paging. Financial totals cover all matching active records, regardless of the visible page. Transaction details load individually; the payment form loads unpaid debts and a complete available balance separately.

| Endpoint | Response / filters |
| --- | --- |
| `GET /api/transactions` | Page; `kind`, `status`, `keyword`, `date`, `customerId`, `excludeDebt` |
| `GET /api/transactions/{id}` | One transaction, including amount paid at sale |
| `GET /api/customers` | Page; `status`, `keyword`; customer balance summaries |
| `GET /api/customers/{id}/debts` | Page; `status`, `date`, `debtId`; complete matching outstanding total |
| `GET /api/audits` | Activity page |
| `GET /api/reports` | Daily totals and balances for `from` / `to` |

Pages return `{ items, page, pageSize, hasMore, totalCount, activeTotal }`. `activeTotal` is meaningful for transaction/debt pages. All page endpoints accept `page` and `pageSize`; sizes are 1–100 and pages 1–10000. Invalid bounds or filters return 400. Reads remain scoped to the signed-in business. Transaction ordering is date descending, then ID descending; other pages also use a stable ID tie-breaker. Counts, rows and totals are read in a consistent database transaction. Loading and retry states prevent old pages from being shown as current results.

The bounded `GET /api/state` endpoint remains for compatibility and test comparison. React does not use it. It retains its safety ceilings of 50,000 entries and 100,000 allocations; larger snapshots return 422. SQL summaries, reports and normal financial writes no longer depend on this full snapshot. This change requires no database schema migration.

`tests/security.mjs` targets a disposable Development server. Set `TEST_ORIGIN` and `TEST_MAIL_DIR`, and start that server with `Security__RateLimits__PerIp=50`, `PerAccount=100`, `Writes=10`, `Reports=2`, and `Authentication=3` under the same configuration prefix. It checks authentication/report/write/global limits, untrusted forwarded headers, JSON and chunked body limits, and unchanged fixture records after rejection. Do not use the live database.

For a local MySQL backup-restore rehearsal and integration test, run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tests/Verify-MySQL.ps1
```

Enter the administrator password locally. The script is restricted to local `negosyo_tracker`, restores a consistent dump into a generated `negosyo_verify_*` database, compares complete restored dumps, runs the integration suite through a temporary CRUD-only account, then removes that account/database and stops its test server. Live records are not changed. Backups, generated emails and logs remain private under the API `.runtime/verification` folder. Optional `-Port` and `-ApiPort` parameters select MySQL and test API ports. It requires Windows PowerShell, local MySQL 8.0 tools, Node and restored .NET dependencies.

## Database

### Product credit and money lent

Add utang distinguishes products/services on credit, money lent, and an existing balance.
Product credit records a sale and its unpaid balance. Money lent records a `Loan` entry:
it increases outstanding utang and reduces net cash movement, without increasing sales or expenses.
Both are eligible for payments and opted-in due-date reminders. Cash, GCash and Bank transfer are supported.

The dashboard separates payments received at sale from later utang collections. Reports retain total
product/service sales (paid + credit) separately from money received, expenses and money lent.
Net cash movement = money received - expenses - money lent; it is not profit or a bank balance.
The sales list includes product/service sales with Paid, Partially paid or Unpaid status; cash loans are excluded.

No database migration is needed for the new loan kind. Existing credit-sale records retain their
original meaning and totals; the app cannot infer whether an old record was really money lent.
To correct an incorrectly recorded cash loan, review its related payments, void those collections
first, then void the original sale and re-enter the loan and repayments with their original dates.
Voids preserve history. Review backups and reports before correcting real records; do not directly
rewrite historical sale/debt rows. Existing opening balances do not create a new cash outflow.

Optional customer email reminders (3 days before, on the due date, 3 and 7 days overdue, then weekly until paid) require a schema update
before deploying, per-customer opt-in, and an external scheduler. They are disabled by default.
See [email reminder setup](deployment/email-reminders.md) for migration, restricted grants,
secret configuration, local testing and delivery-review limitations.

| Table | Purpose |
| --- | --- |
| `tb_businesses` | Business settings |
| `tb_customers` | Customers |
| `tb_entries` | Sales, expenses, debts and payments |
| `tb_allocations` | Payment allocations to debts |
| `tb_audits` | Activity history |
| `tb_submissions` | Idempotency keys and payload hashes |
| `tb_users` | Identity accounts |
| `tb_roles` | Identity roles |
| `tb_role_claims` | Role claims |
| `tb_user_claims` | User claims |
| `tb_user_logins` | External login associations |
| `tb_user_roles` | User-role assignments |
| `tb_user_tokens` | Identity token records |

Primary IDs and related foreign keys are integers. Identity uses `IdentityUser<int>` and `IdentityRole<int>`. Password hashes, security/concurrency stamps and submission keys/hashes remain strings. IDs do not provide access control; repositories scope queries to the signed-in owner's business. Auto-increment values can have gaps and are not legal invoice numbers.

Financial writes use transactions, a business row lock and idempotency checks. Corrections use void/re-entry. Authentication uses Identity, confirmed email, lockout and session cookies; write requests require CSRF tokens. API requests have general IP/account limits and separate authentication, write and report/export budgets. Hosting protections still need deployment-specific configuration.

The completed local ID conversions and table renaming are not part of daily startup. Historical upgrade scripts and old database snapshots have been archived outside this project. Restoring an older backup may require those migration tools. Current startup rejects incompatible schemas instead of silently converting them.

## Backup and deployment

Run `./Backup-MySQL.ps1` in a normal PowerShell terminal and enter the administrator password locally. It creates a SQL dump, data-protection key copy and checksum manifest under `backups`. Optional parameters include `-Server`, `-Port`, `-User`, `-Database`, `-MySqlDumpPath` and `-WhatIf`. Keep an off-device copy and test restoration before relying on it. Backups contain private records, hashes and keys; MySQL server users and the connection password are not included.

The free beta uses Render Docker hosting, a separate Aiven MySQL database and Mailjet HTTPS email delivery. Follow [deployment/README.md](deployment/README.md) for schema initialization, sender verification, secret configuration and the hosted smoke checks. `render.yaml` is a template with secrets supplied through the dashboard. The container listens on HTTP port 8080 behind the hosting provider's HTTPS proxy. A container build has not yet been verified locally.

Production requires an explicit HTTPS origin and host, MySQL certificate verification, Mailjet credentials, a configured hosting mode and certificate-encrypted authentication keys stored in `tb_data_protection_keys`. The Render beta uses `Security__ProxyMode=RenderEdge`: HTTPS comes from Render's edge, forwarding headers are ignored, and anonymous limits are shared across the service. Account limits remain separate. Other deployments require verified trusted proxy IPs/CIDRs. Startup rejects incomplete configuration and tests the key store before accepting requests. Local development continues using private filesystem keys and development email files. Local MySQL configuration is not loaded in Production. Do not copy local records into the beta. See the deployment guide for backing up the database and wrapping certificate separately.

Run `dotnet run --project tests/HostingChecks` for offline hosting checks (no external email is sent). These cover provider errors, secret-safe responses, required production settings, encrypted keys and session decryption after recreating the application. They use an in-memory key repository; actual MySQL persistence, proxy handling and real email delivery must pass the hosted checks before invitations.

`.runtime`, `.vs`, `node_modules`, `bin`, `obj`, databases, development mail, backups and generated `wwwroot` are local artifacts excluded from Git. Keep the private MySQL settings and keys in place when cleaning local files.

## Offline PWA

Prepared devices can add records, record payments, edit customer details/notes, void records and view reports offline. Changes sync when the app is open and connected. First login and account operations require internet. Before deploying this version, run [deployment/offline-sync.sql](deployment/offline-sync.sql). See [deployment/offline.md](deployment/offline.md) for setup, conflict review and device storage limitations.

## Field validation

Forms show field errors after submission. See [deployment/validation.md](deployment/validation.md) for rules, legacy-record handling and validation checks. No new database script is required for this update.
