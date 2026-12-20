// src/lib/safaricomClient.js
// The ONLY place the browser talks to the Safaricom Daraja Edge Functions.
//
// Security model
//  - Safaricom credentials, passkey and callback token live only in Supabase secrets. Nothing here
//    can reach Safaricom: we call OUR Edge Functions with the signed-in user's JWT.
//  - The browser never sets provider fields. The new payment row is inserted as an ordinary pending
//    row (the database insert guard assigns the provider); the Edge Function reserves it for Safaricom.
//  - Nothing here confirms a payment, credits coins or activates a service. Provider callbacks only
//    update safaricom_* tracking columns; activation stays with the admin_confirm_payment RPC, and the
//    database refuses activation unless safaricom_status = completed, result code 0, a receipt exists
//    and the received amount equals amount_kes.
//
// Edge Function contract used by this client (see SAFARICOM_NOTES in the delivery report):
//   POST /functions/v1/daraja-stk-push     { payment_id, phone: "2547XXXXXXXX" }
//   POST /functions/v1/daraja-generate-qr  { payment_id }
// Amount, service type and price are always read by the function from public.payments, never from us.
import { supabase } from './supabaseClient';

const FN_STK = 'daraja-stk-push';
const FN_QR  = 'daraja-generate-qr';
const REQUEST_TIMEOUT = 30000;

// Narrow set polled while a payment is in flight (QR image is fetched separately, once).
const TRACK_COLUMNS = [
  'id', 'status', 'service_active', 'amount_kes', 'reference_code', 'payment_provider',
  'safaricom_payment_method', 'safaricom_status', 'safaricom_checkout_request_id',
  'safaricom_transaction_id', 'safaricom_result_code', 'safaricom_result_desc',
  'safaricom_transaction_amount', 'safaricom_callback_received_at', 'rejection_reason', 'created_at',
].join(',');

export class PaymentError extends Error {
  /** kind: 'definitive' = nothing was started, safe to retry on the same row
   *        'ambiguous'  = the request may have reached the provider: NEVER re-send, watch the row
   *        'auth'       = session problem */
  constructor(message, { code = 'unknown', kind = 'definitive' } = {}) {
    super(message);
    this.name = 'PaymentError';
    this.code = code;
    this.kind = kind;
  }
}

/* ── helpers ───────────────────────────────────────────────────── */
const withTimeout = (p, ms) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

function httpMessage(status, serverMsg) {
  if (status === 401 || status === 403) return 'Your session has expired. Please sign in again and retry.';
  if (status === 404) return 'M-Pesa payments are temporarily unavailable. Please try again shortly.';
  if (status === 409) return 'A payment request already exists for this order. Check your phone or payment history.';
  if (status === 429) return 'Too many attempts. Please wait a minute before trying again.';
  if (status >= 500)  return 'The payment service is busy. Do not pay again — check your payment status in a moment.';
  return serverMsg || 'We could not start the M-Pesa request. Please check your details and try again.';
}

function pickMessage(data) {
  if (typeof data?.error === 'string') return data.error;
  if (typeof data?.message === 'string') return data.message;
  if (typeof data?.error?.message === 'string') return data.error.message;
  return null;
}

/** Authenticated POST to one of OUR Edge Functions.
 *  Plain fetch (not supabase.functions.invoke): the shared client adds extra global headers that an Edge
 *  Function's CORS allow-list may not include. We send only authorization, apikey and content-type. */
