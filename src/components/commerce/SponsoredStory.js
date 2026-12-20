// src/components/commerce/SponsoredStory.js
// A clearly labelled sponsored circle in the Stories rail. Tapping opens a sheet with the creative and a link.
import { memo, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { recordSponsoredEvent } from '../../lib/commerceApi';
import { safeDestination } from '../../utils/commerceUtils';
import { BusinessAvatar, Sheet, Button } from './ui';

const dayKey = () => new Date().toISOString().slice(0, 10).replace(/-/g, '');

function SponsoredStory({ campaign, viewerId }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const seen = useRef(false);
  const dest = safeDestination(campaign.destination_url);
  const business = { business_name: campaign.business_name, logo_url: campaign.logo_url || campaign.creative_url };

  useEffect(() => {
    const el = ref.current;
    if (!el || seen.current || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !seen.current) { seen.current = true; recordSponsoredEvent(campaign.id, 'impression', `imp:${viewerId || 'anon'}:${dayKey()}`); io.disconnect(); }
    }, { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, [campaign.id, viewerId]);

  const go = () => {
    recordSponsoredEvent(campaign.id, 'click', `clk:${viewerId || 'anon'}:${campaign.id}:${Date.now().toString(36)}`);
    setOpen(false);
    if (!dest) { if (campaign.business_slug) navigate(`/directory/${campaign.business_slug}`); return; }
    if (dest.type === 'internal') navigate(dest.url); else window.open(dest.url, '_blank', 'noopener,noreferrer');
  };

  return (
    <>
      <div ref={ref} className="flex flex-col items-center gap-1.5 flex-shrink-0" style={{ width: 68 }}>
        <button onClick={() => setOpen(true)} aria-label={`Sponsored: ${campaign.business_name}`} className="rounded-full p-[2px] bg-gradient-to-br from-[#CBD5E1] to-[#94A3B8] active:scale-95 transition-transform">
          <span className="block rounded-full bg-white p-[2px]"><BusinessAvatar business={business} size={56} /></span>
        </button>
        <span className="text-[10.5px] font-semibold leading-none text-[#64748B] truncate max-w-full">Sponsored</span>
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title={campaign.business_name}>
        <p className="text-[#64748B] text-[11px] font-semibold uppercase tracking-wide mb-2">Sponsored</p>
        {campaign.creative_url && <img src={campaign.creative_url} alt={campaign.title} className="w-full rounded-xl object-cover max-h-[320px]" />}
        <p className="text-[#111827] font-bold text-[15px] mt-3">{campaign.title}</p>
        {campaign.description && <p className="text-[#475569] text-[13.5px] leading-snug mt-1">{campaign.description}</p>}
        <Button full Icon={ArrowUpRight} className="mt-4" onClick={go}>{dest?.type === 'external' ? 'Visit' : 'View'}</Button>
      </Sheet>
    </>
  );
}
export default memo(SponsoredStory);
