import { saveBusiness, saveCampaign, getSponsoredPlacements, adminDecide, BackendUnavailable, ApiError, unlockLead, createLead, friendly, recordSponsoredEvent, startCommercePayment, probeRpc } from './commerceApi';

const calls = [];
let responses = {};
const chain = (table) => {
  const state = { table, op: null, row: null };
  const api = new Proxy({}, { get: (_, prop) => {
    if (prop === 'then') return (res) => res(responses[`${state.table}.${state.op}`] || { data: [], error: null });
    return (...args) => {
      if (['insert', 'update', 'upsert', 'select'].includes(prop) && !state.op) { state.op = prop; state.row = args[0]; }
      else if (prop === 'select' && state.op) { /* returning */ }
      calls.push([state.table, prop, args]);
      if (prop === 'single' || prop === 'maybeSingle') return Promise.resolve(responses[`${state.table}.${state.op}`] || { data: null, error: null });
      return api;
    };
  } });
  return api;
};
const mockRpc = jest.fn();
jest.mock('./supabaseClient', () => ({ supabase: { from: (t) => chain(t), rpc: (...a) => mockRpc(...a), auth: { getSession: jest.fn() }, channel: jest.fn(), removeChannel: jest.fn() } }));

beforeEach(() => { calls.length = 0; responses = {}; mockRpc.mockReset(); });

describe('business profile writes', () => {
  test('new profile is always unpublished, unverified and pending', async () => {
    responses['business_profiles.insert'] = { data: { id: 'b1' }, error: null };
    await saveBusiness({ business_name: 'Duka Letu', category: 'Retail & Shops', country_code: 'KE' }, 'u1');
    const ins = calls.find((c) => c[0] === 'business_profiles' && c[1] === 'insert')[2][0];
    expect(ins).toMatchObject({ owner_user_id: 'u1', is_published: false, verification_status: 'unverified', moderation_status: 'pending' });
    expect(ins.slug).toMatch(/^duka-letu/);
  });
  test('edit never sends moderation or verification fields', async () => {
    responses['business_profiles.update'] = { data: { id: 'b1' }, error: null };
    await saveBusiness({ business_name: 'Duka', category: 'Retail & Shops', country_code: 'KE' }, 'u1', 'b1');
    const upd = calls.find((c) => c[1] === 'update')[2][0];
    expect(Object.keys(upd).filter((k) => /moderation|verif|published|owner/.test(k))).toEqual([]);
  });
  test('retries on slug collision', async () => {
    let n = 0;
    const orig = responses;
    Object.defineProperty(responses, 'business_profiles.insert', { get: () => (++n < 3 ? { data: null, error: { code: '23505', message: 'dup' } } : { data: { id: 'ok' }, error: null }), configurable: true });
    const r = await saveBusiness({ business_name: 'Duka', category: 'x', country_code: 'KE' }, 'u1');
    expect(r.id).toBe('ok'); expect(n).toBe(3); expect(orig).toBeTruthy();
  });
});

describe('campaign writes', () => {
  const vals = { business_id: 'b', title: 'T', placement: 'feed', objective: 'traffic', total_budget: '5000', daily_budget: '', starts_at: '', ends_at: '' };
  test('new campaigns start as draft and never carry approval fields', async () => {
    responses['sponsored_campaigns.insert'] = { data: { id: 'c1' }, error: null };
    await saveCampaign(vals, 'u1');
    const ins = calls.find((c) => c[1] === 'insert')[2][0];
    expect(ins.status).toBe('draft');
    expect(Object.keys(ins).filter((k) => /reviewed|moderation/.test(k))).toEqual([]);
    expect(ins.total_budget).toBe(5000);
  });
  test('editing a non-draft campaign sends it back for review', async () => {
    responses['sponsored_campaigns.update'] = { data: { id: 'c1' }, error: null };
    await saveCampaign(vals, 'u1', { id: 'c1', status: 'paused' });
    expect(calls.find((c) => c[1] === 'update')[2][0].status).toBe('pending_review');
  });
});

