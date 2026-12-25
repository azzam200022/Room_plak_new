export interface BuiltInAnimatedSticker {
  id: string;
  label: string;
  url: string;
  accentHex: string;
}

export const BUILT_IN_ANIMATED_STICKERS: BuiltInAnimatedSticker[] = [
  { id: 'heart_beat', label: 'قلب نابض', url: '/assets/stickers/animated/heart_beat.svg', accentHex: '#F43F5E' },
  { id: 'rose_bloom', label: 'وردة', url: '/assets/stickers/animated/rose_bloom.svg', accentHex: '#FB7185' },
  { id: 'royal_crown', label: 'تاج ملكي', url: '/assets/stickers/animated/royal_crown.svg', accentHex: '#FDE047' },
  { id: 'laugh_tears', label: 'ضحك', url: '/assets/stickers/animated/laugh_tears.svg', accentHex: '#FACC15' },
  { id: 'fire_aura', label: 'نار', url: '/assets/stickers/animated/fire_aura.svg', accentHex: '#F97316' },
  { id: 'party_pop', label: 'احتفال', url: '/assets/stickers/animated/party_pop.svg', accentHex: '#A855F7' },
  { id: 'kiss_love', label: 'قبلة', url: '/assets/stickers/animated/kiss_love.svg', accentHex: '#EC4899' },
  { id: 'egg_splat', label: 'بيضة', url: '/assets/stickers/animated/egg_splat.svg', accentHex: '#FBBF24' },
  { id: 'coffee_steam', label: 'قهوة', url: '/assets/stickers/animated/coffee_steam.svg', accentHex: '#D97706' },
  { id: 'diamond_flash', label: 'ألماسة', url: '/assets/stickers/animated/diamond_flash.svg', accentHex: '#38BDF8' },
  { id: 'clap_hands', label: 'تصفيق', url: '/assets/stickers/animated/clap_hands.svg', accentHex: '#FBBF24' },
  { id: 'thunder_zap', label: 'صاعقة', url: '/assets/stickers/animated/thunder_zap.svg', accentHex: '#FACC15' },
];

export type ThrowActionId =
  | 'heart'
  | 'rose'
  | 'egg'
  | 'tomato'
  | 'slipper'
  | 'kiss'
  | 'crown'
  | 'coffee'
  | 'diamond'
  | 'fire'
  | 'clap'
  | 'bomb'
  | 'teddy'
  | 'party';

export type ThrowImpactStyle =
  | 'hearts_burst'
  | 'petals_burst'
  | 'egg_splat'
  | 'tomato_splat'
  | 'bonk_spin'
  | 'kiss_mark'
  | 'crown_drop'
  | 'steam_toast'
  | 'crystal_spark'
  | 'fire_blast'
  | 'clap_ripple'
  | 'boom_smoke'
  | 'hug_bounce'
  | 'confetti_pop';

export interface ThrowableActionItem {
  id: ThrowActionId;
  emoji: string;
  label: string;
  accentHex: string;
  impactStyle: ThrowImpactStyle;
  particleEmojis: string[];
}

export const THROWABLE_ACTIONS_CATALOG: ThrowableActionItem[] = [
  { id: 'heart', emoji: '❤️', label: 'قلب', accentHex: '#F43F5E', impactStyle: 'hearts_burst', particleEmojis: ['💖', '💕', '💗', '✨'] },
  { id: 'rose', emoji: '🌹', label: 'وردة', accentHex: '#FB7185', impactStyle: 'petals_burst', particleEmojis: ['🌸', '🌺', '🌹', '✨'] },
  { id: 'egg', emoji: '🥚', label: 'بيضة', accentHex: '#FBBF24', impactStyle: 'egg_splat', particleEmojis: ['🍳', '💛', '💥'] },
  { id: 'tomato', emoji: '🍅', label: 'طماطم', accentHex: '#EF4444', impactStyle: 'tomato_splat', particleEmojis: ['💦', '🔴', '💥'] },
  { id: 'slipper', emoji: '🩴', label: 'شبشب', accentHex: '#F97316', impactStyle: 'bonk_spin', particleEmojis: ['💫', '⭐', '😂'] },
  { id: 'kiss', emoji: '💋', label: 'قبلة', accentHex: '#EC4899', impactStyle: 'kiss_mark', particleEmojis: ['😘', '💖', '💕'] },
  { id: 'crown', emoji: '👑', label: 'تاج', accentHex: '#FDE047', impactStyle: 'crown_drop', particleEmojis: ['✨', '⭐', '💛'] },
  { id: 'coffee', emoji: '☕', label: 'قهوة', accentHex: '#D97706', impactStyle: 'steam_toast', particleEmojis: ['💨', '✨', '🤎'] },
  { id: 'diamond', emoji: '💎', label: 'ألماسة', accentHex: '#38BDF8', impactStyle: 'crystal_spark', particleEmojis: ['✨', '💠', '⭐'] },
  { id: 'fire', emoji: '🔥', label: 'نار', accentHex: '#FB923C', impactStyle: 'fire_blast', particleEmojis: ['🔥', '✨', '💥'] },
  { id: 'clap', emoji: '👏', label: 'تصفيق', accentHex: '#FBBF24', impactStyle: 'clap_ripple', particleEmojis: ['👏', '✨', '🎉'] },
  { id: 'bomb', emoji: '💣', label: 'قنبلة', accentHex: '#A855F7', impactStyle: 'boom_smoke', particleEmojis: ['💥', '💨', '😂'] },
  { id: 'teddy', emoji: '🧸', label: 'دبدوب', accentHex: '#FB923C', impactStyle: 'hug_bounce', particleEmojis: ['💖', '✨', '🧸'] },
  { id: 'party', emoji: '🎉', label: 'احتفال', accentHex: '#C084FC', impactStyle: 'confetti_pop', particleEmojis: ['🎊', '🎉', '✨', '⭐'] },
];

export const BUILT_IN_THROWABLE_IDS: Set<string> = new Set(
  THROWABLE_ACTIONS_CATALOG.map((item) => item.id)
);

export function findThrowableAction(actionId?: string | null): ThrowableActionItem | undefined {
  if (!actionId) return undefined;
  return THROWABLE_ACTIONS_CATALOG.find((item) => item.id === actionId);
}
