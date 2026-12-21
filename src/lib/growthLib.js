// src/lib/growthLib.js — pure validation and helpers for the growth features (no network).
import { parseAmount } from '../utils/commerceUtils';

export const HASHTAG_RE = /^[a-z0-9_]{3,30}$/;
export const USERNAME_RE = /^[a-z0-9._]{3,30}$/;

export const normalizeHashtag = (v) => String(v || '').trim().replace(/^#+/, '').toLowerCase();
export const normalizeUsername = (v) => String(v || '').trim().replace(/^@+/, '').toLowerCase();

export function validateChallenge(v) {
  const e = {};
  const len = (k, lo, hi, label) => { const s = String(v[k] || '').trim(); if (s.length < lo) e[k] = `${label} must be at least ${lo} characters.`; else if (s.length > hi) e[k] = `${label} must be at most ${hi} characters.`; };
  len('title', 5, 120, 'Title');
  len('description', 20, 2000, 'Description');
  if (!HASHTAG_RE.test(normalizeHashtag(v.hashtag))) e.hashtag = 'Use 3–30 letters, numbers or underscores.';
  if (v.rules && String(v.rules).length > 4000) e.rules = 'Rules must be at most 4000 characters.';
  if (v.prize_description && String(v.prize_description).length > 500) e.prize_description = 'Prize must be at most 500 characters.';
  if (!v.business_id) e.business_id = 'Choose the sponsoring business.';
  if (!v.package_code) e.package_code = 'Choose a package.';
  const s = new Date(v.starts_at), en = new Date(v.ends_at);
  if (!v.starts_at || Number.isNaN(s.getTime())) e.starts_at = 'Choose a start date.';
  if (!v.ends_at || Number.isNaN(en.getTime())) e.ends_at = 'Choose an end date.';
  else if (!e.starts_at && en <= s) e.ends_at = 'The end must be after the start.';
  return e;
}

export function buildChallengeRow(v, userId, { submit } = {}) {
  const t = (x) => { const s = String(x ?? '').trim(); return s === '' ? null : s; };
  return {
    ...(userId ? { owner_user_id: userId } : {}),
    business_id: v.business_id, title: String(v.title).trim(), hashtag: normalizeHashtag(v.hashtag),
    description: String(v.description).trim(), rules: t(v.rules), prize_description: t(v.prize_description),
    cover_url: t(v.cover_url), package_code: v.package_code,
    starts_at: new Date(v.starts_at).toISOString(), ends_at: new Date(v.ends_at).toISOString(),
    status: submit ? 'pending_review' : 'draft',
  };
}

export function validateScheduled(v, now = new Date()) {
  const e = {};
  const text = String(v.caption || '').trim();
  if (!text && !(v.media_urls || []).length) e.caption = 'Write something or add a photo.';
  if (text.length > 2000) e.caption = 'Captions can be at most 2000 characters.';
  const at = new Date(v.publish_at);
  if (!v.publish_at || Number.isNaN(at.getTime())) e.publish_at = 'Choose when to publish.';
  else if (at.getTime() < now.getTime() + 5 * 60 * 1000) e.publish_at = 'Pick a time at least 5 minutes from now.';
  else if (at.getTime() > now.getTime() + 90 * 24 * 3600 * 1000) e.publish_at = 'You can schedule up to 90 days ahead.';
  return e;
}

export function validateWithdrawal(amount, phone, wallet) {
  const n = parseAmount(amount);
  if (!Number.isInteger(n) || n < 1) return 'Enter a whole amount.';
  if (wallet && n > Number(wallet.withdrawable_kes || 0)) return 'That is more than your withdrawable balance.';
  if (wallet && wallet.min_withdrawal_kes && n < Number(wallet.min_withdrawal_kes)) return `The minimum withdrawal is KES ${wallet.min_withdrawal_kes}.`;
  if (!phone) return 'Enter the M-Pesa number to pay.';
  return '';
}

/** Whole-number progress (0–100) towards the withdrawal threshold, from server-provided numbers only. */
export function thresholdProgress(wallet) {
  const have = Number(wallet?.pending_kes || 0) + Number(wallet?.withdrawable_kes || 0);
  const need = Number(wallet?.threshold_kes || 0);
  if (!need) return 100;
  return Math.max(0, Math.min(100, Math.floor((have / need) * 100)));
}
