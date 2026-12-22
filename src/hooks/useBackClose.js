// Phone/browser Back closes the open layer (menu, status viewer) instead of leaving the page.
import { useEffect, useRef } from 'react';

let seq = 0;

export default function useBackClose(open, onClose) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return undefined;
    const id = ++seq;
    const state = window.history.state || {};
    window.history.pushState({ ...state, overlays: [...(state.overlays || []), id] }, '');
    const onPop = () => { if (!window.history.state?.overlays?.includes(id)) close.current(); };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      const top = window.history.state?.overlays?.slice(-1)[0];
      if (top === id) window.history.back();
    };
  }, [open]);
}
