// src/components/growth/PromoteSheet.js
// Promote one item (post, video, profile, community, product or workshop). Packages and prices come from the
// server; the sheet then runs the shared payment flow. Nothing goes live until payment is confirmed.
import { useState } from 'react';
import { Megaphone, CheckCircle2 } from 'lucide-react';
import useLoad from '../../hooks/useLoad';
import { listPromotionPackages, createPromotion } from '../../lib/growthApi';
import { formatMoney } from '../../utils/commerceUtils';
import { Sheet, Button, Notice, Pill } from '../commerce/ui';
import CommercePayFlow from '../commerce/CommercePayFlow';
import ViewState from './ViewState';
import { useAction } from '../commerce/hooks';

export default function PromoteSheet({ target, onClose, onDone }) {
  // target: { type, id, title }
  const pk = useLoad(() => (target ? listPromotionPackages(target.type) : Promise.resolve([])), [target?.type, target?.id]);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [intentId, setIntentId] = useState(null);
  const [paid, setPaid] = useState(false);
  const [run, busy] = useAction();

  const close = () => { setCode(''); setError(''); setIntentId(null); setPaid(false); onClose(); };
  const go = () => run(async () => {
    setError('');
    try { const r = await createPromotion(target.type, target.id, code); setIntentId(r.intent_id); }
    catch (e) { setError(e.message); }
  });

  return (
    <Sheet open={!!target} onClose={close} title="Promote">
      {intentId ? (
        <>
          <CommercePayFlow key={intentId} intentId={intentId} title="Promotion" onClose={close} onPaid={() => { setPaid(true); onDone?.(); }} />
          {paid && <p className="text-center text-[#64748B] text-[12.5px] mt-3 flex items-center justify-center gap-1.5"><CheckCircle2 size={14} className="text-green-600" />Your promotion starts once it passes a quick review.</p>}
        </>
      ) : (
        <ViewState loading={pk.loading} error={pk.error} unavailable={pk.unavailable} onRetry={pk.reload} rows={3}>
          <p className="text-[#64748B] text-[11px] font-bold uppercase tracking-wider">Promoting</p>
          <p className="text-[#111827] font-bold text-[14px] mt-0.5 mb-3 line-clamp-2 break-words">{target?.title || 'Your item'}</p>
          {error && <Notice tone="red" className="mb-3">{error}</Notice>}
          <div className="space-y-2" role="radiogroup" aria-label="Choose a package">
            {(pk.data || []).map((p) => (
              <button key={p.code} role="radio" aria-checked={p.code === code} onClick={() => setCode(p.code)}
                className={`w-full text-left rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 active:scale-[0.99] transition-all ${p.code === code ? 'border-[#7C3AED] bg-[#7C3AED]/8 ring-2 ring-[#7C3AED]/25' : 'border-[#E2E8F0] bg-white'}`}>
                <span className="min-w-0">
                  <span className="text-[#111827] font-bold text-[14.5px] flex items-center gap-2">{p.label}{p.badge && <Pill tone="amber">{p.badge}</Pill>}</span>
                  {p.days ? <span className="text-[#64748B] text-[12px]">Runs for {p.days} day{p.days === 1 ? '' : 's'}</span> : null}
                </span>
                <span className="text-[#6D28D9] font-extrabold text-[15px] flex-shrink-0">{formatMoney(p.price_kes)}</span>
              </button>
            ))}
          </div>
          {(pk.data || []).length === 0 && <p className="text-center text-[#64748B] text-[13px] py-5">No promotion packages are available for this yet.</p>}
          <Button full className="mt-4" Icon={Megaphone} loading={busy} disabled={!code} onClick={go}>Continue to payment</Button>
        </ViewState>
      )}
    </Sheet>
  );
}
