// src/pages/commerce/common.js
import { Download, Users, GraduationCap, Briefcase, Tag, Trophy, Gift, Wrench, Megaphone, Inbox, Sparkles, Palette, Rocket, PackageCheck, Crown, Percent } from 'lucide-react';
import { formatMoney } from '../../utils/commerceUtils';
import { summarise, isFeatured } from '../../lib/commerceModules';
import { Card, StatusBadge, Pill } from '../../components/commerce/ui';

export const ICONS = { Download, Users, GraduationCap, Briefcase, Tag, Trophy, Gift, Wrench, Megaphone, Inbox, Sparkles, Palette, Rocket, PackageCheck, Crown, Percent };

export function priceLabel(modKey, item) {
  if (modKey === 'jobs') {
    const { compensation_min: lo, compensation_max: hi, currency } = item;
    if (lo != null && hi != null) return `${formatMoney(lo, currency)} – ${formatMoney(hi, currency)}`;
    if (lo != null) return `From ${formatMoney(lo, currency)}`;
    return null;
  }
  if (modKey === 'competitions') return item.sponsor_budget != null ? `Budget ${formatMoney(item.sponsor_budget, item.currency)}` : null;
  if (item.price == null) return modKey === 'classifieds' ? null : '—';
  return Number(item.price) === 0 ? 'Free' : formatMoney(item.price, item.currency);
}

export function ItemCard({ modKey, mod, item, onClick, showStatus }) {
  const Icon = ICONS[mod.icon] || Tag;
  const thumb = item.cover_url || item.image_urls?.[0];
  const price = priceLabel(modKey, item);
  return (
    <Card as="button" onClick={onClick} className="p-3.5 flex gap-3.5 items-start">
      {thumb
        ? <img src={thumb} alt="" loading="lazy" className="w-[68px] h-[68px] rounded-xl object-cover bg-[#F1F5F9] flex-shrink-0" />
        : <div className="w-[68px] h-[68px] rounded-xl bg-[#7C3AED]/10 text-[#6D28D9] flex items-center justify-center flex-shrink-0"><Icon size={26} strokeWidth={1.5} /></div>}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-[#111827] font-bold text-[14.5px] leading-snug line-clamp-2 break-words">{item.title}</p>
          {showStatus && <StatusBadge status={item.status} />}
        </div>
        <p className="text-[#64748B] text-[12px] mt-1 truncate">{summarise(modKey, item).join(' · ') || ' '}</p>
        <div className="flex items-center gap-2 mt-1.5">
          {price && <span className="text-[#6D28D9] font-extrabold text-[13px]">{price}</span>}
          {isFeatured(item) && <Pill tone="amber"><span className="inline-flex items-center gap-1"><Sparkles size={11} strokeWidth={2} />Featured</span></Pill>}
        </div>
      </div>
    </Card>
  );
}
