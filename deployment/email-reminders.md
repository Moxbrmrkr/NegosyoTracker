# Customer due-date email reminders

Customers are opted OUT by default. When adding/editing a customer, enter their email and enable
"Email due-date reminders (customer has agreed)" only after they agree. Uncheck it to stop future reminders.

The app sends one email per business/customer/due date at each milestone, using the Asia/Manila calendar:
3 days before, on the due date, 3 and 7 days overdue, then every 7 days (14, 21, 28, ...) until paid.
The existing customer opt-in controls all these reminders. Tell consenting customers about this schedule.
Overdue milestones use negative `DaysBeforeDue` values (-3, -7, -14, ...); the existing signed integer
and unique index support them. No additional schema update or cron job is needed for this extension.
Multiple unpaid debts with the same due date are grouped. Active partial payments reduce the amount;
paid/voided debts, archived customers, blank emails and customers without opt-in are excluded.
No reminder is backdated if the scheduler misses its calendar day or if consent is enabled too late.
Emails report the balance when prepared; a payment recorded during delivery can arrive afterward.

## Deploy in this order

1. Back up the database. Select the intended database in MySQL Workbench and run `email-reminders.sql`
   using the administrator connection. Do this for local `negosyo_tracker` before testing locally,
   and separately for Aiven `negosyo_beta` BEFORE pushing the code to an auto-deployed main branch.
   `EnsureCreated` does not update an existing schema. The script is repeatable.
2. On Aiven grant the application user SELECT, INSERT, UPDATE on the new table:

   ```sql
   GRANT SELECT, INSERT, UPDATE ON negosyo_beta.tb_email_reminders TO 'negosyo_app'@'%';
   ```

3. Commit and push the code. Existing Mailjet credentials are reused. Disabled jobs return 404;
   customer opt-in settings can still be saved while the job is disabled.
4. Generate a separate, random job secret locally (do not commit it or paste it in chat):

   ```powershell
   $reminderKeyBytes = New-Object byte[] 32
   [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($reminderKeyBytes)
   [Convert]::ToBase64String($reminderKeyBytes) | Set-Clipboard
   ```

5. Set `Reminders__JobSecret` to this value in Render. Save a private copy for your scheduler.
   Set `Reminders__Enabled=true` only when ready to send. Set it false to pause all reminders.
   Keep the job secret separate from Mailjet keys, account cookies and passwords.
6. Enable reminders for one test customer using YOUR own email and a fictional unpaid balance
   due today or in 3 days. Test the scheduler, then enable real consenting customers.

## Schedule

Render Free sleeps; an in-process timer alone cannot reliably run daily.
Use an external scheduler to POST to:

`https://negosyo-tracker-beta.onrender.com/api/jobs/due-reminders`

Custom header: `X-Reminder-Key: <your private job secret>`.
Empty body; no account cookie or CSRF token. The special CSRF exception applies only to this endpoint;
normal API writes still require authentication and CSRF. Never put the secret in the URL.
The job accepts no customer IDs, email addresses or date overrides from the caller.

For a small deployment, cron-job.org offers a free scheduler with custom headers and POST support:
https://cron-job.org/en/faq/
Its default timeout is 30 seconds; Render may take about a minute to wake.
For this free setup, schedule a GET to the app home page at 08:10 Manila, then reminder POSTs
at 08:15, 08:20, 08:25 and 08:30. Enable failure notifications. Keep the wake-up request separate
from the send request. A cold start can cause a warm-up timeout even if Render is starting;
check the later authenticated job status. This is best-effort, not guaranteed daily execution.
Do not continually ping the service to defeat its idle behavior.

Each request attempts up to 10 groups, stopping before the next group once 20 seconds elapsed.
The JSON result contains only `sent`, `uncertain`, `skipped`, `morePending`, not customer data.
An ambiguous delivery returns HTTP 503 and stops the batch so the scheduler can notify you.
If `morePending` remains true after the final run, add enough spaced runs to finish that day's batch.
There is no automatic scheduler provisioning in this repository.

For reliable paid scheduling, Render Cron Jobs have a minimum $1/month charge:
https://render.com/docs/cronjobs
They can invoke the same endpoint with a long enough client timeout for Render wake-up and processing.
An always-on worker is another future option. Email sends count against your Mailjet quota;
reserve capacity for verification/reset messages too.

## Delivery review and duplicate handling

Claims are committed to MySQL BEFORE calling the mail provider. A unique index prevents repeated or
overlapping runs from attempting the same milestone again, including across restarts.
This favors avoiding duplicate email over automatic retry: a crash or ambiguous provider failure may
leave `Sending` or `Uncertain` records. They are NOT retried automatically. Review Mailjet's delivery
history before taking action; do not delete these rows casually to force a resend.
`Sent` means the provider accepted the email, not that it arrived in the inbox.
Changing a due date creates a new milestone; adding more debt after that milestone was attempted
does not cause another reminder for the same customer/date.

Administrator review query:

```sql
SELECT Id, BusinessId, CustomerId, DueDate, DaysBeforeDue, Status, AttemptedAt, SentAt
FROM tb_email_reminders
ORDER BY AttemptedAt DESC
LIMIT 100;
```

Development never sends external email: messages go to the configured `Mail__PickupDirectory`.
Restore a disposable database from scratch for integration tests; do not run them on real records.
To include the reminder integration checks, start that disposable Development API with
`Reminders__Enabled=true` and a generated `Reminders__JobSecret`, then set `TEST_REMINDER_KEY`
to the same secret alongside `TEST_ORIGIN` and `TEST_MAIL_DIR` before running `node tests/integration.mjs`.
`tests/HostingChecks` also verifies HTML escaping, ambiguous provider failures, consent rechecks,
claims surviving a new database context, and missed-day behavior without sending external email.
