// src/pages/affiliate/ReferralClaim.js — invisible helper mounted once in the app shell.
// After a visitor with a stored referral code signs in, ask the server to attribute their registration.
// The server decides: new accounts only, within the attribution window, never self-referrals, once only.
import { useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { attributeSignup } from '../../lib/marketApi';
import { isReferralCode } from '../../utils/marketUtils';
import { REF_KEY } from './ReferralLanding';

const MAX_AGE = 45 * 24 * 60 * 60 * 1000;

export default function ReferralClaim() {
  const { user, profile } = useAuth();
  useEffect(() => {
    if (!user?.id || !profile) return;
    let stored = null;
    try { stored = JSON.parse(localStorage.getItem(REF_KEY) || 'null'); } catch { /* ignore */ }
    if (!stored) return;
    const clear = () => { try { localStorage.removeItem(REF_KEY); } catch { /* ignore */ } };
    if (!isReferralCode(stored.code) || Date.now() - (stored.at || 0) > MAX_AGE) { clear(); return; }
    const flag = `blink_ref_try:${user.id}:${stored.code}`;
    if (sessionStorage.getItem(flag)) return;
    sessionStorage.setItem(flag, '1');
    attributeSignup(stored.code)
      .then(clear)
      .catch((e) => { if (e?.code !== 'backend_unavailable') clear(); });     // keep the code only if the server could not be reached
  }, [user?.id, profile]);
  return null;
}
