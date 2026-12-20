// src/pages/affiliate/ReferralLanding.js — public landing for /r/:code. Records the click, remembers the code
// until the visitor signs up or signs in (see ReferralClaim), then sends them on. Visitors never see the code's owner.
import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { trackReferralClick } from '../../lib/marketApi';
import { isReferralCode } from '../../utils/marketUtils';

export const REF_KEY = 'blink_ref';

export default function ReferralLanding() {
  const { code } = useParams();
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  useEffect(() => {
    if (loading) return;
    if (isReferralCode(code)) {
      try { localStorage.setItem(REF_KEY, JSON.stringify({ code, at: Date.now() })); } catch { /* private mode */ }
      trackReferralClick(code, window.location.pathname).catch(() => {});
    }
    navigate(user ? '/' : '/signup', { replace: true });
  }, [code, loading, user, navigate]);
  return <div className="min-h-screen bg-[#11152E] flex items-center justify-center"><div className="w-6 h-6 border-2 border-[#7C3AED] border-t-transparent rounded-full animate-spin" /></div>;
}
