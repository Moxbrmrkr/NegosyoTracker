# Negosyo Tracker

React frontend and ASP.NET Core 8 API with Entity Framework Core and MySQL. The app records sales, expenses, customer utang, payments, reports and activity history. Cash and GCash are recorded payment methods; no payment processing is integrated.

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

## Checks

```powershell
dotnet build NegosyoApp.sln
node tests/frontend-api.mjs
```

From Front-End, use `npm run format:check`, `npm run lint` and `npm run build`.

`node tests/integration.mjs` tests a running Development API. Set `TEST_ORIGIN` and `TEST_MAIL_DIR` for a separate test server/database. These checks create fictional accounts and transactions; do not target the real business database. The integration suite covers authentication, business isolation, payment allocations, duplicate submissions, voids and financial validation.

## Database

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

Financial writes use transactions, a business row lock and idempotency checks. Corrections use void/re-entry. Authentication uses Identity, confirmed email, lockout and session cookies; write requests require CSRF tokens. Authentication endpoints have request limits. Further deployment hardening is needed for general API limits and hosting protections.

The completed local ID conversions and table renaming are not part of daily startup. Historical upgrade scripts and old database snapshots have been archived outside this project. Restoring an older backup may require those migration tools. Current startup rejects incompatible schemas instead of silently converting them.

## Backup and deployment

Run `./Backup-MySQL.ps1` in a normal PowerShell terminal and enter the administrator password locally. It creates a SQL dump, data-protection key copy and checksum manifest under `backups`. Optional parameters include `-Server`, `-Port`, `-User`, `-Database`, `-MySqlDumpPath` and `-WhatIf`. Keep an off-device copy and test restoration before relying on it. Backups contain private records, hashes and keys; MySQL server users and the connection password are not included.

`Dockerfile` and `compose.mysql.yml` are retained for deployment work. A container build has not been verified. Generate a new database schema with `dotnet run -- --schema` from the API folder. Existing databases need reviewed migrations. Production needs HTTPS, correctly configured trusted proxies, real SMTP, private MySQL access, protected persistent keys, monitoring and tested backups.

`.runtime`, `.vs`, `node_modules`, `bin`, `obj`, databases, development mail, backups and generated `wwwroot` are local artifacts excluded from Git. Keep the private MySQL settings and keys in place when cleaning local files.
