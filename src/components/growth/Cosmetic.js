// src/components/growth/Cosmetic.js
// Renders purchased cosmetics. Tokens are already validated by cosmeticsLib.safeTokens.
import { Sparkles, Flame, Crown, Heart, Zap, Star, Leaf, Gem } from 'lucide-react';
import { frameStyle, nameStyle } from '../../lib/cosmeticsLib';

const BADGES = { sparkles: Sparkles, flame: Flame, crown: Crown, heart: Heart, bolt: Zap, star: Star, leaf: Leaf, gem: Gem };

export function AvatarFrame({ tokens, children, className = '' }) {
  if (!tokens) return children;
  return <span className={`inline-flex ${className}`} style={frameStyle(tokens)}>{children}</span>;
}

export function NameText({ tokens, children, className = '' }) {
  if (!tokens) return <span className={className}>{children}</span>;
  return <span className={className} style={nameStyle(tokens)}>{children}</span>;
}

export function BadgeIcon({ tokens, size = 16, title }) {
  if (!tokens) return null;
  const Icon = BADGES[tokens.icon] || Sparkles;
  return <span className="inline-flex" title={title} aria-label={title || 'Profile badge'}><Icon size={size} strokeWidth={2} color={tokens.color} fill={tokens.color} fillOpacity={0.18} /></span>;
}
