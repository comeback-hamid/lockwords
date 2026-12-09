import { useCallback, useEffect, useRef, useState } from 'react';

// Loads once on mount (unless skip), with a retry. `load` must be stable (useCallback).
// `kept`: what was read before (build 12, item 105). It shows at once, the load still runs and replaces it, and a
// failed load keeps it on screen instead of an error.
export function useLoad<T>(load: () => Promise<T>, skip = false, kept?: T | null) {
  const [state, setState] = useState<{ data: T | null; failed: boolean }>({ data: kept ?? null, failed: false });
  const [attempt, setAttempt] = useState(0);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  useEffect(() => {
    if (skip) return;
    let live = true;
    load().then(
      (data) => live && setState({ data, failed: false }),
      () => live && setState((now) => (now.data ? now : { data: null, failed: true })),
    );
    return () => {
      live = false;
    };
  }, [load, skip, attempt]);
  const retry = () => {
    setState({ data: null, failed: false });
    setAttempt((a) => a + 1);
  };
  // Read again quietly: what is shown stays until the new answer is there, and a failed read changes nothing.
  const refresh = useCallback(() => {
    load().then(
      (data) => live.current && setState({ data, failed: false }),
      () => {},
    );
  }, [load]);
  return { ...state, retry, refresh };
}
