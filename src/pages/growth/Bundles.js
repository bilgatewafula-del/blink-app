// src/pages/growth/Bundles.js — business starter bundles. Prices and savings come from the server.
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, PackageCheck, Building2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import useLoad from '../../hooks/useLoad';
import { getMyBusinesses } from '../../lib/commerceApi';
import { listBundles, buyBundle, myBundlePurchases } from '../../lib/growthApi';
import { formatMoney, formatDate } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, SectionTitle, Button, Notice, Field, SelectInput, StatusBadge, Pill, EmptyState } from '../../components/commerce/ui';
import CheckoutSheet from '../../components/commerce/CheckoutSheet';
import ViewState from '../../components/growth/ViewState';
import { useAction } from '../../components/commerce/hooks';

export default function Bundles() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const bundles = useLoad(listBundles, []);
  const purchases = useLoad(myBundlePurchases, []);
  const [biz, setBiz] = useState(null);
  const [bizId, setBizId] = useState('');
  const [pay, setPay] = useState(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busyCode, setBusyCode] = useState('');
  const [run] = useAction();

  useEffect(() => { getMyBusinesses(user.id).then((b) => { const ok = b.filter((x) => x.moderation_status === 'approved'); setBiz(b); if (ok[0]) setBizId(ok[0].id); }).catch(() => setBiz([])); }, [user.id]);
  const approved = (biz || []).filter((b) => b.moderation_status === 'approved');

  const buy = (b) => run(async () => { setErr(''); setMsg(''); setBusyCode(b.code); try { const r = await buyBundle(bizId, b.code); setPay({ id: r.intent_id, title: b.name }); } catch (e) { setErr(e.message); } setBusyCode(''); });

  return (
    <Page>
      <PageHeader title="Starter bundles" subtitle="Everything to launch, one price" onBack={() => goBack(navigate, '/business')} />
      <div className="px-4 pt-4 pb-6">
        {err && <Notice tone="red" className="mb-3">{err}</Notice>}
        {msg && <Notice tone="green" className="mb-3">{msg}</Notice>}
        {biz && approved.length === 0 ? (
          <EmptyState Icon={Building2} title={biz.length ? 'Waiting for approval' : 'No business yet'} text="Bundles are for approved business profiles." action={<Button onClick={() => navigate(biz.length ? '/business' : '/business/profile')}>{biz.length ? 'Business hub' : 'Create business profile'}</Button>} />
        ) : (
          <>
            {approved.length > 1 && <Field label="Business" htmlFor="bb"><SelectInput id="bb" value={bizId} onChange={(e) => setBizId(e.target.value)}>{approved.map((b) => <option key={b.id} value={b.id}>{b.business_name}</option>)}</SelectInput></Field>}
            <ViewState loading={bundles.loading} error={bundles.error} unavailable={bundles.unavailable} onRetry={bundles.reload} unavailableText="Bundles are launching soon.">
              <div className="space-y-3">{(bundles.data || []).map((b) => (
                <Card key={b.code} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0"><p className="text-[#111827] font-extrabold text-[16px] flex items-center gap-2">{b.name}{b.badge && <Pill tone="amber">{b.badge}</Pill>}</p>{b.description && <p className="text-[#64748B] text-[12.5px] mt-0.5">{b.description}</p>}</div>
                    <div className="text-right flex-shrink-0"><p className="text-[#6D28D9] font-black text-[19px] leading-tight">{formatMoney(b.price_kes)}</p>{Number(b.savings_kes) > 0 && <p className="text-green-700 text-[11.5px] font-bold">Save {formatMoney(b.savings_kes)}</p>}</div>
                  </div>
                  <ul className="mt-3 space-y-1.5">{(b.items || []).map((it, i) => <li key={i} className="flex items-start gap-2 text-[#475569] text-[13px]"><Check size={15} className="text-green-600 mt-0.5 flex-shrink-0" strokeWidth={2.2} />{typeof it === 'string' ? it : it.label}</li>)}</ul>
                  <Button full className="mt-4" Icon={PackageCheck} loading={busyCode === b.code} disabled={!bizId} onClick={() => buy(b)}>Get this bundle</Button>
                </Card>))}</div>
            </ViewState>
            {(purchases.data || []).length > 0 && (
              <><SectionTitle>Your bundles</SectionTitle><Card className="px-4"><ul>{purchases.data.map((p) => <li key={p.id} className="flex items-center justify-between gap-3 py-3 border-b border-[#F1F5F9] last:border-0"><div className="min-w-0"><p className="text-[#111827] font-semibold text-[13.5px] truncate">{p.bundle_name}</p><p className="text-[#94A3B8] text-[11.5px]">{formatDate(p.created_at)}</p></div><StatusBadge status={p.status} /></li>)}</ul></Card></>
            )}
          </>
        )}
      </div>
      <CheckoutSheet intentId={pay?.id} title={pay?.title} onClose={() => setPay(null)} onPaid={() => { setMsg('Payment confirmed. Your bundle is being set up.'); purchases.reload(); }} />
    </Page>
  );
}
