import type { GiftItem } from '../types';

export type GiftSectionKey = 'classic' | 'featured' | 'royal';

export interface GiftSectionDef {
  id: GiftSectionKey;
  label: string;
  minPrice: number;
  maxPrice: number | null;
}

export const GIFT_SECTIONS: GiftSectionDef[] = [
  { id: 'classic', label: 'عادية', minPrice: 0, maxPrice: 299 },
  { id: 'featured', label: 'مميزة', minPrice: 300, maxPrice: 1499 },
  { id: 'royal', label: 'ملكية', minPrice: 1500, maxPrice: null },
];

export const GIFTS_PER_HORIZONTAL_PAGE = 8; // 4 top + 4 bottom
export const GIFT_SHARE_PERCENT = 33.3;

/**
 * تصنيف كل هدية تلقائياً حسب قيمتها بالذهب إلى 3 تصنيفات:
 * عادية (<300) | مميزة (300-1499) | ملكية (1500+)
 */
export function resolveGiftSectionByValue(price: number): GiftSectionKey {
  if (price >= 1500) return 'royal';
  if (price >= 300) return 'featured';
  return 'classic';
}

export function getGiftSectionLabel(section: GiftSectionKey): string {
  return GIFT_SECTIONS.find((s) => s.id === section)?.label ?? 'عادية';
}

export function filterGiftsBySection(
  gifts: GiftItem[],
  section: GiftSectionKey
): GiftItem[] {
  return gifts
    .filter((g) => g.enabled !== false && resolveGiftSectionByValue(g.price) === section)
    .sort((a, b) => a.price - b.price);
}

/**
 * تقسيم الهدايا إلى صفحات أفقية بحيث تحتوي كل صفحة على 8 هدايا كحد أقصى (4 في الأعلى + 4 في الأسفل)
 */
export function paginateGiftsHorizontal(
  gifts: GiftItem[],
  pageSize = GIFTS_PER_HORIZONTAL_PAGE
): GiftItem[][] {
  if (gifts.length === 0) return [];
  const safeSize = Math.max(1, pageSize);
  const pages: GiftItem[][] = [];
  for (let i = 0; i < gifts.length; i += safeSize) {
    pages.push(gifts.slice(i, i + safeSize));
  }
  return pages;
}

export function isUserPresentInRoom(
  room: {
    id: string;
    seats: Array<{ occupiedByUid?: string }>;
    listeners: Array<{ uid: string }>;
  },
  uid: string,
  userCurrentRoomId?: string | null
): boolean {
  if (!uid) return false;
  return (
    room.seats.some((s) => s.occupiedByUid === uid) ||
    room.listeners.some((l) => l.uid === uid) ||
    userCurrentRoomId === room.id
  );
}

export type GiftSplitRole = 'recipient' | 'room_owner' | 'app_admin';

export interface GiftSplitCredit {
  uid: string;
  totalCoins: number;
  roles: GiftSplitRole[];
}

export interface GiftSplitBreakdown {
  totalAmount: number;
  sharePercent: number;
  recipientUid: string;
  recipientShare: number;
  roomOwnerUid: string;
  isRoomOwnerPresent: boolean;
  roomOwnerShare: number;
  appAdminUid: string;
  appAdminShare: number;
  totalAllocated: number;
  creditsByUid: Record<string, GiftSplitCredit>;
}

/**
 * تقسيم قيمة الهدية المرسلة بالتساوي على 3 أطراف دون أي ضياع للذهب:
 * 1) المستلم (الثلث الأول)
 * 2) صاحب الغرفة عند تواجده داخل الغرفة وقت الإرسال (الثلث الثاني)
 * 3) مدير التطبيق (الثلث الثالث + أي كسور متبقية لضمان التوازن المالي الكامل)
 *
 * في حال غياب صاحب الغرفة (أو في لعبة مستقلة بلا غرفة)، يحصل المستلم على ثلثه
 * وتحفظ حصة الغرفة غير المستحقة لدى إدارة التطبيق ليبقى إجمالي التوزيع مطابقاً للمبلغ المخصوم.
 */
export function calculateGiftSplit(params: {
  totalAmount: number;
  recipientUid: string;
  roomOwnerUid: string;
  isRoomOwnerPresent: boolean;
  appAdminUid: string;
}): GiftSplitBreakdown {
  const safeTotal =
    Number.isSafeInteger(params.totalAmount) && params.totalAmount > 0
      ? params.totalAmount
      : Number.isFinite(params.totalAmount) && params.totalAmount > 0
        ? Math.floor(params.totalAmount)
        : 0;
  const baseShare = Math.floor(safeTotal / 3);
  const remainder = safeTotal - baseShare * 3;

  const hasPresentOwner = Boolean(params.isRoomOwnerPresent && params.roomOwnerUid);
  const recipientShare = baseShare;
  const roomOwnerShare = hasPresentOwner ? baseShare : 0;
  const rawAdminShare = params.appAdminUid
    ? hasPresentOwner
      ? baseShare + remainder
      : safeTotal - recipientShare
    : 0;
  const appAdminShare = Math.max(0, Math.min(safeTotal - recipientShare - roomOwnerShare, rawAdminShare));

  const creditsByUid: Record<string, GiftSplitCredit> = {};

  const addCredit = (uid: string, amount: number, role: GiftSplitRole) => {
    if (!uid || !Number.isSafeInteger(amount) || amount <= 0) return;
    if (!creditsByUid[uid]) {
      creditsByUid[uid] = { uid, totalCoins: 0, roles: [] };
    }
    creditsByUid[uid].totalCoins += amount;
    creditsByUid[uid].roles.push(role);
  };

  addCredit(params.recipientUid, recipientShare, 'recipient');
  if (roomOwnerShare > 0) {
    addCredit(params.roomOwnerUid, roomOwnerShare, 'room_owner');
  }
  addCredit(params.appAdminUid, appAdminShare, 'app_admin');

  const totalAllocated = Object.values(creditsByUid).reduce((sum, c) => sum + c.totalCoins, 0);
  if (totalAllocated > safeTotal) {
    throw new Error('Gift split conservation violation');
  }

  return {
    totalAmount: safeTotal,
    sharePercent: GIFT_SHARE_PERCENT,
    recipientUid: params.recipientUid,
    recipientShare,
    roomOwnerUid: params.roomOwnerUid,
    isRoomOwnerPresent: hasPresentOwner,
    roomOwnerShare,
    appAdminUid: params.appAdminUid,
    appAdminShare,
    totalAllocated,
    creditsByUid,
  };
}

export function formatGiftActionSummary(params: {
  actionLabel: string;
  deductedAmount?: number;
  remainingCoins?: number;
  hasUnlimitedCoins?: boolean;
}): string {
  if (params.hasUnlimitedCoins) {
    return `${params.actionLabel} · الرصيد: ∞ بلا حدود`;
  }
  const parts = [params.actionLabel];
  if (typeof params.deductedAmount === 'number' && params.deductedAmount > 0) {
    parts.push(`تم خصم ${params.deductedAmount.toLocaleString('en-US')} ذهب`);
  }
  if (typeof params.remainingCoins === 'number') {
    parts.push(`المتبقي: ${Math.max(0, params.remainingCoins).toLocaleString('en-US')} ذهب`);
  }
  return parts.join(' · ');
}
