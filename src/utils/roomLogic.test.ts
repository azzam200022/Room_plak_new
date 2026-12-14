import test from 'node:test';
import assert from 'node:assert/strict';
import {
  claimSeatInList,
  computeSupporterLeaderboard,
  filterRoomsByCategoryAndSearch,
  lockAllEmptySeatsInList,
  processGiftPurchase,
  releaseSeatInList,
  respondToFriendRequest,
  sendFriendRequestToList,
  toggleSeatMuteInList,
  unlockAllSeatsInList,
  validateRoomCreation,
} from './roomLogic';
import type { FriendshipRecord, GiftEvent, RoomSeat, UserProfile, VoiceRoom } from '../types';

test('validateRoomCreation rejects empty or short titles and accepts valid Arabic titles', () => {
  assert.equal(validateRoomCreation('', 'موسيقى وطرب').valid, false);
  assert.equal(validateRoomCreation('أ', 'موسيقى وطرب').valid, false);
  assert.equal(validateRoomCreation('ليلة عود وألحان', '').valid, false);
  assert.equal(validateRoomCreation('ليلة عود وألحان', 'موسيقى وطرب').valid, true);
});

test('processGiftPurchase deducts coins correctly and blocks insufficient balance', () => {
  const ok = processGiftPurchase(1200, 150, 2);
  assert.equal(ok.ok, true);
  assert.equal(ok.totalCost, 300);
  assert.equal(ok.newBalance, 900);

  const fail = processGiftPurchase(100, 150, 1);
  assert.equal(fail.ok, false);
  assert.equal(fail.newBalance, 100);
});

test('seat claim, mute toggle, lock/unlock all, and micAccessMode work cleanly', () => {
  const initialSeats: RoomSeat[] = [
    { seatIndex: 0, occupiedByUid: 'host1', displayName: 'طارق', avatarUrl: '', isMuted: false, isLocked: false },
    { seatIndex: 1, occupiedByUid: '', displayName: '', avatarUrl: '', isMuted: true, isLocked: false },
    { seatIndex: 2, occupiedByUid: '', displayName: '', avatarUrl: '', isMuted: true, isLocked: true },
  ];

  const lockedAttempt = claimSeatInList(initialSeats, 2, { uid: 'u2', displayName: 'ليلى', avatarUrl: '' });
  assert.equal(lockedAttempt.ok, false);

  const restrictedAttempt = claimSeatInList(
    initialSeats,
    1,
    { uid: 'u2', displayName: 'ليلى', avatarUrl: '' },
    { micAccessMode: 'request_only', canBypassMicRequest: false }
  );
  assert.equal(restrictedAttempt.ok, false);

  const claimed = claimSeatInList(
    initialSeats,
    1,
    { uid: 'u2', displayName: 'ليلى', avatarUrl: '' },
    { micAccessMode: 'open' }
  );
  assert.equal(claimed.ok, true);
  assert.equal(claimed.seats[1].occupiedByUid, 'u2');
  assert.equal(claimed.seats[1].isMuted, false);

  const allLocked = lockAllEmptySeatsInList(claimed.seats);
  assert.equal(allLocked[0].isLocked, false);
  assert.equal(allLocked[1].isLocked, false);
  assert.equal(allLocked[2].isLocked, true);

  const allUnlocked = unlockAllSeatsInList(allLocked);
  assert.equal(allUnlocked[2].isLocked, false);

  const muted = toggleSeatMuteInList(claimed.seats, 'u2');
  assert.equal(muted[1].isMuted, true);

  const released = releaseSeatInList(muted, 'u2');
  assert.equal(released[1].occupiedByUid, '');
});

test('friend request creation prevents duplicates and only recipient can accept', () => {
  const u1 = { uid: 'u1', displayName: 'أحمد', avatarUrl: '' };
  const u2 = { uid: 'u2', displayName: 'سارة', avatarUrl: '' };
  const first = sendFriendRequestToList([], u1, u2);
  assert.equal(first.ok, true);
  assert.equal(first.friendships.length, 1);

  const dup = sendFriendRequestToList(first.friendships, u2, u1);
  assert.equal(dup.ok, false);

  const reqId = first.friendships[0].id;
  const selfAccept = respondToFriendRequest(first.friendships, reqId, 'u1', 'accepted');
  assert.equal(selfAccept.ok, false);

  const validAccept = respondToFriendRequest(first.friendships, reqId, 'u2', 'accepted');
  assert.equal(validAccept.ok, true);
  assert.equal(validAccept.friendships[0].status, 'accepted');
});

test('filterRoomsByCategoryAndSearch filters live rooms by category and query', () => {
  const rooms: VoiceRoom[] = [
    {
      id: 'r1',
      title: 'جلسة طرب',
      category: 'موسيقى وطرب',
      description: 'عود وغناء',
      hostId: 'h1',
      hostName: 'طارق',
      hostAvatar: '',
      maxSeats: 8,
      status: 'live',
      listenerCount: 40,
      giftCoinsTotal: 1200,
      seats: [],
      listeners: [],
      createdAt: 1,
    },
    {
      id: 'r2',
      title: 'مناقشة الذكاء الاصطناعي',
      category: 'تقنية وريادة',
      description: 'تقنية حديثة',
      hostId: 'h2',
      hostName: 'ليلى',
      hostAvatar: '',
      maxSeats: 8,
      status: 'live',
      listenerCount: 25,
      giftCoinsTotal: 500,
      seats: [],
      listeners: [],
      createdAt: 2,
    },
  ];

  assert.equal(filterRoomsByCategoryAndSearch(rooms, 'الكل', '').length, 2);
  assert.equal(filterRoomsByCategoryAndSearch(rooms, 'موسيقى وطرب', '').length, 1);
  assert.equal(filterRoomsByCategoryAndSearch(rooms, 'الكل', 'ليلى').length, 1);
});

test('computeSupporterLeaderboard aggregates gift events onto community totals', () => {
  const profiles: UserProfile[] = [
    { uid: 'u1', displayName: 'أحمد', handle: 'ahmad', avatarUrl: '', bio: '', coins: 500, totalGiftsSent: 100, totalGiftsReceived: 50, level: 5 },
    { uid: 'u2', displayName: 'سارة', handle: 'sara', avatarUrl: '', bio: '', coins: 500, totalGiftsSent: 20, totalGiftsReceived: 300, level: 8 },
  ];
  const events: GiftEvent[] = [
    {
      id: 'g1',
      roomId: 'r1',
      senderId: 'u1',
      senderName: 'أحمد',
      senderAvatar: '',
      recipientId: 'u2',
      recipientName: 'سارة',
      gift: { id: 'crown', name: 'تاج', subtitle: '', price: 500, tier: 'royal', accentHex: '#F59E0B' },
      quantity: 1,
      totalCoins: 500,
      createdAt: Date.now(),
    },
  ];
  const board = computeSupporterLeaderboard(events, profiles);
  assert.equal(board.topSenders[0].uid, 'u1');
  assert.equal(board.topSenders[0].coins, 600);
  assert.equal(board.topReceivers[0].uid, 'u2');
  assert.equal(board.topReceivers[0].coins, 800);
});
