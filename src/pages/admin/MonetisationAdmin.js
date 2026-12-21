// src/pages/admin/MonetisationAdmin.js
// Administrator console for the revenue modules: approvals, business verification, commission settings
// and read access to the financial records. Access is limited to admins in the UI, and enforced again by
// the database (is_admin / role rank checks inside every policy and function).
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, ListChecks, Landmark, BadgeCheck, Check, X, Ban, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useAdminGuard from '../../hooks/useAdminGuard';
import { goBack } from '../../lib/nav';
import {
  adminQueue, adminCount, adminDecide, adminSetBusinessState, getSettings, saveSetting, adminList,
  adminReviewSettlement, adminResolveDispute, adminRevenueSummary, MODERATION_KINDS,
} from '../../lib/commerceApi';
import { adminReviewConversion } from '../../lib/marketApi';
import ContractCheck from './ContractCheck';
import GrowthAdmin from './GrowthAdmin';
import { SETTING_DEFS, settingValue, formatMoney, formatDate, PLACEMENTS } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, SectionTitle, Tabs, StatCard, StatusBadge, Notice, Button, EmptyState, SkeletonRows, Sheet, Field, TextInput, TextArea, BusinessAvatar } from '../../components/commerce/ui';

const KIND_LABEL = { business: 'Businesses', campaign: 'Campaigns', listing: 'Service listings', event: 'Events', brand: 'Brand campaigns' };

/* ── moderation queue ──────────────────────────────────────────── */
function QueueItem({ kind, item, onAct }) {
  const title = item.business_name || item.title || 'Untitled';
  const money = item.total_budget ?? item.budget_total ?? item.base_price ?? item.price;
  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        {kind === 'business' ? <BusinessAvatar business={item} size={44} /> : null}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2"><p className="text-[#111827] font-bold text-[14.5px] break-words">{title}</p>
            <StatusBadge status={item.moderation_status || item.status} /></div>
          <p className="text-[#94A3B8] text-[11.5px] mt-0.5">Submitted {formatDate(item.created_at, true)}{kind === 'campaign' && item.placement ? ` · ${PLACEMENTS[item.placement]?.label || item.placement}` : ''}{money != null ? ` · ${formatMoney(money, item.currency)}` : ''}</p>
          {(item.description || item.brief) && <p className="text-[#475569] text-[13px] leading-snug mt-2 line-clamp-4 break-words">{item.description || item.brief}</p>}
          {kind === 'business' && <p className="text-[#64748B] text-[12px] mt-2">{[item.category, item.city, item.country_code].filter(Boolean).join(' · ')}</p>}
          {item.creative_url && <img src={item.creative_url} alt="Creative" loading="lazy" className="mt-2 rounded-lg max-h-40 object-cover border border-[#E2E8F0]" />}
          {item.destination_url && <p className="text-[12px] text-[#64748B] mt-2 break-all">Link: {item.destination_url}</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 mt-3">
        <Button size="sm" Icon={Check} onClick={() => onAct(item, 'approve')}>Approve</Button>
        <Button size="sm" variant="outline" Icon={X} onClick={() => onAct(item, 'reject')}>Reject</Button>
        {kind === 'business' && item.verification_status !== 'verified' && <Button size="sm" variant="secondary" Icon={BadgeCheck} onClick={() => onAct(item, 'verify')}>Approve and verify</Button>}
        {kind === 'business' && <Button size="sm" variant="ghost" Icon={Ban} onClick={() => onAct(item, 'suspend')} className="!text-red-600">Suspend</Button>}
      </div>
    </Card>
  );
}

function Moderation({ adminId, onChanged }) {
  const [kind, setKind] = useState('business');
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState(null);       // { item, decision }
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => { setRows(null); setError(''); try { setRows(await adminQueue(kind)); } catch (e) { setError(e.message); setRows([]); } }, [kind]);
  useEffect(() => { load(); }, [load]);

  const confirm = async () => {
    const { item, decision } = sheet;
    if ((decision === 'reject' || decision === 'suspend') && note.trim().length < 5) { setError('Add a short reason so the owner knows what to fix.'); return; }
    setBusy(true); setError('');
    try {
      if (kind === 'business') {
        // approve / reject go through the audited RPC (kind `business` is supported); verification and suspension
        // have no RPC in the contract, so they remain admin-only direct updates enforced by RLS.
        if (decision === 'approve') await adminDecide('business', item.id, 'approve', note.trim());
        if (decision === 'verify')  { await adminDecide('business', item.id, 'approve', note.trim()); await adminSetBusinessState(item.id, { verification_status: 'verified' }, adminId); }
        if (decision === 'reject')  { await adminDecide('business', item.id, 'reject', note.trim()); await adminSetBusinessState(item.id, { is_published: false }, adminId); }
        if (decision === 'suspend') await adminSetBusinessState(item.id, { moderation_status: 'suspended', is_published: false }, adminId);
      } else {
        await adminDecide(kind, item.id, decision, note.trim());
      }
      setSheet(null); setNote(''); await load(); onChanged?.();
    } catch (e) { setError(e.message); }
    setBusy(false);
  };

  const verbs = { approve: 'Approve', verify: 'Approve and verify', reject: 'Reject', suspend: 'Suspend' };
  return (
    <div>
      <div className="flex gap-2 overflow-x-auto scrollbar-none pb-1">
        {MODERATION_KINDS.map((k) => (
          <button key={k} onClick={() => setKind(k)} className={`flex-shrink-0 px-3.5 py-2 rounded-full text-[12.5px] font-bold border ${kind === k ? 'bg-[#11152E] border-[#11152E] text-white' : 'bg-white border-[#E2E8F0] text-[#64748B]'}`}>{KIND_LABEL[k]}</button>
        ))}
      </div>
      {error && !sheet && <Notice tone="red" className="mt-3">{error}</Notice>}
      <div className="mt-3 space-y-3">
        {rows === null ? <SkeletonRows n={2} h="h-32" /> : rows.length === 0 ? <EmptyState Icon={ListChecks} title="Nothing waiting" text={`No ${KIND_LABEL[kind].toLowerCase()} need review right now.`} />
          : rows.map((it) => <QueueItem key={it.id} kind={kind} item={it} onAct={(item, decision) => { setSheet({ item, decision }); setNote(''); setError(''); }} />)}
      </div>
      <Sheet open={!!sheet} onClose={() => setSheet(null)} title={sheet ? `${verbs[sheet.decision]}: ${sheet.item.business_name || sheet.item.title}` : ''}>
        {sheet && (
          <>
            <Field label={sheet.decision === 'reject' || sheet.decision === 'suspend' ? 'Reason (shown to the owner)' : 'Note (optional)'} htmlFor="mn"><TextArea id="mn" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></Field>
            {error && <Notice tone="red" className="mb-3">{error}</Notice>}
            <Button full variant={sheet.decision === 'reject' || sheet.decision === 'suspend' ? 'danger' : 'primary'} loading={busy} onClick={confirm}>{verbs[sheet.decision]}</Button>
          </>
        )}
      </Sheet>
    </div>
  );
}

