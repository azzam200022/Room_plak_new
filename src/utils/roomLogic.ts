import type {
  FriendshipRecord,
  GiftEvent,
  ModeratorPermission,
  RoomCategory,
  RoomLanguage,
  RoomPrivacy,
  RoomRole,
  RoomSeat,
  UserProfile,
  VoiceRoom,
} from '../types';

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function validateRoomCreation(title: string, category: string): ValidationResult {
  const trimmedTitle = title.trim();
  if (trimmedTitle.length < 2) {
    return { valid: false, error: 'يرجى إدخال عنوان للغرفة لا يقل عن حرفين.' };
  }
  if (trimmedTitle.length > 80) {
    return { valid: false, error: 'عنوان الغرفة يجب ألا يتجاوز 80 حرفاً.' };
  }
  if (!category.trim()) {
    return { valid: false, error: 'يرجى اختيار تصنيف الغرفة.' };
  }
  return { valid: true };
}

export interface GiftPurchaseResult {
  ok: boolean;
  newBalance: number;
  totalCost: number;
  error?: string;
}

export function processGiftPurchase(
  senderCoins: number,
  giftPrice: number,
  quantity: number
): GiftPurchaseResult {
  if (!Number.isFinite(giftPrice) || giftPrice <= 0) {
    return { ok: false, newBalance: senderCoins, totalCost: 0, error: 'سعر الهدية غير صالح.' };
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
    return { ok: false, newBalance: senderCoins, totalCost: 0, error: 'الكمية يجب أن تكون بين 1 و 99.' };
  }
  const totalCost = giftPrice * quantity;
  if (senderCoins < totalCost) {
    return {
      ok: false,
      newBalance: senderCoins,
      totalCost,
      error: 'رصيد الذهب غير كافٍ لإرسال هذه الهدية.',
    };
  }
  return {
    ok: true,
    newBalance: senderCoins - totalCost,
    totalCost,
  };
}

export function claimSeatInList(
  seats: RoomSeat[],
  seatIndex: number,
  user: Pick<UserProfile, 'uid' | 'displayName' | 'avatarUrl'>,
  options: { micAccessMode?: 'open' | 'request_only'; canBypassMicRequest?: boolean } = {}
): { ok: boolean; seats: RoomSeat[]; error?: string } {
  const target = seats.find((s) => s.seatIndex === seatIndex);
  if (!target) {
    return { ok: false, seats, error: 'المقعد غير موجود.' };
  }
  if (target.isLocked && !options.canBypassMicRequest) {
    return { ok: false, seats, error: 'هذا المايك مغلق ولا يمكن استخدامه حالياً.' };
  }
  if (
    (options.micAccessMode ?? 'open') === 'request_only' &&
    !options.canBypassMicRequest &&
    target.occupiedByUid !== user.uid
  ) {
    return { ok: false, seats, error: 'الصعود للمايك يتطلب موافقة الإدارة حالياً.' };
  }
  if (target.occupiedByUid && target.occupiedByUid !== user.uid) {
    return { ok: false, seats, error: 'هذا المقعد مشغول حالياً.' };
  }

  const nextSeats = seats.map((seat) => {
    if (seat.seatIndex === seatIndex) {
      return {
        ...seat,
        occupiedByUid: user.uid,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        isMuted: false,
        isSpeaking: false,
        isLocked: false,
      };
    }
    if (seat.occupiedByUid === user.uid) {
      return {
        ...seat,
        occupiedByUid: '',
        displayName: '',
        avatarUrl: '',
        isMuted: true,
        isSpeaking: false,
      };
    }
    return seat;
  });

  return { ok: true, seats: nextSeats };
}

export function releaseSeatInList(seats: RoomSeat[], userUid: string): RoomSeat[] {
  return seats.map((seat) =>
    seat.occupiedByUid === userUid
      ? {
          ...seat,
          occupiedByUid: '',
          displayName: '',
          avatarUrl: '',
          isMuted: true,
          isSpeaking: false,
        }
      : seat
  );
}

