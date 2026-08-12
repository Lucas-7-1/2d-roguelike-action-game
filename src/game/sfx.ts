/* Enhanced WebAudio Synthesizer — Punchier sounds & heavy bass feedback */

class SFX {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem('neon-rogue-muted') === '1';
    } catch {
      /* ignore */
    }
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch {
        return;
      }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 0.5);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    try {
      localStorage.setItem('neon-rogue-muted', m ? '1' : '0');
    } catch {
      /* ignore */
    }
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.015);
    }
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(1, f0), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  private noise(dur: number, vol: number, freq: number, q = 1, delay = 0) {
    if (!this.ctx || !this.master || !this.noiseBuf || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(this.master);
    s.start(t);
    s.stop(t + dur + 0.03);
  }

  shoot() {
    this.tone('square', 680, 140, 0.065, 0.04);
    this.tone('sawtooth', 1200, 280, 0.04, 0.02);
  }

  slash(comboStep = 1) {
    const baseF = 350 + comboStep * 180;
    this.tone('sawtooth', baseF, baseF * 2.2, 0.09, 0.06);
    this.noise(0.08, 0.05, 1800, 1.2);
  }

  heavySlash() {
    this.tone('sawtooth', 220, 880, 0.18, 0.09);
    this.noise(0.16, 0.08, 1200, 0.8);
    this.tone('sine', 180, 45, 0.22, 0.12);
  }

  shotgun() {
    this.noise(0.15, 0.12, 600, 0.6);
    this.tone('sawtooth', 320, 60, 0.12, 0.08);
  }

  hit(crit = false) {
    if (crit) {
      this.tone('triangle', 1100, 260, 0.11, 0.08);
      this.noise(0.08, 0.06, 3600, 2);
    } else {
      this.noise(0.045, 0.038, 2400, 1.4);
    }
  }

  kill(combo: number) {
    const f = 260 * Math.pow(2, Math.min(combo, 14) / 12);
    this.tone('triangle', f, f * 1.6, 0.09, 0.065);
    this.tone('square', f * 2, f * 3, 0.055, 0.025);
  }

  streak() {
    [0, 0.06, 0.12].forEach((d, i) => this.tone('square', 540 * Math.pow(1.26, i), 780 * Math.pow(1.26, i), 0.08, 0.055, d));
  }

  dash() {
    this.noise(0.14, 0.06, 1500, 0.8);
    this.tone('sine', 320, 950, 0.12, 0.04);
  }

  perfect() {
    [880, 1108, 1318, 1760].forEach((f, i) => this.tone('sine', f, f * 1.01, 0.14, 0.06, i * 0.05));
    this.tone('triangle', 440, 880, 0.25, 0.05);
  }

  boom(big = false, mul = 1) {
    this.noise(big ? 0.55 : 0.28, (big ? 0.16 : 0.09) * mul, big ? 280 : 480, 0.65);
    this.tone('sine', big ? 140 : 180, 32, big ? 0.55 : 0.25, (big ? 0.15 : 0.09) * mul);
  }

  hurt() {
    this.tone('sawtooth', 190, 55, 0.25, 0.09);
    this.noise(0.2, 0.06, 600, 1);
  }

  execute() {
    this.tone('square', 950, 1500, 0.08, 0.06);
    this.tone('sine', 350, 90, 0.14, 0.04, 0.02);
  }

  hazard() {
    this.noise(0.14, 0.04, 220, 1.2);
    this.tone('square', 130, 85, 0.2, 0.035);
  }

  gem() {
    this.tone('sine', 1050, 1600, 0.05, 0.035);
  }

  heart() {
    [523, 659, 784].forEach((f, i) => this.tone('sine', f, f, 0.11, 0.05, i * 0.05));
  }

  wave() {
    this.tone('square', 240, 242, 0.09, 0.05);
    this.tone('square', 360, 362, 0.11, 0.05, 0.08);
  }

  boss() {
    [100, 110, 100, 90].forEach((f, i) => this.tone('sawtooth', f, f * 0.95, 0.35, 0.07, i * 0.2));
  }

  upgrade() {
    [392, 523, 659, 784].forEach((f, i) => this.tone('triangle', f, f, 0.13, 0.05, i * 0.065));
  }

  relic() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone('sine', f, f * 1.02, 0.2, 0.06, i * 0.06));
  }

  gameover() {
    [440, 349, 293, 220].forEach((f, i) => this.tone('sawtooth', f, f * 0.98, 0.34, 0.06, i * 0.24));
  }

  click() {
    this.tone('sine', 650, 950, 0.05, 0.04);
  }
}

export const sfx = new SFX();

export function haptic(pattern: number | number[]) {
  try {
    if ('vibrate' in navigator) navigator.vibrate(pattern);
  } catch {}
}
