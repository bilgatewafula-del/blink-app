import { deepLinkPath, safeUrl, hasMutedWord, isMemory } from './tools';

test('deep links accept only our screens', () => {
  expect(deepLinkPath('https://blink-app-ten.vercel.app/post/abc')).toBe('/post/abc');
  expect(deepLinkPath('https://blink-app-ten.vercel.app/admin')).toBeNull();
  expect(deepLinkPath('https://evil.com/post/abc')).toBeNull();
  expect(deepLinkPath('http://blink-app-ten.vercel.app/post/abc')).toBeNull();
});
test('only https application links', () => {
  expect(safeUrl('https://example.com/a')).toBe('https://example.com/a');
  expect(safeUrl('javascript:alert(1)')).toBeNull();
});
test('muted words match whole words', () => {
  expect(hasMutedWord('I love ART!', ['art'])).toBe(true);
  expect(hasMutedWord('party time', ['art'])).toBe(false);
  expect(hasMutedWord('#spoiler alert', ['spoiler'])).toBe(true);
});
test('memories are the same day in an earlier month', () => {
  const now = new Date(2026, 11, 27);
  expect(isMemory(new Date(2026, 5, 27), now)).toBe(true);
  expect(isMemory(new Date(2026, 11, 27), now)).toBe(false);
  expect(isMemory(new Date(2025, 11, 26), now)).toBe(false);
});
