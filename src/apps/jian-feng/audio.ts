type AudioScene = 'silent' | 'title' | 'play' | 'boss';

const ROOTS: Record<number, number> = {
  0: 293.66, // D4
  1: 329.63, // E4
  2: 261.63, // C4
  3: 220.0, // A3
};

function midiToFreq(root: number, degree: number): number {
  const scale = [0, 2, 4, 7, 9];
  const octave = Math.floor(degree / scale.length);
  const idx = ((degree % scale.length) + scale.length) % scale.length;
  return root * Math.pow(2, octave + scale[idx] / 12);
}

const PHRASES: Array<Array<number | null>> = [
  [0, null, 2, null, 3, null, 2, null, 4, null, 3, 2, null, 1, null, null],
  [null, 2, null, 3, 4, null, 3, null, null, 5, 4, null, 3, null, 2, null],
  [4, null, 3, null, 2, 3, null, 1, 0, null, 2, null, 3, 4, null, null],
  [0, 1, 2, null, 4, null, 2, 3, null, 5, null, 4, 3, null, 1, null],
];

export class JianFengAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private scene: AudioScene = 'silent';
  private muted = false;
  private paused = false;
  private nextNoteAt = 0;
  private step = 0;
  private palette = 0;
  private phraseSeed = 0;
  private noiseBuffer: AudioBuffer | null = null;

  get isReady(): boolean {
    return this.ctx !== null;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      const target = muted ? 0 : 0.5;
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
    }
  }

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
      return;
    }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.5;
      master.connect(ctx.destination);
      const musicGain = ctx.createGain();
      musicGain.gain.value = 0.5;
      musicGain.connect(master);
      const windGain = ctx.createGain();
      windGain.gain.value = 0.16;
      windGain.connect(master);
      this.ctx = ctx;
      this.master = master;
      this.musicGain = musicGain;
      this.windGain = windGain;
      this.startAmbient(ctx, windGain);
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }
      this.nextNoteAt = ctx.currentTime + 0.6;
    } catch {
      this.ctx = null;
    }
  }

  private startAmbient(ctx: AudioContext, windGain: GainNode): void {
    try {
      const length = Math.floor(ctx.sampleRate * 2.4);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        last = last * 0.94 + white * 0.06;
        data[i] = white * 0.55 + last * 2.6;
      }
      this.noiseBuffer = buffer;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 430;
      filter.Q.value = 0.65;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.085;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 150;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      const gainLfo = ctx.createOscillator();
      gainLfo.frequency.value = 0.13;
      const gainLfoDepth = ctx.createGain();
      gainLfoDepth.gain.value = 0.035;
      gainLfo.connect(gainLfoDepth);
      gainLfoDepth.connect(windGain.gain);
      source.connect(filter);
      filter.connect(windGain);
      source.start();
      lfo.start();
      gainLfo.start();
    } catch {
      // 环境声失败不影响玩法
    }
  }

  setScene(scene: AudioScene, palette = 0): void {
    if (this.scene !== scene || this.palette !== palette) {
      this.scene = scene;
      this.palette = palette;
      if (this.ctx) {
        this.step = 0;
        this.nextNoteAt = this.ctx.currentTime + 0.15;
        this.phraseSeed += 1;
      }
    }
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (this.ctx && this.musicGain && this.windGain) {
      const t = this.ctx.currentTime;
      this.musicGain.gain.setTargetAtTime(paused ? 0.08 : 0.5, t, 0.08);
      this.windGain.gain.setTargetAtTime(paused ? 0.06 : 0.16, t, 0.1);
    }
  }

  frame(): void {
    const ctx = this.ctx;
    if (!ctx || this.scene === 'silent' || this.paused) return;
    if (ctx.state !== 'running') return;
    const tempo = this.scene === 'title' ? 0.62 : this.scene === 'boss' ? 0.33 : 0.42;
    if (this.nextNoteAt < ctx.currentTime - 0.5) this.nextNoteAt = ctx.currentTime + 0.05;
    let guard = 0;
    while (this.nextNoteAt < ctx.currentTime + 0.18 && guard < 4) {
      guard += 1;
      this.scheduleStep(ctx, this.nextNoteAt, tempo);
      this.nextNoteAt += tempo;
      this.step += 1;
    }
  }

  private scheduleStep(ctx: AudioContext, when: number, tempo: number): void {
    const root = ROOTS[this.palette % 4] ?? ROOTS[0];
    const phrase = PHRASES[(Math.floor(this.step / 16) + this.phraseSeed) % PHRASES.length];
    const pos = this.step % 16;
    const deg = phrase[pos];
    if (deg !== null && deg !== undefined) {
      const freq = midiToFreq(root, deg + (this.scene === 'boss' ? 2 : 0));
      this.pluck(ctx, freq, when, this.scene === 'title' ? 0.1 : 0.085, tempo * 2.2);
      if (pos === 0 || pos === 8) {
        this.pluck(ctx, freq * 0.5, when + 0.012, 0.07, tempo * 3.6);
      }
    }
  }

  private pluck(ctx: AudioContext, freq: number, when: number, gain: number, decay: number): void {
    if (!this.musicGain) return;
    try {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const osc2 = ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.value = freq * 2.004;
      const g = ctx.createGain();
      const g2 = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(gain, when + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, when + decay);
      g2.gain.setValueAtTime(0.0001, when);
      g2.gain.exponentialRampToValueAtTime(gain * 0.24, when + 0.01);
      g2.gain.exponentialRampToValueAtTime(0.0001, when + decay * 0.55);
      osc.connect(g);
      osc2.connect(g2);
      g.connect(this.musicGain);
      g2.connect(this.musicGain);
      osc.start(when);
      osc2.start(when);
      osc.stop(when + decay + 0.05);
      osc2.stop(when + decay + 0.05);
    } catch {
      // 单个音符失败可忽略
    }
  }

  private tone(type: OscillatorType, freq: number, when: number, dur: number, gain: number, freqEnd?: number): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    try {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, when);
      if (freqEnd !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), when + dur);
      }
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(gain, when + Math.min(0.02, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(when);
      osc.stop(when + dur + 0.03);
    } catch {
      // 忽略音频调度错误
    }
  }

  private noise(when: number, dur: number, gain: number, filterFreq: number, q = 0.9, type: BiquadFilterType = 'bandpass'): void {
    const ctx = this.ctx;
    const master = this.master;
    const buffer = this.noiseBuffer;
    if (!ctx || !master || !buffer) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = filterFreq;
      filter.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(gain, when + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start(when, Math.random() * 0.5);
      src.stop(when + dur + 0.03);
    } catch {
      // 忽略
    }
  }

  sfx(name: string, arg = 0): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    switch (name) {
      case 'ui':
        this.tone('triangle', 540, t, 0.08, 0.07, 420);
        break;
      case 'start':
        this.pluck(ctx, 587.33, t, 0.16, 0.5);
        this.pluck(ctx, 880, t + 0.09, 0.12, 0.5);
        this.noise(t, 0.5, 0.06, 600, 0.7);
        break;
      case 'lane':
        this.noise(t, 0.35, 0.07, 880, 1.4);
        this.tone('sine', 740, t, 0.16, 0.045, 990);
        break;
      case 'clash-start':
        this.tone('square', 1040, t, 0.05, 0.022, 760);
        this.noise(t, 0.09, 0.045, 2600, 2);
        break;
      case 'break-win':
        this.noise(t, 0.12, 0.12, 3200, 1.2);
        this.tone('triangle', 660, t, 0.16, 0.09, 990);
        this.tone('sine', 1320, t + 0.04, 0.22, 0.05);
        break;
      case 'break-lose':
        this.tone('sawtooth', 170, t, 0.22, 0.09, 90);
        this.noise(t, 0.15, 0.08, 500, 0.8);
        break;
      case 'cut': {
        const big = arg > 0;
        this.noise(t, big ? 0.4 : 0.2, big ? 0.2 : 0.13, 2400, 0.9);
        this.tone('triangle', big ? 196 : 330, t, big ? 0.9 : 0.45, big ? 0.18 : 0.11, big ? 98 : 165);
        this.pluck(ctx, big ? 440 : 587.33, t + 0.06, big ? 0.18 : 0.13, big ? 1.0 : 0.6);
        this.pluck(ctx, big ? 659.25 : 880, t + 0.14, big ? 0.15 : 0.1, big ? 0.9 : 0.55);
        this.pluck(ctx, big ? 880 : 1174.66, t + 0.22, big ? 0.12 : 0.08, big ? 0.8 : 0.5);
        break;
      }
      case 'hurt':
        this.tone('sawtooth', 130, t, 0.32, 0.11, 60);
        this.noise(t, 0.25, 0.1, 360, 0.7);
        break;
      case 'respawn':
        this.pluck(ctx, 440, t, 0.1, 0.45);
        this.pluck(ctx, 587.33, t + 0.08, 0.1, 0.45);
        break;
      case 'overheat':
        this.noise(t, 0.3, 0.07, 3600, 1.4);
        this.tone('square', 240, t, 0.12, 0.03, 200);
        break;
      case 'falcon-dive':
        this.tone('sawtooth', 760, t, 0.38, 0.06, 260);
        this.noise(t, 0.35, 0.05, 1400, 1.1);
        break;
      case 'falcon-exhaust':
        this.tone('sine', 300, t, 0.28, 0.05, 150);
        break;
      case 'blade-warn':
        this.tone('sine', 980, t, 0.08, 0.035, 1180);
        this.tone('sine', 980, t + 0.14, 0.08, 0.035, 1180);
        break;
      case 'blade-fire':
        this.noise(t, 0.26, 0.09, 1900, 1.3);
        this.tone('triangle', 520, t, 0.2, 0.05, 220);
        break;
      case 'boss-phase':
        this.tone('triangle', 110, t, 1.1, 0.2, 73.4);
        this.noise(t, 0.8, 0.11, 700, 0.6);
        this.pluck(ctx, 220, t + 0.05, 0.16, 1.4);
        this.pluck(ctx, 329.63, t + 0.22, 0.12, 1.2);
        break;
      case 'vortex':
        this.noise(t, 0.9, 0.07, 300, 0.5);
        this.tone('sine', 180, t, 0.9, 0.05, 320);
        break;
      case 'upgrade':
        this.pluck(ctx, 440, t, 0.14, 0.7);
        this.pluck(ctx, 587.33, t + 0.09, 0.14, 0.7);
        this.pluck(ctx, 739.99, t + 0.18, 0.14, 0.8);
        break;
      case 'victory': {
        const notes = [293.66, 369.99, 440, 587.33, 739.99, 880];
        notes.forEach((f, i) => {
          this.pluck(ctx, f, t + i * 0.12, 0.18, 1.3);
          this.pluck(ctx, f * 0.5, t + i * 0.12, 0.1, 1.6);
        });
        this.noise(t, 1.2, 0.06, 700, 0.6);
        break;
      }
      case 'defeat': {
        const notes = [440, 369.99, 329.63, 220];
        notes.forEach((f, i) => {
          this.pluck(ctx, f, t + i * 0.22, 0.16, 1.4);
        });
        this.tone('triangle', 146.83, t + 0.5, 1.4, 0.1, 98);
        break;
      }
      default:
        break;
    }
  }

  dispose(): void {
    const ctx = this.ctx;
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.windGain = null;
    this.noiseBuffer = null;
    this.scene = 'silent';
    if (ctx) {
      try {
        void ctx.close().catch(() => undefined);
      } catch {
        // 已关闭
      }
    }
  }
}
