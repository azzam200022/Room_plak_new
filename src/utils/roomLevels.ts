export const MIN_ROOM_LEVEL = 1;
export const MAX_ROOM_LEVEL = 50;
export const MIN_LEVEL_FOR_MICS = 10;

export const ROOM_SEAT_TIERS = [0, 4, 6, 8, 10, 12] as const;
export type RoomSeatTier = (typeof ROOM_SEAT_TIERS)[number];

export interface RoomLevelDefinition {
  level: number;
  minXp: number;
  title: string;
  maxSeatsAllowed: RoomSeatTier;
  maxListenersAllowed: number;
  unlockSummary: string;
  badgeColor: string;
}

export interface RoomLevelProgress {
  level: number;
  xp: number;
  currentLevelMinXp: number;
  nextLevelXp: number | null;
  xpToNextLevel: number;
  progressPct: number;
  title: string;
  maxSeatsAllowed: RoomSeatTier;
  maxListenersAllowed: number;
  unlockSummary: string;
  badgeColor: string;
  unlockedPerks: string[];
}

function resolveSeatsForLevel(level: number): RoomSeatTier {
  if (level >= 42) return 12;
  if (level >= 34) return 10;
  if (level >= 26) return 8;
  if (level >= 18) return 6;
  if (level >= 10) return 4;
  return 0;
}

function resolveMaxListenersForLevel(level: number): number {
  const clamped = Math.max(MIN_ROOM_LEVEL, Math.min(MAX_ROOM_LEVEL, Math.floor(level || 1)));
  if (clamped <= 1) return 30;
  if (clamped >= 50) return 2000;
  return Math.round(30 + Math.pow((clamped - 1) / 49, 1.55) * 1970);
}

function resolveRankTitle(level: number): { title: string; badgeColor: string } {
  if (level >= 50) return { title: 'قصر صَوتنا الأسطوري', badgeColor: '#FEF08A' };
  if (level >= 42) return { title: 'العرش الملكي', badgeColor: '#FDE68A' };
  if (level >= 34) return { title: 'الديوانية الملكية', badgeColor: '#FBBF24' };
  if (level >= 26) return { title: 'القاعة الذهبية', badgeColor: '#F59E0B' };
  if (level >= 18) return { title: 'الصالون البنفسجي الفاخر', badgeColor: '#C084FC' };
  if (level >= 10) return { title: 'المجلس الماسي', badgeColor: '#38BDF8' };
  if (level >= 5) return { title: 'المجلس الفضي', badgeColor: '#CBD5E1' };
  return { title: 'مجلس صَوتنا', badgeColor: '#A78BFA' };
}

function resolveUnlockSummary(level: number, seats: RoomSeatTier, listeners: number): string {
  switch (level) {
    case 1:
      return `تشغيل الغرفة الدائمة بسعة ${listeners} مستمع (المايكات تفتح عند المستوى 10)`;
    case 5:
      return `زيادة السعة إلى ${listeners} مستمع + شارة المجلس الفضي`;
    case 10:
      return `فتح أول 4 مايكات + زيادة السعة إلى ${listeners} مستمع`;
    case 18:
      return `فتح 6 مايكات + زيادة السعة إلى ${listeners} مستمع وإطار متوهج`;
    case 26:
      return `فتح 8 مايكات + زيادة السعة إلى ${listeners} مستمع وأولوية الترتيب`;
    case 34:
      return `فتح 10 مايكات + زيادة السعة إلى ${listeners} مستمع وتخطيط 2 بالأعلى و8 بالأسفل`;
    case 42:
      return `فتح 12 مايك (الحد الأقصى) + زيادة السعة إلى ${listeners} مستمع`;
    case 50:
      return `أعلى مستوى للغرفة • 12 مايك + سعة ${listeners.toLocaleString('en-US')} مستمع وتاج الأسطورة`;
    default:
      return seats > 0
        ? `رفع السعة إلى ${listeners} مستمع (${seats} مايكات متاحة)`
        : `رفع السعة إلى ${listeners} مستمع (المايكات تفتح عند المستوى 10)`;
  }
}

export function getXpForRoomLevel(level: number): number {
  const clamped = Math.max(MIN_ROOM_LEVEL, Math.min(MAX_ROOM_LEVEL, Math.floor(level)));
  if (clamped <= 1) return 0;
  return Math.round(700 * Math.pow(clamped - 1, 2.15));
}

