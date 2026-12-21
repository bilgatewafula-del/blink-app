// src/hooks/useCosmetics.js
// Batched, cached lookup of equipped cosmetics for many users at once (one request per ~30 ms window).
// Any failure (including the backend not being enabled yet) quietly renders the default look.
import { useEffect, useReducer } from 'react';
import { getEquippedCosmetics } from '../lib/growthApi';

const TTL_OK = 5 * 60 * 1000;
const TTL_FAIL = 60 * 1000;
const EMPTY = Object.freeze({});
const store = new Map();            // userId -> { map, exp }
const inflight = new Set();
const queue = new Set();
const listeners = new Set();
let timer = null;

const notify = () => listeners.forEach((fn) => fn());
const fresh = (id) => { const e = store.get(id); return e && e.exp > Date.now(); };

async function flush() {
  timer = null;
  const ids = [...queue].slice(0, 50);
  ids.forEach((id) => queue.delete(id));
  if (queue.size) timer = setTimeout(flush, 30);
  if (!ids.length) return;
  try {
    const grouped = await getEquippedCosmetics(ids);
    ids.forEach((id) => store.set(id, { map: grouped[id] || EMPTY, exp: Date.now() + TTL_OK }));
  } catch {
    ids.forEach((id) => store.set(id, { map: EMPTY, exp: Date.now() + TTL_FAIL }));
  }
  ids.forEach((id) => inflight.delete(id));
  notify();
}

function request(ids) {
  ids.forEach((id) => { if (id && !fresh(id) && !inflight.has(id)) { inflight.add(id); queue.add(id); } });
  if (queue.size && !timer) timer = setTimeout(flush, 30);
}

export function invalidateCosmetics(userId) { store.delete(userId); inflight.delete(userId); notify(); }

/** Returns { [userId]: { avatar_frame?, name_style?, ... } } for the given ids. */
export function useCosmetics(userIds) {
  const [, bump] = useReducer((x) => x + 1, 0);
  const key = [...new Set((userIds || []).filter(Boolean))].sort().join(',');
  useEffect(() => {
    if (!key) return undefined;
    listeners.add(bump);
    request(key.split(','));
    return () => { listeners.delete(bump); };
  }, [key]);
  const out = {};
  if (key) key.split(',').forEach((id) => { out[id] = store.get(id)?.map || EMPTY; });
  return out;
}

export function useCosmetic(userId) { return useCosmetics([userId])[userId] || EMPTY; }
