import React, { useState } from 'react';
import { History } from 'lucide-react';
import { Empty } from '../components/ui.jsx';
import { Pagination } from '../components/Pagination.jsx';

export function Activity({ rows }) {
  const [p, setP] = useState(0);
  return (
    <section className="panel">
      {rows.length ? (
        <div className="activity-list">
          {rows.slice(p * 10, p * 10 + 10).map((r) => (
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
      )}
      <Pagination p={p} setP={setP} count={rows.length} />
    </section>
  );
}
