import { useState, useEffect, useRef } from 'react';
import { RoleIcon, PlanIcon } from './ui';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { formatNumber } from '../utils/formatNumber';
import { getActivePlan, PLANS } from '../utils/paymentUtils';
import VerifiedBadge from './VerifiedBadge';
import { X, Home, Compass, Bell, MessageCircle, User, Settings, HelpCircle, Info, Shield, DollarSign, CheckCircle, Building2, Coins, Star, LogOut, ChevronRight, Store, Landmark, Briefcase, ShoppingBag, CalendarDays, Handshake, Percent, LayoutGrid, Palette, Trophy } from 'lucide-react';
import useBackClose from '../hooks/useBackClose';

export default function Drawer({ isOpen, onClose }) {
  const navigate              = useNavigate();
  const location               = useLocation();
  const { profile, signOut }   = useAuth();
  const touchStartX            = useRef(null);
  const panelRef                = useRef(null);

  // Keep the drawer mounted briefly after `isOpen` goes false so the
  // slide-out animation can actually play — the original component
  // did `if (!isOpen) return null`, which unmounts instantly and
  // makes the drawer disappear with no exit transition at all.
  const [mounted, setMounted]   = useState(isOpen);
  const [closing, setClosing]   = useState(false);

  useEffect(() => {
    if (isOpen) { setMounted(true); setClosing(false); }
  }, [isOpen]);

  useBackClose(isOpen, () => requestClose());

  const requestClose = () => {
    setClosing(true);
    setTimeout(() => { setMounted(false); onClose(); }, 180); // matches slideOutLeft duration
  };

  // Lock body scroll while open — previously the page behind the
  // backdrop could still scroll on mobile while the drawer was open.
  useEffect(() => {
    if (!mounted) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [mounted]);

  // Close on Escape — wasn't wired up at all before.
  useEffect(() => {
    if (!mounted) return;
    const onKey = (e) => { if (e.key === 'Escape') requestClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);

  // Swipe-to-dismiss — a slide-in drawer with no drag-to-close reads
  // unfinished on mobile, where it's the expected gesture.
  const handleTouchStart = (e) => { touchStartX.current = e.touches[0].clientX; };
  const handleTouchMove = (e) => {
    if (touchStartX.current == null || !panelRef.current) return;
    const diff = e.touches[0].clientX - touchStartX.current;
    if (diff < 0) {
      panelRef.current.style.transform = `translateX(${diff}px)`;
    }
  };
  const handleTouchEnd = (e) => {
    if (touchStartX.current == null || !panelRef.current) return;
    const diff = e.changedTouches[0].clientX - touchStartX.current;
    panelRef.current.style.transform = '';
    if (diff < -80) requestClose();
    touchStartX.current = null;
  };

  const activePlan  = getActivePlan(profile);
  const planInfo    = PLANS[activePlan];
  const isAdmin     = ['blink','admin','moderator'].includes(profile?.role);

  const go = (path) => { requestClose(); setTimeout(() => navigate(path, { replace: !!window.history.state?.overlays }), 0); };

  const handleSignOut = async () => {
    requestClose();
    await signOut();
  };

  const MAIN = [
    { icon: Home,         label: 'Home',           path: '/'              },
    { icon: Compass,      label: 'Discover',        path: '/discover'      },
    { icon: MessageCircle,label: 'Chats',           path: '/chats'         },
    { icon: Bell,         label: 'Notifications',   path: '/notifications' },
    { icon: User,         label: 'My Profile',      path: '/profile'       },
  ];

  const MONETISE = [
    { icon: Star,         label: 'B-Link Premium',  path: '/premium'       },
    { icon: Coins,        label: 'My Coins',         path: '/coins',
      badge: formatNumber(profile?.coins_balance || 0)             },
    { icon: CheckCircle,  label: 'Get Verified',     path: '/verification',
      badge: profile?.is_verified ? '✓ Active' : null                       },
    { icon: Building2,    label: 'Business Page',   path: '/business-page',
      badge: profile?.is_business ? 'Active' : null                         },
    { icon: Briefcase,    label: 'Business Hub',    path: '/business'      },
    { icon: LayoutGrid,   label: 'Commerce',        path: '/commerce'      },
    { icon: Palette,      label: 'Shop',            path: '/shop'          },
    { icon: Trophy,       label: 'Challenges',      path: '/challenges'    },
    { icon: Store,        label: 'Business Directory', path: '/directory'  },
    { icon: ShoppingBag,  label: 'Services',        path: '/services'      },
    { icon: CalendarDays, label: 'Events & Tickets', path: '/events'       },
    { icon: Handshake,    label: 'Brand Deals',     path: '/brand-deals'   },
    { icon: Percent,      label: 'Affiliate',       path: '/affiliate'     },
  ];

  const TOOLS = [
    { icon: Briefcase,    label: 'Opportunities',   path: '/opportunities' },
    { icon: Star,         label: 'Saved posts',     path: '/saved'         },
    { icon: CalendarDays, label: 'Memories',        path: '/memories'      },
    { icon: User,         label: 'My QR code',      path: '/my-qr'         },
    { icon: Shield,       label: 'Muted words',     path: '/muted-words'   },
    { icon: Info,         label: 'Screen time',     path: '/screen-time'   },
  ];

  const ADMIN_ITEMS = [
    { icon: Shield,       label: 'Admin Panel',     path: '/admin'          },
    { icon: DollarSign,   label: 'Payments',        path: '/admin/payments' },
    { icon: Landmark,     label: 'Monetisation',    path: '/admin/monetisation' },
  ];

  const SUPPORT = [
    { icon: Settings,     label: 'Settings',        path: '/settings'      },
    { icon: HelpCircle,   label: 'Help Center',     path: '/help'          },
    { icon: Info,         label: 'About B-Link',    path: '/about'         },
  ];

  if (!mounted) return null;

  return (
    <>
      <div
        className={`fixed inset-0 bg-black/60 backdrop-blur-sm z-40 ${closing ? 'animate-fadeOut' : 'animate-fadeIn'}`}
        onClick={requestClose}
      />

      <div
        ref={panelRef}
        className={`fixed top-0 left-0 bottom-0 z-50 flex flex-col bg-white border-r border-[#E2E8F0] shadow-2xl transition-transform ${closing ? 'animate-slideOutLeft' : 'animate-slideInLeft'}`}
        style={{ width: 'min(85vw, 320px)' }}
        onClick={e => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        role="dialog"
        aria-modal="true"
        aria-label="Navigation menu"
      >
        <div className="flex items-center justify-between px-4 pt-5 pb-4 border-b border-[#E2E8F0]">
          <button
            onClick={() => go('/profile')}
            className="flex items-center gap-3 flex-1 min-w-0 text-left"
          >
            {profile?.avatar_url ? (
              <img src={profile.avatar_url} alt="" className="w-12 h-12 rounded-full object-cover flex-shrink-0" />
            ) : (
              <div className="w-12 h-12 rounded-full bg-[#7C3AED] flex items-center justify-center text-white font-bold text-lg flex-shrink-0">
                {profile?.display_name?.[0]?.toUpperCase() || 'B'}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-[#111827] font-bold text-[15px] truncate">{profile?.display_name || 'B-Link User'}</p>
                {profile?.is_verified && <VerifiedBadge size={14} />}
                {profile?.role === 'blink' && <RoleIcon role="blink" size={14} />}
              </div>
              <p className="text-[#64748B] text-xs truncate">@{profile?.username || 'user'}</p>
              <div className="flex items-center gap-3 mt-1">
                <span className="text-[#64748B] text-[11px]">
                  <span className="text-[#111827] font-semibold">{formatNumber(profile?.followers_count || 0)}</span> followers
                </span>
                <span className="text-[#64748B] text-[11px]">
                  <span className="text-[#111827] font-semibold">{formatNumber(profile?.posts_count || 0)}</span> posts
                </span>
              </div>
            </div>
          </button>
          <button onClick={requestClose} aria-label="Close menu" className="text-[#64748B] hover:text-[#111827] p-1 flex-shrink-0 ml-2 active:scale-90 transition-transform">
            <X size={20} />
          </button>
        </div>

        {activePlan !== 'free' && (
          <div
            className="mx-4 mt-3 px-3 py-2 rounded-xl flex items-center gap-2"
            style={{ background: planInfo?.color + '15', border: '1px solid ' + planInfo?.color + '30' }}
          >
            <PlanIcon plan={activePlan} size={18} />
            <div className="flex-1 min-w-0">
              <p className="text-[#111827] font-bold text-[13px]">{planInfo?.label} Plan</p>
              {profile?.subscription_expires_at && (
                <p className="text-[#64748B] text-[10px]">
                  expires {new Date(profile.subscription_expires_at).toLocaleDateString('en-KE',{day:'numeric',month:'short'})}
                </p>
              )}
            </div>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain select-none py-2">
          <div className="px-2 mb-1">
            {MAIN.map(item => (
              <NavItem key={item.path} item={item} onPress={() => go(item.path)} active={location.pathname === item.path} />
            ))}
          </div>

          <SectionLabel label="My tools" />
          <div className="px-2 mb-1">
            {TOOLS.map(item => (
              <NavItem key={item.path} item={item} onPress={() => go(item.path)} active={location.pathname === item.path} />
            ))}
          </div>

          <SectionLabel label="Premium & Earnings" />
          <div className="px-2 mb-1">
            {MONETISE.map(item => (
              <NavItem key={item.path} item={item} onPress={() => go(item.path)} active={location.pathname === item.path} />
            ))}
          </div>

          {isAdmin && (
            <>
              <SectionLabel label="Administration" />
              <div className="px-2 mb-1">
                {ADMIN_ITEMS.map(item => (
                  <NavItem key={item.path} item={item} onPress={() => go(item.path)} admin active={location.pathname === item.path} />
                ))}
              </div>
            </>
          )}

          <SectionLabel label="Support" />
          <div className="px-2 mb-2">
            {SUPPORT.map(item => (
              <NavItem key={item.path} item={item} onPress={() => go(item.path)} active={location.pathname === item.path} />
            ))}
          </div>
        </div>

        <div className="border-t border-[#E2E8F0] px-4 py-4" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-red-600 hover:bg-red-500/10 active:scale-[0.98] transition-all"
          >
            <LogOut size={18} />
            <span className="font-semibold text-[14px]">Sign Out</span>
          </button>
          <p className="text-[#94A3B8] text-[10px] text-center mt-2">B-Link v2.0.0 · Made for Africa</p>
        </div>
      </div>
    </>
  );
}

function SectionLabel({ label }) {
  return (
    <p className="text-[#64748B] text-[10px] font-bold uppercase tracking-widest px-5 pt-3 pb-1">
      {label}
    </p>
  );
}

function NavItem({ item, onPress, admin, active }) {
  const Icon = item.icon;
  return (
    <button
      onClick={onPress}
      aria-current={active ? 'page' : undefined}
      className={'w-full flex items-center gap-3 px-3 py-3 rounded-xl transition-all text-left active:scale-[0.98] ' +
        (active
          ? (admin ? 'bg-red-500/[0.08]' : 'bg-[#7C3AED]/[0.10]')
          : (admin ? 'hover:bg-red-500/10' : 'hover:bg-[#F1F5F9]'))}
    >
      <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${
        admin ? 'bg-red-500/15' : active ? 'bg-[#7C3AED]/20' : 'bg-[#F1F5F9]'
      }`}>
        <Icon size={16} className={admin ? 'text-red-600' : active ? 'text-[#6D28D9]' : 'text-[#64748B]'} />
      </div>
      <span className={`flex-1 font-semibold text-[14px] ${
        admin ? 'text-red-600' : active ? 'text-[#111827]' : 'text-[#111827]'
      }`}>
        {item.label}
      </span>
      {item.badge && (
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#7C3AED]/20 text-[#6D28D9] border border-[#7C3AED]/30 flex-shrink-0">
          {item.badge}
        </span>
      )}
      {active
        ? <div className="w-1.5 h-1.5 rounded-full bg-[#7C3AED] flex-shrink-0" />
        : <ChevronRight size={14} className="text-[#64748B] flex-shrink-0" />
      }
    </button>
  );
}