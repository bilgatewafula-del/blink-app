// src/components/growth/giftIcons.js
import { Gift, Flame, Heart, Crown, Star, Gem, Rocket, Flower2, Coffee, Trophy, Sparkles } from 'lucide-react';
export const GIFT_ICONS = { flame: Flame, heart: Heart, crown: Crown, star: Star, gem: Gem, rocket: Rocket, rose: Flower2, coffee: Coffee, trophy: Trophy, sparkles: Sparkles };
export const giftIcon = (name) => GIFT_ICONS[name] || Gift;
