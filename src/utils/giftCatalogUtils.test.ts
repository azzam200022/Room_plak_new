import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateGiftSplit,
  filterGiftsBySection,
  GIFT_SECTIONS,
  isUserPresentInRoom,
  paginateGiftsHorizontal,
  resolveGiftSectionByValue,
} from './giftCatalogUtils';
import { GIFT_REGISTRY } from '../data/giftRegistry';

test('gift section classification maps every gift into 3 tiers by coin value', () => {
  assert.equal(GIFT_SECTIONS.length, 3);
  assert.equal(resolveGiftSectionByValue(10), 'classic');
  assert.equal(resolveGiftSectionByValue(299), 'classic');
  assert.equal(resolveGiftSectionByValue(300), 'featured');
  assert.equal(resolveGiftSectionByValue(1499), 'featured');
  assert.equal(resolveGiftSectionByValue(1500), 'royal');
  assert.equal(resolveGiftSectionByValue(10000), 'royal');
});

test('paginateGiftsHorizontal splits each of the 3 sections into pages of 8 (4 top + 4 bottom)', () => {
  for (const sec of GIFT_SECTIONS) {
    const items = filterGiftsBySection(GIFT_REGISTRY, sec.id);
    assert.ok(items.length > 8, `Section ${sec.id} should have > 8 gifts`);
    const pages = paginateGiftsHorizontal(items, 8);
    assert.equal(pages.length, Math.ceil(items.length / 8));
    assert.equal(pages[0].length, 8);
  }
});

test('calculateGiftSplit divides evenly by 3 with zero leaked coins when room owner is present', () => {
  const splitEven = calculateGiftSplit({
    totalAmount: 900,
    recipientUid: 'user_recipient',
    roomOwnerUid: 'user_owner',
    isRoomOwnerPresent: true,
    appAdminUid: 'admin_zzam',
  });
  assert.equal(splitEven.recipientShare, 300);
  assert.equal(splitEven.roomOwnerShare, 300);
  assert.equal(splitEven.appAdminShare, 300);
  assert.equal(splitEven.totalAllocated, 900);

  const splitPresent = calculateGiftSplit({
    totalAmount: 1000,
    recipientUid: 'user_recipient',
    roomOwnerUid: 'user_owner',
    isRoomOwnerPresent: true,
    appAdminUid: 'admin_zzam',
  });

  assert.equal(splitPresent.recipientShare, 333);
  assert.equal(splitPresent.roomOwnerShare, 333);
  assert.equal(splitPresent.appAdminShare, 334);
  assert.equal(splitPresent.totalAllocated, 1000);
  assert.equal(splitPresent.creditsByUid.user_recipient.totalCoins, 333);
  assert.equal(splitPresent.creditsByUid.user_owner.totalCoins, 333);
  assert.equal(splitPresent.creditsByUid.admin_zzam.totalCoins, 334);
});

test('calculateGiftSplit omits room owner share when room owner is absent and conserves total coins', () => {
  const splitAbsent = calculateGiftSplit({
    totalAmount: 1000,
    recipientUid: 'user_recipient',
    roomOwnerUid: 'user_owner',
    isRoomOwnerPresent: false,
    appAdminUid: 'admin_zzam',
  });

  assert.equal(splitAbsent.recipientShare, 333);
  assert.equal(splitAbsent.roomOwnerShare, 0);
  assert.equal(splitAbsent.appAdminShare, 667);
  assert.equal(splitAbsent.totalAllocated, 1000);
  assert.equal(splitAbsent.creditsByUid.user_owner, undefined);
  assert.equal(splitAbsent.creditsByUid.user_recipient.totalCoins, 333);
  assert.equal(splitAbsent.creditsByUid.admin_zzam.totalCoins, 667);
});

test('calculateGiftSplit stacks roles cleanly when recipient is also the present room owner', () => {
  const splitHostAsRecipient = calculateGiftSplit({
    totalAmount: 1000,
    recipientUid: 'user_owner',
    roomOwnerUid: 'user_owner',
    isRoomOwnerPresent: true,
    appAdminUid: 'admin_zzam',
  });

  assert.equal(splitHostAsRecipient.creditsByUid.user_owner.totalCoins, 666);
  assert.deepEqual(splitHostAsRecipient.creditsByUid.user_owner.roles, ['recipient', 'room_owner']);
  assert.equal(splitHostAsRecipient.creditsByUid.admin_zzam.totalCoins, 334);
  assert.equal(splitHostAsRecipient.totalAllocated, 1000);
});

test('isUserPresentInRoom returns true only when user is seated, listening, or actively inside the room', () => {
  const room = {
    id: 'room_1',
    seats: [{ occupiedByUid: 'speaker_1' }, { occupiedByUid: '' }],
    listeners: [{ uid: 'listener_1' }],
  };

  assert.equal(isUserPresentInRoom(room, 'speaker_1', null), true);
  assert.equal(isUserPresentInRoom(room, 'listener_1', null), true);
  assert.equal(isUserPresentInRoom(room, 'active_1', 'room_1'), true);
  assert.equal(isUserPresentInRoom(room, 'absent_1', 'other_room'), false);
  assert.equal(isUserPresentInRoom(room, 'absent_2', null), false);
  assert.equal(isUserPresentInRoom(room, '', 'room_1'), false);
});
