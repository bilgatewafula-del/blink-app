// Update states: covers the handoff test matrix that can run without a phone.
import { APP_HUB_URL, validateRelease, evaluateRelease, isSnoozed, SNOOZE_MS, CHECK_INTERVAL_MS } from './updateLogic';
import { checkForUpdate, snoozeUpdate, openAppHub, getUpdateState, resetUpdateState } from './updateChecker';
import { setPrefs } from './prefs';

let mockBuild = '2';
let mockRow = null;
let mockError = null;
let mockCalls = 0;

jest.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'android' } }));
jest.mock('@capacitor/app', () => ({
  App: { getInfo: async () => ({ id: 'com.blink.social', version: '1.1', build: mockBuild }) },
}));
jest.mock('./supabaseClient', () => {
  const chain = {
    select: () => chain, eq: () => chain, abortSignal: () => chain,
    maybeSingle: async () => { mockCalls += 1; return { data: mockRow, error: mockError }; },
  };
  return { supabase: { from: () => chain } };
});

const row = (patch = {}) => ({
  slug: 'b-link', package_name: 'com.blink.social', version: '1.2', version_code: 3,
  min_supported_version_code: 1, release_notes: 'Fixes', update_message: 'New build', ...patch,
});

beforeEach(() => {
  mockBuild = '2'; mockRow = row(); mockError = null; mockCalls = 0;
  setPrefs({ update_meta: null }, { silent: true });
  resetUpdateState();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'info').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

test('A: older build is offered the update', async () => {
  await checkForUpdate();
  expect(getUpdateState()).toMatchObject({ status: 'available', promptOpen: true });
});
test('B: equal build is up to date', async () => {
  mockBuild = '3'; await checkForUpdate();
  expect(getUpdateState()).toMatchObject({ status: 'up-to-date', promptOpen: false });
});
test('C: newer build is never offered a downgrade', async () => {
  mockBuild = '9'; await checkForUpdate();
  expect(getUpdateState()).toMatchObject({ status: 'newer', promptOpen: false });
});
test('D: below the minimum is required', async () => {
  mockRow = row({ min_supported_version_code: 3 }); await checkForUpdate();
  expect(getUpdateState().status).toBe('required');
});
test('E: snoozed prompt stays hidden but manual check still finds the update', async () => {
  await checkForUpdate(); snoozeUpdate(); resetUpdateState();
  await checkForUpdate();
  expect(getUpdateState()).toMatchObject({ status: 'available', promptOpen: false });
  await checkForUpdate({ manual: true });
  expect(getUpdateState().status).toBe('available');
});
test('F: a failed check does not block the app', async () => {
  mockError = new Error('boom'); await checkForUpdate();
  expect(getUpdateState()).toMatchObject({ status: 'error', promptOpen: false });
});
test('F: a required release that cannot be re-verified warns instead of locking', async () => {
  mockRow = row({ min_supported_version_code: 3 }); await checkForUpdate();
  mockError = new Error('offline'); await checkForUpdate();
  expect(getUpdateState()).toMatchObject({ status: 'unverified', noticeOpen: true });
});
test('G: resume respects the throttle, manual check bypasses it', async () => {
  await checkForUpdate(); await checkForUpdate();
  expect(mockCalls).toBe(1);
  await checkForUpdate({ manual: true });
  expect(mockCalls).toBe(2);
  jest.spyOn(Date, 'now').mockReturnValue(new Date().getTime() + CHECK_INTERVAL_MS + 1000);
  await checkForUpdate();
  expect(mockCalls).toBe(3);
});
test('concurrent checks share one request', async () => {
  await Promise.all([checkForUpdate({ manual: true }), checkForUpdate({ manual: true })]);
  expect(mockCalls).toBe(1);
});
test('H: unpublished listing advertises nothing', async () => {
  mockRow = null; await checkForUpdate();
  expect(getUpdateState()).toMatchObject({ status: 'none', promptOpen: false });
});
test('I: invalid metadata fails safely', async () => {
  for (const bad of [{ package_name: 'x' }, { slug: 'x' }, { version_code: 'abc' }, { version_code: 0 }, { min_supported_version_code: 9 }]) {
    expect(validateRelease(row(bad))).toBeNull();
  }
  mockRow = row({ package_name: 'evil.app' }); await checkForUpdate();
  expect(getUpdateState()).toMatchObject({ status: 'error', latest: null });
});
test('J: Update now opens only the official URL', () => {
  const open = jest.spyOn(window, 'open').mockImplementation(() => null);
  openAppHub();
  expect(APP_HUB_URL).toBe('https://b-link-app-hub.vercel.app/?app=b-link');
  expect(open).toHaveBeenCalledWith(APP_HUB_URL, '_blank', 'noopener,noreferrer');
});
test('versions compare as integers and snooze is bounded', () => {
  expect(evaluateRelease(9, validateRelease(row({ version_code: 10 })))).toBe('available');
  const now = 1000000;
  expect(isSnoozed({ snooze: { code: 3, until: now + SNOOZE_MS } }, 3, now)).toBe(true);
  expect(isSnoozed({ snooze: { code: 3, until: now + SNOOZE_MS * 9 } }, 3, now)).toBe(false);
  expect(isSnoozed({ snooze: { code: 3, until: now + 10 } }, 4, now)).toBe(false);
});
