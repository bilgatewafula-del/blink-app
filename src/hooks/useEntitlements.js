// src/hooks/useEntitlements.js
// Plan perks from the server (my_entitlements). Cached for the session; null until known or when unavailable.
import { useEffect, useState } from 'react';
import { getEntitlements } from '../lib/growthApi';
import { useAuth } from '../context/AuthContext';

let cache = null;        // { userId, value, exp }
let inflight = null;

export function useEntitlements() {
  const { user } = useAuth();
  const [value, setValue] = useState(() => (cache && cache.userId === user?.id && cache.exp > Date.now() ? cache.value : null));
  useEffect(() => {
    if (!user?.id) return undefined;
    if (cache && cache.userId === user.id && cache.exp > Date.now()) { setValue(cache.value); return undefined; }
    let off = false;
    inflight = inflight || getEntitlements().catch(() => null).finally(() => { inflight = null; });
    inflight.then((v) => { cache = { userId: user.id, value: v || null, exp: Date.now() + (v ? 5 * 60 * 1000 : 60 * 1000) }; if (!off) setValue(v || null); });
    return () => { off = true; };
  }, [user?.id]);
  return value;
}
export const clearEntitlementsCache = () => { cache = null; };
