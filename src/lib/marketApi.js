// src/lib/marketApi.js
// Data layer for affiliate, services marketplace, events/ticketing, brand campaigns and earnings.
// Same rules as commerceApi.js: row-level security for reads and owner drafts, trusted server functions
// (RPC) for money, status transitions, inventory and anything the database does not let a client write.
import { supabase } from './supabaseClient';
import { ApiError, BackendUnavailable, friendly, rpc, unwrap } from './commerceApi';
import { sanitizeSearch, parseAmount } from '../utils/commerceUtils';

const PAGE = 12;
const fail = (error) => { throw new ApiError(friendly(error), error.code); };

/* ════════ AFFILIATE ════════ */
const PROGRAM_COLS = 'id,business_id,owner_user_id,name,description,commission_type,commission_value,currency,attribution_days,terms,status,starts_at,ends_at,created_at,updated_at';

export async function listMyPrograms(userId) {
  return unwrap(await supabase.from('affiliate_programs').select(`${PROGRAM_COLS}`).eq('owner_user_id', userId).order('created_at', { ascending: false })) || [];
}

export async function saveProgram(v, userId, existing) {
  const row = {
    business_id: v.business_id || null,
    name: v.name.trim(),
    description: (v.description || '').trim() || null,
    commission_type: v.commission_type,
    commission_value: parseAmount(v.commission_value),
    attribution_days: Math.floor(parseAmount(v.attribution_days)),
    terms: (v.terms || '').trim() || null,
    starts_at: v.starts_at ? new Date(v.starts_at).toISOString() : null,
    ends_at: v.ends_at ? new Date(v.ends_at).toISOString() : null,
  };
  if (!existing) return unwrap(await supabase.from('affiliate_programs').insert({ ...row, owner_user_id: userId, status: 'draft' }).select(PROGRAM_COLS).single());
  return unwrap(await supabase.from('affiliate_programs').update(row).eq('id', existing.id).select(PROGRAM_COLS).single());
}

export async function setProgramStatus(id, status) {
  return unwrap(await supabase.from('affiliate_programs').update({ status }).eq('id', id).select(PROGRAM_COLS).single());
}

export const programStats = (id) => rpc('affiliate_program_stats', { p_program_id: id }).catch((e) => { if (e instanceof BackendUnavailable) return null; throw e; });

export async function listOpenPrograms({ q = '', page = 0 } = {}) {
  let query = supabase.from('affiliate_programs')
    .select(`${PROGRAM_COLS},business_profiles(business_name,slug,logo_url)`, { count: 'exact' }).eq('status', 'active');
  const t = sanitizeSearch(q);
  if (t) query = query.or(`name.ilike.%${t}%,description.ilike.%${t}%`);
  const { data, error, count } = await query.order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
  if (error) fail(error);
  return { rows: data || [], total: count || 0 };
}

export const joinProgram = (programId) => rpc('affiliate_join_program', { p_program_id: programId });
export const myAffiliateLinks = () => rpc('affiliate_my_links', {});
export const trackReferralClick = (code, landing) => rpc('affiliate_track_click', { p_code: code, p_landing: landing || null });
export const attributeSignup = (code) => rpc('affiliate_attribute_signup', { p_code: code });

export async function myConversions(userId, limit = 50) {
  const { data, error } = await supabase.from('affiliate_conversions')
    .select('id,order_type,gross_amount,commission_amount,currency,status,converted_at,approved_at,paid_at,affiliate_referrals!inner(affiliate_user_id,program_id)')
    .eq('affiliate_referrals.affiliate_user_id', userId).order('converted_at', { ascending: false }).limit(limit);
  if (error) fail(error);
  return data || [];
}

export const adminReviewConversion = (id, decision, note) => rpc('admin_review_affiliate_conversion', { p_conversion_id: id, p_decision: decision, p_note: note || null });

/* ════════ SERVICES MARKETPLACE ════════ */
const LISTING_COLS = 'id,business_id,owner_user_id,title,description,category,media_urls,pricing_model,price,currency,delivery_mode,country_code,city,status,moderation_note,reviewed_at,created_at,updated_at';
const BIZ_EMBED = 'business_profiles(business_name,slug,logo_url,verification_status)';

