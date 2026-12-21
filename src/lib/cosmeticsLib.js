// src/lib/cosmeticsLib.js
// Pure helpers for purchasable cosmetics. Token values come from the database, but they are re-validated here
// with strict patterns before they ever reach a style attribute, so a bad row can never inject CSS.
const HEX = /^#[0-9A-Fa-f]{6}$/;
const hex = (v) => (typeof v === 'string' && HEX.test(v) ? v : null);
const int = (v, lo, hi, d) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : d; };

export const BADGE_ICONS = ['sparkles', 'flame', 'crown', 'heart', 'bolt', 'star', 'leaf', 'gem'];

export const COSMETIC_KINDS = [
  { kind: 'avatar_frame',     label: 'Frames',      plural: 'Avatar frames' },
  { kind: 'name_style',       label: 'Name styles', plural: 'Name styles' },
  { kind: 'profile_theme',    label: 'Themes',      plural: 'Profile themes' },
  { kind: 'profile_badge',    label: 'Badges',      plural: 'Profile badges' },
  { kind: 'chat_bubble',      label: 'Chat bubbles', plural: 'Chat bubble styles' },
  { kind: 'story_background', label: 'Stories',     plural: 'Story backgrounds' },
];

/** Returns normalised tokens for a kind, or null when anything is malformed. */
export function safeTokens(kind, t) {
  if (!t || typeof t !== 'object') return null;
  if (kind === 'avatar_frame') {
    const colors = (Array.isArray(t.colors) ? t.colors : []).map(hex);
    if (colors.length < 2 || colors.length > 3 || colors.includes(null)) return null;
    return { colors, glow: hex(t.glow), width: int(t.width, 2, 6, 3) };
  }
  if (kind === 'name_style') {
    const colors = (Array.isArray(t.colors) ? t.colors : []).map(hex);
    if (colors.length < 1 || colors.length > 3 || colors.includes(null)) return null;
    return { colors };
  }
  if (kind === 'profile_theme') { const from = hex(t.from), to = hex(t.to); return from && to ? { from, to } : null; }
  if (kind === 'profile_badge') {
    const color = hex(t.color);
    return color && BADGE_ICONS.includes(t.icon) ? { icon: t.icon, color } : null;
  }
  if (kind === 'chat_bubble') { const from = hex(t.from), to = hex(t.to), text = hex(t.text); return from && to && text ? { from, to, text } : null; }
  if (kind === 'story_background') { const from = hex(t.from), to = hex(t.to); return from && to ? { from, to, angle: int(t.angle, 0, 360, 160) } : null; }
  return null;
}

export const frameStyle = (t) => ({
  padding: t.width, borderRadius: '50%', display: 'inline-flex',
  background: `linear-gradient(135deg,${t.colors.join(',')})`,
  boxShadow: t.glow ? `0 0 16px ${t.glow}99` : undefined,
});
export const nameStyle = (t) => (t.colors.length === 1
  ? { color: t.colors[0] }
  : { backgroundImage: `linear-gradient(90deg,${t.colors.join(',')})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', WebkitTextFillColor: 'transparent' });
export const themeGradient = (t) => `linear-gradient(160deg,${t.from} 0%,${t.to} 100%)`;
export const bubbleStyle = (t) => ({ background: `linear-gradient(135deg,${t.from} 0%,${t.to} 100%)`, color: t.text, boxShadow: `0 2px 6px ${t.to}55` });
export const storyGradient = (t) => `linear-gradient(${t.angle}deg,${t.from} 0%,${t.to} 100%)`;

/* Story backgrounds travel as a self-contained key so every viewer can render them without a catalog lookup. */
const STORY_KEY = /^css:(#[0-9A-Fa-f]{6}),(#[0-9A-Fa-f]{6}),(\d{1,3})$/;
export const storyBgKey = (t) => `css:${t.from},${t.to},${t.angle}`;
export function parseStoryBgKey(key) {
  const m = STORY_KEY.exec(String(key || ''));
  if (!m || Number(m[3]) > 360) return null;
  return `linear-gradient(${m[3]}deg,${m[1]} 0%,${m[2]} 100%)`;
}

/** Rows from get_equipped_cosmetics -> { [userId]: { [kind]: tokens } } with invalid tokens dropped. */
export function groupEquipped(rows, ids = []) {
  const out = Object.fromEntries(ids.map((id) => [id, {}]));
  (rows || []).forEach((r) => {
    const t = safeTokens(r.kind, r.tokens);
    if (!t || !r.user_id) return;
    (out[r.user_id] ||= {})[r.kind] = t;
  });
  return out;
}
