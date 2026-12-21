// src/lib/commerceApi.js
// Single data layer for the revenue modules.
//  - Reads and owner-editable drafts use Row Level Security directly.
//  - Everything financial or state-changing beyond what RLS allows goes through trusted database
//    functions (RPC) or Edge Functions. Those are specified in docs/REVENUE_BACKEND_CONTRACT.md.
//  - If a backend function is not deployed yet, calls fail with BackendUnavailable so screens can say so
//    instead of breaking.
import { supabase } from './supabaseClient';
import { callFunction } from './safaricomClient';
import { sanitizeSearch, slugify, withSuffix, parseAmount } from '../utils/commerceUtils';

/* ── errors ────────────────────────────────────────────────────── */
export class ApiError extends Error {
  constructor(message, code) { super(message); this.name = 'ApiError'; this.code = code; }
}
export class BackendUnavailable extends ApiError {
  constructor(name) {
    super('This feature is being enabled on the server. Please try again shortly.', 'backend_unavailable');
    this.name = 'BackendUnavailable';
    this.fn = name;
  }
}

export function friendly(error) {
  const msg = error?.message || '';
  const code = error?.code || '';
  if (code === 'PGRST301' || code === 'PGRST303' || /jwt (is )?expired|invalid jwt|jwt expired|not authenticated/i.test(msg)) {
    return 'Your session has expired. Please sign in again.';
  }
  if (/timeout|timed out|aborted/i.test(msg)) return 'The request timed out. Check your connection and try again.';
  if (code === '42501' || /row-level security|permission denied/i.test(msg)) {
    if (/not signed in/i.test(msg)) return 'Please sign in again.';
    if (/does not belong/i.test(msg)) return 'That business does not belong to your account.';
    if (/admin-controlled|admin only|administrator/i.test(msg)) return msg;
    return 'You do not have permission to do that.';
  }
  if (code === '54000' || /too many/i.test(msg)) return 'Too many requests. Please wait a moment and try again.';
  if (code === '23505') return 'That already exists.';
  if (code === '23514') return 'Some values are not allowed. Please review the form.';
  if (code === '23503') return 'A linked record no longer exists.';
  if (code === 'P0001' || code === '22023') return msg || 'The request was not valid.';
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return 'Network problem. Check your connection and try again.';
  return 'Something went wrong. Please try again.';
}

const isMissingFn = (e) => e && (e.code === 'PGRST202' || /Could not find the function|schema cache/i.test(e.message || ''));

export async function rpc(name, args = {}) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    if (isMissingFn(error)) throw new BackendUnavailable(name);
    throw new ApiError(friendly(error), error.code);
  }
  return data;
}

export function unwrap({ data, error }) {
  if (error) throw new ApiError(friendly(error), error.code);
  return data;
}

/** Stable, collision-resistant key for one user action. Generate it once per action and reuse it on retries. */
export function newEventKey() {
  try { if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, ''); } catch { /* fall through */ }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

/* ── business profiles ─────────────────────────────────────────── */
const BUSINESS_COLS = 'id,owner_user_id,business_name,slug,category,description,logo_url,cover_url,website_url,public_email,public_phone,whatsapp_phone,country_code,city,address,is_published,verification_status,moderation_status,verified_at,created_at,updated_at';

export async function getMyBusinesses(userId) {
  return unwrap(await supabase.from('business_profiles').select(BUSINESS_COLS)
    .eq('owner_user_id', userId).order('created_at', { ascending: true })) || [];
}

export async function getBusinessBySlug(slug) {
  return unwrap(await supabase.from('business_profiles').select(BUSINESS_COLS).eq('slug', slug).maybeSingle());
}

