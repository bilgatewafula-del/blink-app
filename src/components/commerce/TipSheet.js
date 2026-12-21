// src/components/commerce/TipSheet.js
// Send a tip: whole KES 1–100,000 and an optional note. Platform fee and creator net are calculated by the
// server; the tip counts as sent only after the payment intent succeeds.
import { useState } from 'react';
import { Gift, CheckCircle2 } from 'lucide-react';
import { sendCreatorTip } from '../../lib/commerceModulesApi';
import { Sheet, Field, TextInput, TextArea, Notice, Button } from './ui';
import CommercePayFlow from './CommercePayFlow';
import { useAction } from './hooks';

const QUICK = [50, 100, 200, 500];

export default function TipSheet({ creator, onClose }) {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [intentId, setIntentId] = useState(null);
  const [sent, setSent] = useState(false);
  const [run, busy] = useAction();
  const name = creator?.display_name || creator?.username || 'this creator';

  const close = () => { setAmount(''); setNote(''); setError(''); setIntentId(null); setSent(false); onClose(); };
  const submit = () => run(async () => {
    setError('');
    try { const r = await sendCreatorTip(creator.id, amount, note); setIntentId(r.intent_id); }
    catch (e) { setError(e.message); }
  });

  return (
    <Sheet open={!!creator} onClose={close} title={`Tip ${name}`}>
      {intentId ? (
        <>
          <CommercePayFlow key={intentId} intentId={intentId} title={`Tip for ${name}`} onClose={close} onPaid={() => setSent(true)} />
          {sent && <p className="text-center text-[#64748B] text-[12.5px] mt-3 flex items-center justify-center gap-1.5"><CheckCircle2 size={14} className="text-green-600" />Your tip to {name} was received.</p>}
        </>
      ) : (
        <>
          {error && <Notice tone="red" className="mb-3">{error}</Notice>}
          <div className="grid grid-cols-4 gap-2 mb-3">
            {QUICK.map((v) => (
              <button key={v} type="button" onClick={() => setAmount(String(v))} aria-pressed={amount === String(v)}
                className={`py-2.5 rounded-xl text-[13px] font-bold border ${amount === String(v) ? 'bg-[#7C3AED] border-[#7C3AED] text-white' : 'bg-white border-[#E2E8F0] text-[#475569]'}`}>{v}</button>
            ))}
          </div>
          <Field label="Amount (KES)" htmlFor="tip-amount" hint="Whole shillings, up to 100,000.">
            <TextInput id="tip-amount" inputMode="numeric" value={amount} maxLength={6} placeholder="e.g. 100" onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} />
          </Field>
          <Field label="Message (optional)" htmlFor="tip-note" hint={`${note.length}/500`}>
            <TextArea id="tip-note" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <Button full Icon={Gift} loading={busy} disabled={!amount} onClick={submit}>Continue to payment</Button>
        </>
      )}
    </Sheet>
  );
}
