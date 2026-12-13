// src/lib/tumaClient.js
// The ONLY place the browser talks to the Tuma Edge Functions.
// - Calls the deployed `tuma-stk-push` function with the signed-in user's session (JWT).
// - The Tuma API key never reaches the browser: only the Edge Function holds it.
// - Nothing here confirms a payment, credits coins or activates a service. A callback only
//   updates provider tracking; the admin confirmation RPC stays the single activation path.
//
// VERIFIED backend contract (deployed functions, v1):
//   1. The browser inserts a PENDING row in public.payments (existing insert guard + RLS apply).
//   2. POST tuma-stk-push  { payment_id, phone: "2547XXXXXXXX" }  (JWT of the signed-in user)
//      -> { success: true, message, payment_id, checkout_request_id }
//      The function reads amount / type / plan / boost_days / coins_amount from the database, never from us.
//   3. tuma-callback (called by Tuma, not by the browser) records tuma_* tracking fields only.
//      public.payments.status stays 'pending' until an admin runs admin_confirm_payment.
import { supabase } from './supabaseClient';

const FN_STK          = 'tuma-stk-push';
const REQUEST_TIMEOUT = 30000;
const TRACK_COLUMNS   = 'id,status,payment_provider,tuma_status,tuma_result_code,tuma_result_desc,tuma_receipt_number,tuma_checkout_request_id,tuma_callback_received_at,created_at';

export class TumaError extends Error {
  constructor(message, { code = 'unknown', recoverable = true } = {}) {
    super(message);
    this.name = 'TumaError';
    this.code = code;
    this.recoverable = recoverable;
  }
}

/* ── helpers ────────────────────────────────────────────────────── */
const withTimeout = (p, ms) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new TumaError('timeout', { code: 'timeout' })), ms))]);

async function readFunctionError(error) {
  const status = error?.context?.status;
  let body = null;
  try { body = await error?.context?.json?.(); } catch { /* not JSON */ }
  const serverMsg = body?.error || body?.message || body?.detail || null;
  return { status, serverMsg: typeof serverMsg === 'string' ? serverMsg : null };
}

function friendly(status, serverMsg) {
  if (status === 401 || status === 403) return 'Your session has expired. Please sign in again and retry.';
  if (status === 404) return 'M-Pesa payments are temporarily unavailable. Please try again shortly.';
  if (status === 409) return 'A prompt was already requested for this payment. Check your phone or payment history.';
  if (status === 429) return 'Too many attempts. Please wait a minute before trying again.';
  if (status >= 500)  return serverMsg || 'The payment provider is not responding. Please try again in a moment.';
  return serverMsg || 'We could not start the M-Pesa request. Please check your number and try again.';
}

/* ── 1. pending payment row (the ONLY row created for an STK attempt) ── */
/** Inserts the pending Tuma payment. The database insert guard re-checks owner, price and forces status 'pending'. */
export async function createPendingPayment({ userId, paymentType, meta, amount, phone, displayName, reference, description }) {
  const row = {
    user_id:        userId,
    payment_type:   paymentType,
    plan:           meta.plan         || null,
    coins_amount:   meta.coins_amount || null,
    boost_days:     meta.boost_days   || null,
    post_id:        meta.post_id      || null,
    amount_kes:     amount,
    payment_provider: 'tuma',
    mpesa_phone:    phone,
    mpesa_name:     displayName || 'M-Pesa STK',
    reference_code: reference,
    status:         'pending',        // stays pending — only admin_confirm_payment activates
    service_active: false,
    notes:          description || null,
  };
  const { data, error } = await supabase.from('payments').insert(row).select('id').single();
  if (error) {
    if (/price list|Invalid payment/i.test(error.message)) throw new TumaError('This price is not valid. Please close and reopen the payment screen.', { code: 'price' });
    if (error.code === '23505') throw new TumaError('Please tap Pay again.', { code: 'duplicate_ref' });
    throw new TumaError('We could not start your payment. Please try again.', { code: 'insert_failed' });
  }
  return data.id;
}

