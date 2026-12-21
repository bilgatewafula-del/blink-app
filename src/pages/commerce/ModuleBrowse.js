// src/pages/commerce/ModuleBrowse.js
// Browse (public, RLS-filtered to live items) and "Mine" (owner management) for one module.
import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useParams, Navigate } from 'react-router-dom';
import { Search, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { MODULES, OPPORTUNITY_TABS } from '../../lib/commerceModules';
import { browse, mine, PAGE_SIZE } from '../../lib/commerceModulesApi';
import { Page, PageHeader, Button, Notice, EmptyState, SkeletonRows, TextInput } from '../../components/commerce/ui';
import { ItemCard, ICONS } from './common';

export default function ModuleBrowse() {
  const { module: key } = useParams();
  const mod = MODULES[key];
  const navigate = useNavigate();
  const { user } = useAuth();
  const [view, setView] = useState('browse');
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const seq = useRef(0);

  useEffect(() => { const t = setTimeout(() => setTerm(q), 350); return () => clearTimeout(t); }, [q]);
  useEffect(() => { setView('browse'); setQ(''); setTerm(''); }, [key]);

  const load = useCallback(async (p = 0) => {
    if (!mod) return;
    const id = ++seq.current;
    if (p === 0) setLoading(true); else setMore(true);
    setError('');
    try {
      if (view === 'mine') { const r = await mine(key, user.id); if (id === seq.current) { setRows(r); setTotal(r.length); setPage(0); } }
      else {
        const r = await browse(key, { q: term, page: p });
        if (id === seq.current) { setRows((prev) => (p === 0 ? r.rows : [...prev, ...r.rows])); setTotal(r.total); setPage(p); }
      }
    } catch (e) { if (id === seq.current) setError(e.message); }
    if (id === seq.current) { setLoading(false); setMore(false); }
  }, [mod, key, view, term, user?.id]);
  useEffect(() => { load(0); }, [load]);

  if (!mod) return <Navigate to="/commerce" replace />;
  const Icon = ICONS[mod.icon];
  const inOpportunities = OPPORTUNITY_TABS.includes(key);

  return (
    <Page>
      <PageHeader title={inOpportunities ? 'Opportunities' : mod.title} subtitle={inOpportunities ? mod.title : mod.blurb} onBack={() => goBack(navigate, '/commerce')}
        action={<Button size="sm" Icon={Plus} onClick={() => navigate(`/commerce/${key}/new`)}>New</Button>} />
      <div className="px-4 pt-4">
        {inOpportunities && (
          <div className="grid grid-cols-3 gap-1 bg-white border border-[#E2E8F0] rounded-xl p-1 mb-3" role="tablist" aria-label="Opportunity type">
            {OPPORTUNITY_TABS.map((k) => (
              <button key={k} role="tab" aria-selected={k === key} onClick={() => navigate(`/commerce/${k}`, { replace: true })}
                className={`py-2 rounded-lg text-[12.5px] font-bold ${k === key ? 'bg-[#7C3AED] text-white' : 'text-[#64748B]'}`}>{MODULES[k].title}</button>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-1 bg-[#F1F5F9] p-1 rounded-xl mb-3" role="tablist">
          {[['browse', 'Browse'], ['mine', `My ${mod.title.toLowerCase()}`]].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)}
              className={`py-2.5 rounded-lg text-[13px] font-bold truncate px-2 ${view === k ? 'bg-white text-[#6D28D9] shadow-sm' : 'text-[#64748B]'}`}>{l}</button>
          ))}
        </div>
        {view === 'browse' && (
          <div className="relative mb-3">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />
            <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${mod.title.toLowerCase()}`} aria-label="Search" className="!pl-10" maxLength={60} />
          </div>
        )}
        {error && <Notice tone="red" className="mb-3">{error}</Notice>}
        {loading ? <SkeletonRows n={4} h="h-24" /> : rows.length === 0 ? (
          <EmptyState Icon={Icon} title={view === 'mine' ? `You have no ${mod.title.toLowerCase()} yet` : `No ${mod.title.toLowerCase()} found`}
            text={view === 'mine' ? 'Create one as a draft and submit it for review when ready.' : term ? 'Try a different search.' : 'Nothing is live here yet. Check back soon.'}
            action={view === 'mine' ? <Button Icon={Plus} onClick={() => navigate(`/commerce/${key}/new`)}>Create</Button> : null} />
        ) : (
          <div className="space-y-2.5">
            {rows.map((it) => <ItemCard key={it.id} modKey={key} mod={mod} item={it} showStatus={view === 'mine'} onClick={() => navigate(`/commerce/${key}/${it.id}`)} />)}
            {view === 'browse' && rows.length < total && (
              <Button full variant="outline" loading={more} onClick={() => load(page + 1)}>Load more</Button>
            )}
            {view === 'browse' && total > PAGE_SIZE && <p className="text-center text-[#94A3B8] text-[11.5px]">Showing {rows.length} of {total}</p>}
          </div>
        )}
      </div>
    </Page>
  );
}