/* ── settings ──────────────────────────────────────────────────── */
function SettingsTab({ adminId }) {
  const [rows, setRows] = useState(null);
  const [vals, setVals] = useState({});
  const [saving, setSaving] = useState('');
  const [msg, setMsg] = useState({ tone: '', text: '' });

  useEffect(() => {
    getSettings().then((r) => { setRows(r); setVals(Object.fromEntries(SETTING_DEFS.map((d) => [d.key, String(settingValue(r, d.key))]))); })
      .catch((e) => { setRows([]); setMsg({ tone: 'red', text: e.message }); });
  }, []);

  const save = async (d) => {
    const n = Number(vals[d.key]);
    if (!Number.isFinite(n) || n < d.min || n > d.max) { setMsg({ tone: 'red', text: `${d.label}: enter a value between ${d.min} and ${d.max}.` }); return; }
    if (d.unit === 'KES' && !Number.isInteger(n)) { setMsg({ tone: 'red', text: `${d.label}: use whole shillings.` }); return; }
    setSaving(d.key); setMsg({ tone: '', text: '' });
    try { await saveSetting(d.key, n, adminId); setMsg({ tone: 'green', text: `${d.label} updated.` }); }
    catch (e) { setMsg({ tone: 'red', text: e.message }); }
    setSaving('');
  };

  if (rows === null) return <SkeletonRows n={3} h="h-28" />;
  const groups = [...new Set(SETTING_DEFS.map((d) => d.group))];
  return (
    <div>
      <Notice tone="blue">Changes apply to new transactions only. Past orders keep the rate they were created with.</Notice>
      {msg.text && <Notice tone={msg.tone} className="mt-3">{msg.text}</Notice>}
      {groups.map((g) => (
        <div key={g}>
          <SectionTitle>{g}</SectionTitle>
          <Card className="p-4">
            {SETTING_DEFS.filter((d) => d.group === g).map((d) => (
              <div key={d.key} className="flex items-end gap-2 mb-3 last:mb-0">
                <div className="flex-1"><Field label={`${d.label}${d.unit ? ` (${d.unit})` : ''}`} htmlFor={d.key}><TextInput id={d.key} inputMode="decimal" value={vals[d.key] ?? ''} onChange={(e) => setVals((v) => ({ ...v, [d.key]: e.target.value }))} /></Field></div>
                <Button size="sm" className="mb-4" loading={saving === d.key} onClick={() => save(d)}>Save</Button>
              </div>
            ))}
          </Card>
        </div>
      ))}
    </div>
  );
}