/* ── 2. STK push for an existing payment ───────────────────────── */
/** Resolves { paymentId, checkoutRequestId }. Throws TumaError; code 'timeout' means the outcome is UNKNOWN. */
export async function requestStkPush({ paymentId, phone }) {
  let res;
  try {
    res = await withTimeout(
      supabase.functions.invoke(FN_STK, { body: { payment_id: paymentId, phone } }),
      REQUEST_TIMEOUT,
    );
  } catch (e) {
    if (e instanceof TumaError) throw new TumaError('The request is taking long. Check your phone — if a prompt arrived, complete it.', { code: 'timeout' });
    throw new TumaError('No connection. Check your internet and try again.', { code: 'network' });
  }

  const { data, error } = res;
  if (error) {
    const { status, serverMsg } = await readFunctionError(error);
    if (!status) throw new TumaError('No connection. Check your internet and try again.', { code: 'network' });
    throw new TumaError(friendly(status, serverMsg), { code: `http_${status}`, recoverable: status !== 401 && status !== 403 });
  }
  if (!data || data.success !== true) {
    throw new TumaError(typeof data?.error === 'string' ? data.error : (data?.message || 'The M-Pesa request was rejected. Please try again.'), { code: 'rejected' });
  }
  return { paymentId: data.payment_id || paymentId, checkoutRequestId: data.checkout_request_id || null };
}

export async function fetchTrackedPayment(paymentId) {
  const { data } = await supabase.from('payments').select(TRACK_COLUMNS).eq('id', paymentId).maybeSingle();
  return data || null;
}

/** Watches the user's own payment row (realtime + polling fallback). Returns an unsubscribe fn. */
export function watchPayment(paymentId, onRow) {
  let stopped = false, timer = null, inFlight = false, ticks = 0;

  const poll = async () => {
    if (stopped || inFlight) return;
    inFlight = true;
    try { const row = await fetchTrackedPayment(paymentId); if (row && !stopped) onRow(row); } catch { /* retry next tick */ }
    inFlight = false;
    if (!stopped) { ticks += 1; timer = setTimeout(poll, ticks < 20 ? 3000 : 8000); }
  };
  poll();

  const channel = supabase
    .channel(`tuma-pay-${paymentId}`)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'payments', filter: `id=eq.${paymentId}` },
      (msg) => { if (!stopped && msg?.new) onRow({ ...msg.new }); })
    .subscribe();

  return () => { stopped = true; clearTimeout(timer); supabase.removeChannel(channel); };
}

/* ── provider status → UI phase ─────────────────────────────────── */
const FAIL_MESSAGES = {
  '1':    'Insufficient M-Pesa balance. Top up and try again.',
  '1001': 'Another M-Pesa transaction is in progress on that number. Wait a moment and retry.',
  '1019': 'The transaction expired. Please try again.',
  '1025': 'We could not send the prompt to that phone. Please try again.',
  '1032': 'You cancelled the M-Pesa prompt.',
  '1037': 'The prompt timed out — your phone did not respond in time.',
  '2001': 'Wrong M-Pesa PIN entered. Please try again.',
  '9999': 'M-Pesa could not process this request. Please try again.',
};

/** Returns { phase: 'waiting' | 'received' | 'confirmed' | 'failed' | 'unknown', message?, receipt? }
 *  'received' = provider reports success. It is NOT activation — an admin still has to confirm. */
export function derivePhase(row) {
  if (!row) return { phase: 'waiting' };
  const code = row.tuma_result_code;
  const hasCode = code !== null && code !== undefined && String(code).trim() !== '';
  const ts = String(row.tuma_status || '').toLowerCase();
  const receipt = row.tuma_receipt_number || null;
  const callbackSeen = !!row.tuma_callback_received_at || hasCode;

  if (row.status === 'confirmed') return { phase: 'confirmed', receipt };
  if (row.status === 'rejected' || row.status === 'failed' || row.status === 'refunded') {
    return { phase: 'failed', message: FAIL_MESSAGES[String(code)] || row.tuma_result_desc || 'This payment was not completed.' };
  }
  const ok = ts === 'completed' && hasCode && String(code) === '0';
  if (ok) return { phase: 'received', receipt };
  if ((hasCode && String(code) !== '0') || /(fail|cancel|reject|timeout|timed|expire|error|declin)/.test(ts)) {
    return { phase: 'failed', message: FAIL_MESSAGES[String(code)] || row.tuma_result_desc || 'The M-Pesa payment was not completed.' };
  }
  // callback arrived but says something we do not recognise (e.g. completed without code 0): never treat as paid
  if (callbackSeen) return { phase: 'unknown', receipt };
  return { phase: 'waiting' };
}
