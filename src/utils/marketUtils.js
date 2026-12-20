// src/utils/marketUtils.js
// Pure helpers for services, events, affiliate and brand campaigns (no network; unit-tested).
import { parseAmount, safeDestination } from './commerceUtils';

export const SERVICE_CATEGORIES = [
  'Design & Creative', 'Writing & Translation', 'Software & Web Development', 'Digital Marketing',
  'Photography & Video', 'Music & Audio', 'Education & Tutoring', 'Business & Consulting',
  'Legal & Accounting', 'Home & Repairs', 'Beauty & Wellness', 'Events & Catering',
  'Transport & Delivery', 'Agriculture Services', 'Other services',
];
export const DELIVERY_MODES = { remote: 'Remote', onsite: 'On-site', both: 'Remote or on-site' };
export const PRICING_MODELS = { fixed: 'Fixed price', starting_at: 'Starting at', quote: 'Request a quote' };
export const COMMISSION_TYPES = { percentage: 'Percentage of sale', fixed: 'Fixed amount per sale' };
export const MAX_TICKETS_PER_ORDER = 10;

const text = (v, min, max) => { const l = String(v || '').trim().length; return l >= min && l <= max; };

export function priceLabel(listing) {
  const price = listing?.price;
  if (listing?.pricing_model === 'quote' || price == null) return 'Request a quote';
  const n = Number(price).toLocaleString('en-KE', { maximumFractionDigits: 2 });
  return `${listing.pricing_model === 'starting_at' ? 'From ' : ''}${listing.currency || 'KES'} ${n}`;
}

export function validateListing(f) {
  const errors = {};
  if (!f.business_id) errors.business_id = 'Choose a business.';
  if (!text(f.title, 3, 160)) errors.title = 'Use 3–160 characters.';
  if (!text(f.description, 20, 4000)) errors.description = 'Describe the service in at least 20 characters.';
  if (!f.category) errors.category = 'Choose a category.';
  if (!PRICING_MODELS[f.pricing_model]) errors.pricing_model = 'Choose a pricing model.';
  if (f.pricing_model !== 'quote') {
    const p = parseAmount(f.price);
    if (!(p >= 1)) errors.price = 'Enter a price of at least 1.';
    else if (!Number.isInteger(p)) errors.price = 'Use whole shillings.';
  }
  if (!DELIVERY_MODES[f.delivery_mode]) errors.delivery_mode = 'Choose how it is delivered.';
  if (f.country_code && !/^[A-Z]{2}$/.test(f.country_code)) errors.country_code = 'Choose a country.';
  return { ok: !Object.keys(errors).length, errors };
}

export function validateEvent(f, now = new Date()) {
  const errors = {};
  if (!text(f.title, 3, 180)) errors.title = 'Use 3–180 characters.';
  const s = f.starts_at ? new Date(f.starts_at) : null;
  const e = f.ends_at ? new Date(f.ends_at) : null;
  if (!s) errors.starts_at = 'Choose a start time.';
  if (!e) errors.ends_at = 'Choose an end time.';
  if (s && e && !(e > s)) errors.ends_at = 'End must be after the start.';
  if (s && s < now && !f._existing) errors.starts_at = 'Start time is in the past.';
  if (f.is_online) {
    if (!safeDestination(f.online_url)) errors.online_url = 'Add a secure https:// link for attendees.';
  } else {
    if (!text(f.venue_name, 2, 160)) errors.venue_name = 'Add the venue name.';
    if (!f.city) errors.city = 'Add the city or town.';
  }
  if (f.country_code && !/^[A-Z]{2}$/.test(f.country_code)) errors.country_code = 'Choose a country.';
  return { ok: !Object.keys(errors).length, errors };
}

export function validateTicketType(t) {
  const errors = {};
  if (!text(t.name, 2, 80)) errors.name = 'Name the ticket (e.g. Regular).';
  const price = parseAmount(t.price);
  if (!(price >= 0) || !Number.isInteger(price)) errors.price = 'Use whole shillings (0 for free).';
  const qty = parseAmount(t.quantity_total);
  if (!(qty >= 1) || !Number.isInteger(qty) || qty > 100000) errors.quantity_total = 'Enter how many tickets (1–100,000).';
  if (t.quantity_sold != null && qty < Number(t.quantity_sold)) errors.quantity_total = `At least ${t.quantity_sold} (already sold).`;
  if (t.sales_start && t.sales_end && !(new Date(t.sales_end) > new Date(t.sales_start))) errors.sales_end = 'Sales end must be after sales start.';
  return { ok: !Object.keys(errors).length, errors };
}

/** on_sale | sold_out | not_started | ended | paused */
export function ticketState(type, now = new Date()) {
  if (!type) return 'paused';
  if (type.status === 'paused') return 'paused';
  const remaining = Number(type.quantity_total) - Number(type.quantity_sold || 0);
  if (type.status === 'sold_out' || remaining <= 0) return 'sold_out';
  if (type.sales_start && new Date(type.sales_start) > now) return 'not_started';
  if (type.sales_end && new Date(type.sales_end) <= now) return 'ended';
  return 'on_sale';
}
export const ticketsLeft = (t) => Math.max(0, Number(t.quantity_total) - Number(t.quantity_sold || 0));

