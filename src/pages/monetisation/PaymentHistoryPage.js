// src/pages/monetisation/PaymentHistoryPage.js
// The signed-in user's own payments (Safaricom, plus historical Tuma and manual records, read-only).
// Rows come from public.payments filtered to the user; row-level security enforces it server-side too.
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, RefreshCw, Receipt, Copy, Check } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { formatKES } from '../../utils/paymentUtils';
import {
  fetchMyPayments, describePayment, serviceLabel, methodLabel, receiptOf, PROVIDER_LABEL,
} from '../../lib/safaricomClient';

const TONES = {
  green: 'bg-green-500/15 text-green-700 border-green-500/25',
  amber: 'bg-yellow-500/15 text-yellow-700 border-yellow-500/30',
  red:   'bg-red-500/10 text-red-600 border-red-500/25',
  slate: 'bg-[#F1F5F9] text-[#64748B] border-[#E2E8F0]',
};

function CopyChip({ text }) {
  const [ok, setOk] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1600); } catch { /* clipboard unavailable */ }
  };
  return (
    <button onClick={copy} aria-label={`Copy ${text}`} className="inline-flex items-center gap-1 font-mono text-[11px] text-[#111827] active:opacity-70">
      {text} {ok ? <Check size={11} className="text-green-600" /> : <Copy size={11} className="text-[#94A3B8]" />}
    </button>
  );
}

export default function PaymentHistoryPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (silent = false) => {
    if (!user?.id) return;
    if (!silent) setLoading(true);
    try { setRows(await fetchMyPayments(user.id)); setError(''); }
    catch { setError('We could not load your payments. Pull to refresh or try again.'); }
    setLoading(false);
  }, [user?.id]);

  useEffect(() => { load(); }, [load]);

  // live status: refresh quietly when one of MY payments changes
  useEffect(() => {
    if (!user?.id) return undefined;
    const ch = supabase.channel(`my-payments-${user.id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'payments', filter: `user_id=eq.${user.id}` }, () => load(true))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user?.id, load]);

  return (
    <div className="min-h-screen bg-[#E6E9F6] pb-24">
      <div className="sticky top-0 z-20 bg-[#11152E] px-4 py-3 flex items-center gap-3">
        <button onClick={() => goBack(navigate, '/premium')} aria-label="Back" className="text-[#CBD5E1] hover:text-white"><ArrowLeft size={22} /></button>
        <div className="flex-1">
          <h1 className="text-white font-bold text-[15px] leading-none">Payment History</h1>
          <p className="text-[#CBD5E1] text-xs mt-0.5">Your purchases and their status</p>
        </div>
        <button onClick={() => load()} aria-label="Refresh" className="text-[#CBD5E1] hover:text-white p-1"><RefreshCw size={18} /></button>
      </div>

      <div className="px-4 pt-4 space-y-3 max-w-[540px] mx-auto">
        {loading && [0, 1, 2].map(i => <div key={i} className="h-28 rounded-2xl bg-white/70 animate-pulse" />)}

        {!loading && error && (
          <div role="alert" className="bg-red-500/10 border border-red-500/25 rounded-xl px-4 py-3 text-red-600 text-sm">{error}</div>
        )}

        {!loading && !error && rows.length === 0 && (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#7C3AED]/10 flex items-center justify-center mx-auto mb-3"><Receipt size={26} className="text-[#6D28D9]" /></div>
            <p className="text-[#111827] font-bold">No payments yet</p>
            <p className="text-[#64748B] text-xs mt-1">When you buy a plan, coins or a boost it will appear here.</p>
          </div>
        )}

        {!loading && rows.map(r => {
          const st = describePayment(r);
          const receipt = receiptOf(r);
          return (
            <div key={r.id} className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[#111827] font-bold text-[14px] truncate">{serviceLabel(r)}</p>
                  <p className="text-[#94A3B8] text-[11px] mt-0.5">
                    {new Date(r.created_at).toLocaleString('en-KE', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <p className="text-[#111827] font-black text-[16px] flex-shrink-0">{formatKES(r.amount_kes)}</p>
              </div>

              <div className="flex items-center gap-2 flex-wrap mt-3">
                <span className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full border ${TONES[st.tone]}`}>{st.label}</span>
                <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#64748B]">{PROVIDER_LABEL[r.payment_provider] || 'M-Pesa'} · {methodLabel(r)}</span>
                {r.service_active && <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-green-500/15 text-green-700">Service active</span>}
              </div>

              <dl className="mt-3 space-y-1.5 text-[12px]">
                <div className="flex justify-between gap-3"><dt className="text-[#64748B]">Reference</dt><dd>{r.reference_code ? <CopyChip text={r.reference_code} /> : '—'}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-[#64748B]">M-Pesa receipt</dt><dd>{receipt ? <CopyChip text={receipt} /> : <span className="text-[#94A3B8]">Not available yet</span>}</dd></div>
              </dl>
            </div>
          );
        })}
      </div>
    </div>
  );
}
