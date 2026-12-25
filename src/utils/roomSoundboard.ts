import type { SoundboardCategory } from '../types';

export interface BuiltInSoundboardItem {
  id: string;
  label: string;
  subtitle: string;
  category: SoundboardCategory;
  emoji: string;
  durationSec: number;
  accentHex: string;
}

export const SOUNDBOARD_CATEGORIES: Array<{
  id: 'all' | SoundboardCategory | 'custom';
  label: string;
}> = [
  { id: 'all', label: 'الكل' },
  { id: 'welcome', label: 'ترحيب' },
  { id: 'applause', label: 'تصفيق' },
  { id: 'reaction', label: 'تفاعل' },
  { id: 'events', label: 'فعاليات' },
  { id: 'custom', label: 'مخصصة' },
];

export const BUILT_IN_SOUNDBOARD_ITEMS: BuiltInSoundboardItem[] = [
  // ── Welcome Sounds (أصوات الترحيب المخصصة) ──
  {
    id: 'welcome_royal',
    label: 'ترحيب ملكي',
    subtitle: 'عزف قيثارة وبوق ذهبي فاخر',
    category: 'welcome',
    emoji: '👑',
    durationSec: 2.2,
    accentHex: '#F5C451',
  },
  {
    id: 'welcome_oud',
    label: 'ترحيب بالعود',
    subtitle: 'نغمة حجاز عربية دافئة للضيوف',
    category: 'welcome',
    emoji: '🪕',
    durationSec: 2.1,
    accentHex: '#FBBF24',
  },
  {
    id: 'welcome_chime',
    label: 'يا هلا وغلا',
    subtitle: 'أجراس كريستالية لامعة ومبهجة',
    category: 'welcome',
    emoji: '✨',
    durationSec: 1.6,
    accentHex: '#C084FC',
  },
  {
    id: 'welcome_warm',
    label: 'أهلاً بالضيف',
    subtitle: 'موسيقى مخملية ناعمة للاستقبال',
    category: 'welcome',
    emoji: '🌹',
    durationSec: 2.0,
    accentHex: '#FB7185',
  },
  {
    id: 'welcome_trumpet',
    label: 'دخلة VIP',
    subtitle: 'بوق استقبال كبار الشخصيات',
    category: 'welcome',
    emoji: '🎺',
    durationSec: 2.4,
    accentHex: '#FDE047',
  },

  // ── Applause Sounds (أصوات التصفيق المخصصة) ──
  {
    id: 'applause_warm',
    label: 'تصفيق خفيف',
    subtitle: 'تحية دافئة ولطيفة للمتحدث',
    category: 'applause',
    emoji: '👏',
    durationSec: 1.8,
    accentHex: '#34D399',
  },
  {
    id: 'applause_crowd',
    label: 'تصفيق حار',
    subtitle: 'تصفيق جمهور غفير وحماسي',
    category: 'applause',
    emoji: '🙌',
    durationSec: 2.9,
    accentHex: '#10B981',
  },
  {
    id: 'applause_royal',
    label: 'تصفيق مع هتاف',
    subtitle: 'احتفال كامل وتشجيع عالٍ',
    category: 'applause',
    emoji: '🥳',
    durationSec: 3.1,
    accentHex: '#F59E0B',
  },
  {
    id: 'applause_rhythmic',
    label: 'تصفيق إيقاعي',
    subtitle: 'سقفات متناسقة للاحتفال',
    category: 'applause',
    emoji: '🥁',
    durationSec: 2.0,
    accentHex: '#A78BFA',
  },

  // ── Reaction Sounds (تفاعلات حماسية) ──
  {
    id: 'react_laugh',
    label: 'ضحكة لطيفة',
    subtitle: 'نغمة ضحك خفيفة ومبهجة',
    category: 'reaction',
    emoji: '😂',
    durationSec: 1.3,
    accentHex: '#F472B6',
  },
  {
    id: 'react_whistle',
    label: 'صفير إعجاب',
    subtitle: 'صفارة إعجاب وإشادة',
    category: 'reaction',
    emoji: '🤩',
    durationSec: 1.1,
    accentHex: '#38BDF8',
  },
  {
    id: 'react_cheer',
    label: 'بوق الحماس',
    subtitle: 'نفير احتفال وتشجيع سريع',
    category: 'reaction',
    emoji: '🎉',
    durationSec: 1.7,
    accentHex: '#FB923C',
  },
  {
    id: 'react_wow',
    label: 'واو انبهار',
    subtitle: 'نغمة دهشة سحرية متصاعدة',
    category: 'reaction',
    emoji: '😮',
    durationSec: 1.5,
    accentHex: '#E879F9',
  },

  // ── Events / Host Cues (فعاليات المسرح) ──
  {
    id: 'event_drumroll',
    label: 'قرع طبول',
    subtitle: 'تشويق قبل السحب أو الفائز',
    category: 'events',
    emoji: '🪘',
    durationSec: 2.6,
    accentHex: '#FB923C',
  },
  {
    id: 'event_winner',
    label: 'فوز البطل',
    subtitle: 'مقطوعة تتويج الفائزين',
    category: 'events',
    emoji: '🏆',
    durationSec: 2.3,
    accentHex: '#FDE047',
  },
  {
    id: 'event_bell',
    label: 'جرس الانتباه',
    subtitle: 'رنة ذهبية لبدء الفقرة',
    category: 'events',
    emoji: '🔔',
    durationSec: 1.2,
    accentHex: '#FCD34D',
  },
];

