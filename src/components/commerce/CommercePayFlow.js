// src/components/commerce/CommercePayFlow.js
// Pays a commerce payment intent (campaign funding, orders, tickets, lead unlocks) by STK Push or Dynamic QR.
// The amount is read from the server-created intent; the browser cannot choose or change it.
// "Paid" is shown only when the server marks the intent `succeeded`, which the backend does only after
// verifying the receipt, the exact amount and the provider reference. The order is activated by the server.
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Smartphone, QrCode, CheckCircle2, XCircle, RefreshCw, Clock, Lock, ShieldCheck } from 'lucide-react';
import { getIntent, watchIntent, startCommercePayment, BackendUnavailable } from '../../lib/commerceApi';
import { normalizeQrImage } from '../../lib/safaricomClient';
import { normalizeKenyanPhone, formatPhoneLocal, maskPhone } from '../../utils/paymentUtils';
import { formatMoney } from '../../utils/commerceUtils';
import { Button, Notice, TextInput, Field } from './ui';

const PHONE_KEY = 'blink_pay_phone';
const readPhone = () => { try { return localStorage.getItem(PHONE_KEY) || ''; } catch { return ''; } };
const savePhone = (v) => { try { localStorage.setItem(PHONE_KEY, v); } catch { /* private mode */ } };

const STEPS = { stk_push: ['Request sent', 'Enter your PIN', 'Payment verified'], dynamic_qr: ['QR code ready', 'Scan and pay', 'Payment verified'] };

