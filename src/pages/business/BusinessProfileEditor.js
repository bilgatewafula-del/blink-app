// src/pages/business/BusinessProfileEditor.js
// Create or edit a business profile. Moderation, verification and publishing are admin-controlled;
// the database rejects any attempt to change them from here.
import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ImagePlus, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { uploadToCloudinary } from '../../lib/upload';
import { getMyBusinesses, saveBusiness } from '../../lib/commerceApi';
import { BUSINESS_CATEGORIES, COUNTRIES, validateBusiness } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, Field, TextInput, TextArea, SelectInput, Button, Notice, SkeletonRows } from '../../components/commerce/ui';

const EMPTY = { business_name: '', category: '', description: '', logo_url: '', cover_url: '', website_url: '', public_email: '', public_phone: '', whatsapp_phone: '', country_code: 'KE', city: '', address: '' };
const MAX_IMG = 5 * 1024 * 1024;

function ImagePicker({ label, value, onChange, shape = 'square' }) {
  const [busy, setBusy] = useState(0);
  const [err, setErr] = useState('');
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { setErr('Use a JPG, PNG or WebP image.'); return; }
    if (file.size > MAX_IMG) { setErr('Image must be under 5 MB.'); return; }
    setErr(''); setBusy(1);
    try { const r = await uploadToCloudinary(file, 'image', (p) => setBusy(Math.max(1, p))); onChange(r.secure_url); }
    catch (ex) { setErr(ex?.message || 'Upload failed. Try again.'); }
    setBusy(0);
  };
  const box = shape === 'wide' ? 'h-32 w-full' : 'h-24 w-24';
  return (
    <Field label={label} error={err}>
      <div className="flex items-center gap-3">
        <div className={`${box} rounded-xl bg-[#F1F5F9] border border-dashed border-[#CBD5E1] overflow-hidden flex items-center justify-center flex-shrink-0 relative`}>
          {value ? <img src={value} alt="" className="w-full h-full object-cover" /> : <ImagePlus size={22} strokeWidth={1.5} className="text-[#94A3B8]" />}
          {busy > 0 && <div className="absolute inset-0 bg-white/80 flex items-center justify-center text-[12px] font-bold text-[#6D28D9]">{Math.round(busy)}%</div>}
        </div>
        {shape !== 'wide' && (
          <div className="flex flex-col gap-2">
            <label className="cursor-pointer"><span className="inline-flex px-3 py-2 rounded-lg text-[12.5px] font-bold bg-[#7C3AED]/10 text-[#6D28D9]">{value ? 'Replace' : 'Upload'}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pick} disabled={busy > 0} /></label>
            {value && <button type="button" onClick={() => onChange('')} className="text-[12px] text-red-600 font-semibold flex items-center gap-1"><Trash2 size={13} /> Remove</button>}
          </div>
        )}
      </div>
      {shape === 'wide' && (
        <div className="flex items-center gap-3 mt-2">
          <label className="cursor-pointer"><span className="inline-flex px-3 py-2 rounded-lg text-[12.5px] font-bold bg-[#7C3AED]/10 text-[#6D28D9]">{value ? 'Replace' : 'Upload'}</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pick} disabled={busy > 0} /></label>
          {value && <button type="button" onClick={() => onChange('')} className="text-[12px] text-red-600 font-semibold flex items-center gap-1"><Trash2 size={13} /> Remove</button>}
        </div>
      )}
    </Field>
  );
}

