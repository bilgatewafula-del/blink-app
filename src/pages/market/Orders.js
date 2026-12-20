// src/pages/market/Orders.js — service orders as buyer or seller.
import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Receipt, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { listMyOrders } from '../../lib/marketApi';
import { formatMoney, formatDate } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, StatusBadge, Tabs, Notice, EmptyState, SkeletonRows, Button } from '../../components/commerce/ui';

export default function Orders() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const tab = params.get('tab') === 'seller' ? 'seller' : 'buyer';
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { if (!user?.id) return; setRows(null); listMyOrders(user.id, tab).then(setRows).catch((e) => { setError(e.message); setRows([]); }); }, [user?.id, tab]);
  return (
    <Page>
      <PageHeader title="Orders" onBack={() => goBack(navigate, '/services')} />
      <div className="px-4 pt-4">
        <Tabs tabs={[['buyer', 'My purchases'], ['seller', 'Orders received']]} value={tab} onChange={(t) => setParams({ tab: t })} />
        {error && <Notice tone="red" className="mt-3">{error}</Notice>}
        <div className="mt-3">{rows === null ? <SkeletonRows n={3} h="h-24" /> : rows.length === 0
          ? <EmptyState Icon={Receipt} title="No orders yet" text={tab === 'buyer' ? 'Services you buy will appear here.' : 'Orders from customers will appear here.'} action={tab === 'buyer' && <Button onClick={() => navigate('/services')}>Browse services</Button>} />
          : <div className="space-y-2.5">{rows.map((o) => (
            <Card key={o.id} as="button" onClick={() => navigate(`/orders/${o.id}`)} className="p-3.5 flex items-center gap-3">
              <div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><p className="text-[#111827] font-bold text-[14px] truncate">{o.service_listings?.title || 'Service order'}</p><StatusBadge status={o.status} /></div>
                <p className="text-[#64748B] text-[12px] mt-0.5 truncate">{o.business_profiles?.business_name} · {formatDate(o.created_at)}</p>
                <p className="text-[#111827] font-black text-[14px] mt-1">{formatMoney(tab === 'seller' ? o.seller_amount : o.subtotal, o.currency)}{tab === 'seller' && <span className="text-[#94A3B8] font-semibold text-[11px]"> your earnings</span>}</p></div>
              <ChevronRight size={18} strokeWidth={1.75} className="text-[#94A3B8] flex-shrink-0" />
            </Card>))}</div>}</div>
      </div>
    </Page>
  );
}
