import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReplyTarget,
  resolveGiftChatMessageDisplay,
  sanitizeReplyTarget,
} from './chatMessageHelpers';
import type { GiftItem, RoomMessage, VoiceRoom } from '../types';

const SAMPLE_ROOM: VoiceRoom = {
  id: 'room_1',
  title: 'غرفة الطرب',
  category: 'دردشة',
  description: 'وصف',
  hostId: 'host_1',
  hostName: 'طارق المنصور',
  hostAvatar: '/avatars/tariq.png',
  maxSeats: 8,
  status: 'live',
  listenerCount: 2,
  giftCoinsTotal: 0,
  seats: [
    {
      seatIndex: 0,
      occupiedByUid: 'host_1',
      displayName: 'طارق المنصور',
      avatarUrl: '/avatars/tariq.png',
      isMuted: false,
      isLocked: false,
      isHost: true,
    },
    {
      seatIndex: 1,
      occupiedByUid: 'owner_1',
      displayName: 'المالك',
      avatarUrl: '/avatars/owner.png',
      isMuted: false,
      isLocked: false,
      isPrimaryOwner: true,
    },
  ],
  listeners: [
    {
      uid: 'u_2',
      displayName: 'سارة',
      handle: '@sara',
      avatarUrl: '/avatars/sara.png',
      bio: '',
      coins: 500,
      totalGiftsSent: 0,
      totalGiftsReceived: 0,
      level: 3,
    },
  ],
  createdAt: 1000,
};

test('buildReplyTarget formats both chat and gift messages concisely', () => {
  const chatMsg: RoomMessage = {
    id: 'm1',
    roomId: 'room_1',
    senderId: 'u_2',
    senderName: 'سارة',
    text: 'أهلاً   بالجميع في الجلسة المسائية   الجميلة',
    type: 'chat',
    createdAt: 1000,
  };
  const chatReply = buildReplyTarget(chatMsg);
  assert.equal(chatReply.messageId, 'm1');
  assert.equal(chatReply.senderName, 'سارة');
  assert.equal(chatReply.text, 'أهلاً بالجميع في الجلسة المسائية الجميلة');
  assert.equal(chatReply.type, 'chat');

  const giftMsg: RoomMessage = {
    id: 'm2',
    roomId: 'room_1',
    senderId: 'owner_1',
    senderName: 'المالك',
    text: 'نص طويل',
    type: 'gift',
    giftId: 'rose',
    giftName: 'وردة',
    giftQuantity: 3,
    recipientName: 'طارق المنصور',
    createdAt: 2000,
  };
  const giftReply = buildReplyTarget(giftMsg);
  assert.equal(giftReply.text, 'هدية وردة ×3 إلى طارق المنصور');
  assert.equal(giftReply.type, 'gift');

  const imgOnlyMsg: RoomMessage = {
    id: 'm_img_1',
    roomId: 'room_1',
    senderId: 'u_2',
    senderName: 'سارة',
    text: 'صورة',
    type: 'image',
    imageUrl: '/uploads/chat/chat_123_abcd.png',
    createdAt: 2500,
  };
  assert.equal(buildReplyTarget(imgOnlyMsg).text, '📷 صورة');

  const imgCaptionedMsg: RoomMessage = {
    ...imgOnlyMsg,
    id: 'm_img_2',
    text: 'منظر الغروب الآن',
  };
  assert.equal(buildReplyTarget(imgCaptionedMsg).text, '📷 صورة: منظر الغروب الآن');
});

test('sanitizeReplyTarget rejects invalid payloads and enforces safe caps', () => {
  assert.equal(sanitizeReplyTarget(null), undefined);
  assert.equal(sanitizeReplyTarget({ messageId: '', senderName: 'علي', text: 'مرحبا' }), undefined);
  assert.equal(sanitizeReplyTarget({ messageId: 'm1', senderName: '', text: 'مرحبا' }), undefined);

  const sanitized = sanitizeReplyTarget({
    messageId: 'm_99',
    senderId: 'u_5',
    senderName: '  خالد  ',
    text: '  '.repeat(5) + 'أ'.repeat(200),
    type: 'unknown_hack',
  });
  assert.ok(sanitized);
  assert.equal(sanitized.messageId, 'm_99');
  assert.equal(sanitized.senderName, 'خالد');
  assert.equal(sanitized.type, undefined);
  assert.ok(sanitized.text.length <= 140);
});

test('resolveGiftChatMessageDisplay resolves sender avatar, recipient avatar, and gift artwork', () => {
  const catalog: GiftItem[] = [
    {
      id: 'oud',
      name: 'عود شرقي',
      subtitle: 'طرب',
      price: 120,
      tier: 'featured',
      accentHex: '#F59E0B',
      imageUrl: '/uploads/oud.png',
    },
  ];
  const msg: RoomMessage = {
    id: 'm_3',
    roomId: 'room_1',
    senderId: 'u_2',
    senderName: 'سارة',
    text: 'أرسلت عود شرقي',
    type: 'gift',
    giftId: 'oud',
    giftName: 'عود شرقي',
    giftCoins: 240,
    giftQuantity: 2,
    recipientName: 'طارق المنصور',
    createdAt: 3000,
  };

  const resolved = resolveGiftChatMessageDisplay(msg, SAMPLE_ROOM, catalog);
  assert.equal(resolved.senderAvatar, '/avatars/sara.png');
  assert.equal(resolved.recipientAvatar, '/avatars/tariq.png');
  assert.equal(resolved.giftImageUrl, '/uploads/oud.png');
  assert.equal(resolved.quantity, 2);
  assert.equal(resolved.coins, 240);
});
