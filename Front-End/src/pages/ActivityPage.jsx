import React from 'react';
import { History } from 'lucide-react';
import { Empty } from '../components/ui.jsx';
import { PageStatus } from '../components/PageStatus.jsx';
import { usePagedData } from '../hooks/usePagedData.js';
import { getAuditPage } from '../services/api/businessApi.js';
import { Pagination } from '../components/Pagination.jsx';

export function Activity({ refreshKey }) {
  const page = usePagedData((number) => getAuditPage(number, 10), [refreshKey]);
  const rows = page.data.items;
  return (
    <section className="panel">
      <PageStatus busy={page.busy} error={page.error} retry={page.retry} />
      {!page.busy &&
        !page.error &&
        (rows.length ? (
          <div className="activity-list">
            {rows.map((r) => (
              <div key={r.id}>
                <span className="activity-check">
                  <History size={18} />
                </span>
                <div>
                  <strong>{r.action}</strong>
                  {r.details && <p>{r.details}</p>}
                  <small>Record {r.targetId}</small>
                </div>
                <time>
                  {new Date(r.at.endsWith('Z') ? r.at : r.at + 'Z').toLocaleString('en-PH', {
                    timeZone: 'Asia/Manila',
                    month: 'short',
                    day: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </time>
              </div>
            ))}
          </div>
        ) : (
          <Empty title="No changes yet" text="Recorded entries and corrections will appear here." />
        ))}
      <Pagination
        p={page.p}
        setP={page.setP}
        count={page.data.totalCount}
        busy={page.busy || !!page.error}
      />
    </section>
  );
}
