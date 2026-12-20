// src/pages/affiliate/AffiliateHub.js — earn commission by referring customers to businesses.
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Link2, Copy, Check, Share2, Percent, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { listOpenPrograms, joinProgram, myAffiliateLinks, myConversions } from '../../lib/marketApi';
import { formatMoney, formatDate } from '../../utils/commerceUtils';
import { referralLink } from '../../utils/marketUtils';
import { Page, PageHeader, Card, SectionTitle, Tabs, StatusBadge, StatCard, Notice, Button, Sheet, TextInput, EmptyState, SkeletonRows, BusinessAvatar } from '../../components/commerce/ui';

const commissionLabel = (p) => (p.commission_type === 'percentage' ? `${Number(p.commission_value)}% of each verified sale` : `${formatMoney(p.commission_value, p.currency)} per verified sale`);

function LinkBox({ code }) {
  const [copied, setCopied] = useState(false);
  const link = referralLink(code);
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard unavailable */ } };
  const share = async () => { try { await navigator.share({ title: 'Join me on B-Link', url: link }); } catch { /* cancelled */ } };
  return (
    <div className="bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl p-3">
      <p className="text-[#111827] font-mono text-[13px] break-all">{link}</p>
      <div className="flex gap-2 mt-2.5"><Button size="sm" variant="secondary" Icon={copied ? Check : Copy} onClick={copy}>{copied ? 'Copied' : 'Copy link'}</Button>{typeof navigator !== 'undefined' && navigator.share && <Button size="sm" variant="outline" Icon={Share2} onClick={share}>Share</Button>}</div>
    </div>
  );
}

