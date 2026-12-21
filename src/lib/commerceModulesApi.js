// src/lib/commerceModulesApi.js
// Data layer for digital products, tips, paid communities, business tools, workshops, jobs, classifieds and
// competitions. Contracts: the authoritative commerce handoff (20 Dec 2026).
//  - Listings are created/edited by the owner with RLS-checked inserts (status draft or pending_review only).
//  - Every payable action goes through its feature RPC, which returns the intent; the client never sets an amount.
//  - Nothing here marks anything paid, active or featured: the payment callback does that on the server.
import { supabase } from './supabaseClient';
import { callFunction } from './safaricomClient';
import { rpc, unwrap, ApiError, friendly, BackendUnavailable } from './commerceApi';
import { MODULES, buildRow, requireIntent } from './commerceModules';
import { sanitizeSearch } from '../utils/commerceUtils';

export const PAGE_SIZE = 12;

const isUndefinedColumn = (e) => e && e.code === '42703';

/** Reads with explicit columns; if a column is not present in this deployment, retries once with `*`. */
async function selectRows(table, cols, build) {
  let res = await build(supabase.from(table).select(cols, { count: 'exact' }));
  if (res.error && isUndefinedColumn(res.error)) res = await build(supabase.from(table).select('*', { count: 'exact' }));
  if (res.error) throw new ApiError(friendly(res.error), res.error.code);
  return res;
}

/* ── listings (browse / mine / detail / save) ──────────────────── */
export async function browse(modKey, { q = '', page = 0 } = {}) {
  const m = MODULES[modKey];
  const term = sanitizeSearch(q);
  const from = page * PAGE_SIZE;
  const { data, count } = await selectRows(m.table, m.listCols, (qb) => {
    let query = qb.in('status', m.publicStatuses);
    if (term) query = query.or(m.searchCols.map((c) => `${c}.ilike.%${term}%`).join(','));
    return query.order('created_at', { ascending: false }).range(from, from + PAGE_SIZE - 1);
  });
  return { rows: data || [], total: count || 0 };
}

export async function mine(modKey, userId) {
  const m = MODULES[modKey];
  const { data } = await selectRows(m.table, m.listCols, (qb) => qb.eq(m.ownerCol, userId).order('created_at', { ascending: false }).limit(100));
  return data || [];
}

export async function getItem(modKey, id) {
  const m = MODULES[modKey];
  const { data } = await selectRows(m.table, m.listCols, (qb) => qb.eq('id', id).limit(1));
  return (data && data[0]) || null;
}

/** Creates (insert) or edits (update) a listing with the allowed initial/edit status only. */
export async function saveItem(modKey, values, userId, existingId, { submit = false } = {}) {
  const m = MODULES[modKey];
  const row = buildRow(m, values, { userId: existingId ? undefined : userId, submit });
  if (existingId) {
    return unwrap(await supabase.from(m.table).update(row).eq('id', existingId).select('id,status').single());
  }
  return unwrap(await supabase.from(m.table).insert(row).select('id,status').single());
}

/* ── payable actions (each returns { intent_id, ... }) ─────────── */
const intentRpc = async (name, args) => requireIntent(await rpc(name, args));

export const buyDigitalProduct   = (productId)   => intentRpc('commerce_buy_digital_product', { p_product_id: productId });
export const joinPaidCommunity   = (communityId) => intentRpc('commerce_join_paid_community', { p_community_id: communityId });
export const bookWorkshop        = (workshopId)  => intentRpc('commerce_book_workshop', { p_workshop_id: workshopId });
export const fundCompetition     = (id)          => intentRpc('commerce_fund_sponsored_competition', { p_competition_id: id });
export const featureJob          = (id, tier)    => intentRpc('commerce_feature_job', { p_job_id: id, p_tier: tier });
export const featureClassified   = (id, tier)    => intentRpc('commerce_feature_classified', { p_listing_id: id, p_tier: tier });

export function sendCreatorTip(creatorUserId, amount, message) {
  const n = Number(amount);
  if (!Number.isInteger(n) || n < 1 || n > 100000) throw new ApiError('Enter a whole amount between 1 and 100,000.', 'amount');
  return intentRpc('commerce_send_creator_tip', { p_creator_user_id: creatorUserId, p_amount: n, p_message: (message || '').trim().slice(0, 500) || null });
}