export const ROOM_LEVEL_DEFINITIONS: RoomLevelDefinition[] = Array.from(
  { length: MAX_ROOM_LEVEL },
  (_, index) => {
    const level = index + 1;
    const maxSeatsAllowed = resolveSeatsForLevel(level);
    const maxListenersAllowed = resolveMaxListenersForLevel(level);
    const { title, badgeColor } = resolveRankTitle(level);
    return {
      level,
      minXp: getXpForRoomLevel(level),
      title,
      maxSeatsAllowed,
      maxListenersAllowed,
      unlockSummary: resolveUnlockSummary(level, maxSeatsAllowed, maxListenersAllowed),
      badgeColor,
    };
  }
);

export function getRoomLevelDef(level: number): RoomLevelDefinition {
  const clamped = Math.max(MIN_ROOM_LEVEL, Math.min(MAX_ROOM_LEVEL, Math.floor(level || 1)));
  return ROOM_LEVEL_DEFINITIONS[clamped - 1];
}

export function calculateRoomLevelFromXp(rawXp: number): RoomLevelProgress {
  const xp = Math.max(0, Math.floor(Number.isFinite(rawXp) ? rawXp : 0));
  let matched = ROOM_LEVEL_DEFINITIONS[0];
  for (const def of ROOM_LEVEL_DEFINITIONS) {
    if (xp >= def.minXp) {
      matched = def;
    } else {
      break;
    }
  }
  const nextDef =
    matched.level < MAX_ROOM_LEVEL ? ROOM_LEVEL_DEFINITIONS[matched.level] : null;
  const span = nextDef ? nextDef.minXp - matched.minXp : 0;
  const progressPct = nextDef
    ? Math.min(100, Math.max(0, Math.round(((xp - matched.minXp) / Math.max(1, span)) * 100)))
    : 100;

  return {
    level: matched.level,
    xp,
    currentLevelMinXp: matched.minXp,
    nextLevelXp: nextDef ? nextDef.minXp : null,
    xpToNextLevel: nextDef ? Math.max(0, nextDef.minXp - xp) : 0,
    progressPct,
    title: matched.title,
    maxSeatsAllowed: matched.maxSeatsAllowed,
    maxListenersAllowed: matched.maxListenersAllowed,
    unlockSummary: matched.unlockSummary,
    badgeColor: matched.badgeColor,
    unlockedPerks: ROOM_LEVEL_DEFINITIONS.slice(0, matched.level)
      .filter((d) => [1, 5, 10, 18, 26, 34, 42, 50].includes(d.level))
      .map((d) => `مستوى ${d.level}: ${d.unlockSummary}`),
  };
}

export function getMinimumLevelForSeats(seatsCount: number): number {
  if (seatsCount <= 0) return 1;
  if (seatsCount <= 4) return 10;
  if (seatsCount <= 6) return 18;
  if (seatsCount <= 8) return 26;
  if (seatsCount <= 10) return 34;
  return 42;
}

export function isSeatTierUnlocked(roomLevel: number, seatsCount: number): boolean {
  const def = getRoomLevelDef(roomLevel);
  return seatsCount <= def.maxSeatsAllowed;
}

export function getRoomSeatLimitError(roomLevel: number, requestedSeats: number): string | null {
  if (!ROOM_SEAT_TIERS.includes(requestedSeats as RoomSeatTier)) {
    return 'عدد المايكات المطلوب غير صالح (الحد الأقصى 12 مايك).';
  }
  const def = getRoomLevelDef(roomLevel);
  if (requestedSeats > def.maxSeatsAllowed) {
    const reqLevel = getMinimumLevelForSeats(requestedSeats);
    if (requestedSeats > 0 && def.level < MIN_LEVEL_FOR_MICS) {
      return `المايكات تفتح عند وصول الغرفة للمستوى ${MIN_LEVEL_FOR_MICS} (تبدأ بـ 4 مايكات وحتى 12 مايك). المستوى الحالي ${def.level}.`;
    }
    return `فتح ${requestedSeats} مايك يتطلب وصول الغرفة للمستوى ${reqLevel} (المستوى الحالي ${def.level}).`;
  }
  return null;
}

export function getInitialRoomProgressForSeats(seatsCount: number): {
  roomLevel: number;
  roomXp: number;
  maxListeners: number;
} {
  const minLvl = getMinimumLevelForSeats(seatsCount);
  const def = getRoomLevelDef(minLvl);
  return {
    roomLevel: def.level,
    roomXp: def.minXp,
    maxListeners: def.maxListenersAllowed,
  };
}
