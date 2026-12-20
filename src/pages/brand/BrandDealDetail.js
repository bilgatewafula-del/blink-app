// src/pages/brand/BrandDealDetail.js — campaign brief, application, and deliverable submission for creators.
import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Users, ExternalLink, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { getBrandCampaign, listMyApplications, applyToCampaign, withdrawApplication, listDeliverables, submitDeliverable } from '../../lib/marketApi';
import { formatMoney, formatDate, safeDestination } from '../../utils/commerceUtils';
import { validateApplication, validateDeliverable } from '../../utils/marketUtils';
import { Page, PageHeader, Card, SectionTitle, Field, TextInput, TextArea, Button, Notice, StatusBadge, Sheet, SkeletonRows, EmptyState, BusinessAvatar } from '../../components/commerce/ui';

export default function BrandDealDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const [c, setC] = useState(undefined);
  const [app, setApp] = useState(null);
  const [dels, setDels] = useState([]);
  const [form, setForm] = useState({ pitch: '', proposed_fee: '' });
  const [errs, setErrs] = useState({});
  const [dform, setDform] = useState({ title: '', content_url: '', notes: '' });
  const [derrs, setDerrs] = useState({});
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const load = useCallback(async () => {
    try {
      const [camp, mine] = await Promise.all([getBrandCampaign(id), listMyApplications(user.id)]);
      setC(camp); const a = mine.find((x) => x.campaign_id === id) || null; setApp(a);
      setDels(a && ['accepted', 'completed'].includes(a.status) ? await listDeliverables(a.id) : []);
    } catch (e) { setError(e.message); setC(null); }
  }, [id, user?.id]);
  useEffect(() => { if (user?.id) load(); }, [user?.id, load]);

  const minF = c?.eligibility_rules?.min_followers;
  const eligible = !minF || Number(profile?.followers_count || 0) >= minF;
  const own = c && c.owner_user_id === user?.id;
  const run = (label, fn) => async () => { setBusy(label); setError(''); setInfo(''); try { await fn(); } catch (e) { setError(e.message); } setBusy(''); };

  const apply = run('apply', async () => {
    const r = validateApplication(form); setErrs(r.errors); if (!r.ok) return;
    await applyToCampaign({ campaignId: id, userId: user.id, pitch: form.pitch, fee: form.proposed_fee }); setInfo('Application sent. The brand will review it.'); await load();
  });
  const withdraw = run('withdraw', async () => { if (!window.confirm('Withdraw your application?')) return; await withdrawApplication(app.id); setInfo('Application withdrawn.'); await load(); });
  const sendDel = run('del', async () => {
    const r = validateDeliverable(dform); setDerrs(r.errors); if (!r.ok) return;
    await submitDeliverable({ applicationId: app.id, userId: user.id, title: dform.title, url: dform.content_url, notes: dform.notes });
    setSheet(false); setDform({ title: '', content_url: '', notes: '' }); setInfo('Deliverable submitted for the brand to review.'); await load();
  });

  return (
    <Page>
      <PageHeader title="Campaign" onBack={() => goBack(navigate, '/brand-deals')} />
      <div className="px-4 pt-4">
        {c === undefined ? <SkeletonRows n={3} h="h-32" /> : !c ? <EmptyState title="Campaign not found" text={error || 'It may have closed.'} action={<Button variant="outline" onClick={() => navigate('/brand-deals')}>Back to campaigns</Button>} /> : (<>
          {error && <Notice tone="red" className="mb-3">{error}</Notice>}{info && <Notice tone="green" className="mb-3">{info}</Notice>}
          <Card className="p-4">
            <div className="flex items-center gap-3"><BusinessAvatar business={c.business_profiles} size={44} /><div className="min-w-0"><p className="text-[#64748B] text-[11px] font-semibold uppercase">Brand</p><p className="text-[#111827] font-bold text-[14px] truncate">{c.business_profiles?.business_name}</p></div></div>
            <h2 className="text-[#111827] font-black text-[19px] leading-tight mt-3">{c.title}</h2>
            <p className="text-[#6D28D9] font-black text-[16px] mt-1.5">{formatMoney(c.budget_total, c.currency)} total budget</p>
            {(c.starts_at || c.ends_at) && <p className="text-[#94A3B8] text-[12px] mt-1">{c.starts_at ? formatDate(c.starts_at) : 'Now'} – {c.ends_at ? formatDate(c.ends_at) : 'open-ended'}</p>}
            <p className="text-[#111827] text-[14px] leading-relaxed mt-3 whitespace-pre-line break-words">{c.brief}</p>
          </Card>
          {Array.isArray(c.deliverables) && c.deliverables.length > 0 && (<><SectionTitle>What you will deliver</SectionTitle><Card className="p-4"><ul className="space-y-2.5">{c.deliverables.map((d, i) => (<li key={i} className="flex gap-2.5"><CheckCircle2 size={17} strokeWidth={1.75} className="text-[#7C3AED] flex-shrink-0 mt-0.5" /><div><p className="text-[#111827] font-semibold text-[13.5px]">{d.title}</p>{d.description && <p className="text-[#64748B] text-[12.5px]">{d.description}</p>}</div></li>))}</ul></Card></>)}
          {minF > 0 && <Notice tone={eligible ? 'blue' : 'amber'} className="mt-3"><span className="flex items-center gap-1.5"><Users size={14} />Requires at least {minF.toLocaleString('en-KE')} followers.{!eligible && ' You do not meet this yet.'}</span></Notice>}

          {own ? <Notice tone="blue" className="mt-3">This is your campaign. Manage applicants from your Business Hub.</Notice>
            : !app ? (<>
              <SectionTitle>Apply</SectionTitle>
              <Card className="p-4">
                <Field label="Your pitch" required error={errs.pitch} hint="Tell the brand why you are a good fit." htmlFor="ap"><TextArea id="ap" value={form.pitch} onChange={(e) => setForm((f) => ({ ...f, pitch: e.target.value }))} maxLength={2000} invalid={!!errs.pitch} /></Field>
                <Field label="Your fee (KES)" error={errs.proposed_fee} hint="Optional. The brand confirms the final fee if you are accepted." htmlFor="af"><TextInput id="af" inputMode="numeric" value={form.proposed_fee} onChange={(e) => setForm((f) => ({ ...f, proposed_fee: e.target.value }))} invalid={!!errs.proposed_fee} /></Field>
                <Button full loading={busy === 'apply'} disabled={!eligible} onClick={apply}>Send application</Button>
              </Card></>) : (<>
              <SectionTitle>Your application</SectionTitle>
              <Card className="p-4"><div className="flex items-center justify-between"><span className="text-[#64748B] text-[12px]">Applied {formatDate(app.applied_at)}</span><StatusBadge status={app.status} /></div>
                <p className="text-[#111827] text-[13.5px] mt-2 whitespace-pre-line break-words">{app.pitch}</p>{app.proposed_fee != null && <p className="text-[#64748B] text-[12.5px] mt-2">Your fee: {formatMoney(app.proposed_fee, app.currency)}</p>}
                {['submitted', 'shortlisted'].includes(app.status) && <Button variant="ghost" size="sm" className="mt-2 !text-red-600" loading={busy === 'withdraw'} onClick={withdraw}>Withdraw application</Button>}</Card>
              {app.status === 'accepted' && (<>
                <SectionTitle action={<Button size="sm" Icon={Plus} onClick={() => setSheet(true)}>Submit</Button>}>Deliverables</SectionTitle>
                {dels.length === 0 ? <Notice tone="blue">You’re in! Submit your content for the brand to review.</Notice> : <div className="space-y-2">{dels.map((d) => { const dest = safeDestination(d.content_url); return (
                  <Card key={d.id} className="p-3.5"><div className="flex items-start justify-between gap-2"><p className="text-[#111827] font-bold text-[13.5px]">{d.title}</p><StatusBadge status={d.status} /></div>
                    {dest?.type === 'external' && <a href={dest.url} target="_blank" rel="noopener noreferrer nofollow" className="text-[#6D28D9] text-[12.5px] font-semibold inline-flex items-center gap-1 mt-1 break-all">Open content <ExternalLink size={12} /></a>}
                    {d.notes && <p className="text-[#475569] text-[12.5px] mt-1.5">{d.notes}</p>}</Card>); })}</div>}</>)}</>)}
        </>)}
      </div>
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Submit a deliverable">
        <Field label="Title" required error={derrs.title} htmlFor="dt"><TextInput id="dt" value={dform.title} onChange={(e) => setDform((f) => ({ ...f, title: e.target.value }))} maxLength={140} invalid={!!derrs.title} placeholder="e.g. Instagram reel" /></Field>
        <Field label="Link to your content" required error={derrs.content_url} htmlFor="du"><TextInput id="du" type="url" inputMode="url" placeholder="https://" value={dform.content_url} onChange={(e) => setDform((f) => ({ ...f, content_url: e.target.value }))} invalid={!!derrs.content_url} /></Field>
        <Field label="Notes for the brand" htmlFor="dn"><TextArea id="dn" rows={3} value={dform.notes} onChange={(e) => setDform((f) => ({ ...f, notes: e.target.value }))} maxLength={1000} /></Field>
        {error && <Notice tone="red" className="mb-3">{error}</Notice>}
        <Button full loading={busy === 'del'} onClick={sendDel}>Submit for review</Button>
      </Sheet>
    </Page>
  );
}
