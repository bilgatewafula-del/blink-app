// src/pages/business/Directory.js
// Searchable business directory: keyword, category, country, city and verified-only filters.
import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, SlidersHorizontal, MapPin, BadgeCheck, Store, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { searchDirectory, getSponsoredPlacements, DIRECTORY_PAGE } from '../../lib/commerceApi';
import { BUSINESS_CATEGORIES, COUNTRIES } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, TextInput, SelectInput, Button, Notice, EmptyState, SkeletonRows, BusinessAvatar, Pill } from '../../components/commerce/ui';
import SponsoredCard from '../../components/commerce/SponsoredCard';

const COUNTRY_NAME = Object.fromEntries(COUNTRIES);

export default function Directory() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState({ category: '', country: '', city: '', verifiedOnly: false });
  const [showFilters, setShowFilters] = useState(false);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const [ad, setAd] = useState(null);
  const seq = useRef(0);

  useEffect(() => { let off = false; getSponsoredPlacements('directory', 1).then((r) => { if (!off) setAd(r[0] || null); }); return () => { off = true; }; }, []);

  const run = useCallback(async (nextPage, append) => {
    const id = ++seq.current;
    if (append) setMore(true); else setLoading(true);
    setError('');
    try {
      const res = await searchDirectory({ q, ...filters, page: nextPage });
      if (id !== seq.current) return;           // a newer search replaced this one
      setRows((prev) => (append ? [...prev, ...res.rows] : res.rows));
      setTotal(res.total); setPage(nextPage);
    } catch (e) { if (id === seq.current) setError(e.message); }
    if (id === seq.current) { setLoading(false); setMore(false); }
  }, [q, filters]);

  useEffect(() => { const t = setTimeout(() => run(0, false), 300); return () => clearTimeout(t); }, [run]);

  const activeFilters = [filters.category, filters.country, filters.city, filters.verifiedOnly].filter(Boolean).length;
  const setF = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }));

  return (
    <Page>
      <PageHeader title="Business Directory" subtitle="Find trusted businesses" onBack={() => goBack(navigate, '/')}
        action={<button onClick={() => navigate('/business')} className="text-[#C4B5FD] text-[12.5px] font-bold">My business</button>} />
      <div className="px-4 pt-4">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={17} strokeWidth={1.75} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
            <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search businesses or services" className="!pl-10" aria-label="Search the directory" maxLength={60} />
          </div>
          <button onClick={() => setShowFilters((s) => !s)} aria-label="Filters" aria-expanded={showFilters}
            className={`relative w-12 rounded-xl border flex items-center justify-center ${showFilters || activeFilters ? 'bg-[#7C3AED] border-[#7C3AED] text-white' : 'bg-white border-[#E2E8F0] text-[#64748B]'}`}>
            <SlidersHorizontal size={18} strokeWidth={1.75} />
            {activeFilters > 0 && <span className="absolute -top-1.5 -right-1.5 bg-white text-[#6D28D9] text-[10px] font-black w-4.5 h-4.5 min-w-[18px] rounded-full border border-[#7C3AED] flex items-center justify-center">{activeFilters}</span>}
          </button>
        </div>

        {showFilters && (
          <Card className="p-4 mt-3 grid grid-cols-2 gap-3">
            <div className="col-span-2"><SelectInput value={filters.category} onChange={setF('category')} aria-label="Category"><option value="">All categories</option>{BUSINESS_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</SelectInput></div>
            <SelectInput value={filters.country} onChange={setF('country')} aria-label="Country"><option value="">All countries</option>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</SelectInput>
            <TextInput value={filters.city} onChange={setF('city')} placeholder="City or town" aria-label="City" maxLength={60} />
            <label className="col-span-2 flex items-center gap-2.5 text-[13px] text-[#111827] font-semibold">
              <input type="checkbox" checked={filters.verifiedOnly} onChange={(e) => setFilters((f) => ({ ...f, verifiedOnly: e.target.checked }))} className="w-4 h-4 accent-[#7C3AED]" />
              Verified businesses only
            </label>
            {activeFilters > 0 && <Button variant="ghost" size="sm" className="col-span-2" onClick={() => setFilters({ category: '', country: '', city: '', verifiedOnly: false })}>Clear filters</Button>}
          </Card>
        )}

        {error && <Notice tone="red" className="mt-3">{error}</Notice>}
        {ad && <div className="mt-4 -mx-4 sm:mx-0"><SponsoredCard campaign={ad} viewerId={user?.id} /></div>}

        <p className="text-[#64748B] text-[12px] font-semibold mt-4 mb-2 px-1">{loading ? 'Searching…' : `${total.toLocaleString('en-KE')} ${total === 1 ? 'business' : 'businesses'}`}</p>

        {loading ? <SkeletonRows n={4} h="h-24" /> : rows.length === 0 && !error ? (
          <EmptyState Icon={Store} title="No businesses found" text="Try a different keyword, or widen your location and category filters." />
        ) : (
          <div className="space-y-2.5">
            {rows.map((b) => (
              <Card key={b.id} as="button" onClick={() => navigate(`/directory/${b.slug}`)} className="p-3.5 flex items-center gap-3">
                <BusinessAvatar business={b} size={52} />
                <div className="min-w-0 flex-1">
                  <p className="text-[#111827] font-bold text-[14.5px] truncate flex items-center gap-1">{b.business_name}
                    {b.verification_status === 'verified' && <BadgeCheck size={15} strokeWidth={1.75} className="text-[#7C3AED] flex-shrink-0" aria-label="Verified" />}</p>
                  <p className="text-[#64748B] text-[12px] truncate">{b.category}</p>
                  <p className="text-[#94A3B8] text-[11.5px] truncate flex items-center gap-1 mt-0.5"><MapPin size={11} strokeWidth={1.75} />{[b.city, COUNTRY_NAME[b.country_code] || b.country_code].filter(Boolean).join(', ')}</p>
                </div>
                <ChevronRight size={18} strokeWidth={1.75} className="text-[#94A3B8] flex-shrink-0" />
              </Card>
            ))}
            {rows.length < total && (
              <Button variant="outline" full loading={more} onClick={() => run(page + 1, true)}>Show more</Button>
            )}
            {rows.length >= DIRECTORY_PAGE * 20 && <Pill>Refine your search to see more</Pill>}
          </div>
        )}
      </div>
    </Page>
  );
}
