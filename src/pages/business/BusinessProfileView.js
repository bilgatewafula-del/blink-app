// src/pages/business/BusinessProfileView.js
// Public business page inside the directory, with contact options and an enquiry form.
import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MapPin, Phone, Mail, Globe, MessageCircle, BadgeCheck, Send, Store } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { getBusinessBySlug, createLead } from '../../lib/commerceApi';
import { COUNTRIES, isEmail, normalizePhone, safeDestination } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, Field, TextInput, TextArea, Button, Notice, Sheet, SkeletonRows, BusinessAvatar, EmptyState, Pill } from '../../components/commerce/ui';

const COUNTRY_NAME = Object.fromEntries(COUNTRIES);
const COOLDOWN_KEY = 'blink_enquiry_last';

export default function BusinessProfileView() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const [biz, setBiz] = useState(undefined);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', message: '', consent: false });
  const [errs, setErrs] = useState({});
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => { setBiz(undefined); getBusinessBySlug(slug).then(setBiz).catch((e) => { setError(e.message); setBiz(null); }); }, [slug]);
  useEffect(() => { if (profile?.display_name) setForm((f) => ({ ...f, name: f.name || profile.display_name })); }, [profile?.display_name]);

  const isOwner = biz && user && biz.owner_user_id === user.id;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async () => {
    const e = {};
    if (form.message.trim().length < 10) e.message = 'Please write at least 10 characters.';
    if (form.email && !isEmail(form.email)) e.email = 'Enter a valid email.';
    if (form.phone && !normalizePhone(form.phone)) e.phone = 'Enter a valid phone number.';
    if (!form.email && !form.phone) e.phone = 'Add a phone number or email so the business can reply.';
    if (!form.consent) e.consent = 'Please allow the business to contact you.';
    setErrs(e);
    if (Object.keys(e).length) return;
    let last = 0; try { last = Number(localStorage.getItem(COOLDOWN_KEY) || 0); } catch { /* private mode */ }
    if (Date.now() - last < 30000) { setFormError('Please wait a few seconds before sending another enquiry.'); return; }
    setSending(true); setFormError('');
    try {
      await createLead({ businessId: biz.id, userId: user.id, name: form.name, email: form.email, phone: form.phone, message: form.message, consent: form.consent });
      try { localStorage.setItem(COOLDOWN_KEY, String(Date.now())); } catch { /* private mode */ }
      setSent(true);
    } catch (ex) { setFormError(ex.message); }
    setSending(false);
  };

  const phone = biz?.public_phone ? normalizePhone(biz.public_phone) : null;
  const wa = biz?.whatsapp_phone ? normalizePhone(biz.whatsapp_phone) : null;
  const site = biz?.website_url ? safeDestination(biz.website_url) : null;

  return (
    <Page>
      <PageHeader title={biz?.business_name || 'Business'} onBack={() => goBack(navigate, '/directory')} />
      {biz === undefined ? <div className="px-4 pt-4"><SkeletonRows n={3} h="h-32" /></div>
        : !biz ? <div className="px-4 pt-4"><EmptyState Icon={Store} title="Business not found" text={error || 'This business is not listed, or the link is no longer valid.'} action={<Button variant="outline" onClick={() => navigate('/directory')}>Browse directory</Button>} /></div>
        : (
          <>
            <div className="h-36 bg-gradient-to-br from-[#11152E] to-[#4C1D95] relative">
              {biz.cover_url && <img src={biz.cover_url} alt="" className="w-full h-full object-cover" />}
            </div>
            <div className="px-4 -mt-9 relative">
              <Card className="p-4">
                <div className="flex items-end gap-3">
                  <div className="-mt-12 rounded-2xl border-4 border-white shadow-sm bg-white"><BusinessAvatar business={biz} size={68} /></div>
                  <div className="min-w-0 flex-1 pb-1">
                    <h2 className="text-[#111827] font-black text-[18px] leading-tight flex items-center gap-1.5">{biz.business_name}
                      {biz.verification_status === 'verified' && <BadgeCheck size={18} strokeWidth={1.75} className="text-[#7C3AED]" aria-label="Verified business" />}</h2>
                    <p className="text-[#64748B] text-[12.5px]">{biz.category}</p>
                  </div>
                </div>
                <p className="text-[#94A3B8] text-[12px] flex items-center gap-1 mt-3"><MapPin size={13} strokeWidth={1.75} />{[biz.address, biz.city, COUNTRY_NAME[biz.country_code]].filter(Boolean).join(', ')}</p>
                {biz.description && <p className="text-[#111827] text-[14px] leading-relaxed mt-3 whitespace-pre-line">{biz.description}</p>}
              </Card>

              <Card className="p-4 mt-3">
                <p className="text-[#111827] font-bold text-[14px] mb-3">Contact</p>
                <div className="grid grid-cols-2 gap-2">
                  {phone && <a href={`tel:${phone}`} className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#F1F5F9] text-[#111827] text-[13px] font-semibold"><Phone size={16} strokeWidth={1.75} className="text-[#6D28D9]" />Call</a>}
                  {wa && <a href={`https://wa.me/${wa.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#F1F5F9] text-[#111827] text-[13px] font-semibold"><MessageCircle size={16} strokeWidth={1.75} className="text-[#6D28D9]" />WhatsApp</a>}
                  {biz.public_email && <a href={`mailto:${biz.public_email}`} className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#F1F5F9] text-[#111827] text-[13px] font-semibold truncate"><Mail size={16} strokeWidth={1.75} className="text-[#6D28D9]" />Email</a>}
                  {site && <a href={site.url} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#F1F5F9] text-[#111827] text-[13px] font-semibold"><Globe size={16} strokeWidth={1.75} className="text-[#6D28D9]" />Website</a>}
                </div>
                {!phone && !wa && !biz.public_email && !site && <p className="text-[#94A3B8] text-[12.5px]">This business has not added public contact details. Send an enquiry below.</p>}
              </Card>

              {isOwner ? <Notice tone="blue" className="mt-3">This is your listing. Customers will see an enquiry button here.</Notice>
                : <Button full Icon={Send} className="mt-3" onClick={() => { setSent(false); setOpen(true); }}>Send an enquiry</Button>}
              <p className="text-center mt-3"><Pill>Enquiries are shared only with this business</Pill></p>
            </div>

            <Sheet open={open} onClose={() => setOpen(false)} title={`Enquire with ${biz.business_name}`}>
              {sent ? (
                <div className="text-center py-4">
                  <Notice tone="green" className="text-left mb-4">Your enquiry was sent. The business will contact you using the details you provided.</Notice>
                  <Button full variant="outline" onClick={() => setOpen(false)}>Close</Button>
                </div>
              ) : (
                <>
                  <Field label="Your name" htmlFor="en"><TextInput id="en" value={form.name} onChange={set('name')} maxLength={80} autoComplete="name" /></Field>
                  <Field label="Phone" error={errs.phone} htmlFor="ep"><TextInput id="ep" type="tel" inputMode="tel" value={form.phone} onChange={set('phone')} invalid={!!errs.phone} placeholder="+254 712 345 678" autoComplete="tel" /></Field>
                  <Field label="Email" error={errs.email} htmlFor="ee"><TextInput id="ee" type="email" inputMode="email" value={form.email} onChange={set('email')} invalid={!!errs.email} autoComplete="email" /></Field>
                  <Field label="Message" required error={errs.message} htmlFor="em"><TextArea id="em" value={form.message} onChange={set('message')} maxLength={2000} invalid={!!errs.message} placeholder="What would you like to know?" /></Field>
                  <label className="flex items-start gap-2.5 text-[12.5px] text-[#475569] leading-snug mb-1">
                    <input type="checkbox" checked={form.consent} onChange={(e) => setForm((f) => ({ ...f, consent: e.target.checked }))} className="w-4 h-4 mt-0.5 accent-[#7C3AED]" />
                    I agree that {biz.business_name} may contact me about this enquiry.
                  </label>
                  {errs.consent && <p className="text-red-600 text-[11.5px] mb-2" role="alert">{errs.consent}</p>}
                  {formError && <Notice tone="red" className="mt-2">{formError}</Notice>}
                  <Button full loading={sending} onClick={submit} className="mt-3" Icon={Send}>Send enquiry</Button>
                </>
              )}
            </Sheet>
          </>
        )}
    </Page>
  );
}
