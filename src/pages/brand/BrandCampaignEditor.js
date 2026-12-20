// src/pages/brand/BrandCampaignEditor.js — create/manage a creator campaign: brief, applicants, deliverables, report.
// Opening a campaign is an administrator decision. Accepting creators, approving work and all payments are
// performed by trusted server functions; this screen only requests them.
import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Send, Plus, Trash2, Wallet, XCircle, ExternalLink, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { getMyBusinesses } from '../../lib/commerceApi';
import { getBrandCampaign, saveBrandCampaign, setBrandStatus, fundBrandCampaign, listApplicants, decideApplication, listCampaignDeliverables, reviewDeliverable, brandReport } from '../../lib/marketApi';
import { formatMoney, formatDate, safeDestination } from '../../utils/commerceUtils';
import { validateBrandCampaign } from '../../utils/marketUtils';
import { Page, PageHeader, Card, SectionTitle, Field, TextInput, TextArea, SelectInput, Button, Notice, StatusBadge, StatCard, Tabs, Sheet, SkeletonRows, EmptyState, BusinessAvatar } from '../../components/commerce/ui';
import CommercePayFlow from '../../components/commerce/CommercePayFlow';

const toLocal = (iso) => { if (!iso) return ''; const d = new Date(iso); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const EMPTY = { business_id: '', title: '', brief: '', deliverables: [{ title: '', description: '' }], budget_total: '', min_followers: '', starts_at: '', ends_at: '' };

export default function BrandCampaignEditor() {
  const { id } = useParams();
  const isNew = id === 'new';
  const navigate = useNavigate();
  const { user } = useAuth();
  const [biz, setBiz] = useState([]);
  const [c, setC] = useState(null);
  const [v, setV] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [tab, setTab] = useState('details');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [apps, setApps] = useState(null);
  const [dels, setDels] = useState(null);
  const [report, setReport] = useState(null);
  const [decide, setDecide] = useState(null);     // { app, decision }
  const [fee, setFee] = useState('');
  const [review, setReview] = useState(null);     // { d, decision }
  const [note, setNote] = useState('');
  const [pay, setPay] = useState(null);

  const hydrate = (x) => setV({ business_id: x.business_id, title: x.title, brief: x.brief, deliverables: x.deliverables?.length ? x.deliverables : EMPTY.deliverables, budget_total: String(x.budget_total), min_followers: x.eligibility_rules?.min_followers ? String(x.eligibility_rules.min_followers) : '', starts_at: toLocal(x.starts_at), ends_at: toLocal(x.ends_at) });

  useEffect(() => {
    if (!user?.id) return;
    (async () => {
      try {
        const b = await getMyBusinesses(user.id); setBiz(b);
        if (isNew) setV((x) => ({ ...x, business_id: b.find((y) => y.moderation_status === 'approved')?.id || b[0]?.id || '' }));
        else { const x = await getBrandCampaign(id); if (!x || x.owner_user_id !== user.id) setError('Campaign not found.'); else { setC(x); hydrate(x); } }
      } catch (e) { setError(e.message); }
      setLoading(false);
    })();
  }, [id, isNew, user?.id]);

  const loadPeople = useCallback(async () => {
    if (!c) return;
    try { const [a, d] = await Promise.all([listApplicants(c.id), listCampaignDeliverables(c.id)]); setApps(a); setDels(d); setReport(await brandReport(c.id, a, d)); } catch (e) { setError(e.message); }
  }, [c]);
  useEffect(() => { if (c && tab !== 'details') loadPeople(); }, [tab, c?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (c && ['open', 'in_progress'].includes(c.status)) loadPeople(); }, [c?.id, c?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const status = c?.status || 'draft';
  const editable = isNew || ['draft', 'pending_review', 'rejected'].includes(status);
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  const setDel = (i, k, val) => setV((x) => ({ ...x, deliverables: x.deliverables.map((d, j) => (j === i ? { ...d, [k]: val } : d)) }));
  const run = (label, fn) => async () => { setBusy(label); setError(''); setInfo(''); try { await fn(); } catch (e) { setError(e.message); } setBusy(''); };

  const persist = async () => { const r = validateBrandCampaign(v); setErrors(r.errors); if (!r.ok) throw new Error('Please fix the highlighted fields.'); const s = await saveBrandCampaign(v, user.id, c ? { id: c.id, status: c.status === 'rejected' ? 'draft' : c.status } : undefined); setC(s); hydrate(s); return s; };
  const save = run('save', async () => { const was = isNew; const s = await persist(); setInfo('Saved.'); if (was) navigate(`/business/brand/${s.id}`, { replace: true }); });
  const submit = run('submit', async () => {
    const b = biz.find((x) => x.id === v.business_id); if (b?.moderation_status !== 'approved') throw new Error('Your business profile must be approved first.');
    const s = await persist(); const sent = await setBrandStatus(s.id, 'pending_review'); setC(sent); setInfo('Submitted for review.'); if (isNew) navigate(`/business/brand/${s.id}`, { replace: true });
  });
  const cancel = run('cancel', async () => { if (!window.confirm('Cancel this campaign?')) return; const s = await setBrandStatus(c.id, 'cancelled'); setC(s); setInfo('Campaign cancelled.'); });
  const fund = run('fund', async () => { const r = await fundBrandCampaign(c.id); setPay({ intentId: r.intent_id }); });

  const confirmDecision = run('decide', async () => {
    const { app, decision } = decide; const agreed = decision === 'accept' ? Number(String(fee).replace(/[, ]/g, '')) : null;
    if (decision === 'accept' && (!(agreed >= 0) || !Number.isInteger(agreed))) throw new Error('Enter the agreed fee in whole shillings.');
    await decideApplication(app.id, decision, agreed); setDecide(null); await loadPeople();
  });
  const confirmReview = run('review', async () => {
    const { d, decision } = review; if (decision !== 'approve' && note.trim().length < 5) throw new Error('Add a short note for the creator.');
    await reviewDeliverable(d.id, decision, note); setReview(null); setNote(''); await loadPeople();
  });

  const funded = report?.funded;
  const needsFunding = ['open', 'in_progress'].includes(status) && (funded == null || Number(funded) < Number(c?.budget_total || 0));

  return (
    <Page>
      <PageHeader title={isNew ? 'New creator campaign' : c?.title || 'Campaign'} onBack={() => goBack(navigate, '/business/brand')} action={c && <StatusBadge status={status} />} />
      <div className="px-4 pt-4">
        {loading ? <SkeletonRows n={3} h="h-32" /> : (<>
          {error && !decide && !review && <Notice tone="red" className="mb-3">{error}</Notice>}{info && <Notice tone="green" className="mb-3">{info}</Notice>}
          {c && <div className="mb-3"><Tabs tabs={[['details', 'Brief'], ['applicants', 'Applicants'], ['deliverables', 'Deliverables'], ['report', 'Report']]} value={tab} onChange={setTab} /></div>}
          {status === 'pending_review' && <Notice tone="amber" className="mb-3">Under review. The campaign opens to creators once approved.</Notice>}
          {status === 'rejected' && <Notice tone="red" className="mb-3">Not approved. Update the brief and resubmit.</Notice>}
          {['open', 'in_progress'].includes(status) && tab === 'details' && <Notice tone="blue" className="mb-3">Live campaigns can’t be edited. You can cancel the campaign if needed.</Notice>}

          {tab === 'details' && (<>
            <Card className="p-4">
              <Field label="Business" required error={errors.business_id} htmlFor="bb"><SelectInput id="bb" value={v.business_id} onChange={set('business_id')} disabled={!editable || !isNew}><option value="">Select a business</option>{biz.map((b) => <option key={b.id} value={b.id}>{b.business_name}</option>)}</SelectInput></Field>
              <Field label="Campaign title" required error={errors.title} htmlFor="bt"><TextInput id="bt" value={v.title} onChange={set('title')} maxLength={160} disabled={!editable} invalid={!!errors.title} /></Field>
              <Field label="Brief" required error={errors.brief} hint="What do you want creators to make, and for whom?" htmlFor="bbr"><TextArea id="bbr" rows={6} value={v.brief} onChange={set('brief')} maxLength={5000} disabled={!editable} invalid={!!errors.brief} /></Field>
            </Card>
            <SectionTitle>Deliverables</SectionTitle>
            <Card className="p-4">
              {errors.deliverables && <p className="text-red-600 text-[12px] mb-2" role="alert">{errors.deliverables}</p>}
              {v.deliverables.map((d, i) => (<div key={i} className="mb-3 pb-3 border-b border-[#E2E8F0] last:border-0 last:mb-0 last:pb-0">
                <div className="flex gap-2"><TextInput value={d.title} onChange={(e) => setDel(i, 'title', e.target.value)} placeholder="e.g. 30-second Instagram reel" maxLength={140} disabled={!editable} aria-label={`Deliverable ${i + 1} title`} />
                  {editable && v.deliverables.length > 1 && <button type="button" aria-label="Remove deliverable" onClick={() => setV((x) => ({ ...x, deliverables: x.deliverables.filter((_, j) => j !== i) }))} className="text-red-600 p-2"><Trash2 size={17} strokeWidth={1.75} /></button>}</div>
                <TextInput className="mt-2" value={d.description || ''} onChange={(e) => setDel(i, 'description', e.target.value)} placeholder="Details (optional)" maxLength={300} disabled={!editable} aria-label={`Deliverable ${i + 1} details`} /></div>))}
              {editable && v.deliverables.length < 10 && <Button size="sm" variant="secondary" Icon={Plus} onClick={() => setV((x) => ({ ...x, deliverables: [...x.deliverables, { title: '', description: '' }] }))}>Add deliverable</Button>}
            </Card>
            <Card className="p-4 mt-3"><div className="grid grid-cols-2 gap-3">
              <Field label="Total budget (KES)" required error={errors.budget_total} htmlFor="bbu"><TextInput id="bbu" inputMode="numeric" value={v.budget_total} onChange={set('budget_total')} disabled={!editable} invalid={!!errors.budget_total} /></Field>
              <Field label="Min. followers" hint="Optional" htmlFor="bmf"><TextInput id="bmf" inputMode="numeric" value={v.min_followers} onChange={set('min_followers')} disabled={!editable} /></Field>
              <Field label="Starts" htmlFor="bs"><TextInput id="bs" type="datetime-local" value={v.starts_at} onChange={set('starts_at')} disabled={!editable} /></Field>
              <Field label="Ends" error={errors.ends_at} htmlFor="be"><TextInput id="be" type="datetime-local" value={v.ends_at} onChange={set('ends_at')} disabled={!editable} invalid={!!errors.ends_at} /></Field></div>
              <p className="text-[#94A3B8] text-[12px]">B-Link keeps a commission on creator payments. Creators are paid only after you approve their work.</p></Card>
            <div className="mt-4 space-y-2">
              {editable && (<>{(isNew || ['draft', 'rejected'].includes(status)) && <Button full Icon={Send} loading={busy === 'submit'} onClick={submit}>Submit for review</Button>}<Button full variant={isNew || status === 'draft' ? 'outline' : 'primary'} loading={busy === 'save'} onClick={save}>Save</Button></>)}
              {needsFunding && <Button full Icon={Wallet} loading={busy === 'fund'} onClick={fund}>Fund campaign</Button>}
              {c && !['cancelled', 'completed'].includes(status) && <Button full variant="ghost" Icon={XCircle} loading={busy === 'cancel'} className="!text-red-600" onClick={cancel}>Cancel campaign</Button>}
            </div></>)}

          {tab === 'applicants' && (apps === null ? <SkeletonRows n={2} h="h-28" /> : apps.length === 0 ? <EmptyState Icon={Users} title="No applications yet" text="Creators’ applications will appear here." /> : (
            <div className="space-y-3">{apps.map((a) => { const u = a.users; return (
              <Card key={a.id} className="p-4"><div className="flex items-center gap-3"><BusinessAvatar business={{ business_name: u?.display_name || u?.username, logo_url: u?.avatar_url }} size={42} />
                <div className="min-w-0 flex-1"><p className="text-[#111827] font-bold text-[14px] truncate">{u?.display_name || u?.username}</p><p className="text-[#94A3B8] text-[11.5px]">{Number(u?.followers_count || 0).toLocaleString('en-KE')} followers</p></div><StatusBadge status={a.status} /></div>
                <p className="text-[#111827] text-[13.5px] mt-3 whitespace-pre-line break-words">{a.pitch}</p>{a.proposed_fee != null && <p className="text-[#64748B] text-[12.5px] mt-2">Asking {formatMoney(a.proposed_fee, a.currency)}</p>}
                {['submitted', 'shortlisted'].includes(a.status) && <div className="flex flex-wrap gap-2 mt-3">
                  {a.status === 'submitted' && <Button size="sm" variant="outline" onClick={() => { setDecide({ app: a, decision: 'shortlist' }); }}>Shortlist</Button>}
                  <Button size="sm" onClick={() => { setFee(a.proposed_fee != null ? String(a.proposed_fee) : ''); setDecide({ app: a, decision: 'accept' }); }}>Accept</Button>
                  <Button size="sm" variant="ghost" className="!text-red-600" onClick={() => setDecide({ app: a, decision: 'reject' })}>Decline</Button></div>}</Card>); })}</div>))}

          {tab === 'deliverables' && (dels === null ? <SkeletonRows n={2} h="h-24" /> : dels.length === 0 ? <EmptyState title="No submissions yet" text="Work submitted by accepted creators appears here for your review." /> : (
            <div className="space-y-3">{dels.map((d) => { const dest = safeDestination(d.content_url); return (
              <Card key={d.id} className="p-4"><div className="flex items-start justify-between gap-2"><p className="text-[#111827] font-bold text-[14px]">{d.title}</p><StatusBadge status={d.status} /></div><p className="text-[#94A3B8] text-[11.5px]">{formatDate(d.submitted_at, true)}</p>
                {dest?.type === 'external' && <a href={dest.url} target="_blank" rel="noopener noreferrer nofollow" className="text-[#6D28D9] text-[13px] font-semibold inline-flex items-center gap-1 mt-2 break-all">View content <ExternalLink size={12} /></a>}{d.notes && <p className="text-[#475569] text-[12.5px] mt-2">{d.notes}</p>}
                {['submitted', 'revision_requested'].includes(d.status) && <div className="flex flex-wrap gap-2 mt-3"><Button size="sm" onClick={() => { setNote(''); setReview({ d, decision: 'approve' }); }}>Approve</Button><Button size="sm" variant="outline" onClick={() => { setNote(''); setReview({ d, decision: 'request_revision' }); }}>Request changes</Button><Button size="sm" variant="ghost" className="!text-red-600" onClick={() => { setNote(''); setReview({ d, decision: 'reject' }); }}>Reject</Button></div>}</Card>); })}</div>))}

          {tab === 'report' && (!report ? <SkeletonRows n={2} h="h-24" /> : (<>
            <div className="grid grid-cols-2 gap-3"><StatCard label="Applications" value={report.applications ?? 0} /><StatCard label="Accepted" value={report.accepted ?? 0} /><StatCard label="Submitted" value={report.deliverables_submitted ?? 0} /><StatCard label="Approved" value={report.deliverables_approved ?? 0} /></div>
            {report.funded != null && <Card className="p-4 mt-3 space-y-2 text-[13.5px]"><div className="flex justify-between"><span className="text-[#64748B]">Budget</span><b>{formatMoney(c.budget_total, c.currency)}</b></div><div className="flex justify-between"><span className="text-[#64748B]">Funded</span><b>{formatMoney(report.funded, c.currency)}</b></div>{report.committed != null && <div className="flex justify-between"><span className="text-[#64748B]">Committed to creators</span><b>{formatMoney(report.committed, c.currency)}</b></div>}{report.paid_out != null && <div className="flex justify-between"><span className="text-[#64748B]">Paid to creators</span><b>{formatMoney(report.paid_out, c.currency)}</b></div>}</Card>}
            {report.fallback && <Notice tone="blue" className="mt-3">Counts are calculated from applications and submissions. Payment tracking appears once the server report is enabled.</Notice>}</>))}
        </>)}
      </div>

      <Sheet open={!!decide} onClose={() => setDecide(null)} title={decide ? { shortlist: 'Shortlist creator', accept: 'Accept creator', reject: 'Decline application' }[decide.decision] : ''}>
        {decide && (<>
          {decide.decision === 'accept' && <Field label="Agreed fee (KES)" htmlFor="df" hint="Paid after you approve their work."><TextInput id="df" inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value)} /></Field>}
          {decide.decision !== 'accept' && <p className="text-[#475569] text-[13.5px] mb-3">{decide.decision === 'shortlist' ? 'Move this creator to your shortlist?' : 'Decline this application? The creator will be notified.'}</p>}
          {error && <Notice tone="red" className="mb-3">{error}</Notice>}
          <Button full variant={decide.decision === 'reject' ? 'danger' : 'primary'} loading={busy === 'decide'} onClick={confirmDecision}>Confirm</Button></>)}
      </Sheet>
      <Sheet open={!!review} onClose={() => setReview(null)} title={review ? { approve: 'Approve deliverable', request_revision: 'Request changes', reject: 'Reject deliverable' }[review.decision] : ''}>
        {review && (<><Field label={review.decision === 'approve' ? 'Note (optional)' : 'Note for the creator'} htmlFor="rn"><TextArea id="rn" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} /></Field>
          {error && <Notice tone="red" className="mb-3">{error}</Notice>}<Button full variant={review.decision === 'reject' ? 'danger' : 'primary'} loading={busy === 'review'} onClick={confirmReview}>Confirm</Button></>)}
      </Sheet>
      <Sheet open={!!pay} onClose={() => { setPay(null); loadPeople(); }} title="Fund campaign">{pay && <CommercePayFlow intentId={pay.intentId} title={c?.title} onClose={() => { setPay(null); loadPeople(); }} onPaid={loadPeople} />}</Sheet>
    </Page>
  );
}
