// src/pages/growth/Perks.js — what the current plan unlocks. Entitlements come from the server.
import { useNavigate } from 'react-router-dom';
import { CalendarClock, BarChart3, EyeOff, Clapperboard, Rocket, Check, Lock, Crown } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import useLoad from '../../hooks/useLoad';
import { getEntitlements } from '../../lib/growthApi';
import { getActivePlan, PLANS } from '../../utils/paymentUtils';
import { Page, PageHeader, Card, Button } from '../../components/commerce/ui';
import ViewState from '../../components/growth/ViewState';

export default function Perks() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { data: e, loading, error, unavailable, reload } = useLoad(getEntitlements, []);
  const plan = PLANS[getActivePlan(profile)] || PLANS.free;

  const perks = [
    { key: 'scheduling', Icon: CalendarClock, title: 'Schedule posts', text: 'Write now, publish at the perfect time.', on: !!e?.scheduling, path: '/schedule', cta: 'Schedule a post' },
    { key: 'analytics', Icon: BarChart3, title: 'Profile analytics', text: 'See views, growth and your best posts.', on: !!e?.analytics, path: '/analytics', cta: 'Open analytics' },
    { key: 'ads_free', Icon: EyeOff, title: 'Ad-free browsing', text: 'No sponsored cards in your feed or Discover.', on: !!e?.ads_free },
    { key: 'video', Icon: Clapperboard, title: 'Longer videos', text: e?.max_video_seconds ? `Upload B-Flash videos up to ${Math.floor(e.max_video_seconds / 60)} min ${e.max_video_seconds % 60 ? `${e.max_video_seconds % 60} s` : ''}.`.replace(' 0 s', '') : 'Upload longer B-Flash videos.', on: Number(e?.max_video_seconds || 0) > 180 },
    { key: 'story_reach_boost', Icon: Rocket, title: 'Extra story reach', text: 'Your stories are shown to more people.', on: !!e?.story_reach_boost },
  ];

  return (
    <Page>
      <PageHeader title="Premium perks" subtitle={`${plan.label} plan`} onBack={() => goBack(navigate, '/commerce')} />
      <div className="px-4 pt-4 pb-6">
        <ViewState loading={loading} error={error} unavailable={unavailable} onRetry={reload} unavailableText="Perks are being switched on. Check back shortly.">
          <div className="space-y-2.5">
            {perks.map((p) => (
              <Card key={p.key} className="p-4">
                <div className="flex items-start gap-3.5">
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${p.on ? 'bg-[#7C3AED]/10 text-[#6D28D9]' : 'bg-[#F1F5F9] text-[#94A3B8]'}`}><p.Icon size={22} strokeWidth={1.6} /></div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[#111827] font-bold text-[14.5px] flex items-center gap-2">{p.title}{p.on ? <Check size={15} className="text-green-600" aria-label="Included" /> : <Lock size={13} className="text-[#94A3B8]" aria-label="Locked" />}</p>
                    <p className="text-[#64748B] text-[12.5px] mt-0.5 leading-snug">{p.text}</p>
                    {p.on && p.path && <Button size="sm" variant="outline" className="mt-3" onClick={() => navigate(p.path)}>{p.cta}</Button>}
                  </div>
                </div>
              </Card>
            ))}
          </div>
          {perks.some((p) => !p.on) && <Button full className="mt-5" Icon={Crown} onClick={() => navigate('/subscription')}>See plans</Button>}
        </ViewState>
      </div>
    </Page>
  );
}
