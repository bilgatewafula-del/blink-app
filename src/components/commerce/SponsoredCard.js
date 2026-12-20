// src/components/commerce/SponsoredCard.js
// A clearly labelled sponsored placement. Impressions are reported once the card is at least half visible
// for a second; clicks are reported when the visitor opens the destination. The server decides whether an
// event is billable (budget, duplicates, schedule); this component only reports what the viewer saw.
import { memo, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, BadgeCheck } from 'lucide-react';
import { recordSponsoredEvent } from '../../lib/commerceApi';
import { safeDestination } from '../../utils/commerceUtils';
import { BusinessAvatar } from './ui';

const dayKey = () => new Date().toISOString().slice(0, 10).replace(/-/g, '');

function SponsoredCard({ campaign, viewerId }) {
  const navigate = useNavigate();
  const ref = useRef(null);
  const seen = useRef(false);
  const dest = safeDestination(campaign.destination_url);
  const business = { business_name: campaign.business_name, logo_url: campaign.logo_url };

  useEffect(() => {
    const el = ref.current;
    if (!el || seen.current || typeof IntersectionObserver === 'undefined') return undefined;
    let timer = null;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
        timer = setTimeout(() => {
          if (seen.current) return;
          seen.current = true;
          // one impression per viewer, campaign and day (the server also de-duplicates)
          recordSponsoredEvent(campaign.id, 'impression', `imp:${viewerId || 'anon'}:${dayKey()}`);
          io.disconnect();
        }, 1000);
      } else if (timer) { clearTimeout(timer); timer = null; }
    }, { threshold: [0.5] });
    io.observe(el);
    return () => { if (timer) clearTimeout(timer); io.disconnect(); };
  }, [campaign.id, viewerId]);

  const open = () => {
    recordSponsoredEvent(campaign.id, 'click', `clk:${viewerId || 'anon'}:${campaign.id}:${Date.now().toString(36)}`);
    if (!dest) { if (campaign.business_slug) navigate(`/directory/${campaign.business_slug}`); return; }
    if (dest.type === 'internal') navigate(dest.url);
    else window.open(dest.url, '_blank', 'noopener,noreferrer');
  };

  return (
    <article ref={ref} aria-label="Sponsored" className="bg-white border-y border-[#E2E8F0] sm:border sm:rounded-2xl sm:mx-0 mb-2.5 overflow-hidden">
      <div className="flex items-center gap-3 px-4 pt-3.5">
        <BusinessAvatar business={business} size={38} />
        <div className="min-w-0 flex-1">
          <p className="text-[#111827] font-bold text-[14px] leading-tight truncate flex items-center gap-1">
            {campaign.business_name}
            {campaign.business_verified && <BadgeCheck size={14} strokeWidth={1.75} className="text-[#7C3AED] flex-shrink-0" aria-label="Verified business" />}
          </p>
          <p className="text-[#64748B] text-[11px] font-semibold tracking-wide uppercase">Sponsored</p>
        </div>
      </div>
      {campaign.description && <p className="px-4 pt-3 text-[#111827] text-[14px] leading-snug">{campaign.description}</p>}
      {campaign.creative_url && (
        <button onClick={open} className="block w-full mt-3 bg-[#F1F5F9]" aria-label={`Open ${campaign.title}`}>
          <img src={campaign.creative_url} alt={campaign.title} loading="lazy" decoding="async" className="w-full max-h-[420px] object-cover" />
        </button>
      )}
      <button onClick={open} className="w-full flex items-center justify-between gap-3 px-4 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] active:bg-[#F1F5F9]">
        <span className="text-[#111827] font-bold text-[13.5px] text-left truncate">{campaign.title}</span>
        <span className="flex items-center gap-1 text-[#6D28D9] font-bold text-[12.5px] flex-shrink-0">{dest?.type === 'external' ? 'Visit' : 'View'}<ArrowUpRight size={15} strokeWidth={1.75} /></span>
      </button>
    </article>
  );
}

export default memo(SponsoredCard);