/* ── finance ───────────────────────────────────────────────────── */
const FIN_TABLES = [
  ['commerce_payment_intents', 'Payments'], ['financial_ledger', 'Ledger'], ['commission_entries', 'Commissions'],
  ['seller_settlements', 'Settlements'], ['commerce_disputes', 'Disputes'], ['affiliate_conversions', 'Affiliate'],
];

function FinanceRow({ table, r, onAct }) {
  const amount = r.amount ?? r.gross_amount ?? r.net_amount ?? r.commission_amount;
  const label = r.entry_type || r.module || r.reason || r.entity_type || table.replace(/_/g, ' ');
  return (
    <Card className="p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[#111827] font-bold text-[13.5px] capitalize truncate">{String(label).replace(/_/g, ' ')}</p>
          <p className="text-[#94A3B8] text-[11px] mt-0.5 font-mono truncate">{r.id}</p>
          <p className="text-[#94A3B8] text-[11px]">{formatDate(r.created_at, true)}</p>
        </div>
        <div className="text-right flex-shrink-0">
          {amount != null && <p className="text-[#111827] font-black text-[14px] tabular-nums">{formatMoney(amount, r.currency)}</p>}
          {r.status && <StatusBadge status={r.status} />}
        </div>
      </div>
      {table === 'seller_settlements' && ['requested', 'pending'].includes(r.status) && (
        <div className="flex gap-2 mt-3">
          <Button size="sm" onClick={() => onAct('settle_approve', r)}>Approve</Button>
          <Button size="sm" variant="outline" onClick={() => onAct('settle_reject', r)}>Reject</Button>
        </div>
      )}
      {table === 'affiliate_conversions' && r.status === 'pending' && (
        <div className="flex gap-2 mt-3">
          <Button size="sm" onClick={() => onAct('conv_approve', r)}>Approve</Button>
          <Button size="sm" variant="outline" onClick={() => onAct('conv_reject', r)}>Reject</Button>
        </div>
      )}
      {table === 'commerce_disputes' && ['open', 'under_review'].includes(r.status) && (
        <div className="flex gap-2 mt-3">
          <Button size="sm" variant="outline" onClick={() => onAct('dispute_buyer', r)}>Refund buyer</Button>
          <Button size="sm" variant="outline" onClick={() => onAct('dispute_seller', r)}>Side with seller</Button>
        </div>
      )}
    </Card>
  );
}

function Finance() {
  const [table, setTable] = useState(FIN_TABLES[0][0]);
  const [rows, setRows] = useState(null);
  const [summary, setSummary] = useState(undefined);
  const [error, setError] = useState('');
  const [act, setAct] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { adminRevenueSummary().then(setSummary).catch(() => setSummary(null)); }, []);
  const load = useCallback(async () => { setRows(null); setError(''); try { setRows(await adminList(table, { limit: 100 })); } catch (e) { setError(e.message); setRows([]); } }, [table]);
  useEffect(() => { load(); }, [load]);

  const submit = async () => {
    setBusy(true); setError('');
    try {
      const { kind, r } = act;
      if (kind === 'settle_approve') await adminReviewSettlement(r.id, 'approved', text.trim(), null);
      if (kind === 'settle_reject')  await adminReviewSettlement(r.id, 'rejected', null, text.trim());
      if (kind === 'conv_approve')   await adminReviewConversion(r.id, 'approve', text.trim());
      if (kind === 'conv_reject')    await adminReviewConversion(r.id, 'reject', text.trim());
      if (kind === 'dispute_buyer')  await adminResolveDispute(r.id, 'refund_buyer', text.trim());
      if (kind === 'dispute_seller') await adminResolveDispute(r.id, 'release_to_seller', text.trim());
      setAct(null); setText(''); await load();
    } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const titles = { conv_approve: 'Approve commission', conv_reject: 'Reject commission', settle_approve: 'Approve settlement', settle_reject: 'Reject settlement', dispute_buyer: 'Refund the buyer', dispute_seller: 'Resolve in favour of the seller' };

  return (
    <div>
      {summary ? (
        <div className="grid grid-cols-2 gap-3 mb-4">
          <StatCard label="Gross revenue" value={formatMoney(summary.gross)} Icon={Landmark} />
          <StatCard label="Platform commission" value={formatMoney(summary.commission)} Icon={Landmark} />
          <StatCard label="Pending settlements" value={formatMoney(summary.pending_settlements)} />
          <StatCard label="Open disputes" value={summary.open_disputes ?? 0} />
        </div>
      ) : summary === null ? <Notice tone="amber" className="mb-4">Revenue analytics will appear here once the server summary function is enabled.</Notice> : null}
      <Notice tone="blue" className="mb-3">Settlements are recorded for manual payout. No automatic M-Pesa payout is performed.</Notice>
      <Tabs tabs={FIN_TABLES.map(([k, l]) => [k, l])} value={table} onChange={setTable} />
      {error && !act && <Notice tone="red" className="mt-3">{error}</Notice>}
      <div className="mt-3 space-y-2.5">
        {rows === null ? <SkeletonRows n={3} h="h-20" /> : rows.length === 0 ? <EmptyState Icon={Landmark} title="No records yet" text="Records appear here as transactions are processed." />
          : rows.map((r) => <FinanceRow key={r.id} table={table} r={r} onAct={(kind, row) => { setAct({ kind, r: row }); setText(''); setError(''); }} />)}
      </div>
      <Sheet open={!!act} onClose={() => setAct(null)} title={act ? titles[act.kind] : ''}>
        {act && (
          <>
            <Field label={act.kind === 'settle_approve' ? 'Payout reference (M-Pesa receipt or bank reference)' : act.kind === 'conv_approve' ? 'Review note' : 'Reason'} htmlFor="fa">
              <TextArea id="fa" rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} /></Field>
            {error && <Notice tone="red" className="mb-3">{error}</Notice>}
            <Button full loading={busy} disabled={text.trim().length < 3} onClick={submit}>Confirm</Button>
          </>
        )}
      </Sheet>
    </div>
  );
}

