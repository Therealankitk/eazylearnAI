import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Small data-fetching hook: runs `fn` on mount / when deps change and exposes
 * `reload` and `setData` for optimistic updates.
 */
export default function useFetch(fn, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn);
  useLayoutEffect(() => {
    fnRef.current = fn;
  });
  const callId = useRef(0);

  const load = useCallback(async ({ silent = false } = {}) => {
    const id = ++callId.current;
    if (!silent) setLoading(true);
    try {
      const result = await fnRef.current();
      if (id === callId.current) {
        setData(result);
        setError(null);
      }
      return result;
    } catch (err) {
      if (id === callId.current) setError(err);
      return undefined;
    } finally {
      if (id === callId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, setData, error, loading, reload: load };
}
