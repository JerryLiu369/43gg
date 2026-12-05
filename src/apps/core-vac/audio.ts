/** Everything audible is synthesised on the spot: no samples, nothing to download. */
import { KIND, KIND_GAS, KIND_LIQUID, M } from './sim/materials.ts';
import type { GameEvent } from './game/types.ts';

interface Loop {
  gain: GainNode;
  filter: BiquadFilterNode;
  source: AudioBufferSourceNode;
}

const SCALE = [0, 3, 5, 7, 10, 12, 15];

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private sfx: GainNode | null = null;
  private music: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private suck: Loop | null = null;
  private spray: Loop | null = null;
  private jet: Loop | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextNote = 0;
  private beat = 0;
  private root = 45;
  private bpm = 96;
  private playing = false;
  private soundOn = true;
  private musicOn = true;
  /** 0 calm .. 1 under attack. */
  private heat = 0;
  private last = new Map<string, number>();

  /** Browsers only allow audio after a gesture; call this from one. `wake` is false while paused. */
  unlock(wake = true): void {
    if (this.ctx) {
      if (wake) this.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    let ctx: AudioContext;
    try {
      ctx = new Ctor();
    } catch {
      return;
    }
    this.ctx = ctx;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 8;
    limiter.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = this.soundOn ? 0.75 : 0;
    this.sfx.connect(limiter);
    this.music = ctx.createGain();
    this.music.gain.value = this.musicOn ? 0.34 : 0;
    this.music.connect(limiter);
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let seed = 22222;
    for (let i = 0; i < d.length; i++) {
      seed = (seed * 16807) % 2147483647;
      d[i] = (seed / 2147483647) * 2 - 1;
    }
    this.noise = buf;
    this.suck = this.makeLoop('bandpass', 700, 2.4);
    this.spray = this.makeLoop('lowpass', 1600, 0.8);
    this.jet = this.makeLoop('lowpass', 380, 1.1);
    this.timer = setInterval(() => this.schedule(), 90);
  }

  private makeLoop(type: BiquadFilterType, freq: number, q: number): Loop {
    const ctx = this.ctx!;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.sfx!);
    source.start(0, Math.random());
    return { source, filter, gain };
  }

  setSound(on: boolean): void {
    this.soundOn = on;
    if (this.ctx && this.sfx) this.sfx.gain.setTargetAtTime(on ? 0.75 : 0, this.ctx.currentTime, 0.03);
  }

  setMusic(on: boolean): void {
    this.musicOn = on;
    if (this.ctx && this.music) this.music.gain.setTargetAtTime(on ? 0.34 : 0, this.ctx.currentTime, 0.08);
  }

  setTheme(root: number, bpm: number): void {
    this.root = root;
    this.bpm = bpm;
    this.playing = true;
  }

  stopMusic(): void {
    this.playing = false;
  }

  /** Continuous backpack noises, updated once per frame. */
  frame(state: { sucking: boolean; spraying: boolean; jetting: boolean; mat: number; fill: number; heat: number }): void {
    const ctx = this.ctx;
    if (!ctx || !this.suck || !this.spray || !this.jet) return;
    const t = ctx.currentTime;
    this.heat += (state.heat - this.heat) * 0.03;
    this.suck.gain.gain.setTargetAtTime(state.sucking ? 0.2 : 0, t, 0.04);
    this.suck.filter.frequency.setTargetAtTime(480 + state.fill * 1300 + Math.sin(t * 31) * 90, t, 0.05);
    const kind = KIND[state.mat] ?? 0;
    const cutoff = state.mat === M.LAVA ? 520 : kind === KIND_LIQUID ? 1900 : kind === KIND_GAS ? 5200 : 3400;
    this.spray.gain.gain.setTargetAtTime(state.spraying ? (state.mat === M.LAVA ? 0.3 : 0.2) : 0, t, 0.025);
    this.spray.filter.frequency.setTargetAtTime(cutoff, t, 0.04);
    this.jet.gain.gain.setTargetAtTime(state.jetting ? 0.2 : 0, t, 0.05);
  }

  hush(): void {
    this.frame({ sucking: false, spraying: false, jetting: false, mat: 0, fill: 0, heat: 0 });
  }

  private ready(key: string, gap: number): boolean {
    if (!this.ctx || !this.soundOn) return false;
    const now = this.ctx.currentTime;
    if (now - (this.last.get(key) ?? -9) < gap) return false;
    this.last.set(key, now);
    return true;
  }

  private tone(freq: number, to: number, dur: number, vol: number, type: OscillatorType = 'square', delay = 0, out: GainNode | null = this.sfx): void {
    const ctx = this.ctx;
    if (!ctx || !out) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to !== freq) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private burst(dur: number, vol: number, type: BiquadFilterType, from: number, to: number, delay = 0, out: GainNode | null = this.sfx): void {
    const ctx = this.ctx;
    if (!ctx || !out) return;
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out);
    s.start(t, (t * 7.31) % 1);
    s.stop(t + dur + 0.02);
  }

  private boom(size: number): void {
    this.burst(0.34 + size * 0.016, Math.min(0.75, 0.25 + size * 0.025), 'lowpass', 1500, 60);
    this.tone(110, 32, 0.4 + size * 0.012, Math.min(0.5, 0.16 + size * 0.018), 'sine');
  }

  handle(e: GameEvent): void {
    switch (e.t) {
      case 'boom':
        if (this.ready('boom', 0.07)) this.boom(e.r);
        break;
      case 'hit':
        if (this.ready('hit', 0.07)) this.tone(260, 150, 0.05, 0.08);
        break;
      case 'kill':
        if (this.ready('kill', 0.05)) {
          this.burst(0.17, 0.3, 'bandpass', 1500, 260);
          this.tone(360, 70, 0.18, 0.16, 'triangle');
        }
        break;
      case 'hurt':
        if (this.ready('hurt', 0.22)) {
          this.tone(210, 70, 0.2, 0.22, 'sawtooth');
          this.burst(0.09, 0.2, 'highpass', 900, 500);
        }
        break;
      case 'coin':
        if (this.ready('coin', 0.065)) {
          this.tone(988, 988, 0.05, 0.07);
          this.tone(1319, 1319, 0.13, 0.07, 'square', 0.045);
        }
        break;
      case 'heal':
        if (this.ready('heal', 0.15)) [0, 4, 7, 12].forEach((n, i) => this.tone(hz(72 + n), hz(72 + n), 0.14, 0.1, 'triangle', i * 0.05));
        break;
      case 'full':
        if (this.ready('full', 0.5)) {
          this.tone(150, 130, 0.09, 0.12);
          this.tone(150, 120, 0.12, 0.12, 'square', 0.12);
        }
        break;
      case 'spark':
        if (this.ready('spark', 0.05)) {
          this.burst(0.05, 0.4, 'highpass', 4200, 2500);
          this.tone(1800, 500, 0.1, 0.08, 'sawtooth');
        }
        break;
      case 'jump':
        if (this.ready('jump', 0.12)) this.tone(240, 460, 0.09, 0.07, 'triangle');
        break;
      case 'spit':
        if (this.ready('spit', 0.1)) this.tone(190, 420, 0.12, 0.1, 'sine');
        break;
      case 'bomb':
        if (this.ready('bomb', 0.08)) this.boom(9);
        break;
      case 'sizzle':
        if (this.ready('sizzle', 0.11)) this.burst(0.2, 0.1 + 0.18 * e.strength, 'highpass', 3000, 6500);
        break;
      case 'discover':
        [0, 7, 12, 19].forEach((n, i) => this.tone(hz(74 + n), hz(74 + n), 0.22, 0.09, 'triangle', i * 0.07));
        break;
      case 'power':
        [0, 4, 7, 12, 16].forEach((n, i) => this.tone(hz(57 + n), hz(57 + n), 0.3, 0.1, 'sawtooth', i * 0.08));
        break;
      case 'supply':
        this.burst(0.9, 0.24, 'bandpass', 2600, 500);
        this.tone(520, 780, 0.16, 0.09, 'square');
        break;
      case 'exit':
        for (let i = 0; i < 9; i++) this.tone(90 + i * 34, 120 + i * 40, 0.1, 0.12, 'sawtooth', i * 0.07);
        break;
      case 'dead':
        [12, 8, 5, 0].forEach((n, i) => this.tone(hz(52 + n), hz(51 + n), 0.34, 0.14, 'sawtooth', i * 0.2));
        break;
      case 'victory':
        [0, 4, 7, 12, 7, 12, 16].forEach((n, i) => this.tone(hz(60 + n), hz(60 + n), 0.28, 0.13, 'square', i * 0.13));
        break;
      case 'boss':
        if (e.s === 'roar' || e.s === 'phase' || e.s === 'die') {
          this.tone(130, 45, 1.2, 0.4, 'sawtooth');
          this.burst(1.1, 0.34, 'lowpass', 800, 90);
        } else if (e.s === 'charge') this.tone(70, 260, 0.75, 0.24, 'sawtooth');
        else if (e.s === 'vomit') this.burst(0.7, 0.3, 'lowpass', 300, 900);
        else if (e.s === 'inhale') this.burst(1.6, 0.26, 'bandpass', 200, 1700);
        else if (e.s === 'stun') this.tone(520, 90, 0.45, 0.2, 'triangle');
        else if (e.s === 'gutboom') {
          this.boom(24);
          [0, 5, 12].forEach((n, i) => this.tone(hz(76 + n), hz(76 + n), 0.3, 0.1, 'square', 0.25 + i * 0.09));
        }
        break;
    }
  }

  ui(): void {
    if (this.ready('ui', 0.04)) this.tone(620, 880, 0.06, 0.07, 'square');
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || !this.music) return;
    if (!this.playing || !this.musicOn || ctx.state !== 'running') {
      this.nextNote = 0;
      return;
    }
    const step = 60 / this.bpm / 4;
    if (this.nextNote < ctx.currentTime) this.nextNote = ctx.currentTime + 0.05;
    while (this.nextNote < ctx.currentTime + 0.24) {
      const delay = this.nextNote - ctx.currentTime;
      const s = this.beat % 16;
      const bar = Math.floor(this.beat / 16) % 4;
      const shift = [0, 0, -4, -2][bar]!;
      const root = this.root + shift;
      if (s === 0 || s === 6 || s === 10) this.tone(hz(root - 12), hz(root - 12), step * 3, 0.3, 'triangle', delay, this.music);
      if (s % 2 === 0 && (this.beat * 7 + bar * 3) % 11 < 6 + this.heat * 3) {
        const n = root + 12 + SCALE[(this.beat * 5 + bar * 2 + (s >> 2)) % SCALE.length]!;
        this.tone(hz(n), hz(n), step * 1.5, 0.075, 'square', delay, this.music);
      }
      if (s === 0 && bar % 2 === 0) {
        for (const n of [0, 7, 15]) this.tone(hz(root + n), hz(root + n), step * 30, 0.045, 'sine', delay, this.music);
      }
      if (this.heat > 0.25) {
        if (s % 4 === 0) this.tone(130, 40, 0.13, 0.42 * this.heat, 'sine', delay, this.music);
        if (s % 4 === 2) this.burst(0.05, 0.16 * this.heat, 'highpass', 6000, 5000, delay, this.music);
        if (s === 4 || s === 12) this.burst(0.12, 0.22 * this.heat, 'bandpass', 1900, 900, delay, this.music);
      }
      this.beat++;
      this.nextNote += step;
    }
  }

  suspend(): void {
    if (this.ctx?.state === 'running') void this.ctx.suspend();
  }

  resume(): void {
    if (this.ctx?.state === 'suspended') void this.ctx.resume();
  }

  dispose(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    for (const l of [this.suck, this.spray, this.jet]) {
      try {
        l?.source.stop();
      } catch {
        // Already stopped.
      }
    }
    this.suck = this.spray = this.jet = null;
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close();
    this.ctx = null;
    this.sfx = this.music = null;
  }
}
