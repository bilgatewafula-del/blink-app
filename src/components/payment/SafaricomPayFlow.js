// src/components/payment/SafaricomPayFlow.js
// M-Pesa payment via Safaricom Daraja: STK Push (prompt on the phone) or Dynamic QR (scan in M-Pesa).
// This component creates NO service. It creates one pending payment row, asks the backend to start the
// provider request for THAT row, then only watches the row. A provider callback is tracking data; the
// service is activated afterwards by the admin confirmation workflow (and the database guard).
import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Smartphone, QrCode, ShieldCheck, CheckCircle2, XCircle, RefreshCw, Clock,
  AlertTriangle, Lock, Copy, Check,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabaseClient';
import {
  createPendingPayment, requestStkPush, requestDynamicQr, fetchPayment, fetchStoredQr,
  normalizeQrImage, watchPayment, derivePhase,
} from '../../lib/safaricomClient';
import {
  formatKES, generateReference, normalizeKenyanPhone, formatPhoneLocal, maskPhone, PAYMENT_SLOW_AFTER_SECONDS,
} from '../../utils/paymentUtils';

const PHONE_KEY  = 'blink_pay_phone';
const ACTIVE_KEY = 'blink_pay_active';      // survives a page refresh so the SAME payment is tracked
const NOTIFY_KEY = 'blink_pay_notified';

const readJSON = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const dropKey = (k) => { try { localStorage.removeItem(k); } catch { /* private mode */ } };
const readSavedPhone = () => { try { return localStorage.getItem(PHONE_KEY) || ''; } catch { return ''; } };
const savePhone = (v) => { try { localStorage.setItem(PHONE_KEY, v); } catch { /* private mode */ } };

const WAIT_MAX_MS   = 30 * 60 * 1000;        // a "waiting" attempt older than this is considered expired
const REVIEW_MAX_MS = 24 * 60 * 60 * 1000;   // paid / under-review attempts stay visible this long

const STEPS = {
  stk: ['Request sent', 'Enter PIN on your phone', 'Payment received'],
  qr:  ['QR code ready', 'Scan & pay in M-Pesa', 'Payment received'],
};

const BRAND = '#7C3AED';

