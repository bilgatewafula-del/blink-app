import { safeTokens, frameStyle, nameStyle, parseStoryBgKey, storyBgKey, groupEquipped, bubbleStyle } from './cosmeticsLib';
import { validateChallenge, buildChallengeRow, validateScheduled, validateWithdrawal, thresholdProgress, normalizeHashtag } from './growthLib';

describe('cosmetic tokens are validated before use', () => {
  test('accepts well-formed tokens', () => {
    expect(safeTokens('avatar_frame', { colors: ['#FF0000', '#00FF00'], glow: '#FFAA00', width: 4 })).toEqual({ colors: ['#FF0000', '#00FF00'], glow: '#FFAA00', width: 4 });
    expect(safeTokens('name_style', { colors: ['#112233'] })).toEqual({ colors: ['#112233'] });
    expect(safeTokens('story_background', { from: '#111111', to: '#222222', angle: 90 }).angle).toBe(90);
  });
  test('rejects CSS injection and malformed values', () => {
    expect(safeTokens('avatar_frame', { colors: ['red', '#00FF00'] })).toBeNull();
    expect(safeTokens('name_style', { colors: ['#FF0000;background:url(x)'] })).toBeNull();
    expect(safeTokens('profile_badge', { icon: 'script', color: '#FFFFFF' })).toBeNull();
    expect(safeTokens('chat_bubble', { from: '#111111', to: '#222222' })).toBeNull();
    expect(safeTokens('avatar_frame', null)).toBeNull();
    expect(safeTokens('unknown', { a: 1 })).toBeNull();
  });
  test('clamps width and angle', () => {
    expect(safeTokens('avatar_frame', { colors: ['#111111', '#222222'], width: 99 }).width).toBe(3);
    expect(safeTokens('story_background', { from: '#111111', to: '#222222', angle: 999 }).angle).toBe(160);
  });
  test('style builders', () => {
    expect(frameStyle(safeTokens('avatar_frame', { colors: ['#111111', '#222222'] })).background).toContain('#111111,#222222');
    expect(nameStyle({ colors: ['#111111'] })).toEqual({ color: '#111111' });
    expect(nameStyle({ colors: ['#111111', '#222222'] }).backgroundImage).toContain('linear-gradient');
    expect(bubbleStyle({ from: '#111111', to: '#222222', text: '#FFFFFF' }).color).toBe('#FFFFFF');
  });
  test('story background keys round-trip and reject anything else', () => {
    const key = storyBgKey({ from: '#FF9A1F', to: '#FF4D2D', angle: 160 });
    expect(key).toBe('css:#FF9A1F,#FF4D2D,160');
    expect(parseStoryBgKey(key)).toBe('linear-gradient(160deg,#FF9A1F 0%,#FF4D2D 100%)');
    expect(parseStoryBgKey('css:#FF9A1F,#FF4D2D,999')).toBeNull();
    expect(parseStoryBgKey('css:url(javascript:alert(1)),#000000,1')).toBeNull();
    expect(parseStoryBgKey('sunset')).toBeNull();
  });
  test('groupEquipped drops invalid rows and keeps empty maps for requested ids', () => {
    const g = groupEquipped([
      { user_id: 'a', kind: 'name_style', tokens: { colors: ['#111111'] } },
      { user_id: 'a', kind: 'avatar_frame', tokens: { colors: ['nope'] } },
    ], ['a', 'b']);
    expect(Object.keys(g.a)).toEqual(['name_style']);
    expect(g.b).toEqual({});
  });
});

describe('challenge validation', () => {
  const ok = { business_id: 'b1', title: 'Dance for Duka', hashtag: '#DukaDance', description: 'Show your best dance moves in 30 seconds.', package_code: 'standard', starts_at: '2027-02-01T10:00', ends_at: '2027-02-10T10:00' };
  test('valid input passes and is normalised', () => {
    expect(validateChallenge(ok)).toEqual({});
    const row = buildChallengeRow(ok, 'u1', { submit: true });
    expect(row).toMatchObject({ owner_user_id: 'u1', hashtag: 'dukadance', status: 'pending_review', rules: null });
    expect(buildChallengeRow(ok, 'u1').status).toBe('draft');
  });
  test('rejects bad hashtags, dates and missing sponsor', () => {
    const e = validateChallenge({ ...ok, hashtag: 'no spaces!', ends_at: '2027-01-01T10:00', business_id: '' });
    expect(Object.keys(e).sort()).toEqual(['business_id', 'ends_at', 'hashtag']);
    expect(normalizeHashtag('##Hello')).toBe('hello');
  });
});

describe('scheduling and withdrawals', () => {
  const now = new Date('2027-01-01T10:00:00Z');
  test('schedule needs content and a sensible future time', () => {
    expect(validateScheduled({ caption: '', media_urls: [], publish_at: '2027-01-02T10:00' }, now).caption).toBeDefined();
    expect(validateScheduled({ caption: 'hi', publish_at: '2027-01-01T10:01:00Z' }, now).publish_at).toMatch(/5 minutes/);
    expect(validateScheduled({ caption: 'hi', publish_at: '2027-06-01T10:00:00Z' }, now).publish_at).toMatch(/90 days/);
    expect(validateScheduled({ caption: 'hi', publish_at: '2027-01-02T10:00:00Z' }, now)).toEqual({});
  });
  test('withdrawal checks amount, balance, minimum and phone', () => {
    const w = { withdrawable_kes: 500, min_withdrawal_kes: 100 };
    expect(validateWithdrawal('600', '0712345678', w)).toMatch(/more than/);
    expect(validateWithdrawal('50', '0712345678', w)).toMatch(/minimum/);
    expect(validateWithdrawal('200', '', w)).toMatch(/number/);
    expect(validateWithdrawal('200', '0712345678', w)).toBe('');
  });
  test('threshold progress is capped', () => {
    expect(thresholdProgress({ pending_kes: 100, withdrawable_kes: 0, threshold_kes: 400 })).toBe(25);
    expect(thresholdProgress({ pending_kes: 900, withdrawable_kes: 0, threshold_kes: 400 })).toBe(100);
  });
});
