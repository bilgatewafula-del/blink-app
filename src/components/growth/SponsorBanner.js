// src/components/growth/SponsorBanner.js
// A clearly labelled sponsor slot (e.g. a brand challenge). Renders nothing unless the server returns a live one.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, Sparkles } from 'lucide-react';
import { getSponsorBanner } from '../../lib/growthApi';

export default function SponsorBanner({ slot, className = '' }) {
  const navigate = useNavigate();
  const [b, setB] = useState(null);
  useEffect(() => { let off = false; getSponsorBanner(slot).then((r) => { if (!off) setB(r); }).catch(() => {}); return () => { off = true; }; }, [slot]);
  if (!b || !b.challenge_id) return null;
  return (
    <button onClick={() => navigate(`/challenges/${b.challenge_id}`)} className={`w-full text-left rounded-2xl overflow-hidden relative active:scale-[0.99] transition-transform ${className}`} aria-label={`Sponsored challenge: ${b.title}`}>
      <div className="relative bg-gradient-to-br from-[#4C1D95] to-[#7C3AED] p-4 flex items-center gap-3">
        {b.cover_url && <img src={b.cover_url} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover opacity-25" />}
        <div className="relative w-11 h-11 rounded-xl bg-white/15 text-white flex items-center justify-center flex-shrink-0"><Sparkles size={22} strokeWidth={1.6} /></div>
        <div className="relative min-w-0 flex-1">
          <p className="text-white/80 text-[10.5px] font-bold uppercase tracking-wider">Sponsored{b.sponsor_name ? ` · ${b.sponsor_name}` : ''}</p>
          <p className="text-white font-extrabold text-[15px] leading-snug truncate">{b.title}</p>
          {b.hashtag && <p className="text-white/85 text-[12.5px] font-semibold">#{b.hashtag}</p>}
        </div>
        <ChevronRight size={18} className="relative text-white/80 flex-shrink-0" />
      </div>
    </button>
  );
}
