// src/components/payment/TumaStkFlow.js
// M-Pesa STK Push via Tuma. Creates NO service: the Edge Function creates a pending payment,
// the callback only records provider status, and an admin confirms before anything activates.
import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Smartphone, ShieldCheck, CheckCircle2, XCircle, RefreshCw, Clock, AlertTriangle, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabaseClient';
import {
  createPendingPayment, requestStkPush, watchPayment, derivePhase,
} from '../../lib/tumaClient';
import {
  formatKES, generateReference, normalizeKenyanPhone, formatPhoneLocal, maskPhone, TUMA_SLOW_AFTER_SECONDS,
} from '../../utils/paymentUtils';

const PHONE_KEY = 'blink_pay_phone';
const readSavedPhone = () => { try { return localStorage.getItem(PHONE_KEY) || ''; } catch { return ''; } };
const savePhone = (v) => { try { localStorage.setItem(PHONE_KEY, v); } catch { /* private mode */ } };

const STEPS = ['Request sent', 'Enter PIN on your phone', 'Payment received'];

export default function TumaStkFlow({ title, amount, paymentType, paymentMeta, description, onDone, onPaymentCreated }) {
  const { user, profile } = useAuth();

  const [phase,   setPhase]   = useState('form');   // form | sending | waiting | received | confirmed | failed
  const [phone,   setPhone]   = useState(() => readSavedPhone() || profile?.phone || '');
  const [touched, setTouched] = useState(false);
  const [error,   setError]   = useState('');
  const [failMsg, setFailMsg] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [elapsed, setElapsed] = useState(0);

  const sendingRef  = useRef(false);   // hard guard against double taps
  const unwatchRef  = useRef(null);
  const paymentRef  = useRef(null);    // { id, pushed } — ONE payment row per attempt, reused if only the push failed
  const boostedRef  = useRef(false);
  const notifiedRef = useRef(false);
  const clientRef   = useRef(generateReference());

  const normalized = useMemo(() => normalizeKenyanPhone(phone), [phone]);
  const phoneError = touched && !normalized ? 'Enter a valid Safaricom number, e.g. 0712 345 678.' : '';

  useEffect(() => () => unwatchRef.current?.(), []);

  // seconds counter while waiting
  useEffect(() => {
    if (phase !== 'waiting') return undefined;
    setElapsed(0);
    const t = setInterval(() => setElapsed(s => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const notifyAdmins = useCallback(async () => {
    if (notifiedRef.current || paymentType === 'microtransaction') return;   // test payments need no admin alert
    notifiedRef.current = true;
    try {
      const { data: admins } = await supabase.from('users').select('id').in('role', ['blink', 'admin']);
      if (admins?.length) {
        await supabase.from('notifications').insert(admins.map(a => ({
          user_id: a.id, from_user_id: user.id, type: 'admin_action', is_read: false,
          message: `M-Pesa STK payment received — awaiting verification · ${formatKES(amount)} · ${paymentType}`,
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
        status: 'pending', expires_at: expiresAt.toISOString(),   // stays pending until an admin confirms
      });
    } catch { /* admin confirmation also handles the boost */ }
  }, [paymentType, paymentMeta, user?.id, amount]);

  const track = useCallback((paymentId) => {
    unwatchRef.current?.();
    unwatchRef.current = watchPayment(paymentId, (row) => {
      const r = derivePhase(row);
      if (r.phase === 'waiting') return;
      unwatchRef.current?.(); unwatchRef.current = null;
      if (r.phase === 'failed') { setFailMsg(r.message); setPhase('failed'); return; }
      setReceipt(r.receipt || null);
      setPhase(r.phase);              // received | confirmed | unknown — none of these activates anything
      notifyAdmins();
    });
  }, [notifyAdmins]);

  const handlePay = async () => {
    if (sendingRef.current) return;                 // blocks double taps / duplicate submissions
    setTouched(true);
    if (!normalized) { setError(''); return; }
    sendingRef.current = true;
    setError(''); setPhase('sending');
    savePhone(formatPhoneLocal(normalized).replace(/\s/g, ''));

    try {
      // 1) one pending payment row per attempt (re-used if only the STK request failed)
      if (!paymentRef.current) {
        const id = await createPendingPayment({
          userId: user.id, paymentType, meta: paymentMeta || {}, amount, phone: normalized,
          displayName: profile?.display_name, reference: clientRef.current, description: description || title,
        });
        paymentRef.current = { id, pushed: false };
        onPaymentCreated?.({ id });
        attachBoost(id);
      }
      const { id } = paymentRef.current;

      // 2) ask the Edge Function to send the prompt for THAT row (amount/type come from the database)
      if (!paymentRef.current.pushed) {
        try {
          await requestStkPush({ paymentId: id, phone: normalized });
          paymentRef.current.pushed = true;
        } catch (e) {
          if (e?.code === 'timeout' || e?.code === 'http_409') paymentRef.current.pushed = true;   // outcome unknown / already requested: never re-send, just watch the row
          else throw e;
        }
      }
      setPhase('waiting');
      track(id);
    } catch (e) {
      setError(e?.message || 'Something went wrong. Please try again.');
      if (e?.code === 'duplicate_ref') clientRef.current = generateReference();
      setPhase('form');
    }
    sendingRef.current = false;
  };

  const retry = () => {
    // a finished attempt (failed/cancelled) gets a brand-new payment row and reference
    unwatchRef.current?.(); unwatchRef.current = null;
    paymentRef.current = null; notifiedRef.current = false; boostedRef.current = false;
    clientRef.current = generateReference();
    setFailMsg(''); setError(''); setReceipt(null); setPhase('form');
  };

  const checkNow = async () => {
    if (!paymentRef.current) return;
    track(paymentRef.current.id);   // restarts watcher, which polls immediately
  };

  const isTest = paymentType === 'microtransaction';
  const slow = phase === 'waiting' && elapsed >= TUMA_SLOW_AFTER_SECONDS;
  const stepIndex = phase === 'waiting' ? 1 : (phase === 'received' || phase === 'confirmed') ? 3 : 0;

  /* ── FORM ─────────────────────────────────────────────────────── */
  if (phase === 'form' || phase === 'sending') {
    const sending = phase === 'sending';
    return (
      <div className="px-5 pt-4 pb-2">
        <div className="flex items-start gap-3 mb-4">
          <div className="w-10 h-10 rounded-2xl bg-[#7C3AED]/10 flex items-center justify-center flex-shrink-0">
            <Smartphone size={20} className="text-[#6D28D9]" />
          </div>
          <div>
            <p className="text-[#111827] font-bold text-sm">Pay with M-Pesa</p>
            <p className="text-[#64748B] text-xs leading-snug mt-0.5">
              Enter your Safaricom number. We’ll send a prompt to your phone — just enter your M-Pesa PIN.
            </p>
          </div>
        </div>

        <label htmlFor="stk-phone" className="text-[#64748B] text-[11px] font-bold uppercase tracking-wider block mb-1.5">
          M-Pesa phone number
        </label>
        <div className={`flex items-center rounded-2xl border bg-[#F1F5F9] transition-all focus-within:border-[#7C3AED]/60 ${phoneError ? 'border-red-400' : 'border-[#E2E8F0]'}`}>
          <span className="pl-4 pr-2 text-[#64748B] text-[15px] font-semibold select-none">🇰🇪 +254</span>
          <input
            id="stk-phone" type="tel" inputMode="tel" autoComplete="tel-national" disabled={sending} maxLength={16}
            value={phone}
            onChange={e => { setPhone(e.target.value.replace(/[^\d\s+-]/g, '')); setError(''); }}
            onBlur={() => setTouched(true)}
            onKeyDown={e => { if (e.key === 'Enter') handlePay(); }}
            placeholder="0712 345 678"
            aria-invalid={!!phoneError} aria-describedby="stk-phone-help"
            className="flex-1 min-w-0 bg-transparent py-3.5 pr-4 text-[#111827] text-[16px] placeholder-[#94A3B8] focus:outline-none disabled:opacity-60"
          />
          {normalized && <CheckCircle2 size={18} className="text-green-600 mr-3 flex-shrink-0" aria-label="Valid number" />}
        </div>
        <p id="stk-phone-help" className={`text-[11px] mt-1.5 ${phoneError ? 'text-red-600' : 'text-[#94A3B8]'}`}>
          {phoneError || (normalized ? `Prompt will be sent to ${formatPhoneLocal(normalized)}` : 'Works with 07… or 01… numbers registered on M-Pesa.')}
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
              ? 'Test payment of KES 1. It activates nothing and credits no coins.'
              : 'Your service is activated once our team verifies the payment — usually within 5–60 minutes. You’ll get a notification.'}
          </p>
        </div>

        <button
          onClick={handlePay} disabled={sending}
          className="w-full mt-5 py-4 rounded-2xl font-bold text-white text-[15px] disabled:opacity-60 flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
          style={{ background: '#7C3AED', boxShadow: '0 8px 24px rgba(124,58,237,0.3)' }}
        >
          {sending
            ? <><div className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Sending prompt…</>
            : <><Lock size={15} /> Pay {formatKES(amount)} with M-Pesa</>}
        </button>
        <p className="text-[#94A3B8] text-[11px] text-center mt-3">Secure M-Pesa STK Push · We never see your PIN</p>
      </div>
    );
  }

  /* ── WAITING ──────────────────────────────────────────────────── */
  if (phase === 'waiting') {
    const mm = String(Math.floor(elapsed / 60)).padStart(1, '0');
    const ss = String(elapsed % 60).padStart(2, '0');
    return (
      <div className="px-5 pt-6 pb-2 text-center" role="status" aria-live="polite">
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

        <ol className="text-left mt-5 space-y-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4">
          {STEPS.map((s, i) => {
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

        <p className="text-[#94A3B8] text-xs mt-3 flex items-center justify-center gap-1"><Clock size={12} /> Waiting {mm}:{ss}</p>

        {slow && (
          <div className="bg-orange-500/10 border border-orange-500/20 rounded-xl px-4 py-3 mt-4 text-left">
            <p className="text-orange-700 text-[12px] leading-relaxed">
              Taking longer than usual. Make sure your phone is on and has network. If you already paid, don’t pay again — it will show up here shortly.
            </p>
            <button onClick={checkNow} className="mt-2 text-[#6D28D9] text-xs font-bold flex items-center gap-1">
              <RefreshCw size={12} /> Check status
            </button>
          </div>
        )}

        <button onClick={onDone} className="w-full mt-5 py-3.5 rounded-2xl font-bold text-[#64748B] text-sm bg-[#F1F5F9] active:scale-[0.98] transition-all">
          Close — keep it pending
        </button>
      </div>
    );
  }

  /* ── RECEIVED / CONFIRMED ─────────────────────────────────────── */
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
          <div className="flex justify-between">
            <span className="text-[#64748B] text-sm">Status</span>
            <span className={`font-bold ${confirmed ? 'text-green-700' : 'text-yellow-700'}`}>{confirmed ? 'Activated' : isTest ? 'Test received — nothing to activate' : 'Pending verification'}</span>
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
        <button onClick={onDone} className="w-full py-4 rounded-2xl font-bold text-white" style={{ background: '#7C3AED' }}>Done</button>
      </div>
    );
  }

  /* ── UNKNOWN callback result ──────────────────────────────────── */
  if (phase === 'unknown') {
    return (
      <div className="px-5 py-8 text-center" role="status" aria-live="polite">
        <div className="w-20 h-20 rounded-full bg-orange-500/15 flex items-center justify-center mx-auto mb-4">
          <AlertTriangle size={36} className="text-orange-700" />
        </div>
        <h3 className="text-[#111827] font-black text-xl mb-2">We’re checking your payment</h3>
        <p className="text-[#64748B] text-sm leading-snug mb-5">
          We got an unclear answer from M-Pesa. Please don’t pay again — our team will verify it manually and notify you.
        </p>
        <button onClick={onDone} className="w-full py-4 rounded-2xl font-bold text-white" style={{ background: '#7C3AED' }}>Done</button>
      </div>
    );
  }

  /* ── FAILED ───────────────────────────────────────────────────── */
  return (
    <div className="px-5 py-8 text-center" role="alert">
      <div className="w-20 h-20 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-4">
        <XCircle size={40} className="text-red-600" />
      </div>
      <h3 className="text-[#111827] font-black text-xl mb-2">Payment not completed</h3>
      <p className="text-[#64748B] text-sm leading-snug mb-5">{failMsg || 'The M-Pesa payment did not go through. Nothing was activated.'}</p>
      <button onClick={retry} className="w-full py-4 rounded-2xl font-bold text-white flex items-center justify-center gap-2" style={{ background: '#7C3AED' }}>
        <RefreshCw size={16} /> Try again
      </button>
      <button onClick={onDone} className="w-full mt-2 py-3 rounded-2xl font-semibold text-[#64748B] text-sm">Close</button>
    </div>
  );
}