export default function SafaricomPayFlow({ title, amount, paymentType, paymentMeta, description, onDone, onPaymentCreated }) {
  const { user, profile } = useAuth();

  const [method,  setMethod]  = useState('stk');            // 'stk' | 'qr'
  const [phase,   setPhase]   = useState('checking');       // checking|form|sending|waiting|received|confirmed|failed|initfailed|unknown
  const [phone,   setPhone]   = useState(() => readSavedPhone() || profile?.phone || '');
  const [touched, setTouched] = useState(false);
  const [error,   setError]   = useState('');
  const [failMsg, setFailMsg] = useState('');
  const [row,     setRow]     = useState(null);
  const [qr,      setQr]      = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [copied,  setCopied]  = useState(false);
  const [checking, setChecking] = useState(false);

  const sendingRef   = useRef(false);   // hard guard against double taps
  const unwatchRef   = useRef(null);
  const paymentRef   = useRef(null);    // { id, started, method } — ONE row per attempt
  const boostedRef   = useRef(false);
  const clientRef    = useRef(generateReference());
  const mountedRef   = useRef(true);
  const methodRef    = useRef('stk');

  const normalized = useMemo(() => normalizeKenyanPhone(phone), [phone]);
  const phoneError = touched && !normalized ? 'Enter a valid Safaricom number, e.g. 0712 345 678.' : '';

  // identifies "this exact purchase" so a refresh resumes it instead of creating a duplicate
  const attemptKey = useMemo(() => [
    user?.id, paymentType, amount, paymentMeta?.plan || '', paymentMeta?.coins_amount || '',
    paymentMeta?.boost_days || '', paymentMeta?.post_id || '',
  ].join('|'), [user?.id, paymentType, amount, paymentMeta]);

  useEffect(() => { methodRef.current = method; }, [method]);
  useEffect(() => () => { mountedRef.current = false; unwatchRef.current?.(); }, []);

  // seconds counter while waiting
  useEffect(() => {
    if (phase !== 'waiting') return undefined;
    setElapsed(0);
    const t = setInterval(() => setElapsed(s => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  /* ── side effects that must happen once per payment ─────────── */
  const notifyAdmins = useCallback(async (paymentId) => {
    if (paymentType === 'microtransaction') return;
    const done = readJSON(NOTIFY_KEY) || [];
    if (done.includes(paymentId)) return;
    writeJSON(NOTIFY_KEY, [...done.slice(-20), paymentId]);
    try {
      const { data: admins } = await supabase.from('users').select('id').in('role', ['blink', 'admin']);
      if (admins?.length) {
        await supabase.from('notifications').insert(admins.map(a => ({
          user_id: a.id, from_user_id: user.id, type: 'admin_action', is_read: false,
          message: `M-Pesa payment received — awaiting activation · ${formatKES(amount)} · ${paymentType}`,
        })));
      }
    } catch { /* admins also see the payment in their panel */ }
  }, [user?.id, amount, paymentType]);

  const attachBoost = useCallback(async (paymentId) => {
    if (paymentType !== 'boost' || !paymentMeta?.post_id || boostedRef.current) return;
    boostedRef.current = true;
    try {
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + (paymentMeta.boost_days || 1));
      await supabase.from('boosts').insert({
        post_id: paymentMeta.post_id, user_id: user.id, payment_id: paymentId,
        duration_days: paymentMeta.boost_days || 1, amount_kes: amount,
        status: 'pending', expires_at: expiresAt.toISOString(),   // stays pending until the admin confirms
      });
    } catch { /* admin confirmation also handles the boost */ }
  }, [paymentType, paymentMeta, user?.id, amount]);

  /* ── tracking ───────────────────────────────────────────────── */
  const applyRow = useCallback((r, paymentId) => {
    if (!mountedRef.current) return;
    setRow(r);
    const d = derivePhase(r);
    if (r.safaricom_qr_code) { const img = normalizeQrImage(r.safaricom_qr_code); if (img) setQr(img); }

    if (d.phase === 'waiting') { setPhase(p => (p === 'sending' || p === 'checking' ? 'waiting' : p)); return; }
    if (d.phase === 'failed' || d.phase === 'initfailed') {
      unwatchRef.current?.(); unwatchRef.current = null;
      dropKey(ACTIVE_KEY);
      setFailMsg(d.message || ''); setPhase(d.phase); return;
    }
    if (d.phase === 'confirmed') {
      unwatchRef.current?.(); unwatchRef.current = null;
      dropKey(ACTIVE_KEY);
      setPhase('confirmed'); return;
    }
    if (d.phase === 'received') notifyAdmins(paymentId);
    setFailMsg(d.message || '');
    setPhase(d.phase);          // received | unknown — keep watching: an admin may activate it meanwhile
  }, [notifyAdmins]);

  const track = useCallback((paymentId) => {
    unwatchRef.current?.();
    unwatchRef.current = watchPayment(paymentId, (r) => applyRow(r, paymentId));
  }, [applyRow]);

  /* ── resume after a refresh / reopen ────────────────────────── */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved = readJSON(ACTIVE_KEY);
      if (!saved || saved.key !== attemptKey || !saved.id) { if (!cancelled) setPhase('form'); return; }
      const age = Date.now() - (saved.t || 0);
      const fresh = await fetchPayment(saved.id).catch(() => null);
      if (cancelled) return;
      if (!fresh) { dropKey(ACTIVE_KEY); setPhase('form'); return; }
      const d = derivePhase(fresh);
      const tooOld = (d.phase === 'waiting' && age > WAIT_MAX_MS) || age > REVIEW_MAX_MS;
      if (tooOld || d.phase === 'failed' || d.phase === 'initfailed' || d.phase === 'confirmed') {
        dropKey(ACTIVE_KEY); setPhase('form'); return;
      }
      const m = saved.method === 'qr' ? 'qr' : 'stk';
      setMethod(m); methodRef.current = m;
      if (saved.phone) setPhone(saved.phone);
      paymentRef.current = { id: saved.id, started: true, method: m };
      clientRef.current = saved.ref || clientRef.current;
      boostedRef.current = true;
      if (m === 'qr') { const img = await fetchStoredQr(saved.id).catch(() => null); if (!cancelled && img) setQr(img); }
      applyRow(fresh, saved.id);
      track(saved.id);
    })();
    return () => { cancelled = true; };
  // run once per purchase identity
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptKey]);

  /* ── pay ────────────────────────────────────────────────────── */
  const handlePay = async () => {
    if (sendingRef.current) return;
    setTouched(true);
    if (!normalized) { setError(''); return; }
    sendingRef.current = true;
    setError(''); setPhase('sending');
    savePhone(formatPhoneLocal(normalized).replace(/\s/g, ''));
    const m = methodRef.current;

    try {
      // 1) one pending row per attempt; re-used only when the provider request was provably never started
      if (!paymentRef.current) {
        const id = await createPendingPayment({
          userId: user.id, paymentType, meta: paymentMeta || {}, amount, phone: normalized,
          displayName: profile?.display_name, reference: clientRef.current, description: description || title,
        });
        paymentRef.current = { id, started: false, method: m };
        writeJSON(ACTIVE_KEY, { key: attemptKey, id, method: m, phone: normalized, ref: clientRef.current, t: Date.now() });
        onPaymentCreated?.({ id });
        attachBoost(id);
      }
      const { id } = paymentRef.current;

      // 2) ask the backend to start the provider request for THAT row (amount/type come from the database)
      if (!paymentRef.current.started) {
        try {
          if (m === 'stk') {
            await requestStkPush({ paymentId: id, phone: normalized });
          } else {
            const res = await requestDynamicQr({ paymentId: id });
            if (res.qr) setQr(res.qr);
          }
          paymentRef.current.started = true;
        } catch (e) {
          if (e?.kind === 'ambiguous') paymentRef.current.started = true;   // may have reached Safaricom: never re-send, just watch the row
          else throw e;
        }
      }
      setPhase('waiting');
      track(id);
      if (m === 'qr') fetchStoredQr(id).then(img => { if (img && mountedRef.current) setQr(prev => prev || img); }).catch(() => {});
    } catch (e) {
      setError(e?.message || 'Something went wrong. Please try again.');
      if (e?.code === 'duplicate_ref') clientRef.current = generateReference();
      setPhase('form');
    }
    sendingRef.current = false;
  };

  /** A finished attempt (failed / cancelled / could not start) gets a brand-new row and reference. */
  const startOver = () => {
    unwatchRef.current?.(); unwatchRef.current = null;
    paymentRef.current = null; boostedRef.current = false;
    dropKey(ACTIVE_KEY);
    clientRef.current = generateReference();
    setFailMsg(''); setError(''); setRow(null); setQr(null); setPhase('form');
  };

  const checkNow = async () => {
    const p = paymentRef.current;
    if (!p || checking) return;
    setChecking(true);
    try {
      const r = await fetchPayment(p.id);
      if (r) applyRow(r, p.id);
      if (methodRef.current === 'qr' && !qr) { const img = await fetchStoredQr(p.id); if (img) setQr(img); }
      if (!unwatchRef.current) track(p.id);
    } catch { /* next poll will retry */ }
    if (mountedRef.current) setChecking(false);
  };

  const copyRef = async () => {
    const text = row?.reference_code || clientRef.current;
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard unavailable */ }
  };

  const isTest = paymentType === 'microtransaction';
  const slow = phase === 'waiting' && elapsed >= PAYMENT_SLOW_AFTER_SECONDS;
  // nothing was ever registered with the provider: the request never reached the backend
  const neverStarted = phase === 'waiting' && elapsed >= 120 && row && !row.safaricom_status && !row.safaricom_checkout_request_id;
  const stepIndex = phase === 'waiting' ? (row?.safaricom_callback_received_at ? 2 : 1) : (phase === 'received' || phase === 'confirmed') ? 3 : 0;
  const refCode = row?.reference_code || clientRef.current;
  const receipt = row?.safaricom_transaction_id || null;

  const primaryBtn = { background: BRAND, boxShadow: '0 8px 24px rgba(124,58,237,0.3)' };

  /* ── CHECKING (resume lookup) ───────────────────────────────── */
  if (phase === 'checking') {
    return (
      <div className="px-5 py-14 flex flex-col items-center" role="status" aria-live="polite">
        <div className="w-8 h-8 border-[3px] border-[#7C3AED]/25 border-t-[#7C3AED] rounded-full animate-spin" />
        <p className="text-[#64748B] text-sm mt-3">Checking your payment…</p>
      </div>
    );
  }

  /* ── FORM ───────────────────────────────────────────────────── */
  if (phase === 'form' || phase === 'sending') {
    const sending = phase === 'sending';
    return (
      <div className="px-5 pt-4 pb-2">
        <div className="grid grid-cols-2 gap-2 bg-[#F1F5F9] p-1 rounded-2xl mb-4" role="tablist" aria-label="Payment method">
          {[
            { key: 'stk', label: 'M-Pesa prompt', Icon: Smartphone },
            { key: 'qr',  label: 'Scan QR code',  Icon: QrCode },
          ].map(({ key, label, Icon }) => (
            <button
              key={key} role="tab" aria-selected={method === key} disabled={sending}
              onClick={() => { setMethod(key); setError(''); }}
              className={`py-2.5 rounded-xl text-[13px] font-bold flex items-center justify-center gap-1.5 transition-all disabled:opacity-60 ${method === key ? 'bg-white text-[#6D28D9] shadow-sm' : 'text-[#64748B]'}`}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>

        <div className="flex items-start gap-3 mb-4">
          <div className="w-10 h-10 rounded-2xl bg-[#7C3AED]/10 flex items-center justify-center flex-shrink-0">
            {method === 'stk' ? <Smartphone size={20} className="text-[#6D28D9]" /> : <QrCode size={20} className="text-[#6D28D9]" />}
          </div>
          <div>
            <p className="text-[#111827] font-bold text-sm">{method === 'stk' ? 'Pay with an M-Pesa prompt' : 'Pay by scanning a QR code'}</p>
            <p className="text-[#64748B] text-xs leading-snug mt-0.5">
              {method === 'stk'
                ? 'Enter your Safaricom number. We’ll send a prompt to your phone — just enter your M-Pesa PIN.'
                : 'We’ll show a QR code made for this payment. Scan it in the M-Pesa app and confirm with your PIN.'}
            </p>
          </div>
        </div>

        <label htmlFor="pay-phone" className="text-[#64748B] text-[11px] font-bold uppercase tracking-wider block mb-1.5">
          M-Pesa phone number
        </label>
        <div className={`flex items-center rounded-2xl border bg-[#F1F5F9] transition-all focus-within:border-[#7C3AED]/60 ${phoneError ? 'border-red-400' : 'border-[#E2E8F0]'}`}>
          <span className="pl-4 pr-2 text-[#64748B] text-[15px] font-semibold select-none">+254</span>
          <input
            id="pay-phone" type="tel" inputMode="tel" autoComplete="tel-national" disabled={sending} maxLength={16}
            value={phone}
            onChange={e => { setPhone(e.target.value.replace(/[^\d\s+-]/g, '')); setError(''); }}
            onBlur={() => setTouched(true)}
            onKeyDown={e => { if (e.key === 'Enter') handlePay(); }}
            placeholder="0712 345 678"
            aria-invalid={!!phoneError} aria-describedby="pay-phone-help"
            className="flex-1 min-w-0 bg-transparent py-3.5 pr-4 text-[#111827] text-[16px] placeholder-[#94A3B8] focus:outline-none disabled:opacity-60"
          />
          {normalized && <CheckCircle2 size={18} className="text-green-600 mr-3 flex-shrink-0" aria-label="Valid number" />}
        </div>
        <p id="pay-phone-help" className={`text-[11px] mt-1.5 ${phoneError ? 'text-red-600' : 'text-[#94A3B8]'}`}>
          {phoneError || (normalized
            ? (method === 'stk' ? `Prompt will be sent to ${formatPhoneLocal(normalized)}` : `Payment will be matched to ${formatPhoneLocal(normalized)}`)
            : 'Works with 07… or 01… numbers registered on M-Pesa.')}
        </p>

        {error && (
          <div role="alert" className="bg-red-500/10 border border-red-500/25 rounded-xl px-4 py-3 mt-4 flex items-start gap-2">
            <AlertTriangle size={14} className="text-red-600 flex-shrink-0 mt-0.5" />
            <p className="text-red-600 text-sm">{error}</p>
          </div>
        )}

        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-4 py-3 mt-4 flex items-start gap-2">
          <ShieldCheck size={15} className="text-[#6D28D9] flex-shrink-0 mt-0.5" />
          <p className="text-[#64748B] text-[11.5px] leading-relaxed">
            {isTest
              ? 'Test payment. It activates nothing and credits no coins.'
              : 'Your service is activated once the payment is verified — usually within 5–60 minutes. You’ll get a notification.'}
          </p>
        </div>

        <button
          onClick={handlePay} disabled={sending}
          className="w-full mt-5 py-4 rounded-2xl font-bold text-white text-[15px] disabled:opacity-60 flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
          style={primaryBtn}
        >
          {sending
            ? <><div className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" /> {method === 'stk' ? 'Sending prompt…' : 'Generating QR…'}</>
            : <><Lock size={15} /> {method === 'stk' ? `Pay ${formatKES(amount)} with M-Pesa` : `Get QR code · ${formatKES(amount)}`}</>}
        </button>
        <p className="text-[#94A3B8] text-[11px] text-center mt-3">Secure M-Pesa by Safaricom · We never see your PIN</p>
      </div>
    );
  }

  /* ── WAITING ────────────────────────────────────────────────── */
  if (phase === 'waiting') {
    const mm = Math.floor(elapsed / 60);
    const ss = String(elapsed % 60).padStart(2, '0');
    const steps = STEPS[method];
    return (
      <div className="px-5 pt-5 pb-2 text-center" role="status" aria-live="polite">
        {method === 'stk' ? (
          <>
            <div className="relative w-20 h-20 mx-auto mb-4">
              <span className="absolute inset-0 rounded-full bg-[#7C3AED]/15 animate-ping" />
              <div className="relative w-20 h-20 rounded-full bg-[#7C3AED]/10 flex items-center justify-center">
                <Smartphone size={34} className="text-[#6D28D9]" />
              </div>
            </div>
            <h3 className="text-[#111827] font-black text-lg">Check your phone</h3>
            <p className="text-[#64748B] text-sm mt-1 leading-snug">
              An M-Pesa prompt was sent to <strong className="text-[#111827]">{maskPhone(normalized)}</strong>.<br />Enter your PIN to pay {formatKES(amount)}.
            </p>
          </>
        ) : (
          <>
            <h3 className="text-[#111827] font-black text-lg">Scan to pay {formatKES(amount)}</h3>
            <div className="mx-auto mt-3 w-[232px] h-[232px] rounded-2xl bg-white border border-[#E2E8F0] p-3 flex items-center justify-center shadow-sm">
              {qr
                ? <img src={qr} alt={`M-Pesa QR code to pay ${formatKES(amount)}`} width={208} height={208} className="w-full h-full object-contain" style={{ imageRendering: 'pixelated' }} draggable={false} />
                : <div className="flex flex-col items-center gap-2 text-[#94A3B8]">
                    <div className="w-7 h-7 border-[3px] border-[#7C3AED]/25 border-t-[#7C3AED] rounded-full animate-spin" />
                    <span className="text-xs">Loading your QR code…</span>
                  </div>}
            </div>
            <p className="text-[#64748B] text-[12.5px] mt-3 leading-snug">
              Open the <strong className="text-[#111827]">M-Pesa app</strong> → <strong className="text-[#111827]">Scan QR</strong>, scan this code and confirm with your PIN. The amount is already filled in.
            </p>
            {!qr && elapsed >= 15 && (
              <p className="text-orange-700 text-[12px] mt-2">The QR code is taking a while. Tap “Check status” — don’t start another payment.</p>
            )}
          </>
        )}

        <ol className="text-left mt-5 space-y-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4">
          {steps.map((s, i) => {
            const done = i < stepIndex, active = i === stepIndex;
            return (
              <li key={s} className="flex items-center gap-3">
                {done ? <CheckCircle2 size={18} className="text-green-600" />
                  : active ? <div className="w-[18px] h-[18px] border-2 border-[#7C3AED]/30 border-t-[#7C3AED] rounded-full animate-spin" />
                  : <div className="w-[18px] h-[18px] rounded-full border-2 border-[#E2E8F0]" />}
                <span className={`text-[13px] ${done ? 'text-[#111827] font-semibold' : active ? 'text-[#111827] font-bold' : 'text-[#94A3B8]'}`}>{s}</span>
              </li>
            );
          })}
        </ol>

        <div className="flex items-center justify-between mt-3 px-1">
          <p className="text-[#94A3B8] text-xs flex items-center gap-1"><Clock size={12} /> Waiting {mm}:{ss}</p>
          <button onClick={copyRef} className="text-[#64748B] text-[11px] font-mono flex items-center gap-1 active:opacity-70" aria-label="Copy payment reference">
            {refCode} {copied ? <Check size={12} className="text-green-600" /> : <Copy size={12} />}
          </button>
        </div>

        {(slow || (method === 'qr' && elapsed >= 20)) && (
          <div className="bg-orange-500/10 border border-orange-500/20 rounded-xl px-4 py-3 mt-4 text-left">
            <p className="text-orange-700 text-[12px] leading-relaxed">
              {method === 'stk'
                ? 'Taking longer than usual. Make sure your phone is on and has network. If you already paid, don’t pay again — it will show up here shortly.'
                : 'Already paid? Don’t pay again — the confirmation can take a minute to arrive.'}
            </p>
          </div>
        )}

        <button
          onClick={checkNow} disabled={checking}
          className="w-full mt-4 py-3.5 rounded-2xl font-bold text-[#6D28D9] text-sm bg-[#7C3AED]/10 disabled:opacity-60 flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
        >
          <RefreshCw size={14} className={checking ? 'animate-spin' : ''} /> {method === 'qr' ? 'I’ve paid — check status' : 'Check status'}
        </button>

        {neverStarted && (
          <button onClick={startOver} className="w-full mt-2 py-3 rounded-2xl font-semibold text-[#64748B] text-[13px] active:scale-[0.98]">
            Nothing happened? Start a new payment
          </button>
        )}

        <button onClick={onDone} className="w-full mt-2 py-3.5 rounded-2xl font-bold text-[#64748B] text-sm bg-[#F1F5F9] active:scale-[0.98] transition-all">
          Close — keep it pending
        </button>
      </div>
    );
  }

  /* ── RECEIVED / CONFIRMED ───────────────────────────────────── */
  if (phase === 'received' || phase === 'confirmed') {
    const confirmed = phase === 'confirmed';
    return (
      <div className="px-5 py-8 text-center" role="status" aria-live="polite">
        <div className="w-20 h-20 rounded-full bg-green-500/15 flex items-center justify-center mx-auto mb-4">
          <CheckCircle2 size={40} className="text-green-700" />
        </div>
        <h3 className="text-[#111827] font-black text-xl mb-2">{confirmed ? 'Payment confirmed' : 'Payment received'}</h3>
        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl px-4 py-3 mb-4 text-left space-y-2">
          <div className="flex justify-between"><span className="text-[#64748B] text-sm">Amount</span><span className="text-[#111827] font-bold">{formatKES(amount)}</span></div>
          {receipt && <div className="flex justify-between"><span className="text-[#64748B] text-sm">M-Pesa receipt</span><span className="text-[#111827] font-black font-mono">{receipt}</span></div>}
          <div className="flex justify-between"><span className="text-[#64748B] text-sm">Reference</span><span className="text-[#111827] font-mono text-sm">{refCode}</span></div>
          <div className="flex justify-between">
            <span className="text-[#64748B] text-sm">Service</span>
            <span className={`font-bold ${confirmed ? 'text-green-700' : 'text-yellow-700'}`}>{confirmed ? 'Activated' : isTest ? 'Nothing to activate' : 'Awaiting activation'}</span>
          </div>
        </div>
        {!confirmed && !isTest && (
          <div className="bg-[#7C3AED]/10 border border-[#7C3AED]/20 rounded-2xl p-4 mb-5 text-left">
            <p className="text-[#6D28D9] font-bold text-sm mb-1">What happens next?</p>
            <p className="text-[#64748B] text-xs leading-relaxed">
              Your M-Pesa payment went through. Our team verifies it and activates your service — usually within 5–60 minutes. You’ll be notified.
            </p>
          </div>
        )}
        <button onClick={onDone} className="w-full py-4 rounded-2xl font-bold text-white" style={{ background: BRAND }}>Done</button>
      </div>
    );
  }

  /* ── UNKNOWN outcome ────────────────────────────────────────── */
  if (phase === 'unknown') {
    return (
      <div className="px-5 py-8 text-center" role="status" aria-live="polite">
        <div className="w-20 h-20 rounded-full bg-orange-500/15 flex items-center justify-center mx-auto mb-4">
          <AlertTriangle size={36} className="text-orange-700" />
        </div>
        <h3 className="text-[#111827] font-black text-xl mb-2">We’re checking your payment</h3>
        <p className="text-[#64748B] text-sm leading-snug mb-1">
          {failMsg || 'We could not confirm the outcome yet.'} Please don’t pay again — we’ll verify it and notify you.
        </p>
        <p className="text-[#94A3B8] text-xs font-mono mb-5">Reference {refCode}</p>
        <button
          onClick={checkNow} disabled={checking}
          className="w-full mb-2 py-3.5 rounded-2xl font-bold text-[#6D28D9] text-sm bg-[#7C3AED]/10 disabled:opacity-60 flex items-center justify-center gap-2"
        >
          <RefreshCw size={14} className={checking ? 'animate-spin' : ''} /> Check status
        </button>
        <button onClick={onDone} className="w-full py-4 rounded-2xl font-bold text-white" style={{ background: BRAND }}>Done</button>
      </div>
    );
  }

  /* ── FAILED / COULD NOT START ───────────────────────────────── */
  const notStarted = phase === 'initfailed';
  return (
    <div className="px-5 py-8 text-center" role="alert">
      <div className="w-20 h-20 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-4">
        <XCircle size={40} className="text-red-600" />
      </div>
      <h3 className="text-[#111827] font-black text-xl mb-2">{notStarted ? 'Payment could not start' : 'Payment not completed'}</h3>
      <p className="text-[#64748B] text-sm leading-snug mb-5">
        {failMsg || (notStarted ? 'M-Pesa could not start this payment. Nothing was charged.' : 'The M-Pesa payment did not go through. Nothing was activated.')}
      </p>
      <button onClick={startOver} className="w-full py-4 rounded-2xl font-bold text-white flex items-center justify-center gap-2" style={{ background: BRAND }}>
        <RefreshCw size={16} /> Try again
      </button>
      <button onClick={onDone} className="w-full mt-2 py-3 rounded-2xl font-semibold text-[#64748B] text-sm">Close</button>
    </div>
  );
}
