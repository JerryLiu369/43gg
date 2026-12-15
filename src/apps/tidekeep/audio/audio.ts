import type { TimeOfDay } from '../core/levels.ts';
import type { GameEvent, Session, Tool } from '../core/session.ts';

type Ctx = AudioContext;

const PENTA = [0, 2, 4, 7, 9];
const CHORDS: number[][] = [
  [0, 4, 7, 11],
  [-3, 0, 4, 7],
  [5, 9, 12, 16],
  [2, 5, 9, 12],
];

/**
 * 合成音效：海浪、挖沙、堆沙、拍沙、塔倒，外加一层很轻的环境音乐。
 * 只在玩家第一次按下时创建 AudioContext；静音后画面信息不受影响。
 */
export class TideAudio {
  muted = false;
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private sfx: GainNode | null = null;
  private music: GainNode | null = null;
  private echo: DelayNode | null = null;
  private white: AudioBuffer | null = null;
  private brown: AudioBuffer | null = null;
  private surfGain: GainNode | null = null;
  private surfFilter: BiquadFilterNode | null = null;
  private surfSrc: AudioBufferSourceNode | null = null;
  private time: TimeOfDay = 'afternoon';
  private grainT = 0;
  private musicT = 0;
  private chordIdx = 0;
  private gullT = 6;
  private surfLevel = 0;
  private lastTide = 0;

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3;
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(comp);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.9;
    this.sfx.connect(this.master);
    this.music = ctx.createGain();
    this.music.gain.value = 0.16;
    this.music.connect(this.master);
    // 音乐的空间感：反馈延迟
    this.echo = ctx.createDelay(1.5);
    this.echo.delayTime.value = 0.42;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2200;
    this.echo.connect(lp);
    lp.connect(fb);
    fb.connect(this.echo);
    lp.connect(this.music);

