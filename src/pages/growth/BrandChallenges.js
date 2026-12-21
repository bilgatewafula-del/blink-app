// src/pages/growth/BrandChallenges.js — a business's own challenges: create, submit, fund once approved.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Pencil, Wallet, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import useLoad from '../../hooks/useLoad';
import { myChallenges, fundChallenge } from '../../lib/growthApi';
import { formatDate } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, Button, StatusBadge, Notice, EmptyState } from '../../components/commerce/ui';
import CheckoutSheet from '../../components/commerce/CheckoutSheet';
import ViewState from '../../components/growth/ViewState';
import { useAction } from '../../components/commerce/hooks';

const HINT = { draft: 'Edit and submit for review.', pending_review: 'In review. We will let you know.', approved: 'Approved. Fund it to go live.', live: 'Live now.', ended: 'Finished.', rejected: 'Not approved.' };

export default function BrandChallenges() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data, loading, error, unavailable, reload } = useLoad(() => myChallenges(user.id), [user?.id]);
  const [pay, setPay] = useState(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [run, busy] = useAction();
  const fund = (c) => run(async () => { setErr(''); try { const r = await fundChallenge(c.id); setPay({ id: r.intent_id, title: `Fund: ${c.title}` }); } catch (e) { setErr(e.message); } });

  return (
    <Page>
      <PageHeader title="Brand challenges" subtitle="Sponsor a hashtag challenge" onBack={() => goBack(navigate, '/business')}
        action={<Button size="sm" Icon={Plus} onClick={() => navigate('/business/challenges/new')}>New</Button>} />
      <div className="px-4 pt-4 pb-6">
        {err && <Notice tone="red" className="mb-3">{err}</Notice>}
        {msg && <Notice tone="green" className="mb-3">{msg}</Notice>}
        <ViewState loading={loading} error={error} unavailable={unavailable} onRetry={reload}>
          {(data || []).length === 0 ? <EmptyState Icon={Sparkles} title="No challenges yet" text="Run a hashtag challenge and let creators make content for your brand." action={<Button Icon={Plus} onClick={() => navigate('/business/challenges/new')}>Create a challenge</Button>} /> : (
            <div className="space-y-2.5">{data.map((c) => (
              <Card key={c.id} className="p-4">
                <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-[#111827] font-bold text-[14.5px] break-words">{c.title}</p><p className="text-[#6D28D9] font-bold text-[12.5px]">#{c.hashtag}</p></div><StatusBadge status={c.status} /></div>
                <p className="text-[#64748B] text-[12px] mt-1">{formatDate(c.starts_at)} – {formatDate(c.ends_at)} · {HINT[c.status] || ''}</p>
                <div className="flex gap-2 mt-3">
                  {c.status === 'draft' && <Button size="sm" variant="outline" Icon={Pencil} onClick={() => navigate(`/business/challenges/${c.id}/edit`)}>Edit</Button>}
                  {c.status === 'approved' && <Button size="sm" Icon={Wallet} loading={busy} onClick={() => fund(c)}>Fund challenge</Button>}
                  {c.status === 'live' && <Button size="sm" variant="outline" onClick={() => navigate(`/challenges/${c.id}`)}>View</Button>}
                </div>
              </Card>))}</div>
          )}
        </ViewState>
      </div>
      <CheckoutSheet intentId={pay?.id} title={pay?.title} onClose={() => setPay(null)} onPaid={() => { setMsg('Payment confirmed. Your challenge is going live.'); reload(); }} />
    </Page>
  );
}
