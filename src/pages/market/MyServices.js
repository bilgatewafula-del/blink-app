// src/pages/market/MyServices.js — the seller's listings.
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, Plus, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { listMyServices } from '../../lib/marketApi';
import { getMyBusinesses } from '../../lib/commerceApi';
import { priceLabel } from '../../utils/marketUtils';
import { Page, PageHeader, Card, StatusBadge, Notice, Button, EmptyState, SkeletonRows } from '../../components/commerce/ui';

export default function MyServices() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [rows, setRows] = useState(null);
  const [hasBiz, setHasBiz] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!user?.id) return;
    Promise.all([listMyServices(user.id), getMyBusinesses(user.id)]).then(([s, b]) => { setRows(s); setHasBiz(b.length > 0); }).catch((e) => { setError(e.message); setRows([]); });
  }, [user?.id]);
  return (
    <Page>
      <PageHeader title="My services" subtitle="Listings you offer" onBack={() => goBack(navigate, '/business')}
        action={hasBiz && <Button size="sm" Icon={Plus} onClick={() => navigate('/business/services/new')}>New</Button>} />
      <div className="px-4 pt-4">
        {error && <Notice tone="red" className="mb-3">{error}</Notice>}
        <div className="flex gap-2 mb-3"><Button size="sm" variant="outline" onClick={() => navigate('/orders?tab=seller')}>Orders received</Button><Button size="sm" variant="outline" onClick={() => navigate('/business/earnings')}>Earnings</Button></div>
        {rows === null ? <SkeletonRows n={3} /> : !hasBiz ? <EmptyState Icon={Briefcase} title="Create a business profile first" text="Services are offered under a business profile." action={<Button onClick={() => navigate('/business/profile')}>Create business profile</Button>} />
          : rows.length === 0 ? <EmptyState Icon={Briefcase} title="No services yet" text="List a service and start receiving paid orders." action={<Button Icon={Plus} onClick={() => navigate('/business/services/new')}>List a service</Button>} />
          : <div className="space-y-2.5">{rows.map((s) => (
            <Card key={s.id} as="button" onClick={() => navigate(`/business/services/${s.id}`)} className="p-3.5 flex items-center gap-3">
              {s.media_urls?.[0] ? <img src={s.media_urls[0]} alt="" loading="lazy" className="w-14 h-14 rounded-xl object-cover flex-shrink-0" /> : <div className="w-14 h-14 rounded-xl bg-[#7C3AED]/10 flex items-center justify-center flex-shrink-0"><Briefcase size={20} strokeWidth={1.75} className="text-[#6D28D9]" /></div>}
              <div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><p className="text-[#111827] font-bold text-[14px] truncate">{s.title}</p><StatusBadge status={s.status} /></div>
                <p className="text-[#64748B] text-[12px] mt-0.5">{s.category} · {priceLabel(s)}</p></div>
              <ChevronRight size={18} strokeWidth={1.75} className="text-[#94A3B8] flex-shrink-0" />
            </Card>))}</div>}
      </div>
    </Page>
  );
}