/** Owner create/update. Moderation, verification and publishing rules are enforced by the database. */
export async function saveBusiness(values, userId, id) {
  const row = {
    business_name:  values.business_name.trim(),
    category:       values.category,
    description:    (values.description || '').trim() || null,
    logo_url:       values.logo_url || null,
    cover_url:      values.cover_url || null,
    website_url:    (values.website_url || '').trim() || null,
    public_email:   (values.public_email || '').trim().toLowerCase() || null,
    public_phone:   (values.public_phone || '').trim() || null,
    whatsapp_phone: (values.whatsapp_phone || '').trim() || null,
    country_code:   values.country_code,
    city:           (values.city || '').trim() || null,
    address:        (values.address || '').trim() || null,
  };
  if (id) {
    return unwrap(await supabase.from('business_profiles').update(row).eq('id', id).select(BUSINESS_COLS).single());
  }
  // new profile: always unpublished, pending moderation (the database enforces this too)
  const base = slugify(row.business_name);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const slug = attempt === 0 ? (base.length >= 3 ? base : withSuffix(base)) : withSuffix(base);
    const res = await supabase.from('business_profiles')
      .insert({ ...row, slug, owner_user_id: userId, is_published: false, verification_status: 'unverified', moderation_status: 'pending' })
      .select(BUSINESS_COLS).single();
    if (!res.error) return res.data;
    if (res.error.code !== '23505') throw new ApiError(friendly(res.error), res.error.code);
  }
  throw new ApiError('Could not reserve a unique web address. Try a slightly different name.', '23505');
}

export async function setBusinessPublished(id, published) {
  return unwrap(await supabase.from('business_profiles').update({ is_published: !!published }).eq('id', id).select(BUSINESS_COLS).single());
}

/* ── directory ─────────────────────────────────────────────────── */
export const DIRECTORY_PAGE = 12;

export async function searchDirectory({ q = '', category = '', country = '', city = '', verifiedOnly = false, page = 0 } = {}) {
  let query = supabase.from('business_profiles')
    .select('id,business_name,slug,category,description,logo_url,country_code,city,verification_status', { count: 'exact' })
    .eq('is_published', true).eq('moderation_status', 'approved');
  const term = sanitizeSearch(q);
  if (term) query = query.or(`business_name.ilike.%${term}%,description.ilike.%${term}%,category.ilike.%${term}%`);
  if (category) query = query.eq('category', category);
  if (country) query = query.eq('country_code', country);
  const cityTerm = sanitizeSearch(city);
  if (cityTerm) query = query.ilike('city', `%${cityTerm}%`);
  if (verifiedOnly) query = query.eq('verification_status', 'verified');
  const from = page * DIRECTORY_PAGE;
  const { data, error, count } = await query
    .order('verification_status', { ascending: false })
    .order('business_name', { ascending: true })
    .range(from, from + DIRECTORY_PAGE - 1);
  if (error) throw new ApiError(friendly(error), error.code);
  return { rows: data || [], total: count || 0 };
}

/* ── leads ─────────────────────────────────────────────────────── */
export async function createLead({ businessId, userId, name, email, phone, message, consent, source = 'directory' }) {
  if (!consent) throw new ApiError('Please agree to be contacted so the business can reply.', 'consent');
  const row = {
    business_id: businessId, created_by: userId, source, consent_to_contact: true,
    lead_name: (name || '').trim() || null, lead_email: (email || '').trim().toLowerCase() || null,
    lead_phone: (phone || '').trim() || null, message: message.trim(),
  };
  const { error } = await supabase.from('business_leads').insert(row);
  if (error) throw new ApiError(friendly(error), error.code);
}

export async function getLeadsForBusinesses(businessIds, { status = '', page = 0, size = 25 } = {}) {
  if (!businessIds?.length) return { rows: [], total: 0 };
  let q = supabase.from('business_leads').select('*', { count: 'exact' }).in('business_id', businessIds);
  if (status) q = q.eq('status', status);
  const from = page * size;
  const { data, error, count } = await q.order('created_at', { ascending: false }).range(from, from + size - 1);
  if (error) throw new ApiError(friendly(error), error.code);
  return { rows: data || [], total: count || 0 };
}

export const setLeadStatus  = (leadId, status) => rpc('business_lead_set_status', { p_lead_id: leadId, p_status: status });
export const unlockLead     = (leadId) => rpc('commerce_unlock_lead', { p_lead_id: leadId });

/* ── sponsored campaigns ───────────────────────────────────────── */
const CAMPAIGN_COLS = 'id,business_id,owner_user_id,title,description,creative_url,destination_url,placement,objective,target_rules,total_budget,daily_budget,currency,starts_at,ends_at,status,moderation_note,reviewed_at,created_at,updated_at';

export async function listMyCampaigns(userId) {
  return unwrap(await supabase.from('sponsored_campaigns').select(CAMPAIGN_COLS)
    .eq('owner_user_id', userId).order('created_at', { ascending: false })) || [];
}

