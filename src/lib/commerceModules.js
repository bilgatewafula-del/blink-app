// src/lib/commerceModules.js
// Definitions for the user-created commerce listings: fields, limits and allowed values come from the
// authoritative commerce handoff (20 Dec 2026). Pure functions only (no network) so they are fully unit-tested.
// Money fields are collected as plain numbers; the server alone decides what is payable.
import { COUNTRIES, parseAmount, isEmail, safeDestination } from '../utils/commerceUtils';

const t = (key, label, o = {}) => ({ key, label, type: 'text', ...o });
const BUSINESS = (key, label) => ({ key, label, type: 'business', optional: true, hint: 'Optional. Link this to one of your businesses.' });
const CURRENCY = { key: 'currency', type: 'fixed', value: 'KES' };

export const MODULES = {
  'digital-products': {
    slug: 'digital-products', table: 'digital_products', ownerCol: 'owner_user_id', group: 'products',
    title: 'Digital products', singular: 'digital product', icon: 'Download',
    blurb: 'Sell templates, e-books, software and course material.',
    publicStatuses: ['published'],
    listCols: 'id,title,description,category,product_type,price,currency,cover_url,status,created_at,owner_user_id,business_id',
    searchCols: ['title', 'category'],
    fields: [
      BUSINESS('business_id', 'Business'),
      t('title', 'Title', { required: true, min: 3, max: 160 }),
      t('description', 'Description', { type: 'textarea', required: true, min: 10, max: 8000 }),
      t('category', 'Category', { required: true, min: 2, max: 60 }),
      { key: 'product_type', label: 'Type', type: 'select', required: true,
        options: [['download', 'Download'], ['template', 'Template'], ['ebook', 'E-book'], ['software', 'Software'], ['course_material', 'Course material'], ['other', 'Other']] },
      { key: 'price', label: 'Price (KES)', type: 'money', required: true, whole: true },
      CURRENCY,
      { key: 'cover_url', label: 'Cover image', type: 'image' },
    ],
  },
  communities: {
    slug: 'communities', table: 'paid_communities', ownerCol: 'owner_user_id', group: 'communities',
    title: 'Paid communities', singular: 'community', icon: 'Users',
    blurb: 'Create or join member-only communities.',
    publicStatuses: ['active'],
    listCols: 'id,title,description,category,cover_url,price,billing_period,currency,max_members,status,created_at,owner_user_id',
    searchCols: ['title', 'category'],
    fields: [
      t('title', 'Name', { required: true, min: 3, max: 120 }),
      t('description', 'Description', { type: 'textarea', required: true, min: 10, max: 4000 }),
      t('category', 'Category', { required: true, min: 2, max: 60 }),
      { key: 'cover_url', label: 'Cover image', type: 'image' },
      { key: 'price', label: 'Membership price (KES)', type: 'money', required: true, whole: true },
      { key: 'billing_period', label: 'Billing', type: 'select', required: true, options: [['one_time', 'One-time'], ['monthly', 'Monthly'], ['yearly', 'Yearly']] },
      CURRENCY,
      { key: 'max_members', label: 'Member limit', type: 'int', optional: true, min: 1, hint: 'Leave empty for no limit.' },
    ],
  },
  workshops: {
    slug: 'workshops', table: 'workshop_sessions', ownerCol: 'host_user_id', group: 'workshops',
    title: 'Workshops', singular: 'workshop', icon: 'GraduationCap',
    blurb: 'Host and book live learning sessions.',
    publicStatuses: ['published'],
    listCols: 'id,title,description,category,starts_at,ends_at,timezone,delivery_mode,venue,price,currency,capacity,seats_sold,status,created_at,host_user_id,business_id',
    searchCols: ['title', 'category'],
    fields: [
      BUSINESS('business_id', 'Business'),
      t('title', 'Title', { required: true, min: 5, max: 180 }),
      t('description', 'Description', { type: 'textarea', required: true, min: 20, max: 8000 }),
      t('category', 'Category', { required: true, min: 2, max: 60 }),
      { key: 'starts_at', label: 'Starts', type: 'datetime', required: true },
      { key: 'ends_at', label: 'Ends', type: 'datetime', required: true, after: 'starts_at' },
      t('timezone', 'Time zone', { required: true, min: 3, max: 64, default: 'Africa/Nairobi', hint: 'For example Africa/Nairobi.' }),
      { key: 'delivery_mode', label: 'Format', type: 'select', required: true, options: [['online', 'Online'], ['in_person', 'In person'], ['hybrid', 'Hybrid']] },
      t('venue', 'Venue', { optional: true, max: 200 }),
      { key: 'meeting_url', label: 'Meeting link', type: 'url', optional: true, hint: 'Shared with confirmed attendees only where the platform allows it.' },
      { key: 'price', label: 'Price (KES)', type: 'money', required: true, whole: true },
      CURRENCY,
      { key: 'capacity', label: 'Capacity', type: 'int', optional: true, min: 1, hint: 'Leave empty for unlimited seats.' },
    ],
  },
  jobs: {
    slug: 'jobs', table: 'job_opportunities', ownerCol: 'owner_user_id', group: 'opportunities',
    title: 'Jobs', singular: 'job', icon: 'Briefcase',
    blurb: 'Post vacancies and find work.',
    publicStatuses: ['published'], tiers: [['featured', 'Featured'], ['premium', 'Premium']], featureRpc: 'commerce_feature_job', featureArg: 'p_job_id',
    listCols: 'id,title,description,opportunity_type,category,location,country_code,is_remote,compensation_min,compensation_max,currency,application_url,application_email,closes_at,featured_until,status,created_at,owner_user_id,business_id',
    searchCols: ['title', 'category', 'location'],
    fields: [
      BUSINESS('business_id', 'Business'),
      t('title', 'Job title', { required: true, min: 5, max: 180 }),
      t('description', 'Description', { type: 'textarea', required: true, min: 30, max: 10000 }),
      { key: 'opportunity_type', label: 'Type', type: 'select', required: true,
        options: [['full_time', 'Full time'], ['part_time', 'Part time'], ['internship', 'Internship'], ['attachment', 'Attachment'], ['contract', 'Contract'], ['freelance', 'Freelance'], ['remote', 'Remote'], ['volunteer', 'Volunteer'], ['temporary', 'Temporary']] },
      t('category', 'Category', { required: true, min: 2, max: 60 }),
      t('location', 'Location', { optional: true, max: 120 }),
      { key: 'country_code', label: 'Country', type: 'select', optional: true, options: COUNTRIES },
      { key: 'is_remote', label: 'Remote friendly', type: 'checkbox' },
      { key: 'compensation_min', label: 'Pay from', type: 'money', optional: true },
      { key: 'compensation_max', label: 'Pay up to', type: 'money', optional: true, notBelow: 'compensation_min' },
      CURRENCY,
      { key: 'application_url', label: 'Application link', type: 'url', optional: true },
      { key: 'application_email', label: 'Application email', type: 'email', optional: true },
      { key: 'closes_at', label: 'Closing date', type: 'datetime', optional: true },
    ],
  },
  classifieds: {
    slug: 'classifieds', table: 'classified_listings', ownerCol: 'owner_user_id', group: 'opportunities',
    title: 'Classifieds', singular: 'classified listing', icon: 'Tag',
    blurb: 'Buy, sell and advertise locally.',
    publicStatuses: ['published'], tiers: [['featured', 'Featured'], ['priority', 'Priority']], featureRpc: 'commerce_feature_classified', featureArg: 'p_listing_id',
    listCols: 'id,title,description,category,listing_type,price,currency,condition,country_code,city,contact_method,contact_value,image_urls,featured_until,status,created_at,owner_user_id,business_id',
    searchCols: ['title', 'category', 'city'],
    fields: [
      BUSINESS('business_id', 'Business'),
      t('title', 'Title', { required: true, min: 3, max: 160 }),
      t('description', 'Description', { type: 'textarea', required: true, min: 10, max: 5000 }),
      t('category', 'Category', { required: true, min: 2, max: 60 }),
      t('listing_type', 'Listing type', { optional: true, max: 40, hint: 'For example: for sale, wanted, service.' }),
      { key: 'price', label: 'Price (KES)', type: 'money', optional: true },
      CURRENCY,
      t('condition', 'Condition', { optional: true, max: 40 }),
      { key: 'country_code', label: 'Country', type: 'select', optional: true, options: COUNTRIES },
      t('city', 'City', { optional: true, max: 80 }),
      t('contact_method', 'Contact method', { optional: true, max: 40, hint: 'For example: phone, WhatsApp, email.' }),
      t('contact_value', 'Contact detail', { optional: true, max: 160, hint: 'Shown publicly once the listing is published.' }),
      { key: 'image_urls', label: 'Photos', type: 'images', optional: true },
    ],
  },
  competitions: {
    slug: 'competitions', table: 'sponsored_competitions', ownerCol: 'organiser_user_id', group: 'opportunities',
    title: 'Competitions', singular: 'competition', icon: 'Trophy',
    blurb: 'Run sponsored competitions with prizes.',
    publicStatuses: ['open', 'active'], fundRpc: 'commerce_fund_sponsored_competition', fundStatuses: ['open', 'active'],
    listCols: 'id,title,description,category,rules,prize_description,sponsor_budget,currency,starts_at,ends_at,status,created_at,organiser_user_id,sponsor_business_id',
    searchCols: ['title', 'category'],
    fields: [
      BUSINESS('sponsor_business_id', 'Sponsoring business'),
      t('title', 'Title', { required: true, min: 5, max: 180 }),
      t('description', 'Description', { type: 'textarea', required: true, min: 20, max: 8000 }),
      t('category', 'Category', { required: true, min: 2, max: 60 }),
      t('rules', 'Rules', { type: 'textarea', optional: true, max: 8000 }),
      t('prize_description', 'Prize', { optional: true, max: 1000 }),
      { key: 'sponsor_budget', label: 'Sponsor budget (KES)', type: 'money', required: true, whole: true },
      CURRENCY,
      { key: 'starts_at', label: 'Starts', type: 'datetime', required: true },
      { key: 'ends_at', label: 'Ends', type: 'datetime', required: true, after: 'starts_at' },
    ],
  },
};