export const BUILT_IN_SOUNDBOARD_MAP = new Map(
  BUILT_IN_SOUNDBOARD_ITEMS.map((item) => [item.id, item])
);

const SOUNDBOARD_VOL_KEY = 'sawtna_room_soundboard_vol_v1';

class RoomSoundboardEngine {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private volume = 0.8;
  private activeAudioEls = new Set<HTMLAudioElement>();

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const saved = Number(window.localStorage.getItem(SOUNDBOARD_VOL_KEY));
        if (Number.isFinite(saved) && saved >= 0 && saved <= 1) {
          this.volume = saved;
        }
      } catch {
        // Ignore storage restrictions
      }
    }
  }

  getVolume(): number {
    return this.volume;
  }

  setVolume(next: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(next) ? next : 0.8));
    this.volume = clamped;
    try {
      window.localStorage.setItem(SOUNDBOARD_VOL_KEY, String(clamped));
    } catch {
      // Ignore storage errors
    }
    for (const el of this.activeAudioEls) {
      el.volume = clamped;
    }
  }

  private getCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuf && this.noiseBuf.sampleRate === ctx.sampleRate) {
      return this.noiseBuf;
    }
    const len = Math.floor(ctx.sampleRate * 1.2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuf = buf;
    return buf;
  }

  private makeMaster(ctx: AudioContext): GainNode {
    const master = ctx.createGain();
    master.gain.setValueAtTime(Math.max(0.0001, this.volume * 0.9), ctx.currentTime);
    master.connect(ctx.destination);
    return master;
  }

  private tone(
    ctx: AudioContext,
    out: AudioNode,
    freq: number,
    dur: number,
    type: OscillatorType,
    peak: number,
    delay = 0,
    endFreq?: number,
    attack = 0.012
  ) {
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), t0);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + Math.min(attack, dur * 0.35));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.04);
  }

  private clapHit(
    ctx: AudioContext,
    out: AudioNode,
    delay: number,
    amp = 0.22,
    centerFreq = 1350,
    dur = 0.085
  ) {
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(centerFreq, t0);
    bp.Q.setValueAtTime(1.5 + Math.random() * 1.1, t0);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(520, t0);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(amp, t0 + 0.004);
    gain.gain.exponentialRampToValueAtTime(amp * 0.35, t0 + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    src.start(t0, Math.random() * 0.5, dur + 0.03);
  }

  private crowdBed(
    ctx: AudioContext,
    out: AudioNode,
    durationSec: number,
    density: number,
    baseAmp: number,
    delay = 0
  ) {
    const count = Math.floor(durationSec * density);
    for (let i = 0; i < count; i++) {
      const progress = i / Math.max(1, count);
      const envelope =
        progress < 0.14
          ? 0.4 + (progress / 0.14) * 0.6
          : progress > 0.72
            ? Math.max(0.15, (1 - progress) / 0.28)
            : 0.85 + Math.sin(progress * Math.PI * 3) * 0.15;
      const jitter = (Math.random() - 0.5) * 0.035;
      const t = Math.max(0, delay + progress * durationSec + jitter);
      const freq = 950 + Math.random() * 1150;
      this.clapHit(ctx, out, t, baseAmp * envelope * (0.65 + Math.random() * 0.55), freq, 0.06 + Math.random() * 0.05);
    }
  }

  private playCustomUrl(audioUrl: string): Promise<boolean> {
    if (typeof window === 'undefined' || !audioUrl) return Promise.resolve(false);
    return new Promise((resolve) => {
      try {
        const el = new Audio(audioUrl);
        el.volume = Math.max(0, Math.min(1, this.volume));
        el.crossOrigin = 'anonymous';
        this.activeAudioEls.add(el);
        const cleanup = () => {
          this.activeAudioEls.delete(el);
        };
        el.addEventListener('ended', () => {
          cleanup();
          resolve(true);
        });
        el.addEventListener('error', () => {
          cleanup();
          resolve(false);
        });
        void el
          .play()
          .then(() => resolve(true))
          .catch(() => {
            cleanup();
            resolve(false);
          });
      } catch {
        resolve(false);
      }
    });
  }

  play(soundId: string, opts?: { muted?: boolean; audioUrl?: string }): void {
    if (opts?.muted) return;
    if (opts?.audioUrl) {
      void this.playCustomUrl(opts.audioUrl);
      return;
    }

    const ctx = this.getCtx();
    if (!ctx) return;
    const out = this.makeMaster(ctx);

    switch (soundId) {
      /* ── Welcome Effects ── */
      case 'welcome_royal': {
        const harp = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51, 1567.98];
        harp.forEach((f, idx) => {
          this.tone(ctx, out, f, 0.65, 'triangle', 0.14, idx * 0.075, undefined, 0.008);
          this.tone(ctx, out, f * 2, 0.35, 'sine', 0.05, idx * 0.075 + 0.01);
        });
        this.tone(ctx, out, 261.63, 1.35, 'sawtooth', 0.045, 0.35, undefined, 0.09);
        this.tone(ctx, out, 392.0, 1.25, 'triangle', 0.08, 0.38, undefined, 0.08);
        this.tone(ctx, out, 523.25, 1.2, 'sine', 0.12, 0.42, undefined, 0.06);
        break;
      }

      case 'welcome_oud': {
        // Authentic Hijaz Maqam welcome phrase (D4 - Eb4 - F#4 - G4 - A4 - G4 - F#4 - D4)
        const phrase = [
          { f: 293.66, t: 0.0, d: 0.36 },
          { f: 311.13, t: 0.18, d: 0.3 },
          { f: 369.99, t: 0.34, d: 0.34 },
          { f: 392.0, t: 0.52, d: 0.34 },
          { f: 440.0, t: 0.72, d: 0.55 },
          { f: 587.33, t: 1.05, d: 0.48 },
          { f: 440.0, t: 1.32, d: 0.55 },
          { f: 293.66, t: 1.56, d: 0.7 },
        ];
        phrase.forEach((n) => {
          this.tone(ctx, out, n.f, n.d, 'sawtooth', 0.08, n.t, n.f * 0.996, 0.004);
          this.tone(ctx, out, n.f, n.d * 1.15, 'triangle', 0.12, n.t, undefined, 0.004);
          this.tone(ctx, out, n.f * 2, n.d * 0.55, 'sine', 0.04, n.t, undefined, 0.003);
        });
        break;
      }

      case 'welcome_chime': {
        const notes = [880, 1174.66, 1396.91, 1760];
        notes.forEach((f, idx) => {
          this.tone(ctx, out, f, 0.65, 'sine', 0.14, idx * 0.1, undefined, 0.005);
          this.tone(ctx, out, f * 1.5, 0.35, 'triangle', 0.045, idx * 0.1 + 0.015);
        });
        break;
      }

      case 'welcome_warm': {
        const chord = [261.63, 329.63, 392.0, 493.88, 587.33];
        chord.forEach((f, idx) => {
          this.tone(ctx, out, f, 1.55, 'sine', 0.09, idx * 0.06, undefined, 0.14);
          this.tone(ctx, out, f, 1.1, 'triangle', 0.035, idx * 0.06 + 0.02, undefined, 0.1);
        });
        break;
      }

      case 'welcome_trumpet': {
        const fanfare = [
          { f: 392.0, t: 0.0, d: 0.16 },
          { f: 523.25, t: 0.14, d: 0.16 },
          { f: 659.25, t: 0.28, d: 0.18 },
          { f: 783.99, t: 0.44, d: 0.34 },
          { f: 659.25, t: 0.78, d: 0.16 },
          { f: 1046.5, t: 0.94, d: 0.95 },
        ];
        fanfare.forEach((n) => {
          this.tone(ctx, out, n.f, n.d, 'sawtooth', 0.085, n.t, undefined, 0.02);
          this.tone(ctx, out, n.f * 0.5, n.d, 'triangle', 0.09, n.t, undefined, 0.02);
        });
        break;
      }

      /* ── Applause Effects ── */
      case 'applause_warm': {
        this.crowdBed(ctx, out, 1.65, 22, 0.16);
        break;
      }

      case 'applause_crowd': {
        this.crowdBed(ctx, out, 2.75, 42, 0.18);
        break;
      }

      case 'applause_royal': {
        this.crowdBed(ctx, out, 2.95, 44, 0.17);
        // Uplifting crowd cheer swell underneath
        this.tone(ctx, out, 460, 0.85, 'triangle', 0.055, 0.25, 680, 0.2);
        this.tone(ctx, out, 620, 0.95, 'sine', 0.06, 0.35, 860, 0.22);
        this.tone(ctx, out, 980, 0.8, 'sine', 0.05, 0.7, 1320, 0.18);
        // Sparkling chime finish
        this.tone(ctx, out, 1046.5, 0.5, 'sine', 0.08, 1.7);
        this.tone(ctx, out, 1318.51, 0.65, 'sine', 0.08, 1.82);
        break;
      }

      case 'applause_rhythmic': {
        const pattern = [0, 0.28, 0.56, 0.76, 0.94, 1.24, 1.44, 1.62];
        pattern.forEach((delay, idx) => {
          const isAccent = idx === 2 || idx === 5 || idx === 7;
          this.clapHit(ctx, out, delay, isAccent ? 0.32 : 0.22, isAccent ? 1500 : 1200, 0.09);
          this.clapHit(ctx, out, delay + 0.015, isAccent ? 0.2 : 0.14, 1750, 0.07);
        });
        break;
      }

      /* ── Reaction Effects ── */
      case 'react_laugh': {
        [0, 0.16, 0.32, 0.48, 0.66].forEach((t, i) => {
          const base = 520 + (i % 2) * 80 - i * 18;
          this.tone(ctx, out, base, 0.12, 'sine', 0.13, t, base * 1.24, 0.015);
          this.tone(ctx, out, base * 1.5, 0.09, 'triangle', 0.05, t + 0.01, base * 1.75, 0.015);
        });
        break;
      }

      case 'react_whistle': {
        this.tone(ctx, out, 980, 0.36, 'sine', 0.12, 0, 1760, 0.04);
        this.tone(ctx, out, 1380, 0.46, 'sine', 0.13, 0.42, 2240, 0.04);
        this.tone(ctx, out, 2240, 0.18, 'sine', 0.07, 0.86, 1520, 0.02);
        break;
      }

      case 'react_cheer': {
        // Confetti pop + celebratory air horn chord
        this.clapHit(ctx, out, 0, 0.28, 2200, 0.06);
        this.clapHit(ctx, out, 0.12, 0.22, 2600, 0.05);
        [349.23, 440, 523.25].forEach((f) => {
          this.tone(ctx, out, f, 0.36, 'sawtooth', 0.065, 0.14, f * 1.01, 0.02);
          this.tone(ctx, out, f, 0.68, 'sawtooth', 0.07, 0.56, f * 1.02, 0.025);
        });
        break;
      }

      case 'react_wow': {
        const sparkle = [392, 523.25, 659.25, 783.99, 1046.5, 1318.51];
        sparkle.forEach((f, idx) => {
          this.tone(ctx, out, f, 0.55, 'sine', 0.11, idx * 0.055, f * 1.06, 0.02);
        });
        break;
      }

      /* ── Events & Host Cues ── */
      case 'event_drumroll': {
        const hits = 30;
        for (let i = 0; i < hits; i++) {
          const t = (i / hits) * 1.75;
          const amp = 0.08 + (i / hits) * 0.22;
          this.clapHit(ctx, out, t, amp, 420 + (i % 2) * 120, 0.055);
          this.tone(ctx, out, 165 + (i / hits) * 55, 0.045, 'triangle', amp * 0.45, t, 95, 0.004);
        }
        // Bright cymbal crash finish
        this.clapHit(ctx, out, 1.82, 0.34, 4800, 0.58);
        this.tone(ctx, out, 523.25, 0.72, 'triangle', 0.14, 1.82);
        break;
      }

      case 'event_winner': {
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
        notes.forEach((f, idx) => {
          const delay = idx * 0.1;
          this.tone(ctx, out, f, idx === notes.length - 1 ? 0.95 : 0.32, 'triangle', 0.14, delay);
          this.tone(ctx, out, f * 0.5, idx === notes.length - 1 ? 0.95 : 0.24, 'sine', 0.075, delay);
        });
        this.crowdBed(ctx, out, 1.2, 24, 0.11, 0.45);
        break;
      }

      case 'event_bell': {
        this.tone(ctx, out, 1046.5, 1.05, 'sine', 0.18, 0, undefined, 0.004);
        this.tone(ctx, out, 2093.0, 0.72, 'sine', 0.09, 0, undefined, 0.003);
        this.tone(ctx, out, 3135.96, 0.45, 'triangle', 0.04, 0, undefined, 0.002);
        break;
      }

      default:
        this.tone(ctx, out, 880, 0.18, 'sine', 0.1, 0);
        break;
    }
  }
}

export const roomSoundboardEngine = new RoomSoundboardEngine();
