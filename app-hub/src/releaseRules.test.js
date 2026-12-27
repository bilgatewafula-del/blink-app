import test from 'node:test';
import assert from 'node:assert/strict';
import { releaseError, toPositiveInt, lowersMinimum, raisesMinimum } from './releaseRules.js';

const existing = { version_code: 3, min_supported_version_code: 2 };
const ok = { slug: 'b-link', packageName: 'com.blink.social', versionCode: '4', minCode: '2', existing, newApk: true };

test('accepts a valid upgrade', () => assert.equal(releaseError(ok), ''));
test('rejects a same or lower version code for a new APK', () => {
  assert.match(releaseError({ ...ok, versionCode: 3 }), /higher than/);
  assert.match(releaseError({ ...ok, versionCode: 2, minCode: 1 }), /higher than/);
});
test('allows editing notes without changing the version', () =>
  assert.equal(releaseError({ ...ok, versionCode: 3, newApk: false }), ''));
test('rejects a wrong B-Link package', () => assert.match(releaseError({ ...ok, packageName: 'com.other' }), /package/));
test('rejects a minimum above the published code', () => assert.match(releaseError({ ...ok, minCode: 5 }), /cannot be higher/));
test('rejects non-integers', () => {
  for (const v of ['', '0', '-1', '1.5', 'abc', '3000000000']) assert.equal(toPositiveInt(v), null);
});
test('detects changes to the minimum', () => {
  assert.equal(lowersMinimum(1, existing), true);
  assert.equal(raisesMinimum(3, existing), true);
  assert.equal(raisesMinimum(2, existing), false);
});
