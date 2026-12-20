// src/pages/market/OrderDetail.js — one order: amounts, history, role-based actions, payment and disputes.
import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { RefreshCw, CheckCircle2, Circle, AlertTriangle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { getOrder, getOrderEvents, getOpenIntent, orderAction, openDispute, getDisputes } from '../../lib/marketApi';
import { formatMoney, formatDate } from '../../utils/commerceUtils';
import { orderActions, ORDER_EVENT_LABEL } from '../../utils/marketUtils';
import { Page, PageHeader, Card, SectionTitle, StatusBadge, Notice, Button, Field, TextArea, Sheet, SkeletonRows, EmptyState } from '../../components/commerce/ui';
import CommercePayFlow from '../../components/commerce/CommercePayFlow';

const ACTION_UI = {
  pay:      { label: 'Pay now', variant: 'primary' },
  accept:   { label: 'Accept order', variant: 'primary', done: 'Order accepted.' },
  start:    { label: 'Start work', variant: 'primary', done: 'Marked as started.' },
  deliver:  { label: 'Mark as delivered', variant: 'primary', done: 'Delivery noted. The buyer will confirm.' },
  complete: { label: 'Confirm completion', variant: 'primary', done: 'Thank you — the order is complete.', confirm: 'Confirm that the work was delivered as agreed? The seller will be paid.' },
  cancel:   { label: 'Cancel order', variant: 'ghost', done: 'Order cancelled.', confirm: 'Cancel this order?' },
  dispute:  { label: 'Report a problem', variant: 'outline' },
};

export default function OrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [o, setO] = useState(undefined);
  const [events, setEvents] = useState([]);
  const [disputes, setDisputes] = useState([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [pay, setPay] = useState(null);
  const [dsheet, setDsheet] = useState(false);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    try { const [ord, ev, d] = await Promise.all([getOrder(id), getOrderEvents(id), getDisputes('service_order', id)]); setO(ord); setEvents(ev); setDisputes(d); }
    catch (e) { setError(e.message); setO(null); }
  }, [id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { // keep fresh while an order is in motion
    if (!o || ['completed', 'cancelled', 'refunded'].includes(o.status)) return undefined;
    const t = setInterval(load, 20000); return () => clearInterval(t);
  }, [o, load]);

  const act = async (a) => {
    setError(''); setInfo('');
    if (a === 'dispute') { setDsheet(true); return; }
    if (a === 'pay') { setBusy('pay'); try { const it = await getOpenIntent('service_order', o.id); if (!it) setError('This payment is no longer open. Place the order again.'); else setPay(it.id); } catch (e) { setError(e.message); } setBusy(''); return; }
    const ui = ACTION_UI[a];
    if (ui.confirm && !window.confirm(ui.confirm)) return;
    setBusy(a);
    try { await orderAction(o.id, a, ''); setInfo(ui.done); await load(); } catch (e) { setError(e.message); }
    setBusy('');
  };

  const sendDispute = async () => {
    if (reason.trim().length < 10) { setError('Please describe the problem (at least 10 characters).'); return; }
    setBusy('dispute'); setError('');
    try { await openDispute({ module: 'service_order', orderId: o.id, userId: user.id, reason }); setDsheet(false); setReason(''); setInfo('Your report was sent. B-Link will review it.'); await load(); }
    catch (e) { setError(e.message); }
    setBusy('');
  };

  const seller = o && o.seller_user_id === user?.id;
  const actions = orderActions(o, user?.id);

  return (
    <Page>
      <PageHeader title="Order" onBack={() => goBack(navigate, '/orders')} action={<button onClick={load} aria-label="Refresh" className="text-[#CBD5E1] hover:text-white p-1"><RefreshCw size={18} strokeWidth={1.75} /></button>} />
      <div className="px-4 pt-4">
        {o === undefined ? <SkeletonRows n={3} h="h-32" /> : !o ? <EmptyState Icon={AlertTriangle} title="Order not found" text={error || 'This order does not exist or you do not have access to it.'} /> : (<>
          {error && <Notice tone="red" className="mb-3">{error}</Notice>}{info && <Notice tone="green" className="mb-3">{info}</Notice>}
          <Card className="p-4">
            <div className="flex items-start justify-between gap-3"><p className="text-[#111827] font-black text-[17px] leading-tight">{o.service_listings?.title || 'Service order'}</p><StatusBadge status={o.status} /></div>
            <p className="text-[#64748B] text-[12.5px] mt-1">{o.business_profiles?.business_name} · placed {formatDate(o.created_at, true)}</p>
            {o.description && <p className="text-[#111827] text-[13.5px] leading-snug mt-3 whitespace-pre-line break-words">{o.description}</p>}
            <dl className="mt-4 space-y-2 text-[13.5px]">
              <div className="flex justify-between"><dt className="text-[#64748B]">Quantity</dt><dd className="font-semibold">{o.quantity}</dd></div>
              <div className="flex justify-between"><dt className="text-[#64748B]">Order total</dt><dd className="font-black">{formatMoney(o.subtotal, o.currency)}</dd></div>
              {seller && <>
                <div className="flex justify-between"><dt className="text-[#64748B]">B-Link commission</dt><dd className="font-semibold">− {formatMoney(o.platform_fee, o.currency)}</dd></div>
                <div className="flex justify-between border-t border-[#E2E8F0] pt-2"><dt className="text-[#111827] font-bold">Your earnings</dt><dd className="font-black text-[#6D28D9]">{formatMoney(o.seller_amount, o.currency)}</dd></div></>}
            </dl>
          </Card>

          {o.status === 'awaiting_payment' && !seller && <Notice tone="amber" className="mt-3">Your order starts only after the payment is verified.</Notice>}
          {o.status === 'awaiting_payment' && seller && <Notice tone="blue" className="mt-3">Waiting for the buyer to pay. Don’t start work yet.</Notice>}
          {o.status === 'disputed' && <Notice tone="red" className="mt-3">This order is in dispute. B-Link will review it and contact both parties.</Notice>}
          {o.status === 'completed' && seller && <Notice tone="green" className="mt-3">Completed. Your earnings are added to your balance and can be settled from Earnings.</Notice>}

          {actions.length > 0 && <div className="mt-3 space-y-2">{actions.map((a) => <Button key={a} full variant={ACTION_UI[a].variant} loading={busy === a} onClick={() => act(a)} className={a === 'cancel' ? '!text-red-600' : ''}>{ACTION_UI[a].label}</Button>)}</div>}

          {disputes.length > 0 && (<><SectionTitle>Your reports</SectionTitle><div className="space-y-2">{disputes.map((d) => (
            <Card key={d.id} className="p-3.5"><div className="flex items-center justify-between gap-2"><span className="text-[12px] text-[#64748B]">{formatDate(d.created_at)}</span><StatusBadge status={d.status} /></div>
              <p className="text-[13px] text-[#111827] mt-1.5 break-words">{d.reason}</p>{d.resolution_note && <p className="text-[12.5px] text-[#475569] mt-2 border-t border-[#E2E8F0] pt-2">{d.resolution_note}</p>}</Card>))}</div></>)}

          <SectionTitle>History</SectionTitle>
          <Card className="p-4"><ol className="space-y-3">{events.length === 0 && <li className="text-[#94A3B8] text-[13px]">No activity yet.</li>}
            {events.map((e, i) => (<li key={e.id} className="flex gap-3">{i === events.length - 1 ? <CheckCircle2 size={18} strokeWidth={1.75} className="text-[#7C3AED] flex-shrink-0 mt-0.5" /> : <Circle size={18} strokeWidth={1.75} className="text-[#CBD5E1] flex-shrink-0 mt-0.5" />}
              <div className="min-w-0"><p className="text-[#111827] text-[13.5px] font-semibold">{ORDER_EVENT_LABEL[e.event_type] || e.event_type.replace(/_/g, ' ')}</p>{e.note && <p className="text-[#475569] text-[12.5px] break-words">{e.note}</p>}<p className="text-[#94A3B8] text-[11px]">{formatDate(e.created_at, true)}</p></div></li>))}</ol></Card>
        </>)}
      </div>

      <Sheet open={!!pay} onClose={() => { setPay(null); load(); }} title="Pay for your order">{pay && <CommercePayFlow intentId={pay} title={o?.service_listings?.title} onClose={() => { setPay(null); load(); }} onPaid={load} />}</Sheet>
      <Sheet open={dsheet} onClose={() => setDsheet(false)} title="Report a problem">
        <Field label="What went wrong?" required htmlFor="dr" hint="Be specific. B-Link reviews every report."><TextArea id="dr" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={3000} /></Field>
        {error && <Notice tone="red" className="mb-3">{error}</Notice>}
        <Button full loading={busy === 'dispute'} onClick={sendDispute}>Send report</Button>
      </Sheet>
    </Page>
  );
}
