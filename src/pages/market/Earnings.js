// src/pages/market/Earnings.js — balances, settlement requests and commission history.
// Settlements are recorded for manual payout by B-Link administrators; there is no automatic M-Pesa payout.
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Wallet, Clock, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { sellerBalance, requestSettlement, listMySettlements, listMyCommissions } from '../../lib/marketApi';
import { formatMoney, formatDate, parseAmount } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, SectionTitle, StatCard, StatusBadge, Notice, Button, Field, TextInput, Sheet, EmptyState, SkeletonRows } from '../../components/commerce/ui';

export default function Earnings() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [bal, setBal] = useState(undefined);
  const [sets, setSets] = useState(null);
  const [coms, setComs] = useState(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!user?.id) return;
    try { const [b, s, c] = await Promise.all([sellerBalance(), listMySettlements(user.id), listMyCommissions(user.id)]); setBal(b); setSets(s); setComs(c); }
    catch (e) { setError(e.message); setSets([]); setComs([]); setBal(null); }
  }, [user?.id]);
  useEffect(() => { load(); }, [load]);

  const submit = async () => {
    const n = parseAmount(amount);
    if (!(n > 0) || !Number.isInteger(n)) { setError('Enter a whole-shilling amount.'); return; }
    if (bal && n > Number(bal.available)) { setError('That is more than your available balance.'); return; }
    setBusy(true); setError('');
    try { await requestSettlement(n); setOpen(false); setAmount(''); setInfo('Settlement requested. It will be reviewed and paid out manually.'); await load(); }
    catch (e) { setError(e.message); }
    setBusy(false);
  };

  return (
    <Page>
      <PageHeader title="Earnings" subtitle="Balances, settlements and commissions" onBack={() => goBack(navigate, '/business')} />
      <div className="px-4 pt-4">
        {error && !open && <Notice tone="red" className="mb-3">{error}</Notice>}{info && <Notice tone="green" className="mb-3">{info}</Notice>}
        {bal === undefined ? <SkeletonRows n={2} h="h-24" /> : bal ? (
          <div className="grid grid-cols-2 gap-3">
            <StatCard label="Available" value={formatMoney(bal.available, bal.currency)} Icon={Wallet} hint="Ready to settle" />
            <StatCard label="Pending" value={formatMoney(bal.pending, bal.currency)} Icon={Clock} hint="Awaiting completion" />
            <StatCard label="Paid out" value={formatMoney(bal.paid, bal.currency)} Icon={CheckCircle2} />
            <div className="flex"><Button full disabled={!(Number(bal.available) > 0)} onClick={() => { setOpen(true); setError(''); }}>Request settlement</Button></div>
          </div>
        ) : <Notice tone="amber">Balances will appear here once earnings tracking is enabled on the server.</Notice>}
        <Notice tone="blue" className="mt-3">Settlements are reviewed and paid out manually by B-Link. Funds are never released before the buyer confirms completion.</Notice>

        <SectionTitle>Settlements</SectionTitle>
        {sets === null ? <SkeletonRows n={2} h="h-16" /> : sets.length === 0 ? <EmptyState Icon={Wallet} title="No settlements yet" text="Requested settlements and payouts show here." /> : (
          <div className="space-y-2">{sets.map((s) => (<Card key={s.id} className="p-3.5 flex items-center justify-between gap-3"><div><p className="text-[#111827] font-black text-[14.5px]">{formatMoney(s.amount, s.currency)}</p><p className="text-[#94A3B8] text-[11.5px]">{formatDate(s.requested_at)}{s.payout_reference ? ` · Ref ${s.payout_reference}` : ''}</p></div><StatusBadge status={s.status} /></Card>))}</div>)}

        <SectionTitle>Commission history</SectionTitle>
        {coms === null ? <SkeletonRows n={2} h="h-16" /> : coms.length === 0 ? <p className="text-[#94A3B8] text-[13px] px-1">Nothing yet.</p> : (
          <div className="space-y-2">{coms.map((c) => { const mine = c.payee_user_id === user.id; return (
            <Card key={c.id} className="p-3.5 flex items-center justify-between gap-3"><div className="min-w-0"><p className="text-[#111827] font-bold text-[13.5px] capitalize">{String(c.source_module).replace(/_/g, ' ')}</p><p className="text-[#94A3B8] text-[11.5px]">{formatDate(c.created_at)} · gross {formatMoney(c.gross_amount, c.currency)}</p></div>
              <div className="text-right flex-shrink-0"><p className={`font-black text-[14px] ${mine ? 'text-[#6D28D9]' : 'text-[#111827]'}`}>{formatMoney(mine ? c.payee_amount : c.platform_amount, c.currency)}</p><StatusBadge status={c.status} /></div></Card>); })}</div>)}
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title="Request settlement">
        <Field label="Amount (KES)" htmlFor="sa" hint={bal ? `Available: ${formatMoney(bal.available, bal.currency)}` : ''}><TextInput id="sa" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        {error && <Notice tone="red" className="mb-3">{error}</Notice>}
        <Button full loading={busy} onClick={submit}>Submit request</Button>
      </Sheet>
    </Page>
  );
}
