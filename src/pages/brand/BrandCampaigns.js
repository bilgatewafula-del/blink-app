// src/pages/brand/BrandCampaigns.js — brands: your creator campaigns.
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Handshake, Plus, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { listMyBrandCampaigns } from '../../lib/marketApi';
import { getMyBusinesses } from '../../lib/commerceApi';
import { formatMoney, formatDate } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, StatusBadge, Notice, Button, EmptyState, SkeletonRows } from '../../components/commerce/ui';

export default function BrandCampaigns() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [rows, setRows] = useState(null);
  const [hasBiz, setHasBiz] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => { if (user?.id) Promise.all([listMyBrandCampaigns(user.id), getMyBusinesses(user.id)]).then(([c, b]) => { setRows(c); setHasBiz(b.length > 0); }).catch((e) => { setError(e.message); setRows([]); }); }, [user?.id]);
  return (
    <Page>
      <PageHeader title="Creator campaigns" subtitle="Partner with B-Link creators" onBack={() => goBack(navigate, '/business')} action={hasBiz && <Button size="sm" Icon={Plus} onClick={() => navigate('/business/brand/new')}>New</Button>} />
      <div className="px-4 pt-4">
        {error && <Notice tone="red" className="mb-3">{error}</Notice>}
        {rows === null ? <SkeletonRows n={3} /> : !hasBiz ? <EmptyState Icon={Handshake} title="Create a business profile first" text="Campaigns run under your business profile." action={<Button onClick={() => navigate('/business/profile')}>Create business profile</Button>} />
          : rows.length === 0 ? <EmptyState Icon={Handshake} title="No campaigns yet" text="Brief creators, review applications and approve their work." action={<Button Icon={Plus} onClick={() => navigate('/business/brand/new')}>Create campaign</Button>} />
          : <div className="space-y-2.5">{rows.map((c) => (
            <Card key={c.id} as="button" onClick={() => navigate(`/business/brand/${c.id}`)} className="p-3.5 flex items-center gap-3">
              <div className="min-w-0 flex-1 text-left"><div className="flex items-start justify-between gap-2"><p className="text-[#111827] font-bold text-[14.5px] truncate">{c.title}</p><StatusBadge status={c.status} /></div>
                <p className="text-[#64748B] text-[12px] mt-0.5">{formatMoney(c.budget_total, c.currency)} · created {formatDate(c.created_at)}</p></div>
              <ChevronRight size={18} strokeWidth={1.75} className="text-[#94A3B8] flex-shrink-0" /></Card>))}</div>}
      </div>
    </Page>
  );
}