export function toggleSeatMuteInList(seats: RoomSeat[], userUid: string): RoomSeat[] {
  return seats.map((seat) =>
    seat.occupiedByUid === userUid
      ? {
          ...seat,
          isMuted: !seat.isMuted,
          isSpeaking: !seat.isMuted ? false : seat.isSpeaking,
        }
      : seat
  );
}

export function toggleSeatLockInList(seats: RoomSeat[], seatIndex: number): RoomSeat[] {
  return seats.map((seat) =>
    seat.seatIndex === seatIndex
      ? {
          ...seat,
          isLocked: !seat.isLocked,
        }
      : seat
  );
}

export function lockAllEmptySeatsInList(seats: RoomSeat[]): RoomSeat[] {
  return seats.map((seat) =>
    seat.occupiedByUid ? seat : { ...seat, isLocked: true }
  );
}

export function unlockAllSeatsInList(seats: RoomSeat[]): RoomSeat[] {
  return seats.map((seat) => ({ ...seat, isLocked: false }));
}

export function sendFriendRequestToList(
  friendships: FriendshipRecord[],
  requester: Pick<UserProfile, 'uid' | 'displayName' | 'avatarUrl'>,
  recipient: Pick<UserProfile, 'uid' | 'displayName' | 'avatarUrl'>
): { ok: boolean; friendships: FriendshipRecord[]; created?: FriendshipRecord; error?: string } {
  if (requester.uid === recipient.uid) {
    return { ok: false, friendships, error: 'لا يمكنك إضافة نفسك كصديق.' };
  }
  const existing = friendships.find(
    (f) =>
      f.status !== 'declined' &&
      f.participants.includes(requester.uid) &&
      f.participants.includes(recipient.uid)
  );
  if (existing) {
    return { ok: false, friendships, error: 'توجد علاقة صداقة أو طلب معلق بالفعل.' };
  }

  const created: FriendshipRecord = {
    id: `fr_${requester.uid}_${recipient.uid}_${Date.now()}`,
    requesterId: requester.uid,
    recipientId: recipient.uid,
    requesterName: requester.displayName,
    requesterAvatar: requester.avatarUrl,
    recipientName: recipient.displayName,
    recipientAvatar: recipient.avatarUrl,
    status: 'pending',
    participants: [requester.uid, recipient.uid],
    createdAt: Date.now(),
  };

  return { ok: true, friendships: [created, ...friendships], created };
}

export function respondToFriendRequest(
  friendships: FriendshipRecord[],
  friendshipId: string,
  responderUid: string,
  decision: 'accepted' | 'declined'
): { ok: boolean; friendships: FriendshipRecord[]; error?: string } {
  const target = friendships.find((f) => f.id === friendshipId);
  if (!target) {
    return { ok: false, friendships, error: 'الطلب غير موجود.' };
  }
  if (target.recipientId !== responderUid) {
    return { ok: false, friendships, error: 'المستلم فقط يمكنه الرد على طلب الصداقة.' };
  }
  if (target.status !== 'pending') {
    return { ok: false, friendships, error: 'تم الرد على هذا الطلب مسبقاً.' };
  }

  const next = friendships.map((f) => (f.id === friendshipId ? { ...f, status: decision } : f));
  return { ok: true, friendships: next };
}

export interface RoomFilterOptions {
  privacy?: 'all' | RoomPrivacy;
  language?: 'all' | RoomLanguage;
  onlyFeatured?: boolean;
  onlyLiveBroadcast?: boolean;
}