/** props: intentId, title, onClose, onPaid(intent) */
export default function CommercePayFlow({ intentId, title, onClose, onPaid }) {
  const [intent, setIntent]   = useState(null);
  const [method, setMethod]   = useState('stk_push');
  const [phone, setPhone]     = useState(readPhone());
  const [touched, setTouched] = useState(false);
  const [phase, setPhase]     = useState('loading'); // loading|form|sending|waiting|paid|failed|unavailable
  const [error, setError]     = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [liveQr, setLiveQr] = useState(null);   // QR returned by commerce-pay-start, used until the intent row carries it
  const startedRef = useRef(false);
  const unwatch = useRef(null);
  const paidOnce = useRef(false);

  const normalized = useMemo(() => normalizeKenyanPhone(phone), [phone]);

  const apply = useCallback((row) => {
    setIntent(row);
    if (row.status === 'succeeded') {
      unwatch.current?.(); unwatch.current = null;
      setPhase('paid');
      if (!paidOnce.current) { paidOnce.current = true; onPaid?.(row); }
    } else if (row.status === 'failed' || row.status === 'cancelled') {
      unwatch.current?.(); unwatch.current = null;
      setPhase('failed');
    } else if (row.status === 'refunded') {
      setPhase('failed');
    } else if (row.status === 'pending' || row.provider_payload?.method) {
      startedRef.current = true;
      setMethod(row.provider_payload?.method === 'dynamic_qr' ? 'dynamic_qr' : 'stk_push');
      setPhase((p) => (p === 'loading' || p === 'form' || p === 'sending' ? 'waiting' : p));
    }
  }, [onPaid]);

  const track = useCallback(() => {
    unwatch.current?.();
    unwatch.current = watchIntent(intentId, apply);
  }, [intentId, apply]);

  useEffect(() => {
    let off = false;
    getIntent(intentId).then((row) => {
      if (off) return;
      if (!row) { setPhase('unavailable'); return; }
      setIntent(row);
      if (row.status === 'created') { setPhase('form'); }
      else { apply(row); track(); }
    }).catch(() => { if (!off) setPhase('unavailable'); });
    return () => { off = true; unwatch.current?.(); };
  }, [intentId, apply, track]);

  useEffect(() => {
    if (phase !== 'waiting') return undefined;
    setElapsed(0);
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const pay = async () => {
    if (phase === 'sending' || startedRef.current) return;
    setTouched(true);
    if (method === 'stk_push' && !normalized) return;
    setError(''); setPhase('sending');
    if (normalized) savePhone(formatPhoneLocal(normalized).replace(/\s/g, ''));
    try {
      const started = await startCommercePayment({ intentId, method, phone: method === 'stk_push' ? normalized : undefined });
      if (started?.qr_code) setLiveQr(started.qr_code);
      startedRef.current = true;
    } catch (e) {
      if (e?.kind === 'ambiguous') {
        startedRef.current = true;     // may have reached the provider: never resend, only watch
      } else {
        setError(e instanceof BackendUnavailable ? e.message : (e?.message || 'Could not start the payment.'));
        setPhase('form');
        return;
      }
    }
    setPhase('waiting');
    track();
  };

  const qr = normalizeQrImage(intent?.provider_payload?.qr_code || liveQr);
  const amount = intent ? formatMoney(intent.amount, intent.currency) : '';
  const receipt = intent?.provider_payload?.receipt || null;
  const step = phase === 'paid' ? 3 : (intent?.provider_payload?.callback_received ? 2 : 1);

  if (phase === 'loading') return <div className="py-14 flex justify-center"><div className="w-8 h-8 border-[3px] border-[#7C3AED]/25 border-t-[#7C3AED] rounded-full animate-spin" /></div>;

  if (phase === 'unavailable') {
    return (
      <div className="py-6">
        <Notice tone="red">This payment could not be found. It may belong to another account or no longer exist.</Notice>
        <Button variant="outline" full className="mt-4" onClick={onClose}>Close</Button>
      </div>
    );
  }

  if (phase === 'paid') {
    return (
      <div className="text-center py-4" role="status">
        <div className="w-16 h-16 rounded-full bg-green-500/15 flex items-center justify-center mx-auto mb-3"><CheckCircle2 size={34} strokeWidth={1.75} className="text-green-700" /></div>
        <h3 className="text-[#111827] font-black text-xl">Payment verified</h3>
        <p className="text-[#64748B] text-[13px] mt-1">{amount}{receipt ? ` · Receipt ${receipt}` : ''}</p>
        <Button full className="mt-5" onClick={onClose}>Done</Button>
      </div>
    );
  }

  if (phase === 'failed') {
    return (
      <div className="text-center py-4" role="alert">
        <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-3"><XCircle size={34} strokeWidth={1.75} className="text-red-600" /></div>
        <h3 className="text-[#111827] font-black text-xl">{intent?.status === 'refunded' ? 'Payment refunded' : 'Payment not completed'}</h3>
        <p className="text-[#64748B] text-[13px] mt-1 leading-snug">{intent?.provider_payload?.result_desc || 'Nothing was charged for this attempt. Start the purchase again to retry.'}</p>
        <Button variant="outline" full className="mt-5" onClick={onClose}>Close</Button>
      </div>
    );
  }

  if (phase === 'waiting') {
    const steps = STEPS[method];
    return (
      <div className="text-center" role="status" aria-live="polite">
        {method === 'dynamic_qr' ? (
          <>
            <h3 className="text-[#111827] font-black text-lg">Scan to pay {amount}</h3>
            <div className="mx-auto mt-3 w-[232px] h-[232px] rounded-2xl bg-white border border-[#E2E8F0] p-3 flex items-center justify-center">
              {qr ? <img src={qr} alt={`M-Pesa QR code to pay ${amount}`} className="w-full h-full object-contain" style={{ imageRendering: 'pixelated' }} draggable={false} />
                : <div className="flex flex-col items-center gap-2 text-[#94A3B8]"><div className="w-7 h-7 border-[3px] border-[#7C3AED]/25 border-t-[#7C3AED] rounded-full animate-spin" /><span className="text-xs">Loading your QR code…</span></div>}
            </div>
            <p className="text-[#64748B] text-[12.5px] mt-3 leading-snug">Open the M-Pesa app, choose Scan QR, then confirm with your PIN.</p>
          </>
        ) : (
          <>
            <div className="relative w-16 h-16 mx-auto mb-3"><span className="absolute inset-0 rounded-full bg-[#7C3AED]/15 animate-ping" /><div className="relative w-16 h-16 rounded-full bg-[#7C3AED]/10 flex items-center justify-center"><Smartphone size={28} strokeWidth={1.75} className="text-[#6D28D9]" /></div></div>
            <h3 className="text-[#111827] font-black text-lg">Check your phone</h3>
            <p className="text-[#64748B] text-[13px] mt-1 leading-snug">An M-Pesa prompt was sent to <strong className="text-[#111827]">{maskPhone(normalized)}</strong>. Enter your PIN to pay {amount}.</p>
          </>
        )}
        <ol className="text-left mt-4 space-y-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3.5">
          {steps.map((s, i) => (
            <li key={s} className="flex items-center gap-3">
              {i < step ? <CheckCircle2 size={17} className="text-green-600" />
                : i === step ? <div className="w-[17px] h-[17px] border-2 border-[#7C3AED]/30 border-t-[#7C3AED] rounded-full animate-spin" />
                : <div className="w-[17px] h-[17px] rounded-full border-2 border-[#E2E8F0]" />}
              <span className={`text-[13px] ${i <= step ? 'text-[#111827] font-semibold' : 'text-[#94A3B8]'}`}>{s}</span>
            </li>
          ))}
        </ol>
        <p className="text-[#94A3B8] text-xs mt-3 flex items-center justify-center gap-1"><Clock size={12} /> Waiting {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}</p>
        {elapsed >= 60 && <Notice tone="amber" className="mt-3 text-left">Taking longer than usual. If you already paid, don’t pay again — it will update here once verified.</Notice>}
        <Button variant="secondary" full className="mt-4" Icon={RefreshCw} onClick={() => getIntent(intentId).then((r) => r && apply(r)).catch(() => {})}>Check status</Button>
        <Button variant="ghost" full className="mt-1" onClick={onClose}>Close — keep it pending</Button>
      </div>
    );
  }

  // form / sending
  const sending = phase === 'sending';
  return (
    <div>
      <div className="text-center mb-4">
        <p className="text-[#64748B] text-xs font-semibold uppercase tracking-wide">{title || 'Payment'}</p>
        <p className="text-[#111827] font-black text-[28px] mt-1 tabular-nums">{amount}</p>
      </div>
      <div className="grid grid-cols-2 gap-1.5 bg-[#F1F5F9] p-1 rounded-xl mb-4" role="tablist" aria-label="Payment method">
        {[['stk_push', 'M-Pesa prompt', Smartphone], ['dynamic_qr', 'Scan QR code', QrCode]].map(([k, label, Icon]) => (
          <button key={k} role="tab" aria-selected={method === k} disabled={sending} onClick={() => { setMethod(k); setError(''); }}
            className={`py-2.5 rounded-lg text-[13px] font-bold flex items-center justify-center gap-1.5 ${method === k ? 'bg-white text-[#6D28D9] shadow-sm' : 'text-[#64748B]'}`}>
            <Icon size={14} strokeWidth={1.75} /> {label}
          </button>
        ))}
      </div>
      {method === 'stk_push' && (
        <Field label="M-Pesa phone number" htmlFor="cp-phone" error={touched && !normalized ? 'Enter a valid Safaricom number, e.g. 0712 345 678.' : ''}>
          <TextInput id="cp-phone" type="tel" inputMode="tel" autoComplete="tel-national" maxLength={16} placeholder="0712 345 678" disabled={sending}
            value={phone} invalid={touched && !normalized} onChange={(e) => { setPhone(e.target.value.replace(/[^\d\s+-]/g, '')); setError(''); }} onBlur={() => setTouched(true)} />
        </Field>
      )}
      {error && <Notice tone="red" className="mb-3">{error}</Notice>}
      <Notice tone="blue" className="mb-4"><span className="flex items-start gap-1.5"><ShieldCheck size={14} className="mt-0.5 flex-shrink-0" />Your order is activated only after M-Pesa confirms the exact amount.</span></Notice>
      <Button full loading={sending} onClick={pay} Icon={sending ? undefined : Lock}>
        {sending ? (method === 'stk_push' ? 'Sending prompt…' : 'Generating QR…') : method === 'stk_push' ? `Pay ${amount}` : `Get QR code · ${amount}`}
      </Button>
      <p className="text-[#94A3B8] text-[11px] text-center mt-3">Secure M-Pesa by Safaricom · We never see your PIN</p>
      {!sending && <Button variant="ghost" full className="mt-1" onClick={onClose}>Not now</Button>}
    </div>
  );
}
