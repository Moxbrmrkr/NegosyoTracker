import { useEffect, useState } from 'react';

export const emptyPage = { items: [], totalCount: 0, activeTotal: 0, hasMore: false };

export function useDebouncedValue(value, delay = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function usePagedData(fetchPage, dependencies) {
  const [p, setP] = useState(0);
  const [data, setData] = useState(emptyPage);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let current = true;
    setBusy(true);
    setError('');
    fetchPage(p + 1)
      .then((page) => {
        if (!current) return;
        // A correction or filter change can remove the last page.
        const last = Math.max(0, Math.ceil(page.totalCount / (page.pageSize || 10)) - 1);
        if (p > last) {
          setP(last);
          return;
        }
        setData(page);
      })
      .catch((failure) => {
        if (current) setError(failure.message);
      })
      .finally(() => {
        if (current) setBusy(false);
      });
    return () => {
      current = false;
    };
  }, [p, revision, ...dependencies]);
  return { p, setP, data, busy, error, retry: () => setRevision((value) => value + 1) };
}
