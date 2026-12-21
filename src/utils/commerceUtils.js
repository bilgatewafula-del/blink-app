// src/utils/commerceUtils.js
// Pure helpers for the revenue modules (no network, fully unit-tested).

export const COUNTRIES = [
  ['KE', 'Kenya'], ['UG', 'Uganda'], ['TZ', 'Tanzania'], ['RW', 'Rwanda'], ['BI', 'Burundi'],
  ['ET', 'Ethiopia'], ['SS', 'South Sudan'], ['SO', 'Somalia'], ['NG', 'Nigeria'], ['GH', 'Ghana'],
  ['ZA', 'South Africa'], ['EG', 'Egypt'], ['MA', 'Morocco'], ['SN', 'Senegal'], ['CI', 'Côte d’Ivoire'],
  ['ZM', 'Zambia'], ['ZW', 'Zimbabwe'], ['MW', 'Malawi'], ['MZ', 'Mozambique'], ['BW', 'Botswana'],
  ['NA', 'Namibia'], ['CD', 'DR Congo'], ['CM', 'Cameroon'], ['AE', 'United Arab Emirates'],
  ['GB', 'United Kingdom'], ['US', 'United States'], ['CA', 'Canada'], ['IN', 'India'], ['CN', 'China'],
];

export const BUSINESS_CATEGORIES = [
  'Retail & Shops', 'Food & Restaurants', 'Beauty & Salons', 'Fashion & Tailoring',
  'Technology & Software', 'Digital Marketing & Media', 'Education & Training', 'Health & Wellness',
  'Real Estate & Property', 'Construction & Hardware', 'Transport & Logistics', 'Agriculture & Agribusiness',
  'Finance & Insurance', 'Legal & Consulting', 'Events & Entertainment', 'Travel & Hospitality',
  'Automotive', 'Printing & Design', 'Cleaning & Facilities', 'Other services',
];

export const PLACEMENTS = {
  feed:      { label: 'Home feed',  hint: 'Shown between posts in the main feed.' },
  discover:  { label: 'Discover',   hint: 'Shown in Discover results.' },
  directory: { label: 'Directory',  hint: 'Shown at the top of directory searches.' },
  story:     { label: 'Stories',    hint: 'Shown among story circles.' },
};

export const OBJECTIVES = {
  awareness: 'Brand awareness',
  traffic:   'Website or page traffic',
  leads:     'Enquiries and leads',
  sales:     'Sales',
};

const TONE = { green: 'green', amber: 'amber', red: 'red', slate: 'slate', blue: 'blue' };

const STATUS = {
  // campaigns / listings / events / brand campaigns
  draft:          ['Draft', TONE.slate],
  pending_review: ['In review', TONE.amber],
  approved:       ['Approved', TONE.blue],
  active:         ['Live', TONE.green],
  published:      ['Published', TONE.green],
  open:           ['Open', TONE.green],
  requested:      ['Requested', TONE.amber],
  in_progress:    ['In progress', TONE.blue],
  paused:         ['Paused', TONE.amber],
  completed:      ['Completed', TONE.slate],
  rejected:       ['Rejected', TONE.red],
  cancelled:      ['Cancelled', TONE.slate],
  archived:       ['Archived', TONE.slate],
  // business
  unverified:     ['Unverified', TONE.slate],
  pending:        ['Pending', TONE.amber],
  verified:       ['Verified', TONE.green],
  suspended:      ['Suspended', TONE.red],
  // leads
  new:            ['New', TONE.blue],
  contacted:      ['Contacted', TONE.amber],
  qualified:      ['Qualified', TONE.green],
  converted:      ['Converted', TONE.green],
  closed:         ['Closed', TONE.slate],
  spam:           ['Spam', TONE.red],
  // payment intents / settlements / disputes
  created:        ['Awaiting payment', TONE.amber],
  succeeded:      ['Paid', TONE.green],
  failed:         ['Failed', TONE.red],
  refunded:       ['Refunded', TONE.slate],
  processing:     ['Processing', TONE.blue],
  paid:           ['Paid', TONE.green],
  held:           ['On hold', TONE.amber],
  awaiting_payment: ['Awaiting payment', TONE.amber],
  accepted:       ['Accepted', TONE.green],
  disputed:       ['In dispute', TONE.red],
  submitted:      ['Submitted', TONE.blue],
  shortlisted:    ['Shortlisted', TONE.blue],
  withdrawn:      ['Withdrawn', TONE.slate],
  revision_requested: ['Revision requested', TONE.amber],
  valid:          ['Valid', TONE.green],
  used:           ['Checked in', TONE.slate],
  already_used:   ['Already used', TONE.red],
  invalid:        ['Invalid', TONE.red],
  sold_out:       ['Sold out', TONE.red],
  clicked:        ['Clicked', TONE.slate],
  registered:     ['Signed up', TONE.blue],
  expired:        ['Expired', TONE.slate],
  ended:          ['Ended', TONE.slate],
  payable:        ['Payable', TONE.green],
  reversed:       ['Reversed', TONE.red],
  approved_payout:['Approved', TONE.blue],
  under_review:   ['Under review', TONE.amber],
  resolved_buyer: ['Resolved for buyer', TONE.green],
  resolved_seller:['Resolved for seller', TONE.green],
};

