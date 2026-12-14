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
export const GIFT_SHARE_PERCENT = 33;

/**
 * تصنيف كل هدية تلقائياً حسب قيمتها بالعملات إلى 3 تصنيفات:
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
  creditsByUid: Record<string, GiftSplitCredit>;
}

/**
 * تقسيم قيمة الهدية المرسلة بنسبة 33% لكل من:
 * 1) المستلم
 * 2) صاحب الغرفة (في حال تواجده داخل الغرفة وقت الإرسال)
 * 3) مدير التطبيق
 */
export function calculateGiftSplit(params: {
  totalAmount: number;
  recipientUid: string;
  roomOwnerUid: string;
  isRoomOwnerPresent: boolean;
  appAdminUid: string;
}): GiftSplitBreakdown {
  const safeTotal = Math.max(0, Math.floor(params.totalAmount));
  const unitShare = Math.floor((safeTotal * GIFT_SHARE_PERCENT) / 100);

  const recipientShare = unitShare;
  const roomOwnerShare = params.isRoomOwnerPresent && params.roomOwnerUid ? unitShare : 0;
  const appAdminShare = params.appAdminUid ? unitShare : 0;

  const creditsByUid: Record<string, GiftSplitCredit> = {};

  const addCredit = (uid: string, amount: number, role: GiftSplitRole) => {
    if (!uid || amount <= 0) return;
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

  return {
    totalAmount: safeTotal,
    sharePercent: GIFT_SHARE_PERCENT,
    recipientUid: params.recipientUid,
    recipientShare,
    roomOwnerUid: params.roomOwnerUid,
    isRoomOwnerPresent: params.isRoomOwnerPresent,
    roomOwnerShare,
    appAdminUid: params.appAdminUid,
    appAdminShare,
    creditsByUid,
  };
}
