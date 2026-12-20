// src/pages/events/Events.js — upcoming published events.
import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, MapPin, CalendarDays, Ticket } from 'lucide-react';
import { goBack } from '../../lib/nav';
import { searchEvents } from '../../lib/marketApi';
import { COUNTRIES } from '../../utils/commerceUtils';
import { ticketState } from '../../utils/marketUtils';
import { Page, PageHeader, Card, TextInput, SelectInput, Button, Notice, EmptyState, SkeletonRows, Pill } from '../../components/commerce/ui';

const dayFmt = (iso) => new Date(iso).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' });
const timeFmt = (iso) => new Date(iso).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' });

export function fromPrice(types = []) {
  const live = types.filter((t) => ticketState(t) === 'on_sale');
  if (!live.length) return types.length ? { soldOut: true } : { none: true };
  const min = Math.min(...live.map((t) => Number(t.price)));
  return { min };
}

export default function Events() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [f, setF] = useState({ city: '', country: '', online: '' });
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const seq = useRef(0);
  const run = useCallback(async (p, append) => {
    const id = ++seq.current; append ? setMore(true) : setLoading(true); setError('');
    try { const r = await searchEvents({ q, ...f, page: p }); if (id !== seq.current) return; setRows((x) => (append ? [...x, ...r.rows] : r.rows)); setTotal(r.total); setPage(p); }
    catch (e) { if (id === seq.current) setError(e.message); }
    if (id === seq.current) { setLoading(false); setMore(false); }
  }, [q, f]);
  useEffect(() => { const t = setTimeout(() => run(0, false), 300); return () => clearTimeout(t); }, [run]);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  return (
    <Page>
      <PageHeader title="Events" subtitle="Find and book tickets" onBack={() => goBack(navigate, '/')}
        action={<div className="flex gap-3 items-center"><button onClick={() => navigate('/tickets')} aria-label="My tickets" className="text-[#CBD5E1] hover:text-white"><Ticket size={20} strokeWidth={1.75} /></button><button onClick={() => navigate('/business/events')} className="text-[#C4B5FD] text-[12.5px] font-bold">Host</button></div>} />
      <div className="px-4 pt-4">
        <div className="relative"><Search size={17} strokeWidth={1.75} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" /><TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search events" className="!pl-10" aria-label="Search events" maxLength={60} /></div>
        <div className="grid grid-cols-3 gap-2 mt-2.5">
          <SelectInput value={f.online} onChange={set('online')} aria-label="Format" className="!py-2.5 !text-[13px]"><option value="">All formats</option><option value="in_person">In person</option><option value="online">Online</option></SelectInput>
          <SelectInput value={f.country} onChange={set('country')} aria-label="Country" className="!py-2.5 !text-[13px]"><option value="">Any country</option>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</SelectInput>
          <TextInput value={f.city} onChange={set('city')} placeholder="City" aria-label="City" maxLength={60} className="!py-2.5 !text-[13px]" />
        </div>
        {error && <Notice tone="red" className="mt-3">{error}</Notice>}
        <div className="mt-4">{loading ? <SkeletonRows n={3} h="h-28" /> : rows.length === 0 && !error ? <EmptyState Icon={CalendarDays} title="No upcoming events" text="Check back soon, or try a different city." />
          : <div className="space-y-3">{rows.map((e) => { const p = fromPrice(e.event_ticket_types); return (
            <Card key={e.id} as="button" onClick={() => navigate(`/events/${e.id}`)} className="overflow-hidden">
              <div className="flex gap-3 p-3">
                <div className="w-16 flex-shrink-0 rounded-xl bg-[#7C3AED]/10 text-center py-2"><p className="text-[#6D28D9] font-black text-[20px] leading-none">{new Date(e.starts_at).getDate()}</p><p className="text-[#6D28D9] text-[11px] font-bold uppercase mt-1">{new Date(e.starts_at).toLocaleDateString('en-KE', { month: 'short' })}</p></div>
                <div className="min-w-0 flex-1 text-left"><p className="text-[#111827] font-bold text-[14.5px] leading-snug line-clamp-2">{e.title}</p>
                  <p className="text-[#64748B] text-[12px] mt-1 flex items-center gap-1 truncate"><MapPin size={12} strokeWidth={1.75} />{e.is_online ? 'Online event' : [e.venue_name, e.city].filter(Boolean).join(', ')}</p>
                  <p className="text-[#94A3B8] text-[11.5px] mt-0.5">{dayFmt(e.starts_at)} · {timeFmt(e.starts_at)}</p>
                  <div className="mt-1.5">{p.soldOut ? <Pill tone="red">Sold out</Pill> : p.none ? null : <span className="text-[#6D28D9] font-black text-[13.5px]">{p.min === 0 ? 'Free' : `From KES ${p.min.toLocaleString('en-KE')}`}</span>}</div></div>
                {e.cover_url && <img src={e.cover_url} alt="" loading="lazy" className="w-20 h-20 rounded-xl object-cover flex-shrink-0" />}
              </div></Card>); })}
            {rows.length < total && <Button variant="outline" full loading={more} onClick={() => run(page + 1, true)}>Show more</Button>}</div>}</div>
      </div>
    </Page>
  );
}
