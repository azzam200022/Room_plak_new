import { DEFAULT_GIFT_PREFERENCES } from '../data/giftRegistry';
import type { GiftPreferences, GiftSoundEffect } from '../types';

const PREFS_STORAGE_KEY = 'samar_gift_prefs_v1';

export function loadGiftPreferences(): GiftPreferences {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_GIFT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<GiftPreferences>;
    return {
      sfxMuted: Boolean(parsed.sfxMuted),
      reducedEffects: Boolean(parsed.reducedEffects),
      sfxVolume:
        typeof parsed.sfxVolume === 'number' && parsed.sfxVolume >= 0 && parsed.sfxVolume <= 1
          ? parsed.sfxVolume
          : DEFAULT_GIFT_PREFERENCES.sfxVolume,
    };
  } catch {
    return DEFAULT_GIFT_PREFERENCES;
  }
}

export function saveGiftPreferences(prefs: GiftPreferences): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Schedules a synthesized Web Audio SFX synchronized with the animation's peak moment.
 * Returns a cleanup cancel function in case the gift is skipped before peak.
 */
export function scheduleGiftSfx(
  effect: GiftSoundEffect,
  peakDelayMs: number,
  prefs: GiftPreferences,
  comboMultiplier = 1
): () => void {
  if (prefs.sfxMuted || prefs.sfxVolume <= 0) {
    return () => {};
  }

  const timerId = window.setTimeout(() => {
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
      const gainScale = Math.max(0.02, Math.min(1, prefs.sfxVolume)) * 0.085;
      // Slight ascending pitch step for combo streaks (x2, x3, x10)
      const comboSemitones = Math.min(7, Math.max(0, comboMultiplier - 1));
      const pitchShift = Math.pow(2, comboSemitones / 12);

      if (effect === 'engine_whoosh') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(110, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(340, ctx.currentTime + 0.18);
        osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.55);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(900, ctx.currentTime);

        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(gainScale * 0.9, ctx.currentTime + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.62);
        return;
      }

      const notesByEffect: Record<Exclude<GiftSoundEffect, 'engine_whoosh'>, number[]> = {
        soft_chime: [587.33 * pitchShift, 880 * pitchShift],
        oud_pluck: [293.66, 369.99, 440, 587.33],
        sparkle_fanfare: [523.25, 659.25, 783.99, 1046.5],
        royal_horn: [392.0, 523.25, 659.25, 783.99, 1046.5],
      };

      const notes = notesByEffect[effect];
      const waveType: OscillatorType =
        effect === 'oud_pluck' ? 'triangle' : effect === 'royal_horn' ? 'triangle' : 'sine';

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const startAt = ctx.currentTime + idx * (effect === 'soft_chime' ? 0.055 : 0.075);
        const tail = effect === 'royal_horn' ? 0.52 : 0.36;

        osc.type = waveType;
        osc.frequency.setValueAtTime(freq, startAt);
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(gainScale, startAt + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + tail);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + tail + 0.03);
      });
    } catch {
      // Audio playback must never break gift animations
    }
  }, Math.max(0, peakDelayMs));

  return () => window.clearTimeout(timerId);
}
