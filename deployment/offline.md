# Offline workspace

Negosyo Tracker remains a PWA. After signing in online once and allowing the app shell to finish downloading, the same browser or installed PWA can reopen its saved workspace without internet.

Offline features: add sales, expenses, customers, product/service utang and cash loans; record payments; edit customer details and transaction notes; void incorrect entries; view balances, reports and export CSV. Financial corrections still use void and re-entry. Appearance preferences also work offline.

Registration, first login, email verification, password recovery/password changes and business settings require internet. Reminder emails are sent by the server using synced records only. Offline payments cannot stop an email until they sync.

## Deployment

Before deploying, run `deployment/offline-sync.sql` using the database administrator on each MySQL database used by this version. On Aiven, grant the app user SELECT and INSERT on the new table as shown in that script. The operation journal preserves retry receipts; do not routinely clear it. No cron changes are needed.

The production frontend build generates a versioned service worker containing the public app shell and assets. API responses, credentials and email verification/reset URLs are never stored in the service-worker cache. HTTPS is required outside localhost. Existing installations need to load the new version online before offline use is available.

## Sync and conflicts

Changes are saved to account-scoped IndexedDB before success is shown. The app syncs on opening, reconnecting, returning to the app, every minute while open, and with Sync now. Closed-app background sync is not guaranteed. Synced records remain in the server database and reach another device when it syncs.

Every queued change keeps a unique key and immutable request payload. Server receipts prevent retries from recording it twice. Separately entered identical sales remain separate records; review and void an accidental duplicate.

Customer edits and transaction notes/voids compare the original fields with the latest server record. Competing changes remain pending for review rather than silently overwriting another device. Payments are rechecked against the authoritative balance and date; an excessive payment is rejected. Use Review pending changes to cancel the rejected local change, then enter a correction against the latest record. Dependent later changes may also need review.

Pending totals describe this device's current view and may change after conflict resolution. Last synced shows data freshness. An expired session requires signing in online again to sync; saved records remain usable offline. Signing out removes that workspace from the device and is blocked while changes are pending.

## Device storage

The saved workspace contains customer and financial records. It is not separately encrypted by this feature. Anyone with access to the unlocked device/browser can use an already prepared workspace. Use a trusted device and its screen lock. Passwords are not stored for offline login.

Unsynced changes exist only on that device. Clearing site data, removing the app's storage, private browsing or browser storage eviction can lose them. Persistent storage is requested where supported, but is not a backup guarantee. Sync regularly; use server backups and CSV exports. Storage failures show an error and do not report a successful save.

A browser supporting IndexedDB, service workers and Web Locks is required. Snapshot limits are 5,000 customers, 50,000 ledger entries and 100,000 allocations; larger workspaces are refused rather than partially downloaded. Activity history offline contains the recent saved audit records plus pending changes, not the complete server audit archive.

## Checks

Run frontend lint/build, `node tests/offline-ledger.mjs`, `node tests/frontend-api.mjs`, `dotnet run --project tests/HostingChecks`, and the disposable SQLite integration suite. Browser checks should include offline reload, saving, editing, voiding, reload with a pending queue, and reconnecting to sync.
