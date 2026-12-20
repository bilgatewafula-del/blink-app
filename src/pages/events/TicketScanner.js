// src/pages/events/TicketScanner.js — door check-in. Every decision is made by the server:
// a ticket is accepted once, then reported as already used. The app never decides validity itself.
import { useState, useRef, useCallback, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, XCircle, AlertTriangle, Keyboard } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { getMyEvent, validateTicket } from '../../lib/marketApi';
import { parseTicketCode } from '../../utils/marketUtils';
import { formatDate } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, Button, Notice, TextInput, SkeletonRows } from '../../components/commerce/ui';
import QrScanner from '../../components/commerce/QrScanner';

const RESULT = {
  accepted:     { tone: 'bg-green-600', Icon: CheckCircle2, title: 'Valid — admit', buzz: [60] },
  already_used: { tone: 'bg-red-600',   Icon: XCircle,       title: 'Already used', buzz: [120, 60, 120] },
  invalid:      { tone: 'bg-red-600',   Icon: XCircle,       title: 'Invalid ticket', buzz: [200] },
  cancelled:    { tone: 'bg-red-600',   Icon: XCircle,       title: 'Ticket cancelled', buzz: [200] },
  error:        { tone: 'bg-amber-600', Icon: AlertTriangle, title: 'Could not check', buzz: [100] },
};

export default function TicketScanner() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [ev, setEv] = useState(undefined);
  const [res, setRes] = useState(null);
  const [log, setLog] = useState([]);
  const [manual, setManual] = useState(false);
  const [text, setText] = useState('');
  const [checking, setChecking] = useState(false);
  const lock = useRef(false);
  const timer = useRef(null);
  const device = useRef(`web-${Math.random().toString(36).slice(2, 8)}`);

  useEffect(() => { if (user?.id) getMyEvent(id).then((e) => setEv(e && e.organizer_user_id === user.id ? e : null)).catch(() => setEv(null)); }, [id, user?.id]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const show = (r) => {
    setRes(r); try { navigator.vibrate?.(RESULT[r.result]?.buzz || [80]); } catch { /* unsupported */ }
    setLog((l) => [{ ...r, at: new Date().toISOString() }, ...l].slice(0, 25));
    clearTimeout(timer.current); timer.current = setTimeout(() => { setRes(null); lock.current = false; }, 2600);
  };

  const check = useCallback(async (raw) => {
    if (lock.current) return;
    lock.current = true; setChecking(true);
    const code = parseTicketCode(raw);
    if (!code) { show({ result: 'invalid', note: 'This is not a B-Link ticket.' }); setChecking(false); return; }
    try {
      const r = await validateTicket({ eventId: id, code, device: device.current });
      show({ result: RESULT[r?.result] ? r.result : 'error', name: r?.attendee_name, type: r?.ticket_type, usedAt: r?.used_at, note: r?.message });
    } catch (e) { show({ result: 'error', note: e.message }); }
    setChecking(false);
  }, [id]);

  const counts = log.reduce((n, l) => { n[l.result === 'accepted' ? 'ok' : 'no'] += 1; return n; }, { ok: 0, no: 0 });
  const R = res && RESULT[res.result];

  return (
    <Page>
      <PageHeader title="Ticket scanner" subtitle={ev?.title} onBack={() => goBack(navigate, `/business/events/${id}`)} />
      <div className="px-4 pt-4">
        {ev === undefined ? <SkeletonRows n={2} h="h-40" /> : !ev ? <Notice tone="red">Event not found or you are not its organiser.</Notice> : (<>
          {ev.status !== 'published' && <Notice tone="amber" className="mb-3">Scanning works only for published events.</Notice>}
          <div className="relative">
            {!manual && <QrScanner onCode={check} paused={!!res || checking} />}
            {R && (<div className={`absolute inset-0 ${R.tone} rounded-2xl flex flex-col items-center justify-center text-white text-center px-6`} role="status" aria-live="assertive">
              <R.Icon size={64} strokeWidth={1.5} /><p className="font-black text-[24px] mt-2">{R.title}</p>
              {res.name && <p className="text-[17px] font-semibold mt-1">{res.name}</p>}{res.type && <p className="text-white/85 text-[14px]">{res.type}</p>}
              {res.result === 'already_used' && res.usedAt && <p className="text-white/85 text-[13px] mt-1">Checked in {formatDate(res.usedAt, true)}</p>}{res.note && <p className="text-white/85 text-[13px] mt-2">{res.note}</p>}</div>)}
          </div>
          <div className="grid grid-cols-2 gap-3 mt-3 text-center"><Card className="p-3"><p className="text-green-700 font-black text-[22px] tabular-nums">{counts.ok}</p><p className="text-[#64748B] text-[11px] font-semibold uppercase">Admitted (this session)</p></Card><Card className="p-3"><p className="text-red-600 font-black text-[22px] tabular-nums">{counts.no}</p><p className="text-[#64748B] text-[11px] font-semibold uppercase">Rejected</p></Card></div>
          <Button variant="ghost" full Icon={Keyboard} className="mt-2" onClick={() => setManual((m) => !m)}>{manual ? 'Use camera' : 'Enter code manually'}</Button>
          {manual && <div className="flex gap-2 mt-1"><TextInput value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the ticket code" aria-label="Ticket code" autoCapitalize="off" autoCorrect="off" /><Button loading={checking} onClick={() => { check(text); setText(''); }}>Check</Button></div>}
          {log.length > 0 && (<><h3 className="text-[#64748B] text-[11px] font-bold uppercase tracking-wider px-1 mt-5 mb-2">Recent scans</h3><div className="space-y-1.5">{log.map((l, i) => (
            <Card key={`${l.at}${i}`} className="px-3.5 py-2.5 flex items-center justify-between gap-3"><span className="text-[13px] font-semibold text-[#111827] truncate">{l.name || RESULT[l.result]?.title}</span><span className={`text-[11.5px] font-bold ${l.result === 'accepted' ? 'text-green-700' : 'text-red-600'}`}>{l.result === 'accepted' ? 'Admitted' : 'Rejected'}</span></Card>))}</div></>)}
        </>)}
      </div>
    </Page>
  );
}
