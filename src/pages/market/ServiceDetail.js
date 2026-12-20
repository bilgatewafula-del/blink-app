// src/pages/market/ServiceDetail.js — a service listing, with ordering (server-priced) or a quote request.
import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MapPin, BadgeCheck, ShieldCheck, Briefcase, Send } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { getService, createServiceOrder } from '../../lib/marketApi';
import { createLead } from '../../lib/commerceApi';
import { formatMoney, normalizePhone, isEmail } from '../../utils/commerceUtils';
import { DELIVERY_MODES, priceLabel } from '../../utils/marketUtils';
import { Page, PageHeader, Card, Field, TextInput, TextArea, Button, Notice, Sheet, SkeletonRows, EmptyState, BusinessAvatar } from '../../components/commerce/ui';
import CommercePayFlow from '../../components/commerce/CommercePayFlow';

export default function ServiceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [s, setS] = useState(undefined);
  const [img, setImg] = useState(0);
  const [sheet, setSheet] = useState(null);                 // 'order' | 'quote' | 'pay'
  const [qty, setQty] = useState(1);
  const [text, setText] = useState('');
  const [contact, setContact] = useState({ phone: '', email: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [intent, setIntent] = useState(null);
  const [sent, setSent] = useState(false);

  useEffect(() => { getService(id).then(setS).catch((e) => { setError(e.message); setS(null); }); }, [id]);

  const own = s && user && s.owner_user_id === user.id;
  const quote = s?.pricing_model === 'quote' || s?.price == null;
  const estimate = !quote ? Number(s.price) * qty : null;

  const order = async () => {
    setBusy(true); setError('');
    try { const r = await createServiceOrder({ listingId: s.id, quantity: qty, description: text }); setIntent({ id: r.intent_id, orderId: r.order_id }); setSheet('pay'); }
    catch (e) { setError(e.message); }
    setBusy(false);
  };

  const sendQuote = async () => {
    if (text.trim().length < 10) { setError('Describe what you need (at least 10 characters).'); return; }
    if (!contact.phone && !contact.email) { setError('Add a phone number or email so the seller can reply.'); return; }
    if ((contact.phone && !normalizePhone(contact.phone)) || (contact.email && !isEmail(contact.email))) { setError('Check your contact details.'); return; }
    setBusy(true); setError('');
    try { await createLead({ businessId: s.business_id, userId: user.id, phone: contact.phone, email: contact.email, message: `Quote request: ${s.title}\n\n${text}`, consent: true, source: 'marketplace' }); setSent(true); }
    catch (e) { setError(e.message); }
    setBusy(false);
  };

  const close = () => { setSheet(null); setError(''); setSent(false); };

  return (
    <Page>
      <PageHeader title="Service" onBack={() => goBack(navigate, '/services')} />
      {s === undefined ? <div className="px-4 pt-4"><SkeletonRows n={3} h="h-40" /></div> : !s ? (
        <div className="px-4 pt-4"><EmptyState Icon={Briefcase} title="Service not found" text={error || 'This service is no longer available.'} action={<Button variant="outline" onClick={() => navigate('/services')}>Browse services</Button>} /></div>
      ) : (
        <div className="px-4 pt-4">
          {s.media_urls?.length > 0 && (
            <div>
              <img src={s.media_urls[img]} alt={s.title} className="w-full aspect-[4/3] object-cover rounded-2xl bg-[#F1F5F9]" />
              {s.media_urls.length > 1 && <div className="flex gap-2 mt-2 overflow-x-auto scrollbar-none">{s.media_urls.map((u, i) => (
                <button key={u} onClick={() => setImg(i)} aria-label={`Image ${i + 1}`} className={`w-16 h-16 rounded-lg overflow-hidden flex-shrink-0 border-2 ${i === img ? 'border-[#7C3AED]' : 'border-transparent'}`}><img src={u} alt="" className="w-full h-full object-cover" /></button>))}</div>}
            </div>
          )}
          <Card className="p-4 mt-3">
            <h2 className="text-[#111827] font-black text-[19px] leading-tight">{s.title}</h2>
            <p className="text-[#6D28D9] font-black text-[20px] mt-2">{priceLabel(s)}</p>
            <p className="text-[#64748B] text-[12.5px] mt-2 flex items-center gap-1.5"><MapPin size={13} strokeWidth={1.75} />{[s.city, DELIVERY_MODES[s.delivery_mode]].filter(Boolean).join(' · ')}</p>
            <p className="text-[#111827] text-[14px] leading-relaxed mt-3 whitespace-pre-line break-words">{s.description}</p>
          </Card>
          {s.business_profiles && (
            <Card as="button" onClick={() => navigate(`/directory/${s.business_profiles.slug}`)} className="p-3.5 mt-3 flex items-center gap-3">
              <BusinessAvatar business={s.business_profiles} size={44} />
              <div className="min-w-0 flex-1"><p className="text-[#64748B] text-[11px] font-semibold uppercase tracking-wide">Offered by</p>
                <p className="text-[#111827] font-bold text-[14px] truncate flex items-center gap-1">{s.business_profiles.business_name}{s.business_profiles.verification_status === 'verified' && <BadgeCheck size={14} strokeWidth={1.75} className="text-[#7C3AED]" />}</p></div>
            </Card>
          )}
          <Notice tone="blue" className="mt-3"><span className="flex items-start gap-1.5"><ShieldCheck size={14} className="mt-0.5 flex-shrink-0" />Pay securely with M-Pesa. The seller starts only after your payment is verified, and you confirm completion before they are paid.</span></Notice>
          {own ? <Notice tone="blue" className="mt-3">This is your listing.</Notice>
            : <Button full className="mt-3" Icon={quote ? Send : undefined} onClick={() => { setSheet(quote ? 'quote' : 'order'); setError(''); }}>{quote ? 'Request a quote' : 'Order this service'}</Button>}
        </div>
      )}

      <Sheet open={sheet === 'order'} onClose={close} title="Place your order">
        {s && <>
          <Field label="Quantity" htmlFor="oq"><div className="flex items-center gap-3">
            <Button size="sm" variant="outline" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Decrease">−</Button><span className="font-black text-[18px] w-8 text-center tabular-nums">{qty}</span>
            <Button size="sm" variant="outline" onClick={() => setQty((q) => Math.min(99, q + 1))} aria-label="Increase">+</Button></div></Field>
          <Field label="What do you need?" htmlFor="od" hint="Share details the seller should know."><TextArea id="od" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} /></Field>
          {estimate != null && <div className="flex justify-between text-[14px] mb-3"><span className="text-[#64748B]">Estimated total</span><span className="font-black text-[#111827]">{formatMoney(estimate, s.currency)}</span></div>}
          <p className="text-[#94A3B8] text-[11.5px] mb-3">The final amount is confirmed by B-Link when the order is created.</p>
          {error && <Notice tone="red" className="mb-3">{error}</Notice>}
          <Button full loading={busy} onClick={order}>Continue to payment</Button>
        </>}
      </Sheet>
      <Sheet open={sheet === 'quote'} onClose={close} title="Request a quote">
        {sent ? <><Notice tone="green" className="mb-4">Your request was sent. The seller will reply using the details you gave.</Notice><Button full variant="outline" onClick={close}>Close</Button></> : <>
          <Field label="What do you need?" required htmlFor="qd"><TextArea id="qd" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} /></Field>
          <Field label="Phone" htmlFor="qp"><TextInput id="qp" type="tel" inputMode="tel" value={contact.phone} onChange={(e) => setContact((c) => ({ ...c, phone: e.target.value }))} /></Field>
          <Field label="Email" htmlFor="qe"><TextInput id="qe" type="email" inputMode="email" value={contact.email} onChange={(e) => setContact((c) => ({ ...c, email: e.target.value }))} /></Field>
          {error && <Notice tone="red" className="mb-3">{error}</Notice>}
          <Button full loading={busy} onClick={sendQuote} Icon={Send}>Send request</Button></>}
      </Sheet>
      <Sheet open={sheet === 'pay'} onClose={() => { close(); if (intent) navigate(`/orders/${intent.orderId}`); }} title="Pay for your order">
        {intent && <CommercePayFlow intentId={intent.id} title={s?.title} onClose={() => { close(); navigate(`/orders/${intent.orderId}`); }} onPaid={() => {}} />}
      </Sheet>
    </Page>
  );
}
