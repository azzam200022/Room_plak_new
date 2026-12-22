/**
 * مدير الصوتيات المحلي للعبة «أونو • صوتنا» (Local Audio Manager)
 * - يعمل محلياً بالكامل داخل المتصفح دون إرسال أي صوت لعبة عبر الشبكة أو Agora.
 * - يدعم التحميل المسبق (Preload) لجميع الملفات داخل public/assets/audio/uno/.
 * - يطبق فترة تهدئة (Cooldown = 100ms) لمنع تكدس المؤثرات الصوتية.
 * - يوفر بديل Web Audio API احتياطي إذا تعذّر تحميل أو تشغيل أي ملف MP3.
 * - يوفر مفاتيح كتم مستقلة: SFX و BGM و Mic (منفصلة عن قناة Agora).
 * - يربط setAgoraSpeaking(hasActiveSpeaker) لخفض مستوى الموسيقى تلقائياً (Auto-Ducking)
 *   عندما يتحدث أي لاعب داخل الغرفة الصوتية، وإيقاف الموسيقى عند المغادرة.
 */

export type UnoAudioKey =
  | 'bgm_royal_loop'
  | 'sfx_card_play'
  | 'sfx_card_draw'
  | 'sfx_shuffle'
  | 'sfx_skip'
  | 'sfx_reverse'
  | 'sfx_draw_penalty'
  | 'sfx_wild_color'
  | 'sfx_uno_call'
  | 'sfx_uno_penalty'
  | 'sfx_timer_tick'
  | 'sfx_victory';

export type UnoSfxKey = Exclude<UnoAudioKey, 'bgm_royal_loop'>;

const AUDIO_BASE_PATH = '/assets/audio/uno';
const SFX_COOLDOWN_MS = 100;
const BGM_NORMAL_VOLUME = 0.26;
const BGM_DUCKED_VOLUME = 0.06;
const STORAGE_KEY = 'sawtna_uno_audio_prefs_v1';

export const SFX_PATHS: Record<UnoAudioKey, string> = {
  bgm_royal_loop: `${AUDIO_BASE_PATH}/bgm_royal_loop.mp3`,
  sfx_shuffle: `${AUDIO_BASE_PATH}/sfx_shuffle.mp3`,
  sfx_card_play: `${AUDIO_BASE_PATH}/sfx_card_play.mp3`,
  sfx_card_draw: `${AUDIO_BASE_PATH}/sfx_card_draw.mp3`,
  sfx_skip: `${AUDIO_BASE_PATH}/sfx_skip.mp3`,
  sfx_reverse: `${AUDIO_BASE_PATH}/sfx_reverse.mp3`,
  sfx_draw_penalty: `${AUDIO_BASE_PATH}/sfx_draw_penalty.mp3`,
  sfx_wild_color: `${AUDIO_BASE_PATH}/sfx_wild_color.mp3`,
  sfx_uno_call: `${AUDIO_BASE_PATH}/sfx_uno_call.mp3`,
  sfx_uno_penalty: `${AUDIO_BASE_PATH}/sfx_uno_penalty.mp3`,
  sfx_timer_tick: `${AUDIO_BASE_PATH}/sfx_timer_tick.mp3`,
  sfx_victory: `${AUDIO_BASE_PATH}/sfx_victory.mp3`,
};

/**
 * اسم بديل متوافق مع الكود السابق ويشير إلى نفس خريطة المسارات الحساسة لحالة الأحرف.
 */
export const UNO_AUDIO_FILES: Record<UnoAudioKey, string> = SFX_PATHS;

export interface UnoAudioStateSnapshot {
  sfxMuted: boolean;
  bgmMuted: boolean;
  micMuted: boolean;
  agoraSpeaking: boolean;
  bgmPlaying: boolean;
  bgmPausedForVictory: boolean;
  targetBgmVolume: number;
}

type StateListener = (state: UnoAudioStateSnapshot) => void;

function loadSavedPrefs(): { sfxMuted: boolean; bgmMuted: boolean } {
  try {
    if (typeof window === 'undefined') return { sfxMuted: false, bgmMuted: false };
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { sfxMuted: false, bgmMuted: false };
    const parsed = JSON.parse(raw) as Partial<{ sfxMuted: boolean; bgmMuted: boolean }>;
    return {
      sfxMuted: Boolean(parsed.sfxMuted),
      bgmMuted: Boolean(parsed.bgmMuted),
    };
  } catch {
    return { sfxMuted: false, bgmMuted: false };
  }
}

