// src/pages/commerce/DigitalLibrary.js
// The buyer's purchases. Downloads are requested from the server each time (short-lived signed links).
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, PackageOpen, ExternalLink } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { myDigitalOrders, requestDelivery } from '../../lib/commerceModulesApi';
import { formatDate } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, StatusBadge, Notice, Button, EmptyState, SkeletonRows } from '../../components/commerce/ui';
import { useAction } from '../../components/commerce/hooks';

const NOT_READY = ['created', 'pending', 'awaiting_payment', 'processing', 'failed', 'cancelled', 'refunded'];

export default function DigitalLibrary() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState('');
  const [links, setLinks] = useState({});
  const [busyId, setBusyId] = useState('');
  const [run] = useAction();

  useEffect(() => { if (user?.id) myDigitalOrders(user.id).then(setOrders).catch((e) => { setError(e.message); setOrders([]); }); }, [user?.id]);

  const get = (o) => run(async () => {
    setError(''); setBusyId(o.id);
    try { const r = await requestDelivery(o.id); setLinks((l) => ({ ...l, [o.id]: r })); } catch (e) { setError(e.message); }
    setBusyId('');
  });

  return (
    <Page>
      <PageHeader title="My purchases" subtitle="Digital products you bought" onBack={() => goBack(navigate, '/commerce')} />
      <div className="px-4 pt-4">
        {error && <Notice tone="red" className="mb-3">{error}</Notice>}
        {orders === null ? <SkeletonRows n={3} /> : orders.length === 0 ? (
          <EmptyState Icon={PackageOpen} title="No purchases yet" text="Digital products you buy will appear here." action={<Button onClick={() => navigate('/commerce/digital-products')}>Browse products</Button>} />
        ) : (
          <div className="space-y-2.5">
            {orders.map((o) => {
              const ready = o.status && !NOT_READY.includes(o.status);
              const link = links[o.id];
              return (
                <Card key={o.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0"><p className="text-[#111827] font-bold text-[14.5px] break-words">{o.product?.title || 'Digital product'}</p>
                      <p className="text-[#94A3B8] text-[11.5px]">{formatDate(o.created_at, true)}</p></div>
                    {o.status && <StatusBadge status={o.status} />}
                  </div>
                  {link ? (
                    <a href={link.url} target="_blank" rel="noopener noreferrer" className="mt-3 flex items-center justify-center gap-2 bg-[#7C3AED] text-white font-bold rounded-xl py-3 text-[14px]"><ExternalLink size={16} />Open download{link.expiresIn ? ` (valid ${Math.round(link.expiresIn / 60)} min)` : ''}</a>
                  ) : (
                    <Button full className="mt-3" Icon={Download} disabled={!ready} loading={busyId === o.id} onClick={() => get(o)}>{ready ? 'Get download link' : 'Awaiting payment confirmation'}</Button>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </Page>
  );
}
