// Procedural acoustic & physics-inspired sound engine via Web Audio API (zero external 404 assets)

class GameSoundEngine {
  private ctx: AudioContext | null = null;
  private masterOut: AudioNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private unlockBound = false;

  constructor() {
    if (typeof window !== 'undefined') {
      this.bindGlobalUnlock();
    }
  }

  private bindGlobalUnlock() {
    if (this.unlockBound || typeof window === 'undefined') return;
    this.unlockBound = true;
    const handleGesture = () => {
      this.unlock();
    };
    window.addEventListener('pointerdown', handleGesture, { passive: true, capture: true });
    window.addEventListener('touchstart', handleGesture, { passive: true, capture: true });
    window.addEventListener('keydown', handleGesture, { passive: true, capture: true });
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (!muted) {
      this.unlock();
      this.playUiTap();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  unlock(): void {
    if (this.muted || typeof window === 'undefined') return;
    const ctx = this.getOrCreateContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.00001, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.01);
    } catch {
      // Ignore Web Audio priming constraints
    }
  }

  private getOrCreateContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      try {
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-14, this.ctx.currentTime);
        comp.knee.setValueAtTime(16, this.ctx.currentTime);
        comp.ratio.setValueAtTime(4, this.ctx.currentTime);
        comp.attack.setValueAtTime(0.003, this.ctx.currentTime);
        comp.release.setValueAtTime(0.16, this.ctx.currentTime);
        const masterGain = this.ctx.createGain();
        masterGain.gain.setValueAtTime(0.92, this.ctx.currentTime);
        comp.connect(masterGain);
        masterGain.connect(this.ctx.destination);
        this.masterOut = comp;
      } catch {
        this.masterOut = this.ctx.destination;
      }
    }
    return this.ctx;
  }

  private ensureContext(): { ctx: AudioContext; out: AudioNode } | null {
    if (this.muted || typeof window === 'undefined') return null;
    this.bindGlobalUnlock();
    const ctx = this.getOrCreateContext();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return { ctx, out: this.masterOut ?? ctx.destination };
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.65);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Warm pink-tinted noise gives richer acoustic transients than harsh white noise
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.6));
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.14,
    delaySec = 0,
    endFreq?: number,
    attackSec = 0.005
  ) {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freq), now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(28, endFreq), now + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(attackSec, durationSec * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + durationSec + 0.025);
  }

  private playPitchCurve(
    points: Array<{ t: number; freq: number }>,
    durationSec: number,
    type: OscillatorType,
    gainPeak: number,
    delaySec = 0,
    filterFreq?: number,
    filterQ = 2.0
  ) {
    const audio = this.ensureContext();
    if (!audio || points.length === 0) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime + delaySec;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(points[0].freq, now);
    for (let i = 1; i < points.length; i++) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(28, points[i].freq), now + points[i].t);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.02, durationSec * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    if (filterFreq) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(filterFreq, now);
      filter.Q.setValueAtTime(filterQ, now);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(out);
    osc.start(now);
    osc.stop(now + durationSec + 0.03);
  }

  private playNoiseSweep(
    durationSec: number,
    startFreq: number,
    endFreq: number,
    filterType: BiquadFilterType = 'bandpass',
    gainPeak = 0.1,
    delaySec = 0,
    q = 1.8
  ) {
    const audio = this.ensureContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime + delaySec;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(Math.max(40, startFreq), now);
    if (endFreq !== startFreq) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
    }
    filter.Q.setValueAtTime(q, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.015, durationSec * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(now);
    src.stop(now + durationSec + 0.03);
  }

  playUiTap() {
    this.playNoiseSweep(0.02, 1800, 1100, 'bandpass', 0.04, 0, 2.5);
    this.playTone(740, 0.04, 'sine', 0.065, 0, 520, 0.003);
  }

  playPieceSelect() {
    // Light felt-bottom wood pick-up tap
    this.playNoiseSweep(0.024, 1500, 950, 'bandpass', 0.065, 0, 2.4);
    this.playTone(480, 0.045, 'sine', 0.08, 0, 680, 0.004);
  }

  playTurnChime() {
    this.playTone(587.33, 0.13, 'sine', 0.085, 0);
    this.playTone(880, 0.22, 'sine', 0.09, 0.07);
    this.playTone(1174.66, 0.18, 'triangle', 0.045, 0.12);
  }

  playErrorBuzz() {
    this.playTone(165, 0.085, 'triangle', 0.1, 0, 118);
    this.playTone(138, 0.11, 'triangle', 0.09, 0.075, 92);
  }

  playChessMove() {
    // Weighted Staunton boxwood piece placed cleanly onto solid hardwood chessboard
    this.playNoiseSweep(0.016, 2100, 1150, 'bandpass', 0.13, 0, 1.8); // initial contact click
    this.playNoiseSweep(0.065, 420, 260, 'bandpass', 0.22, 0.002, 4.6); // wood block knock formant
    this.playTone(235, 0.068, 'sine', 0.22, 0, 94, 0.002); // solid core knock
    this.playTone(132, 0.105, 'triangle', 0.16, 0.004, 58, 0.003); // walnut table cavity resonance
  }

  playChessCapture() {
    // Crisp knock of removing captured piece followed by decisive placement thud on wood
    this.playNoiseSweep(0.025, 2400, 1400, 'bandpass', 0.14, 0, 2.2);
    this.playTone(420, 0.045, 'triangle', 0.13, 0, 195, 0.002);
    this.playNoiseSweep(0.075, 480, 240, 'bandpass', 0.25, 0.042, 4.8);
    this.playTone(255, 0.085, 'sine', 0.25, 0.04, 82, 0.002);
    this.playTone(138, 0.12, 'triangle', 0.18, 0.045, 56, 0.003);
  }

  playChessCheck() {
    this.playChessMove();
    this.playTone(659.25, 0.16, 'sine', 0.11, 0.055);
    this.playTone(987.77, 0.26, 'sine', 0.12, 0.115);
    this.playTone(1318.51, 0.22, 'triangle', 0.05, 0.13);
  }

  playDominoPlace() {
    // Heavy ivory/bakelite domino tile clack against emerald baize & wood table
    this.playNoiseSweep(0.022, 3100, 1600, 'bandpass', 0.18, 0, 2.6);
    this.playNoiseSweep(0.05, 860, 440, 'bandpass', 0.14, 0.004, 3.8);
    this.playTone(1080, 0.045, 'sine', 0.16, 0, 460, 0.002);
    this.playTone(240, 0.075, 'triangle', 0.14, 0.01, 95, 0.003);
  }

  playDominoDraw() {
    // Two ivory tiles gently sliding across wood/felt
    this.playNoiseSweep(0.045, 1900, 1200, 'bandpass', 0.1, 0, 2.0);
    this.playTone(680, 0.045, 'sine', 0.08, 0.008, 490);
  }

  playDiceRoll() {
    // Multi-bounce wooden cup rattle & ivory dice tumbling onto padded board
    const bounces = [
      { delay: 0, pitch: 440, f: 2200, amp: 0.12 },
      { delay: 0.068, pitch: 520, f: 2500, amp: 0.11 },
      { delay: 0.145, pitch: 390, f: 2000, amp: 0.12 },
      { delay: 0.23, pitch: 485, f: 2350, amp: 0.1 },
      { delay: 0.325, pitch: 350, f: 1850, amp: 0.1 },
    ];
    for (const b of bounces) {
      this.playNoiseSweep(0.026, b.f, b.f * 0.68, 'bandpass', b.amp, b.delay, 2.4);
      this.playTone(b.pitch, 0.036, 'triangle', b.amp * 0.85, b.delay, b.pitch * 0.64, 0.002);
    }
    // Crisp final double settle tap
    this.playNoiseSweep(0.045, 720, 380, 'lowpass', 0.15, 0.45, 1.4);
    this.playTone(290, 0.08, 'sine', 0.14, 0.45, 145, 0.002);
    this.playTone(240, 0.06, 'sine', 0.075, 0.525, 125, 0.002);
  }

  playPawnHop() {
    // Warm wooden board-game pawn tap
    this.playNoiseSweep(0.018, 1250, 720, 'bandpass', 0.075, 0, 2.5);
    this.playTone(430, 0.055, 'sine', 0.105, 0, 250, 0.002);
  }

  playCardSnap() {
    // Crisp linen playing card flick & slap on felt
    this.playNoiseSweep(0.052, 3400, 1700, 'bandpass', 0.15, 0, 1.5);
    this.playTone(620, 0.055, 'sine', 0.11, 0.01, 320, 0.003);
    this.playTone(185, 0.065, 'triangle', 0.09, 0.014, 92, 0.003);
  }

  playCardDraw() {
    this.playNoiseSweep(0.068, 3800, 2400, 'highpass', 0.095, 0, 1.3);
    this.playTone(490, 0.05, 'sine', 0.065, 0.01, 630);
  }

  playSpecialCard() {
    this.playCardSnap();
    this.playTone(587.33, 0.11, 'sine', 0.11, 0.055);
    this.playTone(880, 0.17, 'triangle', 0.11, 0.125);
  }

  playUnoShout() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this.playTone(f, 0.15, 'triangle', 0.12, idx * 0.055);
    });
  }

  playLadderBoost() {
    // Ascending tactile wooden ladder rung footsteps + warm uplift shimmer
    const rungs = [440, 523.25, 659.25, 783.99, 987.77];
    rungs.forEach((f, idx) => {
      const delay = idx * 0.085;
      this.playNoiseSweep(0.018, 1600 + idx * 180, 900, 'bandpass', 0.075, delay, 3.2);
      this.playTone(f, 0.13, 'triangle', 0.12, delay, f * 1.03, 0.003);
      this.playTone(f * 2, 0.1, 'sine', 0.04, delay + 0.01);
    });
  }

  playSnakeSlide() {
    // Realistic 3-stage Snake Swallow & Slide ("صوت حية عندما تبتلع قطع"):
    // 1) Sharp sibilant snake hiss + jaw snap
    this.playNoiseSweep(0.24, 5200, 2200, 'bandpass', 0.13, 0, 3.1);
    this.playTone(320, 0.075, 'triangle', 0.13, 0.01, 125, 0.003);

    // 2) Organic cartoon/arcade "Gulp!" swallowing resonance
    this.playPitchCurve(
      [
        { t: 0, freq: 185 },
        { t: 0.085, freq: 470 },
        { t: 0.18, freq: 138 },
      ],
      0.21,
      'sine',
      0.2,
      0.16,
      540,
      3.5
    );
    this.playPitchCurve(
      [
        { t: 0, freq: 240 },
        { t: 0.08, freq: 520 },
        { t: 0.17, freq: 165 },
      ],
      0.19,
      'triangle',
      0.09,
      0.17
    );

    // 3) Smooth spiraling descent down the snake's coils
    this.playTone(540, 0.46, 'sine', 0.115, 0.34, 125, 0.015);
    this.playNoiseSweep(0.42, 1800, 480, 'bandpass', 0.065, 0.34, 2.4);
  }

  playReactionPop() {
    this.playTone(540, 0.055, 'sine', 0.08, 0, 910);
  }

  playChatPing() {
    this.playTone(784, 0.09, 'sine', 0.07, 0);
    this.playTone(1046.5, 0.12, 'sine', 0.06, 0.055);
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, idx) => {
      const delay = idx * 0.1;
      const isLast = idx === notes.length - 1;
      this.playTone(f, isLast ? 0.48 : 0.22, 'triangle', 0.135, delay);
      this.playTone(f * 0.5, isLast ? 0.48 : 0.18, 'sine', 0.07, delay);
    });
  }

  playDefeat() {
    // Gentle, respectful descending chord for the runner-up
    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((f, idx) => {
      this.playTone(f, idx === notes.length - 1 ? 0.42 : 0.22, 'sine', 0.1, idx * 0.13);
    });
  }
}

export const gameSoundFx = new GameSoundEngine();
