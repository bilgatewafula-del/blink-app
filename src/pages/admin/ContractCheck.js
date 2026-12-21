// src/pages/admin/ContractCheck.js
// Admin-only diagnostic: shows which backend functions from the integration contract are reachable from the app.
// It never runs a function: RPCs are probed with an argument name that cannot match any real signature, and Edge
// Functions are probed with a CORS preflight. For functions that exist, the real argument list is displayed so
// follow-up work can use exact names instead of guesses.
import { useState, useCallback, useEffect } from 'react';
import { CheckCircle2, XCircle, HelpCircle, RefreshCw, Server } from 'lucide-react';
import { checkContract } from '../../lib/commerceApi';
import { Card, SectionTitle, Notice, Button, SkeletonRows } from '../../components/commerce/ui';

const STATE = {
  present: { Icon: CheckCircle2, cls: 'text-green-600', label: 'Available' },
  missing: { Icon: XCircle,      cls: 'text-red-600',   label: 'Not found' },
  unknown: { Icon: HelpCircle,   cls: 'text-amber-600', label: 'Unknown' },
};

function Row({ r }) {
  const s = STATE[r.state] || STATE.unknown;
  return (
    <li className="flex items-start gap-3 py-2.5 border-b border-[#F1F5F9] last:border-0">
      <s.Icon size={18} strokeWidth={1.75} className={`${s.cls} mt-0.5 flex-shrink-0`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-[#111827] text-[13px] font-semibold font-mono break-all">{r.name}</p>
        <p className="text-[#64748B] text-[11.5px] break-words">
          {s.label}{r.signature ? ` · arguments: ${r.signature}` : ''}{r.note ? ` · ${r.note}` : ''}
        </p>
      </div>
    </li>
  );
}

function Group({ title, rows }) {
  const ok = rows.filter((r) => r.state === 'present').length;
  return (
    <div>
      <SectionTitle>{title} · {ok}/{rows.length}</SectionTitle>
      <Card className="px-4"><ul>{rows.map((r) => <Row key={r.name} r={r} />)}</ul></Card>
    </div>
  );
}

export default function ContractCheck() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const run = useCallback(async () => {
    setData(null); setError('');
    try { setData(await checkContract()); } catch { setError('The check could not be completed. Try again.'); }
  }, []);
  useEffect(() => { run(); }, [run]);

  return (
    <div className="space-y-4">
      <Notice tone="blue"><span className="flex items-start gap-1.5"><Server size={14} className="mt-0.5 flex-shrink-0" />Read-only check. Nothing is executed, created or charged.</span></Notice>
      {error && <Notice tone="red">{error}</Notice>}
      {!data && !error && <SkeletonRows n={3} />}
      {data && (
        <>
          <Group title="Core commerce functions" rows={data.core} />
          <Group title="Expansion functions" rows={data.expansion} />
          <Group title="Growth and revenue functions" rows={data.growth} />
          <Group title="Edge Functions" rows={data.functions} />
        </>
      )}
      <Button full variant="outline" Icon={RefreshCw} onClick={run}>Run check again</Button>
    </div>
  );
}
