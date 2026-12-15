// Procedural tactile sound effects via Web Audio API (Zero external 404 assets)

class GameSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.14,
    delaySec = 0,
    endFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  playChessMove() {
    this.playTone(220, 0.07, 'triangle', 0.16, 0, 115);
    this.playTone(440, 0.045, 'sine', 0.07, 0.018, 280);
  }

  playDominoPlace() {
    this.playTone(720, 0.05, 'triangle', 0.15, 0, 340);
    this.playTone(540, 0.06, 'sine', 0.11, 0.035, 210);
  }

  playDiceRoll() {
    for (let i = 0; i < 4; i++) {
      this.playTone(260 + i * 55, 0.055, 'square', 0.05, i * 0.065, 160);
    }
    this.playTone(420, 0.1, 'triangle', 0.12, 0.28, 260);
  }

  playCardSnap() {
    this.playTone(620, 0.06, 'sine', 0.13, 0, 360);
    this.playTone(880, 0.05, 'triangle', 0.06, 0.025, 520);
  }

  playLadderBoost() {
    [392, 493.88, 587.33, 783.99].forEach((f, idx) => {
      this.playTone(f, 0.11, 'triangle', 0.11, idx * 0.07);
    });
  }

  playSnakeSlide() {
    this.playTone(520, 0.32, 'sawtooth', 0.07, 0, 140);
  }

  playVictory() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this.playTone(f, 0.24, 'triangle', 0.14, idx * 0.11);
    });
  }
}

export const gameSoundFx = new GameSoundEngine();
