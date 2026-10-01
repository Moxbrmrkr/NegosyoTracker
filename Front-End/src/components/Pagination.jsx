import React from 'react';

export function Pagination({ p, setP, count, busy = false }) {
  return (
    <div className="pagination">
      <span>
        {count ? `${p * 10 + 1}–${Math.min(p * 10 + 10, count)} of ${count}` : '0 records'}
      </span>
      <div>
        <button disabled={busy || p === 0} onClick={() => setP(p - 1)}>
          Previous
        </button>
        <button disabled={busy || (p + 1) * 10 >= count} onClick={() => setP(p + 1)}>
          Next
        </button>
      </div>
    </div>
  );
}