export default function BusinessProfileEditor() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { user, profile } = useAuth();
  const editId = params.get('id');
  const [loading, setLoading] = useState(!!editId);
  const [vals, setVals] = useState(() => ({
    ...EMPTY,
    // prefill from the existing B-Link business account details
    business_name: profile?.business_name || '', public_phone: profile?.business_phone || '', whatsapp_phone: profile?.business_whatsapp || '',
    website_url: profile?.website && /^https:\/\//.test(profile.website) ? profile.website : '',
  }));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!editId || !user?.id) return;
    getMyBusinesses(user.id).then((rows) => {
      const b = rows.find((r) => r.id === editId);
      if (!b) { setError('That business was not found in your account.'); }
      else setVals({ ...EMPTY, ...Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v ?? ''])) });
      setLoading(false);
    }).catch((e) => { setError(e.message); setLoading(false); });
  }, [editId, user?.id]);

  const set = (k) => (e) => setVals((v) => ({ ...v, [k]: e?.target ? e.target.value : e }));
  const charsLeft = useMemo(() => 2000 - (vals.description || '').length, [vals.description]);

  const submit = async (e) => {
    e.preventDefault();
    const v = validateBusiness(vals);
    setErrors(v.errors);
    if (!v.ok) { setError('Please fix the highlighted fields.'); return; }
    setSaving(true); setError('');
    try { await saveBusiness(vals, user.id, editId || undefined); setDone(true); setTimeout(() => navigate('/business', { replace: true }), 900); }
    catch (ex) { setError(ex.message); }
    setSaving(false);
  };

  return (
    <Page>
      <PageHeader title={editId ? 'Edit business profile' : 'New business profile'} onBack={() => goBack(navigate, '/business')} />
      <form onSubmit={submit} className="px-4 pt-4" noValidate>
        {loading ? <SkeletonRows n={3} h="h-32" /> : (
          <>
            {!editId && <Notice tone="blue" className="mb-4">New profiles are reviewed by B-Link before they appear in the directory. Verified status is granted after review.</Notice>}
            <Card className="p-4">
              <Field label="Business name" required error={errors.business_name} htmlFor="bn"><TextInput id="bn" value={vals.business_name} onChange={set('business_name')} maxLength={140} invalid={!!errors.business_name} autoComplete="organization" /></Field>
              <Field label="Category" required error={errors.category} htmlFor="bc">
                <SelectInput id="bc" value={vals.category} onChange={set('category')} invalid={!!errors.category}>
                  <option value="">Select a category</option>
                  {BUSINESS_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </SelectInput>
              </Field>
              <Field label="About your business" error={errors.description} hint={`${charsLeft} characters left`} htmlFor="bd"><TextArea id="bd" value={vals.description} onChange={set('description')} maxLength={2000} /></Field>
              <ImagePicker label="Logo" value={vals.logo_url} onChange={set('logo_url')} />
              <ImagePicker label="Cover image" value={vals.cover_url} onChange={set('cover_url')} shape="wide" />
            </Card>

            <Card className="p-4 mt-3">
              <p className="text-[#111827] font-bold text-[14px] mb-3">Contact details</p>
              <Field label="Public email" error={errors.public_email} htmlFor="be"><TextInput id="be" type="email" inputMode="email" value={vals.public_email} onChange={set('public_email')} invalid={!!errors.public_email} /></Field>
              <Field label="Phone" error={errors.public_phone} htmlFor="bp"><TextInput id="bp" type="tel" inputMode="tel" value={vals.public_phone} onChange={set('public_phone')} invalid={!!errors.public_phone} placeholder="+254 712 345 678" /></Field>
              <Field label="WhatsApp" error={errors.whatsapp_phone} htmlFor="bw"><TextInput id="bw" type="tel" inputMode="tel" value={vals.whatsapp_phone} onChange={set('whatsapp_phone')} invalid={!!errors.whatsapp_phone} /></Field>
              <Field label="Website" error={errors.website_url} htmlFor="bu"><TextInput id="bu" type="url" inputMode="url" value={vals.website_url} onChange={set('website_url')} invalid={!!errors.website_url} placeholder="https://" /></Field>
            </Card>

            <Card className="p-4 mt-3">
              <p className="text-[#111827] font-bold text-[14px] mb-3">Location</p>
              <Field label="Country" required error={errors.country_code} htmlFor="bco">
                <SelectInput id="bco" value={vals.country_code} onChange={set('country_code')} invalid={!!errors.country_code}>
                  {COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
                </SelectInput>
              </Field>
              <Field label="City or town" htmlFor="bci"><TextInput id="bci" value={vals.city} onChange={set('city')} maxLength={80} autoComplete="address-level2" /></Field>
              <Field label="Address" htmlFor="bad"><TextInput id="bad" value={vals.address} onChange={set('address')} maxLength={200} autoComplete="street-address" /></Field>
            </Card>

            {error && <Notice tone="red" className="mt-3">{error}</Notice>}
            {done && <Notice tone="green" className="mt-3">Saved.</Notice>}
            <Button type="submit" full loading={saving} className="mt-4">{editId ? 'Save changes' : 'Submit for review'}</Button>
          </>
        )}
      </form>
    </Page>
  );
}
