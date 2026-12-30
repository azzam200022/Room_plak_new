export const MIN_USER_LEVEL = 1;
export const MAX_USER_LEVEL = 100;

export interface UserLevelProgress {
  level: number;
  xp: number;
  currentLevelMinXp: number;
  nextLevelXp: number | null;
  xpToNextLevel: number;
  progressPct: number;
  title: string;
  badgeColor: string;
}

export function getXpForUserLevel(level: number): number {
  const clamped = Math.max(MIN_USER_LEVEL, Math.min(MAX_USER_LEVEL, Math.floor(level)));
  if (clamped <= 1) return 0;
  // Smooth progressive curve up to level 100
  return Math.round(420 * Math.pow(clamped - 1, 2.38));
}

export const MAX_USER_XP = getXpForUserLevel(MAX_USER_LEVEL);

export function clampUserXp(rawXp: number): number {
  if (!Number.isFinite(rawXp) || rawXp <= 0) return 0;
  return Math.min(MAX_USER_XP, Math.max(0, Math.floor(rawXp)));
}

export function resolveUserRank(level: number): { title: string; badgeColor: string } {
  if (level >= 100) return { title: 'أسطورة الخلود', badgeColor: '#FEF08A' };
  if (level >= 90) return { title: 'تاج صَوتنا الأسمى', badgeColor: '#FDE68A' };
  if (level >= 80) return { title: 'زعيم الملوك', badgeColor: '#FACC15' };
  if (level >= 70) return { title: 'سلطان القمة', badgeColor: '#FBBF24' };
  if (level >= 60) return { title: 'إمبراطور الماس', badgeColor: '#38BDF8' };
  if (level >= 50) return { title: 'أسطورة صَوتنا', badgeColor: '#FDE68A' };
  if (level >= 40) return { title: 'إمبراطور الصوت', badgeColor: '#FBBF24' };
  if (level >= 30) return { title: 'سفير النخبة', badgeColor: '#F59E0B' };
  if (level >= 20) return { title: 'نجم ملكي', badgeColor: '#C084FC' };
  if (level >= 15) return { title: 'متألق ماسي', badgeColor: '#38BDF8' };
  if (level >= 10) return { title: 'فارس ذهبي', badgeColor: '#FCD34D' };
  if (level >= 5) return { title: 'عضو متميز', badgeColor: '#CBD5E1' };
  return { title: 'عضو جديد', badgeColor: '#A78BFA' };
}

export function calculateUserLevelFromXp(rawXp: number): UserLevelProgress {
  const xp = clampUserXp(rawXp);
  let level = MIN_USER_LEVEL;
  for (let l = MIN_USER_LEVEL + 1; l <= MAX_USER_LEVEL; l++) {
    if (xp >= getXpForUserLevel(l)) {
      level = l;
    } else {
      break;
    }
  }
  const currentLevelMinXp = getXpForUserLevel(level);
  const nextLevelXp = level < MAX_USER_LEVEL ? getXpForUserLevel(level + 1) : null;
  const span = nextLevelXp !== null ? nextLevelXp - currentLevelMinXp : 0;
  const progressPct =
    nextLevelXp !== null
      ? Math.min(100, Math.max(0, Math.round(((xp - currentLevelMinXp) / Math.max(1, span)) * 100)))
      : 100;
  const { title, badgeColor } = resolveUserRank(level);

  return {
    level,
    xp,
    currentLevelMinXp,
    nextLevelXp,
    xpToNextLevel: nextLevelXp !== null ? Math.max(0, nextLevelXp - xp) : 0,
    progressPct,
    title,
    badgeColor,
  };
}
