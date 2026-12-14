import { resolveGiftConfig } from '../data/giftRegistry';
import type { GiftEvent, GiftMotionType, GiftSoundEffect } from '../types';

export interface ActiveComboBanner {
  key: string;
  event: GiftEvent;
  comboCount: number;
  totalCoins: number;
  comboTick: number;
  priority: number;
  motionType: GiftMotionType;
  soundEffect: GiftSoundEffect;
  soundPeakDelayMs: number;
  expiresAt: number;
}

export interface ActiveVipShowcase {
  event: GiftEvent;
  priority: number;
  motionType: GiftMotionType;
  durationMs: number;
  soundEffect: GiftSoundEffect;
  soundPeakDelayMs: number;
  videoUrl?: string;
  startedAt: number;
  expiresAt: number;
}

export interface GiftQueueState {
  activeBanners: ActiveComboBanner[];
  bannerQueue: ActiveComboBanner[];
  activeVip: ActiveVipShowcase | null;
  vipQueue: ActiveVipShowcase[];
}

export const MAX_VISIBLE_BANNERS = 2;
export const MAX_BANNER_QUEUE = 20;
export const MAX_VIP_QUEUE = 12;

export function createInitialGiftQueueState(): GiftQueueState {
  return {
    activeBanners: [],
    bannerQueue: [],
    activeVip: null,
    vipQueue: [],
  };
}

export function buildComboKey(event: Pick<GiftEvent, 'senderId' | 'recipientId' | 'gift'>): string {
  return `${event.senderId}::${event.recipientId}::${event.gift.id}`;
}

function insertVipByPriority(queue: ActiveVipShowcase[], item: ActiveVipShowcase): ActiveVipShowcase[] {
  const next = [...queue, item].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return a.startedAt - b.startedAt;
  });
  return next.slice(0, MAX_VIP_QUEUE);
}

export function enqueueGiftEvent(
  state: GiftQueueState,
  event: GiftEvent,
  now = Date.now()
): { state: GiftQueueState; mode: 'combo_banner' | 'cinematic_vip'; comboMerged: boolean } {
  const cfg = resolveGiftConfig(event.gift, event.quantity);
  const isPreview = event.id.startsWith('preview_');

  if (cfg.displayMode === 'cinematic_vip' || isPreview) {
    const vipItem: ActiveVipShowcase = {
      event,
      priority: cfg.priority,
      motionType: cfg.motionType,
      durationMs: isPreview && cfg.displayMode !== 'cinematic_vip' ? 4200 : cfg.durationMs,
      soundEffect: cfg.soundEffect,
      soundPeakDelayMs: cfg.soundPeakDelayMs,
      videoUrl: cfg.videoUrl,
      startedAt: now,
      expiresAt: now + (isPreview && cfg.displayMode !== 'cinematic_vip' ? 4200 : cfg.durationMs),
    };

    if (isPreview || !state.activeVip) {
      return {
        mode: 'cinematic_vip',
        comboMerged: false,
        state: {
          ...state,
          activeVip: vipItem,
        },
      };
    }

    return {
      mode: 'cinematic_vip',
      comboMerged: false,
      state: {
        ...state,
        vipQueue: insertVipByPriority(state.vipQueue, vipItem),
      },
    };
  }

  // Light / Fast Combo Banner Lane
  const key = buildComboKey(event);
  const existingActiveIdx = state.activeBanners.findIndex((b) => b.key === key);
  if (existingActiveIdx >= 0) {
    const updatedBanners = state.activeBanners.map((b, idx) =>
      idx === existingActiveIdx
        ? {
            ...b,
            event,
            comboCount: b.comboCount + event.quantity,
            totalCoins: b.totalCoins + event.totalCoins,
            comboTick: b.comboTick + 1,
            expiresAt: now + cfg.durationMs,
          }
        : b
    );
    return {
      mode: 'combo_banner',
      comboMerged: true,
      state: {
        ...state,
        activeBanners: updatedBanners,
      },
    };
  }

  const existingQueuedIdx = state.bannerQueue.findIndex((b) => b.key === key);
  if (existingQueuedIdx >= 0) {
    const updatedQueue = state.bannerQueue.map((b, idx) =>
      idx === existingQueuedIdx
        ? {
            ...b,
            event,
            comboCount: b.comboCount + event.quantity,
            totalCoins: b.totalCoins + event.totalCoins,
            comboTick: b.comboTick + 1,
            expiresAt: now + cfg.durationMs,
          }
        : b
    );
    return {
      mode: 'combo_banner',
      comboMerged: true,
      state: {
        ...state,
        bannerQueue: updatedQueue,
      },
    };
  }

  const bannerItem: ActiveComboBanner = {
    key,
    event,
    comboCount: event.quantity,
    totalCoins: event.totalCoins,
    comboTick: 1,
    priority: cfg.priority,
    motionType: cfg.motionType,
    soundEffect: cfg.soundEffect,
    soundPeakDelayMs: cfg.soundPeakDelayMs,
    expiresAt: now + cfg.durationMs,
  };

  if (state.activeBanners.length < MAX_VISIBLE_BANNERS) {
    return {
      mode: 'combo_banner',
      comboMerged: false,
      state: {
        ...state,
        activeBanners: [...state.activeBanners, bannerItem],
      },
    };
  }

  const nextQueue = [...state.bannerQueue, bannerItem].slice(0, MAX_BANNER_QUEUE);
  return {
    mode: 'combo_banner',
    comboMerged: false,
    state: {
      ...state,
      bannerQueue: nextQueue,
    },
  };
}

