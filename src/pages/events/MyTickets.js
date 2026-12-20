// src/pages/events/MyTickets.js — tickets you hold, each with a signed QR code for entry.
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Ticket, MapPin, RefreshCw, Sun } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { listMyTickets, getTicketCode } from '../../lib/marketApi';
import { formatDate } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, StatusBadge, Notice, Button, Sheet, EmptyState, SkeletonRows, Tabs } from '../../components/commerce/ui';
import QrImage from '../../components/commerce/QrImage';

function TicketSheet({ ticket, onClose }) {
  const [code, setCode] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { setCode(null); setError(''); getTicketCode(ticket.id).then((r) => setCode(r?.code || null)).catch((e) => setError(e.message)); }, [ticket.id]);
  useEffect(() => { load(); }, [load]);
  const ev = ticket.event_ticket_orders?.platform_events;
  const usable = ticket.status === 'valid';
  return (
    <Sheet open onClose={onClose} title={ev?.title || 'Ticket'}>
      <div className="text-center">
        {usable ? (code ? <QrImage text={code} size={232} label="Ticket QR code" /> : error ? <Notice tone="red" className="text-left">{error}</Notice> : <div className="py-16 flex justify-center"><div className="w-8 h-8 border-[3px] border-[#7C3AED]/25 border-t-[#7C3AED] rounded-full animate-spin" /></div>)
          : <Notice tone={ticket.status === 'used' ? 'blue' : 'red'} className="text-left">{ticket.status === 'used' ? `Checked in ${formatDate(ticket.used_at, true)}.` : 'This ticket is no longer valid.'}</Notice>}
        <p className="text-[#111827] font-bold text-[15px] mt-4">{ticket.event_ticket_types?.name}</p>
        {ticket.attendee_name && <p className="text-[#64748B] text-[13px]">{ticket.attendee_name}</p>}
        {ev && <p className="text-[#94A3B8] text-[12px] mt-1">{formatDate(ev.starts_at, true)}{ev.venue_name ? ` · ${ev.venue_name}` : ''}</p>}
        {usable && <p className="text-[#64748B] text-[11.5px] mt-3 flex items-center justify-center gap-1.5"><Sun size={13} strokeWidth={1.75} /> Raise your screen brightness before scanning. Keep this code private.</p>}
        {usable && <Button variant="ghost" size="sm" Icon={RefreshCw} className="mt-2" onClick={load}>Reload code</Button>}
      </div>
    </Sheet>
  );
}

export default function MyTickets() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [rows, setRows] = useState(null);
  const [tab, setTab] = useState('upcoming');
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);
  useEffect(() => { if (user?.id) listMyTickets(user.id).then(setRows).catch((e) => { setError(e.message); setRows([]); }); }, [user?.id]);
  const now = Date.now();
  const list = (rows || []).filter((t) => { const end = new Date(t.event_ticket_orders?.platform_events?.ends_at || 0).getTime(); return tab === 'upcoming' ? end >= now : end < now; });
  return (
    <Page>
      <PageHeader title="My tickets" onBack={() => goBack(navigate, '/events')} />
      <div className="px-4 pt-4">
        <Tabs tabs={[['upcoming', 'Upcoming'], ['past', 'Past']]} value={tab} onChange={setTab} />
        {error && <Notice tone="red" className="mt-3">{error}</Notice>}
        <div className="mt-3">{rows === null ? <SkeletonRows n={3} h="h-24" /> : list.length === 0 ? <EmptyState Icon={Ticket} title={tab === 'upcoming' ? 'No upcoming tickets' : 'No past tickets'} text="Tickets you buy appear here once payment is verified." action={tab === 'upcoming' && <Button onClick={() => navigate('/events')}>Browse events</Button>} />
          : <div className="space-y-2.5">{list.map((t) => { const ev = t.event_ticket_orders?.platform_events; return (
            <Card key={t.id} as="button" onClick={() => setOpen(t)} className="p-3.5 flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-[#7C3AED]/10 flex items-center justify-center flex-shrink-0"><Ticket size={20} strokeWidth={1.75} className="text-[#6D28D9]" /></div>
              <div className="min-w-0 flex-1 text-left"><p className="text-[#111827] font-bold text-[14px] truncate">{ev?.title}</p><p className="text-[#64748B] text-[12px] truncate">{t.event_ticket_types?.name}{t.attendee_name ? ` · ${t.attendee_name}` : ''}</p>
                <p className="text-[#94A3B8] text-[11.5px] flex items-center gap-1 truncate"><MapPin size={11} strokeWidth={1.75} />{formatDate(ev?.starts_at)}{ev?.city ? ` · ${ev.city}` : ''}</p></div>
              <StatusBadge status={t.status} /></Card>); })}</div>}</div>
      </div>
      {open && <TicketSheet ticket={open} onClose={() => setOpen(null)} />}
    </Page>
  );
}
