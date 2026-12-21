// src/pages/admin/GrowthAdmin.js — admin review of gift withdrawals and brand challenges.
import { useState } from 'react';
import useLoad from '../../hooks/useLoad';
import { adminListGiftWithdrawals, adminReviewGiftWithdrawal, adminPendingChallenges, adminReviewChallenge } from '../../lib/growthApi';
import { formatMoney, formatDate } from '../../utils/commerceUtils';
import { Card, SectionTitle, Button, Notice, Sheet, Field, TextInput, TextArea, StatusBadge } from '../../components/commerce/ui';
import ViewState from '../../components/growth/ViewState';
import { useAction } from '../../components/commerce/hooks';

export default function GrowthAdmin() {
  const wd = useLoad(() => adminListGiftWithdrawals('pending'), []);
  const ch = useLoad(adminPendingChallenges, []);
  const [sheet, setSheet] = useState(null);     // { kind: 'wd'|'ch', item, decision }
  const [note, setNote] = useState('');
  const [receipt, setReceipt] = useState('');
  const [error, setError] = useState('');
  const [run, busy] = useAction();

  const close = () => { setSheet(null); setNote(''); setReceipt(''); setError(''); };
  const confirm = () => run(async () => {
    const { kind, item, decision } = sheet;
    if (decision === 'reject' && note.trim().length < 5) { setError('Add a short reason.'); return; }
    if (kind === 'wd' && decision === 'paid' && !receipt.trim()) { setError('Enter the M-Pesa receipt.'); return; }
    try {
      if (kind === 'wd') await adminReviewGiftWithdrawal(item.id, decision, note.trim(), receipt.trim());
      else await adminReviewChallenge(item.id, decision, note.trim());
      close(); (kind === 'wd' ? wd : ch).reload();
    } catch (e) { setError(e.message); }
  });

  return (
    <div>
      <SectionTitle>Gift withdrawals</SectionTitle>
      <ViewState loading={wd.loading} error={wd.error} unavailable={wd.unavailable} onRetry={wd.reload} rows={2} unavailableText="Gift withdrawals are not enabled on the server yet.">
        {(wd.data || []).length === 0 ? <p className="text-center text-[#64748B] text-[13px] py-4">No pending withdrawals.</p> : (
          <div className="space-y-2.5">{wd.data.map((w) => (
            <Card key={w.id} className="p-4">
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-[#111827] font-extrabold text-[16px]">{formatMoney(w.amount_kes)}</p><p className="text-[#64748B] text-[12px] break-words">{w.user_name || w.user_id} · {w.phone}</p><p className="text-[#94A3B8] text-[11.5px]">{formatDate(w.created_at, true)}</p></div><StatusBadge status={w.status} /></div>
              <div className="flex gap-2 mt-3"><Button size="sm" onClick={() => setSheet({ kind: 'wd', item: w, decision: 'paid' })}>Mark paid</Button><Button size="sm" variant="danger" onClick={() => setSheet({ kind: 'wd', item: w, decision: 'reject' })}>Reject</Button></div>
            </Card>))}</div>
        )}
      </ViewState>

      <SectionTitle>Challenges awaiting review</SectionTitle>
      <ViewState loading={ch.loading} error={ch.error} unavailable={ch.unavailable} onRetry={ch.reload} rows={2} unavailableText="Brand challenges are not enabled on the server yet.">
        {(ch.data || []).length === 0 ? <p className="text-center text-[#64748B] text-[13px] py-4">Nothing to review.</p> : (
          <div className="space-y-2.5">{ch.data.map((c) => (
            <Card key={c.id} className="p-4">
              <p className="text-[#111827] font-bold text-[14.5px] break-words">{c.title}</p><p className="text-[#6D28D9] font-bold text-[12.5px]">#{c.hashtag}</p>
              <p className="text-[#64748B] text-[12.5px] mt-1 line-clamp-3 break-words">{c.description}</p>
              <div className="flex gap-2 mt-3"><Button size="sm" onClick={() => setSheet({ kind: 'ch', item: c, decision: 'approve' })}>Approve</Button><Button size="sm" variant="danger" onClick={() => setSheet({ kind: 'ch', item: c, decision: 'reject' })}>Reject</Button></div>
            </Card>))}</div>
        )}
      </ViewState>

      <Sheet open={!!sheet} onClose={close} title={sheet ? `${sheet.decision === 'paid' ? 'Mark as paid' : sheet.decision === 'approve' ? 'Approve' : 'Reject'}` : ''}>
        {error && <Notice tone="red" className="mb-3">{error}</Notice>}
        {sheet?.kind === 'wd' && sheet.decision === 'paid' && <Field label="M-Pesa receipt" htmlFor="ga-r" required><TextInput id="ga-r" value={receipt} onChange={(e) => setReceipt(e.target.value)} maxLength={40} /></Field>}
        <Field label={sheet?.decision === 'reject' ? 'Reason (shown to the user)' : 'Note (optional)'} htmlFor="ga-n"><TextArea id="ga-n" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <Button full loading={busy} onClick={confirm}>Confirm</Button>
      </Sheet>
    </div>
  );
}