export function subscribeBusinessTools(businessId, planCode, billingPeriod) {
  return intentRpc('commerce_subscribe_business_tools', { p_business_id: businessId, p_plan_code: planCode, p_billing_period: billingPeriod });
}

/* ── digital products: private delivery asset + download ───────── */
const MAX_ASSET_BYTES = 100 * 1024 * 1024;
const safeName = (n) => String(n || 'file').normalize('NFKD').replace(/[^\w.-]+/g, '_').replace(/^\.+/, '').slice(-80) || 'file';

/** Uploads to the PRIVATE bucket with progress (no short global timeout), then registers it through the RPC.
 *  The object key is never shown in the UI. */
export async function uploadDeliveryFile({ file, productId, userId, onProgress }) {
  if (!file) throw new ApiError('Choose a file first.', 'file');
  if (file.size > MAX_ASSET_BYTES) throw new ApiError('The file must be under 100 MB.', 'size');
  const { data: sess } = await supabase.auth.getSession();
  const token = sess?.session?.access_token;
  if (!token) throw new ApiError('Your session has expired. Please sign in again.', 'auth');
  const key = `${userId}/${productId}/${Date.now()}-${safeName(file.name)}`;
  const url = `${process.env.REACT_APP_SUPABASE_URL}/storage/v1/object/digital-products/${key.split('/').map(encodeURIComponent).join('/')}`;
  await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('apikey', process.env.REACT_APP_SUPABASE_ANON_KEY);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new ApiError('The upload was rejected. Check the file and try again.', `http_${xhr.status}`)));
    xhr.onerror = () => reject(new ApiError('Network problem during upload. Try again.', 'network'));
    xhr.send(file);
  });
  return rpc('digital_product_set_asset', { p_product_id: productId, p_object_key: key, p_external_url: null });
}

export function setExternalDeliveryUrl(productId, url) {
  const v = String(url || '').trim();
  let ok = false;
  try { ok = new URL(v).protocol === 'https:'; } catch { ok = false; }
  if (!ok) throw new ApiError('Enter a full link starting with https://', 'url');
  return rpc('digital_product_set_asset', { p_product_id: productId, p_object_key: null, p_external_url: v });
}

/** Asks the server for a fresh, short-lived link. Only https links are ever returned to the UI. */
export async function requestDelivery(orderId) {
  try {
    const r = await callFunction('commerce-deliver-digital-product', { order_id: orderId });
    let ok = false;
    try { ok = new URL(r?.delivery_url).protocol === 'https:'; } catch { ok = false; }
    if (!r?.success || !ok) throw new ApiError('The download link could not be created. Try again.', 'delivery');
    return { url: r.delivery_url, expiresIn: r.expires_in ?? null };
  } catch (e) {
    if (e?.code === 'http_404') throw new BackendUnavailable('commerce-deliver-digital-product');
    if (e instanceof ApiError) throw e;
    throw new ApiError(e?.message || 'The download link could not be created.', e?.code);
  }
}

const BUYER_KEYS = ['buyer_user_id', 'buyer_id', 'user_id'];
/** The buyer's own purchases. RLS limits rows; the buyer-key filter keeps an admin's library personal. */
export async function myDigitalOrders(userId) {
  const { data, error } = await supabase.from('digital_product_orders').select('*').order('created_at', { ascending: false }).limit(100);
  if (error) throw new ApiError(friendly(error), error.code);
  const rows = (data || []).filter((r) => { const k = BUYER_KEYS.find((x) => x in r); return !k || r[k] === userId; });
  const ids = [...new Set(rows.map((r) => r.product_id).filter(Boolean))];
  let titles = {};
  if (ids.length) {
    const { data: ps } = await supabase.from('digital_products').select('id,title,cover_url,product_type').in('id', ids);
    titles = Object.fromEntries((ps || []).map((p) => [p.id, p]));
  }
  return rows.map((r) => ({ ...r, product: titles[r.product_id] || null }));
}

/* ── people lookup for tips ────────────────────────────────────── */
export async function findCreator(username) {
  const u = String(username || '').trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9._]{2,30}$/.test(u)) return null;
  const { data, error } = await supabase.from('profiles').select('id,username,display_name,avatar_url').eq('username', u).maybeSingle();
  if (error) throw new ApiError(friendly(error), error.code);
  return data || null;
}
