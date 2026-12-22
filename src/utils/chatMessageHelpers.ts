import type { GiftItem, RoomMessage, RoomMessageReply, VoiceRoom } from '../types';

const ALLOWED_REPLY_TYPES = new Set<RoomMessage['type']>([
  'chat',
  'image',
  'gift',
  'system',
  'join',
  'leave',
  'announcement',
]);

function truncateText(value: string, maxLen = 120): string {
  const normalized = value.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
}

export function buildReplyTarget(msg: RoomMessage): RoomMessageReply {
  let baseText = msg.text;
  if (msg.type === 'gift' && msg.giftName) {
    baseText = `هدية ${msg.giftName}${msg.giftQuantity && msg.giftQuantity > 1 ? ` ×${msg.giftQuantity}` : ''}${
      msg.recipientName ? ` إلى ${msg.recipientName}` : ''
    }`;
  } else if (msg.type === 'image' || msg.imageUrl) {
    const caption = (msg.text || '').trim();
    baseText = caption && caption !== 'صورة' ? `📷 صورة: ${caption}` : '📷 صورة';
  }

  return {
    messageId: msg.id,
    senderId: msg.senderId || undefined,
    senderName: (msg.senderName || 'مشارك').trim().slice(0, 64),
    text: truncateText(baseText || 'رسالة', 120),
    type: msg.type,
  };
}

export function sanitizeReplyTarget(raw: unknown): RoomMessageReply | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const candidate = raw as Record<string, unknown>;
  const messageId = typeof candidate.messageId === 'string' ? candidate.messageId.trim().slice(0, 128) : '';
  const senderName = typeof candidate.senderName === 'string' ? candidate.senderName.trim().slice(0, 64) : '';
  const text = typeof candidate.text === 'string' ? truncateText(candidate.text, 140) : '';
  if (!messageId || !senderName || !text) return undefined;

  const senderId =
    typeof candidate.senderId === 'string' && candidate.senderId.trim()
      ? candidate.senderId.trim().slice(0, 128)
      : undefined;

  const rawType = typeof candidate.type === 'string' ? (candidate.type as RoomMessage['type']) : undefined;
  const type = rawType && ALLOWED_REPLY_TYPES.has(rawType) ? rawType : undefined;

  return {
    messageId,
    senderId,
    senderName,
    text,
    type,
  };
}

function findParticipantVisual(
  room: VoiceRoom,
  uid?: string,
  displayName?: string
): { avatarUrl?: string; avatarFrame?: string; isPrimaryOwner?: boolean } {
  if (uid) {
    const seat = room.seats.find((s) => s.occupiedByUid === uid);
    if (seat) {
      return {
        avatarUrl: seat.avatarUrl,
        avatarFrame: seat.avatarFrame,
        isPrimaryOwner: Boolean(seat.isPrimaryOwner),
      };
    }
    const member = (room.members ?? []).find((m) => m.uid === uid);
    if (member) {
      return {
        avatarUrl: member.avatarUrl,
        avatarFrame: member.avatarFrame,
        isPrimaryOwner: Boolean(member.isPrimaryOwner),
      };
    }
    const listener = room.listeners.find((l) => l.uid === uid);
    if (listener) {
      return {
        avatarUrl: listener.avatarUrl,
        avatarFrame: listener.equippedAvatarFrame,
        isPrimaryOwner: Boolean(listener.isPrimaryOwner),
      };
    }
    if (room.hostId === uid) {
      return { avatarUrl: room.hostAvatar, avatarFrame: room.hostAvatarFrame };
    }
  }

  if (displayName) {
    const cleanName = displayName.trim();
    const seat = room.seats.find((s) => s.displayName.trim() === cleanName);
    if (seat) {
      return {
        avatarUrl: seat.avatarUrl,
        avatarFrame: seat.avatarFrame,
        isPrimaryOwner: Boolean(seat.isPrimaryOwner),
      };
    }
    const member = (room.members ?? []).find((m) => m.displayName.trim() === cleanName);
    if (member) {
      return {
        avatarUrl: member.avatarUrl,
        avatarFrame: member.avatarFrame,
        isPrimaryOwner: Boolean(member.isPrimaryOwner),
      };
    }
    const listener = room.listeners.find((l) => l.displayName.trim() === cleanName);
    if (listener) {
      return {
        avatarUrl: listener.avatarUrl,
        avatarFrame: listener.equippedAvatarFrame,
        isPrimaryOwner: Boolean(listener.isPrimaryOwner),
      };
    }
    if (room.hostName.trim() === cleanName) {
      return { avatarUrl: room.hostAvatar, avatarFrame: room.hostAvatarFrame };
    }
  }

  return {};
}

export interface GiftChatMessageDisplay {
  senderName: string;
  senderAvatar?: string;
  senderAvatarFrame?: string;
  senderIsPrimaryOwner: boolean;
  recipientName: string;
  recipientAvatar?: string;
  recipientAvatarFrame?: string;
  recipientIsPrimaryOwner: boolean;
  giftId: string;
  giftName: string;
  giftImageUrl?: string;
  quantity: number;
  coins: number;
}

export function resolveGiftChatMessageDisplay(
  msg: RoomMessage,
  room: VoiceRoom,
  giftCatalog?: GiftItem[]
): GiftChatMessageDisplay {
  const matchedGift = giftCatalog?.find((g) => g.id === msg.giftId);
  const senderLookup = findParticipantVisual(room, msg.senderId, msg.senderName);
  const recipientName = msg.recipientName?.trim() || room.hostName || 'المستلم';
  const recipientLookup = findParticipantVisual(room, msg.recipientId, recipientName);

  return {
    senderName: msg.senderName,
    senderAvatar: msg.senderAvatar || senderLookup.avatarUrl,
    senderAvatarFrame: senderLookup.avatarFrame ?? msg.senderAvatarFrame,
    senderIsPrimaryOwner: Boolean(msg.isPrimaryOwner || senderLookup.isPrimaryOwner),
    recipientName,
    recipientAvatar: msg.recipientAvatar || recipientLookup.avatarUrl,
    recipientAvatarFrame: recipientLookup.avatarFrame ?? msg.recipientAvatarFrame,
    recipientIsPrimaryOwner: Boolean(recipientLookup.isPrimaryOwner),
    giftId: msg.giftId || 'crown',
    giftName: msg.giftName || matchedGift?.name || 'هدية مميزة',
    giftImageUrl: matchedGift?.imageUrl,
    quantity: Math.max(1, msg.giftQuantity ?? 1),
    coins: Math.max(0, msg.giftCoins ?? matchedGift?.price ?? 0),
  };
}
