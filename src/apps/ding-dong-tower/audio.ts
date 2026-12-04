/** 《叮咚大厦》的声音：全部用 WebAudio 现场合成，没有音频文件。电梯叮咚、开关门、小费、背景音乐。 */

import { clamp } from './core.ts';
import type { GameEvent } from './types.ts';

function midi(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

/** 三套和弦：白天明亮、傍晚温暖、深夜松弛 */
const PROGRESSIONS: ReadonlyArray<ReadonlyArray<ReadonlyArray<number>>> = [
  [
    [48, 55, 60, 64],
    [45, 52, 57, 60],
    [41, 48, 53, 57],
    [43, 50, 55, 59],
  ],
  [
    [41, 48, 52, 57],
    [40, 47, 52, 55],
    [38, 45, 50, 53],
    [43, 50, 53, 59],
  ],
  [
    [45, 52, 55, 60],
    [41, 48, 52, 57],
    [48, 55, 59, 64],
    [43, 50, 55, 59],
  ],
];

const ARP_PATTERN = [0, 2, 1, 3, 2, 3, 1, 2];

export class DingDongAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private muted = false;
  private musicOn = false;
  private nextAt = 0;
  private step = 0;
  private mood = 0;

  /** 必须在用户手势里调用：创建或恢复音频上下文 */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.9;
      master.connect(ctx.destination);
      const music = ctx.createGain();
      music.gain.value = 0.5;
      music.connect(master);
      this.ctx = ctx;
      this.master = master;
      this.musicBus = music;
      this.nextAt = ctx.currentTime + 0.12;
    } catch {
      this.ctx = null;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.03);
    }
  }

  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }

  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  dispose(): void {
    const ctx = this.ctx;
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.musicOn = false;
    if (ctx) void ctx.close().catch(() => undefined);
  }

  /** 0 = 清晨，1 = 深夜 */
  setMood(u: number): void {
    this.mood = clamp(u, 0, 1);
  }

  startMusic(): void {
    if (this.musicOn) return;
    this.musicOn = true;
    this.step = 0;
    if (this.ctx) this.nextAt = this.ctx.currentTime + 0.1;
  }

  stopMusic(): void {
    this.musicOn = false;
  }

  /** 每帧调用：提前把接下来 0.3 秒的音符排进时间线 */
  tick(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicOn || !this.musicBus || ctx.state !== 'running') return;
    const stepLen = 60 / 104 / 2;
    if (this.nextAt < ctx.currentTime) this.nextAt = ctx.currentTime + 0.05;
    while (this.nextAt < ctx.currentTime + 0.3) {
      this.scheduleStep(this.nextAt, this.step, stepLen);
      this.nextAt += stepLen;
      this.step += 1;
    }
  }

  private scheduleStep(at: number, step: number, stepLen: number): void {
    const set = this.mood < 0.5 ? 0 : this.mood < 0.76 ? 1 : 2;
    const chords = PROGRESSIONS[set];
    const bar = Math.floor(step / 8) % chords.length;
    const beat = step % 8;
    const chord = chords[bar];
    const out = this.musicBus;
    if (beat === 0 || beat === 4) {
      this.tone(midi(chord[0]), stepLen * 3.2, 'triangle', 0.2, at, undefined, out);
    }
    const note = chord[ARP_PATTERN[beat] % chord.length] + 12;
    this.tone(midi(note), stepLen * 0.9, 'sine', beat % 2 === 0 ? 0.11 : 0.075, at, undefined, out);
    if (beat === 6 && bar % 2 === 1) {
      this.tone(midi(chord[3] + 12), stepLen * 1.6, 'triangle', 0.07, at, undefined, out);
    }
    if (beat % 4 === 2) this.noise(0.03, 5200, 'highpass', 0.035, at, out);
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    when = 0,
    slideTo?: number,
    out?: GainNode | null,
  ): void {
    const ctx = this.ctx;
    const dest = out ?? this.master;
    if (!ctx || !dest) return;
    const t = Math.max(ctx.currentTime, when);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  private noise(
    dur: number,
    freq: number,
    type: BiquadFilterType,
    vol: number,
    when = 0,
    out?: GainNode | null,
  ): void {
    const ctx = this.ctx;
    const dest = out ?? this.master;
    if (!ctx || !dest) return;
    const t = Math.max(ctx.currentTime, when);
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(t);
  }

  /* ---------- 事件音效 ---------- */

  private ding(floor: number): void {
    const base = 76 + clamp(floor, 0, 11);
    this.tone(midi(base), 0.5, 'sine', 0.2);
    this.tone(midi(base - 5), 0.7, 'sine', 0.16, this.ctx ? this.ctx.currentTime + 0.14 : 0);
  }

  private coin(tip: number, combo: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const n = clamp(2 + Math.floor(tip / 14), 2, 5);
    const root = 79 + Math.min(combo, 10);
    for (let i = 0; i < n; i += 1) {
      this.tone(midi(root + [0, 4, 7, 12, 16][i]), 0.12, 'triangle', 0.14, ctx.currentTime + i * 0.055);
    }
  }

  private storm(loss: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.tone(190, 0.42, 'sawtooth', 0.16, ctx.currentTime, 70);
    this.tone(96, 0.5, 'square', 0.1, ctx.currentTime + 0.05, 48);
    this.noise(0.25, 900, 'lowpass', 0.14 + loss * 0.03, ctx.currentTime + 0.02);
  }

  private fanfare(notes: ReadonlyArray<number>, gap: number, type: OscillatorType = 'triangle'): void {
    const ctx = this.ctx;
    if (!ctx) return;
    notes.forEach((n, i) => {
      this.tone(midi(n), gap * 2.2, type, 0.17, ctx.currentTime + i * gap);
    });
  }

  play(events: ReadonlyArray<GameEvent>): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    for (const e of events) {
      switch (e.type) {
        case 'arrive':
          this.ding(e.floor);
          break;
        case 'doors':
          this.noise(0.16, e.open ? 2400 : 1500, 'bandpass', 0.07);
          break;
        case 'board':
          this.tone(620, 0.08, 'sine', 0.09, 0, 900);
          break;
        case 'deliver':
          this.coin(e.tip, e.combo);
          break;
        case 'storm':
          this.storm(e.kind === 'boss' ? 2 : 1);
          break;
        case 'reject':
          this.tone(180, 0.09, 'square', 0.07);
          this.tone(150, 0.12, 'square', 0.07, this.ctx.currentTime + 0.09);
          break;
        case 'dispatch':
          if (!e.auto) this.tone(520, 0.06, 'triangle', 0.07, 0, 700);
          break;
        case 'banner':
          if (e.kind === 'day') this.fanfare([67, 72, 76], 0.09);
          else if (e.kind === 'event') this.fanfare([74, 70, 74, 77], 0.08, 'square');
          else this.fanfare([72, 76, 79, 84, 88], 0.11);
          break;
        case 'perfect':
          this.fanfare([72, 76, 79, 84], 0.08);
          break;
        case 'heal':
          this.fanfare([76, 81], 0.1, 'sine');
          break;
        case 'upgrade':
          this.fanfare([79, 84, 88], 0.07);
          break;
        case 'dayEnd':
          this.fanfare([67, 64, 60], 0.12);
          break;
        case 'gameover':
          this.fanfare([64, 60, 57, 52], 0.16, 'sawtooth');
          break;
        default:
          break;
      }
    }
  }
}
