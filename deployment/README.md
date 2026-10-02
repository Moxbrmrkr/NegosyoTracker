# Free beta deployment

The code is prepared for one Render Free Docker service, a separate Aiven Free MySQL database, and Mailjet transactional email over HTTPS. Hosting accounts and production smoke checks are still required. Do not upload the local database, `.runtime`, backups, or development email files.

## 1. Create the services

Create [Aiven Free MySQL](https://aiven.io/docs/products/mysql/concepts/mysql-free-tier), [Mailjet](https://www.mailjet.com/pricing/), and [Render](https://render.com/docs/deploying-on-render) accounts. Connect Render to the private GitHub repository. Create a Docker web service on the **Free** plan using the root Dockerfile. Keep automatic deployment disabled until the beta checks pass. `render.yaml` also provides a Blueprint template; its secret fields must be supplied privately.

Render Free sleeps after inactivity and has no persistent disk. Its SMTP ports are blocked, so this app uses the Mailjet HTTPS API. Free limits can change; check the providers' dashboards before inviting testers. See [Render Free limits](https://render.com/docs/free).

In Mailjet, verify your individual sender address through its activation email. An owned domain is optional for this step, but deliverability from a personal mailbox can vary. Test delivery to the actual testers' email providers before inviting them. See [sender verification](https://documentation.mailjet.com/hc/en-us/articles/360042759253-How-to-add-a-sender-address).

## 2. Initialize a new beta database

Create an empty database named `negosyo_beta` on Aiven using its administrator account. Do not point the beta at your Desktop database. Download Aiven's CA certificate and upload it as a Render secret file named `aiven-ca.pem` (available at `/etc/secrets/aiven-ca.pem`). Use the service hostname, TLS verification, and server version shown by Aiven.

Generate the schema from the current code in a normal PowerShell terminal at the project root:

```powershell
dotnet build .\NegosyoApp.sln
$env:ASPNETCORE_ENVIRONMENT = 'Development'
$env:Database__Provider = 'MySql'
$env:Database__ServerVersion = '8.0.0' # Replace with Aiven's actual version.
$env:ConnectionStrings__Default = 'Server=localhost;Database=schema_generation;User ID=unused;Password=unused'
dotnet .\Back-End\Negosyo.API\bin\Debug\net8.0\Negosyo.API.dll --schema | Set-Content -Encoding utf8 .\deployment\schema.sql
Remove-Item Env:ConnectionStrings__Default, Env:Database__ServerVersion, Env:Database__Provider, Env:ASPNETCORE_ENVIRONMENT
```

`--schema` generates SQL without connecting to the database. Execute that SQL, followed by `deployment/key-storage.sql`, **only in the empty beta database** through Workbench using Aiven's administrator connection. Do not use this as a migration against an existing database. Check there are no imported local accounts or customer records.

Create a separate application database user. Grant SELECT, INSERT, UPDATE and DELETE on the beta application tables, and SELECT and INSERT on `tb_data_protection_keys`. Do not use the Aiven administrator account in Render. Provider permission restrictions may require creating the user through the Aiven console. Set `MaximumPoolSize=10` to leave room for administration within the free connection limit.

## 3. Generate the key encryption secret

```powershell
dotnet .\Back-End\Negosyo.API\bin\Debug\net8.0\Negosyo.API.dll --create-key-certificate .\Back-End\Negosyo.API\.runtime\beta\key-certificate.json
```

Copy the value of `DataProtection__CertificateBase64` from this **private local file** into Render's secret environment setting. Do not commit or send the file. Store a secure copy separately from the database backup. Reuse the same certificate and application name across restarts and deployments: replacing them invalidates existing cookies and verification/reset links. The database stores encrypted authentication keys, not the private certificate. Plan certificate rotation before its five-year expiry; do not replace it casually.

## 4. Configure and start Render

Keep non-secret defaults such as logging and request limits in `Back-End/Negosyo.API/appsettings.json`. Environment variables override matching JSON settings: `ConnectionStrings__Default` maps to `ConnectionStrings:Default`. Production secrets belong in Render, not committed JSON.

Copy `deployment/.env.example` to the ignored private file `deployment/.env`. Fill every placeholder using the service's current Render settings, preserving the existing encryption certificate and application name. The connection string is quoted because it contains spaces. Keep this file private and store a secure backup. The example contains placeholders only and can be committed.

In Render, open the service's **Environment** page, choose **Edit**, then **Add from .env** to bulk-import the private file's contents. Review the values and duplicate keys before saving. Choose **Save and deploy** to apply environment changes to the existing build, or **Save, rebuild, and deploy** if a rebuild is needed. See [Render's .env import instructions](https://render.com/docs/configure-environment-variables).

Editing the local `.env` does not change Render, and pushing code does not upload this ignored file. Re-import changed variables into Render and save/deploy them. The application does not need a dotenv loader: Render imports the file into environment variables that ASP.NET already reads. The Aiven CA remains a separate Render secret file named `aiven-ca.pem`; do not remove it when importing variables.

Set `PublicOrigin` to the exact `https://...onrender.com` URL and `AllowedHosts` to its hostname. Keep `ASPNETCORE_ENVIRONMENT=Production` and leave `Database__Initialize` unset. Development-only local configuration is never loaded in Production.

For this Render beta, set `Security__ProxyMode=RenderEdge`. Render handles public HTTPS and redirects HTTP at its edge; the container receives HTTP. This mode requires Render's runtime markers (`RENDER=true`, `RENDER_SERVICE_TYPE=web`) and a PublicOrigin hostname matching `RENDER_EXTERNAL_HOSTNAME`. Render supplies these markers automatically; do not set them yourself. Keep the beta on its assigned onrender.com hostname. See [Render's TLS contract](https://render.com/tutorials/web-service-vs-static-site/web-services) and [runtime variables](https://render.com/docs/environment-variables).

RenderEdge ignores all forwarded headers. It uses the platform's HTTPS contract for secure cookies and CSRF, and a shared service-wide anonymous request/authentication budget instead of claiming to know the real client IP. Signed-in account budgets remain separate. The default authentication budget of 15 requests per minute is shared among beta users; busy tests can receive 429 responses. This conservative beta mode prevents forged IP headers and changing edge peers from bypassing the anonymous budget. Remove KnownProxies/KnownNetworks settings when using it. For another provider or future client-IP handling, use separately verified trusted proxies; do not enable trust-all forwarding or guess a CIDR. Review this shared-budget limitation before increasing tester numbers.

Set the health check to `/api/health`. Render terminates HTTPS and forwards HTTP to the container on port 8080. Deploy manually once configuration and schema are ready. Startup checks the schema and verifies encrypted key storage before accepting requests. Missing settings cause startup to fail rather than serving a partially configured app.

## 5. Gate before invitations

- Container build succeeds on Render (Docker is not available in the current local sandbox).
- Public `/api/health` returns healthy over HTTPS with no redirect loop.
- A new fictional account receives a verification email and signs in only after confirmation.
- Password reset works, invalidates earlier sessions, and cannot be replayed.
- Secure cookies, CSRF protection and 429 responses work through Render; forged forwarded headers do not bypass the shared anonymous budget or account limits.
- Sign-in and an outstanding verification/reset link still work after a redeploy with the same key certificate.
- Two accounts cannot access each other's customers, transactions, balances or exports.
- Add sale, expense, debt, payment and void operations produce correct balances on mobile.
- Create a consistent private SQL backup including `tb_data_protection_keys`; rehearse restoring it to another disposable database with the saved certificate.

Use fictional records for the initial beta. Record failures and check Render/Aiven usage before increasing tester numbers. Local integration checks are helpful but do not replace these checks against the deployed service.
