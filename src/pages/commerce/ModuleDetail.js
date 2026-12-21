// src/pages/commerce/ModuleDetail.js
// Detail + the module's payable action. Success is shown only after the server marks the payment intent
// `succeeded`; amounts come from the intent the RPC created.
import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams, Navigate } from 'react-router-dom';
import { Megaphone, Pencil, ShoppingCart, UserPlus, CalendarCheck, Sparkles, Trophy, MapPin, Clock, ExternalLink, Mail, Download, Info } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { MODULES, isFeatured, seatsLeft } from '../../lib/commerceModules';
import { getItem, buyDigitalProduct, joinPaidCommunity, bookWorkshop, fundCompetition, featureJob, featureClassified, requestDelivery } from '../../lib/commerceModulesApi';
import { formatDate, safeDestination } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, StatusBadge, Notice, Button, SkeletonRows, SelectInput, Field } from '../../components/commerce/ui';
import CheckoutSheet from '../../components/commerce/CheckoutSheet';
import PromoteSheet from '../../components/growth/PromoteSheet';
import { useAction } from '../../components/commerce/hooks';
import { priceLabel } from './common';

const PROMOTE_TYPE = { communities: 'community', 'digital-products': 'digital_product', workshops: 'workshop' };
const Row = ({ Icon, children }) => <p className="flex items-start gap-2 text-[#475569] text-[13px]"><Icon size={15} strokeWidth={1.75} className="mt-0.5 flex-shrink-0 text-[#6D28D9]" aria-hidden="true" />{children}</p>;