function savePrefs(prefs: { sfxMuted: boolean; bgmMuted: boolean }): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export class UnoAudioManager {
  private sfxMuted: boolean;
  private bgmMuted: boolean;
  private micMuted = true;
  private agoraSpeaking = false;
  private preloaded = false;
  private bgmElement: HTMLAudioElement | null = null;
  private bgmPlaying = false;
  private bgmPausedForVictory = false;
  private bgmFadeTimer: number | null = null;
  private activeTimerTickEl: HTMLAudioElement | null = null;
  private activeVictoryEl: HTMLAudioElement | null = null;
  private sfxElements = new Map<UnoSfxKey, HTMLAudioElement>();
  private lastPlayedAt = new Map<UnoSfxKey, number>();
  private audioCtx: AudioContext | null = null;
  private listeners = new Set<StateListener>();

  constructor() {
    const saved = loadSavedPrefs();
    this.sfxMuted = saved.sfxMuted;
    this.bgmMuted = saved.bgmMuted;
  }

  private isBrowser(): boolean {
    return typeof window !== 'undefined' && typeof Audio !== 'undefined';
  }

  private getTargetBgmVolume(): number {
    if (this.bgmMuted) return 0;
    return this.agoraSpeaking ? BGM_DUCKED_VOLUME : BGM_NORMAL_VOLUME;
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): UnoAudioStateSnapshot {
    return {
      sfxMuted: this.sfxMuted,
      bgmMuted: this.bgmMuted,
      micMuted: this.micMuted,
      agoraSpeaking: this.agoraSpeaking,
      bgmPlaying: this.bgmPlaying,
      bgmPausedForVictory: this.bgmPausedForVictory,
      targetBgmVolume: this.getTargetBgmVolume(),
    };
  }

  /**
   * تحميل مسبق لجميع ملفات الصوت داخل المتصفح (بدون أي صوت كلامي افتراضي)
   */
  preloadAll(): void {
    if (this.preloaded || !this.isBrowser()) return;
    this.preloaded = true;

    const bgm = new Audio(SFX_PATHS.bgm_royal_loop);
    bgm.loop = true;
    bgm.preload = 'metadata';
    bgm.volume = this.getTargetBgmVolume();
    this.bgmElement = bgm;

    const loadSfx = () => {
      (Object.keys(SFX_PATHS) as UnoAudioKey[]).forEach((key) => {
        if (key === 'bgm_royal_loop' || this.sfxElements.has(key)) return;
        try {
          const el = new Audio(SFX_PATHS[key]);
          el.preload = 'metadata';
          this.sfxElements.set(key, el);
        } catch {
          // Fallback synthesizer will handle playback if audio object creation fails
        }
      });
    };

    const win = window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };
    if (typeof win.requestIdleCallback === 'function') {
      win.requestIdleCallback(loadSfx, { timeout: 600 });
    } else {
      window.setTimeout(loadSfx, 180);
    }
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      if (!this.audioCtx) {
        this.audioCtx = new Ctx();
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  /**
   * بديل Web Audio API احتياطي يعمل فوراً إذا فشل تحميل أي ملف MP3
   */
  private playSynthFallback(key: UnoSfxKey): void {
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const playTone = (
      freqStart: number,
      freqEnd: number,
      duration: number,
      gainPeak: number,
      type: OscillatorType = 'triangle',
      delay = 0
    ) => {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freqStart, now + delay);
        if (freqEnd !== freqStart) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + delay + duration);
        }
        gain.gain.setValueAtTime(0.0001, now + delay);
        gain.gain.linearRampToValueAtTime(gainPeak, now + delay + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + duration + 0.02);
      } catch {
        // Ignore synth error silently
      }
    };

    switch (key) {
      case 'sfx_card_play':
        playTone(520, 290, 0.12, 0.18, 'triangle');
        playTone(1040, 1040, 0.1, 0.07, 'sine', 0.015);
        break;
      case 'sfx_card_draw':
        playTone(280, 480, 0.11, 0.12, 'sine');
        break;
      case 'sfx_shuffle':
        playTone(340, 240, 0.07, 0.09, 'square', 0);
        playTone(400, 280, 0.07, 0.09, 'square', 0.08);
        playTone(460, 320, 0.07, 0.08, 'square', 0.16);
        break;
      case 'sfx_skip':
        playTone(440, 220, 0.22, 0.16, 'sawtooth');
        break;
      case 'sfx_reverse':
        playTone(330, 620, 0.14, 0.13, 'triangle', 0);
        playTone(620, 330, 0.16, 0.13, 'triangle', 0.11);
        break;
      case 'sfx_draw_penalty':
        playTone(210, 150, 0.15, 0.2, 'sawtooth', 0);
        playTone(170, 120, 0.18, 0.2, 'sawtooth', 0.13);
        break;
      case 'sfx_wild_color':
        playTone(523, 523, 0.22, 0.1, 'sine', 0);
        playTone(659, 659, 0.22, 0.1, 'sine', 0.06);
        playTone(784, 784, 0.25, 0.1, 'sine', 0.12);
        playTone(1046, 1046, 0.3, 0.1, 'sine', 0.18);
        break;
      case 'sfx_uno_call':
        playTone(587, 587, 0.16, 0.15, 'triangle', 0);
        playTone(880, 880, 0.26, 0.18, 'triangle', 0.11);
        break;
      case 'sfx_uno_penalty':
        playTone(200, 140, 0.25, 0.18, 'square', 0);
        playTone(165, 110, 0.25, 0.16, 'square', 0.12);
        break;
      case 'sfx_timer_tick':
        playTone(980, 760, 0.05, 0.08, 'sine');
        break;
      case 'sfx_victory':
        playTone(523, 523, 0.22, 0.13, 'triangle', 0);
        playTone(659, 659, 0.22, 0.13, 'triangle', 0.12);
        playTone(784, 784, 0.25, 0.14, 'triangle', 0.24);
        playTone(1046, 1046, 0.45, 0.16, 'triangle', 0.36);
        break;
    }
  }

  /**
   * فحص cooldown بقيمة 100ms لمنع تكدس المؤثرات الصوتية
   */
  canPlaySfx(key: UnoSfxKey, nowMs = Date.now()): boolean {
    if (this.sfxMuted) return false;
    const prev = this.lastPlayedAt.get(key) ?? 0;
    if (nowMs - prev < SFX_COOLDOWN_MS) return false;
    this.lastPlayedAt.set(key, nowMs);
    return true;
  }

  stopTimerTick(): void {
    if (this.activeTimerTickEl) {
      try {
        this.activeTimerTickEl.pause();
        this.activeTimerTickEl.currentTime = 0;
      } catch {
        // Ignore teardown errors
      }
      this.activeTimerTickEl = null;
    }
  }

  playTimerTick(): void {
    if (this.sfxMuted || !this.isBrowser()) return;
    if (this.activeTimerTickEl && !this.activeTimerTickEl.paused) return;
    if (!this.canPlaySfx('sfx_timer_tick')) return;

    this.preloadAll();
    const base = this.sfxElements.get('sfx_timer_tick');
    if (!base) {
      this.playSynthFallback('sfx_timer_tick');
      return;
    }
    try {
      const el = base.cloneNode() as HTMLAudioElement;
      el.volume = 0.36;
      el.onended = () => {
        if (this.activeTimerTickEl === el) this.activeTimerTickEl = null;
      };
      this.activeTimerTickEl = el;
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          if (this.activeTimerTickEl === el) this.activeTimerTickEl = null;
          this.playSynthFallback('sfx_timer_tick');
        });
      }
    } catch {
      this.activeTimerTickEl = null;
      this.playSynthFallback('sfx_timer_tick');
    }
  }

  /**
   * تشغيل نغمة الفوز مع إيقاف مؤقت لـ bgm_royal_loop.mp3 أثناءها
   */
  playVictory(): void {
    this.stopTimerTick();
    this.bgmPausedForVictory = true;
    if (this.bgmElement) {
      try {
        this.bgmElement.pause();
      } catch {
        // Ignore pause errors
      }
    }
    this.emit();

    if (!this.canPlaySfx('sfx_victory') || !this.isBrowser()) return;
    this.preloadAll();
    const base = this.sfxElements.get('sfx_victory');
    if (!base) {
      this.playSynthFallback('sfx_victory');
      return;
    }
    try {
      const el = base.cloneNode() as HTMLAudioElement;
      el.volume = 0.78;
      el.onended = () => {
        if (this.activeVictoryEl === el) this.activeVictoryEl = null;
      };
      this.activeVictoryEl = el;
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          if (this.activeVictoryEl === el) this.activeVictoryEl = null;
          this.playSynthFallback('sfx_victory');
        });
      }
    } catch {
      this.activeVictoryEl = null;
      this.playSynthFallback('sfx_victory');
    }
  }

  playSfx(key: UnoSfxKey): void {
    if (key === 'sfx_timer_tick') {
      this.playTimerTick();
      return;
    }
    if (key === 'sfx_victory') {
      this.playVictory();
      return;
    }
    if (!this.canPlaySfx(key)) return;
    if (!this.isBrowser()) return;

    this.preloadAll();
    const base = this.sfxElements.get(key);
    if (!base) {
      this.playSynthFallback(key);
      return;
    }

    try {
      const clone = base.cloneNode() as HTMLAudioElement;
      clone.volume = 0.72;
      const playPromise = clone.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          this.playSynthFallback(key);
        });
      }
    } catch {
      this.playSynthFallback(key);
    }
  }

  private applyBgmVolumeSmooth(): void {
    const bgm = this.bgmElement;
    if (!bgm || !this.isBrowser()) return;
    if (this.bgmFadeTimer !== null) {
      window.clearInterval(this.bgmFadeTimer);
      this.bgmFadeTimer = null;
    }
    const target = this.getTargetBgmVolume();
    const start = bgm.volume;
    const diff = target - start;
    if (Math.abs(diff) < 0.01) {
      bgm.volume = target;
      return;
    }
    let step = 0;
    const steps = 8;
    this.bgmFadeTimer = window.setInterval(() => {
      step += 1;
      if (!this.bgmElement) {
        if (this.bgmFadeTimer !== null) {
          window.clearInterval(this.bgmFadeTimer);
          this.bgmFadeTimer = null;
        }
        return;
      }
      const next = start + (diff * step) / steps;
      this.bgmElement.volume = Math.max(0, Math.min(1, next));
      if (step >= steps && this.bgmFadeTimer !== null) {
        window.clearInterval(this.bgmFadeTimer);
        this.bgmFadeTimer = null;
      }
    }, 30);
  }

  startBgm(): void {
    this.bgmPausedForVictory = false;
    if (!this.isBrowser()) {
      this.emit();
      return;
    }
    this.preloadAll();
    const bgm = this.bgmElement;
    if (!bgm) return;
    this.bgmPlaying = true;
    bgm.muted = this.bgmMuted;
    bgm.volume = this.getTargetBgmVolume();
    if (!this.bgmMuted) {
      const p = bgm.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Will unlock cleanly on next user pointer interaction
        });
      }
    }
    this.emit();
  }

  stopBgm(): void {
    this.stopTimerTick();
    if (this.activeVictoryEl) {
      try {
        this.activeVictoryEl.pause();
        this.activeVictoryEl.currentTime = 0;
      } catch {
        // Ignore teardown errors
      }
      this.activeVictoryEl = null;
    }
    if (this.bgmFadeTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmFadeTimer);
      this.bgmFadeTimer = null;
    }
    if (this.bgmElement) {
      try {
        this.bgmElement.pause();
        this.bgmElement.currentTime = 0;
      } catch {
        // Ignore teardown errors
      }
    }
    this.bgmPlaying = false;
    this.bgmPausedForVictory = false;
    this.emit();
  }

  setSfxMuted(muted: boolean): void {
    this.sfxMuted = muted;
    if (muted) {
      this.stopTimerTick();
    }
    savePrefs({ sfxMuted: this.sfxMuted, bgmMuted: this.bgmMuted });
    this.emit();
  }

  toggleSfxMute(): void {
    this.setSfxMuted(!this.sfxMuted);
  }

  setBgmMuted(muted: boolean): void {
    this.bgmMuted = muted;
    savePrefs({ sfxMuted: this.sfxMuted, bgmMuted: this.bgmMuted });
    if (this.bgmElement) {
      this.bgmElement.muted = muted;
      if (muted) {
        this.bgmElement.pause();
      } else if (this.bgmPlaying && !this.bgmPausedForVictory) {
        this.bgmElement.volume = this.getTargetBgmVolume();
        void this.bgmElement.play().catch(() => {});
      }
    }
    this.emit();
  }

  toggleBgmMute(): void {
    this.setBgmMuted(!this.bgmMuted);
  }

  setMicMuted(muted: boolean): void {
    this.micMuted = muted;
    this.emit();
  }

  /**
   * ربط حالة التحدث في قناة Agora بحيث ينخفض مستوى BGM تلقائياً (Auto-Ducking)
   * عندما يتحدث أي لاعب في الغرفة الصوتية، ويعود لمستواه الطبيعي فور توقف الكلام.
   */
  setAgoraSpeaking(hasActiveSpeaker: boolean): void {
    if (this.agoraSpeaking === hasActiveSpeaker) return;
    this.agoraSpeaking = hasActiveSpeaker;
    this.applyBgmVolumeSmooth();
    this.emit();
  }
}

export const unoAudioManager = new UnoAudioManager();
