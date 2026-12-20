// src/pages/business/SponsoredCampaigns.js
// List of the owner's sponsored campaigns.
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Megaphone, Plus, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { listMyCampaigns, getMyBusinesses } from '../../lib/commerceApi';
import { formatMoney, formatDate, PLACEMENTS } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, StatusBadge, Notice, Button, EmptyState, SkeletonRows } from '../../components/commerce/ui';

export default function SponsoredCampaigns() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [rows, setRows] = useState(null);
  const [hasBusiness, setHasBusiness] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user?.id) return;
    Promise.all([listMyCampaigns(user.id), getMyBusinesses(user.id)])
      .then(([c, b]) => { setRows(c); setHasBusiness(b.length > 0); })
      .catch((e) => { setError(e.message); setRows([]); });
  }, [user?.id]);

  return (
    <Page>
      <PageHeader title="Sponsored campaigns" subtitle="Promote your business on B-Link" onBack={() => goBack(navigate, '/business')}
        action={hasBusiness && <Button size="sm" Icon={Plus} onClick={() => navigate('/business/campaigns/new')}>New</Button>} />
      <div className="px-4 pt-4">
        {error && <Notice tone="red" className="mb-3">{error}</Notice>}
        {rows === null ? <SkeletonRows n={3} /> : !hasBusiness ? (
          <EmptyState Icon={Megaphone} title="Create a business profile first" text="Campaigns are linked to a business profile so customers know who is advertising." action={<Button onClick={() => navigate('/business/profile')}>Create business profile</Button>} />
        ) : rows.length === 0 ? (
          <EmptyState Icon={Megaphone} title="No campaigns yet" text="Reach more customers with a clearly labelled sponsored post in the feed. You only pay for the budget you set." action={<Button Icon={Plus} onClick={() => navigate('/business/campaigns/new')}>Create campaign</Button>} />
        ) : (
          <div className="space-y-2.5">
            {rows.map((c) => (
              <Card key={c.id} as="button" onClick={() => navigate(`/business/campaigns/${c.id}`)} className="p-4">
                <div className="flex items-start gap-3">
                  {c.creative_url ? <img src={c.creative_url} alt="" loading="lazy" className="w-14 h-14 rounded-xl object-cover bg-[#F1F5F9] flex-shrink-0" />
                    : <div className="w-14 h-14 rounded-xl bg-[#7C3AED]/10 flex items-center justify-center flex-shrink-0"><Megaphone size={20} strokeWidth={1.75} className="text-[#6D28D9]" /></div>}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2"><p className="text-[#111827] font-bold text-[14.5px] truncate">{c.title}</p><StatusBadge status={c.status} /></div>
                    <p className="text-[#64748B] text-[12px] mt-0.5">{PLACEMENTS[c.placement]?.label} · {formatMoney(c.total_budget, c.currency)}</p>
                    <p className="text-[#94A3B8] text-[11.5px] mt-0.5">{c.starts_at ? `${formatDate(c.starts_at)} – ${c.ends_at ? formatDate(c.ends_at) : 'open-ended'}` : `Created ${formatDate(c.created_at)}`}</p>
                  </div>
                  <ChevronRight size={18} strokeWidth={1.75} className="text-[#94A3B8] flex-shrink-0 self-center" />
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </Page>
  );
}
