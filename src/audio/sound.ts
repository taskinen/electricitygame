/**
 * Sound, made with Web Audio: no audio files. The grid hums at twice the grid
 * frequency, as transformers do, and its pitch follows the frequency so that
 * a sagging grid can be heard. Browsers allow audio only after a tap or a key
 * press, so nothing is created before wake() is called from one.
 */

import type { Band, NewsTone } from '../sim/types';

/** How much the hum is detuned per hertz of deviation. Exaggerated to be audible. */
const DETUNE_PER_HZ = 0.1;
const HUM_HARMONICS = [1, 2, 3];
const HUM_WEIGHTS = [1, 0.45, 0.12];
const HUM_LEVEL: Record<Band, number> = { green: 0.03, yellow: 0.045, red: 0.06 };
const ALARM_EVERY = 1.3;
/** Seconds between hum updates; the audio clock smooths in between. */
const HUM_STEP = 0.08;

interface Hum {
  oscillators: OscillatorNode[];
  gain: GainNode;
}

class Sound {
  private enabled = true;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private hum: Hum | null = null;
  private nextAlarm = 0;
  private nextHum = 0;

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) this.stopGrid();
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  /** Call from a tap or key press so the browser allows audio. */
  wake(): void {
    if (!this.enabled || typeof AudioContext === 'undefined') return;
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.7;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
  }

  /** A switch or a slider was used. */
  click(): void {
    this.tone(1250, 0, 0.045, 'triangle', 0.08, 700);
  }

  news(tone: NewsTone): void {
    if (tone === 'good') {
      this.tone(660, 0, 0.14, 'sine', 0.1);
      this.tone(880, 0.12, 0.22, 'sine', 0.1);
    } else if (tone === 'warn') {
      this.tone(540, 0, 0.12, 'triangle', 0.1);
      this.tone(540, 0.17, 0.16, 'triangle', 0.1);
    } else if (tone === 'bad') {
      this.tone(440, 0, 0.16, 'sawtooth', 0.07);
      this.tone(311, 0.16, 0.3, 'sawtooth', 0.07);
    } else {
      this.tone(700, 0, 0.16, 'sine', 0.07);
    }
  }

  /** Keep the grid hum in step with the frequency. Call every frame while playing. */
  grid(freq: number, band: Band, running: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.enabled || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now < this.nextHum) return;
    this.nextHum = now + HUM_STEP;

    if (!this.hum) {
      if (!running) return;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const soften = ctx.createBiquadFilter();
      soften.type = 'lowpass';
      soften.frequency.value = 700;
      gain.connect(soften).connect(this.master);
      const oscillators = HUM_HARMONICS.map((_, i) => {
        const osc = ctx.createOscillator();
        const weight = ctx.createGain();
        weight.gain.value = HUM_WEIGHTS[i] ?? 0;
        osc.type = 'sine';
        osc.connect(weight).connect(gain);
        osc.start();
        return osc;
      });
      this.hum = { oscillators, gain };
    }

    const detune = Math.min(1.4, Math.max(0.6, 1 + (freq - 50) * DETUNE_PER_HZ));
    this.hum.oscillators.forEach((osc, i) => {
      osc.frequency.setTargetAtTime(100 * detune * (HUM_HARMONICS[i] ?? 1), now, 0.1);
    });
    this.hum.gain.gain.setTargetAtTime(running ? HUM_LEVEL[band] : 0, now, 0.2);

    if (running && band === 'red' && now >= this.nextAlarm) {
      this.nextAlarm = now + ALARM_EVERY;
      this.tone(880, 0, 0.13, 'square', 0.045);
      this.tone(660, 0.17, 0.2, 'square', 0.045);
    }
  }

  stopGrid(): void {
    if (!this.ctx || !this.hum) return;
    this.hum.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    this.nextHum = 0;
  }

  /** The level ended: a rising chord for stars, a falling one for a failure. */
  result(stars: number, failed: boolean): void {
    if (failed) {
      [392, 330, 262].forEach((f, i) => {
        this.tone(f, i * 0.22, 0.4, 'triangle', 0.1);
      });
      return;
    }
    const notes = [523, 659, 784, 1047].slice(0, Math.max(1, stars) + 1);
    notes.forEach((f, i) => {
      this.tone(f, i * 0.14, 0.5, 'triangle', 0.1);
    });
  }

  private tone(
    freq: number,
    delay: number,
    duration: number,
    type: OscillatorType,
    peak: number,
    slideTo?: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.enabled || ctx.state !== 'running') return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }
}

export const sound = new Sound();
