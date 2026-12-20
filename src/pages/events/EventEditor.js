// src/pages/events/EventEditor.js — organiser console for one event: details, ticket types, sales, attendees.
// Publication is an administrator decision; ticket counters are controlled by the server.
import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Send, ScanLine, Plus, Pencil, Trash2, XCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { getMyBusinesses } from '../../lib/commerceApi';
import { getMyEvent, saveEvent, setEventStatus, saveTicketType, deleteTicketType, eventSalesReport, listAttendees } from '../../lib/marketApi';
import { COUNTRIES, formatMoney, formatDate } from '../../utils/commerceUtils';
import { validateEvent, validateTicketType, ticketState, ticketsLeft } from '../../utils/marketUtils';
import { Page, PageHeader, Card, Field, TextInput, TextArea, SelectInput, Button, Notice, StatusBadge, StatCard, Tabs, Sheet, SkeletonRows, EmptyState, SectionTitle } from '../../components/commerce/ui';
import { ImageField } from '../../components/commerce/ImageField';

const toLocal = (iso) => { if (!iso) return ''; const d = new Date(iso); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const EMPTY = { organizer_business_id: '', title: '', description: '', cover_url: '', is_online: false, online_url: '', venue_name: '', venue_address: '', city: '', country_code: 'KE', starts_at: '', ends_at: '' };
const EMPTY_T = { name: '', description: '', price: '', quantity_total: '', sales_start: '', sales_end: '', status: 'active' };

export default function EventEditor() {
  const { id } = useParams();
  const isNew = id === 'new';
  const navigate = useNavigate();
  const { user } = useAuth();
  const [biz, setBiz] = useState([]);
  const [ev, setEv] = useState(null);
  const [v, setV] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [tab, setTab] = useState('details');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [tsheet, setTsheet] = useState(null);       // { id?, values }
  const [terrors, setTerrors] = useState({});
  const [report, setReport] = useState(null);
  const [att, setAtt] = useState(null);
  const [filter, setFilter] = useState('');

  const hydrate = (e) => setV({ ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, e[k] ?? EMPTY[k]])), starts_at: toLocal(e.starts_at), ends_at: toLocal(e.ends_at) });
  const reload = useCallback(async () => { const e = await getMyEvent(id); if (!e || e.organizer_user_id !== user.id) throw new Error('Event not found.'); setEv(e); return e; }, [id, user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    (async () => {
      try {
        setBiz(await getMyBusinesses(user.id));
        if (!isNew) { const e = await reload(); hydrate(e); }
      } catch (e) { setError(e.message); }
      setLoading(false);
    })();
  }, [isNew, user?.id, reload]);

  const status = ev?.status || 'draft';
  const types = ev?.event_ticket_types || [];
  const soldAny = types.some((t) => Number(t.quantity_sold) > 0);
  const detailsEditable = isNew || ['draft', 'pending_review'].includes(status) || (status === 'published' && !soldAny);
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e }));
  const run = (label, fn) => async () => { setBusy(label); setError(''); setInfo(''); try { await fn(); } catch (e) { setError(e.message); } setBusy(''); };

  useEffect(() => {
    if (!ev) return;
    if (tab === 'sales') eventSalesReport(ev.id, types).then(setReport).catch((e) => setError(e.message));
    if (tab === 'attendees') listAttendees(ev.id).then(setAtt).catch((e) => setError(e.message));
  }, [tab, ev?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const persist = async () => {
    const r = validateEvent({ ...v, _existing: !!ev }); setErrors(r.errors);
    if (!r.ok) throw new Error('Please fix the highlighted fields.');
    const saved = await saveEvent(v, user.id, ev ? { id: ev.id, status: ev.status } : undefined);
    const full = await getMyEvent(saved.id); setEv(full); hydrate(full); return full;
  };
  const save = run('save', async () => { const was = isNew; const s = await persist(); setInfo(s.status === 'pending_review' && !was ? 'Saved. Changes will be reviewed before the event is public again.' : 'Draft saved.'); if (was) navigate(`/business/events/${s.id}`, { replace: true }); });
  const submit = run('submit', async () => {
    const s = await persist();
    if (!(s.event_ticket_types || []).length) throw new Error('Add at least one ticket type before submitting.');
    const sent = await setEventStatus(s.id, 'pending_review'); setEv({ ...s, ...sent }); setInfo('Submitted for review.');
    if (isNew) navigate(`/business/events/${s.id}`, { replace: true });
  });
  const withdraw = run('withdraw', async () => { const s = await setEventStatus(ev.id, 'draft'); setEv((e) => ({ ...e, ...s })); setInfo('Moved back to draft.'); });
  const cancel = run('cancel', async () => {
    if (!window.confirm(soldAny ? 'Cancel this event? Ticket holders will be refunded by B-Link.' : 'Cancel this event?')) return;
    const s = await setEventStatus(ev.id, 'cancelled'); setEv((e) => ({ ...e, ...s })); setInfo('Event cancelled.');
  });

  const openType = (t) => { setTerrors({}); setError(''); setTsheet(t ? { id: t.id, sold: t.quantity_sold, values: { ...EMPTY_T, ...t, price: String(t.price), quantity_total: String(t.quantity_total), sales_start: toLocal(t.sales_start), sales_end: toLocal(t.sales_end) } } : { values: EMPTY_T }); };
  const saveType = run('type', async () => {
    const vals = { ...tsheet.values, quantity_sold: tsheet.sold }; const r = validateTicketType(vals); setTerrors(r.errors);
    if (!r.ok) throw new Error('Please fix the highlighted fields.');
    if (!ev) throw new Error('Save the event first.');
    await saveTicketType(ev.id, vals, tsheet.id); await reload(); setTsheet(null);
  });
  const toggleType = (t) => run('toggle', async () => { await saveTicketType(ev.id, { ...t, price: String(t.price), quantity_total: String(t.quantity_total), status: t.status === 'paused' ? 'active' : 'paused' }, t.id); await reload(); })();
  const removeType = (t) => { if (window.confirm(`Delete “${t.name}”?`)) run('del', async () => { await deleteTicketType(t.id); await reload(); })(); };

  const live = status === 'published';
  const filtered = (att || []).filter((a) => !filter || (a.attendee_name || '').toLowerCase().includes(filter.toLowerCase()));

  return (
    <Page>
      <PageHeader title={isNew ? 'New event' : ev?.title || 'Event'} onBack={() => goBack(navigate, '/business/events')} action={ev && <StatusBadge status={status} />} />
      <div className="px-4 pt-4">
        {loading ? <SkeletonRows n={3} h="h-32" /> : (<>
          {error && !tsheet && <Notice tone="red" className="mb-3">{error}</Notice>}{info && <Notice tone="green" className="mb-3">{info}</Notice>}
          {ev && <div className="mb-3"><Tabs tabs={[['details', 'Details'], ['tickets', 'Tickets'], ['sales', 'Sales'], ['attendees', 'Attendees']]} value={tab} onChange={setTab} /></div>}
          {status === 'pending_review' && <Notice tone="amber" className="mb-3">Under review. Your event goes public once approved.</Notice>}
          {status === 'rejected' && <Notice tone="red" className="mb-3">This event was not approved. Update it and resubmit.</Notice>}
          {live && <Notice tone="green" className="mb-3 flex">Your event is live.</Notice>}
          {live && soldAny && tab === 'details' && <Notice tone="blue" className="mb-3">Details are locked while tickets are sold. Contact support if something must change.</Notice>}

          {tab === 'details' && (<>
            <Card className="p-4">
              <Field label="Event title" required error={errors.title} htmlFor="et"><TextInput id="et" value={v.title} onChange={set('title')} maxLength={180} disabled={!detailsEditable} invalid={!!errors.title} /></Field>
              <Field label="Organiser business" htmlFor="eb"><SelectInput id="eb" value={v.organizer_business_id} onChange={set('organizer_business_id')} disabled={!detailsEditable}><option value="">Personal event</option>{biz.map((b) => <option key={b.id} value={b.id}>{b.business_name}</option>)}</SelectInput></Field>
              <Field label="About the event" htmlFor="ed"><TextArea id="ed" rows={5} value={v.description} onChange={set('description')} maxLength={5000} disabled={!detailsEditable} /></Field>
              <ImageField label="Cover image" value={v.cover_url} onChange={set('cover_url')} disabled={!detailsEditable} ratio="16/9" />
            </Card>
            <Card className="p-4 mt-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Starts" required error={errors.starts_at} htmlFor="es"><TextInput id="es" type="datetime-local" value={v.starts_at} onChange={set('starts_at')} disabled={!detailsEditable} invalid={!!errors.starts_at} /></Field>
                <Field label="Ends" required error={errors.ends_at} htmlFor="ee"><TextInput id="ee" type="datetime-local" value={v.ends_at} onChange={set('ends_at')} disabled={!detailsEditable} invalid={!!errors.ends_at} /></Field>
              </div>
              <label className="flex items-center gap-2.5 text-[13.5px] font-semibold text-[#111827] mb-4"><input type="checkbox" checked={v.is_online} onChange={set('is_online')} disabled={!detailsEditable} className="w-4 h-4 accent-[#7C3AED]" /> This is an online event</label>
              {v.is_online ? <Field label="Access link" required error={errors.online_url} hint="Shown only to ticket holders." htmlFor="eu"><TextInput id="eu" type="url" placeholder="https://" value={v.online_url} onChange={set('online_url')} disabled={!detailsEditable} invalid={!!errors.online_url} /></Field> : (<>
                <Field label="Venue" required error={errors.venue_name} htmlFor="ev"><TextInput id="ev" value={v.venue_name} onChange={set('venue_name')} maxLength={160} disabled={!detailsEditable} invalid={!!errors.venue_name} /></Field>
                <Field label="Address" htmlFor="ea"><TextInput id="ea" value={v.venue_address} onChange={set('venue_address')} maxLength={240} disabled={!detailsEditable} /></Field>
                <div className="grid grid-cols-2 gap-3"><Field label="City" required error={errors.city} htmlFor="ec"><TextInput id="ec" value={v.city} onChange={set('city')} maxLength={80} disabled={!detailsEditable} invalid={!!errors.city} /></Field>
                  <Field label="Country" htmlFor="eco"><SelectInput id="eco" value={v.country_code} onChange={set('country_code')} disabled={!detailsEditable}>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</SelectInput></Field></div></>)}
            </Card>
            <div className="mt-4 space-y-2">
              {detailsEditable && (<>{(isNew || status === 'draft') && <Button full Icon={Send} loading={busy === 'submit'} onClick={submit}>Submit for review</Button>}
                <Button full variant={isNew || status === 'draft' ? 'outline' : 'primary'} loading={busy === 'save'} onClick={save}>{isNew || status === 'draft' ? 'Save draft' : 'Save changes'}</Button></>)}
              {status === 'pending_review' && <Button full variant="outline" loading={busy === 'withdraw'} onClick={withdraw}>Withdraw from review</Button>}
              {live && <Button full Icon={ScanLine} onClick={() => navigate(`/business/events/${ev.id}/scan`)}>Open ticket scanner</Button>}
              {ev && !['cancelled', 'completed'].includes(status) && <Button full variant="ghost" Icon={XCircle} loading={busy === 'cancel'} className="!text-red-600" onClick={cancel}>Cancel event</Button>}
            </div></>)}

          {tab === 'tickets' && (<>
            <Button full Icon={Plus} variant="secondary" onClick={() => openType(null)}>Add ticket type</Button>
            <div className="mt-3 space-y-2.5">{types.length === 0 ? <EmptyState title="No ticket types yet" text="Add at least one ticket type, such as Regular or VIP." /> : types.map((t) => { const st = ticketState(t); return (
              <Card key={t.id} className="p-3.5"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-[#111827] font-bold text-[14.5px]">{t.name}</p><p className="text-[#6D28D9] font-black text-[14px]">{Number(t.price) === 0 ? 'Free' : formatMoney(t.price, t.currency)}</p>
                <p className="text-[#64748B] text-[12px] mt-0.5">{t.quantity_sold}/{t.quantity_total} sold · {ticketsLeft(t)} left</p></div><StatusBadge status={st === 'on_sale' ? 'active' : st === 'sold_out' ? 'sold_out' : t.status} label={st === 'on_sale' ? 'On sale' : undefined} /></div>
                <div className="flex gap-2 mt-3"><Button size="sm" variant="outline" Icon={Pencil} onClick={() => openType(t)}>Edit</Button>
                  {t.status !== 'sold_out' && <Button size="sm" variant="ghost" onClick={() => toggleType(t)}>{t.status === 'paused' ? 'Resume sales' : 'Pause sales'}</Button>}
                  {Number(t.quantity_sold) === 0 && <Button size="sm" variant="ghost" Icon={Trash2} className="!text-red-600" onClick={() => removeType(t)}>Delete</Button>}</div></Card>); })}</div>
            <p className="text-[#94A3B8] text-[12px] mt-3">Tickets sold are counted by the server, so inventory can never be oversold.</p></>)}

          {tab === 'sales' && (!report ? <SkeletonRows n={2} h="h-24" /> : (<>
            <div className="grid grid-cols-2 gap-3"><StatCard label="Tickets sold" value={report.sold ?? 0} /><StatCard label="Checked in" value={report.checked_in ?? 0} />
              <StatCard label="Gross sales" value={formatMoney(report.gross ?? 0)} /><StatCard label="B-Link fee" value={formatMoney(report.platform_fee ?? 0)} /></div>
            {report.net != null && <Card className="p-4 mt-3 flex items-center justify-between"><span className="text-[#64748B] text-[13px]">Net to you</span><span className="font-black text-[#6D28D9] text-[17px]">{formatMoney(report.net)}</span></Card>}
            {report.fallback && <Notice tone="blue" className="mt-3">Figures are calculated from your orders. Detailed reporting appears once the server report is enabled.</Notice>}
            <SectionTitle>By ticket type</SectionTitle><div className="space-y-2">{types.map((t) => <Card key={t.id} className="p-3.5 flex justify-between"><span className="font-semibold text-[13.5px]">{t.name}</span><span className="text-[#64748B] text-[13px]">{t.quantity_sold}/{t.quantity_total}</span></Card>)}</div></>))}

          {tab === 'attendees' && (!att ? <SkeletonRows n={3} h="h-14" /> : (<>
            <TextInput value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search attendees" aria-label="Search attendees" />
            <div className="mt-3 space-y-2">{filtered.length === 0 ? <EmptyState title="No attendees" text="Paid tickets appear here." /> : filtered.map((a) => (
              <Card key={a.id} className="p-3 flex items-center justify-between gap-3"><div className="min-w-0"><p className="text-[#111827] font-bold text-[13.5px] truncate">{a.attendee_name || 'Attendee'}</p><p className="text-[#94A3B8] text-[11.5px]">{a.event_ticket_types?.name}{a.used_at ? ` · in ${formatDate(a.used_at, true)}` : ''}</p></div><StatusBadge status={a.status} /></Card>))}</div></>))}
        </>)}
      </div>

      <Sheet open={!!tsheet} onClose={() => setTsheet(null)} title={tsheet?.id ? 'Edit ticket type' : 'New ticket type'}>
        {tsheet && (() => { const tv = tsheet.values; const s = (k) => (e) => setTsheet((x) => ({ ...x, values: { ...x.values, [k]: e.target.value } })); return (<>
          <Field label="Name" required error={terrors.name} htmlFor="tn"><TextInput id="tn" value={tv.name} onChange={s('name')} maxLength={80} invalid={!!terrors.name} placeholder="Regular" /></Field>
          <Field label="Description" htmlFor="td"><TextInput id="td" value={tv.description || ''} onChange={s('description')} maxLength={200} /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Price (KES)" required error={terrors.price} hint="0 for free" htmlFor="tp"><TextInput id="tp" inputMode="numeric" value={tv.price} onChange={s('price')} invalid={!!terrors.price} /></Field>
            <Field label="Quantity" required error={terrors.quantity_total} htmlFor="tq"><TextInput id="tq" inputMode="numeric" value={tv.quantity_total} onChange={s('quantity_total')} invalid={!!terrors.quantity_total} /></Field>
            <Field label="Sales start" htmlFor="tss"><TextInput id="tss" type="datetime-local" value={tv.sales_start} onChange={s('sales_start')} /></Field>
            <Field label="Sales end" error={terrors.sales_end} htmlFor="tse"><TextInput id="tse" type="datetime-local" value={tv.sales_end} onChange={s('sales_end')} invalid={!!terrors.sales_end} /></Field></div>
          {error && <Notice tone="red" className="mb-3">{error}</Notice>}
          <Button full loading={busy === 'type'} onClick={saveType}>Save ticket type</Button></>); })()}
      </Sheet>
    </Page>
  );
}
