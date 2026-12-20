import { saveService, saveEvent, saveBrandCampaign, saveProgram, applyToCampaign, createTicketOrder, createServiceOrder, orderAction, validateTicket, eventSalesReport, brandReport, openDispute, listMyTickets } from './marketApi';
import { BackendUnavailable } from './commerceApi';

const calls = [];
let responses = {};
const chain = (table) => {
  const state = { table, op: null };
  const api = new Proxy({}, { get: (_, prop) => {
    if (prop === 'then') return (res) => res(responses[`${state.table}.${state.op}`] || { data: [], error: null });
    return (...args) => {
      if (['insert', 'update', 'upsert', 'delete', 'select'].includes(prop) && !state.op) state.op = prop;
      calls.push([state.table, prop, args]);
      if (prop === 'single' || prop === 'maybeSingle') return Promise.resolve(responses[`${state.table}.${state.op}`] || { data: null, error: null });
      return api;
    };
  } });
  return api;
};
const mockRpc = jest.fn();
jest.mock('./supabaseClient', () => ({ supabase: { from: (t) => chain(t), rpc: (...a) => mockRpc(...a), auth: { getSession: jest.fn() }, channel: jest.fn(), removeChannel: jest.fn() } }));
const last = (table, op) => calls.filter((c) => c[0] === table && c[1] === op).pop()[2][0];

beforeEach(() => { calls.length = 0; responses = {}; mockRpc.mockReset(); });

describe('owner writes can never self-approve', () => {
  const listing = { business_id: 'b', title: 'T', description: 'd'.repeat(30), category: 'x', media_urls: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], pricing_model: 'fixed', price: '3000', delivery_mode: 'remote' };
  test('new listings start as draft; photos are capped at 6', async () => {
    responses['service_listings.insert'] = { data: { id: 's1' }, error: null };
    await saveService(listing, 'u1');
    const row = last('service_listings', 'insert');
    expect(row.status).toBe('draft'); expect(row.media_urls).toHaveLength(6); expect(row.price).toBe(3000);
    expect(Object.keys(row).filter((k) => /reviewed|moderation/.test(k))).toEqual([]);
  });
  test('editing an active listing returns it to review, never leaves it active', async () => {
    responses['service_listings.update'] = { data: { id: 's1' }, error: null };
    await saveService(listing, 'u1', { id: 's1', status: 'active' });
    expect(last('service_listings', 'update').status).toBe('pending_review');
  });
  test('quote listings carry no price', async () => {
    responses['service_listings.insert'] = { data: {}, error: null };
    await saveService({ ...listing, pricing_model: 'quote', price: '' }, 'u1');
    expect(last('service_listings', 'insert').price).toBeNull();
  });
  test('events: draft on create, review on edit, online events drop venue fields', async () => {
    responses['platform_events.insert'] = { data: { id: 'e1' }, error: null };
    await saveEvent({ title: 'E', is_online: true, online_url: 'https://x.co', venue_name: 'ignored', starts_at: '2030-01-01T10:00', ends_at: '2030-01-01T12:00' }, 'u1');
    const row = last('platform_events', 'insert');
    expect(row.status).toBe('draft'); expect(row.venue_name).toBeNull(); expect(row.online_url).toBe('https://x.co');
    responses['platform_events.update'] = { data: { id: 'e1' }, error: null };
    await saveEvent({ title: 'E', is_online: false, venue_name: 'V', city: 'Nairobi', starts_at: '2030-01-01T10:00', ends_at: '2030-01-01T12:00' }, 'u1', { id: 'e1', status: 'published' });
    expect(last('platform_events', 'update').status).toBe('pending_review');
  });
  test('brand campaigns: draft first, blank deliverables dropped, rejected → draft, eligibility stored', async () => {
    responses['brand_campaigns.insert'] = { data: { id: 'c' }, error: null };
    await saveBrandCampaign({ business_id: 'b', title: 'T', brief: 'x'.repeat(40), deliverables: [{ title: 'Reel', description: '' }, { title: '  ' }], budget_total: '50000', min_followers: '1000' }, 'u1');
    const row = last('brand_campaigns', 'insert');
    expect(row.status).toBe('draft'); expect(row.deliverables).toEqual([{ title: 'Reel', description: '' }]); expect(row.eligibility_rules).toEqual({ min_followers: 1000 });
  });
  test('affiliate programmes start as draft with numeric commission', async () => {
    responses['affiliate_programs.insert'] = { data: { id: 'p' }, error: null };
    await saveProgram({ name: 'P', commission_type: 'percentage', commission_value: '12.5', attribution_days: '30' }, 'u1');
    const row = last('affiliate_programs', 'insert');
    expect(row.status).toBe('draft'); expect(row.commission_value).toBe(12.5); expect(row.attribution_days).toBe(30);
  });
});

