// src/pages/growth/ChallengeEditor.js — create/edit a challenge draft and submit it for review.
import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Save, Send } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { getMyBusinesses } from '../../lib/commerceApi';
import { listChallengePackages, saveChallenge, getMyChallenge } from '../../lib/growthApi';
import { validateChallenge } from '../../lib/growthLib';
import { formatMoney } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, Field, TextInput, TextArea, SelectInput, Button, Notice, SkeletonRows } from '../../components/commerce/ui';
import { ImageField } from '../../components/commerce/ImageField';
import ViewState from '../../components/growth/ViewState';
import useLoad from '../../hooks/useLoad';
import { useAction } from '../../components/commerce/hooks';

const EMPTY = { business_id: '', title: '', hashtag: '', description: '', rules: '', prize_description: '', cover_url: '', package_code: '', starts_at: '', ends_at: '' };
const local = (iso) => { if (!iso) return ''; const d = new Date(iso); const p = (n) => String(n).padStart(2, '0'); return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };

export default function ChallengeEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const pk = useLoad(listChallengePackages, []);
  const [v, setV] = useState(null);
  const [status, setStatus] = useState('draft');
  const [businesses, setBusinesses] = useState([]);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [run, busy] = useAction();
  const set = (k, x) => setV((s) => ({ ...s, [k]: x }));

  useEffect(() => {
    let off = false;
    getMyBusinesses(user.id).then((b) => { if (!off) setBusinesses(b); }).catch(() => {});
    if (id) getMyChallenge(id).then((c) => { if (off) return; if (!c || c.owner_user_id !== user.id) { setError('You can only edit your own drafts.'); setV(EMPTY); return; } setStatus(c.status); setV({ ...EMPTY, ...Object.fromEntries(Object.entries(c).map(([k, x]) => [k, x ?? ''])), starts_at: local(c.starts_at), ends_at: local(c.ends_at) }); }).catch((e) => { if (!off) { setError(e.message); setV(EMPTY); } });
    else setV(EMPTY);
    return () => { off = true; };
  }, [id, user.id]);

  const locked = !!id && status !== 'draft';
  const save = (submit) => run(async () => {
    setError('');
    const e = validateChallenge(v); setErrors(e);
    if (Object.keys(e).length) { setError('Please fix the highlighted fields.'); return; }
    try { await saveChallenge(v, user.id, id, { submit }); navigate('/business/challenges', { replace: true }); } catch (ex) { setError(ex.message); }
  });

  return (
    <Page>
      <PageHeader title={id ? 'Edit challenge' : 'New challenge'} subtitle="Saved as a draft until you submit it" onBack={() => goBack(navigate, '/business/challenges')} />
      <div className="px-4 pt-4 pb-8">
        {error && <Notice tone="red" className="mb-3">{error}</Notice>}
        {locked && <Notice tone="amber" className="mb-3">This challenge is no longer a draft, so it cannot be edited.</Notice>}
        {!v ? <SkeletonRows n={4} h="h-16" /> : (
          <ViewState loading={pk.loading} error={pk.error} unavailable={pk.unavailable} onRetry={pk.reload} unavailableText="Brand challenges are launching soon.">
            <Card className="p-4">
              <Field label="Sponsoring business" htmlFor="c-b" required error={errors.business_id}>
                <SelectInput id="c-b" value={v.business_id} disabled={locked} onChange={(e) => set('business_id', e.target.value)}><option value="">Select…</option>{businesses.map((b) => <option key={b.id} value={b.id}>{b.business_name}</option>)}</SelectInput>
              </Field>
              <Field label="Title" htmlFor="c-t" required error={errors.title}><TextInput id="c-t" value={v.title} maxLength={120} disabled={locked} onChange={(e) => set('title', e.target.value)} /></Field>
              <Field label="Hashtag" htmlFor="c-h" required error={errors.hashtag} hint="Letters, numbers and underscores. Creators will post with it."><TextInput id="c-h" value={v.hashtag} maxLength={31} disabled={locked} autoCapitalize="none" placeholder="#YourChallenge" onChange={(e) => set('hashtag', e.target.value)} /></Field>
              <Field label="Description" htmlFor="c-d" required error={errors.description}><TextArea id="c-d" rows={5} maxLength={2000} value={v.description} disabled={locked} onChange={(e) => set('description', e.target.value)} /></Field>
              <Field label="Prize" htmlFor="c-p" error={errors.prize_description}><TextInput id="c-p" value={v.prize_description} maxLength={500} disabled={locked} onChange={(e) => set('prize_description', e.target.value)} /></Field>
              <Field label="Rules" htmlFor="c-r" error={errors.rules}><TextArea id="c-r" rows={4} maxLength={4000} value={v.rules} disabled={locked} onChange={(e) => set('rules', e.target.value)} /></Field>
              <ImageField label="Cover image" value={v.cover_url} onChange={(x) => set('cover_url', x)} disabled={locked} ratio="16/9" />
              <Field label="Package" htmlFor="c-k" required error={errors.package_code} hint="The price is set by B-Link and is paid after approval.">
                <SelectInput id="c-k" value={v.package_code} disabled={locked} onChange={(e) => set('package_code', e.target.value)}>
                  <option value="">Select…</option>{(pk.data || []).map((p) => <option key={p.code} value={p.code}>{p.label}{p.duration_days ? ` · ${p.duration_days} days` : ''} · {formatMoney(p.price_kes)}</option>)}
                </SelectInput>
              </Field>
              <Field label="Starts" htmlFor="c-s" required error={errors.starts_at}><TextInput id="c-s" type="datetime-local" value={v.starts_at} disabled={locked} onChange={(e) => set('starts_at', e.target.value)} /></Field>
              <Field label="Ends" htmlFor="c-e" required error={errors.ends_at}><TextInput id="c-e" type="datetime-local" value={v.ends_at} disabled={locked} onChange={(e) => set('ends_at', e.target.value)} /></Field>
              {!locked && <div className="space-y-2.5"><Button full Icon={Send} loading={busy} onClick={() => save(true)}>Submit for review</Button><Button full variant="outline" Icon={Save} loading={busy} onClick={() => save(false)}>Save draft</Button></div>}
            </Card>
          </ViewState>
        )}
      </div>
    </Page>
  );
}
