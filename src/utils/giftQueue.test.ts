import test from 'node:test';
import assert from 'node:assert/strict';
import {
  completeActiveVip,
  createInitialGiftQueueState,
  dismissExpiredBanners,
  enqueueGiftEvent,
} from './giftQueue';
import { GIFT_REGISTRY } from '../data/giftRegistry';
import type { GiftEvent } from '../types';

function makeEvent(
  id: string,
  giftId: string,
  senderId = 'u1',
  recipientId = 'u2',
  quantity = 1,
  createdAt = 1000
): GiftEvent {
  const gift = GIFT_REGISTRY.find((g) => g.id === giftId)!;
  return {
    id,
    roomId: 'room_1',
    senderId,
    senderName: `مرسل ${senderId}`,
    senderAvatar: '',
    recipientId,
    recipientName: `مستلم ${recipientId}`,
    gift,
    quantity,
    totalCoins: gift.price * quantity,
    createdAt,
  };
}

test('light gifts merge consecutive combos (x2, x3, x10) for same sender/recipient/gift', () => {
  let state = createInitialGiftQueueState();
  const r1 = enqueueGiftEvent(state, makeEvent('g1', 'rose', 'u1', 'u2', 1), 1000);
  state = r1.state;
  assert.equal(r1.mode, 'combo_banner');
  assert.equal(r1.comboMerged, false);
  assert.equal(state.activeBanners.length, 1);
  assert.equal(state.activeBanners[0].comboCount, 1);

  const r2 = enqueueGiftEvent(state, makeEvent('g2', 'rose', 'u1', 'u2', 1), 1500);
  state = r2.state;
  assert.equal(r2.comboMerged, true);
  assert.equal(state.activeBanners.length, 1);
  assert.equal(state.activeBanners[0].comboCount, 2);
  assert.equal(state.activeBanners[0].totalCoins, 30);

  const r3 = enqueueGiftEvent(state, makeEvent('g3', 'rose', 'u1', 'u2', 8), 2000);
  state = r3.state;
  assert.equal(state.activeBanners[0].comboCount, 10);
  assert.equal(state.activeBanners[0].totalCoins, 150);
});

test('combo banner lane limits visible banners to 2 and promotes queued banners on expiry', () => {
  let state = createInitialGiftQueueState();
  state = enqueueGiftEvent(state, makeEvent('g1', 'rose', 'u1', 'u2', 1), 1000).state;
  state = enqueueGiftEvent(state, makeEvent('g2', 'coffee', 'u1', 'u2', 1), 1050).state;
  state = enqueueGiftEvent(state, makeEvent('g3', 'oud', 'u1', 'u2', 1), 1100).state;

  assert.equal(state.activeBanners.length, 2);
  assert.equal(state.bannerQueue.length, 1);

  // Expire first two banners (3200ms -> 4300)
  state = dismissExpiredBanners(state, 4300);
  assert.equal(state.activeBanners.length, 1);
  assert.equal(state.activeBanners[0].event.gift.id, 'oud');
  assert.equal(state.bannerQueue.length, 0);
});

test('VIP gifts play one at a time and order queued VIP gifts by priority descending', () => {
  let state = createInitialGiftQueueState();
  // Active: falcon (priority 3)
  state = enqueueGiftEvent(state, makeEvent('v1', 'falcon', 'u1', 'u2', 1, 1000), 1000).state;
  assert.equal(state.activeVip?.event.gift.id, 'falcon');

  // Queue crown (priority 4) then palace (priority 6) then another falcon (priority 3)
  state = enqueueGiftEvent(state, makeEvent('v2', 'crown', 'u1', 'u2', 1, 1100), 1100).state;
  state = enqueueGiftEvent(state, makeEvent('v3', 'palace', 'u3', 'u2', 1, 1200), 1200).state;
  state = enqueueGiftEvent(state, makeEvent('v4', 'falcon', 'u4', 'u2', 1, 1300), 1300).state;

  assert.equal(state.vipQueue.length, 3);
  assert.equal(state.vipQueue[0].event.gift.id, 'palace');
  assert.equal(state.vipQueue[1].event.gift.id, 'crown');
  assert.equal(state.vipQueue[2].event.gift.id, 'falcon');

  state = completeActiveVip(state, 5500);
  assert.equal(state.activeVip?.event.gift.id, 'palace');
  state = completeActiveVip(state, 10800);
  assert.equal(state.activeVip?.event.gift.id, 'crown');
  state = completeActiveVip(state, 15500);
  assert.equal(state.activeVip?.event.gift.id, 'falcon');
  state = completeActiveVip(state, 20000);
  assert.equal(state.activeVip, null);
});

