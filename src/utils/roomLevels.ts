export const MIN_ROOM_LEVEL = 1;
export const MAX_ROOM_LEVEL = 30;

export const ROOM_SEAT_TIERS = [8, 10, 12, 14, 16, 20, 24] as const;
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
  if (level >= 30) return 24;
  if (level >= 25) return 20;
  if (level >= 20) return 16;
  if (level >= 15) return 14;
  if (level >= 10) return 12;
  if (level >= 5) return 10;
  return 8;
}

function resolveMaxListenersForLevel(level: number): number {
  const table: Record<number, number> = {
    1: 30,
    2: 35,
    3: 40,
    4: 50,
    5: 60,
    6: 70,
    7: 80,
    8: 90,
    9: 105,
    10: 120,
    11: 135,
    12: 150,
    13: 170,
    14: 195,
    15: 220,
    16: 245,
    17: 275,
    18: 310,
    19: 350,
    20: 400,
    21: 440,
    22: 480,
    23: 530,
    24: 585,
    25: 650,
    26: 710,
    27: 780,
    28: 850,
    29: 920,
    30: 1000,
  };
  return table[level] ?? 30;
}

function resolveRankTitle(level: number): { title: string; badgeColor: string } {
  if (level >= 30) return { title: 'قصر صَوتنا الأسطوري', badgeColor: '#FDE68A' };
  if (level >= 25) return { title: 'الديوانية الملكية', badgeColor: '#FBBF24' };
  if (level >= 20) return { title: 'القاعة الذهبية', badgeColor: '#F59E0B' };
  if (level >= 15) return { title: 'الصالون البنفسجي الفاخر', badgeColor: '#C084FC' };
  if (level >= 10) return { title: 'المجلس الماسي', badgeColor: '#38BDF8' };
  if (level >= 5) return { title: 'المجلس الفضي', badgeColor: '#CBD5E1' };
  return { title: 'مجلس صَوتنا', badgeColor: '#A78BFA' };
}

function resolveUnlockSummary(level: number, seats: RoomSeatTier, listeners: number): string {
  switch (level) {
    case 1:
      return `تشغيل الغرفة الدائمة بـ 8 مايكات وسعة ${listeners} مستمع`;
    case 2:
      return `سعة ${listeners} مستمع + ترحيب تلقائي بالزوار`;
    case 3:
      return `سعة ${listeners} مستمع + عرض إعلان الغرفة المثبت`;
    case 4:
      return `سعة ${listeners} مستمع + شارة الغرفة النشطة`;
    case 5:
      return `فتح 10 مايكات + زيادة السعة إلى ${listeners} مستمع`;
    case 10:
      return `فتح 12 مايك + زيادة السعة إلى ${listeners} مستمع`;
    case 15:
      return `فتح 14 مايك + زيادة السعة إلى ${listeners} مستمع وإطار متوهج`;
    case 20:
      return `فتح 16 مايك + زيادة السعة إلى ${listeners} مستمع وأولوية الترتيب`;
    case 25:
      return `فتح 20 مايك + زيادة السعة إلى ${listeners} مستمع وبث صوتي فائق`;
    case 30:
      return `فتح 24 مايك (الحد الأقصى) + سعة ${listeners.toLocaleString('en-US')} مستمع وتاج الأسطورة`;
    default:
      return `رفع السعة إلى ${listeners} مستمع (${seats} مايكات متاحة)`;
  }
}

export function getXpForRoomLevel(level: number): number {
  const clamped = Math.max(MIN_ROOM_LEVEL, Math.min(MAX_ROOM_LEVEL, Math.floor(level)));
  if (clamped <= 1) return 0;
  return Math.round(800 * Math.pow(clamped - 1, 2.2));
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
      .filter((d) => [1, 5, 10, 15, 20, 25, 30].includes(d.level))
      .map((d) => `مستوى ${d.level}: ${d.unlockSummary}`),
  };
}

export function getMinimumLevelForSeats(seatsCount: number): number {
  if (seatsCount <= 8) return 1;
  if (seatsCount <= 10) return 5;
  if (seatsCount <= 12) return 10;
  if (seatsCount <= 14) return 15;
  if (seatsCount <= 16) return 20;
  if (seatsCount <= 20) return 25;
  return 30;
}

export function isSeatTierUnlocked(roomLevel: number, seatsCount: number): boolean {
  const def = getRoomLevelDef(roomLevel);
  return seatsCount <= def.maxSeatsAllowed;
}

export function getRoomSeatLimitError(roomLevel: number, requestedSeats: number): string | null {
  if (!ROOM_SEAT_TIERS.includes(requestedSeats as RoomSeatTier)) {
    return 'عدد المايكات المطلوب غير صالح.';
  }
  const def = getRoomLevelDef(roomLevel);
  if (requestedSeats > def.maxSeatsAllowed) {
    const reqLevel = getMinimumLevelForSeats(requestedSeats);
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