export default function AffiliateHub() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [tab, setTab] = useState('programs');
  const [q, setQ] = useState('');
  const [programs, setPrograms] = useState(null);
  const [links, setLinks] = useState(undefined);
  const [convs, setConvs] = useState(null);
  const [error, setError] = useState('');
  const [joining, setJoining] = useState('');
  const [shown, setShown] = useState(null);

  const loadPrograms = useCallback(async () => { try { setPrograms((await listOpenPrograms({ q })).rows); } catch (e) { setError(e.message); setPrograms([]); } }, [q]);
  useEffect(() => { const t = setTimeout(loadPrograms, 300); return () => clearTimeout(t); }, [loadPrograms]);
  const loadLinks = useCallback(async () => { try { setLinks(await myAffiliateLinks()); } catch (e) { setLinks(e.code === 'backend_unavailable' ? null : []); if (e.code !== 'backend_unavailable') setError(e.message); } }, []);
  useEffect(() => { loadLinks(); }, [loadLinks]);
  useEffect(() => { if (tab === 'earnings' && user?.id && convs === null) myConversions(user.id).then(setConvs).catch((e) => { setError(e.message); setConvs([]); }); }, [tab, user?.id, convs]);

  const join = async (p) => {
    setJoining(p.id); setError('');
    try { const r = await joinProgram(p.id); setShown({ program: p, code: r.referral_code }); loadLinks(); } catch (e) { setError(e.message); }
    setJoining('');
  };
  const codeFor = (p) => (links || []).find((l) => l.program_id === p.id)?.referral_code;

  return (
    <Page>
      <PageHeader title="Affiliate" subtitle="Earn by referring customers" onBack={() => goBack(navigate, '/')} action={<button onClick={() => navigate('/business/affiliate')} className="text-[#C4B5FD] text-[12.5px] font-bold">My programmes</button>} />
      <div className="px-4 pt-4">
        <Tabs tabs={[['programs', 'Programmes'], ['links', 'My links'], ['earnings', 'Earnings']]} value={tab} onChange={setTab} />
        {error && <Notice tone="red" className="mt-3">{error}</Notice>}

        {tab === 'programs' && (<>
          <div className="relative mt-3"><Search size={17} strokeWidth={1.75} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" /><TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search programmes" className="!pl-10" aria-label="Search programmes" maxLength={60} /></div>
          <div className="mt-3">{programs === null ? <SkeletonRows n={3} /> : programs.length === 0 ? <EmptyState Icon={Percent} title="No programmes yet" text="Businesses that offer commissions will appear here." /> : (
            <div className="space-y-2.5">{programs.map((p) => { const code = codeFor(p); return (
              <Card key={p.id} className="p-4"><div className="flex items-start gap-3"><BusinessAvatar business={p.business_profiles || { business_name: p.name }} size={44} />
                <div className="min-w-0 flex-1"><p className="text-[#111827] font-bold text-[14.5px]">{p.name}</p><p className="text-[#64748B] text-[12px]">{p.business_profiles?.business_name}</p><p className="text-[#6D28D9] font-black text-[13.5px] mt-1.5">{commissionLabel(p)}</p><p className="text-[#94A3B8] text-[11.5px] mt-0.5">{p.attribution_days}-day attribution</p></div></div>
                {p.description && <p className="text-[#475569] text-[13px] leading-snug mt-3">{p.description}</p>}{p.terms && <p className="text-[#94A3B8] text-[11.5px] leading-snug mt-2">Terms: {p.terms}</p>}
                <Button full size="sm" className="mt-3" variant={code ? 'secondary' : 'primary'} Icon={Link2} loading={joining === p.id} onClick={() => (code ? setShown({ program: p, code }) : join(p))}>{code ? 'Show my link' : 'Join and get my link'}</Button></Card>); })}</div>)}</div></>)}

        {tab === 'links' && (<div className="mt-3">{links === undefined ? <SkeletonRows n={2} /> : links === null ? <Notice tone="amber">Your referral links will appear here once the affiliate service is enabled.</Notice> : links.length === 0 ? <EmptyState Icon={Link2} title="No links yet" text="Join a programme to get your personal referral link." action={<Button onClick={() => setTab('programs')}>Browse programmes</Button>} />
          : <div className="space-y-3">{links.map((l) => (
            <Card key={l.referral_code} className="p-4"><p className="text-[#111827] font-bold text-[14.5px]">{l.program_name}</p>
              <div className="grid grid-cols-3 gap-2 my-3 text-center">{[['Clicks', l.clicks], ['Sign-ups', l.signups], ['Sales', l.conversions]].map(([k, n]) => <div key={k} className="bg-[#F8FAFC] rounded-lg py-2"><p className="font-black text-[16px] tabular-nums">{n ?? 0}</p><p className="text-[#64748B] text-[10.5px] font-semibold uppercase">{k}</p></div>)}</div>
              <LinkBox code={l.referral_code} />{l.approved_commission != null && <p className="text-[#64748B] text-[12.5px] mt-2.5">Approved commission: <b className="text-[#6D28D9]">{formatMoney(l.approved_commission, l.currency)}</b>{l.pending_commission ? ` · ${formatMoney(l.pending_commission, l.currency)} pending` : ''}</p>}</Card>))}</div>}</div>)}

        {tab === 'earnings' && (<div className="mt-3">{convs === null ? <SkeletonRows n={2} h="h-16" /> : convs.length === 0 ? <EmptyState Icon={Percent} title="No commissions yet" text="Commissions appear here after a referred customer completes a verified purchase." />
          : <><div className="grid grid-cols-2 gap-3 mb-3"><StatCard label="Approved" value={formatMoney(convs.filter((c) => ['approved', 'paid'].includes(c.status)).reduce((n, c) => n + Number(c.commission_amount), 0))} /><StatCard label="Pending" value={formatMoney(convs.filter((c) => c.status === 'pending').reduce((n, c) => n + Number(c.commission_amount), 0))} /></div>
            <SectionTitle>History</SectionTitle><div className="space-y-2">{convs.map((c) => (<Card key={c.id} className="p-3.5 flex items-center justify-between gap-3"><div><p className="text-[#111827] font-black text-[14.5px]">{formatMoney(c.commission_amount, c.currency)}</p><p className="text-[#94A3B8] text-[11.5px]">{formatDate(c.converted_at)} · sale {formatMoney(c.gross_amount, c.currency)}</p></div><StatusBadge status={c.status} /></Card>))}</div>
            <Notice tone="blue" className="mt-3">Commissions are paid only for verified purchases and after review. Self-referrals never earn commission.</Notice></>}</div>)}
      </div>
      <Sheet open={!!shown} onClose={() => setShown(null)} title="Your referral link">{shown && (<><p className="text-[#475569] text-[13.5px] mb-3">Share this link. When someone joins through it and buys from <b>{shown.program.business_profiles?.business_name || shown.program.name}</b>, you earn {commissionLabel(shown.program).toLowerCase()}.</p><LinkBox code={shown.code} /></>)}</Sheet>
    </Page>
  );
}
