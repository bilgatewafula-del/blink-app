// src/pages/payments/StkTestPage.js
// Temporary KES 1 "B-Link STK Push Test" page for Tuma's go-live review.
// Reachable at /stk-test by admins and by the reviewer usernames listed in TUMA_TEST_REVIEWERS.
// It is not linked from anywhere in the app. Payments created here are payment_type='microtransaction':
// they can never activate a service or credit coins. Disable with TUMA_TEST_ENABLED=false.
import { useState, useEffect, useCallback } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { ArrowLeft, Smartphone, RefreshCw, ShieldCheck } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import PaymentModal from '../../components/PaymentModal';
import { derivePhase } from '../../lib/tumaClient';
import { formatKES, TUMA_TEST, TUMA_TEST_ENABLED, TUMA_TEST_REVIEWERS } from '../../utils/paymentUtils';
import { goBack } from '../../lib/nav';

const LABELS = {
  waiting:   { t: 'Awaiting callback', c: 'text-orange-700' },
  received:  { t: 'Paid (callback received)', c: 'text-green-700' },
  confirmed: { t: 'Closed', c: 'text-green-700' },
  failed:    { t: 'Failed / cancelled', c: 'text-red-600' },
  unknown:   { t: 'Unrecognised callback', c: 'text-orange-700' },
};

export default function StkTestPage() {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const allowed = TUMA_TEST_ENABLED && !!profile && (
    ['blink', 'admin'].includes(profile.role) ||
    TUMA_TEST_REVIEWERS.includes(String(profile.username || '').toLowerCase())
  );

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase.from('payments')
      .select('id,amount_kes,status,tuma_status,tuma_result_code,tuma_result_desc,tuma_receipt_number,tuma_callback_received_at,created_at')
      .eq('user_id', user.id).eq('payment_type', 'microtransaction').eq('payment_provider', 'tuma')
      .order('created_at', { ascending: false }).limit(10);
    setRows(data || []);
    setLoading(false);
  }, [user]);

  useEffect(() => { if (allowed) load(); }, [allowed, load]);

  if (profile && !allowed) return <Navigate to="/" replace />;
  if (!profile) return null;

  return (
    <div className="min-h-screen bg-[#E6E9F6] pb-24">
      <div className="sticky top-0 z-20 bg-[#11152E] px-4 py-3 flex items-center gap-3">
        <button onClick={() => goBack(navigate, '/')} aria-label="Back" className="text-[#CBD5E1] hover:text-white"><ArrowLeft size={22} /></button>
        <div>
          <p className="text-white font-bold text-[15px] leading-none">{TUMA_TEST.title}</p>
          <p className="text-[#CBD5E1] text-[11px] mt-0.5">M-Pesa STK Push integration test</p>
        </div>
      </div>

      <div className="px-4 pt-4 space-y-4 max-w-[540px] mx-auto">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#7C3AED]/10 flex items-center justify-center mx-auto mb-3">
            <Smartphone size={26} className="text-[#6D28D9]" />
          </div>
          <p className="text-[#111827] font-black text-lg">{TUMA_TEST.title}</p>
          <p className="text-[#111827] font-black text-3xl mt-1">{formatKES(TUMA_TEST.amount)}</p>
          <p className="text-[#64748B] text-xs leading-relaxed mt-2">
            A single KES 1 test payment through Tuma M-Pesa STK Push. It activates nothing and credits no coins.
          </p>
          <button onClick={() => setOpen(true)} className="w-full mt-4 py-3.5 rounded-2xl font-bold text-white text-[15px] active:scale-[0.98] transition-all" style={{ background: '#7C3AED' }}>
            Pay KES 1 with M-Pesa
          </button>
        </div>

        <div className="flex items-start gap-2 px-1">
          <ShieldCheck size={14} className="text-[#6D28D9] mt-0.5 flex-shrink-0" />
          <p className="text-[#64748B] text-[11px] leading-relaxed">Payments are created as pending records and tracked from Tuma’s callback. Real services are only ever activated by a manual admin confirmation, which does not apply to this test.</p>
        </div>

        <div className="flex items-center justify-between px-1">
          <p className="text-[#111827] font-bold text-sm">Your recent test payments</p>
          <button onClick={load} aria-label="Refresh" className="text-[#64748B] p-1"><RefreshCw size={16} /></button>
        </div>
        {loading ? <p className="text-[#94A3B8] text-sm px-1">Loading…</p>
          : rows.length === 0 ? <p className="text-[#94A3B8] text-sm px-1">No test payments yet.</p>
          : rows.map(r => {
            const st = derivePhase(r).phase;
            const l = LABELS[st] || LABELS.waiting;
            return (
              <div key={r.id} className="bg-white border border-[#E2E8F0] rounded-2xl p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className={`text-[13px] font-bold ${l.c}`}>{l.t}</p>
                  <p className="text-[#64748B] text-[11px] font-mono truncate">{r.tuma_receipt_number || r.tuma_result_desc || 'No receipt yet'}</p>
                  <p className="text-[#94A3B8] text-[11px]">{new Date(r.created_at).toLocaleString('en-KE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                </div>
                <p className="text-[#111827] font-black">{formatKES(r.amount_kes)}</p>
              </div>
            );
          })}
      </div>

      {open && (
        <PaymentModal
          title={TUMA_TEST.title} amount={TUMA_TEST.amount} paymentType={TUMA_TEST.paymentType}
          paymentMeta={{}} description="KES 1 integration test — no service"
          onClose={() => setOpen(false)}
          onSuccess={() => { setOpen(false); load(); }}
        />
      )}
    </div>
  );
}
