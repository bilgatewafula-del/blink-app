// src/pages/brand/BrandDeals.js — creators: browse open brand campaigns and track applications.
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Handshake, BadgeCheck, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { listOpenBrandCampaigns, listMyApplications } from '../../lib/marketApi';
import { formatMoney, formatDate } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, StatusBadge, Tabs, TextInput, Button, Notice, EmptyState, SkeletonRows, BusinessAvatar } from '../../components/commerce/ui';

export default function BrandDeals() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [tab, setTab] = useState('open');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const [apps, setApps] = useState(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (p = 0, append = false) => {
    append ? setMore(true) : setOpen(null); setError('');
    try { const r = await listOpenBrandCampaigns({ q, page: p }); setOpen((x) => (append ? [...(x || []), ...r.rows] : r.rows)); setTotal(r.total); setPage(p); }
    catch (e) { setError(e.message); setOpen([]); }
    setMore(false);
  }, [q]);
  useEffect(() => { const t = setTimeout(() => load(0), 300); return () => clearTimeout(t); }, [load]);
  useEffect(() => { if (user?.id) listMyApplications(user.id).then(setApps).catch(() => setApps([])); }, [user?.id]);

  return (
    <Page>
      <PageHeader title="Brand deals" subtitle="Get paid to create for brands" onBack={() => goBack(navigate, '/')} action={<button onClick={() => navigate('/business/brand')} className="text-[#C4B5FD] text-[12.5px] font-bold">I’m a brand</button>} />
      <div className="px-4 pt-4">
        <Tabs tabs={[['open', 'Open campaigns'], ['mine', 'My applications']]} value={tab} onChange={setTab} badge={{ mine: apps?.filter((a) => ['accepted', 'shortlisted'].includes(a.status)).length || 0 }} />
        {error && <Notice tone="red" className="mt-3">{error}</Notice>}
        {tab === 'open' && (<>
          <div className="relative mt-3"><Search size={17} strokeWidth={1.75} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" /><TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search campaigns" className="!pl-10" aria-label="Search campaigns" maxLength={60} /></div>
          <div className="mt-3">{open === null ? <SkeletonRows n={3} /> : open.length === 0 ? <EmptyState Icon={Handshake} title="No open campaigns" text="New brand campaigns appear here. Check back soon." />
            : <div className="space-y-2.5">{open.map((c) => (
              <Card key={c.id} as="button" onClick={() => navigate(`/brand-deals/${c.id}`)} className="p-3.5 flex items-center gap-3">
                <BusinessAvatar business={c.business_profiles} size={46} />
                <div className="min-w-0 flex-1 text-left"><p className="text-[#111827] font-bold text-[14.5px] truncate">{c.title}</p>
                  <p className="text-[#64748B] text-[12px] truncate flex items-center gap-1">{c.business_profiles?.business_name}{c.business_profiles?.verification_status === 'verified' && <BadgeCheck size={13} strokeWidth={1.75} className="text-[#7C3AED]" />}</p>
                  <p className="text-[#6D28D9] font-black text-[13.5px] mt-1">{formatMoney(c.budget_total, c.currency)} budget</p></div>
                <ChevronRight size={18} strokeWidth={1.75} className="text-[#94A3B8] flex-shrink-0" /></Card>))}
              {open.length < total && <Button variant="outline" full loading={more} onClick={() => load(page + 1, true)}>Show more</Button>}</div>}</div></>)}
        {tab === 'mine' && (<div className="mt-3">{apps === null ? <SkeletonRows n={2} /> : apps.length === 0 ? <EmptyState Icon={Handshake} title="No applications yet" text="Apply to a campaign to start earning." action={<Button onClick={() => setTab('open')}>Browse campaigns</Button>} />
          : <div className="space-y-2.5">{apps.map((a) => (
            <Card key={a.id} as="button" onClick={() => navigate(`/brand-deals/${a.campaign_id}`)} className="p-3.5 text-left">
              <div className="flex items-start justify-between gap-2"><p className="text-[#111827] font-bold text-[14px] truncate">{a.brand_campaigns?.title}</p><StatusBadge status={a.status} /></div>
              <p className="text-[#64748B] text-[12px] mt-0.5">{a.brand_campaigns?.business_profiles?.business_name} · applied {formatDate(a.applied_at)}</p></Card>))}</div>}</div>)}
      </div>
    </Page>
  );
}
