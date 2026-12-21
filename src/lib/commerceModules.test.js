import { MODULES, MODULE_KEYS, emptyValues, validateModule, buildRow, requireIntent, valuesFromRow, seatsLeft } from './commerceModules';

const mockRpc = jest.fn();
const mockCall = jest.fn();
jest.mock('./supabaseClient', () => ({ supabase: { rpc: (...a) => mockRpc(...a), from: jest.fn(), auth: { getSession: jest.fn() }, channel: jest.fn(), removeChannel: jest.fn() } }));
jest.mock('./safaricomClient', () => ({ callFunction: (...a) => mockCall(...a), normalizeQrImage: jest.fn() }));
const api = require('./commerceModulesApi');

beforeEach(() => { mockRpc.mockReset(); mockCall.mockReset(); });

describe('module definitions', () => {
  test('every module has a table, an owner column and only contract owner columns', () => {
    const owners = { 'digital-products': 'owner_user_id', communities: 'owner_user_id', workshops: 'host_user_id', jobs: 'owner_user_id', classifieds: 'owner_user_id', competitions: 'organiser_user_id' };
    MODULE_KEYS.forEach((k) => expect(MODULES[k].ownerCol).toBe(owners[k]));
  });
  test('forms never expose privileged fields', () => {
    const banned = ['status', 'seats_sold', 'funded_amount', 'platform_fee', 'featured_until', 'is_featured', 'sales_count', 'reviewed_by', 'owner_user_id', 'host_user_id', 'organiser_user_id'];
    MODULE_KEYS.forEach((k) => MODULES[k].fields.forEach((f) => expect(banned).not.toContain(f.key)));
  });
});

describe('validation', () => {
  const ok = { title: 'Budget template', description: 'A spreadsheet to plan a budget.', category: 'Finance', product_type: 'template', price: '500' };
  test('accepts a valid digital product and builds a draft row owned by the caller', () => {
    const v = { ...emptyValues(MODULES['digital-products']), ...ok };
    expect(validateModule(MODULES['digital-products'], v)).toEqual({});
    const row = buildRow(MODULES['digital-products'], v, { userId: 'u1' });
    expect(row).toMatchObject({ owner_user_id: 'u1', status: 'draft', price: 500, currency: 'KES', business_id: null });
    expect(buildRow(MODULES['digital-products'], v, { userId: 'u1', submit: true }).status).toBe('pending_review');
  });
  test('enforces contract limits', () => {
    const m = MODULES['digital-products'];
    const e = validateModule(m, { ...emptyValues(m), ...ok, title: 'ab', description: 'short', price: '-5' });
    expect(Object.keys(e).sort()).toEqual(['description', 'price', 'title']);
    expect(validateModule(m, { ...emptyValues(m), ...ok, price: '10.5' }).price).toMatch(/whole/);
  });
  test('workshop end must be after start; capacity must be positive', () => {
    const m = MODULES.workshops;
    const base = { ...emptyValues(m), title: 'Intro to M-Pesa APIs', description: 'A hands-on session about the Daraja API.', category: 'Tech', starts_at: '2027-02-01T10:00', ends_at: '2027-02-01T09:00', delivery_mode: 'online', price: '0' };
    expect(validateModule(m, base).ends_at).toMatch(/after/);
    expect(validateModule(m, { ...base, ends_at: '2027-02-01T12:00', capacity: '0' }).capacity).toBeDefined();
    expect(validateModule(m, { ...base, ends_at: '2027-02-01T12:00', capacity: '20' })).toEqual({});
  });
  test('job pay maximum cannot be below minimum; apply link must be https', () => {
    const m = MODULES.jobs;
    const base = { ...emptyValues(m), title: 'Field officer', description: 'Visit farms and record milk volumes weekly across the region.', opportunity_type: 'full_time', category: 'Agriculture', compensation_min: '30000', compensation_max: '20000', application_url: 'http://x.com' };
    const e = validateModule(m, base);
    expect(e.compensation_max).toBeDefined();
    expect(e.application_url).toBeDefined();
  });
  test('rejects values outside allowed enums', () => {
    const m = MODULES.communities;
    const e = validateModule(m, { ...emptyValues(m), title: 'Dairy farmers', description: 'A place to share dairy tips.', category: 'Farming', price: '100', billing_period: 'weekly' });
    expect(e.billing_period).toBeDefined();
  });
  test('round trips a row into form values', () => {
    const m = MODULES.workshops;
    const v = valuesFromRow(m, { title: 'T', starts_at: '2027-02-01T07:00:00.000Z', capacity: 20, price: 0 });
    expect(v.title).toBe('T'); expect(v.capacity).toBe('20'); expect(v.starts_at).toMatch(/^2027-02-01T/);
  });
  test('seats left', () => { expect(seatsLeft({ capacity: 10, seats_sold: 7 })).toBe(3); expect(seatsLeft({ capacity: null })).toBeNull(); });
});

