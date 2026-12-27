// Android APK update awareness. This only tells the person about a newer APK and
// opens the App Hub. Android itself asks for approval before anything installs.
import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as NativeApp } from '@capacitor/app';
import { supabase } from './supabaseClient';
import { getPref, setPrefs } from './prefs';
import {
  APP_HUB_URL, APP_PACKAGE, APP_SLUG, SNOOZE_MS, toPositiveInt, validateRelease, evaluateRelease,
  isThrottled, isBackingOff, isSnoozed,
} from './updateLogic';

const META_KEY = 'update_meta';
const TIMEOUT_MS = 10000;
const COLUMNS = 'name, slug, version, version_code, package_name, min_supported_version_code, release_notes, update_message, updated_at, apk_path, apk_sha256, file_size';

export const isAndroidApp = () => Capacitor.getPlatform() === 'android';

const initial = () => ({
  status: 'idle',       // idle | up-to-date | available | required | newer | none | offline | error | unverified
  checking: false,
  installed: null,      // { version, code }
  latest: null,
  promptOpen: false,
  noticeOpen: false,
});

let state = initial();
let inFlight = null;
const listeners = new Set();

const setState = (patch) => { state = { ...state, ...patch }; listeners.forEach((fn) => fn(state)); };
export const getUpdateState = () => state;

export function useUpdate() {
  const [value, setValue] = useState(state);
  useEffect(() => { listeners.add(setValue); setValue(state); return () => { listeners.delete(setValue); }; }, []);
  return value;
}

const readMeta = () => getPref(META_KEY) || {};
const writeMeta = (patch) => setPrefs({ [META_KEY]: { ...readMeta(), ...patch } }, { silent: true });

async function readInstalled() {
  const info = await NativeApp.getInfo();
  const code = toPositiveInt(info?.build);
  if (!code || info?.id !== APP_PACKAGE) throw new Error('Unexpected installed app information');
  return { version: String(info.version || ''), code };
}

async function fetchPublishedRow() {
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new Error('Update check timed out')); }, TIMEOUT_MS);
  });
  const query = supabase.from('apphub_apps').select(COLUMNS)
    .eq('slug', APP_SLUG).eq('published', true).abortSignal(controller.signal).maybeSingle();
  try {
    const { data, error } = await Promise.race([query, timeout]);
    if (error) throw error;
    return data;
  } finally {
    clearTimeout(timer);
  }
}

function apply(installed, release, { manual, now }) {
  if (!release) {
    setState({ installed, latest: null, status: 'none', checking: false, promptOpen: false, noticeOpen: false });
    return;
  }
  const status = evaluateRelease(installed.code, release);
  if (status === 'newer') console.info(`[update] installed build ${installed.code} is newer than listing ${release.version_code}`);
  setState({
    installed,
    latest: release,
    status,
    checking: false,
    noticeOpen: false,
    promptOpen: status === 'available' && !manual && !isSnoozed(readMeta(), release.version_code, now),
  });
}

function fail(installed, cached, kind, now) {
  writeMeta({ lastFail: now });
  // A required release seen earlier cannot be confirmed now: warn, but never lock the app.
  const wasRequired = installed && cached && evaluateRelease(installed.code, cached) === 'required';
  setState({
    installed,
    latest: cached,
    checking: false,
    promptOpen: false,
    status: wasRequired ? 'unverified' : kind,
    noticeOpen: wasRequired,
  });
}

async function run(manual) {
  const now = Date.now();
  let installed = state.installed;
  try {
    installed = await readInstalled();
  } catch (err) {
    console.warn('[update]', err.message);
    setState({ status: 'error', checking: false });
    return;
  }

  const meta = readMeta();
  const cached = validateRelease(meta.release);
  const cachedRequired = !!cached && evaluateRelease(installed.code, cached) === 'required';

  if (!manual && !cachedRequired) {
    if (isThrottled(meta, now)) { apply(installed, cached, { manual, now }); return; }
    if (isBackingOff(meta, now)) { setState({ installed }); return; }
  }

  setState({ installed, checking: true });
  if (navigator.onLine === false) { fail(installed, cached, 'offline', now); return; }

  try {
    const row = await fetchPublishedRow();
    const release = row ? validateRelease(row) : null;
    if (row && !release) {
      console.warn('[update] published listing has invalid metadata');
      writeMeta({ lastFail: now });
      setState({ latest: null, status: 'error', checking: false, promptOpen: false, noticeOpen: false });
      return;
    }
    writeMeta({ lastCheck: now, lastFail: 0, release });
    apply(installed, release, { manual, now });
  } catch (err) {
    console.warn('[update] check failed:', err?.message || err);
    fail(installed, cached, navigator.onLine === false ? 'offline' : 'error', now);
  }
}

/** manual: true skips the throttle and the snooze. Concurrent calls share one request. */
export function checkForUpdate({ manual = false } = {}) {
  if (!isAndroidApp()) return Promise.resolve();
  if (!inFlight) {
    if (manual) setState({ checking: true });
    inFlight = run(manual).finally(() => { inFlight = null; });
  }
  return inFlight;
}

export function snoozeUpdate() {
  if (state.latest) writeMeta({ snooze: { code: state.latest.version_code, until: Date.now() + SNOOZE_MS } });
  setState({ promptOpen: false });
}

export const dismissNotice = () => setState({ noticeOpen: false });

export function openAppHub() {
  // Inside Capacitor this leaves the WebView and opens the phone's browser.
  window.open(APP_HUB_URL, '_blank', 'noopener,noreferrer');
}

/** Test helper. */
export function resetUpdateState() { state = initial(); inFlight = null; }
