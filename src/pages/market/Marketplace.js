// src/pages/market/Marketplace.js — browse and search service listings.
import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, SlidersHorizontal, MapPin, BadgeCheck, Briefcase, Receipt } from 'lucide-react';
import { goBack } from '../../lib/nav';
import { searchServices } from '../../lib/marketApi';
import { COUNTRIES } from '../../utils/commerceUtils';
import { SERVICE_CATEGORIES, DELIVERY_MODES, priceLabel } from '../../utils/marketUtils';
import { Page, PageHeader, Card, TextInput, SelectInput, Button, Notice, EmptyState, SkeletonRows } from '../../components/commerce/ui';

export default function Marketplace() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [f, setF] = useState({ category: '', delivery: '', country: '', city: '', maxPrice: '' });
  const [show, setShow] = useState(false);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const seq = useRef(0);

  const run = useCallback(async (p, append) => {
    const id = ++seq.current;
    append ? setMore(true) : setLoading(true); setError('');
    try {
      const res = await searchServices({ q, ...f, page: p });
      if (id !== seq.current) return;
      setRows((r) => (append ? [...r, ...res.rows] : res.rows)); setTotal(res.total); setPage(p);
    } catch (e) { if (id === seq.current) setError(e.message); }
    if (id === seq.current) { setLoading(false); setMore(false); }
  }, [q, f]);
  useEffect(() => { const t = setTimeout(() => run(0, false), 300); return () => clearTimeout(t); }, [run]);

  const active = Object.values(f).filter(Boolean).length;
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  return (
    <Page>
      <PageHeader title="Services" subtitle="Hire trusted professionals" onBack={() => goBack(navigate, '/')}
        action={<div className="flex gap-3"><button onClick={() => navigate('/orders')} aria-label="My orders" className="text-[#CBD5E1] hover:text-white"><Receipt size={20} strokeWidth={1.75} /></button><button onClick={() => navigate('/business/services')} aria-label="Sell a service" className="text-[#C4B5FD] text-[12.5px] font-bold">Sell</button></div>} />
      <div className="px-4 pt-4">
        <div className="flex gap-2">
          <div className="relative flex-1"><Search size={17} strokeWidth={1.75} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
            <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search services" className="!pl-10" aria-label="Search services" maxLength={60} /></div>
          <button onClick={() => setShow((s) => !s)} aria-label="Filters" aria-expanded={show} className={`w-12 rounded-xl border flex items-center justify-center ${show || active ? 'bg-[#7C3AED] border-[#7C3AED] text-white' : 'bg-white border-[#E2E8F0] text-[#64748B]'}`}><SlidersHorizontal size={18} strokeWidth={1.75} /></button>
        </div>
        {show && (
          <Card className="p-4 mt-3 grid grid-cols-2 gap-3">
            <div className="col-span-2"><SelectInput value={f.category} onChange={set('category')} aria-label="Category"><option value="">All categories</option>{SERVICE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</SelectInput></div>
            <SelectInput value={f.delivery} onChange={set('delivery')} aria-label="Delivery"><option value="">Any delivery</option>{Object.entries(DELIVERY_MODES).filter(([k]) => k !== 'both').map(([k, l]) => <option key={k} value={k}>{l}</option>)}</SelectInput>
            <TextInput inputMode="numeric" value={f.maxPrice} onChange={set('maxPrice')} placeholder="Max price (KES)" aria-label="Maximum price" />
            <SelectInput value={f.country} onChange={set('country')} aria-label="Country"><option value="">All countries</option>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</SelectInput>
            <TextInput value={f.city} onChange={set('city')} placeholder="City or town" aria-label="City" maxLength={60} />
            {active > 0 && <Button variant="ghost" size="sm" className="col-span-2" onClick={() => setF({ category: '', delivery: '', country: '', city: '', maxPrice: '' })}>Clear filters</Button>}
          </Card>
        )}
        {error && <Notice tone="red" className="mt-3">{error}</Notice>}
        <p className="text-[#64748B] text-[12px] font-semibold mt-4 mb-2 px-1">{loading ? 'Searching…' : `${total.toLocaleString('en-KE')} ${total === 1 ? 'service' : 'services'}`}</p>
        {loading ? <SkeletonRows n={4} h="h-28" /> : rows.length === 0 && !error ? <EmptyState Icon={Briefcase} title="No services found" text="Try different keywords or remove some filters." /> : (
          <div className="space-y-2.5">
            {rows.map((s) => (
              <Card key={s.id} as="button" onClick={() => navigate(`/services/${s.id}`)} className="p-3 flex gap-3">
                {s.media_urls?.[0] ? <img src={s.media_urls[0]} alt="" loading="lazy" className="w-24 h-24 rounded-xl object-cover bg-[#F1F5F9] flex-shrink-0" /> : <div className="w-24 h-24 rounded-xl bg-[#7C3AED]/10 flex items-center justify-center flex-shrink-0"><Briefcase size={24} strokeWidth={1.5} className="text-[#6D28D9]" /></div>}
                <div className="min-w-0 flex-1 py-0.5">
                  <p className="text-[#111827] font-bold text-[14.5px] leading-snug line-clamp-2">{s.title}</p>
                  <p className="text-[#64748B] text-[12px] mt-1 truncate flex items-center gap-1">{s.business_profiles?.business_name}{s.business_profiles?.verification_status === 'verified' && <BadgeCheck size={13} strokeWidth={1.75} className="text-[#7C3AED] flex-shrink-0" aria-label="Verified" />}</p>
                  <p className="text-[#94A3B8] text-[11.5px] mt-0.5 flex items-center gap-1 truncate"><MapPin size={11} strokeWidth={1.75} />{[s.city, DELIVERY_MODES[s.delivery_mode]].filter(Boolean).join(' · ')}</p>
                  <p className="text-[#6D28D9] font-black text-[14px] mt-1.5">{priceLabel(s)}</p>
                </div>
              </Card>
            ))}
            {rows.length < total && <Button variant="outline" full loading={more} onClick={() => run(page + 1, true)}>Show more</Button>}
          </div>
        )}
      </div>
    </Page>
  );
}
