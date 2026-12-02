/** Fully synthesised sound: the singing chain, impacts, bronze bells and a festival-drum score. */
import { clamp } from './mathx.ts';
import type { GameEvent, RunState } from './types.ts';

const SCALE = [0, 2, 4, 7, 9];
const ROOT = 146.83; // D3

function note(step: number): number {
  const octave = Math.floor(step / SCALE.length);
  return ROOT * Math.pow(2, octave + SCALE[((step % SCALE.length) + SCALE.length) % SCALE.length] / 12);
}

export type MusicMood = 'silent' | 'title' | 'battle' | 'boss' | 'dark' | 'victory';

export class CometAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfx: GainNode | null = null;
  private music: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private whoosh: { gain: GainNode; filter: BiquadFilterNode; source: AudioBufferSourceNode; hum: OscillatorNode; humGain: GainNode } | null = null;
  private timer: number | null = null;
  private nextBeat = 0;
  private beat = 0;
  private mood: MusicMood = 'title';
  private muted = false;
  private lastHit = 0;
  private lastBowl = 0;

  /** Must be called from a user gesture */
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
    comp.threshold.value = -16;
    comp.ratio.value = 5;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    this.master.connect(comp);
    comp.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.9;
    this.sfx.connect(this.master);
    this.music = ctx.createGain();
    this.music.gain.value = 0.5;
    this.music.connect(this.master);

    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    this.noise = buffer;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.2;
    filter.frequency.value = 300;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.sfx);
    source.start();
    const hum = ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.value = 70;
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 420;
    const humGain = ctx.createGain();
    humGain.gain.value = 0;
    hum.connect(humFilter).connect(humGain).connect(this.sfx);
    hum.start();
    this.whoosh = { gain, filter, source, hum, humGain };

    this.nextBeat = ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 60);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.ctx || !this.master) return;
    this.master.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.04);
    if (!muted && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMood(mood: MusicMood): void {
    this.mood = mood;
  }

  suspend(): void {
    void this.ctx?.suspend();
  }

  resume(): void {
    if (!this.muted) void this.ctx?.resume();
  }

  dispose(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    try {
      this.whoosh?.source.stop();
      this.whoosh?.hum.stop();
    } catch {
      // Already stopped.
    }
    void this.ctx?.close();
    this.ctx = null;
    this.whoosh = null;
  }

  /** The chain sings louder and higher the faster the star travels */
  follow(s: RunState, active: boolean): void {
    if (!this.ctx || !this.whoosh) return;
    const t = this.ctx.currentTime;
    const speed = active ? Math.hypot(s.star.vx, s.star.vy) : 0;
    const k = clamp((speed - 220) / 1500, 0, 1);
    // While whirling, loudness pulses once per revolution.
    const pulse = s.star.mode === 'whirl' ? 0.55 + 0.45 * Math.max(0, Math.sin(s.star.theta)) : 1;
    this.whoosh.gain.gain.setTargetAtTime(k * 0.34 * pulse, t, 0.025);
    this.whoosh.filter.frequency.setTargetAtTime(240 + k * 1500 * (0.75 + 0.25 * pulse), t, 0.025);
    const heat = active && s.star.mode === 'whirl' ? s.star.heat : 0;
    this.whoosh.humGain.gain.setTargetAtTime(heat * 0.06, t, 0.05);
    this.whoosh.hum.frequency.setTargetAtTime(55 + heat * 120, t, 0.05);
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
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.006);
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
    if (slideTo) filter.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(dest);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.03);
  }

  /** Struck bronze: inharmonic partials with long tails */
  private bell(freq: number, vol: number, dur: number, when = 0, out?: GainNode | null): void {
    const partials: Array<[number, number, number]> = [[1, 1, 1], [2.0, 0.55, 0.72], [2.76, 0.35, 0.5], [5.4, 0.18, 0.28]];
    for (const [ratio, gain, len] of partials) this.tone(freq * ratio, dur * len, 'sine', vol * gain, when, undefined, out);
  }

  private drum(vol: number, pitch: number, when: number, out?: GainNode | null): void {
    this.tone(pitch, 0.24, 'sine', vol, when, pitch * 0.45, out);
    this.burst(0.07, 900, 'lowpass', vol * 0.55, when, 200, out);
  }

  play(events: ReadonlyArray<GameEvent>): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    for (const e of events) {
      switch (e.type) {
        case 'hit': {
          if (now - this.lastHit < 0.035) break;
          this.lastHit = now;
          const k = clamp(e.power / 90, 0.12, 1);
          this.burst(0.06 + k * 0.1, 2600 - k * 1500, 'lowpass', 0.25 + k * 0.4);
          this.tone(150 - k * 60, 0.1 + k * 0.16, 'triangle', 0.18 + k * 0.4, 0, 48);
          if (k > 0.5) this.burst(0.05, 4200, 'highpass', 0.18);
          break;
        }
        case 'kill':
          // A run of kills climbs the pentatonic scale like a struck chime set.
          this.bell(note(8 + (e.combo % 15)), 0.085, 0.42);
          this.burst(0.14, 1400, 'bandpass', 0.2, 0, 300);
          break;
        case 'bowl':
          if (now - this.lastBowl < 0.06) break;
          this.lastBowl = now;
          this.drum(0.22, 170 + Math.random() * 60, 0);
          break;
        case 'block':
          this.bell(520, 0.2, 0.4);
          this.burst(0.05, 5200, 'highpass', 0.3);
          break;
        case 'throw':
          this.burst(0.24, 420, 'bandpass', 0.42, 0, 2300);
          if (e.perfect) {
            this.bell(note(15), 0.17, 0.8);
            this.bell(note(18), 0.12, 0.7, 0.05);
            this.drum(0.4, 120, 0);
          }
          break;
        case 'catch':
          if (e.good) {
            this.tone(note(10), 0.1, 'square', 0.08);
            this.bell(note(17), 0.14, 0.5, 0.035);
            this.burst(0.06, 3000, 'bandpass', 0.35);
          } else this.burst(0.045, 1600, 'bandpass', 0.22);
          break;
        case 'tier':
          this.tone(note(7 + e.tier * 3), 0.2, 'triangle', 0.13, 0, note(8 + e.tier * 3));
          if (e.tier === 3) this.bell(note(19), 0.09, 0.45);
          break;
        case 'whirl':
          this.burst(0.07, 700, 'bandpass', 0.16);
          break;
        case 'dash':
          this.burst(0.18, 2400, 'bandpass', 0.3, 0, 500);
          break;
        case 'wall':
          this.drum(clamp(e.power / 1600, 0.15, 0.7), 96, 0);
          break;
        case 'hurt':
          this.tone(190, 0.34, 'sawtooth', 0.24, 0, 62);
          this.burst(0.2, 700, 'lowpass', 0.5);
          break;
        case 'shieldBreak':
          this.bell(380, 0.18, 0.6);
          this.burst(0.28, 2600, 'highpass', 0.32);
          break;
        case 'slamStart':
          this.tone(130, 0.5, 'sawtooth', 0.14, 0, 720);
          this.burst(0.5, 300, 'bandpass', 0.35, 0, 3400);
          break;
        case 'slam':
          this.tone(96, 0.95, 'sine', 0.85, 0, 26);
          this.burst(0.85, 1800, 'lowpass', 0.8, 0, 90);
          this.bell(note(5), 0.22, 1.6, 0.04);
          break;
        case 'explode':
          this.tone(120, 0.4, 'sine', 0.5, 0, 34);
          this.burst(0.45, 2400, 'lowpass', 0.55, 0, 120);
          break;
        case 'stomp':
          this.drum(0.65, 82, 0);
          this.burst(0.3, 480, 'lowpass', 0.5, 0, 80);
          break;
        case 'shoot':
          this.tone(880, 0.12, 'triangle', 0.07, 0, 320);
          break;
        case 'deflect':
          this.bell(note(16), 0.15, 0.35);
          break;
        case 'crack':
          this.burst(0.34, 1700, 'bandpass', 0.55, 0, 400);
          this.bell(230, 0.24, 1);
          break;
        case 'stun':
          this.bell(note(13), 0.12, 0.9, 0.05);
          this.bell(note(11), 0.12, 0.9, 0.17);
          break;
        case 'roar':
          this.tone(112, 1.1, 'sawtooth', 0.26, 0, 58);
          this.tone(119, 1.1, 'sawtooth', 0.2, 0, 52);
          this.burst(1.0, 900, 'bandpass', 0.45, 0, 220);
          break;
        case 'nova':
          this.burst(0.2, 800, 'bandpass', 0.24, 0, 2600);
          break;
        case 'bolt':
          this.burst(0.09, 3600, 'highpass', 0.24);
          break;
        case 'heal':
          this.tone(note(12), 0.18, 'sine', 0.09);
          this.tone(note(14), 0.22, 'sine', 0.09, 0.08);
          break;
        case 'bossDown':
          this.tone(76, 1.8, 'sine', 0.8, 0, 24);
          this.burst(1.6, 2200, 'lowpass', 0.6, 0, 70);
          [5, 8, 10, 13, 15].forEach((n, i) => this.bell(note(n), 0.16, 2.2, 0.25 + i * 0.13));
          break;
        case 'banner':
          this.drum(0.5, 98, 0);
          this.drum(0.35, 98, 0.22);
          this.bell(note(5), 0.15, 1.4, 0.44);
          break;
        case 'cleared':
          [10, 12, 14, 17].forEach((n, i) => this.bell(note(n), 0.11, 0.9, i * 0.1));
          break;
        case 'victory':
          [5, 7, 9, 10, 12, 14, 15, 17, 19, 20].forEach((n, i) => this.bell(note(n), 0.14, 1.8, i * 0.16));
          break;
        case 'defeat':
          [9, 7, 5, 2].forEach((n, i) => this.tone(note(n), 0.8, 'triangle', 0.16, i * 0.28));
          break;
        default:
          break;
      }
    }
  }

  private pluck(freq: number, vol: number, when: number): void {
    this.tone(freq, 0.7, 'triangle', vol, when, undefined, this.music);
    this.tone(freq * 2.01, 0.22, 'sine', vol * 0.45, when, undefined, this.music);
    this.burst(0.018, freq * 5, 'bandpass', vol * 0.7, when, undefined, this.music);
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (this.nextBeat < ctx.currentTime - 0.5) this.nextBeat = ctx.currentTime + 0.05;
    const mood = this.mood;
    const tempo = mood === 'dark' ? 138 : mood === 'boss' ? 126 : mood === 'battle' ? 112 : 78;
    const eighth = 30 / tempo;
    while (this.nextBeat < ctx.currentTime + 0.18) {
      const when = this.nextBeat - ctx.currentTime;
      const i = this.beat % 64;
      const bar = Math.floor(i / 16);
      const chord = [0, -1, -3, -2][bar];
      if (mood !== 'silent') {
        if (i % 16 === 0) {
          const f = note(chord) / 2;
          this.tone(f, eighth * 15, 'sine', 0.2, when, undefined, this.music);
          this.tone(f * 1.5, eighth * 15, 'sine', 0.07, when, undefined, this.music);
        }
        const melody = [10, -9, 12, -9, 14, 13, -9, 12, 10, -9, -9, 9, 7, -9, 9, -9, 12, -9, 14, -9, 15, 14, 12, -9, 14, -9, -9, 12, 10, -9, -9, -9];
        const step = melody[i % 32];
        if (step > -9 && (mood === 'title' || mood === 'victory' || (bar % 2 === 1 && mood === 'battle'))) {
          this.pluck(note(step + chord), mood === 'title' ? 0.12 : 0.075, when);
        }
        if (mood === 'battle' || mood === 'boss' || mood === 'dark') {
          const k = i % 8;
          if (k === 0) this.drum(0.34, 92, when, this.music);
          if (k === 3 && mood !== 'battle') this.drum(0.22, 92, when, this.music);
          if (k === 4) this.drum(0.25, 128, when, this.music);
          if (k === 6 || (mood === 'dark' && k === 7)) this.drum(0.14, 168, when, this.music);
          this.burst(0.03, 6800, 'highpass', k % 2 ? 0.035 : 0.065, when, undefined, this.music);
          if (mood !== 'battle' && k % 2 === 0) {
            this.tone(note([0, 0, 3, 0, 2, 0, 4, 1][(i / 2) % 8 | 0] + chord), eighth * 1.4, 'sawtooth', 0.055, when, undefined, this.music);
          }
          if (mood === 'dark' && i % 16 === 8) this.bell(note(1) * (bar % 2 ? 1.06 : 1), 0.12, 1.2, when, this.music);
        }
      }
      this.beat += 1;
      this.nextBeat += eighth;
    }
  }
}
