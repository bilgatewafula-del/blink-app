// src/pages/events/EventDetail.js — event page and ticket purchase (inventory is reserved atomically on the server).
import { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MapPin, CalendarDays, Globe, BadgeCheck, Ticket, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { getEvent, createTicketOrder } from '../../lib/marketApi';
import { formatMoney, formatDate } from '../../utils/commerceUtils';
import { ticketState, ticketsLeft, buildTicketItems, estimateTicketTotal, MAX_TICKETS_PER_ORDER } from '../../utils/marketUtils';
import { Page, PageHeader, Card, Field, TextInput, Button, Notice, Pill, Sheet, SkeletonRows, EmptyState } from '../../components/commerce/ui';
import CommercePayFlow from '../../components/commerce/CommercePayFlow';

const STATE_LABEL = { sold_out: ['Sold out', 'red'], not_started: ['Not on sale yet', 'amber'], ended: ['Sales ended', 'slate'], paused: ['Unavailable', 'slate'] };
const newKey = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `k${Date.now()}${Math.random().toString(36).slice(2)}`);

export default function EventDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const [ev, setEv] = useState(undefined);
  const [qty, setQty] = useState({});
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pay, setPay] = useState(null);
  const keys = useRef(new Map());

  useEffect(() => { getEvent(id).then(setEv).catch((e) => { setError(e.message); setEv(null); }); }, [id]);
  useEffect(() => { if (profile?.display_name) setName((n) => n || profile.display_name); }, [profile?.display_name]);

  const types = useMemo(() => [...(ev?.event_ticket_types || [])].sort((a, b) => Number(a.price) - Number(b.price)), [ev]);
  const { items, count } = buildTicketItems(qty, types);
  const estimate = estimateTicketTotal(Object.fromEntries(items.map((i) => [i.ticket_type_id, i.quantity])), types);
  const own = ev && user && ev.organizer_user_id === user.id;
  const ended = ev && new Date(ev.ends_at) < new Date();

  const step = (t, d) => setQty((q) => ({ ...q, [t.id]: Math.max(0, Math.min(ticketsLeft(t), MAX_TICKETS_PER_ORDER, Number(q[t.id] || 0) + d)) }));

  const buy = async () => {
    if (!count) { setError('Choose at least one ticket.'); return; }
    setBusy(true); setError('');
    const sig = JSON.stringify([ev.id, items]);                     // same selection → same idempotency key (no duplicate orders on retry)
    if (!keys.current.has(sig)) keys.current.set(sig, newKey());
    try {
      const r = await createTicketOrder({ eventId: ev.id, items, attendeeName: name, key: keys.current.get(sig) });
      if (!r.intent_id || Number(r.amount) === 0) { navigate('/tickets'); return; }       // free tickets are issued immediately by the server
      setPay({ intentId: r.intent_id });
    } catch (e) { setError(e.message); }
    setBusy(false);
  };

  return (
    <Page>
      <PageHeader title="Event" onBack={() => goBack(navigate, '/events')} />
      {ev === undefined ? <div className="px-4 pt-4"><SkeletonRows n={3} h="h-40" /></div> : !ev ? <div className="px-4 pt-4"><EmptyState Icon={CalendarDays} title="Event not found" text={error || 'This event is not available.'} action={<Button variant="outline" onClick={() => navigate('/events')}>Browse events</Button>} /></div> : (<>
        {ev.cover_url ? <img src={ev.cover_url} alt="" className="w-full max-h-[260px] object-cover" /> : <div className="h-28 bg-gradient-to-br from-[#11152E] to-[#4C1D95]" />}
        <div className="px-4 pt-4">
          <Card className="p-4">
            <h2 className="text-[#111827] font-black text-[20px] leading-tight">{ev.title}</h2>
            <p className="text-[#475569] text-[13.5px] mt-3 flex items-start gap-2"><CalendarDays size={16} strokeWidth={1.75} className="text-[#6D28D9] mt-0.5 flex-shrink-0" /><span>{formatDate(ev.starts_at, true)}<br /><span className="text-[#94A3B8]">until {formatDate(ev.ends_at, true)}</span></span></p>
            <p className="text-[#475569] text-[13.5px] mt-2.5 flex items-start gap-2">{ev.is_online ? <Globe size={16} strokeWidth={1.75} className="text-[#6D28D9] mt-0.5 flex-shrink-0" /> : <MapPin size={16} strokeWidth={1.75} className="text-[#6D28D9] mt-0.5 flex-shrink-0" />}<span>{ev.is_online ? 'Online event. The access link is shown on your ticket.' : [ev.venue_name, ev.venue_address, ev.city].filter(Boolean).join(', ')}</span></p>
            {ev.business_profiles && <p className="text-[#64748B] text-[12.5px] mt-3 flex items-center gap-1">Organised by <button onClick={() => navigate(`/directory/${ev.business_profiles.slug}`)} className="font-bold text-[#6D28D9]">{ev.business_profiles.business_name}</button>{ev.business_profiles.verification_status === 'verified' && <BadgeCheck size={14} strokeWidth={1.75} className="text-[#7C3AED]" />}</p>}
            {ev.description && <p className="text-[#111827] text-[14px] leading-relaxed mt-4 whitespace-pre-line break-words">{ev.description}</p>}
          </Card>

          <h3 className="text-[#64748B] text-[11px] font-bold uppercase tracking-wider px-1 mt-5 mb-2">Tickets</h3>
          {types.length === 0 ? <Notice tone="blue">Tickets are not on sale yet.</Notice> : (<div className="space-y-2.5">{types.map((t) => { const st = ticketState(t); const left = ticketsLeft(t); const q = Number(qty[t.id] || 0); return (
            <Card key={t.id} className="p-3.5"><div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><p className="text-[#111827] font-bold text-[14.5px]">{t.name}</p>{t.description && <p className="text-[#64748B] text-[12.5px] mt-0.5">{t.description}</p>}
                <p className="text-[#6D28D9] font-black text-[15px] mt-1.5">{Number(t.price) === 0 ? 'Free' : formatMoney(t.price, t.currency)}</p>
                {st === 'on_sale' && left <= 20 && <p className="text-amber-700 text-[11.5px] font-semibold mt-0.5">Only {left} left</p>}</div>
              {st === 'on_sale' && !own && !ended ? (
                <div className="flex items-center gap-2.5 flex-shrink-0"><Button size="sm" variant="outline" aria-label={`Remove ${t.name}`} disabled={!q} onClick={() => step(t, -1)}>−</Button><span className="w-6 text-center font-black tabular-nums">{q}</span><Button size="sm" variant="outline" aria-label={`Add ${t.name}`} disabled={q >= Math.min(left, MAX_TICKETS_PER_ORDER)} onClick={() => step(t, 1)}>+</Button></div>
              ) : <Pill tone={(STATE_LABEL[st] || ['', 'slate'])[1]}>{(STATE_LABEL[st] || ['Unavailable'])[0]}</Pill>}
            </div></Card>); })}</div>)}

          {own ? <Notice tone="blue" className="mt-4">You organise this event. Manage it from your Business Hub.</Notice> : count > 0 && (
            <Card className="p-4 mt-4">
              <Field label="Name on the tickets" htmlFor="an"><TextInput id="an" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" /></Field>
              <div className="flex items-center justify-between text-[14px] mb-1"><span className="text-[#64748B]">{count} {count === 1 ? 'ticket' : 'tickets'} (estimated)</span><span className="font-black text-[#111827]">{estimate === 0 ? 'Free' : formatMoney(estimate)}</span></div>
              <p className="text-[#94A3B8] text-[11.5px] mb-3">The exact total is confirmed when your order is created. Tickets are reserved for you while you pay.</p>
              {error && <Notice tone="red" className="mb-3">{error}</Notice>}
              <Button full loading={busy} Icon={Ticket} onClick={buy}>{estimate === 0 ? 'Get tickets' : 'Continue to payment'}</Button>
              <p className="text-[#94A3B8] text-[11px] text-center mt-3 flex items-center justify-center gap-1"><ShieldCheck size={12} strokeWidth={1.75} /> Tickets are issued only after payment is verified</p>
            </Card>)}
          {!own && error && count === 0 && <Notice tone="red" className="mt-3">{error}</Notice>}
        </div></>)}
      <Sheet open={!!pay} onClose={() => { setPay(null); navigate('/tickets'); }} title="Pay for your tickets">
        {pay && <CommercePayFlow intentId={pay.intentId} title={ev?.title} onClose={() => { setPay(null); navigate('/tickets'); }} onPaid={() => {}} />}
      </Sheet>
    </Page>
  );
}