export function statusMeta(status) {
  const hit = STATUS[status];
  if (hit) return { label: hit[0], tone: hit[1] };
  const label = String(status || 'Unknown').replace(/_/g, ' ');
  return { label: label.charAt(0).toUpperCase() + label.slice(1), tone: TONE.slate };
}

/** Whole-shilling display, e.g. "KES 1,250". Never shows fractions for KES. */
export function formatMoney(amount, currency = 'KES') {
  if (amount === null || amount === undefined || amount === '') return '—';
  const n = Number(amount);
  if (!Number.isFinite(n)) return '—';
  const whole = Number.isInteger(n);
  const body = n.toLocaleString('en-KE', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
  return `${currency} ${body}`;
}

export function formatCompact(n) {
  const v = Number(n) || 0;
  if (v >= 1e6) return `${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(v >= 1e4 ? 0 : 1)}K`;
  return String(v);
}

export function formatDate(iso, withTime = false) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-KE', withTime
    ? { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Matches the database CHECK: ^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$ */
export const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$/;

export function slugify(name) {
  const base = String(name || '')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '');
  return base || 'business';
}

export function withSuffix(slug) {
  const s = Math.random().toString(36).slice(2, 7);
  return `${slug.slice(0, 70).replace(/-+$/g, '')}-${s}`;
}

/** https only (or an in-app path). Blocks javascript:, data:, http:, protocol-relative URLs. */
export function safeDestination(url) {
  const v = String(url || '').trim();
  if (!v) return null;
  if (v.startsWith('/') && !v.startsWith('//')) return { type: 'internal', url: v };
  try {
    const u = new URL(v);
    if (u.protocol !== 'https:') return null;
    return { type: 'external', url: u.toString() };
  } catch { return null; }
}

export function isEmail(v) { return /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/.test(String(v || '').trim()); }

/** Loose international phone check: optional +, 8–15 digits. */
export function normalizePhone(v) {
  const digits = String(v || '').replace(/[^\d+]/g, '');
  const plus = digits.startsWith('+');
  const d = digits.replace(/\D/g, '');
  if (d.length < 8 || d.length > 15) return null;
  return (plus ? '+' : '') + d;
}

/** Makes user text safe inside a PostgREST .or()/ilike filter. */
export function sanitizeSearch(q) {
  return String(q || '').replace(/[%_*,()\\"'`;:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}

export function parseAmount(v) {
  const n = Number(String(v ?? '').replace(/[, ]/g, ''));
  return Number.isFinite(n) ? n : NaN;
}

/** Campaign form validation. Returns { ok, errors } */
export function validateCampaign(f, now = new Date()) {
  const errors = {};
  const title = String(f.title || '').trim();
  if (title.length < 3 || title.length > 140) errors.title = 'Use 3–140 characters.';
  if (!f.business_id) errors.business_id = 'Choose a business.';
  const total = parseAmount(f.total_budget);
  if (!(total >= 100)) errors.total_budget = 'Minimum budget is KES 100.';
  else if (!Number.isInteger(total)) errors.total_budget = 'Use whole shillings.';
  if (f.daily_budget !== '' && f.daily_budget != null) {
    const d = parseAmount(f.daily_budget);
    if (!(d > 0) || !Number.isInteger(d)) errors.daily_budget = 'Use whole shillings.';
    else if (d > total) errors.daily_budget = 'Cannot exceed the total budget.';
  }
  if (f.destination_url && !safeDestination(f.destination_url)) errors.destination_url = 'Use a secure https:// link.';
  const s = f.starts_at ? new Date(f.starts_at) : null;
  const e = f.ends_at ? new Date(f.ends_at) : null;
  if (s && e && !(e > s)) errors.ends_at = 'End must be after start.';
  if (e && e < now) errors.ends_at = 'End date is in the past.';
  if (!PLACEMENTS[f.placement]) errors.placement = 'Choose a placement.';
  if (!OBJECTIVES[f.objective]) errors.objective = 'Choose an objective.';
  return { ok: Object.keys(errors).length === 0, errors };
}

/** Business form validation. */
export function validateBusiness(f) {
  const errors = {};
  const name = String(f.business_name || '').trim();
  if (name.length < 2 || name.length > 140) errors.business_name = 'Use 2–140 characters.';
  if (!f.category) errors.category = 'Choose a category.';
  if (!/^[A-Z]{2}$/.test(String(f.country_code || ''))) errors.country_code = 'Choose a country.';
  if (f.public_email && !isEmail(f.public_email)) errors.public_email = 'Enter a valid email.';
  if (f.public_phone && !normalizePhone(f.public_phone)) errors.public_phone = 'Enter a valid phone number.';
  if (f.whatsapp_phone && !normalizePhone(f.whatsapp_phone)) errors.whatsapp_phone = 'Enter a valid number.';
  if (f.website_url && !safeDestination(f.website_url)) errors.website_url = 'Use a secure https:// link.';
  if (String(f.description || '').length > 2000) errors.description = 'Keep it under 2,000 characters.';
  return { ok: Object.keys(errors).length === 0, errors };
}

/** Admin monetisation settings the backend contract reads. */
export const SETTING_DEFS = [
  { key: 'commission.service_order_pct',  label: 'Services marketplace commission', unit: '%',   def: 10,  min: 0, max: 50, group: 'Commissions' },
  { key: 'commission.ticket_pct',         label: 'Ticketing commission',            unit: '%',   def: 5,   min: 0, max: 50, group: 'Commissions' },
  { key: 'commission.brand_campaign_pct', label: 'Brand campaign commission',       unit: '%',   def: 15,  min: 0, max: 50, group: 'Commissions' },
  { key: 'commission.affiliate_platform_pct', label: 'Platform share of affiliate commissions', unit: '%', def: 20, min: 0, max: 50, group: 'Commissions' },
  { key: 'ads.cpm_kes',                   label: 'Sponsored cost per 1,000 impressions', unit: 'KES', def: 150, min: 1, max: 100000, group: 'Sponsored advertising' },
  { key: 'ads.cpc_kes',                   label: 'Sponsored cost per click',        unit: 'KES', def: 8,   min: 1, max: 100000, group: 'Sponsored advertising' },
  { key: 'ads.min_budget_kes',            label: 'Minimum campaign budget',         unit: 'KES', def: 500, min: 100, max: 10000000, group: 'Sponsored advertising' },
  { key: 'leads.price_kes',               label: 'Price to unlock a paid lead',     unit: 'KES', def: 50,  min: 1, max: 100000, group: 'Directory' },
  { key: 'gifts.platform_pct',            label: 'Platform share of gifts',         unit: '%',   def: 30,  min: 0, max: 80, group: 'Gifts' },
  { key: 'gifts.coin_value_kes',          label: 'Creator value of one coin',       unit: 'KES', def: 0.3, min: 0.01, max: 100, group: 'Gifts' },
  { key: 'gifts.min_withdrawal_kes',      label: 'Minimum gift withdrawal',         unit: 'KES', def: 500, min: 50, max: 100000, group: 'Gifts' },
  { key: 'limits.enquiries_per_day',      label: 'Enquiries per user per day',      unit: '',    def: 10,  min: 1, max: 1000, group: 'Abuse protection' },
];

export function settingValue(rows, key) {
  const def = SETTING_DEFS.find((d) => d.key === key);
  const row = (rows || []).find((r) => r.setting_key === key);
  const raw = row ? (typeof row.setting_value === 'object' && row.setting_value !== null ? row.setting_value.value : row.setting_value) : undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : def?.def;
}
