// src/pages/business/BusinessDashboard.js
// Central Business Hub: profile status, key figures, and entry points to each business module.
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Megaphone, Users, Store, ChevronRight, ExternalLink, Eye, EyeOff, BadgeCheck, TrendingUp, Plus, ShoppingBag, CalendarDays, Handshake, Percent, Wallet, Receipt, LayoutGrid } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { getMyBusinesses, listMyCampaigns, getLeadsForBusinesses, setBusinessPublished } from '../../lib/commerceApi';
import { formatMoney } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, SectionTitle, StatCard, StatusBadge, Notice, Button, SkeletonRows, BusinessAvatar, EmptyState } from '../../components/commerce/ui';

export default function BusinessDashboard() {
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const [state, setState] = useState({ loading: true, error: '', businesses: [], campaigns: [], newLeads: 0 });
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      const businesses = await getMyBusinesses(user.id);
      const [campaigns, leads] = await Promise.all([
        listMyCampaigns(user.id),
        getLeadsForBusinesses(businesses.map((b) => b.id), { status: 'new', size: 1 }),
      ]);
      setState({ loading: false, error: '', businesses, campaigns, newLeads: leads.total });
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: e.message || 'Could not load your business data.' }));
    }
  }, [user?.id]);

  useEffect(() => { load(); }, [load]);

  const { loading, error, businesses, campaigns, newLeads } = state;
  const live = campaigns.filter((c) => c.status === 'active').length;
  const inReview = campaigns.filter((c) => c.status === 'pending_review').length;
  const budget = campaigns.filter((c) => ['approved', 'active', 'paused'].includes(c.status)).reduce((n, c) => n + Number(c.total_budget || 0), 0);

  const togglePublish = async (b) => {
    setBusy(b.id);
    try { await setBusinessPublished(b.id, !b.is_published); await load(); }
    catch (e) { setState((s) => ({ ...s, error: e.message })); }
    setBusy('');
  };

  const groups = [
    ['Grow', [
      { Icon: Megaphone, title: 'Sponsored campaigns', text: 'Promote your business in the feed and discovery.', path: '/business/campaigns', meta: live ? `${live} live` : inReview ? `${inReview} in review` : null },
      { Icon: Handshake, title: 'Creator campaigns', text: 'Brief B-Link creators and approve their work.', path: '/business/brand' },
      { Icon: Percent,   title: 'Affiliate programmes', text: 'Reward people who bring you customers.', path: '/business/affiliate' },
      { Icon: LayoutGrid, title: 'Commerce hub', text: 'Digital products, workshops, jobs, tools and more.', path: '/commerce' },
    ]],
    ['Sell', [
      { Icon: ShoppingBag,  title: 'Services', text: 'List services and manage orders.', path: '/business/services' },
      { Icon: Receipt,      title: 'Orders received', text: 'Accept, deliver and complete customer orders.', path: '/orders?tab=seller' },
      { Icon: CalendarDays, title: 'Events and tickets', text: 'Publish events, sell tickets and scan entry.', path: '/business/events' },
    ]],
    ['Customers', [
      { Icon: Store, title: 'Directory listing', text: 'Be found by customers across Kenya and beyond.', path: '/directory' },
      { Icon: Users, title: 'Leads and enquiries', text: 'Manage customers who contacted you.', path: '/business/leads', meta: newLeads ? `${newLeads} new` : null },
    ]],
    ['Money', [
      { Icon: Wallet, title: 'Earnings and settlements', text: 'Balances, commissions and payout requests.', path: '/business/earnings' },
    ]],
  ];

  return (
    <Page>
      <PageHeader title="Business Hub" subtitle="Manage your business on B-Link" onBack={() => goBack(navigate, '/premium')} />
      <div className="px-4 pt-4">
        {error && <Notice tone="red" className="mb-3">{error}</Notice>}
        {loading ? <SkeletonRows n={3} /> : (
          <>
            {businesses.length === 0 ? (
              <EmptyState
                Icon={Building2}
                title="Set up your business profile"
                text="Create a profile to appear in the directory, run sponsored campaigns and receive customer enquiries. Profiles are reviewed before they go live."
                action={<Button Icon={Plus} onClick={() => navigate('/business/profile')}>Create business profile</Button>}
              />
            ) : (
              <div className="space-y-3">
                {businesses.map((b) => (
                  <Card key={b.id} className="p-4">
                    <div className="flex items-start gap-3">
                      <BusinessAvatar business={b} size={48} />
                      <div className="min-w-0 flex-1">
                        <p className="text-[#111827] font-bold text-[15px] truncate flex items-center gap-1">
                          {b.business_name}
                          {b.verification_status === 'verified' && <BadgeCheck size={15} strokeWidth={1.75} className="text-[#7C3AED] flex-shrink-0" aria-label="Verified" />}
                        </p>
                        <p className="text-[#64748B] text-xs truncate">{b.category}{b.city ? ` · ${b.city}` : ''}</p>
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          <StatusBadge status={b.moderation_status} label={b.moderation_status === 'approved' ? 'Approved' : undefined} />
                          <StatusBadge status={b.verification_status} />
                          {b.is_published ? <StatusBadge status="published" label="Listed" /> : <StatusBadge status="draft" label="Not listed" />}
                        </div>
                      </div>
                    </div>
                    {b.moderation_status === 'pending' && <Notice tone="amber" className="mt-3">Your profile is being reviewed. You can edit it while you wait.</Notice>}
                    {b.moderation_status === 'rejected' && <Notice tone="red" className="mt-3">This profile was not approved. Update the details and contact support to request another review.</Notice>}
                    {b.moderation_status === 'suspended' && <Notice tone="red" className="mt-3">This profile is suspended. Contact support for help.</Notice>}
                    <div className="flex flex-wrap gap-2 mt-3">
                      <Button size="sm" variant="secondary" onClick={() => navigate(`/business/profile?id=${b.id}`)}>Edit profile</Button>
                      {b.moderation_status === 'approved' && (
                        <>
                          <Button size="sm" variant="outline" Icon={b.is_published ? EyeOff : Eye} loading={busy === b.id} onClick={() => togglePublish(b)}>
                            {b.is_published ? 'Unlist' : 'List in directory'}
                          </Button>
                          {b.is_published && <Button size="sm" variant="ghost" Icon={ExternalLink} onClick={() => navigate(`/directory/${b.slug}`)}>View public page</Button>}
                        </>
                      )}
                    </div>
                  </Card>
                ))}
                <Button variant="outline" size="sm" Icon={Plus} onClick={() => navigate('/business/profile?new=1')}>Add another business</Button>
              </div>
            )}

            {businesses.length > 0 && (
              <>
                <SectionTitle>Overview</SectionTitle>
                <div className="grid grid-cols-2 gap-3">
                  <StatCard label="Live campaigns" value={live} Icon={Megaphone} hint={inReview ? `${inReview} awaiting review` : 'Sponsored'} />
                  <StatCard label="Campaign budget" value={formatMoney(budget)} Icon={TrendingUp} hint="Approved and live" />
                  <StatCard label="New leads" value={newLeads} Icon={Users} hint="Awaiting your reply" />
                  <StatCard label="Listings" value={businesses.filter((b) => b.is_published).length} Icon={Store} hint="In the directory" />
                </div>

                {groups.map(([name, tiles]) => (
                  <div key={name}>
                    <SectionTitle>{name}</SectionTitle>
                    <div className="space-y-2.5">
                      {tiles.map(({ Icon, title, text, path, meta }) => (
                        <Card key={title} onClick={() => navigate(path)} as="button" className="p-4 flex items-center gap-3.5">
                          <div className="w-10 h-10 rounded-xl bg-[#7C3AED]/10 flex items-center justify-center flex-shrink-0"><Icon size={19} strokeWidth={1.75} className="text-[#6D28D9]" /></div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[#111827] font-bold text-[14px]">{title}</p>
                            <p className="text-[#64748B] text-[12px] leading-snug">{text}</p>
                          </div>
                          {meta && <span className="text-[11px] font-bold text-[#6D28D9] bg-[#7C3AED]/10 px-2 py-0.5 rounded-full flex-shrink-0">{meta}</span>}
                          <ChevronRight size={18} strokeWidth={1.75} className="text-[#94A3B8] flex-shrink-0" />
                        </Card>
                      ))}
                    </div>
                  </div>
                ))}
              </>
            )}

            {!profile?.is_business && (
              <Notice tone="blue" className="mt-5">
                Upgrade to a <button className="font-bold underline" onClick={() => navigate('/business-page')}>B-Link Business Page</button> for a verified badge, call and WhatsApp buttons on your profile, and priority in search.
              </Notice>
            )}
          </>
        )}
      </div>
    </Page>
  );
}
