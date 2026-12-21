// src/lib/growthApi.js
// Frontend side of the Growth & Revenue contract (see CHATGPT_GROWTH_BACKEND_HANDOFF.md, delivered separately).
// Rules: amounts and prices always come from the server; payable actions return an intent that is paid through
// the existing commerce-pay-start flow; if a function is not deployed yet the call raises BackendUnavailable and the
// screen shows a friendly "being enabled" state instead of breaking.
import { supabase } from './supabaseClient';
import { rpc, unwrap, ApiError, friendly } from './commerceApi';
import { requireIntent } from './commerceModules';
import { buildChallengeRow, normalizeUsername, USERNAME_RE } from './growthLib';
import { groupEquipped } from './cosmeticsLib';

const list = async (name, args = {}) => { const d = await rpc(name, args); return Array.isArray(d) ? d : []; };
const intent = async (name, args) => requireIntent(await rpc(name, args));

/* ── 1. cosmetics ─────────────────────────────────────────────── */
export const getCosmeticsCatalog = () => list('cosmetics_catalog');
export const buyCosmetic = (itemId) => intent('commerce_buy_cosmetic', { p_item_id: itemId });
export const equipCosmetic = (itemId) => rpc('cosmetic_equip', { p_item_id: itemId });
export const unequipCosmetic = (kind) => rpc('cosmetic_unequip', { p_kind: kind });

export async function getEquippedCosmetics(userIds) {
  const ids = [...new Set((userIds || []).filter(Boolean))].slice(0, 50);
  if (!ids.length) return {};
  return groupEquipped(await list('get_equipped_cosmetics', { p_user_ids: ids }), ids);
}

export async function quotePremiumUsername(username) {
  const u = normalizeUsername(username);
  if (!USERNAME_RE.test(u)) throw new ApiError('Use 3–30 letters, numbers, dots or underscores.', 'username');
  const r = await rpc('premium_username_quote', { p_username: u });
  return Array.isArray(r) ? r[0] : r;
}
export function claimPremiumUsername(username) {
  const u = normalizeUsername(username);
  if (!USERNAME_RE.test(u)) throw new ApiError('Use 3–30 letters, numbers, dots or underscores.', 'username');
  return intent('commerce_claim_premium_username', { p_username: u });
}

/* ── 3. gifts ─────────────────────────────────────────────────── */
export const getGiftCatalog = () => list('gifts_catalog');
export function sendGift({ targetType, targetId, giftCode, quantity = 1 }) {
  const q = Number(quantity);
  if (!Number.isInteger(q) || q < 1 || q > 20) throw new ApiError('Choose between 1 and 20.', 'quantity');
  return rpc('send_gift', { p_target_type: targetType, p_target_id: targetId, p_gift_code: giftCode, p_quantity: q });
}
export async function getGiftWallet() { const r = await rpc('my_gift_wallet', {}); return Array.isArray(r) ? r[0] : r; }
export const getGiftHistory = (limit = 30, offset = 0) => list('my_gift_history', { p_limit: limit, p_offset: offset });
export function requestGiftWithdrawal(amountKes, phone) {
  const n = Number(amountKes);
  if (!Number.isInteger(n) || n < 1) throw new ApiError('Enter a whole amount.', 'amount');
  return rpc('request_gift_withdrawal', { p_amount_kes: n, p_phone: phone });
}
export const adminListGiftWithdrawals = (status = 'pending') => list('admin_list_gift_withdrawals', { p_status: status });
export const adminReviewGiftWithdrawal = (id, decision, note, receipt) =>
  rpc('admin_review_gift_withdrawal', { p_id: id, p_decision: decision, p_note: note || null, p_receipt: receipt || null });

/* ── 2. promotion ─────────────────────────────────────────────── */
export const listPromotionPackages = (targetType) => list('promotion_packages_list', { p_target_type: targetType });
export const createPromotion = (targetType, targetId, packageCode) =>
  intent('commerce_create_promotion', { p_target_type: targetType, p_target_id: targetId, p_package_code: packageCode });