export async function getCampaign(id) {
  return unwrap(await supabase.from('sponsored_campaigns').select(CAMPAIGN_COLS).eq('id', id).maybeSingle());
}

/** Owner edits. Rules enforced by the guard trigger: owners may only leave a campaign in
 *  draft / pending_review / paused / cancelled; approval and activation are admin/system actions.
 *  Any content edit to a non-draft campaign sends it back for review. */
export async function saveCampaign(values, userId, existing) {
  const row = {
    business_id:     values.business_id,
    title:           values.title.trim(),
    description:     (values.description || '').trim() || null,
    creative_url:    values.creative_url || null,
    destination_url: (values.destination_url || '').trim() || null,
    placement:       values.placement,
    objective:       values.objective,
    total_budget:    parseAmount(values.total_budget),
    daily_budget:    values.daily_budget === '' || values.daily_budget == null ? null : parseAmount(values.daily_budget),
    starts_at:       values.starts_at ? new Date(values.starts_at).toISOString() : null,
    ends_at:         values.ends_at ? new Date(values.ends_at).toISOString() : null,
  };
  if (!existing) {
    return unwrap(await supabase.from('sponsored_campaigns')
      .insert({ ...row, owner_user_id: userId, status: 'draft' }).select(CAMPAIGN_COLS).single());
  }
  const nextStatus = existing.status === 'draft' ? 'draft' : 'pending_review';
  return unwrap(await supabase.from('sponsored_campaigns')
    .update({ ...row, status: nextStatus }).eq('id', existing.id).select(CAMPAIGN_COLS).single());
}

export async function setCampaignStatus(id, status) {   // submit (pending_review), pause, cancel
  return unwrap(await supabase.from('sponsored_campaigns').update({ status }).eq('id', id).select(CAMPAIGN_COLS).single());
}

export const resumeCampaign = (id) => rpc('sponsored_campaign_resume', { p_campaign_id: id });
export const fundCampaign   = (id) => rpc('commerce_fund_sponsored_campaign', { p_campaign_id: id });

export async function campaignStats(id) {
  try { return await rpc('sponsored_campaign_stats', { p_campaign_id: id }); }
  catch (e) {
    if (!(e instanceof BackendUnavailable)) throw e;
    // fallback: counts only (spend is calculated by the server)
    const count = async (type) => {
      const { count: c } = await supabase.from('sponsored_campaign_events')
        .select('id', { count: 'exact', head: true }).eq('campaign_id', id).eq('event_type', type);
      return c || 0;
    };
    const [impressions, clicks, leads, conversions] = await Promise.all([count('impression'), count('click'), count('lead'), count('conversion')]);
    return { impressions, clicks, leads, conversions, spent: null, funded: null, fallback: true };
  }
}

export async function getSponsoredPlacements(placement, limit = 3) {
  try {
    const data = await rpc('sponsored_get_placements', { p_placement: placement, p_limit: limit });
    return Array.isArray(data) ? data : [];
  } catch { return []; }          // ads must never break the feed
}

/** Reports an impression/click. The key is stable for the action, so the one automatic retry can never double-charge:
 *  the server de-duplicates on (campaign, type, key). Failures are swallowed so ads never break a screen. */
export async function recordSponsoredEvent(campaignId, type, eventKey) {
  const args = { p_campaign_id: campaignId, p_event_type: type, p_event_key: eventKey };
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const { data, error } = await supabase.rpc('sponsored_record_event', args);
      if (!error) return data;
      if (isMissingFn(error) || ['42501', '54000', 'P0001', '22023'].includes(error.code)) return null;   // definitive: do not retry
    } catch { /* network: retry once with the same key */ }
    if (attempt === 0) await new Promise((r) => setTimeout(r, 1500));
  }
  return null;
}

/* ── commerce payments ─────────────────────────────────────────── */
export async function getIntent(id) {
  return unwrap(await supabase.from('commerce_payment_intents')
    .select('id,module,order_id,amount,currency,status,provider_reference,provider_payload,paid_at,created_at').eq('id', id).maybeSingle());
}