export const MODULE_KEYS = Object.keys(MODULES);
export const OPPORTUNITY_TABS = ['jobs', 'classifieds', 'competitions'];
export const PLAN_CODES = [['starter', 'Starter'], ['professional', 'Professional'], ['business_plus', 'Business Plus']];

/* ── values <-> form state ─────────────────────────────────────── */
const toLocalInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

export function emptyValues(mod) {
  const v = {};
  mod.fields.forEach((f) => {
    if (f.type === 'fixed') v[f.key] = f.value;
    else if (f.type === 'checkbox') v[f.key] = false;
    else if (f.type === 'images') v[f.key] = [];
    else v[f.key] = f.default || '';
  });
  return v;
}

export function valuesFromRow(mod, row) {
  const v = emptyValues(mod);
  mod.fields.forEach((f) => {
    const x = row?.[f.key];
    if (x === null || x === undefined) return;
    if (f.type === 'datetime') v[f.key] = toLocalInput(x);
    else if (f.type === 'checkbox') v[f.key] = !!x;
    else if (f.type === 'images') v[f.key] = Array.isArray(x) ? x : [];
    else if (f.type !== 'fixed') v[f.key] = String(x);
  });
  return v;
}

/* ── validation ────────────────────────────────────────────────── */
export function validateModule(mod, v) {
  const e = {};
  const empty = (x) => x === '' || x === null || x === undefined || (Array.isArray(x) && !x.length);
  mod.fields.forEach((f) => {
    if (f.type === 'fixed' || f.type === 'checkbox') return;
    const x = v[f.key];
    if (empty(x)) { if (f.required) e[f.key] = `${f.label} is required.`; return; }
    const s = String(x).trim();
    if (f.type === 'text' || f.type === 'textarea') {
      if (f.min && s.length < f.min) e[f.key] = `${f.label} must be at least ${f.min} characters.`;
      else if (f.max && s.length > f.max) e[f.key] = `${f.label} must be at most ${f.max} characters.`;
    } else if (f.type === 'money') {
      const n = parseAmount(s);
      if (!Number.isFinite(n) || n < 0) e[f.key] = `${f.label} must be zero or more.`;
      else if (f.whole && !Number.isInteger(n)) e[f.key] = `${f.label} must be a whole amount.`;
    } else if (f.type === 'int') {
      const n = parseAmount(s);
      if (!Number.isInteger(n) || n < (f.min || 0)) e[f.key] = `${f.label} must be a whole number of at least ${f.min || 0}.`;
    } else if (f.type === 'url') {
      if (!safeDestination(s) || s.startsWith('/')) e[f.key] = 'Enter a full link starting with https://';
    } else if (f.type === 'email') {
      if (!isEmail(s)) e[f.key] = 'Enter a valid email address.';
    } else if (f.type === 'select') {
      if (!f.options.some(([k]) => k === s)) e[f.key] = `Choose a valid ${f.label.toLowerCase()}.`;
    } else if (f.type === 'datetime') {
      if (Number.isNaN(new Date(s).getTime())) e[f.key] = 'Enter a valid date and time.';
    }
  });
  mod.fields.filter((f) => f.after).forEach((f) => {
    if (e[f.key] || e[f.after] || empty(v[f.key]) || empty(v[f.after])) return;
    if (new Date(v[f.key]) <= new Date(v[f.after])) e[f.key] = `${f.label} must be after the start.`;
  });
  mod.fields.filter((f) => f.notBelow).forEach((f) => {
    if (e[f.key] || e[f.notBelow] || empty(v[f.key]) || empty(v[f.notBelow])) return;
    if (parseAmount(v[f.key]) < parseAmount(v[f.notBelow])) e[f.key] = `${f.label} cannot be less than the minimum.`;
  });
  return e;
}

