// Android (Capacitor) push registration. Does nothing in an ordinary browser.
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { supabase } from './supabaseClient';

const KEY = 'blink_fcm_token';
const native = () => Capacitor.getPlatform() === 'android';

export async function initNativePush() {
  if (!native()) return;
  let perm = await PushNotifications.checkPermissions();
  if (perm.receive === 'prompt') perm = await PushNotifications.requestPermissions();
  if (perm.receive !== 'granted') return;
  await PushNotifications.removeAllListeners();
  await PushNotifications.addListener('registration', async ({ value }) => {
    const { error } = await supabase.rpc('register_native_push_token', { p_token: value });
    if (error) { console.warn('Push token not saved:', error.message); return; }
    localStorage.setItem(KEY, value);
  });
  await PushNotifications.addListener('registrationError', (e) => console.warn('Push registration failed:', e.error));
  await PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
    const url = notification.data?.url;
    if (typeof url === 'string' && url.startsWith('/') && !url.startsWith('//')) window.location.assign(url);
  });
  await PushNotifications.register();
}

export async function detachNativePush() {
  const token = native() && localStorage.getItem(KEY);
  if (!token) return;
  await supabase.rpc('unregister_native_push_token', { p_token: token });
  localStorage.removeItem(KEY);
}
