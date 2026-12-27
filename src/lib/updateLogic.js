// Pure rules for the Android APK update check (no network, no native code).
// Versions are compared by integer versionCode only, never by versionName.

export const APP_SLUG = 'b-link';
export const APP_PACKAGE = 'com.blink.social';
// The only URL the app ever opens for an update. Nothing from the database is used for navigation.
export const APP_HUB_URL = 'https://b-link-app-hub.vercel.app/?app=b-link';

export const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
export const FAILURE_BACKOFF_MS = 5 * 60 * 1000;
export const SNOOZE_MS = 24 * 60 * 60 * 1000;

export function toPositiveInt(value) {
  const n = typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value) : value;
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Returns a clean release object, or null when the row cannot be trusted. */
export function validateRelease(row) {
  if (!row || typeof row !== 'object') return null;
  if (row.slug !== APP_SLUG || row.package_name !== APP_PACKAGE || row.published === false) return null;
  const versionCode = toPositiveInt(row.version_code);
  const minCode = toPositiveInt(row.min_supported_version_code);
  // A minimum above the published build could never be satisfied, so it is rejected.
  if (!versionCode || !minCode || minCode > versionCode) return null;
  const version = text(row.version, 40);
  if (!version) return null;
  return {
    slug: APP_SLUG,
    package_name: APP_PACKAGE,
    version,
    version_code: versionCode,
    min_supported_version_code: minCode,
    update_message: text(row.update_message, 300),
    release_notes: text(row.release_notes, 4000),
  };
}

/** 'required' | 'available' | 'up-to-date' | 'newer' */
export function evaluateRelease(installedCode, release) {
  if (installedCode < release.min_supported_version_code) return 'required';
  if (release.version_code > installedCode) return 'available';
  if (release.version_code === installedCode) return 'up-to-date';
  return 'newer';
}

const within = (since, window, now) => Number.isFinite(since) && now >= since && now - since < window;

export const isThrottled = (meta, now) => within(meta?.lastCheck, CHECK_INTERVAL_MS, now);
export const isBackingOff = (meta, now) => within(meta?.lastFail, FAILURE_BACKOFF_MS, now);

export function isSnoozed(meta, versionCode, now) {
  const s = meta?.snooze;
  // The upper bound protects against a wrong phone clock snoozing for far too long.
  return !!s && s.code === versionCode && now < s.until && s.until - now <= SNOOZE_MS;
}