describe('payable actions use exact RPC argument names', () => {
  const intent = { data: { intent_id: 'i1', amount: 100 }, error: null };
  const cases = [
    ['buyDigitalProduct', ['p1'], 'commerce_buy_digital_product', { p_product_id: 'p1' }],
    ['joinPaidCommunity', ['c1'], 'commerce_join_paid_community', { p_community_id: 'c1' }],
    ['bookWorkshop', ['w1'], 'commerce_book_workshop', { p_workshop_id: 'w1' }],
    ['fundCompetition', ['k1'], 'commerce_fund_sponsored_competition', { p_competition_id: 'k1' }],
    ['featureJob', ['j1', 'premium'], 'commerce_feature_job', { p_job_id: 'j1', p_tier: 'premium' }],
    ['featureClassified', ['l1', 'priority'], 'commerce_feature_classified', { p_listing_id: 'l1', p_tier: 'priority' }],
    ['subscribeBusinessTools', ['b1', 'starter', 'yearly'], 'commerce_subscribe_business_tools', { p_business_id: 'b1', p_plan_code: 'starter', p_billing_period: 'yearly' }],
  ];
  test.each(cases)('%s', async (fn, args, rpcName, rpcArgs) => {
    mockRpc.mockResolvedValue(intent);
    await expect(api[fn](...args)).resolves.toMatchObject({ intent_id: 'i1' });
    expect(mockRpc).toHaveBeenCalledWith(rpcName, rpcArgs);
  });
  test('tips: whole KES 1-100000, message trimmed to 500, no fee fields sent', async () => {
    mockRpc.mockResolvedValue(intent);
    await api.sendCreatorTip('u2', 250, '  thanks  ');
    expect(mockRpc).toHaveBeenCalledWith('commerce_send_creator_tip', { p_creator_user_id: 'u2', p_amount: 250, p_message: 'thanks' });
    expect(() => api.sendCreatorTip('u2', 0)).toThrow();
    expect(() => api.sendCreatorTip('u2', 100001)).toThrow();
    expect(() => api.sendCreatorTip('u2', 10.5)).toThrow();
  });
  test('an RPC result without an intent never opens a payment', async () => {
    mockRpc.mockResolvedValue({ data: { order_id: 'o1' }, error: null });
    await expect(api.buyDigitalProduct('p1')).rejects.toMatchObject({ code: 'no_intent' });
    expect(() => requireIntent(null)).toThrow();
  });
});

describe('private delivery', () => {
  test('asks the server with the order id and accepts only https links', async () => {
    mockCall.mockResolvedValue({ success: true, delivery_url: 'https://files.example/x?sig=1', expires_in: 300 });
    await expect(api.requestDelivery('o1')).resolves.toEqual({ url: 'https://files.example/x?sig=1', expiresIn: 300 });
    expect(mockCall).toHaveBeenCalledWith('commerce-deliver-digital-product', { order_id: 'o1' });
    mockCall.mockResolvedValue({ success: true, delivery_url: 'javascript:alert(1)' });
    await expect(api.requestDelivery('o1')).rejects.toBeDefined();
  });
  test('asset RPC takes exactly one of key or https url', async () => {
    mockRpc.mockResolvedValue({ data: {}, error: null });
    await api.setExternalDeliveryUrl('p1', 'https://example.com/file.pdf');
    expect(mockRpc).toHaveBeenCalledWith('digital_product_set_asset', { p_product_id: 'p1', p_object_key: null, p_external_url: 'https://example.com/file.pdf' });
    expect(() => api.setExternalDeliveryUrl('p1', 'http://example.com')).toThrow();
  });
});
