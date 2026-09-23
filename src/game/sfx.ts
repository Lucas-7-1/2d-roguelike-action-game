/* Enhanced WebAudio Synthesizer — Punchier sounds & heavy bass feedback */

const MAX_VOICES = 30;
const BGM_LEVEL = 1;
const BGM_LOOKAHEAD_MS = 25;
const BGM_SCHEDULE_AHEAD = 0.1;

type BgmIntensity = 'normal' | 'boss' | 'clear';
type SustainedBgmIntensity = Exclude<BgmIntensity, 'clear'>;

class SFX {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  muted = false;

  /* --- voice budget & throttling --- */
  private voices = 0;
  private cooldowns = new Map<string, number>();

  /* --- sequenced BGM (independent chain, never routed through master) --- */
  private bgmGain: GainNode | null = null;
  private bgmBass: OscillatorNode | null = null;
  private bgmBassGain: GainNode | null = null;
  private bgmBassFilter: BiquadFilterNode | null = null;
  private bgmTimer: ReturnType<typeof setTimeout> | null = null;
  private bgmNextNoteTime = 0;
  private bgmStep = 0;
  private bgmIntensity: SustainedBgmIntensity = 'normal';
  private bgmMuted = false;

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
    this.voices++;
    o.onended = () => {
      this.voices--;
      try {
        o.disconnect();
        g.disconnect();
      } catch {
        /* ignore */
      }
    };
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  /** Skip `fn` when the same `key` fired less than `ms` ago (audio-clock based). */
  private throttled(key: string, ms: number, fn: () => void) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime * 1000;
    const last = this.cooldowns.get(key);
    if (last !== undefined && now - last < ms) return;
    this.cooldowns.set(key, now);
    fn();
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
    if (this.voices > MAX_VOICES) return;
    this.throttled('shoot', 50, () => {
      this.tone('square', 680, 140, 0.065, 0.04);
      this.tone('sawtooth', 1200, 280, 0.04, 0.02);
    });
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
    if (this.voices > MAX_VOICES) return;
    this.throttled(crit ? 'hit:crit' : 'hit', 50, () => {
      if (crit) {
        this.tone('triangle', 1100, 260, 0.11, 0.1);
        this.noise(0.08, 0.07, 3600, 2);
        this.tone('sine', 120, 40, 0.14, 0.12);
      } else {
        this.noise(0.05, 0.05, 2400, 1.4);
        this.tone('sine', 90, 35, 0.1, 0.08);
      }
    });
  }

  kill(combo: number) {
    this.throttled('kill', 50, () => {
      const f = 260 * Math.pow(2, Math.min(combo, 14) / 12);
      this.tone('triangle', f, f * 1.6, 0.09, 0.12);
      this.tone('square', f * 2, f * 3, 0.055, 0.06);
      this.tone('sine', 70, 30, 0.18, 0.14);
    });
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
    this.setBgmIntensity('normal');
    this.tone('square', 240, 242, 0.09, 0.05);
    this.tone('square', 360, 362, 0.11, 0.05, 0.08);
  }

  boss() {
    this.setBgmIntensity('boss');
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

  /* ---------- new one-shots ---------- */

  /** Talent node lit up — bright ascending arpeggio with a shimmering tail. */
  talentUnlock() {
    [659, 880, 1174, 1568].forEach((f, i) => this.tone('sine', f, f * 1.01, 0.16, 0.055, i * 0.055));
    this.tone('triangle', 1568, 2350, 0.3, 0.03, 0.22);
    this.noise(0.12, 0.02, 5200, 3, 0.22);
  }

  /** Wave cleared — short celebratory fanfare plus a four-kick fill. */
  waveComplete() {
    this.setBgmIntensity('clear');
    [523, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.14, 0.055, i * 0.07));
    this.tone('square', 1046, 1568, 0.12, 0.035, 0.21);
    this.tone('sine', 130, 65, 0.26, 0.07);
  }

  /** Level up / star chart opening — rising sweep cue. */
  levelUp() {
    this.tone('sine', 330, 1320, 0.34, 0.055);
    [440, 587, 740, 988].forEach((f, i) => this.tone('triangle', f, f * 1.01, 0.18, 0.045, 0.06 + i * 0.06));
    this.noise(0.3, 0.022, 3200, 1.6, 0.05);
  }

  /** Successful parry — hard metallic crack. */
  parry() {
    this.noise(0.06, 0.09, 4200, 6);
    this.tone('square', 2200, 900, 0.07, 0.05);
    this.tone('triangle', 1400, 2600, 0.1, 0.04, 0.01);
    this.tone('sine', 220, 70, 0.16, 0.06);
  }

  /* ---------- sequenced BGM (own gain chain, independent of SFX volume) ---------- */

  private scheduleKick(time: number, volume = 0.08) {
    if (!this.ctx || !this.bgmGain) return;
    const oscillator = this.ctx.createOscillator();
    const envelope = this.ctx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(60, time);
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.linearRampToValueAtTime(volume, time + 0.001);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.081);
    oscillator.connect(envelope);
    envelope.connect(this.bgmGain);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
    oscillator.start(time);
    oscillator.stop(time + 0.1);
  }

  private scheduleHiHat(time: number, volume = 0.03) {
    if (!this.ctx || !this.bgmGain || !this.noiseBuf) return;
    const source = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const envelope = this.ctx.createGain();
    source.buffer = this.noiseBuf;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(10000, time);
    filter.Q.setValueAtTime(1.2, time);
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.linearRampToValueAtTime(volume, time + 0.001);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.bgmGain);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      envelope.disconnect();
    };
    source.start(time);
    source.stop(time + 0.055);
  }

  private scheduleBass(time: number, beatDuration: number, active: boolean) {
    if (!this.bgmBass || !this.bgmBassGain) return;
    const root = this.bgmIntensity === 'boss' ? 65 : 55;
    const beatInBar = Math.floor(this.bgmStep / 2) % 4;
    const ratio = [1, 1, 1.5, 1][beatInBar];
    this.bgmBass.frequency.setValueAtTime(root * ratio, time);
    this.bgmBassGain.gain.setValueAtTime(0.01, time);
    if (active) {
      this.bgmBassGain.gain.linearRampToValueAtTime(0.06, time + 0.008);
      this.bgmBassGain.gain.exponentialRampToValueAtTime(0.01, time + beatDuration * 0.42);
    }
  }

  private scheduleBgm = () => {
    if (!this.ctx || !this.bgmGain) return;
    while (this.bgmNextNoteTime < this.ctx.currentTime + BGM_SCHEDULE_AHEAD) {
      const bpm = this.bgmIntensity === 'boss' ? 140 : 128;
      const beatDuration = 60 / bpm;
      const eighthDuration = beatDuration / 2;
      const onBeat = this.bgmStep % 2 === 0;

      if (onBeat) this.scheduleKick(this.bgmNextNoteTime);
      this.scheduleBass(this.bgmNextNoteTime, beatDuration, onBeat);
      if (this.bgmIntensity === 'boss') {
        this.scheduleHiHat(this.bgmNextNoteTime);
        this.scheduleHiHat(this.bgmNextNoteTime + eighthDuration / 2, 0.026);
      }

      this.bgmNextNoteTime += eighthDuration;
      this.bgmStep = (this.bgmStep + 1) % 8;
    }
    this.bgmTimer = setTimeout(this.scheduleBgm, BGM_LOOKAHEAD_MS);
  };

  /** Start the layered beat. Idempotent — repeat calls never stack. */
  startBgm() {
    this.unlock();
    if (!this.ctx) return;
    if (this.bgmGain) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }

    const t = this.ctx.currentTime;
    const out = this.ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(this.bgmMuted ? 0.0001 : BGM_LEVEL, t + 0.35);
    out.connect(this.ctx.destination);

    const bass = this.ctx.createOscillator();
    const bassGain = this.ctx.createGain();
    const bassFilter = this.ctx.createBiquadFilter();
    bass.type = 'triangle';
    bass.frequency.setValueAtTime(55, t);
    bassGain.gain.setValueAtTime(0.01, t);
    bassFilter.type = 'lowpass';
    bassFilter.frequency.setValueAtTime(220, t);
    bassFilter.Q.setValueAtTime(0.8, t);
    bass.connect(bassGain);
    bassGain.connect(bassFilter);
    bassFilter.connect(out);
    bass.start(t);

    this.bgmGain = out;
    this.bgmBass = bass;
    this.bgmBassGain = bassGain;
    this.bgmBassFilter = bassFilter;
    this.bgmStep = 0;
    this.bgmNextNoteTime = t + 0.05;
    this.scheduleBgm();
  }

  /** Fade out over half a second, then tear down every persistent BGM node. */
  stopBgm() {
    const out = this.bgmGain;
    const bass = this.bgmBass;
    const bassGain = this.bgmBassGain;
    const bassFilter = this.bgmBassFilter;
    if (this.bgmTimer !== null) clearTimeout(this.bgmTimer);
    this.bgmTimer = null;
    this.bgmGain = null;
    this.bgmBass = null;
    this.bgmBassGain = null;
    this.bgmBassFilter = null;
    this.bgmIntensity = 'normal';
    if (!this.ctx || !out) return;

    const t = this.ctx.currentTime;
    out.gain.cancelAndHoldAtTime(t);
    out.gain.linearRampToValueAtTime(0.0001, t + 0.5);
    if (!bass) {
      out.disconnect();
      return;
    }
    bass.onended = () => {
      bass.disconnect();
      bassGain?.disconnect();
      bassFilter?.disconnect();
      out.disconnect();
    };
    try {
      bass.stop(t + 0.52);
    } catch {
      bass.onended = null;
      bass.disconnect();
      bassGain?.disconnect();
      bassFilter?.disconnect();
      out.disconnect();
    }
  }

  /** Mute/unmute BGM only — SFX volume is untouched. */
  setBgmMuted(muted: boolean) {
    this.bgmMuted = muted;
    if (this.ctx && this.bgmGain) {
      const t = this.ctx.currentTime;
      this.bgmGain.gain.cancelAndHoldAtTime(t);
      this.bgmGain.gain.setTargetAtTime(muted ? 0.0001 : BGM_LEVEL, t, 0.08);
    }
  }

  /** Switch persistent layers, or fire a one-shot four-kick wave-clear fill. */
  setBgmIntensity(level: BgmIntensity) {
    if (level === 'clear') {
      if (!this.ctx || !this.bgmGain) return;
      const bpm = this.bgmIntensity === 'boss' ? 140 : 128;
      const spacing = 60 / bpm / 4;
      const start = this.ctx.currentTime + 0.01;
      for (let i = 0; i < 4; i++) this.scheduleKick(start + i * spacing, 0.075 + i * 0.005);
      return;
    }
    this.bgmIntensity = level;
  }
}

export const sfx = new SFX();

export function haptic(pattern: number | number[]) {
  try {
    if ('vibrate' in navigator) navigator.vibrate(pattern);
  } catch {}
}
