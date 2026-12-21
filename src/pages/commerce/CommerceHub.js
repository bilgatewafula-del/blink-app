// src/pages/commerce/CommerceHub.js
// Entry point for the eight commerce surfaces. Cards that need a business profile say so instead of failing.
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, PackageOpen } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { getMyBusinesses } from '../../lib/commerceApi';
import { Page, PageHeader, Card, SectionTitle, Button } from '../../components/commerce/ui';
import { ICONS } from './common';

const SECTIONS = [
  ['Grow your business', [
    { Icon: 'Megaphone', title: 'Sponsored campaigns', text: 'Fund and track paid placements.', path: '/business/campaigns', needsBiz: true },
    { Icon: 'Inbox', title: 'Business leads', text: 'Enquiries from customers, unlock contacts.', path: '/business/leads', needsBiz: true },
    { Icon: 'Wrench', title: 'Business tools', text: 'Subscribe to a plan for your business.', path: '/commerce/business-tools', needsBiz: true },
  ]],
  ['Sell and teach', [
    { Icon: 'Download', title: 'Digital products', text: 'Templates, e-books, software and more.', path: '/commerce/digital-products' },
    { Icon: 'GraduationCap', title: 'Workshops', text: 'Host or book live sessions.', path: '/commerce/workshops' },
    { Icon: 'Users', title: 'Paid communities', text: 'Join or run member-only groups.', path: '/commerce/communities' },
  ]],
  ['Earn and stand out', [
    { Icon: 'Palette', title: 'Shop', text: 'Frames, name styles, themes and usernames.', path: '/shop' },
    { Icon: 'Gift', title: 'Gift earnings', text: 'Gifts you received and M-Pesa withdrawals.', path: '/gifts' },
    { Icon: 'Rocket', title: 'Promote', text: 'Boost posts, videos, your profile and more.', path: '/promote' },
    { Icon: 'Crown', title: 'Premium perks', text: 'Scheduling, analytics and an ad-free feed.', path: '/perks' },
  ]],
  ['Brands', [
    { Icon: 'Sparkles', title: 'Brand challenges', text: 'Sponsor a hashtag challenge.', path: '/business/challenges', needsBiz: true },
    { Icon: 'PackageCheck', title: 'Starter bundles', text: 'Verification, listing and ads in one price.', path: '/business/bundles', needsBiz: true },
    { Icon: 'Trophy', title: 'Join a challenge', text: 'Post with a brand hashtag and win.', path: '/challenges' },
  ]],
  ['Support and opportunities', [
    { Icon: 'Gift', title: 'Creator tips', text: 'Send a tip to a creator you like.', path: '/commerce/tips' },
    { Icon: 'Briefcase', title: 'Jobs, classifieds and competitions', text: 'Browse, post and promote.', path: '/commerce/jobs' },
  ]],
];

export default function CommerceHub() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [bizCount, setBizCount] = useState(null);

  useEffect(() => {
    let off = false;
    if (user?.id) getMyBusinesses(user.id).then((b) => { if (!off) setBizCount(b.length); }).catch(() => { if (!off) setBizCount(0); });
    return () => { off = true; };
  }, [user?.id]);

  return (
    <Page>
      <PageHeader title="Commerce" subtitle="Sell, earn and promote on B-Link" onBack={() => goBack(navigate, '/')}
        action={<button onClick={() => navigate('/commerce/library')} className="text-[#CBD5E1] hover:text-white text-[12.5px] font-bold flex items-center gap-1.5"><PackageOpen size={17} strokeWidth={1.75} />Purchases</button>} />
      <div className="px-4 pt-4 pb-6">
        {SECTIONS.map(([title, cards]) => (
          <div key={title} className="mb-5">
            <SectionTitle>{title}</SectionTitle>
            <div className="space-y-2.5">
              {cards.map((c) => {
                const Icon = ICONS[c.Icon];
                const locked = c.needsBiz && bizCount === 0;
                return (
                  <Card key={c.title} as="button" onClick={() => navigate(locked ? '/business/profile' : c.path)} className="p-4 flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-[#7C3AED]/10 text-[#6D28D9] flex items-center justify-center flex-shrink-0"><Icon size={22} strokeWidth={1.6} /></div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[#111827] font-bold text-[14.5px]">{c.title}</p>
                      <p className="text-[#64748B] text-[12.5px] leading-snug">{locked ? 'Create a business profile to use this.' : c.text}</p>
                    </div>
                    <ChevronRight size={18} className="text-[#94A3B8] flex-shrink-0" />
                  </Card>
                );
              })}
            </div>
          </div>
        ))}
        {bizCount === 0 && <Button full variant="outline" onClick={() => navigate('/business/profile')}>Create a business profile</Button>}
        <button onClick={() => navigate('/commerce/fees')} className="w-full text-center text-[#6D28D9] font-bold text-[13px] mt-4">How fees work</button>
      </div>
    </Page>
  );
}