export async function searchServices({ q = '', category = '', delivery = '', country = '', city = '', maxPrice = '', page = 0 } = {}) {
  let query = supabase.from('service_listings').select(`${LISTING_COLS},${BIZ_EMBED}`, { count: 'exact' }).eq('status', 'active');
  const t = sanitizeSearch(q);
  if (t) query = query.or(`title.ilike.%${t}%,description.ilike.%${t}%`);
  if (category) query = query.eq('category', category);
  if (delivery) query = query.in('delivery_mode', [delivery, 'both']);
  if (country) query = query.eq('country_code', country);
  const c = sanitizeSearch(city); if (c) query = query.ilike('city', `%${c}%`);
  const mp = parseAmount(maxPrice); if (mp > 0) query = query.lte('price', mp);
  const { data, error, count } = await query.order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
  if (error) fail(error);
  return { rows: data || [], total: count || 0 };
}

export async function getService(id) {
  return unwrap(await supabase.from('service_listings').select(`${LISTING_COLS},${BIZ_EMBED}`).eq('id', id).maybeSingle());
}

export async function listMyServices(userId) {
  return unwrap(await supabase.from('service_listings').select(`${LISTING_COLS},${BIZ_EMBED}`).eq('owner_user_id', userId).order('created_at', { ascending: false })) || [];
}

/** Owner statuses allowed by the database: draft / pending_review / paused / archived. Edits to a live or
 *  paused listing return it to review. */
export async function saveService(v, userId, existing) {
  const row = {
    business_id: v.business_id, title: v.title.trim(), description: v.description.trim(), category: v.category,
    media_urls: (v.media_urls || []).slice(0, 6), pricing_model: v.pricing_model,
    price: v.pricing_model === 'quote' ? null : parseAmount(v.price), delivery_mode: v.delivery_mode,
    country_code: v.country_code || null, city: (v.city || '').trim() || null,
  };
  if (!existing) return unwrap(await supabase.from('service_listings').insert({ ...row, owner_user_id: userId, status: 'draft' }).select(LISTING_COLS).single());
  const status = existing.status === 'draft' ? 'draft' : 'pending_review';
  return unwrap(await supabase.from('service_listings').update({ ...row, status }).eq('id', existing.id).select(LISTING_COLS).single());
}

export async function setServiceStatus(id, status) {
  return unwrap(await supabase.from('service_listings').update({ status }).eq('id', id).select(LISTING_COLS).single());
}

export const createServiceOrder = ({ listingId, quantity, description }) =>
  rpc('commerce_create_service_order', { p_listing_id: listingId, p_quantity: quantity, p_description: (description || '').trim() || null });

const ORDER_COLS = 'id,listing_id,business_id,buyer_user_id,seller_user_id,description,quantity,subtotal,platform_fee,seller_amount,currency,status,created_at,updated_at';
export async function listMyOrders(userId, role) {
  const col = role === 'seller' ? 'seller_user_id' : 'buyer_user_id';
  return unwrap(await supabase.from('service_orders')
    .select(`${ORDER_COLS},service_listings(title,media_urls),business_profiles(business_name)`).eq(col, userId).order('created_at', { ascending: false }).limit(100)) || [];
}
export async function getOrder(id) {
  return unwrap(await supabase.from('service_orders').select(`${ORDER_COLS},service_listings(title,media_urls),business_profiles(business_name,slug)`).eq('id', id).maybeSingle());
}
export async function getOrderEvents(id) {
  return unwrap(await supabase.from('service_order_events').select('id,event_type,note,created_at,actor_user_id').eq('order_id', id).order('created_at', { ascending: true })) || [];
}
export async function getOpenIntent(module, orderId) {
  const { data, error } = await supabase.from('commerce_payment_intents').select('id,status,amount,currency')
    .eq('module', module).eq('order_id', orderId).in('status', ['created', 'pending']).order('created_at', { ascending: false }).limit(1);
  if (error) fail(error);
  return data?.[0] || null;
}
export const orderAction = (orderId, action, note) => rpc('service_order_action', { p_order_id: orderId, p_action: action, p_note: (note || '').trim() || null });

export async function openDispute({ module, orderId, userId, reason, evidenceUrls = [] }) {
  const { error } = await supabase.from('commerce_disputes').insert({ module, order_id: orderId, opened_by: userId, reason: reason.trim(), evidence_urls: evidenceUrls.slice(0, 5) });
  if (error) fail(error);
}
export async function getDisputes(module, orderId) {
  return unwrap(await supabase.from('commerce_disputes').select('id,status,reason,resolution_note,created_at,resolved_at').eq('module', module).eq('order_id', orderId).order('created_at', { ascending: false })) || [];
}