export function filterRoomsByCategoryAndSearch(
  rooms: VoiceRoom[],
  category: RoomCategory,
  searchQuery: string,
  options: RoomFilterOptions = {}
): VoiceRoom[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();
  return rooms.filter((room) => {
    if (room.status !== 'live') return false;
    const matchesCategory = category === 'الكل' || room.category === category;
    if (!matchesCategory) return false;
    if (options.privacy && options.privacy !== 'all' && (room.privacy ?? 'public') !== options.privacy) {
      return false;
    }
    if (options.language && options.language !== 'all' && (room.language ?? 'ar') !== options.language) {
      return false;
    }
    if (options.onlyFeatured && !room.isFeatured) return false;
    if (options.onlyLiveBroadcast && !room.isLiveBroadcast) return false;
    if (!normalizedQuery) return true;
    return (
      room.title.toLowerCase().includes(normalizedQuery) ||
      room.hostName.toLowerCase().includes(normalizedQuery) ||
      room.description.toLowerCase().includes(normalizedQuery) ||
      room.category.toLowerCase().includes(normalizedQuery) ||
      String(room.roomNumber ?? '').includes(normalizedQuery)
    );
  });
}

const DEFAULT_CLIENT_MOD_PERMS: ModeratorPermission[] = [
  'mute_speakers',
  'kick_users',
  'lock_seats',
  'manage_mic_requests',
  'manage_messages',
];

export function canPerformRoomAction(
  room: VoiceRoom,
  actorUid: string,
  permission: ModeratorPermission
): boolean {
  if (room.hostId === actorUid) return true;
  const member = room.members?.find((m) => m.uid === actorUid);
  if (!member) return false;
  if (member.role === 'owner') return true;
  if (member.role === 'co_owner') {
    const rankPerms = room.rolePermissions?.co_owner;
    if (Array.isArray(rankPerms)) {
      return rankPerms.includes(permission);
    }
    return true;
  }
  if (member.role === 'moderator') {
    const rankPerms = room.rolePermissions?.moderator;
    if (Array.isArray(rankPerms)) {
      return rankPerms.includes(permission);
    }
    return (member.permissions ?? DEFAULT_CLIENT_MOD_PERMS).includes(permission);
  }
  return false;
}

export function getMemberRoleInRoom(room: VoiceRoom, uid: string): RoomRole {
  if (room.hostId === uid) return 'owner';
  const member = room.members?.find((m) => m.uid === uid);
  if (member) return member.role;
  if (room.seats.some((s) => s.occupiedByUid === uid)) return 'speaker';
  return 'listener';
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  avatarUrl: string;
  coins: number;
  level: number;
  isPrimaryOwner?: boolean;
}

export function computeSupporterLeaderboard(
  events: GiftEvent[],
  communityProfiles: UserProfile[]
): { topSenders: LeaderboardEntry[]; topReceivers: LeaderboardEntry[] } {
  const senderTotals = new Map<string, number>();
  const receiverTotals = new Map<string, number>();

  for (const profile of communityProfiles) {
    senderTotals.set(profile.uid, profile.totalGiftsSent);
    receiverTotals.set(profile.uid, profile.totalGiftsReceived);
  }

  for (const ev of events) {
    senderTotals.set(ev.senderId, (senderTotals.get(ev.senderId) ?? 0) + ev.totalCoins);
    receiverTotals.set(ev.recipientId, (receiverTotals.get(ev.recipientId) ?? 0) + ev.totalCoins);
  }

  const byUid = new Map(communityProfiles.map((p) => [p.uid, p]));

  const buildRanked = (totals: Map<string, number>): LeaderboardEntry[] =>
    Array.from(totals.entries())
      .map(([uid, coins]) => {
        const profile = byUid.get(uid);
        return {
          uid,
          displayName: profile?.displayName ?? 'عضو صَوتنا',
          avatarUrl: profile?.avatarUrl ?? '',
          coins,
          level: profile?.level ?? 1,
          isPrimaryOwner: Boolean(profile?.isPrimaryOwner),
        };
      })
      .filter((entry) => entry.coins > 0)
      .sort((a, b) => b.coins - a.coins);

  return {
    topSenders: buildRanked(senderTotals),
    topReceivers: buildRanked(receiverTotals),
  };
}
