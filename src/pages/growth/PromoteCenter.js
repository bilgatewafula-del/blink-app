// src/pages/growth/PromoteCenter.js
// One place to promote posts, videos, your profile, communities, products and workshops.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Megaphone, FileText, Film, UserRound, Users, Download, GraduationCap, BarChart3 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import useLoad from '../../hooks/useLoad';
import { myPromotableContent, myPromotions } from '../../lib/growthApi';
import { mine } from '../../lib/commerceModulesApi';
import { formatDate, formatCompact } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, Button, StatusBadge, EmptyState } from '../../components/commerce/ui';
import PromoteSheet from '../../components/growth/PromoteSheet';
import ViewState from '../../components/growth/ViewState';

const TABS = [
  ['post', 'Posts', FileText], ['flash_video', 'Videos', Film], ['profile', 'Profile', UserRound],
  ['community', 'Communities', Users], ['digital_product', 'Products', Download], ['workshop', 'Workshops', GraduationCap], ['mine', 'Results', BarChart3],
];
const MODS = { community: 'communities', digital_product: 'digital-products', workshop: 'workshops' };

function Row({ title, sub, thumb, onPromote }) {
  return (
    <Card className="p-3 flex items-center gap-3">
      {thumb ? <img src={thumb} alt="" loading="lazy" className="w-14 h-14 rounded-xl object-cover bg-[#F1F5F9] flex-shrink-0" /> : <div className="w-14 h-14 rounded-xl bg-[#7C3AED]/10 flex-shrink-0" />}
      <div className="min-w-0 flex-1"><p className="text-[#111827] font-bold text-[13.5px] line-clamp-2 break-words">{title}</p>{sub && <p className="text-[#94A3B8] text-[11.5px]">{sub}</p>}</div>
      <Button size="sm" Icon={Megaphone} onClick={onPromote}>Promote</Button>
    </Card>
  );
}

export default function PromoteCenter() {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const [tab, setTab] = useState('post');
  const [target, setTarget] = useState(null);
  const items = useLoad(() => {
    if (tab === 'mine' || tab === 'profile') return Promise.resolve([]);
    if (MODS[tab]) return mine(MODS[tab], user.id).then((r) => r.filter((x) => ['published', 'active'].includes(x.status)));
    return myPromotableContent(user.id, tab);
  }, [tab, user?.id]);
  const results = useLoad(() => (tab === 'mine' ? myPromotions() : Promise.resolve([])), [tab]);

  return (
    <Page>
      <PageHeader title="Promote" subtitle="Reach more people on B-Link" onBack={() => goBack(navigate, '/commerce')} />
      <div className="px-4 pt-3 pb-6">
        <div className="flex gap-2 overflow-x-auto pb-2" style={{ scrollbarWidth: 'none' }} role="tablist" aria-label="What to promote">
          {TABS.map(([k, l, Icon]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`px-3 py-2 rounded-full text-[12.5px] font-bold whitespace-nowrap flex-shrink-0 border inline-flex items-center gap-1.5 ${tab === k ? 'bg-[#7C3AED] border-[#7C3AED] text-white' : 'bg-white border-[#E2E8F0] text-[#475569]'}`}><Icon size={14} />{l}</button>
          ))}
        </div>
        <div className="mt-2">
          {tab === 'profile' && <Row title={profile?.display_name || 'Your profile'} sub={`@${profile?.username || ''}`} thumb={profile?.avatar_url} onPromote={() => setTarget({ type: 'profile', id: user.id, title: profile?.display_name || 'Your profile' })} />}
          {tab === 'mine' ? (
            <ViewState loading={results.loading} error={results.error} unavailable={results.unavailable} onRetry={results.reload}>
              {(results.data || []).length === 0 ? <EmptyState Icon={BarChart3} title="No promotions yet" text="Promote something to see its results here." /> : (
                <div className="space-y-2.5">{results.data.map((p) => (
                  <Card key={p.id} className="p-4">
                    <div className="flex items-start justify-between gap-3"><p className="text-[#111827] font-bold text-[14px] break-words min-w-0">{p.target_title || String(p.target_type).replace('_', ' ')}</p><StatusBadge status={p.status} /></div>
                    <p className="text-[#64748B] text-[12px] mt-0.5">{p.package_label}{p.ends_at ? ` · until ${formatDate(p.ends_at)}` : ''}</p>
                    <div className="grid grid-cols-2 gap-2 mt-3">
                      <div className="bg-[#F8FAFC] rounded-xl py-2 text-center"><p className="text-[#111827] font-extrabold">{formatCompact(p.impressions)}</p><p className="text-[#64748B] text-[11px]">Views</p></div>
                      <div className="bg-[#F8FAFC] rounded-xl py-2 text-center"><p className="text-[#111827] font-extrabold">{formatCompact(p.clicks)}</p><p className="text-[#64748B] text-[11px]">Clicks</p></div>
                    </div>
                  </Card>))}</div>
              )}
            </ViewState>
          ) : tab !== 'profile' && (
            <ViewState loading={items.loading} error={items.error} unavailable={items.unavailable} onRetry={items.reload}>
              {(items.data || []).length === 0 ? <EmptyState Icon={Megaphone} title="Nothing to promote here yet" text={MODS[tab] ? 'Only published items can be promoted.' : 'Publish something first, then come back.'} /> : (
                <div className="space-y-2.5">{items.data.map((it) => (
                  <Row key={it.id} title={it.title || it.caption || 'Untitled'} sub={formatDate(it.created_at)} thumb={it.cover_url || it.video_thumbnail || it.media_urls?.[0]}
                    onPromote={() => setTarget({ type: tab, id: it.id, title: it.title || it.caption || 'Untitled' })} />))}</div>
              )}
            </ViewState>
          )}
        </div>
      </div>
      <PromoteSheet target={target} onClose={() => setTarget(null)} />
    </Page>
  );
}