/* ════════ EARNINGS ════════ */
export const sellerBalance = () => rpc('seller_balance', {}).catch((e) => { if (e instanceof BackendUnavailable) return null; throw e; });
export const requestSettlement = (amount) => rpc('seller_request_settlement', { p_amount: amount });
export async function listMySettlements(userId) {
  return unwrap(await supabase.from('seller_settlements').select('id,amount,currency,status,payout_reference,payout_method,requested_at,paid_at,notes').eq('payee_user_id', userId).order('requested_at', { ascending: false }).limit(50)) || [];
}
export async function listMyCommissions(userId) {
  return unwrap(await supabase.from('commission_entries').select('id,source_module,gross_amount,platform_amount,payee_amount,currency,status,payee_user_id,payer_user_id,created_at,paid_at').or(`payee_user_id.eq.${userId},payer_user_id.eq.${userId}`).order('created_at', { ascending: false }).limit(50)) || [];
}

/* ════════ EVENTS & TICKETING ════════ */
const EVENT_COLS = 'id,organizer_business_id,organizer_user_id,title,description,cover_url,venue_name,venue_address,city,country_code,is_online,online_url,starts_at,ends_at,currency,status,created_at,updated_at';
const TYPE_COLS = 'id,event_id,name,description,price,currency,quantity_total,quantity_sold,sales_start,sales_end,status';

export async function searchEvents({ q = '', city = '', country = '', online = '', page = 0 } = {}) {
  let query = supabase.from('platform_events').select(`${EVENT_COLS},event_ticket_types(price,quantity_total,quantity_sold,status),business_profiles(business_name,slug)`, { count: 'exact' }).eq('status', 'published').gte('ends_at', new Date().toISOString());
  const t = sanitizeSearch(q); if (t) query = query.or(`title.ilike.%${t}%,description.ilike.%${t}%,venue_name.ilike.%${t}%`);
  const c = sanitizeSearch(city); if (c) query = query.ilike('city', `%${c}%`);
  if (country) query = query.eq('country_code', country);
  if (online === 'online') query = query.eq('is_online', true); else if (online === 'in_person') query = query.eq('is_online', false);
  const { data, error, count } = await query.order('starts_at', { ascending: true }).range(page * PAGE, page * PAGE + PAGE - 1);
  if (error) fail(error);
  return { rows: data || [], total: count || 0 };
}

export async function getEvent(id) {
  return unwrap(await supabase.from('platform_events').select(`${EVENT_COLS},event_ticket_types(${TYPE_COLS}),business_profiles(business_name,slug,logo_url,verification_status)`).eq('id', id).maybeSingle());
}

export const createTicketOrder = ({ eventId, items, attendeeName, key }) =>
  rpc('commerce_create_ticket_order', { p_event_id: eventId, p_items: items, p_attendee_name: (attendeeName || '').trim() || null, p_idempotency_key: key });

export async function listMyTickets(userId) {
  const { data, error } = await supabase.from('event_tickets')
    .select('id,status,attendee_name,issued_at,used_at,event_ticket_types(name),event_ticket_orders!inner(id,event_id,buyer_user_id,status,platform_events(id,title,starts_at,ends_at,venue_name,city,cover_url,is_online))')
    .eq('event_ticket_orders.buyer_user_id', userId).order('issued_at', { ascending: false }).limit(100);
  if (error) fail(error);
  return data || [];
}
export const getTicketCode = (ticketId) => rpc('event_get_ticket_code', { p_ticket_id: ticketId });

export async function listMyEvents(userId) {
  return unwrap(await supabase.from('platform_events').select(`${EVENT_COLS},event_ticket_types(quantity_total,quantity_sold,price)`).eq('organizer_user_id', userId).order('starts_at', { ascending: false })) || [];
}
export async function getMyEvent(id) {
  return unwrap(await supabase.from('platform_events').select(`${EVENT_COLS},event_ticket_types(${TYPE_COLS})`).eq('id', id).maybeSingle());
}

/** Owner statuses allowed by the database: draft / pending_review / cancelled. */
export async function saveEvent(v, userId, existing) {
  const row = {
    organizer_business_id: v.organizer_business_id || null, title: v.title.trim(), description: (v.description || '').trim() || null,
    cover_url: v.cover_url || null, is_online: !!v.is_online, online_url: v.is_online ? v.online_url.trim() : null,
    venue_name: v.is_online ? null : (v.venue_name || '').trim() || null, venue_address: v.is_online ? null : (v.venue_address || '').trim() || null,
    city: (v.city || '').trim() || null, country_code: v.country_code || null,
    starts_at: new Date(v.starts_at).toISOString(), ends_at: new Date(v.ends_at).toISOString(),
  };
  if (!existing) return unwrap(await supabase.from('platform_events').insert({ ...row, organizer_user_id: userId, status: 'draft' }).select(EVENT_COLS).single());
  const status = existing.status === 'draft' ? 'draft' : 'pending_review';
  return unwrap(await supabase.from('platform_events').update({ ...row, status }).eq('id', existing.id).select(EVENT_COLS).single());
}
export async function setEventStatus(id, status) {
  return unwrap(await supabase.from('platform_events').update({ status }).eq('id', id).select(EVENT_COLS).single());
}

