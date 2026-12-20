// src/pages/affiliate/AffiliatePrograms.js — businesses: create and manage referral programmes.
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Percent, Plus, Pencil } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { getMyBusinesses } from '../../lib/commerceApi';
import { listMyPrograms, saveProgram, setProgramStatus, programStats } from '../../lib/marketApi';
import { formatMoney, formatDate } from '../../utils/commerceUtils';
import { COMMISSION_TYPES, validateProgram } from '../../utils/marketUtils';
import { Page, PageHeader, Card, StatusBadge, Notice, Button, Field, TextInput, TextArea, SelectInput, Sheet, EmptyState, SkeletonRows } from '../../components/commerce/ui';

const EMPTY = { business_id: '', name: '', description: '', commission_type: 'percentage', commission_value: '10', attribution_days: '30', terms: '', starts_at: '', ends_at: '' };
const toLocal = (iso) => { if (!iso) return ''; const d = new Date(iso); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };

export default function AffiliatePrograms() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [rows, setRows] = useState(null);
  const [biz, setBiz] = useState([]);
  const [stats, setStats] = useState({});
  const [sheet, setSheet] = useState(null);       // { existing?, values }
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      const [p, b] = await Promise.all([listMyPrograms(user.id), getMyBusinesses(user.id)]); setRows(p); setBiz(b);
      const entries = await Promise.all(p.map(async (x) => [x.id, await programStats(x.id).catch(() => null)])); setStats(Object.fromEntries(entries));
    } catch (e) { setError(e.message); setRows([]); }
  }, [user?.id]);
  useEffect(() => { load(); }, [load]);

  const open = (p) => { setErrors({}); setError(''); setSheet(p ? { existing: p, values: { ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, p[k] == null ? '' : String(p[k])])), starts_at: toLocal(p.starts_at), ends_at: toLocal(p.ends_at) } } : { values: { ...EMPTY, business_id: biz[0]?.id || '' } }); };
  const s = (k) => (e) => setSheet((x) => ({ ...x, values: { ...x.values, [k]: e.target.value } }));
  const save = async () => {
    const r = validateProgram(sheet.values); setErrors(r.errors); if (!r.ok) return;
    setBusy('save'); setError('');
    try { await saveProgram(sheet.values, user.id, sheet.existing); setSheet(null); await load(); } catch (e) { setError(e.message); }
    setBusy('');
  };
  const status = async (p, st) => { setBusy(p.id); setError(''); try { await setProgramStatus(p.id, st); await load(); } catch (e) { setError(e.message); } setBusy(''); };
  const label = (p) => (p.commission_type === 'percentage' ? `${Number(p.commission_value)}%` : formatMoney(p.commission_value, p.currency));

  return (
    <Page>
      <PageHeader title="Affiliate programmes" subtitle="Reward people who bring you customers" onBack={() => goBack(navigate, '/business')} action={<Button size="sm" Icon={Plus} onClick={() => open(null)}>New</Button>} />
      <div className="px-4 pt-4">
        {error && !sheet && <Notice tone="red" className="mb-3">{error}</Notice>}
        <Notice tone="blue" className="mb-3">Commission is paid only on verified, completed purchases. Self-referrals and duplicate conversions are rejected automatically, and conversions are reviewed before payout.</Notice>
        {rows === null ? <SkeletonRows n={2} /> : rows.length === 0 ? <EmptyState Icon={Percent} title="No programmes yet" text="Create a programme and share it with creators and partners." action={<Button Icon={Plus} onClick={() => open(null)}>Create programme</Button>} />
          : <div className="space-y-3">{rows.map((p) => { const st = stats[p.id]; return (
            <Card key={p.id} className="p-4"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="text-[#111827] font-bold text-[14.5px] truncate">{p.name}</p><p className="text-[#6D28D9] font-black text-[13.5px]">{label(p)} per sale · {p.attribution_days} days</p></div><StatusBadge status={p.status} /></div>
              {st && <div className="grid grid-cols-3 gap-2 mt-3 text-center">{[['Clicks', st.clicks], ['Sign-ups', st.signups], ['Sales', st.conversions]].map(([k, n]) => <div key={k} className="bg-[#F8FAFC] rounded-lg py-2"><p className="font-black text-[15px] tabular-nums">{n ?? 0}</p><p className="text-[#64748B] text-[10.5px] font-semibold uppercase">{k}</p></div>)}</div>}
              {(p.starts_at || p.ends_at) && <p className="text-[#94A3B8] text-[11.5px] mt-2">{p.starts_at ? formatDate(p.starts_at) : 'Now'} – {p.ends_at ? formatDate(p.ends_at) : 'open-ended'}</p>}
              <div className="flex flex-wrap gap-2 mt-3"><Button size="sm" variant="outline" Icon={Pencil} onClick={() => open(p)}>Edit</Button>
                {['draft', 'paused'].includes(p.status) && <Button size="sm" loading={busy === p.id} onClick={() => status(p, 'active')}>Activate</Button>}
                {p.status === 'active' && <Button size="sm" variant="outline" loading={busy === p.id} onClick={() => status(p, 'paused')}>Pause</Button>}
                {['active', 'paused'].includes(p.status) && <Button size="sm" variant="ghost" className="!text-red-600" loading={busy === p.id} onClick={() => { if (window.confirm('End this programme? Existing pending conversions are still honoured.')) status(p, 'ended'); }}>End</Button>}</div></Card>); })}</div>}
      </div>
      <Sheet open={!!sheet} onClose={() => setSheet(null)} title={sheet?.existing ? 'Edit programme' : 'New programme'}>
        {sheet && (() => { const v = sheet.values; return (<>
          <Field label="Programme name" required error={errors.name} htmlFor="pn"><TextInput id="pn" value={v.name} onChange={s('name')} maxLength={140} invalid={!!errors.name} /></Field>
          <Field label="Business" htmlFor="pb"><SelectInput id="pb" value={v.business_id} onChange={s('business_id')} disabled={!!sheet.existing}><option value="">None</option>{biz.map((b) => <option key={b.id} value={b.id}>{b.business_name}</option>)}</SelectInput></Field>
          <Field label="Description" htmlFor="pd"><TextArea id="pd" rows={3} value={v.description} onChange={s('description')} maxLength={1000} /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Commission type" htmlFor="pt"><SelectInput id="pt" value={v.commission_type} onChange={s('commission_type')}>{Object.entries(COMMISSION_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</SelectInput></Field>
            <Field label={v.commission_type === 'percentage' ? 'Percent (%)' : 'Amount (KES)'} required error={errors.commission_value} htmlFor="pv"><TextInput id="pv" inputMode="decimal" value={v.commission_value} onChange={s('commission_value')} invalid={!!errors.commission_value} /></Field>
            <Field label="Attribution (days)" required error={errors.attribution_days} hint="How long a referral counts" htmlFor="pa"><TextInput id="pa" inputMode="numeric" value={v.attribution_days} onChange={s('attribution_days')} invalid={!!errors.attribution_days} /></Field><div />
            <Field label="Starts" htmlFor="ps"><TextInput id="ps" type="datetime-local" value={v.starts_at} onChange={s('starts_at')} /></Field><Field label="Ends" error={errors.ends_at} htmlFor="pe"><TextInput id="pe" type="datetime-local" value={v.ends_at} onChange={s('ends_at')} invalid={!!errors.ends_at} /></Field></div>
          <Field label="Terms" htmlFor="pterms"><TextArea id="pterms" rows={3} value={v.terms} onChange={s('terms')} maxLength={1500} /></Field>
          {error && <Notice tone="red" className="mb-3">{error}</Notice>}<Button full loading={busy === 'save'} onClick={save}>Save programme</Button></>); })()}
      </Sheet>
    </Page>
  );
}
