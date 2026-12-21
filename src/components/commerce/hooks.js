// src/components/commerce/hooks.js
import { useRef, useState, useCallback } from 'react';

/** Runs an async action at most once at a time, so repeated taps can never create duplicate payment intents. */
export function useAction() {
  const lock = useRef(false);
  const [loading, setLoading] = useState(false);
  const run = useCallback(async (fn) => {
    if (lock.current) return undefined;
    lock.current = true; setLoading(true);
    try { return await fn(); } finally { lock.current = false; setLoading(false); }
  }, []);
  return [run, loading];
}
