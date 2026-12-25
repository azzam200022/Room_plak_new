import type { ThrowActionId } from '../data/throwableActions';

let sharedCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedCtx) {
    const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    sharedCtx = new AudioCtor();
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function tone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  delay = 0
): void {
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainPeak, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function noiseBurst(ctx: AudioContext, duration: number, filterFreq: number, gainPeak: number, delay = 0): void {
  const sampleCount = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
  }
  const start = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(filterFreq, start);
  filter.Q.setValueAtTime(1.4, start);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainPeak, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(start);
}

export function playThrowLaunchSound(): void {
  const ctx = getCtx();
  if (!ctx) return;
  tone(ctx, 260, 620, 0.14, 'triangle', 0.06);
}

export function playThrowImpactSound(actionId: ThrowActionId): void {
  const ctx = getCtx();
  if (!ctx) return;
  switch (actionId) {
    case 'egg':
    case 'tomato':
      noiseBurst(ctx, 0.2, 680, 0.18);
      tone(ctx, 220, 75, 0.16, 'sine', 0.09);
      break;
    case 'slipper':
      noiseBurst(ctx, 0.09, 1200, 0.16);
      tone(ctx, 320, 120, 0.14, 'square', 0.06);
      tone(ctx, 420, 210, 0.12, 'triangle', 0.06, 0.08);
      break;
    case 'bomb':
      noiseBurst(ctx, 0.36, 260, 0.24);
      tone(ctx, 140, 38, 0.34, 'sawtooth', 0.11);
      break;
    case 'kiss':
      tone(ctx, 680, 1080, 0.11, 'sine', 0.09);
      tone(ctx, 980, 560, 0.09, 'sine', 0.07, 0.06);
      break;
    case 'heart':
    case 'teddy':
      tone(ctx, 523, 659, 0.18, 'sine', 0.07);
      tone(ctx, 784, 1046, 0.22, 'triangle', 0.06, 0.09);
      break;
    case 'rose':
    case 'diamond':
    case 'crown':
      tone(ctx, 659, 988, 0.18, 'sine', 0.07);
      tone(ctx, 988, 1318, 0.24, 'sine', 0.06, 0.08);
      tone(ctx, 1318, 1568, 0.28, 'triangle', 0.05, 0.16);
      break;
    case 'fire':
      noiseBurst(ctx, 0.28, 920, 0.15);
      tone(ctx, 190, 90, 0.22, 'sawtooth', 0.05);
      break;
    case 'clap':
      noiseBurst(ctx, 0.08, 1400, 0.15, 0);
      noiseBurst(ctx, 0.08, 1500, 0.14, 0.13);
      noiseBurst(ctx, 0.08, 1450, 0.13, 0.26);
      break;
    case 'party':
      noiseBurst(ctx, 0.16, 1800, 0.16);
      tone(ctx, 587, 880, 0.18, 'triangle', 0.07, 0.04);
      tone(ctx, 880, 1175, 0.22, 'sine', 0.06, 0.12);
      break;
    case 'coffee':
    default:
      tone(ctx, 740, 880, 0.12, 'sine', 0.07);
      tone(ctx, 1108, 1175, 0.14, 'sine', 0.05, 0.07);
      break;
  }
}
