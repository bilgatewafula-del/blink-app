// src/pages/market/ServiceEditor.js — create/edit a listing. Approval is performed by administrators.
import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Send, PauseCircle, Archive } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { getMyBusinesses } from '../../lib/commerceApi';
import { getService, saveService, setServiceStatus } from '../../lib/marketApi';
import { COUNTRIES } from '../../utils/commerceUtils';
import { SERVICE_CATEGORIES, DELIVERY_MODES, PRICING_MODELS, validateListing } from '../../utils/marketUtils';
import { Page, PageHeader, Card, Field, TextInput, TextArea, SelectInput, Button, Notice, StatusBadge, SkeletonRows } from '../../components/commerce/ui';
import { GalleryField } from '../../components/commerce/ImageField';

const EMPTY = { business_id: '', title: '', description: '', category: '', media_urls: [], pricing_model: 'fixed', price: '', delivery_mode: 'remote', country_code: 'KE', city: '' };
const EDITABLE = ['draft', 'pending_review', 'paused', 'rejected'];

export default function ServiceEditor() {
  const { id } = useParams();
  const isNew = id === 'new';
  const navigate = useNavigate();
  const { user } = useAuth();
  const [biz, setBiz] = useState([]);
  const [item, setItem] = useState(null);
  const [v, setV] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const hydrate = (s) => setV({ ...EMPTY, ...Object.fromEntries(Object.entries(s).map(([k, x]) => [k, x ?? EMPTY[k] ?? ''])), media_urls: s.media_urls || [], price: s.price == null ? '' : String(s.price) });
  useEffect(() => {
    if (!user?.id) return;
    (async () => {
      try {
        const b = await getMyBusinesses(user.id); setBiz(b);
        if (isNew) setV((x) => ({ ...x, business_id: b.find((y) => y.moderation_status === 'approved')?.id || b[0]?.id || '' }));
        else { const s = await getService(id); if (!s || s.owner_user_id !== user.id) setError('Service not found.'); else { setItem(s); hydrate(s); } }
      } catch (e) { setError(e.message); }
      setLoading(false);
    })();
  }, [id, isNew, user?.id]);

  const status = item?.status || 'draft';
  const editable = isNew || EDITABLE.includes(status);
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e?.target ? e.target.value : e }));
  const run = (label, fn) => async () => { setBusy(label); setError(''); setInfo(''); try { await fn(); } catch (e) { setError(e.message); } setBusy(''); };

  const persist = async () => {
    const r = validateListing(v); setErrors(r.errors);
    if (!r.ok) throw new Error('Please fix the highlighted fields.');
    const saved = await saveService(v, user.id, item || undefined); setItem(saved); hydrate(saved); return saved;
  };
  const save = run('save', async () => { const was = isNew; const s = await persist(); setInfo(s.status === 'pending_review' && !was ? 'Saved. Changes will be reviewed before the listing goes live again.' : 'Draft saved.'); if (was) navigate(`/business/services/${s.id}`, { replace: true }); });
  const submit = run('submit', async () => {
    const b = biz.find((x) => x.id === v.business_id);
    if (b?.moderation_status !== 'approved' || !b?.is_published) throw new Error('Your business profile must be approved and listed before you can publish services.');
    if (!v.media_urls.length) throw new Error('Add at least one image.');
    const s = await persist(); const sent = await setServiceStatus(s.id, 'pending_review'); setItem(sent); hydrate(sent); setInfo('Submitted for review.');
    if (isNew) navigate(`/business/services/${s.id}`, { replace: true });
  });
  const change = (label, st, msg) => run(label, async () => { const s = await setServiceStatus(item.id, st); setItem(s); hydrate(s); setInfo(msg); });

  return (
    <Page>
      <PageHeader title={isNew ? 'New service' : item?.title || 'Service'} onBack={() => goBack(navigate, '/business/services')} action={item && <StatusBadge status={status} />} />
      <div className="px-4 pt-4">
        {loading ? <SkeletonRows n={3} h="h-32" /> : (<>
          {error && <Notice tone="red" className="mb-3">{error}</Notice>}{info && <Notice tone="green" className="mb-3">{info}</Notice>}
          {item?.status === 'rejected' && <Notice tone="red" className="mb-3"><strong>Not approved.</strong> {item.moderation_note || 'Update the listing and resubmit.'}</Notice>}
          {item?.status === 'pending_review' && <Notice tone="amber" className="mb-3">Under review.</Notice>}
          {item?.status === 'active' && <Notice tone="blue" className="mb-3">Live listings can’t be edited. Pause the listing to make changes; edits are re-reviewed.</Notice>}
          <Card className="p-4">
            <Field label="Business" required error={errors.business_id} htmlFor="sb"><SelectInput id="sb" value={v.business_id} onChange={set('business_id')} disabled={!editable || !isNew}><option value="">Select a business</option>{biz.map((b) => <option key={b.id} value={b.id}>{b.business_name}</option>)}</SelectInput></Field>
            <Field label="Title" required error={errors.title} htmlFor="st"><TextInput id="st" value={v.title} onChange={set('title')} maxLength={160} disabled={!editable} invalid={!!errors.title} /></Field>
            <Field label="Category" required error={errors.category} htmlFor="sc"><SelectInput id="sc" value={v.category} onChange={set('category')} disabled={!editable} invalid={!!errors.category}><option value="">Select a category</option>{SERVICE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</SelectInput></Field>
            <Field label="Description" required error={errors.description} hint={`${4000 - v.description.length} characters left`} htmlFor="sd"><TextArea id="sd" rows={6} value={v.description} onChange={set('description')} maxLength={4000} disabled={!editable} invalid={!!errors.description} /></Field>
            <GalleryField label="Photos" values={v.media_urls} onChange={set('media_urls')} disabled={!editable} hint="Up to 6 images. The first is the cover." />
          </Card>
          <Card className="p-4 mt-3">
            <Field label="Pricing" error={errors.pricing_model} htmlFor="sp"><SelectInput id="sp" value={v.pricing_model} onChange={set('pricing_model')} disabled={!editable}>{Object.entries(PRICING_MODELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</SelectInput></Field>
            {v.pricing_model !== 'quote' && <Field label="Price (KES)" required error={errors.price} htmlFor="spr"><TextInput id="spr" inputMode="numeric" value={v.price} onChange={set('price')} disabled={!editable} invalid={!!errors.price} /></Field>}
            <Field label="Delivery" error={errors.delivery_mode} htmlFor="sdm"><SelectInput id="sdm" value={v.delivery_mode} onChange={set('delivery_mode')} disabled={!editable}>{Object.entries(DELIVERY_MODES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</SelectInput></Field>
            <div className="grid grid-cols-2 gap-3"><Field label="Country" htmlFor="sco"><SelectInput id="sco" value={v.country_code} onChange={set('country_code')} disabled={!editable}>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</SelectInput></Field>
              <Field label="City" htmlFor="sci"><TextInput id="sci" value={v.city} onChange={set('city')} maxLength={80} disabled={!editable} /></Field></div>
            <p className="text-[#94A3B8] text-[12px]">B-Link keeps a commission on each completed order. Your earnings are shown on every order before you accept it.</p>
          </Card>
          <div className="mt-4 space-y-2">
            {editable && (<>
              {(isNew || status === 'draft' || status === 'rejected') && <Button full Icon={Send} loading={busy === 'submit'} onClick={submit}>Submit for review</Button>}
              <Button full variant={isNew || status === 'draft' ? 'outline' : 'primary'} loading={busy === 'save'} onClick={save}>{isNew || status === 'draft' ? 'Save draft' : 'Save changes'}</Button></>)}
            {item?.status === 'active' && <Button full variant="outline" Icon={PauseCircle} loading={busy === 'pause'} onClick={change('pause', 'paused', 'Listing paused.')}>Pause listing</Button>}
            {item && !['archived'].includes(status) && <Button full variant="ghost" Icon={Archive} loading={busy === 'archive'} className="!text-red-600" onClick={() => { if (window.confirm('Archive this listing? It will no longer be visible.')) change('archive', 'archived', 'Listing archived.')(); }}>Archive</Button>}
          </div></>)}
      </div>
    </Page>
  );
}