export function watchIntent(id, onRow) {
  let stopped = false, timer = null, busy = false, ticks = 0;
  const poll = async () => {
    if (stopped || busy) return;
    busy = true;
    try { const r = await getIntent(id); if (r && !stopped) onRow(r); } catch { /* retry */ }
    busy = false;
    if (!stopped) { ticks += 1; timer = setTimeout(poll, ticks < 20 ? 3000 : 8000); }
  };
  poll();
  const ch = supabase.channel(`intent-${id}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'commerce_payment_intents', filter: `id=eq.${id}` },
      (m) => { if (!stopped && m?.new) onRow({ ...m.new }); })
    .subscribe();
  return () => { stopped = true; clearTimeout(timer); supabase.removeChannel(ch); };
}

/** Wire values for `commerce-pay-start`'s `method`. Matches docs/REVENUE_BACKEND_CONTRACT.md §2.1.
 *  The owner hand-off example shows "mpesa"; if the deployed function expects that instead, change ONLY this map
 *  (see docs/INTEGRATION_REPORT.md, item 1). */
export const PAY_METHOD_WIRE = { stk_push: 'stk_push', dynamic_qr: 'dynamic_qr' };

/** Starts STK Push or Dynamic QR for an intent. Amount comes from the server-side intent only. */
export async function startCommercePayment({ intentId, method, phone }) {
  try {
    return await callFunction('commerce-pay-start', { intent_id: intentId, method: PAY_METHOD_WIRE[method] || method, ...(phone ? { phone } : {}) });
  } catch (e) {
    if (e?.code === 'http_404') throw new BackendUnavailable('commerce-pay-start');
    throw e;
  }
}

/* ── admin ─────────────────────────────────────────────────────── */
const MODERATION = {
  business:  { table: 'business_profiles',  statusCol: 'moderation_status', pending: 'pending',        approve: 'approved', reject: 'rejected', titleCol: 'business_name' },
  campaign:  { table: 'sponsored_campaigns', statusCol: 'status',           pending: 'pending_review', approve: 'approved', reject: 'rejected', titleCol: 'title', reviewCols: true },
  listing:   { table: 'service_listings',    statusCol: 'status',           pending: 'pending_review', approve: 'active',   reject: 'rejected', titleCol: 'title', reviewCols: true },
  event:     { table: 'platform_events',     statusCol: 'status',           pending: 'pending_review', approve: 'published',reject: 'rejected', titleCol: 'title' },
  brand:     { table: 'brand_campaigns',     statusCol: 'status',           pending: 'pending_review', approve: 'open',     reject: 'rejected', titleCol: 'title' },
};
export const MODERATION_KINDS = Object.keys(MODERATION);

export async function adminQueue(kind, { status, limit = 50 } = {}) {
  const m = MODERATION[kind];
  const { data, error } = await supabase.from(m.table).select('*')
    .eq(m.statusCol, status || m.pending).order('created_at', { ascending: true }).limit(limit);
  if (error) throw new ApiError(friendly(error), error.code);
  return data || [];
}

export async function adminCount(kind) {
  const m = MODERATION[kind];
  const { count } = await supabase.from(m.table).select('id', { count: 'exact', head: true }).eq(m.statusCol, m.pending);
  return count || 0;
}

/** Moderation always goes through the audited, server-authorised RPC. There is deliberately no direct-table fallback:
 *  if the RPC is unavailable the admin sees a clear message instead of an unaudited write. */
export const adminDecide = (kind, id, decision, note) =>
  rpc('admin_moderate_commerce', { p_kind: kind, p_id: id, p_decision: decision, p_note: note || null });

export async function adminSetBusinessState(id, patch, adminId) {
  const row = { ...patch };
  if (patch.verification_status === 'verified') { row.verified_at = new Date().toISOString(); row.verified_by = adminId; }
  return unwrap(await supabase.from('business_profiles').update(row).eq('id', id).select('id').single());
}

export async function getSettings() {
  return unwrap(await supabase.from('monetisation_settings').select('setting_key,setting_value,updated_at')) || [];
}

export async function saveSetting(key, value, adminId) {
  return unwrap(await supabase.from('monetisation_settings')
    .upsert({ setting_key: key, setting_value: { value }, updated_by: adminId, updated_at: new Date().toISOString() }, { onConflict: 'setting_key' })
    .select('setting_key').single());
}

export async function adminList(table, { limit = 100, order = 'created_at', filter } = {}) {
  let q = supabase.from(table).select('*');
  if (filter) Object.entries(filter).forEach(([k, v]) => { q = q.eq(k, v); });
  const { data, error } = await q.order(order, { ascending: false }).limit(limit);
  if (error) throw new ApiError(friendly(error), error.code);
  return data || [];
}

export const adminReviewSettlement = (id, decision, reference, note) =>
  rpc('admin_review_settlement', { p_settlement_id: id, p_decision: decision, p_payout_reference: reference || null, p_note: note || null });
export const adminResolveDispute = (id, resolution, note) =>
  rpc('admin_resolve_dispute', { p_dispute_id: id, p_resolution: resolution, p_note: note || null });
export const adminRevenueSummary = () => rpc('admin_revenue_summary', {});

/* ── backend contract check (admin diagnostics) ────────────────── */
export const CONTRACT = {
  core: [
    'admin_moderate_commerce', 'admin_resolve_dispute', 'admin_revenue_summary', 'admin_review_settlement',
    'business_lead_set_status', 'commerce_fund_sponsored_campaign', 'commerce_unlock_lead',
    'sponsored_campaign_resume', 'sponsored_campaign_stats', 'sponsored_get_placements', 'sponsored_record_event',
  ],
  expansion: [
    'commerce_buy_digital_product', 'commerce_send_creator_tip', 'commerce_join_paid_community',
    'commerce_subscribe_business_tools', 'commerce_book_workshop', 'commerce_feature_job',
    'commerce_feature_classified', 'commerce_fund_sponsored_competition', 'digital_product_set_asset',
  ],
  growth: [
    'cosmetics_catalog', 'commerce_buy_cosmetic', 'cosmetic_equip', 'cosmetic_unequip', 'get_equipped_cosmetics',
    'premium_username_quote', 'commerce_claim_premium_username', 'gifts_catalog', 'send_gift', 'my_gift_wallet',
    'my_gift_history', 'request_gift_withdrawal', 'admin_list_gift_withdrawals', 'admin_review_gift_withdrawal',
    'promotion_packages_list', 'commerce_create_promotion', 'my_promotions', 'challenge_packages_list',
    'challenges_live', 'challenge_detail', 'commerce_fund_challenge', 'get_sponsor_banner', 'admin_review_challenge',
    'my_entitlements', 'my_profile_analytics', 'schedule_post', 'my_scheduled_posts', 'cancel_scheduled_post',
    'business_bundles_list', 'commerce_buy_business_bundle', 'my_bundle_purchases', 'public_fee_schedule',
  ],
  functions: ['commerce-pay-start', 'commerce-deliver-digital-product'],
};

/** Checks whether an RPC exists WITHOUT running it. A deliberately unknown argument name can never match a real
 *  signature, so PostgREST refuses before executing anything; for an existing function its error hint names the
 *  real signature. */
export async function probeRpc(name) {
  try {
    const { error } = await supabase.rpc(name, { __contract_probe__: true });
    if (!error) return { name, state: 'present', signature: '' };
    if (error.code === 'PGRST202') {
      const m = new RegExp(`${name}\\(([^)]*)\\)`).exec(`${error.hint || ''} ${error.details || ''}`);
      return m ? { name, state: 'present', signature: m[1].trim() || '(no arguments)' } : { name, state: 'missing', signature: '' };
    }
    return { name, state: 'present', signature: '' };      // any other error means the name resolved
  } catch (e) { return { name, state: 'unknown', signature: '', note: e?.message || 'Network error' }; }
}

/** CORS preflight only: it never invokes the function body. 404 = not deployed. */
export async function probeFunction(name) {
  const base = process.env.REACT_APP_SUPABASE_URL;
  if (!base) return { name, state: 'unknown', signature: '', note: 'No project URL configured' };
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch(`${base}/functions/v1/${name}`, { method: 'OPTIONS', signal: ctl.signal });
    return { name, state: res.status === 404 ? 'missing' : 'present', signature: '', note: `HTTP ${res.status}` };
  } catch (e) { return { name, state: 'unknown', signature: '', note: 'Could not reach the function endpoint' }; }
  finally { clearTimeout(t); }
}

export async function checkContract() {
  const [core, expansion, growth, functions] = await Promise.all([
    Promise.all(CONTRACT.core.map(probeRpc)),
    Promise.all(CONTRACT.expansion.map(probeRpc)),
    Promise.all(CONTRACT.growth.map(probeRpc)),
    Promise.all(CONTRACT.functions.map(probeFunction)),
  ]);
  return { core, expansion, growth, functions };
}