/* ── overview ──────────────────────────────────────────────────── */
function Overview({ counts, onGo }) {
  return (
    <div>
      <SectionTitle>Waiting for review</SectionTitle>
      <div className="grid grid-cols-2 gap-3">
        {MODERATION_KINDS.map((k) => <StatCard key={k} label={KIND_LABEL[k]} value={counts[k] ?? '…'} hint={counts[k] ? 'Needs a decision' : 'All clear'} />)}
      </div>
      <Button variant="secondary" full className="mt-4" onClick={() => onGo('moderation')}>Open review queues</Button>
    </div>
  );
}

export default function MonetisationAdmin() {
  useAdminGuard('admin');
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const [tab, setTab] = useState('overview');
  const [counts, setCounts] = useState({});
  const isAdmin = ['admin', 'blink'].includes(profile?.role);

  const loadCounts = useCallback(async () => {
    const entries = await Promise.all(MODERATION_KINDS.map(async (k) => [k, await adminCount(k).catch(() => 0)]));
    setCounts(Object.fromEntries(entries));
  }, []);
  useEffect(() => { if (isAdmin) loadCounts(); }, [isAdmin, loadCounts]);

  if (!isAdmin) return <Page><PageHeader title="Monetisation" onBack={() => goBack(navigate, '/')} /><div className="px-4 pt-4"><Notice tone="red">You do not have access to this area.</Notice></div></Page>;
  const total = Object.values(counts).reduce((n, c) => n + (c || 0), 0);

  return (
    <Page narrow={false}>
      <PageHeader title="Monetisation" subtitle="Approvals, settings and financial records" onBack={() => goBack(navigate, '/admin')}
        action={<button onClick={loadCounts} aria-label="Refresh" className="text-[#CBD5E1] hover:text-white p-1"><RefreshCw size={18} strokeWidth={1.75} /></button>} />
      <div className="px-4 pt-4 max-w-[720px] mx-auto">
        <Tabs value={tab} onChange={setTab} badge={{ moderation: total }}
          tabs={[['overview', 'Overview'], ['moderation', 'Reviews'], ['settings', 'Settings'], ['finance', 'Finance'], ['growth', 'Growth'], ['backend', 'Backend']]} />
        <div className="mt-4">
          {tab === 'overview' && <Overview counts={counts} onGo={setTab} />}
          {tab === 'moderation' && <Moderation adminId={user.id} onChanged={loadCounts} />}
          {tab === 'settings' && <SettingsTab adminId={user.id} />}
          {tab === 'finance' && <Finance />}
          {tab === 'growth' && <GrowthAdmin />}
          {tab === 'backend' && <ContractCheck />}
        </div>
        <p className="text-center text-[#94A3B8] text-[11px] mt-8 flex items-center justify-center gap-1.5"><ShieldCheck size={12} strokeWidth={1.75} /> Admin actions are validated by the database</p>
      </div>
    </Page>
  );
}