describe('backend availability', () => {
  test('missing server functions surface as BackendUnavailable, not crashes', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.x' } });
    await expect(unlockLead('l1')).rejects.toBeInstanceOf(BackendUnavailable);
  });
  test('ad lookup failures never break the feed', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
    await expect(getSponsoredPlacements('feed')).resolves.toEqual([]);
  });
  test('moderation uses only the audited RPC and never writes tables directly', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
    await expect(adminDecide('campaign', 'c1', 'approve', 'ok')).rejects.toBeInstanceOf(BackendUnavailable);
    expect(calls.find((c) => c[1] === 'update')).toBeUndefined();
    expect(mockRpc).toHaveBeenCalledWith('admin_moderate_commerce', { p_kind: 'campaign', p_id: 'c1', p_decision: 'approve', p_note: 'ok' });
  });
  test('real database errors are mapped to friendly messages', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'permission denied for function' } });
    await expect(unlockLead('l1')).rejects.toMatchObject({ message: 'You do not have permission to do that.' });
    mockRpc.mockResolvedValue({ data: null, error: { code: '54000', message: 'too many requests' } });
    await expect(unlockLead('l1')).rejects.toBeInstanceOf(ApiError);
  });
});

describe('enquiries', () => {
  test('consent is mandatory', async () => {
    await expect(createLead({ businessId: 'b', userId: 'u', message: 'hello there', consent: false })).rejects.toMatchObject({ code: 'consent' });
  });
  test('lead rows carry consent and the signed-in creator', async () => {
    responses['business_leads.insert'] = { data: null, error: null };
    await createLead({ businessId: 'b', userId: 'u', name: 'A', email: 'A@X.com', message: 'hello there', consent: true });
    const ins = calls.find((c) => c[1] === 'insert')[2][0];
    expect(ins).toMatchObject({ business_id: 'b', created_by: 'u', consent_to_contact: true, lead_email: 'a@x.com', source: 'directory' });
  });
});

describe('error mapping', () => {
  test('expired sessions and timeouts get clear messages', () => {
    expect(friendly({ code: 'PGRST301', message: 'JWT expired' })).toMatch(/session has expired/i);
    expect(friendly({ message: 'Network timeout — check your connection' })).toMatch(/timed out/i);
    expect(friendly({ code: '42501', message: 'permission denied for function' })).toBe('You do not have permission to do that.');
  });
});

describe('sponsored events', () => {
  test('a transient failure is retried once with the SAME key', async () => {
    jest.useFakeTimers('modern');
    mockRpc.mockResolvedValueOnce({ data: null, error: { code: '08006', message: 'connection failure' } }).mockResolvedValueOnce({ data: true, error: null });
    const p = recordSponsoredEvent('c1', 'click', 'clk:c1:abc');
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    jest.advanceTimersByTime(1600);
    await p;
    expect(mockRpc).toHaveBeenCalledTimes(2);
    expect(mockRpc.mock.calls[0]).toEqual(mockRpc.mock.calls[1]);
    jest.useRealTimers();
  });
  test('definitive rejections are not retried', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: '54000', message: 'too many requests' } });
    await expect(recordSponsoredEvent('c1', 'impression', 'k')).resolves.toBeNull();
    expect(mockRpc).toHaveBeenCalledTimes(1);
  });
});

describe('payment start', () => {
  test('request body carries the intent and method only, never an amount', async () => {
    const mod = require('./safaricomClient');
    const spy = jest.spyOn(mod, 'callFunction').mockResolvedValue({ success: true });
    await startCommercePayment({ intentId: 'i1', method: 'stk_push', phone: '254712345678' });
    expect(spy).toHaveBeenCalledWith('commerce-pay-start', { intent_id: 'i1', method: 'stk_push', phone: '254712345678' });
    spy.mockRestore();
  });
});

describe('contract probe', () => {
  test('reads the real signature from the hint without executing anything', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'x', hint: 'Perhaps you meant to call the function public.commerce_send_creator_tip(p_amount, p_creator_id)' } });
    await expect(probeRpc('commerce_send_creator_tip')).resolves.toMatchObject({ state: 'present', signature: 'p_amount, p_creator_id' });
    expect(mockRpc).toHaveBeenCalledWith('commerce_send_creator_tip', { __contract_probe__: true });
  });
  test('reports a missing function', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.zzz', hint: null } });
    await expect(probeRpc('zzz')).resolves.toMatchObject({ state: 'missing' });
  });
});