describe('creator applications', () => {
  test('one application per campaign is reported clearly', async () => {
    responses['brand_campaign_applications.insert'] = { data: null, error: { code: '23505', message: 'dup' } };
    await expect(applyToCampaign({ campaignId: 'c', userId: 'u', pitch: 'x'.repeat(30), fee: '' })).rejects.toMatchObject({ message: 'You have already applied to this campaign.' });
  });
  test('empty fee is stored as null', async () => {
    responses['brand_campaign_applications.insert'] = { data: null, error: null };
    await applyToCampaign({ campaignId: 'c', userId: 'u', pitch: ' pitch pitch pitch pitch ', fee: '' });
    expect(last('brand_campaign_applications', 'insert')).toMatchObject({ creator_user_id: 'u', proposed_fee: null, pitch: 'pitch pitch pitch pitch' });
  });
});

describe('money and inventory go through server functions only', () => {
  test('orders and tickets send ids and quantities, never amounts', async () => {
    mockRpc.mockResolvedValue({ data: { order_id: 'o', intent_id: 'i', amount: 3000 }, error: null });
    await createServiceOrder({ listingId: 'l', quantity: 2, description: ' hi ' });
    expect(mockRpc).toHaveBeenLastCalledWith('commerce_create_service_order', { p_listing_id: 'l', p_quantity: 2, p_description: 'hi' });
    await createTicketOrder({ eventId: 'e', items: [{ ticket_type_id: 't', quantity: 2 }], attendeeName: 'A', key: 'k1' });
    const [fn, args] = mockRpc.mock.calls.pop();
    expect(fn).toBe('commerce_create_ticket_order');
    expect(JSON.stringify(args)).not.toMatch(/amount|price|total/i);
    expect(args.p_idempotency_key).toBe('k1');
  });
  test('order actions and scans are requested, not decided, by the client', async () => {
    mockRpc.mockResolvedValue({ data: { result: 'accepted' }, error: null });
    await orderAction('o', 'complete', '');
    expect(mockRpc).toHaveBeenLastCalledWith('service_order_action', { p_order_id: 'o', p_action: 'complete', p_note: null });
    await validateTicket({ eventId: 'e', code: 'BLK1.x', device: 'd' });
    expect(mockRpc).toHaveBeenLastCalledWith('event_validate_ticket', { p_event_id: 'e', p_code: 'BLK1.x', p_device: 'd' });
  });
  test('missing server functions raise BackendUnavailable', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
    await expect(orderAction('o', 'accept')).rejects.toBeInstanceOf(BackendUnavailable);
  });
  test('reports fall back to counts the user may already read', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
    const r = await brandReport('c', [{ status: 'accepted' }, { status: 'submitted' }], [{ status: 'approved' }, { status: 'submitted' }]);
    expect(r).toMatchObject({ fallback: true, applications: 2, accepted: 1, deliverables_approved: 1 });
    responses['event_ticket_orders.select'] = { data: [{ subtotal: 1000, platform_fee: 50, status: 'paid' }], error: null };
    responses['event_tickets.select'] = { data: [], error: null };
    const s = await eventSalesReport('e', [{ quantity_sold: 3 }]);
    expect(s).toMatchObject({ fallback: true, sold: 3 });
  });
});

describe('disputes and tickets', () => {
  test('a dispute is opened as the signed-in user with capped evidence', async () => {
    responses['commerce_disputes.insert'] = { data: null, error: null };
    await openDispute({ module: 'service_order', orderId: 'o', userId: 'u', reason: '  not delivered  ', evidenceUrls: ['1', '2', '3', '4', '5', '6'] });
    const row = last('commerce_disputes', 'insert');
    expect(row).toMatchObject({ module: 'service_order', order_id: 'o', opened_by: 'u', reason: 'not delivered' }); expect(row.evidence_urls).toHaveLength(5);
  });
  test('tickets are queried for the signed-in buyer only', async () => {
    responses['event_tickets.select'] = { data: [], error: null };
    await listMyTickets('u1');
    expect(calls.some((c) => c[1] === 'eq' && c[2][0] === 'event_ticket_orders.buyer_user_id' && c[2][1] === 'u1')).toBe(true);
  });
});
