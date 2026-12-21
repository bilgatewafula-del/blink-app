// src/pages/business/BusinessLeads.js
// Lead management for the signed-in owner's businesses only (row-level security enforces this on the server).
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Phone, Mail, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { getMyBusinesses, getLeadsForBusinesses, setLeadStatus, unlockLead } from '../../lib/commerceApi';
import { formatDate } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, StatusBadge, Notice, Button, EmptyState, SkeletonRows, Sheet, SelectInput } from '../../components/commerce/ui';
import CommercePayFlow from '../../components/commerce/CommercePayFlow';

const STATUSES = [['', 'All'], ['new', 'New'], ['contacted', 'Contacted'], ['qualified', 'Qualified'], ['converted', 'Converted'], ['closed', 'Closed'], ['spam', 'Spam']];
const PAGE = 25;

export default function BusinessLeads() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [businesses, setBusinesses] = useState([]);
  const [bizFilter, setBizFilter] = useState('');
  const [status, setStatus] = useState('');
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [pay, setPay] = useState(null);   // { intentId, title }

  useEffect(() => { if (user?.id) getMyBusinesses(user.id).then(setBusinesses).catch((e) => setError(e.message)); }, [user?.id]);

  const load = useCallback(async (p = 0) => {
    if (!businesses.length) { setLoading(false); setRows([]); return; }
    setLoading(true); setError('');
    try {
      const ids = bizFilter ? [bizFilter] : businesses.map((b) => b.id);
      const res = await getLeadsForBusinesses(ids, { status, page: p, size: PAGE });
      setRows(res.rows); setTotal(res.total); setPage(p);
    } catch (e) { setError(e.message); }
    setLoading(false);
  }, [businesses, bizFilter, status]);

  useEffect(() => { load(0); }, [load]);

  const changeStatus = async (lead, next) => {
    setBusyId(lead.id); setError('');
    try { await setLeadStatus(lead.id, next); setRows((r) => r.map((x) => (x.id === lead.id ? { ...x, status: next } : x))); }
    catch (e) { setError(e.message); }
    setBusyId('');
  };

  const unlock = async (lead) => {
    setBusyId(lead.id); setError('');
    try {
      const r = await unlockLead(lead.id);
      if (r?.unlocked) await load(page);                       // already unlocked: just refresh the view
      else if (r?.intent_id) setPay({ intentId: r.intent_id, title: 'Unlock lead contact details' });
      else throw new Error('The server did not return a payment. Please try again.');
    }
    catch (e) { setError(e.message); }
    setBusyId('');
  };

  const bizName = (id) => businesses.find((b) => b.id === id)?.business_name || 'Business';

  return (
    <Page>
      <PageHeader title="Leads and enquiries" subtitle="Customers who contacted your business" onBack={() => goBack(navigate, '/business')} />
      <div className="px-4 pt-4">
        {error && <Notice tone="red" className="mb-3">{error}</Notice>}
        <div className="flex gap-2 overflow-x-auto scrollbar-none pb-1">
          {STATUSES.map(([k, label]) => (
            <button key={k || 'all'} onClick={() => setStatus(k)} className={`flex-shrink-0 px-3.5 py-2 rounded-full text-[12.5px] font-bold border ${status === k ? 'bg-[#7C3AED] border-[#7C3AED] text-white' : 'bg-white border-[#E2E8F0] text-[#64748B]'}`}>{label}</button>
          ))}
        </div>
        {businesses.length > 1 && (
          <div className="mt-3"><SelectInput value={bizFilter} onChange={(e) => setBizFilter(e.target.value)} aria-label="Business">
            <option value="">All my businesses</option>{businesses.map((b) => <option key={b.id} value={b.id}>{b.business_name}</option>)}</SelectInput></div>
        )}

        <div className="mt-4">
          {loading ? <SkeletonRows n={3} /> : !businesses.length ? (
            <EmptyState Icon={Users} title="No business yet" text="Create a business profile to start receiving enquiries." action={<Button onClick={() => navigate('/business/profile')}>Create business profile</Button>} />
          ) : rows.length === 0 ? (
            <EmptyState Icon={Users} title="No leads here yet" text="Enquiries from the directory will appear here as soon as customers send them." />
          ) : (
            <div className="space-y-3">
              {rows.map((l) => {
                const masked = !l.lead_email && !l.lead_phone;
                return (
                  <Card key={l.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[#111827] font-bold text-[14.5px] truncate">{l.lead_name || 'Customer enquiry'}</p>
                        <p className="text-[#94A3B8] text-[11.5px]">{bizName(l.business_id)} · {formatDate(l.created_at, true)}</p>
                      </div>
                      <StatusBadge status={l.status} />
                    </div>
                    <p className="text-[#111827] text-[13.5px] leading-relaxed mt-2.5 whitespace-pre-line break-words">{l.message}</p>
                    {masked ? (
                      <div className="mt-3 flex items-center justify-between gap-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3.5 py-3">
                        <span className="text-[#64748B] text-[12.5px] flex items-center gap-2"><Lock size={15} strokeWidth={1.75} />Contact details are locked</span>
                        <Button size="sm" loading={busyId === l.id} onClick={() => unlock(l)}>Unlock</Button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2 mt-3">
                        {l.lead_phone && <a href={`tel:${l.lead_phone}`} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#F1F5F9] text-[#111827] text-[12.5px] font-semibold"><Phone size={14} strokeWidth={1.75} className="text-[#6D28D9]" />{l.lead_phone}</a>}
                        {l.lead_email && <a href={`mailto:${l.lead_email}`} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#F1F5F9] text-[#111827] text-[12.5px] font-semibold break-all"><Mail size={14} strokeWidth={1.75} className="text-[#6D28D9]" />{l.lead_email}</a>}
                      </div>
                    )}
                    <div className="mt-3">
                      <SelectInput value={l.status} disabled={busyId === l.id} onChange={(e) => changeStatus(l, e.target.value)} aria-label="Lead status" className="!py-2 !text-[13px]">
                        {STATUSES.filter(([k]) => k).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                      </SelectInput>
                    </div>
                  </Card>
                );
              })}
              <div className="flex items-center justify-between pt-1">
                <Button size="sm" variant="outline" disabled={page === 0} onClick={() => load(page - 1)}>Previous</Button>
                <span className="text-[#64748B] text-[12px]">{page * PAGE + 1}–{Math.min((page + 1) * PAGE, total)} of {total}</span>
                <Button size="sm" variant="outline" disabled={(page + 1) * PAGE >= total} onClick={() => load(page + 1)}>Next</Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <Sheet open={!!pay} onClose={() => setPay(null)} title={pay?.title || 'Payment'}>
        {pay && <CommercePayFlow intentId={pay.intentId} title={pay.title} onClose={() => { setPay(null); load(page); }} onPaid={() => load(page)} />}
      </Sheet>
    </Page>
  );
}