    const len = ctx.sampleRate * 2;
    this.white = ctx.createBuffer(1, len, ctx.sampleRate);
    this.brown = ctx.createBuffer(1, len, ctx.sampleRate);
    const w = this.white.getChannelData(0);
    const b = this.brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const r = Math.random() * 2 - 1;
      w[i] = r;
      last = (last + 0.02 * r) / 1.02;
      b[i] = last * 3.5;
    }
    // 持续的海声底噪
    const src = ctx.createBufferSource();
    src.buffer = this.brown;
    src.loop = true;
    this.surfFilter = ctx.createBiquadFilter();
    this.surfFilter.type = 'lowpass';
    this.surfFilter.frequency.value = 500;
    this.surfGain = ctx.createGain();
    this.surfGain.gain.value = 0.0;
    src.connect(this.surfFilter);
    this.surfFilter.connect(this.surfGain);
    this.surfGain.connect(this.sfx);
    src.start();
    this.surfSrc = src;
  }

  setDay(t: TimeOfDay) {
    this.time = t;
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }

  private noise(
    dur: number,
    gain: number,
    type: BiquadFilterType,
    freq: number,
    opts: { q?: number; attack?: number; freqTo?: number; dest?: AudioNode; buffer?: AudioBuffer; when?: number; rate?: number } = {},
  ) {
    const ctx = this.ctx;
    if (!ctx || !this.sfx) return;
    const t = ctx.currentTime + (opts.when ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = opts.buffer ?? this.white;
    src.playbackRate.value = opts.rate ?? 1;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (opts.freqTo) f.frequency.exponentialRampToValueAtTime(opts.freqTo, t + dur);
    f.Q.value = opts.q ?? 0.8;
    const g = ctx.createGain();
    const a = opts.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    src.connect(f);
    f.connect(g);
    g.connect(opts.dest ?? this.sfx);
    src.start(t, Math.random() * 1.5);
    src.stop(t + a + dur + 0.05);
  }

  private tone(freq: number, dur: number, gain: number, type: OscillatorType = 'sine', opts: { to?: number; when?: number; dest?: AudioNode } = {}) {
    const ctx = this.ctx;
    if (!ctx || !this.sfx) return;
    const t = ctx.currentTime + (opts.when ?? 0);
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(opts.dest ?? this.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** 拨弦音：给音乐和提示用 */
  private pluck(midi: number, gain: number, when = 0, dest?: AudioNode) {
    const ctx = this.ctx;
    if (!ctx || !this.music) return;
    const f = 440 * 2 ** ((midi - 69) / 12);
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o.type = 'triangle';
    o2.type = 'sine';
    o.frequency.value = f;
    o2.frequency.value = f * 2.005;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    const g2 = ctx.createGain();
    g2.gain.value = 0.25;
    o.connect(g);
    o2.connect(g2);
    g2.connect(g);
    g.connect(dest ?? this.music);
    if (this.echo && !dest) g.connect(this.echo);
    o.start(t);
    o2.start(t);
    o.stop(t + 2);
    o2.stop(t + 2);
  }

  update(s: Session, dt: number, tool: Tool | null) {
    const ctx = this.ctx;
    if (!ctx || dt <= 0) return;
    // 海声随潮位和浪的活跃度变化
    let active = 0;
    for (const w of s.waves) {
      const d = s.tt - w.t0;
      if (d > -2 && d < 6) active = Math.max(active, w.amp * (1 - Math.abs(d - 2) / 4));
    }
    const target = 0.05 + active * 2.2 + s.progress * 0.05;
    this.surfLevel += (target - this.surfLevel) * Math.min(1, dt * 2);
    if (this.surfGain) this.surfGain.gain.setTargetAtTime(this.surfLevel, ctx.currentTime, 0.1);
    if (this.surfFilter) this.surfFilter.frequency.setTargetAtTime(380 + active * 5000, ctx.currentTime, 0.2);

    // 工具的沙粒声
    if (tool && s.brush.active && s.phase === 'play') {
      this.grainT -= dt;
      if (this.grainT <= 0) {
        const wet = s.bucket.m;
        if (tool === 'dig') {
          this.grainT = 0.055 + Math.random() * 0.03;
          this.noise(0.035, 0.18, 'bandpass', 1400 + Math.random() * 1500 - wet * 700, { q: 1.4 });
          if (Math.random() < 0.4) this.noise(0.06, 0.12, 'lowpass', 300 + wet * 200, { q: 0.7 });
        } else if (tool === 'pile') {
          this.grainT = 0.04 + Math.random() * 0.03;
          if (s.bucket.vol > 0) this.noise(0.06, 0.09, 'highpass', 2200 + Math.random() * 1500, { q: 0.5 });
        } else {
          this.grainT = 0.16;
          this.tone(140 + Math.random() * 30, 0.08, 0.2, 'sine', { to: 70 });
          this.noise(0.03, 0.12, 'lowpass', 900, { q: 0.6 });
        }
      }
    }

    // 环境音乐：和弦缓慢流转，潮越高越密
    this.musicT -= dt;
    if (this.musicT <= 0 && s.phase !== 'done') {
      const density = 0.35 + s.progress * 0.5;
      this.musicT = (1.1 + Math.random() * 1.4) / density;
      if (Math.random() < 0.25) this.chordIdx = (this.chordIdx + 1) % CHORDS.length;
      const base = this.time === 'night' ? 57 : this.time === 'dusk' ? 59 : 62;
      const chord = CHORDS[this.chordIdx];
      const n = base + chord[Math.floor(Math.random() * chord.length)] + (Math.random() < 0.3 ? 12 : 0);
      this.pluck(n, 0.12 + Math.random() * 0.06);
      if (Math.random() < 0.3) this.pluck(base - 12 + chord[0], 0.09, 0.02);
    }
    // 海鸥
    if (this.time !== 'night') {
      this.gullT -= dt;
      if (this.gullT <= 0) {
        this.gullT = 9 + Math.random() * 14;
        const f = 1400 + Math.random() * 500;
        for (let k = 0; k < 2 + Math.floor(Math.random() * 2); k++) {
          this.tone(f, 0.22, 0.025, 'sawtooth', { to: f * 0.62, when: k * 0.28 });
        }
      }
    }
    this.lastTide = s.tide;
  }

  event(e: GameEvent) {
    if (!this.ctx) return;
    switch (e.type) {
      case 'break': {
        const a = e.wave.amp;
        const g = Math.min(0.7, a * 4.5);
        // 浪碎：先轰后嘶
        this.noise(1.2 + a * 8, g, 'bandpass', 1300, { q: 0.6, attack: 0.12, freqTo: 380, buffer: this.white ?? undefined });
        this.noise(2.0 + a * 6, g * 0.45, 'highpass', 3800, { q: 0.4, attack: 0.5, when: 0.4 });
        if (a > 0.13) this.noise(1.5, g * 0.8, 'lowpass', 220, { attack: 0.05, buffer: this.brown ?? undefined });
        break;
      }
      case 'warn': {
        // 大浪将至：低沉的涌动
        this.noise(3.2, 0.35, 'lowpass', 90, { attack: 2.2, freqTo: 260, buffer: this.brown ?? undefined });
        this.tone(55, 3.4, 0.08, 'sine', { to: 70 });
        break;
      }
      case 'splash':
        this.noise(0.25 + e.power * 0.3, Math.min(0.5, 0.12 + e.power * 0.25), 'bandpass', 2400 + Math.random() * 1600, { q: 0.9, attack: 0.01 });
        break;
      case 'crack':
        for (let k = 0; k < 5; k++) this.noise(0.05, 0.12, 'bandpass', 900 + Math.random() * 900, { q: 2, when: k * 0.05 });
        break;
      case 'fall':
        this.tone(95, 0.6, 0.5, 'sine', { to: 38 });
        this.noise(1.4, 0.4, 'lowpass', 1600, { attack: 0.02, freqTo: 300 });
        for (let k = 0; k < 10; k++) this.noise(0.07, 0.1, 'bandpass', 700 + Math.random() * 1200, { q: 1.5, when: 0.1 + k * 0.07 });
        break;
      case 'tutorial':
        this.pluck(74, 0.2, 0, this.sfx ?? undefined);
        this.pluck(81, 0.18, 0.12, this.sfx ?? undefined);
        break;
      case 'seep':
        this.tone(320, 0.5, 0.05, 'sine', { to: 260 });
        this.tone(330, 0.5, 0.04, 'sine', { to: 255, when: 0.25 });
        break;
      case 'turn':
        [62, 66, 69, 74].forEach((n, k) => this.pluck(n, 0.2, k * 0.14, this.sfx ?? undefined));
        break;
      case 'end':
        if (e.result.survived) [69, 74, 78, 81, 86].forEach((n, k) => this.pluck(n, 0.2, k * 0.1, this.sfx ?? undefined));
        else [69, 65, 62].forEach((n, k) => this.pluck(n, 0.2, k * 0.22, this.sfx ?? undefined));
        break;
      case 'bucket':
        if (e.state === 'full') this.tone(520, 0.12, 0.06, 'triangle', { to: 640 });
        break;
    }
  }

  /** 界面按键的轻响 */
  click() {
    if (!this.ctx) return;
    this.tone(880, 0.07, 0.05, 'triangle');
  }

  dispose() {
    try {
      this.surfSrc?.stop();
    } catch {
      /* 已停 */
    }
    void this.ctx?.close();
    this.ctx = null;
  }

  pentatonic(i: number) {
    return PENTA[i % PENTA.length];
  }
}