export async function callFunction(name, body) {
  const base = process.env.REACT_APP_SUPABASE_URL;
  const anon = process.env.REACT_APP_SUPABASE_ANON_KEY;

  let token;
  try {
    const { data } = await withTimeout(supabase.auth.getSession(), 8000);
    token = data?.session?.access_token;
  } catch { /* handled below */ }
  if (!token) throw new PaymentError('Your session has expired. Please sign in again and retry.', { code: 'http_401', kind: 'auth' });

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT);
  let resp;
  try {
    resp = await fetch(`${base}/functions/v1/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: anon, Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch (e) {
    clearTimeout(timer);
    if (e?.name === 'AbortError') {
      throw new PaymentError('The request is taking long. If a prompt arrived on your phone, complete it — do not pay twice.', { code: 'timeout', kind: 'ambiguous' });
    }
    throw new PaymentError('Connection interrupted. Your request may have gone through — check your payment status before trying again.', { code: 'network', kind: 'ambiguous' });
  }
  clearTimeout(timer);

  let data = null;
  try { data = await resp.json(); } catch { /* non-JSON body */ }

  if (!resp.ok) {
    const ambiguous = resp.status >= 500 || resp.status === 409 || resp.status === 408;
    throw new PaymentError(httpMessage(resp.status, pickMessage(data)), {
      code: `http_${resp.status}`,
      kind: resp.status === 401 || resp.status === 403 ? 'auth' : ambiguous ? 'ambiguous' : 'definitive',
    });
  }
  if (data && data.success === false) {
    throw new PaymentError(pickMessage(data) || 'The M-Pesa request was rejected. Please try again.', { code: 'rejected', kind: 'definitive' });
  }
  return data || {};
}

/* ── 1. pending payment row (the ONLY row created for an attempt) ─ */
/** Inserts the pending payment. payment_provider is deliberately NOT sent: the database insert guard
 *  controls it, and the Edge Function reserves the row for Safaricom. */
export async function createPendingPayment({ userId, paymentType, meta, amount, phone, displayName, reference, description }) {
  const row = {
    user_id:        userId,
    payment_type:   paymentType,
    plan:           meta.plan         || null,
    coins_amount:   meta.coins_amount || null,
    boost_days:     meta.boost_days   || null,
    post_id:        meta.post_id      || null,
    amount_kes:     amount,
    mpesa_phone:    phone,
    mpesa_name:     displayName || 'M-Pesa',
    reference_code: reference,
    status:         'pending',
    service_active: false,
    notes:          description || null,
  };
  const { data, error } = await supabase.from('payments').insert(row).select('id').single();
  if (error) {
    if (/price list|Invalid payment/i.test(error.message)) throw new PaymentError('This price is not valid. Please close and reopen the payment screen.', { code: 'price' });
    if (error.code === '23505') throw new PaymentError('Please tap Pay again.', { code: 'duplicate_ref' });
    throw new PaymentError('We could not start your payment. Please try again.', { code: 'insert_failed' });
  }
  return data.id;
}

/* ── 2a. STK Push ──────────────────────────────────────────────── */
export async function requestStkPush({ paymentId, phone }) {
  const data = await callFunction(FN_STK, { payment_id: paymentId, phone });
  return { paymentId: data.payment_id || paymentId, checkoutRequestId: data.checkout_request_id || null };
}

/* ── 2b. Dynamic QR ────────────────────────────────────────────── */
/** Turns whatever image form the backend stored into something an <img> can show.
 *  Accepts a data: URI or raw base64 PNG/JPEG. Never invents a QR; returns null if there is nothing usable. */
export function normalizeQrImage(value) {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  if (!v) return null;
  if (/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(v)) return v.replace(/\s/g, '');
  const compact = v.replace(/\s/g, '');
  if (compact.length >= 200 && /^[A-Za-z0-9+/]+={0,2}$/.test(compact)) {
    const mime = compact.startsWith('/9j/') ? 'image/jpeg' : 'image/png';
    return `data:${mime};base64,${compact}`;
  }
  return null;   // plain text / URL: not displayable as an image under our security policy
}

function extractQr(data) {
  const layers = [data, data?.data, data?.result, data?.qr].filter(x => x && typeof x === 'object');
  for (const d of layers) {
    for (const k of ['qr_code', 'qrCode', 'QRCode', 'qr_code_base64', 'qr_image', 'qr_base64', 'image']) {
      const img = normalizeQrImage(d[k]);
      if (img) return img;
    }
  }
  return normalizeQrImage(data?.qr);
}

/** Resolves { qr } where qr is a displayable image or null (caller then reads it from the payment row). */
export async function requestDynamicQr({ paymentId }) {
  const data = await callFunction(FN_QR, { payment_id: paymentId });
  return { qr: extractQr(data) };
}

/* ── reading the user's own payment rows ───────────────────────── */
export async function fetchPayment(paymentId) {
  let res = await supabase.from('payments').select(TRACK_COLUMNS).eq('id', paymentId).maybeSingle();
  if (res.error) res = await supabase.from('payments').select('*').eq('id', paymentId).maybeSingle();   // column-grant fallback
  return res.data || null;
}

export async function fetchStoredQr(paymentId) {
  const { data } = await supabase.from('payments').select('safaricom_qr_code').eq('id', paymentId).maybeSingle();
  return normalizeQrImage(data?.safaricom_qr_code);
}

/** Watches ONE payment row (realtime + polling fallback). Returns an unsubscribe fn. */
export function watchPayment(paymentId, onRow) {
  let stopped = false, timer = null, inFlight = false, ticks = 0;

  const poll = async () => {
    if (stopped || inFlight) return;
    inFlight = true;
    try { const row = await fetchPayment(paymentId); if (row && !stopped) onRow(row); } catch { /* retry next tick */ }
    inFlight = false;
    if (!stopped) { ticks += 1; timer = setTimeout(poll, ticks < 20 ? 3000 : 8000); }
  };
  poll();

  const channel = supabase
    .channel(`sfc-pay-${paymentId}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'payments', filter: `id=eq.${paymentId}` },
      (msg) => { if (!stopped && msg?.new) onRow({ ...msg.new }); })
    .subscribe();

  return () => { stopped = true; clearTimeout(timer); supabase.removeChannel(channel); };
}

