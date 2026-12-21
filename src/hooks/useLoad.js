// src/hooks/useLoad.js
import { useState, useEffect, useCallback, useRef } from 'react';
import { BackendUnavailable } from '../lib/commerceApi';

/** Loads data with race protection and a clear "backend not enabled yet" state. */
export default function useLoad(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: '', unavailable: false, loading: true });
  const seq = useRef(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const load = useCallback(async () => {
    const id = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const data = await fnRef.current();
      if (id === seq.current) setState({ data, error: '', unavailable: false, loading: false });
    } catch (e) {
      if (id === seq.current) setState({ data: null, error: e?.message || 'Something went wrong.', unavailable: e instanceof BackendUnavailable, loading: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}
