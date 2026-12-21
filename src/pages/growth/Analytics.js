// src/pages/growth/Analytics.js — profile analytics (Pro and above; enforced by the server).
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, Heart, MessageCircle, UserPlus, Lock } from 'lucide-react';
import { goBack } from '../../lib/nav';
import { getAnalytics } from '../../lib/growthApi';
import { BackendUnavailable } from '../../lib/commerceApi';
import { formatCompact, formatDate } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, SectionTitle, Button, SkeletonRows } from '../../components/commerce/ui';
import ViewState from '../../components/growth/ViewState';

function Tile({ Icon, label, value }) {
  return <Card className="p-3.5"><Icon size={17} className="text-[#7C3AED] mb-1.5" strokeWidth={1.75} /><p className="text-[#111827] font-black text-[22px] leading-tight">{formatCompact(value)}</p><p className="text-[#64748B] text-[12px] font-semibold">{label}</p></Card>;
}

function Bars({ rows }) {
  const max = Math.max(1, ...rows.map((r) => Number(r.views) || 0));
  return (
    <div className="flex items-end gap-[3px] h-28" role="img" aria-label="Daily views chart">
      {rows.map((r) => <div key={r.day} title={`${formatDate(r.day)}: ${r.views}`} className="flex-1 min-w-[3px] rounded-t bg-[#7C3AED]/80" style={{ height: `${Math.max(4, ((Number(r.views) || 0) / max) * 100)}%` }} />)}
    </div>
  );
}

export default function Analytics() {
  const navigate = useNavigate();
  const [days, setDays] = useState(28);
  const [s, setS] = useState({ data: null, loading: true, error: '', locked: false, unavailable: false });
  const load = useCallback(async () => {
    setS((x) => ({ ...x, loading: true, error: '' }));
    try { setS({ data: await getAnalytics(days), loading: false, error: '', locked: false, unavailable: false }); }
    catch (e) { setS({ data: null, loading: false, error: e.message, locked: e.code === '42501', unavailable: e instanceof BackendUnavailable }); }
  }, [days]);
  useEffect(() => { load(); }, [load]);
  const d = s.data;

  return (
    <Page>
      <PageHeader title="Analytics" subtitle="How your profile is doing" onBack={() => goBack(navigate, '/perks')} />
      <div className="px-4 pt-4 pb-6">
        <div className="grid grid-cols-3 gap-1 bg-[#F1F5F9] p-1 rounded-xl mb-4" role="tablist" aria-label="Period">
          {[7, 28, 90].map((n) => <button key={n} role="tab" aria-selected={days === n} onClick={() => setDays(n)} className={`py-2 rounded-lg text-[13px] font-bold ${days === n ? 'bg-white text-[#6D28D9] shadow-sm' : 'text-[#64748B]'}`}>{n} days</button>)}
        </div>
        {s.locked ? (
          <Card className="p-8 text-center"><Lock size={28} className="mx-auto text-[#94A3B8] mb-2" strokeWidth={1.5} /><p className="text-[#111827] font-bold">Analytics is a Pro perk</p><p className="text-[#64748B] text-[13px] mt-1">Upgrade to see views, growth and your best posts.</p><Button className="mt-4 mx-auto" onClick={() => navigate('/subscription')}>See plans</Button></Card>
        ) : (
          <ViewState loading={s.loading} error={s.error} unavailable={s.unavailable} onRetry={load} rows={3}>
            {d && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Tile Icon={Eye} label="Views" value={d.views_total} /><Tile Icon={Heart} label="Likes" value={d.likes_total} />
                  <Tile Icon={MessageCircle} label="Comments" value={d.comments_total} /><Tile Icon={UserPlus} label="New followers" value={d.followers_gained} />
                </div>
                {(d.daily || []).length > 0 && <><SectionTitle>Daily views</SectionTitle><Card className="p-4"><Bars rows={d.daily} /></Card></>}
                {(d.top_posts || []).length > 0 && (
                  <><SectionTitle>Top posts</SectionTitle>
                    <div className="space-y-2.5">{d.top_posts.map((p) => (
                      <Card key={p.id} as="button" onClick={() => navigate(`/post/${p.id}`)} className="p-3.5">
                        <p className="text-[#111827] font-semibold text-[13.5px] line-clamp-2 break-words">{p.caption || 'Untitled post'}</p>
                        <p className="text-[#64748B] text-[12px] mt-1">{formatCompact(p.views)} views · {formatCompact(p.likes)} likes · {formatCompact(p.comments)} comments</p>
                      </Card>))}</div></>
                )}
              </>
            )}
          </ViewState>
        )}
        {s.loading && <div className="hidden"><SkeletonRows n={1} /></div>}
      </div>
    </Page>
  );
}