export default function ModuleDetail() {
  const { module: key, id } = useParams();
  const mod = MODULES[key];
  const navigate = useNavigate();
  const { user } = useAuth();
  const [item, setItem] = useState(undefined);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [pay, setPay] = useState(null);          // { intentId, title, orderId? }
  const [tier, setTier] = useState('');
  const [link, setLink] = useState(null);        // signed delivery link
  const [paidOrder, setPaidOrder] = useState(null);
  const [promote, setPromote] = useState(false);
  const [run, busy] = useAction();

  const load = useCallback(async () => {
    try { setItem(await getItem(key, id)); } catch (e) { setError(e.message); setItem(null); }
  }, [key, id]);
  useEffect(() => { if (mod) load(); }, [mod, load]);

  if (!mod) return <Navigate to="/commerce" replace />;
  const isOwner = !!item && item[mod.ownerCol] === user?.id;
  const live = !!item && mod.publicStatuses.includes(item.status);
  const left = key === 'workshops' ? seatsLeft(item) : null;

  const start = (fn, title) => run(async () => {
    setError(''); setMsg('');
    try { const r = await fn(); setPay({ intentId: r.intent_id, title, orderId: r.order_id }); }
    catch (e) { setError(e.message); }
  });

  const onPaid = () => {
    setMsg(({ 'digital-products': 'Payment confirmed. Your purchase is ready to download.', communities: 'Payment confirmed. Your membership is being activated.', workshops: 'Payment confirmed. Your booking is confirmed.', jobs: 'Payment confirmed. The promotion is being applied.', classifieds: 'Payment confirmed. The promotion is being applied.', competitions: 'Payment confirmed. The funding is being processed.' })[key] || 'Payment confirmed.');
    if (pay?.orderId && key === 'digital-products') setPaidOrder(pay.orderId);
    load();
  };

  const download = () => run(async () => {
    setError('');
    try { setLink(await requestDelivery(paidOrder)); } catch (e) { setError(e.message); }
  });

  const shell = (children) => (
    <Page>
      <PageHeader title={item?.title || mod.title} subtitle={mod.title} onBack={() => goBack(navigate, `/commerce/${key}`)}
        action={isOwner && item?.status === 'draft' ? <button onClick={() => navigate(`/commerce/${key}/${id}/edit`)} aria-label="Edit" className="text-[#CBD5E1] hover:text-white p-1"><Pencil size={19} strokeWidth={1.75} /></button> : null} />
      <div className="px-4 pt-4 pb-6">{children}</div>
    </Page>
  );

  if (item === undefined) return shell(<SkeletonRows n={3} h="h-28" />);
  if (!item) return shell(<Notice tone="red">{error || 'This item could not be found. It may be unpublished or removed.'}</Notice>);

  const cover = item.cover_url || item.image_urls?.[0];
  const apply = safeDestination(item.application_url);
  const price = priceLabel(key, item);

  return shell(
    <>
      {cover && <img src={cover} alt="" className="w-full max-h-[260px] object-cover rounded-2xl mb-4 bg-[#F1F5F9]" />}
      {error && <Notice tone="red" className="mb-3">{error}</Notice>}
      {msg && <Notice tone="green" className="mb-3">{msg}</Notice>}
      {isOwner && !live && <Notice tone="amber" className="mb-3"><span className="flex items-start gap-1.5"><Info size={14} className="mt-0.5 flex-shrink-0" />{item.status === 'draft' ? 'This is a draft. Edit it and submit it for review when you are ready.' : item.status === 'pending_review' ? 'In review. It will appear publicly once approved.' : `Status: ${item.status.replace(/_/g, ' ')}. It is not visible to others.`}</span></Notice>}

      <Card className="p-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-[#111827] font-extrabold text-[18px] leading-snug break-words">{item.title}</h2>
          {isOwner && <StatusBadge status={item.status} />}
        </div>
        {price && <p className="text-[#6D28D9] font-extrabold text-[17px] mt-1">{price}{key === 'communities' && item.billing_period && item.billing_period !== 'one_time' ? ` / ${item.billing_period === 'monthly' ? 'month' : 'year'}` : ''}</p>}
        {isFeatured(item) && <p className="text-amber-700 text-[12px] font-bold mt-1 flex items-center gap-1"><Sparkles size={13} />Featured until {formatDate(item.featured_until)}</p>}
        <div className="space-y-1.5 mt-3">
          {key === 'workshops' && <>
            <Row Icon={Clock}>{formatDate(item.starts_at, true)} – {formatDate(item.ends_at, true)} ({item.timezone})</Row>
            <Row Icon={MapPin}>{String(item.delivery_mode || '').replace('_', ' ')}{item.venue ? ` · ${item.venue}` : ''}</Row>
            {left !== null && <Row Icon={CalendarCheck}>{left > 0 ? `${left} seat${left === 1 ? '' : 's'} left` : 'Fully booked'}</Row>}
          </>}
          {key === 'jobs' && <Row Icon={MapPin}>{[item.location, item.is_remote ? 'Remote friendly' : null, String(item.opportunity_type || '').replace('_', ' ')].filter(Boolean).join(' · ')}</Row>}
          {key === 'jobs' && item.closes_at && <Row Icon={Clock}>Closes {formatDate(item.closes_at)}</Row>}
          {key === 'classifieds' && (item.city || item.condition) && <Row Icon={MapPin}>{[item.city, item.condition].filter(Boolean).join(' · ')}</Row>}
          {key === 'competitions' && <Row Icon={Clock}>{formatDate(item.starts_at, true)} – {formatDate(item.ends_at, true)}</Row>}
          {key === 'communities' && item.max_members && <Row Icon={UserPlus}>Up to {item.max_members} members</Row>}
        </div>
        <p className="text-[#111827] text-[14px] leading-relaxed mt-4 whitespace-pre-line break-words">{item.description}</p>
        {key === 'competitions' && item.prize_description && <p className="text-[#111827] text-[14px] mt-3 flex items-start gap-2"><Trophy size={16} className="text-amber-600 mt-0.5 flex-shrink-0" /><span><strong>Prize:</strong> {item.prize_description}</span></p>}
        {key === 'competitions' && item.rules && <div className="mt-3"><p className="text-[#64748B] text-[11px] font-bold uppercase tracking-wider mb-1">Rules</p><p className="text-[#475569] text-[13.5px] leading-relaxed whitespace-pre-line break-words">{item.rules}</p></div>}
      </Card>

      {/* viewer actions */}
      {live && !isOwner && (
        <div className="mt-4 space-y-2.5">
          {key === 'digital-products' && <Button full Icon={ShoppingCart} loading={busy} onClick={() => start(() => buyDigitalProduct(item.id), `Buy: ${item.title}`)}>Buy now</Button>}
          {key === 'communities' && <Button full Icon={UserPlus} loading={busy} onClick={() => start(() => joinPaidCommunity(item.id), `Join: ${item.title}`)}>Join community</Button>}
          {key === 'workshops' && <Button full Icon={CalendarCheck} loading={busy} disabled={left === 0} onClick={() => start(() => bookWorkshop(item.id), `Book: ${item.title}`)}>{left === 0 ? 'Fully booked' : 'Book a seat'}</Button>}
          {key === 'jobs' && (apply || item.application_email) && (
            <Card className="p-4 space-y-2">
              <p className="text-[#111827] font-bold text-[14px]">How to apply</p>
              {apply && <a href={apply.url} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-2 text-[#6D28D9] font-bold text-[13.5px] break-all"><ExternalLink size={15} />Apply online</a>}
              {item.application_email && <a href={`mailto:${item.application_email}`} className="flex items-center gap-2 text-[#6D28D9] font-bold text-[13.5px] break-all"><Mail size={15} />{item.application_email}</a>}
            </Card>
          )}
          {key === 'classifieds' && item.contact_value && <Card className="p-4"><p className="text-[#64748B] text-[11px] font-bold uppercase tracking-wider">Contact{item.contact_method ? ` · ${item.contact_method}` : ''}</p><p className="text-[#111827] font-bold text-[14.5px] mt-1 break-all">{item.contact_value}</p></Card>}
        </div>
      )}

      {/* delivery after a purchase made in this session */}
      {paidOrder && (
        <Card className="p-4 mt-4">
          <p className="text-[#111827] font-bold text-[14px]">Your download</p>
          <p className="text-[#64748B] text-[12.5px] mt-0.5">Links are short-lived. Request a new one any time from Purchases.</p>
          {link ? <a href={link.url} target="_blank" rel="noopener noreferrer" className="mt-3 flex items-center justify-center gap-2 bg-[#7C3AED] text-white font-bold rounded-xl py-3 text-[14px]"><Download size={16} />Open download{link.expiresIn ? ` (valid ${Math.round(link.expiresIn / 60)} min)` : ''}</a>
            : <Button full className="mt-3" Icon={Download} loading={busy} onClick={download}>Get download link</Button>}
        </Card>
      )}

      {/* owner actions */}
      {isOwner && live && (mod.tiers || mod.fundRpc) && (
        <Card className="p-4 mt-4">
          {mod.tiers && (
            <>
              <p className="text-[#111827] font-bold text-[14px] flex items-center gap-1.5"><Sparkles size={15} className="text-amber-600" />Promote this listing</p>
              <p className="text-[#64748B] text-[12.5px] mt-0.5 mb-3">The price is set by B-Link and shown at checkout. It is featured only after payment is confirmed.</p>
              <Field label="Promotion level" htmlFor="tier">
                <SelectInput id="tier" value={tier} onChange={(e) => setTier(e.target.value)}>
                  <option value="">Choose…</option>{mod.tiers.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </SelectInput>
              </Field>
              <Button full Icon={Sparkles} disabled={!tier} loading={busy} onClick={() => start(() => (key === 'jobs' ? featureJob : featureClassified)(item.id, tier), 'Promote listing')}>Continue to payment</Button>
            </>
          )}
          {mod.fundRpc && mod.fundStatuses.includes(item.status) && (
            <>
              <p className="text-[#111827] font-bold text-[14px]">Fund this competition</p>
              <p className="text-[#64748B] text-[12.5px] mt-0.5 mb-3">B-Link calculates the remaining budget and fee. You will see the exact amount before paying.</p>
              <Button full Icon={Trophy} loading={busy} onClick={() => start(() => fundCompetition(item.id), 'Fund competition')}>Fund competition</Button>
            </>
          )}
        </Card>
      )}
      {isOwner && live && PROMOTE_TYPE[key] && <Button full variant="outline" className="mt-4" Icon={Megaphone} onClick={() => setPromote(true)}>Promote this {mod.singular}</Button>}
      {isOwner && item.status === 'draft' && <Button full variant="outline" className="mt-4" Icon={Pencil} onClick={() => navigate(`/commerce/${key}/${id}/edit`)}>Edit draft</Button>}
      {key === 'competitions' && isOwner && !live && <p className="text-[#94A3B8] text-[12px] text-center mt-3">Funding opens once the competition is approved and open.</p>}

      <PromoteSheet target={promote ? { type: PROMOTE_TYPE[key], id: item.id, title: item.title } : null} onClose={() => setPromote(false)} />
      <CheckoutSheet intentId={pay?.intentId} title={pay?.title} onClose={() => setPay(null)} onPaid={onPaid} />
    </>
  );
}
