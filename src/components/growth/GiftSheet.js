// src/components/growth/GiftSheet.js
// Send a gift with coins. The server debits coins, credits the creator and applies the platform share;
// nothing here calculates money. Coins are bought on the existing Coins page.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Coins, Minus, Plus, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useLoad from '../../hooks/useLoad';
import { getGiftCatalog, sendGift } from '../../lib/growthApi';
import { Sheet, Button, Notice } from '../commerce/ui';
import ViewState from './ViewState';
import { giftIcon } from './giftIcons';
import { useAction } from '../commerce/hooks';

export default function GiftSheet({ target, onClose }) {
  // target: { type: 'post' | 'profile' | 'flash_video', id, ownerName }
  const navigate = useNavigate();
  const { profile, refreshProfile } = useAuth();
  const cat = useLoad(() => (target ? getGiftCatalog() : Promise.resolve([])), [target?.id]);
  const [code, setCode] = useState('');
  const [qty, setQty] = useState(1);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const [run, busy] = useAction();

  const gifts = cat.data || [];
  const gift = gifts.find((g) => g.code === code);
  const balance = Number(profile?.coins_balance || 0);
  const total = gift ? gift.coin_cost * qty : 0;
  const short = gift && total > balance;

  const close = () => { setCode(''); setQty(1); setError(''); setDone(null); onClose(); };
  const send = () => run(async () => {
    setError('');
    try {
      const r = await sendGift({ targetType: target.type, targetId: target.id, giftCode: code, quantity: qty });
      setDone(r || {}); refreshProfile?.();
    } catch (e) { setError(e.message); }
  });

  return (
    <Sheet open={!!target} onClose={close} title={target?.ownerName ? `Gift ${target.ownerName}` : 'Send a gift'}>
      {done ? (
        <div className="text-center py-4">
          <div className="w-16 h-16 rounded-full bg-green-500/10 text-green-600 flex items-center justify-center mx-auto mb-3"><CheckCircle2 size={34} strokeWidth={1.6} /></div>
          <p className="text-[#111827] font-extrabold text-[17px]">Gift sent</p>
          <p className="text-[#64748B] text-[13px] mt-1">{done.coins_spent ? `${done.coins_spent} coins spent.` : 'Thank you for supporting this creator.'}</p>
          <Button full className="mt-5" onClick={close}>Done</Button>
        </div>
      ) : (
        <ViewState loading={cat.loading} error={cat.error} unavailable={cat.unavailable} onRetry={cat.reload} rows={2}>
          <div className="flex items-center justify-between mb-3">
            <p className="text-[#64748B] text-[12.5px]">Your balance</p>
            <button onClick={() => { close(); navigate('/coins'); }} className="inline-flex items-center gap-1.5 text-[#6D28D9] font-extrabold text-[14px]"><Coins size={16} />{balance.toLocaleString('en-KE')} · Get coins</button>
          </div>
          {error && <Notice tone="red" className="mb-3">{error}</Notice>}
          <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Choose a gift">
            {gifts.map((g) => {
              const Icon = giftIcon(g.icon);
              const on = g.code === code;
              return (
                <button key={g.code} role="radio" aria-checked={on} onClick={() => setCode(g.code)}
                  className={`rounded-2xl border p-3 flex flex-col items-center gap-1 active:scale-95 transition-all ${on ? 'border-[#7C3AED] bg-[#7C3AED]/8 ring-2 ring-[#7C3AED]/25' : 'border-[#E2E8F0] bg-white'}`}>
                  <Icon size={26} strokeWidth={1.6} className={on ? 'text-[#7C3AED]' : 'text-[#475569]'} />
                  <span className="text-[#111827] text-[12px] font-bold truncate max-w-full">{g.name}</span>
                  <span className="text-[#64748B] text-[11px] font-semibold inline-flex items-center gap-0.5"><Coins size={11} />{g.coin_cost}</span>
                </button>
              );
            })}
          </div>
          {gifts.length === 0 && <p className="text-center text-[#64748B] text-[13px] py-6">No gifts are available right now.</p>}
          {gift && (
            <div className="mt-4">
              <div className="flex items-center justify-between bg-[#F1F5F9] rounded-xl px-3 py-2">
                <span className="text-[#475569] text-[13px] font-semibold">Quantity</span>
                <div className="flex items-center gap-3">
                  <button aria-label="Fewer" disabled={qty <= 1} onClick={() => setQty((q) => q - 1)} className="w-8 h-8 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center disabled:opacity-40"><Minus size={14} /></button>
                  <span className="text-[#111827] font-extrabold w-5 text-center">{qty}</span>
                  <button aria-label="More" disabled={qty >= 20} onClick={() => setQty((q) => q + 1)} className="w-8 h-8 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center disabled:opacity-40"><Plus size={14} /></button>
                </div>
              </div>
              {short && <p className="text-red-600 text-[12px] mt-2">You need {total - balance} more coins.</p>}
              <Button full className="mt-3" Icon={Coins} loading={busy} disabled={short} onClick={send}>Send for {total} coins</Button>
            </div>
          )}
        </ViewState>
      )}
    </Sheet>
  );
}
