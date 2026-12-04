/**
 * 全合成音效：四件家伙（板、鼓、锣、钹）、文场伴奏、杀气预警与观众喝彩。
 * 伴奏按曲谱时刻提前调度，敲击声在按键瞬间立即发声。
 */
import { clamp } from './core.ts';
import type { GameEvent, Lane } from './types.ts';

const PENTA = [0, 2, 4, 7, 9];
const ROOT = 196;

function note(step: number): number {
  const octave = Math.floor(step / PENTA.length);
  return ROOT * Math.pow(2, octave + PENTA[((step % PENTA.length) + PENTA.length) % PENTA.length] / 12);
}

/** 一句不断头的五声旋律，-9 为休止 */
const LINE = [10, 12, 13, 15, 13, 12, 10, 9, 10, 12, 15, 17, 15, 13, 12, 10];

export class JiJiFengAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfx: GainNode | null = null;
  private music: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private muted = false;
  private lastStrike = 0;

  /** 必须在用户手势里调用 */
  unlock(): void {
    if (typeof window === 'undefined') return;
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !this.muted) void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(comp);
    comp.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.95;
    this.sfx.connect(this.master);
    this.music = ctx.createGain();
    this.music.gain.value = 0.55;
    this.music.connect(this.master);
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    this.noise = buffer;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.ctx || !this.master) return;
    this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.04);
    if (!muted && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  suspend(): void {
    void this.ctx?.suspend();
  }

  resume(): void {
    if (!this.muted) void this.ctx?.resume();
  }

  dispose(): void {
    void this.ctx?.close();
    this.ctx = null;
    this.master = null;
    this.sfx = null;
    this.music = null;
    this.noise = null;
  }

  /** 输出延迟（秒）：蓝牙耳机等会让玩家听到的比谱面晚，判定时扣掉 */
  latency(): number {
    const c = this.ctx;
    if (!c) return 0;
    return clamp((c.outputLatency ?? 0) + (c.baseLatency ?? 0), 0, 0.25);
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, when = 0, slideTo?: number, out?: GainNode | null): void {
    const ctx = this.ctx;
    const dest = out ?? this.sfx;
    if (!ctx || !dest) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  private burst(dur: number, freq: number, type: BiquadFilterType, vol: number, when = 0, slideTo?: number, out?: GainNode | null): void {
    const ctx = this.ctx;
    const dest = out ?? this.sfx;
    if (!ctx || !dest || !this.noise) return;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t);
    if (slideTo) filter.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(dest);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.03);
  }

  /** 板：又脆又短 */
  private ban(vol: number, when = 0, out?: GainNode | null): void {
    this.tone(1180, 0.05, 'triangle', vol, when, 880, out);
    this.tone(2360, 0.03, 'sine', vol * 0.5, when, undefined, out);
    this.burst(0.03, 3200, 'bandpass', vol * 0.6, when, undefined, out);
  }

  /** 堂鼓：沉 */
  private gu(vol: number, when = 0, out?: GainNode | null): void {
    this.tone(168, 0.3, 'sine', vol, when, 60, out);
    this.tone(336, 0.08, 'triangle', vol * 0.3, when, 120, out);
    this.burst(0.06, 700, 'lowpass', vol * 0.6, when, 180, out);
  }

  /** 小锣：敲响后音高往上滑 */
  private luo(vol: number, when = 0, out?: GainNode | null): void {
    const parts: Array<[number, number, number]> = [[1, 1, 0.5], [1.52, 0.5, 0.36], [2.31, 0.3, 0.26], [3.4, 0.15, 0.18]];
    for (const [ratio, gain, len] of parts) this.tone(660 * ratio, len, 'sine', vol * gain, when, 660 * ratio * 1.22, out);
    this.burst(0.05, 4000, 'bandpass', vol * 0.35, when, undefined, out);
  }

  /** 铙钹：炸 */
  private bo(vol: number, when = 0, out?: GainNode | null): void {
    this.burst(0.3, 5200, 'highpass', vol * 0.9, when, undefined, out);
    this.burst(0.18, 2600, 'bandpass', vol * 0.5, when, undefined, out);
    for (const f of [1870, 2640, 3410, 4120]) this.tone(f, 0.22, 'square', vol * 0.05, when, undefined, out);
  }

  /** 大锣：敲响后音高往下滑 */
  private daluo(vol: number, when = 0, out?: GainNode | null): void {
    const parts: Array<[number, number, number]> = [[1, 1, 1.3], [1.41, 0.6, 1.0], [2.13, 0.4, 0.7], [2.9, 0.25, 0.5]];
    for (const [ratio, gain, len] of parts) this.tone(300 * ratio, len, 'sine', vol * gain, when, 300 * ratio * 0.84, out);
    this.burst(0.12, 1800, 'bandpass', vol * 0.4, when, 600, out);
  }

  private bell(freq: number, vol: number, dur: number, when = 0): void {
    const parts: Array<[number, number, number]> = [[1, 1, 1], [2.0, 0.5, 0.7], [2.76, 0.3, 0.5], [5.4, 0.15, 0.28]];
    for (const [ratio, gain, len] of parts) this.tone(freq * ratio, dur * len, 'sine', vol * gain, when);
  }

  /** 拉弦：带一点揉弦的锯齿波 */
  private bow(freq: number, dur: number, vol: number, when: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.music) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq * 0.97, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.06);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.6;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = freq * 0.012;
    lfo.connect(lfoGain).connect(osc.frequency);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1500;
    filter.Q.value = 1.1;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.05);
    gain.gain.setValueAtTime(vol, t + dur * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(filter).connect(gain).connect(this.music);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + dur + 0.05);
    lfo.stop(t + dur + 0.05);
  }

  /** 观众：一片掌声与吆喝 */
  private cheer(vol: number, dur: number, when = 0): void {
    this.burst(dur, 1100, 'bandpass', vol * 0.5, when, 700);
    this.burst(dur * 0.8, 2600, 'bandpass', vol * 0.3, when + 0.05, 1800);
    const claps = Math.round(8 + dur * 14);
    for (let i = 0; i < claps; i += 1) {
      this.burst(0.035, 1900 + Math.random() * 1800, 'bandpass', vol * (0.25 + Math.random() * 0.3), when + Math.random() * dur);
    }
  }

  /** 按键瞬间：四件家伙立刻响 */
  strike(lane: Lane, soft = false): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastStrike < 0.012) return;
    this.lastStrike = now;
    const v = soft ? 0.45 : 0.8;
    if (lane === 0) this.ban(v);
    else if (lane === 1) this.gu(v);
    else if (lane === 2) this.luo(v * 0.8);
    else this.bo(v * 0.8);
  }

  /** 事件音效；songTime 是当前曲谱时刻，用来把伴奏排到准确的拍点上 */
  play(events: ReadonlyArray<GameEvent>, songTime: number, act: number): void {
    if (!this.ctx || this.muted) return;
    for (const e of events) {
      switch (e.type) {
        case 'beat': {
          const when = Math.max(0, e.t - songTime);
          const beat = 60 / e.bpm;
          if (e.strong) {
            this.ban(0.16, when, this.music);
            this.gu(0.26, when, this.music);
          } else this.ban(0.08, when, this.music);
          if (e.beatInBar === 0) this.tone(note(0) / 2, beat * 3.6, 'sine', 0.16, when, undefined, this.music);
          const step = LINE[(e.bar * 4 + e.beatInBar + act * 3) % LINE.length];
          if (step > -9 && (e.beatInBar % 2 === 0 || act > 0)) this.bow(note(step + act), beat * 0.92, 0.055, when);
          break;
        }
        case 'windup': {
          const when = Math.max(0, e.t - songTime - 0.6);
          this.tone(72, 0.6, 'sawtooth', 0.16, when, 128);
          this.burst(0.6, 260, 'bandpass', 0.2, when, 1500);
          break;
        }
        case 'hit': {
          if (e.kind === 'kill') {
            this.bell(note(17), 0.22, 0.6);
            this.burst(0.08, 5200, 'highpass', 0.4);
            this.gu(0.5);
          } else if (e.grade === 'perfect') this.bell(note(12 + e.lane * 2), 0.07, 0.3);
          if (e.lane === 1) this.burst(0.12, 900, 'lowpass', 0.25, 0, 200);
          break;
        }
        case 'miss':
          this.burst(0.12, 320, 'lowpass', 0.3);
          break;
        case 'hurt':
          if (e.warded) this.bell(note(8), 0.2, 0.6);
          else {
            this.tone(190, 0.36, 'sawtooth', 0.26, 0, 58);
            this.burst(0.22, 700, 'lowpass', 0.5);
          }
          break;
        case 'rollTick':
          this.gu(0.2);
          break;
        case 'poiseBreak':
          this.daluo(0.45);
          this.burst(0.3, 2400, 'highpass', 0.3, 0, 800);
          break;
        case 'cheerFull':
          this.bell(note(15), 0.14, 0.7);
          this.cheer(0.2, 0.6);
          break;
        case 'burst':
          this.daluo(0.6);
          for (let i = 0; i < 10; i += 1) this.ban(0.3 + i * 0.02, 0.05 + i * 0.055);
          this.cheer(0.45, 1.6, 0.1);
          break;
        case 'burstEnd':
          this.daluo(0.3);
          break;
        case 'phase':
          this.daluo(0.5);
          this.tone(96, 1.0, 'sawtooth', 0.2, 0.05, 52);
          break;
        case 'banner':
          this.gu(0.45, 0);
          this.gu(0.35, 0.22);
          this.gu(0.45, 0.44);
          this.daluo(0.45, 0.7);
          break;
        case 'bossDown':
          this.daluo(0.7);
          [5, 8, 10, 13, 15].forEach((n, i) => this.bell(note(n), 0.15, 1.8, 0.2 + i * 0.12));
          this.cheer(0.5, 2.2, 0.25);
          break;
        case 'heal':
          this.tone(note(14), 0.16, 'sine', 0.08);
          break;
        case 'victory':
          [5, 7, 9, 10, 12, 14, 15, 17, 19].forEach((n, i) => this.bell(note(n), 0.14, 1.6, i * 0.15));
          this.cheer(0.55, 3, 0.4);
          break;
        case 'defeat':
          [9, 7, 5, 2].forEach((n, i) => this.tone(note(n), 0.8, 'triangle', 0.16, i * 0.3));
          break;
        default:
          break;
      }
    }
  }
}
