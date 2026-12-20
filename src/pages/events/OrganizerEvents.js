// src/pages/events/OrganizerEvents.js — events you organise.
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Plus, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { listMyEvents } from '../../lib/marketApi';
import { formatDate, formatMoney } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, StatusBadge, Notice, Button, EmptyState, SkeletonRows } from '../../components/commerce/ui';

export default function OrganizerEvents() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { if (user?.id) listMyEvents(user.id).then(setRows).catch((e) => { setError(e.message); setRows([]); }); }, [user?.id]);
  return (
    <Page>
      <PageHeader title="My events" subtitle="Publish events and sell tickets" onBack={() => goBack(navigate, '/business')} action={<Button size="sm" Icon={Plus} onClick={() => navigate('/business/events/new')}>New</Button>} />
      <div className="px-4 pt-4">
        {error && <Notice tone="red" className="mb-3">{error}</Notice>}
        {rows === null ? <SkeletonRows n={3} /> : rows.length === 0 ? <EmptyState Icon={CalendarDays} title="No events yet" text="Create an event, add ticket types and start selling." action={<Button Icon={Plus} onClick={() => navigate('/business/events/new')}>Create event</Button>} />
          : <div className="space-y-2.5">{rows.map((e) => {
            const sold = (e.event_ticket_types || []).reduce((n, t) => n + Number(t.quantity_sold || 0), 0);
            const cap = (e.event_ticket_types || []).reduce((n, t) => n + Number(t.quantity_total || 0), 0);
            const gross = (e.event_ticket_types || []).reduce((n, t) => n + Number(t.quantity_sold || 0) * Number(t.price || 0), 0);
            return (<Card key={e.id} as="button" onClick={() => navigate(`/business/events/${e.id}`)} className="p-3.5 flex items-center gap-3">
              <div className="min-w-0 flex-1 text-left"><div className="flex items-start justify-between gap-2"><p className="text-[#111827] font-bold text-[14.5px] truncate">{e.title}</p><StatusBadge status={e.status} /></div>
                <p className="text-[#64748B] text-[12px] mt-0.5">{formatDate(e.starts_at, true)}</p>
                <p className="text-[#94A3B8] text-[11.5px] mt-1">{sold}/{cap} tickets sold · {formatMoney(gross)}</p></div>
              <ChevronRight size={18} strokeWidth={1.75} className="text-[#94A3B8] flex-shrink-0" /></Card>); })}</div>}
      </div>
    </Page>
  );
}
