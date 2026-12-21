// src/pages/growth/Challenges.js — public list of live brand challenges.
import { useNavigate } from 'react-router-dom';
import { Sparkles, Trophy, ChevronRight, Hash } from 'lucide-react';
import { goBack } from '../../lib/nav';
import useLoad from '../../hooks/useLoad';
import { liveChallenges } from '../../lib/growthApi';
import { formatDate } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, EmptyState } from '../../components/commerce/ui';
import ViewState from '../../components/growth/ViewState';

export default function Challenges() {
  const navigate = useNavigate();
  const { data, loading, error, unavailable, reload } = useLoad(() => liveChallenges(30, 0), []);
  return (
    <Page>
      <PageHeader title="Challenges" subtitle="Join, post and win" onBack={() => goBack(navigate, '/')} />
      <div className="px-4 pt-4 pb-6">
        <ViewState loading={loading} error={error} unavailable={unavailable} onRetry={reload} rows={3} unavailableText="Brand challenges are launching soon.">
          {(data || []).length === 0 ? <EmptyState Icon={Trophy} title="No live challenges" text="New brand challenges appear here. Check back soon." /> : (
            <div className="space-y-3">
              {data.map((c) => (
                <Card key={c.id} as="button" onClick={() => navigate(`/challenges/${c.id}`)} className="overflow-hidden">
                  {c.cover_url && <img src={c.cover_url} alt="" loading="lazy" className="w-full h-32 object-cover bg-[#F1F5F9]" />}
                  <div className="p-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#7C3AED]/10 text-[#6D28D9] flex items-center justify-center flex-shrink-0"><Sparkles size={20} strokeWidth={1.6} /></div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[#64748B] text-[10.5px] font-bold uppercase tracking-wider truncate">Sponsored{c.sponsor_name ? ` · ${c.sponsor_name}` : ''}</p>
                      <p className="text-[#111827] font-extrabold text-[15px] leading-snug break-words">{c.title}</p>
                      <p className="text-[#6D28D9] text-[12.5px] font-bold flex items-center gap-1"><Hash size={12} />{c.hashtag}{c.ends_at ? <span className="text-[#94A3B8] font-medium"> · ends {formatDate(c.ends_at)}</span> : null}</p>
                    </div>
                    <ChevronRight size={18} className="text-[#94A3B8] flex-shrink-0" />
                  </div>
                </Card>
              ))}
            </div>
          )}
        </ViewState>
      </div>
    </Page>
  );
}
