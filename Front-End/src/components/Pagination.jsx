import React from 'react';

export function Pagination({ p, setP, count }) {
  return (
    <div className="pagination">
      <span>
        {count ? `${p * 10 + 1}–${Math.min(p * 10 + 10, count)} of ${count}` : '0 records'}
      </span>
      <div>
        <button disabled={p === 0} onClick={() => setP(p - 1)}>
          Previous
        </button>
        <button disabled={(p + 1) * 10 >= count} onClick={() => setP(p + 1)}>
          Next
        </button>
      </div>
    </div>
  );
}
