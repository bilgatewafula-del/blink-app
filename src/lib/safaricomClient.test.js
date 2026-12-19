// Tests for the Safaricom payment client: status mapping, activation safety, QR handling, request contract.
import {
  derivePhase, isVerifiedPaid, describePayment, normalizeQrImage,
  requestStkPush, requestDynamicQr, createPendingPayment, PaymentError,
} from './safaricomClient';
import { normalizeKenyanPhone } from '../utils/paymentUtils';

const mockInsert = jest.fn();
const mockGetSession = jest.fn();
jest.mock('./supabaseClient', () => ({
  supabase: {
    auth: { getSession: (...a) => mockGetSession(...a) },
    from: () => ({ insert: (row) => ({ select: () => ({ single: () => mockInsert(row) }) }) }),
  },
}));

const PNG = 'iVBORw0KGgo' + 'A'.repeat(300);
const base = { id: 'p1', amount_kes: 299, status: 'pending', payment_provider: 'safaricom', safaricom_payment_method: 'stk_push' };
const paid = { ...base, safaricom_status: 'completed', safaricom_result_code: 0, safaricom_transaction_id: 'SLK1ABC23', safaricom_transaction_amount: 299 };

beforeEach(() => {
  jest.resetAllMocks();
  process.env.REACT_APP_SUPABASE_URL = 'https://proj.supabase.co';
  process.env.REACT_APP_SUPABASE_ANON_KEY = 'anon';
  mockGetSession.mockResolvedValue({ data: { session: { access_token: 'user-jwt' } } });
});

describe('status mapping (never show success early)', () => {
  test('STK accepted / prompt sent → waiting, not paid', () => {
    expect(derivePhase({ ...base, safaricom_status: 'prompt_sent' }).phase).toBe('waiting');
    expect(derivePhase({ ...base, safaricom_status: 'initiating' }).phase).toBe('waiting');
    expect(derivePhase({ ...base, safaricom_status: 'qr_generated' }).phase).toBe('waiting');
  });
  test('verified callback → received (not activation)', () => {
    expect(derivePhase(paid)).toEqual({ phase: 'received', receipt: 'SLK1ABC23' });
    expect(isVerifiedPaid(paid)).toBe(true);
  });
  test('incorrect amount never counts as paid', () => {
    const r = { ...paid, safaricom_transaction_amount: 1 };
    expect(isVerifiedPaid(r)).toBe(false);
    expect(derivePhase(r).phase).toBe('unknown');
  });
  test('missing receipt never counts as paid', () => {
    const r = { ...paid, safaricom_transaction_id: null };
    expect(isVerifiedPaid(r)).toBe(false);
    expect(derivePhase(r).phase).toBe('unknown');
  });
  test('completed with non-zero result code is not paid', () => {
    expect(isVerifiedPaid({ ...paid, safaricom_result_code: 1 })).toBe(false);
  });
  test('user cancelled (1032) / wrong PIN / insufficient funds → failed with clear message', () => {
    const c = derivePhase({ ...base, safaricom_status: 'failed', safaricom_result_code: 1032 });
    expect(c.phase).toBe('failed'); expect(c.message).toMatch(/cancelled/i);
    expect(derivePhase({ ...base, safaricom_status: 'failed', safaricom_result_code: 2001 }).message).toMatch(/PIN/i);
    expect(derivePhase({ ...base, safaricom_status: 'failed', safaricom_result_code: 1 }).message).toMatch(/insufficient/i);
  });
  test('initiation failed / unknown are distinct states', () => {
    expect(derivePhase({ ...base, safaricom_status: 'initiation_failed' }).phase).toBe('initfailed');
    expect(derivePhase({ ...base, safaricom_status: 'initiation_unknown' }).phase).toBe('unknown');
  });
  test('admin confirmation → confirmed; rejection → failed', () => {
    expect(derivePhase({ ...paid, status: 'confirmed', service_active: true }).phase).toBe('confirmed');
    expect(derivePhase({ ...paid, status: 'rejected' }).phase).toBe('failed');
  });
  test('callback seen but incomplete stays waiting (processing)', () => {
    const r = derivePhase({ ...base, safaricom_status: 'callback_received' });
    expect(r.phase).toBe('waiting'); expect(r.callbackSeen).toBe(true);
  });
  test('historical Tuma and manual rows remain describable', () => {
    expect(describePayment({ payment_provider: 'tuma', status: 'confirmed', service_active: true }).label).toBe('Activated');
    expect(describePayment({ payment_provider: 'tuma', status: 'pending', tuma_result_code: '0', tuma_receipt_number: 'R1' }).label).toMatch(/awaiting activation/);
    expect(describePayment({ payment_provider: 'manual', status: 'pending' }).label).toBe('Pending');
  });
});

