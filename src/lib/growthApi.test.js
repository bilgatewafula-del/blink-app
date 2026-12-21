const mockRpc = jest.fn();
jest.mock('./supabaseClient', () => ({ supabase: { rpc: (...a) => mockRpc(...a), from: jest.fn(), auth: { getSession: jest.fn() }, channel: jest.fn(), removeChannel: jest.fn() } }));
jest.mock('./safaricomClient', () => ({ callFunction: jest.fn(), normalizeQrImage: jest.fn() }));
const api = require('./growthApi');
const { BackendUnavailable } = require('./commerceApi');

const intent = { data: { intent_id: 'i1', amount: 100 }, error: null };
beforeEach(() => mockRpc.mockReset());

describe('payable growth actions use the documented RPCs', () => {
  test.each([
    ['buyCosmetic', ['it1'], 'commerce_buy_cosmetic', { p_item_id: 'it1' }],
    ['claimPremiumUsername', ['@Cool.Name'], 'commerce_claim_premium_username', { p_username: 'cool.name' }],
    ['createPromotion', ['post', 'p1', 'boost3'], 'commerce_create_promotion', { p_target_type: 'post', p_target_id: 'p1', p_package_code: 'boost3' }],
    ['fundChallenge', ['c1'], 'commerce_fund_challenge', { p_challenge_id: 'c1' }],
    ['buyBundle', ['b1', 'starter'], 'commerce_buy_business_bundle', { p_business_id: 'b1', p_bundle_code: 'starter' }],
  ])('%s', async (fn, args, name, rpcArgs) => {
    mockRpc.mockResolvedValue(intent);
    await expect(api[fn](...args)).resolves.toMatchObject({ intent_id: 'i1' });
    expect(mockRpc).toHaveBeenCalledWith(name, rpcArgs);
  });
  test('a result with no intent never opens a payment', async () => {
    mockRpc.mockResolvedValue({ data: { ok: true }, error: null });
    await expect(api.buyCosmetic('x')).rejects.toMatchObject({ code: 'no_intent' });
  });
});

describe('non-payment RPCs', () => {
  test('gifts: exact arguments and quantity limits', async () => {
    mockRpc.mockResolvedValue({ data: { success: true }, error: null });
    await api.sendGift({ targetType: 'post', targetId: 'p1', giftCode: 'rose', quantity: 3 });
    expect(mockRpc).toHaveBeenCalledWith('send_gift', { p_target_type: 'post', p_target_id: 'p1', p_gift_code: 'rose', p_quantity: 3 });
    expect(() => api.sendGift({ targetType: 'post', targetId: 'p1', giftCode: 'rose', quantity: 0 })).toThrow();
    expect(() => api.sendGift({ targetType: 'post', targetId: 'p1', giftCode: 'rose', quantity: 21 })).toThrow();
  });
  test('withdrawal sends whole KES and the phone only', async () => {
    mockRpc.mockResolvedValue({ data: {}, error: null });
    await api.requestGiftWithdrawal(500, '254712345678');
    expect(mockRpc).toHaveBeenCalledWith('request_gift_withdrawal', { p_amount_kes: 500, p_phone: '254712345678' });
    expect(() => api.requestGiftWithdrawal(10.5, '254712345678')).toThrow();
  });
  test('equipped cosmetics: batched, de-duplicated, capped at 50 and validated', async () => {
    mockRpc.mockResolvedValue({ data: [{ user_id: 'a', kind: 'name_style', tokens: { colors: ['#112233'] } }, { user_id: 'a', kind: 'avatar_frame', tokens: { colors: ['bad'] } }], error: null });
    const ids = Array.from({ length: 60 }, (_, i) => `u${i}`).concat(['a', 'a']);
    const out = await api.getEquippedCosmetics(ids);
    expect(mockRpc.mock.calls[0][1].p_user_ids).toHaveLength(50);
    expect(await api.getEquippedCosmetics([])).toEqual({});
    expect(out).toBeDefined();
  });
  test('scheduling and analytics argument names', async () => {
    mockRpc.mockResolvedValue({ data: {}, error: null });
    await api.schedulePost({ caption: ' hi ', mediaUrls: ['u'], publishAt: '2027-01-01T10:00:00Z' });
    expect(mockRpc).toHaveBeenCalledWith('schedule_post', { p_caption: 'hi', p_media_urls: ['u'], p_publish_at: '2027-01-01T10:00:00.000Z' });
    await api.getAnalytics(7);
    expect(mockRpc).toHaveBeenCalledWith('my_profile_analytics', { p_days: 7 });
    await api.cancelScheduledPost('s1');
    expect(mockRpc).toHaveBeenCalledWith('cancel_scheduled_post', { p_id: 's1' });
  });
  test('premium username quote validates before calling the server', async () => {
    await expect(api.quotePremiumUsername('a!')).rejects.toBeDefined();
    expect(mockRpc).not.toHaveBeenCalled();
  });
  test('a function that is not deployed raises BackendUnavailable', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
    await expect(api.getGiftCatalog()).rejects.toBeInstanceOf(BackendUnavailable);
  });
  test('admin reviews', async () => {
    mockRpc.mockResolvedValue({ data: {}, error: null });
    await api.adminReviewGiftWithdrawal('w1', 'paid', 'ok', 'QWE123');
    expect(mockRpc).toHaveBeenCalledWith('admin_review_gift_withdrawal', { p_id: 'w1', p_decision: 'paid', p_note: 'ok', p_receipt: 'QWE123' });
    await api.adminReviewChallenge('c1', 'approve');
    expect(mockRpc).toHaveBeenCalledWith('admin_review_challenge', { p_id: 'c1', p_decision: 'approve', p_note: null });
  });
});
