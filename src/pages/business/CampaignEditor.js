// src/pages/business/CampaignEditor.js
// Create / edit a sponsored campaign, submit it for review, fund it, pause it and read its analytics.
// Approval and activation are performed by administrators and the server; owners cannot self-approve.
import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ImagePlus, RefreshCw, Eye, MousePointerClick, Users, Wallet, PauseCircle, PlayCircle, XCircle, Send } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { uploadToCloudinary } from '../../lib/upload';
import { getMyBusinesses, getCampaign, saveCampaign, setCampaignStatus, resumeCampaign, fundCampaign, campaignStats } from '../../lib/commerceApi';
import { PLACEMENTS, OBJECTIVES, validateCampaign, formatMoney, formatCompact, formatDate } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, Field, TextInput, TextArea, SelectInput, Button, Notice, StatCard, StatusBadge, SectionTitle, Sheet, SkeletonRows } from '../../components/commerce/ui';
import CommercePayFlow from '../../components/commerce/CommercePayFlow';

const toLocalInput = (iso) => { if (!iso) return ''; const d = new Date(iso); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const EMPTY = { business_id: '', title: '', description: '', creative_url: '', destination_url: '', placement: 'feed', objective: 'awareness', total_budget: '', daily_budget: '', starts_at: '', ends_at: '' };
const EDITABLE = ['draft', 'pending_review', 'paused', 'rejected'];

export default function CampaignEditor() {
  const { id } = useParams();
  const isNew = id === 'new';
  const navigate = useNavigate();
  const { user } = useAuth();
  const [businesses, setBusinesses] = useState([]);
  const [campaign, setCampaign] = useState(null);
  const [vals, setVals] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [stats, setStats] = useState(null);
  const [upload, setUpload] = useState(0);
  const [pay, setPay] = useState(null);

  const hydrate = useCallback((c) => setVals({
    business_id: c.business_id, title: c.title, description: c.description || '', creative_url: c.creative_url || '', destination_url: c.destination_url || '',
    placement: c.placement, objective: c.objective, total_budget: String(c.total_budget ?? ''), daily_budget: c.daily_budget == null ? '' : String(c.daily_budget),
    starts_at: toLocalInput(c.starts_at), ends_at: toLocalInput(c.ends_at),
  }), []);

  useEffect(() => {
    if (!user?.id) return;
    (async () => {
      try {
        const bs = await getMyBusinesses(user.id);
        setBusinesses(bs);
        if (isNew) { setVals((v) => ({ ...v, business_id: bs.find((b) => b.moderation_status === 'approved')?.id || bs[0]?.id || '' })); }
        else {
          const c = await getCampaign(id);
          if (!c || c.owner_user_id !== user.id) { setError('Campaign not found.'); }
          else { setCampaign(c); hydrate(c); setStats(await campaignStats(c.id).catch(() => null)); }
        }
      } catch (e) { setError(e.message); }
      setLoading(false);
    })();
  }, [id, isNew, user?.id, hydrate]);

  const status = campaign?.status || 'draft';
  const editable = isNew || EDITABLE.includes(status);
  const business = businesses.find((b) => b.id === vals.business_id);
  const set = (k) => (e) => setVals((v) => ({ ...v, [k]: e.target.value }));

  const refreshStats = async () => { if (campaign) setStats(await campaignStats(campaign.id).catch(() => null)); };

  const pickImage = async (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { setError('Use a JPG, PNG or WebP image.'); return; }
    if (f.size > 5 * 1024 * 1024) { setError('Image must be under 5 MB.'); return; }
    setError(''); setUpload(1);
    try { const r = await uploadToCloudinary(f, 'image', (p) => setUpload(Math.max(1, p))); setVals((v) => ({ ...v, creative_url: r.secure_url })); }
    catch (ex) { setError(ex?.message || 'Upload failed.'); }
    setUpload(0);
  };

  const persist = async () => {
    const v = validateCampaign(vals);
    setErrors(v.errors);
    if (!v.ok) throw new Error('Please fix the highlighted fields.');
    const saved = await saveCampaign(vals, user.id, campaign || undefined);
    setCampaign(saved); hydrate(saved);
    return saved;
  };

  const run = (label, fn) => async () => {
    setBusy(label); setError(''); setInfo('');
    try { await fn(); } catch (e) { setError(e.message); }
    setBusy('');
  };

  const save = run('save', async () => {
    const wasNew = isNew;
    const saved = await persist();
    setInfo(saved.status === 'pending_review' && !wasNew ? 'Saved. Changes will be reviewed before the campaign continues.' : 'Draft saved.');
    if (wasNew) navigate(`/business/campaigns/${saved.id}`, { replace: true });
  });

  const submit = run('submit', async () => {
    if (business?.moderation_status !== 'approved') throw new Error('Your business profile must be approved before you can submit a campaign.');
    if (!vals.creative_url) throw new Error('Add a creative image before submitting.');
    const saved = await persist();
    const sent = await setCampaignStatus(saved.id, 'pending_review');
    setCampaign(sent); hydrate(sent);
    setInfo('Submitted. You will be notified once it has been reviewed.');
    if (isNew) navigate(`/business/campaigns/${saved.id}`, { replace: true });
  });

  const act = (label, fn, message) => run(label, async () => { const c = await fn(); if (c && c.id) { setCampaign(c); hydrate(c); } else { setCampaign(await getCampaign(campaign.id)); } setInfo(message); await refreshStats(); });

  const pause = act('pause', () => setCampaignStatus(campaign.id, 'paused'), 'Campaign paused. Delivery has stopped.');
  const resume = act('resume', () => resumeCampaign(campaign.id), 'Campaign resumed.');
  const withdraw = act('withdraw', () => setCampaignStatus(campaign.id, 'draft'), 'Moved back to draft.');
  const cancel = act('cancel', async () => { if (!window.confirm('Cancel this campaign? This cannot be undone.')) throw new Error('Cancellation aborted.'); return setCampaignStatus(campaign.id, 'cancelled'); }, 'Campaign cancelled.');

  const fund = run('fund', async () => {
    const r = await fundCampaign(campaign.id);
    setPay({ intentId: r.intent_id, title: `Fund “${campaign.title}”` });
  });

  const ctr = stats && stats.impressions > 0 ? ((stats.clicks / stats.impressions) * 100).toFixed(2) : '0.00';
  const funded = stats?.funded;
  const needsFunding = ['approved', 'paused', 'active'].includes(status) && (funded == null || Number(funded) < Number(campaign?.total_budget || 0));

  return (
    <Page>
      <PageHeader title={isNew ? 'New campaign' : campaign?.title || 'Campaign'} subtitle={campaign ? undefined : 'Sponsored'} onBack={() => goBack(navigate, '/business/campaigns')}
        action={campaign && <StatusBadge status={status} />} />
      <div className="px-4 pt-4">
        {loading ? <SkeletonRows n={3} h="h-32" /> : (
          <>
            {error && <Notice tone="red" className="mb-3">{error}</Notice>}
            {info && <Notice tone="green" className="mb-3">{info}</Notice>}
            {!isNew && !campaign && !error && <Notice tone="red">Campaign not found.</Notice>}

            {campaign?.status === 'rejected' && <Notice tone="red" className="mb-3"><strong>Not approved.</strong> {campaign.moderation_note || 'Update the campaign and resubmit for review.'}</Notice>}
            {campaign?.status === 'pending_review' && <Notice tone="amber" className="mb-3">Under review. Campaigns are usually reviewed within one business day.</Notice>}
            {['approved', 'active'].includes(status) && <Notice tone="blue" className="mb-3">Approved campaigns can’t be edited while they run. Pause the campaign to make changes; edits are re-reviewed before delivery resumes.</Notice>}

            {campaign && (
              <>
                <SectionTitle action={<button onClick={refreshStats} className="text-[#6D28D9] text-[12px] font-bold flex items-center gap-1"><RefreshCw size={12} /> Refresh</button>}>Performance</SectionTitle>
                <div className="grid grid-cols-2 gap-3">
                  <StatCard label="Impressions" value={formatCompact(stats?.impressions)} Icon={Eye} />
                  <StatCard label="Clicks" value={formatCompact(stats?.clicks)} Icon={MousePointerClick} hint={`CTR ${ctr}%`} />
                  <StatCard label="Leads" value={formatCompact((stats?.leads || 0) + (stats?.conversions || 0))} Icon={Users} hint={`${stats?.conversions || 0} conversions`} />
                  <StatCard label="Spent" value={stats?.spent == null ? '—' : formatMoney(stats.spent, campaign.currency)} Icon={Wallet}
                    hint={funded == null ? 'Calculated by the server' : `of ${formatMoney(funded, campaign.currency)} funded`} />
                </div>
              </>
            )}

            <SectionTitle>Campaign details</SectionTitle>
            <Card className="p-4">
              <Field label="Business" required error={errors.business_id} htmlFor="cb">
                <SelectInput id="cb" value={vals.business_id} onChange={set('business_id')} disabled={!editable || !isNew} invalid={!!errors.business_id}>
                  <option value="">Select a business</option>{businesses.map((b) => <option key={b.id} value={b.id}>{b.business_name}</option>)}
                </SelectInput>
              </Field>
              <Field label="Campaign name" required error={errors.title} htmlFor="ct"><TextInput id="ct" value={vals.title} onChange={set('title')} maxLength={140} disabled={!editable} invalid={!!errors.title} /></Field>
              <Field label="Ad text" hint={`${300 - vals.description.length} characters left`} htmlFor="cd"><TextArea id="cd" rows={3} value={vals.description} onChange={set('description')} maxLength={300} disabled={!editable} /></Field>
              <Field label="Creative image" hint="Recommended 1200 × 628 px, JPG, PNG or WebP, up to 5 MB.">
                <div className="relative w-full aspect-[1.91/1] rounded-xl bg-[#F1F5F9] border border-dashed border-[#CBD5E1] overflow-hidden flex items-center justify-center">
                  {vals.creative_url ? <img src={vals.creative_url} alt="Campaign creative" className="w-full h-full object-cover" /> : <ImagePlus size={26} strokeWidth={1.5} className="text-[#94A3B8]" />}
                  {upload > 0 && <div className="absolute inset-0 bg-white/80 flex items-center justify-center font-bold text-[#6D28D9]">{Math.round(upload)}%</div>}
                </div>
                {editable && <label className="cursor-pointer inline-block mt-2"><span className="inline-flex px-3 py-2 rounded-lg text-[12.5px] font-bold bg-[#7C3AED]/10 text-[#6D28D9]">{vals.creative_url ? 'Replace image' : 'Upload image'}</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pickImage} disabled={upload > 0} /></label>}
              </Field>
              <Field label="Destination link" error={errors.destination_url} hint="Where people go when they tap the ad. Leave empty to open your directory page." htmlFor="cu">
                <TextInput id="cu" type="url" inputMode="url" placeholder="https://" value={vals.destination_url} onChange={set('destination_url')} disabled={!editable} invalid={!!errors.destination_url} /></Field>
            </Card>

            <Card className="p-4 mt-3">
              <Field label="Placement" error={errors.placement} hint={PLACEMENTS[vals.placement]?.hint} htmlFor="cp">
                <SelectInput id="cp" value={vals.placement} onChange={set('placement')} disabled={!editable}>{Object.entries(PLACEMENTS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}</SelectInput></Field>
              <Field label="Objective" error={errors.objective} htmlFor="co">
                <SelectInput id="co" value={vals.objective} onChange={set('objective')} disabled={!editable}>{Object.entries(OBJECTIVES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</SelectInput></Field>
            </Card>

            <Card className="p-4 mt-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Total budget (KES)" required error={errors.total_budget} htmlFor="cbud"><TextInput id="cbud" inputMode="numeric" value={vals.total_budget} onChange={set('total_budget')} disabled={!editable} invalid={!!errors.total_budget} placeholder="5000" /></Field>
                <Field label="Daily cap (KES)" error={errors.daily_budget} htmlFor="cdb"><TextInput id="cdb" inputMode="numeric" value={vals.daily_budget} onChange={set('daily_budget')} disabled={!editable} invalid={!!errors.daily_budget} placeholder="Optional" /></Field>
                <Field label="Start" htmlFor="cs"><TextInput id="cs" type="datetime-local" value={vals.starts_at} onChange={set('starts_at')} disabled={!editable} /></Field>
                <Field label="End" error={errors.ends_at} htmlFor="ce"><TextInput id="ce" type="datetime-local" value={vals.ends_at} onChange={set('ends_at')} disabled={!editable} invalid={!!errors.ends_at} /></Field>
              </div>
              <p className="text-[#94A3B8] text-[12px] -mt-1">Spending stops automatically when the funded budget or daily cap is reached. This is enforced on the server.</p>
              {campaign?.reviewed_at && <p className="text-[#94A3B8] text-[12px] mt-2">Last reviewed {formatDate(campaign.reviewed_at, true)}</p>}
            </Card>

            <div className="mt-4 space-y-2">
              {editable && (
                <>
                  {(isNew || status === 'draft' || status === 'rejected') && <Button full Icon={Send} loading={busy === 'submit'} onClick={submit}>Submit for review</Button>}
                  <Button full variant={isNew || status === 'draft' ? 'outline' : 'primary'} loading={busy === 'save'} onClick={save}>{isNew || status === 'draft' ? 'Save draft' : 'Save changes'}</Button>
                </>
              )}
              {needsFunding && <Button full variant="primary" Icon={Wallet} loading={busy === 'fund'} onClick={fund}>Fund campaign</Button>}
              {status === 'paused' && <Button full variant="secondary" Icon={PlayCircle} loading={busy === 'resume'} onClick={resume}>Resume campaign</Button>}
              {['approved', 'active'].includes(status) && <Button full variant="outline" Icon={PauseCircle} loading={busy === 'pause'} onClick={pause}>Pause campaign</Button>}
              {status === 'pending_review' && <Button full variant="outline" loading={busy === 'withdraw'} onClick={withdraw}>Withdraw from review</Button>}
              {campaign && !['completed', 'cancelled'].includes(status) && <Button full variant="ghost" Icon={XCircle} loading={busy === 'cancel'} onClick={cancel} className="!text-red-600">Cancel campaign</Button>}
            </div>
          </>
        )}
      </div>

      <Sheet open={!!pay} onClose={() => setPay(null)} title={pay?.title || 'Payment'}>
        {pay && <CommercePayFlow intentId={pay.intentId} title={pay.title} onClose={() => { setPay(null); refreshStats(); }} onPaid={refreshStats} />}
      </Sheet>
    </Page>
  );
}