describe('QR handling', () => {
  test('accepts data URIs and raw base64, rejects text/URLs (no fake QR)', () => {
    expect(normalizeQrImage(`data:image/png;base64,${PNG}`)).toBe(`data:image/png;base64,${PNG}`);
    expect(normalizeQrImage(PNG)).toBe(`data:image/png;base64,${PNG}`);
    expect(normalizeQrImage('BLK12345')).toBeNull();
    expect(normalizeQrImage('https://evil.example/qr.png')).toBeNull();
    expect(normalizeQrImage('javascript:alert(1)')).toBeNull();
    expect(normalizeQrImage(null)).toBeNull();
  });
  test('QR is read from the backend response only', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true, qr_code: PNG }) });
    expect((await requestDynamicQr({ paymentId: 'p1' })).qr).toBe(`data:image/png;base64,${PNG}`);
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true, QRCode: PNG }) });
    expect((await requestDynamicQr({ paymentId: 'p1' })).qr).not.toBeNull();
  });
  test('missing QR field → null (caller falls back to the stored row, never invents one)', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true }) });
    expect((await requestDynamicQr({ paymentId: 'p1' })).qr).toBeNull();
  });
});

describe('request contract and failure classes', () => {
  test('STK request goes to daraja-stk-push with the user JWT and only payment_id + phone', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true, checkout_request_id: 'ws_CO_1' }) });
    const res = await requestStkPush({ paymentId: 'p1', phone: '254712345678' });
    const [url, init] = global.fetch.mock.calls[0];
    expect(url).toBe('https://proj.supabase.co/functions/v1/daraja-stk-push');
    expect(init.headers.Authorization).toBe('Bearer user-jwt');
    expect(JSON.parse(init.body)).toEqual({ payment_id: 'p1', phone: '254712345678' });   // no amount, no status from the browser
    expect(res.checkoutRequestId).toBe('ws_CO_1');
  });
  test('QR request goes to daraja-generate-qr with only payment_id', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true }) });
    await requestDynamicQr({ paymentId: 'p1' });
    expect(global.fetch.mock.calls[0][0]).toMatch(/daraja-generate-qr$/);
    expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({ payment_id: 'p1' });
  });
  test('no session → rejected before any network call', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null } });
    global.fetch = jest.fn();
    await expect(requestStkPush({ paymentId: 'p1', phone: '254712345678' })).rejects.toMatchObject({ kind: 'auth' });
    expect(global.fetch).not.toHaveBeenCalled();
  });
  test('401/403 (wrong owner / expired) → auth error', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({ error: 'forbidden' }) });
    await expect(requestStkPush({ paymentId: 'x', phone: '254712345678' })).rejects.toMatchObject({ kind: 'auth' });
  });
  test('5xx, 409 and network errors are AMBIGUOUS (never auto-resend)', async () => {
    for (const status of [500, 502, 409]) {
      global.fetch = jest.fn().mockResolvedValue({ ok: false, status, json: async () => ({}) });
      await expect(requestStkPush({ paymentId: 'p1', phone: '254712345678' })).rejects.toMatchObject({ kind: 'ambiguous' });
    }
    global.fetch = jest.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(requestStkPush({ paymentId: 'p1', phone: '254712345678' })).rejects.toMatchObject({ kind: 'ambiguous', code: 'network' });
  });
  test('400 validation errors are definitive and show the server message', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: 'Invalid phone number' }) });
    const e = await requestStkPush({ paymentId: 'p1', phone: '254712345678' }).catch(x => x);
    expect(e).toBeInstanceOf(PaymentError); expect(e.kind).toBe('definitive'); expect(e.message).toBe('Invalid phone number');
  });
  test('success:false body is treated as a rejection', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: false, error: 'Payment not eligible' }) });
    await expect(requestStkPush({ paymentId: 'p1', phone: '254712345678' })).rejects.toMatchObject({ kind: 'definitive' });
  });
});

describe('payment row insert (browser cannot set provider or provider fields)', () => {
  test('insert contains no provider / safaricom / activation fields', async () => {
    mockInsert.mockResolvedValue({ data: { id: 'new1' }, error: null });
    await createPendingPayment({ userId: 'u1', paymentType: 'subscription', meta: { plan: 'pro' }, amount: 299, phone: '254712345678', displayName: 'A', reference: 'BLKABCD123', description: 'Pro' });
    const row = mockInsert.mock.calls[0][0];
    expect(Object.keys(row).filter(k => /provider|safaricom|verified|activated|tuma/.test(k))).toEqual([]);
    expect(row.status).toBe('pending'); expect(row.service_active).toBe(false);
  });
  test('price rejection and duplicate reference are mapped to clear errors', async () => {
    mockInsert.mockResolvedValue({ data: null, error: { message: 'Invalid payment: amount not on price list' } });
    await expect(createPendingPayment({ userId: 'u', paymentType: 'coins', meta: {}, amount: 5, phone: '2547', reference: 'R' })).rejects.toMatchObject({ code: 'price' });
    mockInsert.mockResolvedValue({ data: null, error: { code: '23505', message: 'dup' } });
    await expect(createPendingPayment({ userId: 'u', paymentType: 'coins', meta: {}, amount: 5, phone: '2547', reference: 'R' })).rejects.toMatchObject({ code: 'duplicate_ref' });
  });
});

describe('phone validation', () => {
  test.each(['0712345678', '0112345678', '712345678', '254712345678', '+254 712 345 678'])('accepts %s', (n) => {
    expect(normalizeKenyanPhone(n)).toMatch(/^254[17]\d{8}$/);
  });
  test.each(['', '12345', '0212345678', 'abcdefghij', '07123456789'])('rejects %s', (n) => {
    expect(normalizeKenyanPhone(n)).toBeNull();
  });
});
