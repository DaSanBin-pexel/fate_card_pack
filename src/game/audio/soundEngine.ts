import type { Rarity } from '../core/types';

/**
 * 轻量 Web Audio API 8-bit 合成电子音效（零音频文件依赖）
 */
class RetroSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  setEnabled(val: boolean): void {
    this.enabled = val;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private beep(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'square',
    volume = 0.06,
    delaySec = 0,
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec);
  }

  playClick(): void {
    this.beep(520, 0.05, 'square', 0.04);
  }

  playSuccess(): void {
    this.beep(523, 0.07, 'square', 0.05, 0);
    this.beep(659, 0.09, 'square', 0.05, 0.06);
  }

  playError(): void {
    this.beep(220, 0.1, 'sawtooth', 0.05, 0);
    this.beep(165, 0.14, 'sawtooth', 0.05, 0.09);
  }

  playNewYear(): void {
    this.beep(440, 0.06, 'triangle', 0.06, 0);
    this.beep(554, 0.06, 'triangle', 0.06, 0.06);
    this.beep(659, 0.11, 'triangle', 0.06, 0.12);
  }

  playPackTear(): void {
    this.beep(320, 0.05, 'sawtooth', 0.05, 0);
    this.beep(480, 0.06, 'sawtooth', 0.05, 0.05);
    this.beep(720, 0.09, 'square', 0.06, 0.1);
  }

  playCardFlip(rarity: Rarity): void {
    const baseFreq: Record<Rarity, number> = {
      N: 440,
      R: 523,
      SR: 659,
      SSR: 784,
      UR: 988,
    };
    const f = baseFreq[rarity];
    this.beep(f, 0.09, 'square', 0.055, 0);
    if (rarity === 'SSR' || rarity === 'UR') {
      this.beep(f * 1.25, 0.12, 'triangle', 0.065, 0.08);
      this.beep(f * 1.5, 0.18, 'triangle', 0.07, 0.16);
    }
  }

  playDiceRoll(): void {
    this.beep(380, 0.04, 'square', 0.045, 0);
    this.beep(460, 0.04, 'square', 0.045, 0.05);
    this.beep(580, 0.05, 'square', 0.045, 0.1);
    this.beep(740, 0.11, 'triangle', 0.06, 0.16);
  }

  playShieldSave(): void {
    this.beep(660, 0.08, 'triangle', 0.06, 0);
    this.beep(880, 0.1, 'triangle', 0.06, 0.08);
    this.beep(1174, 0.18, 'sine', 0.07, 0.17);
  }

  playDeath(): void {
    this.beep(311, 0.14, 'sawtooth', 0.06, 0);
    this.beep(277, 0.14, 'sawtooth', 0.06, 0.15);
    this.beep(233, 0.28, 'sawtooth', 0.06, 0.3);
  }
}

export const soundEngine = new RetroSoundEngine();
