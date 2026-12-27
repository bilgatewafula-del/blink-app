import { render, screen, act } from '@testing-library/react';
import UpdateGate from './UpdateGate';
import UpdateCard from './UpdateCard';
import { resetUpdateState } from '../lib/updateChecker';
import { setPrefs } from '../lib/prefs';

let mockRow;
jest.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'android' } }));
jest.mock('@capacitor/app', () => ({
  App: {
    getInfo: async () => ({ id: 'com.blink.social', version: '1.0', build: '1' }),
    addListener: async () => ({ remove: () => {} }),
    minimizeApp: () => {},
  },
}));
jest.mock('../lib/supabaseClient', () => {
  const chain = { select: () => chain, eq: () => chain, abortSignal: () => chain, maybeSingle: async () => ({ data: mockRow, error: null }) };
  return { supabase: { from: () => chain } };
});

beforeEach(() => {
  setPrefs({ update_meta: null }, { silent: true });
  resetUpdateState();
  mockRow = { slug: 'b-link', package_name: 'com.blink.social', version: '1.1', version_code: 2, min_supported_version_code: 1, release_notes: 'Faster feed', update_message: 'Get the new build' };
});

test('optional prompt offers Update now and Maybe later, and the card shows the version', async () => {
  render(<><UpdateGate /><UpdateCard /></>);
  expect(await screen.findByRole('dialog')).toBeTruthy();
  expect(screen.getByText('Maybe later', { selector: '[role="dialog"] button' })).toBeTruthy();
  expect(screen.getByText('Installed version 1.0')).toBeTruthy();
  await act(async () => { screen.getAllByText('Maybe later')[0].click(); });
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('required update has no way to postpone', async () => {
  mockRow.min_supported_version_code = 2;
  render(<UpdateGate />);
  expect(await screen.findByText('Update required')).toBeTruthy();
  expect(screen.queryByText('Maybe later')).toBeNull();
});
