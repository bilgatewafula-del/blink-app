// src/pages/growth/GiftWallet.js
// Creator gift earnings. Balances, thresholds and fees are server-provided; withdrawals are requested here and
// paid out after review.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Coins, Gift, ArrowDownToLine, Clock } from 'lucide-react';
import { goBack } from '../../lib/nav';
import useLoad from '../../hooks/useLoad';
import { getGiftWallet, getGiftHistory, requestGiftWithdrawal } from '../../lib/growthApi';
import { validateWithdrawal, thresholdProgress } from '../../lib/growthLib';
import { normalizeKenyanPhone } from '../../utils/paymentUtils';
import { formatMoney, formatDate } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, SectionTitle, Button, Notice, Sheet, Field, TextInput, StatusBadge } from '../../components/commerce/ui';
import ViewState from '../../components/growth/ViewState';
import { useAction } from '../../components/commerce/hooks';

export default function GiftWallet() {
  const navigate = useNavigate();
  const w = useLoad(getGiftWallet, []);
  const h = useLoad(() => getGiftHistory(30, 0), []);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [run, busy] = useAction();
  const wallet = w.data;

  const submit = () => run(async () => {
    setError('');
    const normalized = normalizeKenyanPhone(phone);
    const problem = validateWithdrawal(amount, normalized, wallet);
    if (problem) { setError(problem); return; }
    try { await requestGiftWithdrawal(Number(amount), normalized); setOpen(false); setAmount(''); setDone('Withdrawal requested. You will be paid to your M-Pesa after a quick review.'); w.reload(); h.reload(); }
    catch (e) { setError(e.message); }
  });

  return (
    <Page>
      <PageHeader title="Gift earnings" subtitle="Gifts you have received" onBack={() => goBack(navigate, '/commerce')} />
      <div className="px-4 pt-4 pb-6">
        {done && <Notice tone="green" className="mb-3">{done}</Notice>}
        <ViewState loading={w.loading} error={w.error} unavailable={w.unavailable} onRetry={w.reload} rows={2} unavailableText="Gifts are being switched on. Check back shortly.">
          {wallet && (
            <Card className="p-5">
              <p className="text-[#64748B] text-[11px] font-bold uppercase tracking-wider">Available to withdraw</p>
              <p className="text-[#111827] font-black text-[30px] leading-tight">{formatMoney(wallet.withdrawable_kes || 0)}</p>
              {Number(wallet.pending_kes) > 0 && <p className="text-[#64748B] text-[12.5px] mt-0.5 flex items-center gap-1.5"><Clock size={13} />{formatMoney(wallet.pending_kes)} still building up</p>}
              {Number(wallet.threshold_kes) > 0 && !wallet.can_withdraw && (
                <div className="mt-3">
                  <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden" role="progressbar" aria-valuenow={thresholdProgress(wallet)} aria-valuemin={0} aria-valuemax={100}><div className="h-full bg-[#7C3AED] transition-all" style={{ width: `${thresholdProgress(wallet)}%` }} /></div>
                  <p className="text-[#64748B] text-[12px] mt-1.5">Withdrawals open at {formatMoney(wallet.threshold_kes)}.</p>
                </div>
              )}
              <Button full className="mt-4" Icon={ArrowDownToLine} disabled={!wallet.can_withdraw} onClick={() => { setError(''); setOpen(true); }}>Withdraw to M-Pesa</Button>
              <div className="flex items-center justify-between mt-4 pt-4 border-t border-[#F1F5F9]">
                <span className="text-[#64748B] text-[13px] flex items-center gap-1.5"><Coins size={15} />Your coins: <strong className="text-[#111827]">{Number(wallet.coins_balance || 0).toLocaleString('en-KE')}</strong></span>
                <button onClick={() => navigate('/coins')} className="text-[#6D28D9] font-bold text-[13px]">Get coins</button>
              </div>
            </Card>
          )}
        </ViewState>

        <SectionTitle>Activity</SectionTitle>
        <ViewState loading={h.loading} error={h.error} unavailable={h.unavailable} onRetry={h.reload} rows={3}>
          {(h.data || []).length === 0 ? (
            <Card className="p-8 text-center"><Gift size={28} className="mx-auto text-[#94A3B8] mb-2" strokeWidth={1.5} /><p className="text-[#111827] font-bold">No gifts yet</p><p className="text-[#64748B] text-[13px]">Gifts you receive will show up here.</p></Card>
          ) : (
            <Card className="px-4"><ul>
              {(h.data || []).map((r, i) => (
                <li key={r.id || i} className="flex items-center gap-3 py-3 border-b border-[#F1F5F9] last:border-0">
                  <div className="w-9 h-9 rounded-xl bg-[#7C3AED]/10 text-[#6D28D9] flex items-center justify-center flex-shrink-0">{r.kind === 'withdrawal' ? <ArrowDownToLine size={17} /> : <Gift size={17} />}</div>
                  <div className="min-w-0 flex-1"><p className="text-[#111827] font-semibold text-[13.5px] truncate">{r.label}</p><p className="text-[#94A3B8] text-[11.5px]">{formatDate(r.created_at, true)}</p></div>
                  <div className="text-right flex-shrink-0">
                    <p className={`font-extrabold text-[13.5px] ${r.kind === 'withdrawal' ? 'text-[#475569]' : 'text-green-700'}`}>{r.kind === 'withdrawal' ? '−' : '+'}{formatMoney(r.amount_kes)}</p>
                    {r.status && <StatusBadge status={r.status} />}
                  </div>
                </li>
              ))}
            </ul></Card>
          )}
        </ViewState>
      </div>

      <Sheet open={open} onClose={() => setOpen(false)} title="Withdraw earnings">
        {error && <Notice tone="red" className="mb-3">{error}</Notice>}
        <Field label="Amount (KES)" htmlFor="wd-a" hint={wallet?.min_withdrawal_kes ? `Minimum ${formatMoney(wallet.min_withdrawal_kes)}. Up to ${formatMoney(wallet?.withdrawable_kes || 0)}.` : undefined}>
          <TextInput id="wd-a" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} placeholder="e.g. 500" />
        </Field>
        <Field label="M-Pesa number" htmlFor="wd-p"><TextInput id="wd-p" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07XX XXX XXX" /></Field>
        <Button full loading={busy} onClick={submit}>Request withdrawal</Button>
      </Sheet>
    </Page>
  );
}
