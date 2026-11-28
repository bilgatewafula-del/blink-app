// src/components/CreatePostCard.js — compact "Create a post" composer on Home.
// Prompt row + Photo / Video shortcuts in ONE small card. It only routes into the existing
// /create page (the one real post-creation flow); Photo and Video ask that page to open its
// own file picker, so uploads, limits and Cloudinary logic stay in one place.
import { useNavigate } from 'react-router-dom';
import { ImagePlus, Clapperboard } from 'lucide-react';
import Avatar from './Avatar';
import { useAuth } from '../context/AuthContext';

export default function CreatePostCard() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const ring = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]';

  return (
    <section className="px-3 pt-3" aria-label="Create a post">
      <div className="bl-card rounded-[20px] px-3.5 pt-3 pb-1.5">
        <div className="flex items-center gap-3">
          <Avatar url={profile?.avatar_url} name={profile?.display_name} size={11} />
          <button
            onClick={() => navigate('/create')}
            aria-label="Create a post"
            className={'flex-1 min-w-0 text-left bl-raised bl-hover rounded-full px-4 py-2.5 transition-colors active:scale-[0.99] ' + ring}
          >
            <span className="block bl-sub text-[15px] truncate">What's happening? Share with B-Link...</span>
          </button>
        </div>

        <div className="mt-2 flex items-center">
          <button
            onClick={() => navigate('/create?attach=photo')}
            className={'flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bl-text bl-hover font-semibold text-[14px] transition-colors ' + ring}
          >
            <ImagePlus size={20} className="text-[#34D399]" /> Photo
          </button>
          <span aria-hidden="true" className="w-px h-6" style={{ background: 'var(--bl-line)' }} />
          <button
            onClick={() => navigate('/create?attach=video')}
            className={'flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bl-text bl-hover font-semibold text-[14px] transition-colors ' + ring}
          >
            <Clapperboard size={20} className="text-[#FB7185]" /> Video
          </button>
        </div>
      </div>
    </section>
  );
}
