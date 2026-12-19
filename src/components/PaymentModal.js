// src/components/PaymentModal.js
// Universal payment modal used by ALL monetisation features.
// Shell only: header, amount, and the active payment method.
//  - Safaricom M-Pesa (STK Push prompt or Dynamic QR) is what users see.
//  - The legacy manual Till flow is hidden unless MANUAL_TILL_ENABLED is true (utils/paymentUtils.js).
// NO service is activated here — payments stay pending until an admin confirms them.

import { useState, useRef, useEffect, useCallback } from 'react';
import { X, DollarSign, Smartphone, Hash } from 'lucide-react';
import { formatKES, MANUAL_TILL_ENABLED } from '../utils/paymentUtils';
import SafaricomPayFlow from './payment/SafaricomPayFlow';
import ManualTillFlow from './payment/ManualTillFlow';

/*
  Props:
    title         string      — e.g. "Upgrade to Pro"
    amount        number      — KES amount
    paymentType   string      — subscription | boost | coins | verification | business_page | microtransaction
    paymentMeta   object      — { plan, coins_amount, boost_days, post_id, ... }
    description   string      — shown to user
    onClose       fn
    onSuccess     fn(payment) — called when the user finishes with a payment on file (so lists can refresh)
*/
export default function PaymentModal({
  title, amount, paymentType, paymentMeta = {},
  description, onClose, onSuccess,
}) {
  const [method, setMethod] = useState('mpesa');   // 'mpesa' | 'manual' (manual only if enabled)
  const createdRef = useRef(null);

  // Leave the modal: if a payment now exists, let the page refresh its lists.
  const finish = useCallback(() => {
    if (createdRef.current) onSuccess?.(createdRef.current);
    else onClose?.();
  }, [onSuccess, onClose]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') finish(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [finish]);

  return (
    <div
      className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-end justify-center"
      onClick={finish}
    >
      <div
        role="dialog" aria-modal="true" aria-label={title}
        className="w-full max-w-[540px] bg-white border-t border-[#E2E8F0] rounded-t-3xl max-h-[92vh] overflow-y-auto overscroll-contain"
        onClick={e => e.stopPropagation()}
        style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom))' }}
      >
        {/* Handle bar */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 bg-[#E2E8F0] rounded-full" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-[#E2E8F0]">
          <div className="min-w-0">
            <p className="text-[#111827] font-black text-[16px] truncate">{title}</p>
            {description && <p className="text-[#94A3B8] text-xs truncate">{description}</p>}
          </div>
          <button onClick={finish} aria-label="Close" className="text-[#64748B] hover:text-[#111827] w-9 h-9 flex items-center justify-center rounded-full active:bg-[#F1F5F9]">
            <X size={20} />
          </button>
        </div>

        {/* Amount badge */}
        <div className="mx-5 mt-4 bg-[#7C3AED]/10 border border-[#7C3AED]/20 rounded-2xl px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <DollarSign size={16} className="text-[#6D28D9]" />
            <span className="text-[#64748B] text-sm">Amount to pay</span>
          </div>
          <span className="text-[#111827] font-black text-xl">{formatKES(amount)}</span>
        </div>

        {/* Method switch — only rendered if the legacy Till flow is switched back on */}
        {MANUAL_TILL_ENABLED && (
          <div className="mx-5 mt-4 grid grid-cols-2 gap-2 bg-[#F1F5F9] p-1 rounded-2xl" role="tablist">
            {[
              { key: 'mpesa',  label: 'M-Pesa',       Icon: Smartphone },
              { key: 'manual', label: 'Pay to Till',   Icon: Hash },
            ].map(({ key, label, Icon }) => (
              <button
                key={key} role="tab" aria-selected={method === key} onClick={() => setMethod(key)}
                className={`py-2.5 rounded-xl text-[13px] font-bold flex items-center justify-center gap-1.5 transition-all ${method === key ? 'bg-white text-[#6D28D9] shadow-sm' : 'text-[#64748B]'}`}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
        )}

        {(!MANUAL_TILL_ENABLED || method === 'mpesa') ? (
          <SafaricomPayFlow
            title={title} amount={amount} paymentType={paymentType} paymentMeta={paymentMeta} description={description}
            onPaymentCreated={(p) => { createdRef.current = p; }}
            onDone={finish}
          />
        ) : (
          <ManualTillFlow
            title={title} amount={amount} paymentType={paymentType} paymentMeta={paymentMeta} description={description}
            onClose={onClose} onSuccess={onSuccess}
          />
        )}
      </div>
    </div>
  );
}