export async function saveTicketType(eventId, v, id) {
  const row = {
    name: v.name.trim(), description: (v.description || '').trim() || null, price: parseAmount(v.price), quantity_total: Math.floor(parseAmount(v.quantity_total)),
    sales_start: v.sales_start ? new Date(v.sales_start).toISOString() : null, sales_end: v.sales_end ? new Date(v.sales_end).toISOString() : null,
    status: v.status || 'active',
  };
  if (id) return unwrap(await supabase.from('event_ticket_types').update(row).eq('id', id).select(TYPE_COLS).single());
  return unwrap(await supabase.from('event_ticket_types').insert({ ...row, event_id: eventId }).select(TYPE_COLS).single());
}
export async function deleteTicketType(id) {
  const { error } = await supabase.from('event_ticket_types').delete().eq('id', id).eq('quantity_sold', 0);
  if (error) fail(error);
}

export async function listAttendees(eventId, limit = 300) {
  const { data, error } = await supabase.from('event_tickets')
    .select('id,status,attendee_name,issued_at,used_at,event_ticket_types(name),event_ticket_orders!inner(event_id,status)')
    .eq('event_ticket_orders.event_id', eventId).order('issued_at', { ascending: false }).limit(limit);
  if (error) fail(error);
  return data || [];
}

/** Server summary when deployed; otherwise a safe fallback computed from rows the organiser may read. */
export async function eventSalesReport(eventId, types = []) {
  try { return await rpc('event_sales_report', { p_event_id: eventId }); }
  catch (e) {
    if (!(e instanceof BackendUnavailable)) throw e;
    const { data: orders } = await supabase.from('event_ticket_orders').select('subtotal,platform_fee,status').eq('event_id', eventId).eq('status', 'paid');
    const attendees = await listAttendees(eventId, 1000);
    const valid = attendees.filter((a) => ['valid', 'used'].includes(a.status));
    return {
      fallback: true,
      sold: types.reduce((n, t) => n + Number(t.quantity_sold || 0), 0),
      gross: (orders || []).reduce((n, o) => n + Number(o.subtotal || 0), 0),
      platform_fee: (orders || []).reduce((n, o) => n + Number(o.platform_fee || 0), 0),
      checked_in: valid.filter((a) => a.status === 'used').length,
    };
  }
}

export const validateTicket = ({ eventId, code, device }) => rpc('event_validate_ticket', { p_event_id: eventId, p_code: code, p_device: device || null });

/* ════════ BRAND CAMPAIGNS & CREATORS ════════ */
const BRAND_COLS = 'id,business_id,owner_user_id,title,brief,deliverables,eligibility_rules,budget_total,currency,starts_at,ends_at,status,created_at,updated_at';

export async function listOpenBrandCampaigns({ q = '', page = 0 } = {}) {
  let query = supabase.from('brand_campaigns').select(`${BRAND_COLS},business_profiles(business_name,slug,logo_url,verification_status)`, { count: 'exact' }).eq('status', 'open');
  const t = sanitizeSearch(q); if (t) query = query.or(`title.ilike.%${t}%,brief.ilike.%${t}%`);
  const { data, error, count } = await query.order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1);
  if (error) fail(error);
  return { rows: data || [], total: count || 0 };
}
export async function getBrandCampaign(id) {
  return unwrap(await supabase.from('brand_campaigns').select(`${BRAND_COLS},business_profiles(business_name,slug,logo_url,verification_status)`).eq('id', id).maybeSingle());
}
export async function listMyApplications(userId) {
  return unwrap(await supabase.from('brand_campaign_applications')
    .select('id,campaign_id,pitch,proposed_fee,currency,status,applied_at,brand_campaigns(title,budget_total,currency,status,business_profiles(business_name))').eq('creator_user_id', userId).order('applied_at', { ascending: false })) || [];
}
export async function applyToCampaign({ campaignId, userId, pitch, fee }) {
  const row = { campaign_id: campaignId, creator_user_id: userId, pitch: pitch.trim(), proposed_fee: fee === '' || fee == null ? null : parseAmount(fee) };
  const { error } = await supabase.from('brand_campaign_applications').insert(row);
  if (error) { if (error.code === '23505') throw new ApiError('You have already applied to this campaign.', '23505'); fail(error); }
}
export const withdrawApplication = (id) => rpc('brand_application_withdraw', { p_application_id: id });
export async function listDeliverables(applicationId) {
  return unwrap(await supabase.from('brand_campaign_deliverables').select('id,title,content_url,notes,status,submitted_at,reviewed_at').eq('application_id', applicationId).order('submitted_at', { ascending: false })) || [];
}
export async function submitDeliverable({ applicationId, userId, title, url, notes }) {
  const { error } = await supabase.from('brand_campaign_deliverables').insert({ application_id: applicationId, submitted_by: userId, title: title.trim(), content_url: url.trim(), notes: (notes || '').trim() || null });
  if (error) fail(error);
}

