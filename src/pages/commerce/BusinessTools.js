// src/pages/commerce/BusinessTools.js
// Business tool subscriptions. Plan prices are never shown or computed here: the server returns the amount
// when the subscription intent is created, and the checkout shows exactly that.
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Wrench, Check, Building2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { getMyBusinesses } from '../../lib/commerceApi';
import { subscribeBusinessTools } from '../../lib/commerceModulesApi';
import { PLAN_CODES } from '../../lib/commerceModules';
import { Page, PageHeader, Card, Field, SelectInput, Notice, Button, EmptyState, SkeletonRows, BusinessAvatar } from '../../components/commerce/ui';
import CheckoutSheet from '../../components/commerce/CheckoutSheet';
import { useAction } from '../../components/commerce/hooks';

export default function BusinessTools() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [businesses, setBusinesses] = useState(null);
  const [bizId, setBizId] = useState('');
  const [period, setPeriod] = useState('monthly');
  const [plan, setPlan] = useState('');
  const [pay, setPay] = useState(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [run, busy] = useAction();

  useEffect(() => {
    if (!user?.id) return;
    getMyBusinesses(user.id).then((b) => { setBusinesses(b); const ok = b.filter((x) => x.moderation_status === 'approved'); if (ok[0]) setBizId(ok[0].id); }).catch((e) => { setError(e.message); setBusinesses([]); });
  }, [user?.id]);

  const approved = (businesses || []).filter((b) => b.moderation_status === 'approved');
  const biz = approved.find((b) => b.id === bizId);

  const subscribe = (code, label) => run(async () => {
    setError(''); setDone(false); setPlan(code);
    try { const r = await subscribeBusinessTools(bizId, code, period); setPay({ intentId: r.intent_id, title: `${label} · ${period}` }); }
    catch (e) { setError(e.message); }
  });

  return (
    <Page>
      <PageHeader title="Business tools" subtitle="Plans for your business" onBack={() => goBack(navigate, '/commerce')} />
      <div className="px-4 pt-4 pb-6">
        {error && <Notice tone="red" className="mb-3">{error}</Notice>}
        {done && <Notice tone="green" className="mb-3">Payment confirmed. Your subscription is being activated.</Notice>}
        {businesses === null ? <SkeletonRows n={3} /> : businesses.length === 0 ? (
          <EmptyState Icon={Building2} title="No business yet" text="Business tools are available for approved business profiles." action={<Button onClick={() => navigate('/business/profile')}>Create business profile</Button>} />
        ) : approved.length === 0 ? (
          <EmptyState Icon={Building2} title="Waiting for approval" text="Your business profile must be approved before you can subscribe to business tools." action={<Button variant="outline" onClick={() => navigate('/business')}>Business hub</Button>} />
        ) : (
          <>
            <Card className="p-4 mb-4">
              <div className="flex items-center gap-3 mb-3">{biz && <BusinessAvatar business={biz} size={40} />}<p className="text-[#111827] font-bold text-[14.5px] truncate">{biz?.business_name}</p></div>
              {approved.length > 1 && <Field label="Business" htmlFor="bt-biz"><SelectInput id="bt-biz" value={bizId} onChange={(e) => setBizId(e.target.value)}>{approved.map((b) => <option key={b.id} value={b.id}>{b.business_name}</option>)}</SelectInput></Field>}
              <p className="text-[#64748B] text-[11px] font-bold uppercase tracking-wider mb-1.5">Billing</p>
              <div className="grid grid-cols-2 gap-1 bg-[#F1F5F9] p-1 rounded-xl" role="tablist">
                {[['monthly', 'Monthly'], ['yearly', 'Yearly']].map(([k, l]) => <button key={k} role="tab" aria-selected={period === k} onClick={() => setPeriod(k)} className={`py-2.5 rounded-lg text-[13px] font-bold ${period === k ? 'bg-white text-[#6D28D9] shadow-sm' : 'text-[#64748B]'}`}>{l}</button>)}
              </div>
            </Card>
            <div className="space-y-2.5">
              {PLAN_CODES.map(([code, label]) => (
                <Card key={code} className="p-4 flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-[#7C3AED]/10 text-[#6D28D9] flex items-center justify-center flex-shrink-0"><Wrench size={21} strokeWidth={1.6} /></div>
                  <div className="min-w-0 flex-1"><p className="text-[#111827] font-bold text-[15px]">{label}</p><p className="text-[#64748B] text-[12px]">Price shown at checkout</p></div>
                  <Button size="sm" Icon={Check} loading={busy && plan === code} disabled={busy} onClick={() => subscribe(code, label)}>Choose</Button>
                </Card>
              ))}
            </div>
          </>
        )}
      </div>
      <CheckoutSheet intentId={pay?.intentId} title={pay?.title} onClose={() => setPay(null)} onPaid={() => setDone(true)} />
    </Page>
  );
}