export function syncActiveVipDuration(
  state: GiftQueueState,
  startedAt: number,
  actualDurationMs: number,
  now = Date.now()
): GiftQueueState {
  if (!state.activeVip || state.activeVip.startedAt !== startedAt) {
    return state;
  }
  if (!Number.isFinite(actualDurationMs) || actualDurationMs <= 0) {
    return state;
  }
  const safeDuration = Math.min(90000, Math.max(1500, Math.ceil(actualDurationMs)));
  const targetExpiresAt = Math.max(state.activeVip.expiresAt, now + safeDuration + 1500);
  if (
    targetExpiresAt <= state.activeVip.expiresAt &&
    safeDuration <= state.activeVip.durationMs
  ) {
    return state;
  }
  return {
    ...state,
    activeVip: {
      ...state.activeVip,
      durationMs: Math.max(state.activeVip.durationMs, safeDuration),
      expiresAt: targetExpiresAt,
    },
  };
}

export function completeActiveVip(state: GiftQueueState, now = Date.now()): GiftQueueState {
  if (state.vipQueue.length === 0) {
    return {
      ...state,
      activeVip: null,
    };
  }

  const [nextVip, ...restVip] = state.vipQueue;
  return {
    ...state,
    activeVip: {
      ...nextVip,
      startedAt: now,
      expiresAt: now + nextVip.durationMs,
    },
    vipQueue: restVip,
  };
}

export function dismissExpiredBanners(state: GiftQueueState, now = Date.now()): GiftQueueState {
  const surviving = state.activeBanners.filter((b) => b.expiresAt > now);
  if (surviving.length === state.activeBanners.length && state.bannerQueue.length === 0) {
    return state;
  }

  const nextQueue = [...state.bannerQueue];
  while (surviving.length < MAX_VISIBLE_BANNERS && nextQueue.length > 0) {
    const promoted = nextQueue.shift()!;
    const cfg = resolveGiftConfig(promoted.event.gift, promoted.comboCount);
    surviving.push({
      ...promoted,
      expiresAt: now + cfg.durationMs,
    });
  }

  return {
    ...state,
    activeBanners: surviving,
    bannerQueue: nextQueue,
  };
}
