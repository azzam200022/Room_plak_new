export interface AnimatedSmileyItem {
  id: string;
  emoji: string;
  label: string;
  animClass: string;
  glowHex: string;
}

export const ANIMATED_SMILEYS_CATALOG: AnimatedSmileyItem[] = [
  { id: 'laugh_shake', emoji: '😂', label: 'ضحك', animClass: 'anim-smiley-laugh', glowHex: '#FACC15' },
  { id: 'heart_eyes', emoji: '😍', label: 'إعجاب', animClass: 'anim-smiley-pulse', glowHex: '#F472B6' },
  { id: 'fire_burst', emoji: '🔥', label: 'نار', animClass: 'anim-smiley-flicker', glowHex: '#FB923C' },
  { id: 'royal_crown', emoji: '👑', label: 'ملك', animClass: 'anim-smiley-crown', glowHex: '#FDE047' },
  { id: 'love_heart', emoji: '❤️', label: 'قلب', animClass: 'anim-smiley-pulse', glowHex: '#F43F5E' },
  { id: 'kiss_float', emoji: '😘', label: 'قبلة', animClass: 'anim-smiley-bounce', glowHex: '#EC4899' },
  { id: 'clap_wave', emoji: '👏', label: 'تصفيق', animClass: 'anim-smiley-clap', glowHex: '#FBBF24' },
  { id: 'party_pop', emoji: '🥳', label: 'احتفال', animClass: 'anim-smiley-spin-pop', glowHex: '#A855F7' },
  { id: 'cool_shine', emoji: '😎', label: 'فخم', animClass: 'anim-smiley-sway', glowHex: '#38BDF8' },
  { id: 'star_burst', emoji: '🤩', label: 'إبهار', animClass: 'anim-smiley-spin-pop', glowHex: '#FDE047' },
  { id: 'cry_wobble', emoji: '😭', label: 'بكاء', animClass: 'anim-smiley-laugh', glowHex: '#60A5FA' },
  { id: 'rose_gift', emoji: '🌹', label: 'وردة', animClass: 'anim-smiley-sway', glowHex: '#FB7185' },
];

export function findAnimatedSmiley(smileyId?: string): AnimatedSmileyItem | undefined {
  if (!smileyId) return undefined;
  return ANIMATED_SMILEYS_CATALOG.find((s) => s.id === smileyId);
}