test('supercar VIP gift carries cinematic videoUrl and extended duration into showcase state', () => {
  const state = createInitialGiftQueueState();
  const res = enqueueGiftEvent(state, makeEvent('car1', 'supercar', 'u1', 'u2', 1, 1000), 1000);
  assert.equal(res.mode, 'cinematic_vip');
  assert.equal(res.state.activeVip?.videoUrl, '/assets/aistudio/gemini_generated_video_87ad9fb6_164b1f2a.mp4');
  assert.equal(res.state.activeVip?.durationMs, 9200);
});

test('custom admin gift with videoUrl resolves to cinematic_vip showcase even at classic price', () => {
  const customGift = {
    id: 'gift_custom_test',
    name: 'هدية خاصة بالفيديو',
    subtitle: 'هدية مضافة من الإدارة',
    price: 50,
    tier: 'classic' as const,
    accentHex: '#F59E0B',
    imageUrl: '/uploads/gifts/custom.png',
    videoUrl: '/uploads/gifts/custom.mp4',
    enabled: true,
  };
  const state = createInitialGiftQueueState();
  const res = enqueueGiftEvent(
    state,
    {
      id: 'ev_custom',
      roomId: 'room_1',
      senderId: 'u1',
      senderName: 'مرسل',
      senderAvatar: '',
      recipientId: 'u2',
      recipientName: 'مستلم',
      gift: customGift,
      quantity: 1,
      totalCoins: 50,
      createdAt: 1000,
    },
    1000
  );
  assert.equal(res.mode, 'cinematic_vip');
  assert.equal(res.state.activeVip?.videoUrl, '/uploads/gifts/custom.mp4');
  assert.equal(res.state.activeVip?.event.gift.imageUrl, '/uploads/gifts/custom.png');
  assert.equal(res.state.activeVip?.durationMs, 12000);
});

test('preview events and custom image-only gifts trigger cinematic showcase immediately', () => {
  let state = createInitialGiftQueueState();
  const previewClassic = enqueueGiftEvent(
    state,
    makeEvent('preview_123', 'rose', 'u1', 'u2', 1, 1000),
    1000
  );
  assert.equal(previewClassic.mode, 'cinematic_vip');
  assert.equal(previewClassic.state.activeVip?.event.gift.id, 'rose');

  state = createInitialGiftQueueState();
  const customImageRes = enqueueGiftEvent(
    state,
    {
      ...makeEvent('img_1', 'rose', 'u1', 'u2', 1, 2000),
      gift: {
        id: 'gift_custom_img',
        name: 'هدية مخصصة عمودية',
        subtitle: '',
        price: 100,
        tier: 'classic',
        accentHex: '#F59E0B',
        imageUrl: '/uploads/gifts/portrait.png',
        enabled: true,
      },
    },
    2000
  );
  assert.equal(customImageRes.mode, 'cinematic_vip');
  assert.equal(customImageRes.state.activeVip?.event.gift.imageUrl, '/uploads/gifts/portrait.png');
});

test('syncActiveVipDuration extends active video showcase expiry so longer videos play completely', async () => {
  const { syncActiveVipDuration } = await import('./giftQueue');
  const initial = enqueueGiftEvent(
    createInitialGiftQueueState(),
    {
      ...makeEvent('vid_long', 'rose', 'u1', 'u2', 1, 1000),
      gift: {
        id: 'gift_custom_long_vid',
        name: 'فيديو طويل',
        subtitle: '',
        price: 500,
        tier: 'royal',
        accentHex: '#F59E0B',
        videoUrl: '/uploads/gifts/long.mp4',
        enabled: true,
      },
    },
    1000
  );
  const startedAt = initial.state.activeVip!.startedAt;
  const extended = syncActiveVipDuration(initial.state, startedAt, 24500, 2200);
  assert.equal(extended.activeVip?.durationMs, 24500);
  assert.ok((extended.activeVip?.expiresAt ?? 0) >= 2200 + 24500 + 1500);
});