/** Turns { typeId: qty } into the RPC payload, clamped to what is on sale and the per-order cap. */
export function buildTicketItems(quantities, types, now = new Date()) {
  const items = [];
  let total = 0;
  for (const t of types) {
    const q = Math.floor(Number(quantities[t.id] || 0));
    if (!(q > 0) || ticketState(t, now) !== 'on_sale') continue;
    const take = Math.min(q, ticketsLeft(t), MAX_TICKETS_PER_ORDER - total);
    if (take > 0) { items.push({ ticket_type_id: t.id, quantity: take }); total += take; }
  }
  return { items, count: total };
}

/** Estimated total for display only; the server calculates the real amount. */
export function estimateTicketTotal(quantities, types) {
  return types.reduce((n, t) => n + Math.max(0, Math.floor(Number(quantities[t.id] || 0))) * Number(t.price || 0), 0);
}

export const TICKET_CODE_RE = /^BLK1\.[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[A-Za-z0-9_-]{16,128}$/i;
export function parseTicketCode(raw) {
  const v = String(raw || '').trim();
  return TICKET_CODE_RE.test(v) ? v : null;
}

export const REFERRAL_CODE_RE = /^[A-Za-z0-9]{6,24}$/;
export const isReferralCode = (c) => REFERRAL_CODE_RE.test(String(c || ''));
export const referralLink = (code, origin = (typeof window !== 'undefined' ? window.location.origin : '')) => `${origin}/r/${code}`;

export function validateProgram(f) {
  const errors = {};
  if (!text(f.name, 3, 140)) errors.name = 'Use 3–140 characters.';
  const v = parseAmount(f.commission_value);
  if (!(v > 0)) errors.commission_value = 'Enter a commission greater than 0.';
  else if (f.commission_type === 'percentage' && v > 50) errors.commission_value = 'Percentage commissions are limited to 50%.';
  else if (f.commission_type === 'fixed' && !Number.isInteger(v)) errors.commission_value = 'Use whole shillings.';
  const d = parseAmount(f.attribution_days);
  if (!(d >= 1 && d <= 365) || !Number.isInteger(d)) errors.attribution_days = 'Choose 1–365 days.';
  if (!COMMISSION_TYPES[f.commission_type]) errors.commission_type = 'Choose a commission type.';
  if (f.starts_at && f.ends_at && !(new Date(f.ends_at) > new Date(f.starts_at))) errors.ends_at = 'End must be after start.';
  return { ok: !Object.keys(errors).length, errors };
}

export function validateBrandCampaign(f, now = new Date()) {
  const errors = {};
  if (!f.business_id) errors.business_id = 'Choose a business.';
  if (!text(f.title, 3, 160)) errors.title = 'Use 3–160 characters.';
  if (!text(f.brief, 30, 5000)) errors.brief = 'Write a brief of at least 30 characters.';
  const b = parseAmount(f.budget_total);
  if (!(b >= 1000)) errors.budget_total = 'Minimum budget is KES 1,000.';
  else if (!Number.isInteger(b)) errors.budget_total = 'Use whole shillings.';
  if (!(f.deliverables || []).filter((d) => String(d.title || '').trim()).length) errors.deliverables = 'Add at least one deliverable.';
  if (f.starts_at && f.ends_at && !(new Date(f.ends_at) > new Date(f.starts_at))) errors.ends_at = 'End must be after start.';
  if (f.ends_at && new Date(f.ends_at) < now) errors.ends_at = 'End date is in the past.';
  return { ok: !Object.keys(errors).length, errors };
}

export function validateApplication(f) {
  const errors = {};
  if (!text(f.pitch, 20, 2000)) errors.pitch = 'Tell the brand why you are a fit (20+ characters).';
  if (f.proposed_fee !== '' && f.proposed_fee != null) {
    const n = parseAmount(f.proposed_fee);
    if (!(n >= 0) || !Number.isInteger(n)) errors.proposed_fee = 'Use whole shillings.';
  }
  return { ok: !Object.keys(errors).length, errors };
}

export function validateDeliverable(f) {
  const errors = {};
  if (!text(f.title, 2, 140)) errors.title = 'Give the deliverable a title.';
  if (!safeDestination(f.content_url) || safeDestination(f.content_url).type !== 'external') errors.content_url = 'Paste a secure https:// link to your content.';
  return { ok: !Object.keys(errors).length, errors };
}

/** Which actions each party may request on a service order (the server re-checks every one). */
export function orderActions(order, userId) {
  if (!order || !userId) return [];
  const buyer = order.buyer_user_id === userId, seller = order.seller_user_id === userId;
  const out = [];
  switch (order.status) {
    case 'awaiting_payment': if (buyer) out.push('pay', 'cancel'); break;
    case 'paid':        if (seller) out.push('accept'); if (buyer || seller) out.push('dispute'); break;
    case 'accepted':    if (seller) out.push('start'); if (buyer || seller) out.push('dispute'); break;
    case 'in_progress': if (seller) out.push('deliver'); if (buyer) out.push('complete'); if (buyer || seller) out.push('dispute'); break;
    default: break;
  }
  return out;
}

export const ORDER_EVENT_LABEL = {
  created: 'Order placed', paid: 'Payment verified', accepted: 'Seller accepted', started: 'Work started', delivered: 'Marked as delivered',
  completed: 'Completed by buyer', cancelled: 'Cancelled', disputed: 'Dispute opened', refunded: 'Refunded', note: 'Note',
};
