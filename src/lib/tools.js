// Small rules shared by the Tools screens. Stored on this phone through prefs.
import { getPref, setPrefs } from './prefs';

export const APP_LINK_HOST = 'blink-app-ten.vercel.app';

/** Only our own https links to known screens are opened inside the app. */
export function deepLinkPath(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.host !== APP_LINK_HOST) return null;
    return /^\/(post|profile|hashtag)\/[^/]+\/?$|^\/opportunities\/?$/.test(u.pathname) ? u.pathname : null;
  } catch { return null; }
}

export function safeUrl(value) {
  try { const u = new URL(String(value).trim()); return u.protocol === 'https:' && !u.username ? u.href : null; } catch { return null; }
}

const clean = (w) => String(w || '').trim().toLowerCase().slice(0, 40);
export const getMutedWords = () => getPref('muted_words') || [];
export function addMutedWord(word) {
  const w = clean(word);
  if (w.length < 2 || getMutedWords().includes(w)) return getMutedWords();
  const next = [...getMutedWords(), w].slice(0, 100);
  setPrefs({ muted_words: next });
  return next;
}
export function removeMutedWord(word) {
  const next = getMutedWords().filter((w) => w !== word);
  setPrefs({ muted_words: next });
  return next;
}
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Whole words or phrases only, so muting "art" does not hide "party". */
export function hasMutedWord(text, words = getMutedWords()) {
  if (!text || !words.length) return false;
  const t = text.toLowerCase();
  return words.some((w) => new RegExp(`(^|[^\\p{L}\\p{N}_])${escapeRe(w)}($|[^\\p{L}\\p{N}_])`, 'u').test(t));
}

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const getUsage = () => getPref('usage_seconds') || {};
export function addUsage(seconds, key = dayKey()) {
  const all = { ...getUsage(), [key]: (getUsage()[key] || 0) + seconds };
  const kept = Object.fromEntries(Object.entries(all).sort().slice(-7));
  setPrefs({ usage_seconds: kept }, { silent: true });
  return kept[key];
}
export const getDailyLimit = () => getPref('daily_limit_min') || 0;
export const setDailyLimit = (min) => setPrefs({ daily_limit_min: min });

/** Same day of the month, in an earlier month or year. */
export function isMemory(createdAt, now = new Date()) {
  const d = new Date(createdAt);
  return d.getDate() === now.getDate() && (d.getFullYear() * 12 + d.getMonth()) < (now.getFullYear() * 12 + now.getMonth());
}
