import React from 'react';

export function PageStatus({ busy, error, retry }) {
  if (busy)
    return (
      <p className="loading-inline" role="status">
        Loading records…
      </p>
    );
  if (error)
    return (
      <div className="notice error" role="alert">
        {error} <button onClick={retry}>Retry</button>
      </div>
    );
  return null;
}
