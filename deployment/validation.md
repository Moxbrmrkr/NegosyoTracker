# Field validation

Validation messages appear in red beneath the affected fields only after Save, Submit, Sign in, Apply or Enter submits a form. Typing and leaving a field do not validate it. Errors remain until the next submission. Input stays available to correct; no silent truncation and no permanent character counters.

| Field | Rules |
| --- | --- |
| Customer / owner name | Required, 1–100 characters; Unicode letters and marks, spaces, apostrophes, hyphens and periods. At least one letter. |
| Business name | Required, 1–100; letters, numbers and ordinary business punctuation. At least one letter. |
| Email | Up to 254; valid local part and domain, no whitespace or hidden controls. Optional for customers unless reminders are enabled. |
| Phone | Optional, up to 40 entered characters; 7–15 digits with optional leading +, spaces, balanced parentheses and hyphens. |
| New password | 10–128, uppercase, lowercase, digit and symbol; no hidden controls. Never normalized, trimmed or truncated. |
| Login / current password | Required; existing passwords are not subjected to the new-password rules. |
| Amount | 0.01–999,999,999, at most two decimal places. Paid-now may be zero and cannot exceed the sale. |
| Transaction date | January 1, 2000 through today in Asia/Manila. |
| Due date | Required for loans / opening balances / unpaid sales; on or after transaction date. |
| Notes | Optional, up to 1,000; plain text, punctuation, Unicode, emoji, tabs and line breaks supported. |
| Void reason | 3–500; plain text with line breaks. |
| Expense categories | 1–80 per category, 256 combined; comma-separated, no empty categories. |
| Search | Up to 100; use Enter or the arrow to apply. |
| Report dates | Valid dates through today, end on/after start, at most 366 days inclusive; use Apply dates. |

Single-line fields reject hidden/control characters. Text is trimmed and normalized to NFC except passwords. Existing legacy customer/owner/business names and contact details can remain unchanged when editing other fields; changed fields must meet current rules.

The browser and offline write path use shared frontend rules. Backend services validate direct and synced requests independently. Configured categories, active customers, ownership, outstanding balances and transaction eligibility remain enforced. Parameterized database queries prevent user text from becoming SQL; legitimate apostrophes and punctuation in notes are retained. Rendering continues to escape text, with existing CSV protections preserved.

No database schema or SQL script change is required for this validation update. Offline setup still requires the previously documented offline-sync.sql script.

Checks: node tests/validation.mjs (shared field cases and frontend/offline boundaries), node tests/offline-ledger.mjs, node tests/frontend-api.mjs, dotnet run --project tests/HostingChecks. tests/integration.mjs verifies direct API and synced writes against a disposable database, including rejection without partial records and literal SQL-like notes.
