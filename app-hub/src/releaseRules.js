// Validation for App Hub releases. RLS still enforces who may write.
export const BLINK_SLUG = 'b-link';
export const BLINK_PACKAGE = 'com.blink.social';

export function toPositiveInt(value) {
  const s = String(value ?? '').trim();
  const n = /^\d+$/.test(s) ? Number(s) : NaN;
  return Number.isSafeInteger(n) && n > 0 && n <= 2147483647 ? n : null;
}

/**
 * existing: the current database row for this slug (or null).
 * newApk: true when a new file is being published.
 * Returns an error message, or '' when the release is valid.
 */
export function releaseError({ slug, packageName, versionCode, minCode, existing, newApk }) {
  const code = toPositiveInt(versionCode);
  const min = toPositiveInt(minCode);
  if (!code) return 'Version code must be a positive whole number.';
  if (!min) return 'Minimum supported version code must be a positive whole number.';
  if (min > code) return `Minimum supported code (${min}) cannot be higher than the published version code (${code}).`;
  if (slug === BLINK_SLUG && packageName !== BLINK_PACKAGE) return `B-Link must use the package name ${BLINK_PACKAGE}.`;
  if (newApk && existing && code <= existing.version_code) {
    return `Version code must be higher than the published code ${existing.version_code}.`;
  }
  return '';
}

export const lowersMinimum = (minCode, existing) =>
  !!existing && Number(minCode) < Number(existing.min_supported_version_code || 1);

export const raisesMinimum = (minCode, existing) =>
  Number(minCode) > Number(existing?.min_supported_version_code || 1);