/** Builds the insert/update row. Never includes owner, status-privileged, funding or featured fields except
 *  the owner column and the allowed initial status, which the database re-checks. */
export function buildRow(mod, v, { userId, submit } = {}) {
  const row = {};
  mod.fields.forEach((f) => {
    const x = v[f.key];
    if (f.type === 'fixed') { row[f.key] = f.value; return; }
    if (f.type === 'checkbox') { row[f.key] = !!x; return; }
    if (f.type === 'images') { row[f.key] = Array.isArray(x) ? x : []; return; }
    const s = typeof x === 'string' ? x.trim() : x;
    if (s === '' || s === null || s === undefined) { row[f.key] = null; return; }
    if (f.type === 'money' || f.type === 'int') row[f.key] = parseAmount(s);
    else if (f.type === 'datetime') row[f.key] = new Date(s).toISOString();
    else if (f.type === 'email') row[f.key] = String(s).toLowerCase();
    else row[f.key] = s;
  });
  if (userId) row[mod.ownerCol] = userId;
  row.status = submit ? 'pending_review' : 'draft';
  return row;
}

/* ── display helpers ───────────────────────────────────────────── */
export function summarise(modKey, item) {
  const bits = [];
  if (item.category) bits.push(item.category);
  if (modKey === 'jobs') {
    if (item.location) bits.push(item.location);
    if (item.is_remote) bits.push('Remote');
  }
  if (modKey === 'classifieds' && item.city) bits.push(item.city);
  if (modKey === 'workshops' && item.delivery_mode) bits.push(String(item.delivery_mode).replace('_', ' '));
  if (modKey === 'communities' && item.billing_period) bits.push(String(item.billing_period).replace('_', ' '));
  return bits;
}

export const isFeatured = (item) => !!item?.featured_until && new Date(item.featured_until) > new Date();
export const seatsLeft = (w) => (w?.capacity ? Math.max(0, Number(w.capacity) - Number(w.seats_sold || 0)) : null);

/** Intent-bearing RPC results must carry a usable intent_id before any payment screen opens. */
export function requireIntent(data) {
  const r = Array.isArray(data) ? data[0] : data;
  if (!r || !r.intent_id) {
    const err = new Error('The server did not return a payment. Please try again.');
    err.code = 'no_intent';
    throw err;
  }
  return r;
}
