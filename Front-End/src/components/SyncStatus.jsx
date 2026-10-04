import React, { useState } from 'react';
import { synchronize, cancelPending } from '../offline/client.js';
export function SyncStatus({ status, onLogin }) {
  const [expanded, setExpanded] = useState(false);
  const label = status.syncing
    ? 'Syncing…'
    : status.needsLogin
      ? 'Sign in to sync'
      : status.errors.length
        ? 'Needs review'
        : !status.connected
          ? 'Offline'
          : status.pending
            ? 'Pending sync'
            : 'Synced';
  return (
    <section className="sync-status" aria-label="Device sync status">
      <div role="status">
        <strong>{label}</strong> · {status.pending} pending changes
        {status.lastSync && (
          <span> · Last synced {new Date(status.lastSync).toLocaleString('en-PH')}</span>
        )}
      </div>
      <p>
        Records include changes saved on this device. Other devices and email reminders use synced
        records.
        {status.pending > 0 &&
          ' Keep this app installed and do not clear browser data until syncing finishes.'}
      </p>
      <div className="sync-actions">
        <button className="button" disabled={status.syncing} onClick={() => synchronize()}>
          Sync now
        </button>
        {status.needsLogin && (
          <button className="button" onClick={onLogin}>
            Sign in to sync
          </button>
        )}
        {status.errors.length > 0 && (
          <button className="button" onClick={() => setExpanded(!expanded)}>
            Review pending changes
          </button>
        )}
      </div>
      {status.message && <p>{status.message}</p>}
      {expanded &&
        status.errors.map((error) => (
          <div key={error.key} className="notice error">
            <strong>{error.kind.replaceAll('-', ' ')}</strong>
            <p>
              {error.data.name || error.data.notes || error.data.reason || ''}{' '}
              {error.data.amount ? ` · PHP ${error.data.amount}` : ''}
            </p>
            <p>{error.message}</p>
            <p>
              The pending change is retained on this device. Cancel it to use the latest synced
              record, then re-enter a correction if needed.
            </p>
            <button
              className="button"
              onClick={() => {
                if (
                  window.confirm(
                    'Cancel this pending change? It will be removed from this device. Related later changes may need review.',
                  )
                )
                  cancelPending(error.key);
              }}
            >
              Cancel pending change
            </button>
          </div>
        ))}
    </section>
  );
}