export async function listMyBrandCampaigns(userId) {
  return unwrap(await supabase.from('brand_campaigns').select(BRAND_COLS).eq('owner_user_id', userId).order('created_at', { ascending: false })) || [];
}
/** Owner statuses allowed by the database: draft / pending_review / cancelled. */
export async function saveBrandCampaign(v, userId, existing) {
  const row = {
    business_id: v.business_id, title: v.title.trim(), brief: v.brief.trim(),
    deliverables: (v.deliverables || []).filter((d) => String(d.title || '').trim()).map((d) => ({ title: d.title.trim(), description: (d.description || '').trim() })),
    eligibility_rules: v.min_followers ? { min_followers: Math.floor(parseAmount(v.min_followers)) } : {},
    budget_total: parseAmount(v.budget_total),
    starts_at: v.starts_at ? new Date(v.starts_at).toISOString() : null, ends_at: v.ends_at ? new Date(v.ends_at).toISOString() : null,
  };
  if (!existing) return unwrap(await supabase.from('brand_campaigns').insert({ ...row, owner_user_id: userId, status: 'draft' }).select(BRAND_COLS).single());
  const status = existing.status === 'draft' ? 'draft' : 'pending_review';
  return unwrap(await supabase.from('brand_campaigns').update({ ...row, status }).eq('id', existing.id).select(BRAND_COLS).single());
}
export async function setBrandStatus(id, status) {
  return unwrap(await supabase.from('brand_campaigns').update({ status }).eq('id', id).select(BRAND_COLS).single());
}
export const fundBrandCampaign = (id) => rpc('commerce_fund_brand_campaign', { p_campaign_id: id });

export async function listApplicants(campaignId) {
  return unwrap(await supabase.from('brand_campaign_applications')
    .select('id,creator_user_id,pitch,proposed_fee,currency,status,applied_at,users!brand_campaign_applications_creator_user_id_fkey(id,username,display_name,avatar_url,followers_count,is_verified)')
    .eq('campaign_id', campaignId).order('applied_at', { ascending: false })) || [];
}
export const decideApplication = (id, decision, agreedFee) => rpc('brand_application_decide', { p_application_id: id, p_decision: decision, p_agreed_fee: agreedFee ?? null });
export async function listCampaignDeliverables(campaignId) {
  return unwrap(await supabase.from('brand_campaign_deliverables')
    .select('id,application_id,title,content_url,notes,status,submitted_at,reviewed_at,brand_campaign_applications!inner(campaign_id,creator_user_id)')
    .eq('brand_campaign_applications.campaign_id', campaignId).order('submitted_at', { ascending: false })) || [];
}
export const reviewDeliverable = (id, decision, note) => rpc('brand_deliverable_review', { p_deliverable_id: id, p_decision: decision, p_note: (note || '').trim() || null });

export async function brandReport(campaignId, applicants = [], deliverables = []) {
  try { return await rpc('brand_campaign_report', { p_campaign_id: campaignId }); }
  catch (e) {
    if (!(e instanceof BackendUnavailable)) throw e;
    const count = (arr, s) => arr.filter((x) => x.status === s).length;
    return {
      fallback: true, applications: applicants.length, shortlisted: count(applicants, 'shortlisted'), accepted: count(applicants, 'accepted') + count(applicants, 'completed'),
      deliverables_submitted: deliverables.length, deliverables_approved: count(deliverables, 'approved'), revisions: count(deliverables, 'revision_requested'),
    };
  }
}
