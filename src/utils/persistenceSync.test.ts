import assert from 'node:assert/strict';
import test from 'node:test';
import { GIFT_REGISTRY } from '../data/giftRegistry';
import { INITIAL_ROOMS } from '../data/seedData';
import type { GiftItem, VoiceRoom } from '../types';
import {
  chunkBase64String,
  collectGiftUploadUrls,
  collectPersistableMediaUrls,
  collectRoomUploadUrls,
  extractMediaMetaFromUrl,
  extractPersistableGiftChanges,
  giftUploadUrlToMediaId,
  isLocalGiftUploadUrl,
  isLocalRoomUploadUrl,
  mergeGiftCatalogSnapshots,
  mergeRoomsSnapshots,
  reassembleBase64Chunks,
} from './persistenceSync';

test('gift catalog persistence survives server reset while honoring edits and deletions', () => {
  const customGift: GiftItem = {
    id: 'gift_custom_99001',
    name: 'تاج الماس الملكي',
    subtitle: 'هدية مخصصة لاختبار البقاء',
    price: 2500,
    tier: 'royal',
    accentHex: '#F59E0B',
    displayMode: 'cinematic_vip',
    imageUrl: '/uploads/gifts/gift_1700000_ab12cd34.png',
    videoUrl: '/uploads/gifts/gift_1700001_ef56ab78.mp4',
    enabled: true,
  };

  const modifiedSeed: GiftItem = {
    ...GIFT_REGISTRY[0],
    price: 75,
    enabled: false,
  };

  const deletedCustom: GiftItem = {
    id: 'gift_custom_deleted',
    name: 'هدية محذوفة',
    subtitle: 'تم حذفها',
    price: 150,
    tier: 'classic',
    accentHex: '#F59E0B',
    enabled: true,
  };

  const changes = extractPersistableGiftChanges([
    modifiedSeed,
    ...GIFT_REGISTRY.slice(1),
    customGift,
    deletedCustom,
  ]);
  assert.equal(changes.length, 3);

  // Simulate fresh server restart where server only has seed GIFT_REGISTRY
  const restored = mergeGiftCatalogSnapshots(
    GIFT_REGISTRY,
    [changes, []],
    ['gift_custom_deleted']
  );

  const foundCustom = restored.find((g) => g.id === 'gift_custom_99001');
  assert.ok(foundCustom, 'Custom gift should be restored after server reset');
  assert.equal(foundCustom.imageUrl, '/uploads/gifts/gift_1700000_ab12cd34.png');
  assert.equal(foundCustom.videoUrl, '/uploads/gifts/gift_1700001_ef56ab78.mp4');

  const foundSeedEdit = restored.find((g) => g.id === GIFT_REGISTRY[0].id);
  assert.equal(foundSeedEdit?.price, 75);
  assert.equal(foundSeedEdit?.enabled, false);

  assert.equal(
    restored.some((g) => g.id === 'gift_custom_deleted'),
    false,
    'Deleted custom gift must remain deleted after reconciliation'
  );
});

test('user-created permanent rooms reconcile after server restart without duplicates or deleted rooms', () => {
  const seedIds = new Set(INITIAL_ROOMS.map((r) => r.id));
  const seedMap: Record<string, VoiceRoom> = {};
  for (const r of INITIAL_ROOMS) seedMap[r.id] = r;

  const userRoom: VoiceRoom = {
    ...INITIAL_ROOMS[0],
    id: 'room_user_perm_1',
    roomNumber: 88210,
    title: 'مجلس السمر الدائم',
    coverImage: '/uploads/rooms/room_17654321_99aabbcc.png',
    hostId: 'uid_zzam_real',
    hostName: 'صاحب الغرفة',
    maxSeats: 10,
    roomLevel: 3,
    isPermanent: true,
    status: 'live',
  };

  const deletedUserRoom: VoiceRoom = {
    ...userRoom,
    id: 'room_user_deleted',
    title: 'غرفة محذوفة',
  };

  const merged = mergeRoomsSnapshots(
    seedMap,
    [userRoom, deletedUserRoom],
    ['room_user_deleted'],
    seedIds
  );

  assert.equal(merged.changed, true);
  assert.ok(merged.rooms['room_user_perm_1']);
  assert.equal(merged.rooms['room_user_perm_1'].title, 'مجلس السمر الدائم');
  assert.equal(merged.rooms['room_user_perm_1'].coverImage, '/uploads/rooms/room_17654321_99aabbcc.png');
  assert.equal(merged.rooms['room_user_deleted'], undefined);

  // Re-running with same room metadata produces no spurious churn
  const secondPass = mergeRoomsSnapshots(
    merged.rooms,
    [userRoom],
    ['room_user_deleted'],
    seedIds
  );
  assert.equal(secondPass.changed, false);

  // Updating coverImage reconciles cleanly
  const thirdPass = mergeRoomsSnapshots(
    merged.rooms,
    [{ ...userRoom, coverImage: '/uploads/rooms/room_17654329_11223344.webp' }],
    ['room_user_deleted'],
    seedIds
  );
  assert.equal(thirdPass.changed, true);
  assert.equal(thirdPass.rooms['room_user_perm_1'].coverImage, '/uploads/rooms/room_17654329_11223344.webp');
});