/** The signed-in user's own payments (RLS also enforces this). */
export async function fetchMyPayments(userId, limit = 50) {
  const { data, error } = await supabase.from('payments')
    .select('id,payment_type,plan,coins_amount,boost_days,amount_kes,reference_code,status,service_active,payment_provider,safaricom_payment_method,safaricom_status,safaricom_transaction_id,safaricom_result_code,safaricom_result_desc,safaricom_transaction_amount,tuma_receipt_number,tuma_status,tuma_result_code,created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data || [];
}

/* ── provider status → UI phase ────────────────────────────────── */
const FAIL_MESSAGES = {
  '1':    'Insufficient M-Pesa balance. Top up and try again.',
  '17':   'M-Pesa could not process this request right now. Please try again.',
  '1001': 'Another M-Pesa transaction is in progress on that number. Wait a moment and retry.',
  '1019': 'The transaction expired. Please try again.',
  '1025': 'We could not send the prompt to that phone. Please try again.',
  '1032': 'You cancelled the M-Pesa prompt.',
  '1037': 'The prompt timed out — your phone did not respond in time.',
  '2001': 'Wrong M-Pesa PIN entered. Please try again.',
  '9999': 'M-Pesa could not process this request. Please try again.',
};

const hasValue = (v) => v !== null && v !== undefined && String(v).trim() !== '';

/** True only when the provider data is complete AND consistent. Mirrors the database activation guard. */
export function isVerifiedPaid(row) {
  if (!row) return false;
  return String(row.safaricom_status || '').toLowerCase() === 'completed'
    && hasValue(row.safaricom_result_code) && String(row.safaricom_result_code) === '0'
    && hasValue(row.safaricom_transaction_id)
    && hasValue(row.safaricom_transaction_amount)
    && Number(row.safaricom_transaction_amount) === Number(row.amount_kes);
}

/** Returns { phase, message?, receipt? }
 *  phase: waiting | received | confirmed | failed | initfailed | unknown
 *  'received' = the provider reports a verified payment. It is NOT service activation. */
export function derivePhase(row) {
  if (!row) return { phase: 'waiting' };
  const code = row.safaricom_result_code;
  const codeSeen = hasValue(code);
  const ss = String(row.safaricom_status || '').toLowerCase();
  const receipt = row.safaricom_transaction_id || null;

  if (row.status === 'confirmed') return { phase: 'confirmed', receipt };
  if (row.status === 'rejected' || row.status === 'failed' || row.status === 'refunded') {
    return { phase: 'failed', message: row.rejection_reason || FAIL_MESSAGES[String(code)] || row.safaricom_result_desc || 'This payment was not completed.' };
  }
  if (isVerifiedPaid(row)) return { phase: 'received', receipt };

  if (ss === 'initiation_failed') return { phase: 'initfailed', message: row.safaricom_result_desc || 'M-Pesa could not start this payment. Nothing was charged.' };
  if (ss === 'initiation_unknown') return { phase: 'unknown', receipt, message: 'We could not confirm whether the M-Pesa request was sent.' };

  if (ss === 'failed' || (codeSeen && String(code) !== '0')) {
    return { phase: 'failed', message: FAIL_MESSAGES[String(code)] || row.safaricom_result_desc || 'The M-Pesa payment was not completed.' };
  }
  // provider says "completed" (or code 0) but receipt/amount is missing or does not match: never treated as paid
  if (ss === 'completed' || (codeSeen && String(code) === '0')) {
    return { phase: 'unknown', receipt, message: 'We received an incomplete confirmation from M-Pesa.' };
  }
  return { phase: 'waiting', callbackSeen: ss === 'callback_received' || !!row.safaricom_callback_received_at };
}

/* ── labels for history / admin ────────────────────────────────── */
export const PROVIDER_LABEL = { safaricom: 'Safaricom M-Pesa', tuma: 'Tuma (legacy)', manual: 'Manual Till' };
export const METHOD_LABEL   = { stk_push: 'STK Push', dynamic_qr: 'Dynamic QR' };

export function methodLabel(row) {
  if (row.payment_provider === 'safaricom') return METHOD_LABEL[row.safaricom_payment_method] || 'M-Pesa';
  if (row.payment_provider === 'tuma') return 'STK Push';
  return 'Pay to Till';
}

export function receiptOf(row) {
  return row.safaricom_transaction_id || row.tuma_receipt_number || null;
}

/** One status line for lists. tone: green | amber | red | slate */
export function describePayment(row) {
  if (row.status === 'confirmed') return { label: row.service_active ? 'Activated' : 'Confirmed', tone: 'green' };
  if (row.status === 'rejected' || row.status === 'failed') return { label: 'Not completed', tone: 'red' };
  if (row.status === 'refunded') return { label: 'Refunded', tone: 'slate' };
  if (row.payment_provider === 'safaricom') {
    const p = derivePhase(row).phase;
    if (p === 'received')   return { label: 'Paid · awaiting activation', tone: 'amber' };
    if (p === 'failed')     return { label: 'Not completed', tone: 'red' };
    if (p === 'initfailed') return { label: 'Could not start', tone: 'red' };
    if (p === 'unknown')    return { label: 'Under review', tone: 'amber' };
    return { label: 'Waiting for M-Pesa', tone: 'slate' };
  }
  // historical Tuma / manual rows (read-only)
  if (row.payment_provider === 'tuma' && String(row.tuma_result_code) === '0' && row.tuma_receipt_number) return { label: 'Paid · awaiting activation', tone: 'amber' };
  return { label: 'Pending', tone: 'amber' };
}

export function serviceLabel(row) {
  switch (row.payment_type) {
    case 'subscription':   return `${row.plan ? row.plan[0].toUpperCase() + row.plan.slice(1) : ''} subscription`.trim();
    case 'boost':          return `Post boost · ${row.boost_days || 1} day${(row.boost_days || 1) > 1 ? 's' : ''}`;
    case 'coins':          return `${Number(row.coins_amount || 0).toLocaleString('en-KE')} B-Link coins`;
    case 'verification':   return 'Verified badge';
    case 'business_page':  return 'Business page';
    case 'microtransaction': return 'Test payment';
    default:               return row.payment_type || 'Payment';
  }
}