export const myPromotions = (limit = 30) => list('my_promotions', { p_limit: limit });

/* ── 4. brand challenges ──────────────────────────────────────── */
const CHALLENGE_COLS = 'id,owner_user_id,business_id,title,hashtag,description,rules,prize_description,cover_url,package_code,starts_at,ends_at,status,created_at';
export const listChallengePackages = () => list('challenge_packages_list');
export const liveChallenges = (limit = 20, offset = 0) => list('challenges_live', { p_limit: limit, p_offset: offset });
export async function challengeDetail(id) { const r = await rpc('challenge_detail', { p_id: id }); return Array.isArray(r) ? r[0] : r; }
export const fundChallenge = (id) => intent('commerce_fund_challenge', { p_challenge_id: id });
export async function getSponsorBanner(slot) { const r = await rpc('get_sponsor_banner', { p_slot: slot }); return (Array.isArray(r) ? r[0] : r) || null; }

export async function myChallenges(userId) {
  return unwrap(await supabase.from('brand_challenges').select(CHALLENGE_COLS).eq('owner_user_id', userId).order('created_at', { ascending: false }).limit(100)) || [];
}
export async function getMyChallenge(id) {
  return unwrap(await supabase.from('brand_challenges').select(CHALLENGE_COLS).eq('id', id).maybeSingle());
}
/** Owner insert/update with the allowed initial status only; funding and going live are server-side. */
export async function saveChallenge(values, userId, existingId, { submit = false } = {}) {
  const row = buildChallengeRow(values, existingId ? undefined : userId, { submit });
  const q = existingId ? supabase.from('brand_challenges').update(row).eq('id', existingId) : supabase.from('brand_challenges').insert(row);
  return unwrap(await q.select('id,status').single());
}
export async function adminPendingChallenges() {
  const { data, error } = await supabase.from('brand_challenges').select(CHALLENGE_COLS).eq('status', 'pending_review').order('created_at', { ascending: true }).limit(100);
  if (error) throw new ApiError(friendly(error), error.code);
  return data || [];
}
export const adminReviewChallenge = (id, decision, note) => rpc('admin_review_challenge', { p_id: id, p_decision: decision, p_note: note || null });

/* ── 5. premium perks ─────────────────────────────────────────── */
export async function getEntitlements() { const r = await rpc('my_entitlements', {}); return Array.isArray(r) ? r[0] : r; }
export async function getAnalytics(days = 28) { const r = await rpc('my_profile_analytics', { p_days: days }); return Array.isArray(r) ? r[0] : r; }
export function schedulePost({ caption, mediaUrls, publishAt }) {
  return rpc('schedule_post', { p_caption: String(caption || '').trim(), p_media_urls: mediaUrls || [], p_publish_at: new Date(publishAt).toISOString() });
}
export const myScheduledPosts = () => list('my_scheduled_posts');
export const cancelScheduledPost = (id) => rpc('cancel_scheduled_post', { p_id: id });

/* ── 6. business bundles ──────────────────────────────────────── */
export const listBundles = () => list('business_bundles_list');
export const buyBundle = (businessId, bundleCode) => intent('commerce_buy_business_bundle', { p_business_id: businessId, p_bundle_code: bundleCode });
export const myBundlePurchases = () => list('my_bundle_purchases');

/* ── 7. fees ──────────────────────────────────────────────────── */
export const feeSchedule = () => list('public_fee_schedule');

/* ── own content lists for the Promote screen ─────────────────── */
export async function myPromotableContent(userId, type) {
  if (type === 'post' || type === 'flash_video') {
    let q = supabase.from('posts').select('id,caption,media_urls,video_thumbnail,created_at,status').eq('user_id', userId).neq('status', 'deleted').neq('status', 'archived');
    q = type === 'flash_video' ? q.not('video_url', 'is', null) : q.is('video_url', null);
    return unwrap(await q.order('created_at', { ascending: false }).limit(30)) || [];
  }
  return [];
}
