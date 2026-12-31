// 《回澜》程序化音效：全部用 WebAudio 振荡器与噪声合成，无外部音频文件。
// 音频上下文只在用户首次交互后创建；卸载时关闭。

import type { GameEvent } from './engine/types.ts';

type SfxName =
  | 'pulse'
  | 'dash'
  | 'chime'
  | 'seal'
  | 'dock'
  | 'relight'
  | 'hurt'
  | 'kill'
  | 'dew'
  | 'boon'
  | 'win'
  | 'lose'
  | 'click'
  | 'boss';

export class HuiLanAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private lastPlay = new Map<string, number>();
  muted = false;

  /** 必须在点击 / 按键等用户手势里调用。 */
  ensure(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 1.2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch {
      this.ctx = null;
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.02);
    }
  }

  private throttle(name: string, minGap: number): boolean {
    const now = performance.now();
    const last = this.lastPlay.get(name) ?? -Infinity;
    if (now - last < minGap) return true;
    this.lastPlay.set(name, now);
    return false;
  }

  private tone(opts: {
    freq: number;
    freq2?: number;
    type?: OscillatorType;
    dur: number;
    vol?: number;
    delay?: number;
    attack?: number;
  }): void {
    if (!this.ctx || !this.master) return;
    const t0 = this.ctx.currentTime + (opts.delay ?? 0);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.freq2 !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freq2), t0 + opts.dur);
    const vol = opts.vol ?? 0.2;
    const atk = opts.attack ?? 0.008;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + atk);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + opts.dur + 0.05);
  }

  private noise(opts: {
    dur: number;
    vol?: number;
    freq?: number;
    freq2?: number;
    q?: number;
    type?: BiquadFilterType;
    delay?: number;
  }): void {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const t0 = this.ctx.currentTime + (opts.delay ?? 0);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = opts.type ?? 'bandpass';
    filter.frequency.setValueAtTime(opts.freq ?? 1000, t0);
    if (opts.freq2 !== undefined) filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freq2), t0 + opts.dur);
    filter.Q.value = opts.q ?? 0.8;
    const gain = this.ctx.createGain();
    const vol = opts.vol ?? 0.15;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
    src.stop(t0 + opts.dur + 0.05);
  }

  play(name: SfxName): void {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'pulse':
        if (this.throttle('pulse', 40)) return;
        this.tone({ freq: 640 + Math.random() * 60, freq2: 230, dur: 0.2, vol: 0.22 });
        this.noise({ dur: 0.16, vol: 0.06, freq: 1500, freq2: 500, q: 1.2 });
        break;
      case 'dash':
        this.noise({ dur: 0.2, vol: 0.16, freq: 500, freq2: 2600, type: 'highpass' });
        this.tone({ freq: 280, freq2: 620, dur: 0.16, type: 'triangle', vol: 0.1 });
        break;
      case 'chime':
        if (this.throttle('chime', 80)) return;
        this.tone({ freq: 880, dur: 1.1, vol: 0.16 });
        this.tone({ freq: 1318.5, dur: 1.0, vol: 0.1, delay: 0.02 });
        this.tone({ freq: 1760, dur: 0.8, vol: 0.06, delay: 0.04 });
        break;
      case 'seal':
        this.tone({ freq: 523.25, dur: 0.18, type: 'triangle', vol: 0.18 });
        this.tone({ freq: 783.99, dur: 0.4, type: 'triangle', vol: 0.18, delay: 0.12 });
        this.noise({ dur: 0.4, vol: 0.05, freq: 2400, freq2: 4000, type: 'highpass' });
        break;
      case 'dock':
        [392, 493.88, 587.33].forEach((f, i) =>
          this.tone({ freq: f, dur: 0.7, vol: 0.12, delay: i * 0.07, type: 'sine' }),
        );
        break;
      case 'relight':
        [659.25, 880].forEach((f, i) => this.tone({ freq: f, dur: 0.3, vol: 0.14, delay: i * 0.09 }));
        break;
      case 'hurt':
        this.tone({ freq: 180, freq2: 60, dur: 0.28, type: 'sawtooth', vol: 0.2 });
        this.noise({ dur: 0.2, vol: 0.14, freq: 300, freq2: 120, type: 'lowpass' });
        break;
      case 'kill':
        if (this.throttle('kill', 50)) return;
        this.tone({ freq: 320, freq2: 760, dur: 0.1, type: 'sine', vol: 0.16 });
        this.noise({ dur: 0.14, vol: 0.1, freq: 900, freq2: 200, type: 'lowpass' });
        break;
      case 'dew':
        if (this.throttle('dew', 70)) return;
        this.tone({ freq: 1180 + Math.random() * 200, freq2: 1700, dur: 0.09, vol: 0.08 });
        break;
      case 'boon':
        [783.99, 987.77, 1174.7, 1567.98].forEach((f, i) =>
          this.tone({ freq: f, dur: 0.5, vol: 0.12, delay: i * 0.08 }),
        );
        break;
      case 'win':
        [523.25, 659.25, 783.99, 880, 1046.5].forEach((f, i) =>
          this.tone({ freq: f, dur: 0.9, vol: 0.16, delay: i * 0.13, type: 'triangle' }),
        );
        break;
      case 'lose':
        [392, 329.63, 261.63, 196].forEach((f, i) =>
          this.tone({ freq: f, dur: 0.7, vol: 0.15, delay: i * 0.22, type: 'triangle' }),
        );
        break;
      case 'boss':
        this.tone({ freq: 98, dur: 1.6, type: 'sine', vol: 0.3 });
        this.tone({ freq: 147, dur: 1.4, type: 'sine', vol: 0.16 });
        this.noise({ dur: 1.2, vol: 0.12, freq: 200, freq2: 60, type: 'lowpass' });
        break;
      case 'click':
        this.tone({ freq: 620, freq2: 500, dur: 0.06, type: 'triangle', vol: 0.12 });
        break;
    }
  }

  /** 消费模拟事件队列。 */
  drain(events: GameEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'pulse') this.play('pulse');
      else if (ev.type === 'dash') this.play('dash');
      else if (ev.type === 'chime') this.play('chime');
      else if (ev.type === 'seal') this.play('seal');
      else if (ev.type === 'dock') this.play('dock');
      else if (ev.type === 'relight') this.play('relight');
      else if (ev.type === 'hurt') this.play('hurt');
      else if (ev.type === 'kill') this.play('kill');
      else if (ev.type === 'dew') this.play('dew');
      else if (ev.type === 'boon') this.play('boon');
      else if (ev.type === 'win') this.play('win');
      else if (ev.type === 'lose') this.play('lose');
      else if (ev.type === 'boss') this.play('boss');
    }
    events.length = 0;
  }

  dispose(): void {
    if (this.ctx) void this.ctx.close().catch(() => undefined);
    this.ctx = null;
    this.master = null;
  }
}