test('gift and room upload URL extraction and base64 chunk reassembly preserve binary payload identity', () => {
  const imgUrl = '/uploads/gifts/gift_17654321_99aabbcc.png';
  const vidUrl = '/uploads/gifts/gift_17654322_11223344.mp4';
  const roomUrl = '/uploads/rooms/room_17654323_55667788.webp';
  assert.equal(isLocalGiftUploadUrl(imgUrl), true);
  assert.equal(isLocalGiftUploadUrl('https://example.com/a.png'), false);
  assert.equal(isLocalGiftUploadUrl('/uploads/gifts/../etc/passwd'), false);
  assert.equal(isLocalRoomUploadUrl(roomUrl), true);
  assert.equal(isLocalRoomUploadUrl(imgUrl), false);

  const meta = extractMediaMetaFromUrl(vidUrl);
  assert.deepEqual(meta, {
    filename: 'gift_17654322_11223344.mp4',
    mimeType: 'video/mp4',
    folder: 'gifts',
  });
  assert.deepEqual(extractMediaMetaFromUrl(roomUrl), {
    filename: 'room_17654323_55667788.webp',
    mimeType: 'image/webp',
    folder: 'rooms',
  });
  assert.equal(giftUploadUrlToMediaId(imgUrl), 'gift_17654321_99aabbcc_png');

  const urls = collectGiftUploadUrls([
    {
      id: 'gift_custom_1',
      name: 'هدية',
      subtitle: '',
      price: 100,
      tier: 'classic',
      accentHex: '#F59E0B',
      imageUrl: imgUrl,
      videoUrl: vidUrl,
    },
  ]);
  assert.deepEqual(urls, [imgUrl, vidUrl]);

  const roomUrls = collectRoomUploadUrls([
    { ...INITIAL_ROOMS[0], coverImage: roomUrl },
  ]);
  assert.deepEqual(roomUrls, [roomUrl]);
  assert.deepEqual(
    collectPersistableMediaUrls(
      [{ id: 'g', name: 'g', subtitle: '', price: 1, tier: 'classic', accentHex: '#fff', imageUrl: imgUrl }],
      [{ ...INITIAL_ROOMS[0], coverImage: roomUrl }]
    ),
    [imgUrl, roomUrl]
  );

  const sample = 'ABCDEFGHIJKLMNO1234567890';
  const chunks = chunkBase64String(sample, 6);
  const reassembled = reassembleBase64Chunks(
    chunks.map((data, index) => ({ index, data })).reverse()
  );
  assert.equal(reassembled, sample);
});

test('seed rooms and hydrated room snapshots reset stale listener counts and occupied seats', () => {
  for (const r of INITIAL_ROOMS) {
    assert.equal(r.listenerCount, 0);
    assert.equal(r.listeners.length, 0);
    assert.equal(r.seats.some((s) => Boolean(s.occupiedByUid)), false);
  }

  const staleSnapshot: VoiceRoom = {
    ...INITIAL_ROOMS[0],
    id: 'room_stale_snapshot',
    listenerCount: 99,
    listeners: [
      {
        uid: 'u_stale',
        displayName: 'مستخدم قديم',
        handle: 'stale',
        avatarUrl: '',
        bio: '',
        coins: 0,
        totalGiftsSent: 0,
        totalGiftsReceived: 0,
        level: 1,
      },
    ],
    seats: [
      {
        seatIndex: 0,
        occupiedByUid: 'u_stale',
        displayName: 'مستخدم قديم',
        avatarUrl: '',
        isMuted: false,
        isLocked: false,
      },
    ],
  };

  const merged = mergeRoomsSnapshots({}, [staleSnapshot], [], new Set());
  assert.equal(merged.rooms['room_stale_snapshot'].listenerCount, 0);
  assert.equal(merged.rooms['room_stale_snapshot'].listeners.length, 0);
  assert.equal(merged.rooms['room_stale_snapshot'].seats[0].occupiedByUid, '');
});

