import { Suspense, lazy, useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import BottomNav from './components/BottomNav';
import NetworkBanner from './components/NetworkBanner';
import PushBridge from './components/PushBridge';
import ChatBridge from './components/ChatBridge';
import UpdateGate from './components/UpdateGate';
import AppExtras from './components/AppExtras';
import ErrorBoundary from './components/ErrorBoundary';
import { startPresence, stopPresence } from './lib/presence';
import { supabase } from './lib/supabaseClient';
import { adoptServerSettings } from './lib/prefs';
import ReferralClaim from './pages/affiliate/ReferralClaim';

/* ── Lazy pages — paths match REAL folder structure ── */
const Login              = lazy(() => import('./pages/auth/Login'));
const SignUp = lazy(() => import('./pages/auth/Signup'));
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'));
const ResetPassword  = lazy(() => import('./pages/auth/ResetPassword'));
const OTPVerify      = lazy(() => import('./pages/auth/OTPVerify'));
const CompleteProfile = lazy(() => import('./pages/auth/CompleteProfile'));
const Verify2FA = lazy(() => import('./pages/auth/Verify2FA'));
const Home               = lazy(() => import('./pages/feed/Home'));
const Discover           = lazy(() => import('./pages/discover/Discover'));
const BFlash             = lazy(() => import('./pages/flash/BFlash'));
const FlashStudio        = lazy(() => import('./pages/flash/FlashStudio'));
const MyVideos           = lazy(() => import('./pages/flash/MyVideos'));
const Notifications      = lazy(() => import('./pages/notifications/Notifications'));
const Profile            = lazy(() => import('./pages/profile/Profile'));
const EditProfile        = lazy(() => import('./pages/profile/EditProfile'));
const PostDetail         = lazy(() => import('./pages/feed/PostDetail'));
const CreatePost         = lazy(() => import('./pages/feed/CreatePost'));
const AdminPanel         = lazy(() => import('./pages/admin/AdminPanel'));
const PaymentsAdminPanel = lazy(() => import('./pages/admin/PaymentsAdminPanel'));
const CommerceHub        = lazy(() => import('./pages/commerce/CommerceHub'));
const ModuleBrowse       = lazy(() => import('./pages/commerce/ModuleBrowse'));
const ModuleDetail       = lazy(() => import('./pages/commerce/ModuleDetail'));
const ModuleEditor       = lazy(() => import('./pages/commerce/ModuleEditor'));
const DigitalLibrary     = lazy(() => import('./pages/commerce/DigitalLibrary'));
const CommerceTips       = lazy(() => import('./pages/commerce/Tips'));
const BusinessTools      = lazy(() => import('./pages/commerce/BusinessTools'));
const Shop               = lazy(() => import('./pages/growth/Shop'));
const GiftWallet         = lazy(() => import('./pages/growth/GiftWallet'));
const PromoteCenter      = lazy(() => import('./pages/growth/PromoteCenter'));
const Challenges         = lazy(() => import('./pages/growth/Challenges'));
const ChallengeDetail    = lazy(() => import('./pages/growth/ChallengeDetail'));
const BrandChallenges    = lazy(() => import('./pages/growth/BrandChallenges'));
const ChallengeEditor    = lazy(() => import('./pages/growth/ChallengeEditor'));
const Perks              = lazy(() => import('./pages/growth/Perks'));
const Analytics          = lazy(() => import('./pages/growth/Analytics'));
const SchedulePosts      = lazy(() => import('./pages/growth/SchedulePosts'));
const Bundles            = lazy(() => import('./pages/growth/Bundles'));
const Fees               = lazy(() => import('./pages/growth/Fees'));
const PaymentHistoryPage = lazy(() => import('./pages/monetisation/PaymentHistoryPage'));
const BusinessDashboard     = lazy(() => import('./pages/business/BusinessDashboard'));
const BusinessProfileEditor = lazy(() => import('./pages/business/BusinessProfileEditor'));
const Directory             = lazy(() => import('./pages/business/Directory'));
const BusinessProfileView   = lazy(() => import('./pages/business/BusinessProfileView'));
const BusinessLeads         = lazy(() => import('./pages/business/BusinessLeads'));
const SponsoredCampaigns    = lazy(() => import('./pages/business/SponsoredCampaigns'));
const CampaignEditor        = lazy(() => import('./pages/business/CampaignEditor'));
const MonetisationAdmin     = lazy(() => import('./pages/admin/MonetisationAdmin'));
const Marketplace           = lazy(() => import('./pages/market/Marketplace'));
const ServiceDetail         = lazy(() => import('./pages/market/ServiceDetail'));
const MyServices            = lazy(() => import('./pages/market/MyServices'));
const ServiceEditor         = lazy(() => import('./pages/market/ServiceEditor'));
const Orders                = lazy(() => import('./pages/market/Orders'));
const OrderDetail           = lazy(() => import('./pages/market/OrderDetail'));
const Earnings              = lazy(() => import('./pages/market/Earnings'));
const Events                = lazy(() => import('./pages/events/Events'));
const EventDetail           = lazy(() => import('./pages/events/EventDetail'));
const MyTickets             = lazy(() => import('./pages/events/MyTickets'));
const OrganizerEvents       = lazy(() => import('./pages/events/OrganizerEvents'));
const EventEditor           = lazy(() => import('./pages/events/EventEditor'));
const TicketScanner         = lazy(() => import('./pages/events/TicketScanner'));
const BrandDeals            = lazy(() => import('./pages/brand/BrandDeals'));
const BrandDealDetail       = lazy(() => import('./pages/brand/BrandDealDetail'));
const BrandCampaigns        = lazy(() => import('./pages/brand/BrandCampaigns'));
const BrandCampaignEditor   = lazy(() => import('./pages/brand/BrandCampaignEditor'));
const AffiliateHub          = lazy(() => import('./pages/affiliate/AffiliateHub'));
const AffiliatePrograms     = lazy(() => import('./pages/affiliate/AffiliatePrograms'));
const ReferralLanding       = lazy(() => import('./pages/affiliate/ReferralLanding'));

/* ── Chat — adjust these TWO lines to match YOUR actual file names ── */
const Chats = lazy(() => import('./pages/chat/ChatList'));
const ChatDetail = lazy(() => import('./pages/chat/ChatRoom'));

/* ── Monetisation ── */
const MonetisationHub    = lazy(() => import('./pages/monetisation/MonetisationHub'));
const SubscriptionPage   = lazy(() => import('./pages/monetisation/SubscriptionPage'));
const CoinsPage          = lazy(() => import('./pages/monetisation/CoinsPage'));
const BoostPost          = lazy(() => import('./pages/monetisation/BoostPost'));
const VerificationPage   = lazy(() => import('./pages/monetisation/VerificationPage'));
const BusinessPage       = lazy(() => import('./pages/monetisation/BusinessPage'));

/* ── Real drawer pages ── */
const SettingsPage = lazy(() => import('./pages/settings/SettingsPage'));
const HelpPage     = lazy(() => import('./pages/help/HelpCenter'));
const AboutPage    = lazy(() => import('./pages/about/AboutPage'));

const Opportunities = lazy(() => import('./pages/tools/Opportunities'));
const HashtagFeed   = lazy(() => import('./pages/discover/HashtagFeed'));
const tool = (file, name) => lazy(() => file().then((m) => ({ default: m[name] })));
const postLists = () => import('./pages/tools/PostLists');
const smallTools = () => import('./pages/tools/SmallTools');
const SavedPosts = tool(postLists, 'SavedPosts');
const Memories   = tool(postLists, 'Memories');
const MyQr       = tool(smallTools, 'MyQr');
const MutedWords = tool(smallTools, 'MutedWords');
const ScreenTime = tool(smallTools, 'ScreenTime');

/* ── Loaders ── */
function PageLoader() {
  return (
    <div className="min-h-screen bg-[#E6E9F6] flex items-center justify-center">
      <div className="w-6 h-6 border-2 border-[#7C3AED] border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function Splash() {
  return (
    <div className="fixed inset-0 bg-white flex flex-col items-center justify-center z-50">
      <div
        className="w-20 h-20 rounded-[24px] flex items-center justify-center   mb-4"
        style={{ background:'#7C3AED', animation:'splashIn 0.4s cubic-bezier(0.34,1.56,0.64,1) both' }}
      >
        <span className="text-[#111827] font-black text-3xl">B</span>
      </div>
      <p className="text-[#111827] font-black text-2xl" style={{ animation:'fadeInUp 0.3s ease 0.15s both' }}>B-Link</p>
      <p className="text-[#94A3B8] text-xs mt-1" style={{ animation:'fadeInUp 0.3s ease 0.25s both' }}>Africa's GenZ Platform</p>
      <div className="w-5 h-5 border-2 border-[#7C3AED] border-t-transparent rounded-full animate-spin mt-8" />
      <style>{`
        @keyframes splashIn  { from{opacity:0;transform:scale(0.5)} to{opacity:1;transform:scale(1)} }
        @keyframes fadeInUp  { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }
      `}</style>
    </div>
  );
}

/* ── Guards ── */
function ProtectedRoute({ children }) {
  const { user, profile, loading, profileChecked, recovery, needsMfa } = useAuth();
  if (loading) return <PageLoader />;
  if (!user)   return <Navigate to="/login" replace />;
  if (recovery) return <Navigate to="/reset-password" replace />;
  if (needsMfa) return <Navigate to="/verify-2fa" replace />;
  // signed in, but no profile yet -> finish it first
  if (profileChecked && !profile) return <Navigate to="/complete-profile" replace />;
  return children;
}

function PublicRoute({ children }) {
  const { user, loading, recovery } = useAuth();
  if (loading) return <PageLoader />;
  if (user && !recovery) return <Navigate to="/" replace />;
  return children;
}

/* ── Nav ── */
const NAV_PATHS = ['/', '/discover', '/flash', '/notifications', '/chats', '/profile'];

function AppShell() {
  const { user, loading } = useAuth();
  const location          = useLocation();
  const [splashDone, setSplashDone] = useState(() => !!sessionStorage.getItem('blink_started'));

  useEffect(() => {
    if (!splashDone) {
      const t = setTimeout(() => { setSplashDone(true); sessionStorage.setItem('blink_started','1'); }, 1600);
      return () => clearTimeout(t);
    }
  }, [splashDone]);

  // Theme, text size and media settings follow the person to a new device
  useEffect(() => {
    if (!user?.id) return;
    supabase.from('user_settings').select('theme,font_size,data_saver,autoplay_videos,video_quality,image_quality')
      .eq('user_id', user.id).maybeSingle().then(({ data }) => adoptServerSettings(data)).catch(() => {});
  }, [user?.id]);

  // Real online / last-seen: starts when signed in, stops on sign-out.
  useEffect(() => {
    if (user?.id) startPresence(user.id);
    else stopPresence();
  }, [user?.id]);

  // Warm the main tabs in the background once the app is usable, so
  // switching tabs feels instant instead of waiting on a chunk download.
  useEffect(() => {
    if (!user || loading) return;
    if (navigator.connection && navigator.connection.saveData) return;
    const t = setTimeout(() => {
      [
        () => import('./pages/discover/Discover'),
        () => import('./pages/flash/BFlash'),
        () => import('./pages/notifications/Notifications'),
        () => import('./pages/chat/ChatList'),
        () => import('./pages/profile/Profile'),
        () => import('./pages/feed/CreatePost'),
      ].forEach((load) => load().catch(() => {}));
    }, 2500);
    return () => clearTimeout(t);
  }, [user, loading]);

  if (!splashDone && loading) return <Splash />;

  const showNav = !!user && (
    NAV_PATHS.includes(location.pathname) || location.pathname.startsWith('/profile/')
  );

  return (
    <>
      <NetworkBanner />
      <PushBridge />
      <ReferralClaim />
      <ChatBridge />
      <UpdateGate />
      <AppExtras />
      <ErrorBoundary>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Auth */}
          <Route path="/login"  element={<PublicRoute><Login  /></PublicRoute>} />
          <Route path="/signup" element={<PublicRoute><SignUp /></PublicRoute>} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password"  element={<ResetPassword />} />
          <Route path="/verify"          element={<PublicRoute><OTPVerify /></PublicRoute>} />
          <Route path="/complete-profile" element={<CompleteProfile />} />
          <Route path="/verify-2fa" element={<Verify2FA />} />

          {/* Core */}
          <Route path="/"              element={<ProtectedRoute><Home /></ProtectedRoute>} />
          <Route path="/discover"      element={<ProtectedRoute><Discover /></ProtectedRoute>} />
          <Route path="/flash"         element={<ProtectedRoute><BFlash /></ProtectedRoute>} />
          <Route path="/flash/create"  element={<ProtectedRoute><FlashStudio /></ProtectedRoute>} />
          <Route path="/flash/me"      element={<ProtectedRoute><MyVideos /></ProtectedRoute>} />
          <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
          <Route path="/chats"         element={<ProtectedRoute><Chats /></ProtectedRoute>} />
          <Route path="/chats/:id"     element={<ProtectedRoute><ChatDetail /></ProtectedRoute>} />
          <Route path="/post/:id"      element={<ProtectedRoute><PostDetail /></ProtectedRoute>} />
          <Route path="/create"        element={<ProtectedRoute><CreatePost /></ProtectedRoute>} />
          <Route path="/profile"       element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/profile/:username" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
          <Route path="/edit-profile"  element={<ProtectedRoute><EditProfile /></ProtectedRoute>} />

          {/* Drawer routes */}
          <Route path="/opportunities" element={<ProtectedRoute><Opportunities /></ProtectedRoute>} />
          <Route path="/saved" element={<ProtectedRoute><SavedPosts /></ProtectedRoute>} />
          <Route path="/memories" element={<ProtectedRoute><Memories /></ProtectedRoute>} />
          <Route path="/my-qr" element={<ProtectedRoute><MyQr /></ProtectedRoute>} />
          <Route path="/muted-words" element={<ProtectedRoute><MutedWords /></ProtectedRoute>} />
          <Route path="/screen-time" element={<ProtectedRoute><ScreenTime /></ProtectedRoute>} />
          <Route path="/hashtag/:tag" element={<ProtectedRoute><HashtagFeed /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
          <Route path="/help"     element={<ProtectedRoute><HelpPage /></ProtectedRoute>} />
          <Route path="/about"    element={<ProtectedRoute><AboutPage /></ProtectedRoute>} />

          {/* Admin */}
          <Route path="/admin"          element={<ProtectedRoute><AdminPanel /></ProtectedRoute>} />
          <Route path="/admin/payments" element={<ProtectedRoute><PaymentsAdminPanel /></ProtectedRoute>} />

          {/* Monetisation */}
          <Route path="/premium"       element={<ProtectedRoute><MonetisationHub /></ProtectedRoute>} />
          <Route path="/payments"      element={<ProtectedRoute><PaymentHistoryPage /></ProtectedRoute>} />
          <Route path="/business"                  element={<ProtectedRoute><BusinessDashboard /></ProtectedRoute>} />
          <Route path="/business/profile"          element={<ProtectedRoute><BusinessProfileEditor /></ProtectedRoute>} />
          <Route path="/business/leads"            element={<ProtectedRoute><BusinessLeads /></ProtectedRoute>} />
          <Route path="/business/campaigns"        element={<ProtectedRoute><SponsoredCampaigns /></ProtectedRoute>} />
          <Route path="/business/campaigns/:id"    element={<ProtectedRoute><CampaignEditor /></ProtectedRoute>} />
          <Route path="/directory"                 element={<ProtectedRoute><Directory /></ProtectedRoute>} />
          <Route path="/directory/:slug"           element={<ProtectedRoute><BusinessProfileView /></ProtectedRoute>} />
          <Route path="/admin/monetisation"        element={<ProtectedRoute><MonetisationAdmin /></ProtectedRoute>} />
          <Route path="/r/:code"                   element={<ReferralLanding />} />
          <Route path="/services"                  element={<ProtectedRoute><Marketplace /></ProtectedRoute>} />
          <Route path="/services/:id"              element={<ProtectedRoute><ServiceDetail /></ProtectedRoute>} />
          <Route path="/business/services"         element={<ProtectedRoute><MyServices /></ProtectedRoute>} />
          <Route path="/business/services/:id"     element={<ProtectedRoute><ServiceEditor /></ProtectedRoute>} />
          <Route path="/orders"                    element={<ProtectedRoute><Orders /></ProtectedRoute>} />
          <Route path="/orders/:id"                element={<ProtectedRoute><OrderDetail /></ProtectedRoute>} />
          <Route path="/business/earnings"         element={<ProtectedRoute><Earnings /></ProtectedRoute>} />
          <Route path="/events"                    element={<ProtectedRoute><Events /></ProtectedRoute>} />
          <Route path="/events/:id"                element={<ProtectedRoute><EventDetail /></ProtectedRoute>} />
          <Route path="/tickets"                   element={<ProtectedRoute><MyTickets /></ProtectedRoute>} />
          <Route path="/business/events"           element={<ProtectedRoute><OrganizerEvents /></ProtectedRoute>} />
          <Route path="/business/events/:id"       element={<ProtectedRoute><EventEditor /></ProtectedRoute>} />
          <Route path="/business/events/:id/scan"  element={<ProtectedRoute><TicketScanner /></ProtectedRoute>} />
          <Route path="/brand-deals"               element={<ProtectedRoute><BrandDeals /></ProtectedRoute>} />
          <Route path="/brand-deals/:id"           element={<ProtectedRoute><BrandDealDetail /></ProtectedRoute>} />
          <Route path="/business/brand"            element={<ProtectedRoute><BrandCampaigns /></ProtectedRoute>} />
          <Route path="/business/brand/:id"        element={<ProtectedRoute><BrandCampaignEditor /></ProtectedRoute>} />
          <Route path="/affiliate"                 element={<ProtectedRoute><AffiliateHub /></ProtectedRoute>} />
          <Route path="/business/affiliate"        element={<ProtectedRoute><AffiliatePrograms /></ProtectedRoute>} />
          <Route path="/shop"                     element={<ProtectedRoute><Shop /></ProtectedRoute>} />
          <Route path="/gifts"                    element={<ProtectedRoute><GiftWallet /></ProtectedRoute>} />
          <Route path="/promote"                  element={<ProtectedRoute><PromoteCenter /></ProtectedRoute>} />
          <Route path="/challenges"               element={<ProtectedRoute><Challenges /></ProtectedRoute>} />
          <Route path="/challenges/:id"           element={<ProtectedRoute><ChallengeDetail /></ProtectedRoute>} />
          <Route path="/business/challenges"      element={<ProtectedRoute><BrandChallenges /></ProtectedRoute>} />
          <Route path="/business/challenges/new"  element={<ProtectedRoute><ChallengeEditor /></ProtectedRoute>} />
          <Route path="/business/challenges/:id/edit" element={<ProtectedRoute><ChallengeEditor /></ProtectedRoute>} />
          <Route path="/business/bundles"         element={<ProtectedRoute><Bundles /></ProtectedRoute>} />
          <Route path="/perks"                    element={<ProtectedRoute><Perks /></ProtectedRoute>} />
          <Route path="/analytics"                element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
          <Route path="/schedule"                 element={<ProtectedRoute><SchedulePosts /></ProtectedRoute>} />
          <Route path="/commerce/fees"            element={<ProtectedRoute><Fees /></ProtectedRoute>} />
          <Route path="/commerce"                 element={<ProtectedRoute><CommerceHub /></ProtectedRoute>} />
          <Route path="/commerce/library"         element={<ProtectedRoute><DigitalLibrary /></ProtectedRoute>} />
          <Route path="/commerce/tips"            element={<ProtectedRoute><CommerceTips /></ProtectedRoute>} />
          <Route path="/commerce/business-tools"   element={<ProtectedRoute><BusinessTools /></ProtectedRoute>} />
          <Route path="/commerce/:module"           element={<ProtectedRoute><ModuleBrowse /></ProtectedRoute>} />
          <Route path="/commerce/:module/new"       element={<ProtectedRoute><ModuleEditor /></ProtectedRoute>} />
          <Route path="/commerce/:module/:id"       element={<ProtectedRoute><ModuleDetail /></ProtectedRoute>} />
          <Route path="/commerce/:module/:id/edit"  element={<ProtectedRoute><ModuleEditor /></ProtectedRoute>} />
          <Route path="/subscription"  element={<ProtectedRoute><SubscriptionPage /></ProtectedRoute>} />
          <Route path="/coins"         element={<ProtectedRoute><CoinsPage /></ProtectedRoute>} />
          <Route path="/verification"  element={<ProtectedRoute><VerificationPage /></ProtectedRoute>} />
          <Route path="/business-page" element={<ProtectedRoute><BusinessPage /></ProtectedRoute>} />

          {/* Catch-all */}
          <Route path="*" element={<Navigate to={user ? '/' : '/login'} replace />} />
        </Routes>
      </Suspense>
      </ErrorBoundary>
      {showNav && <BottomNav />}
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </BrowserRouter>
  );
}