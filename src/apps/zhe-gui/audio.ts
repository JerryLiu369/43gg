import type { GameEvent } from './engine.ts';

// 斧风、木裂与金石共鸣共用软限幅总线。只在手势后创建音频设备。
export class Sound {
  private ctx?: AudioContext;
  private bus?: GainNode;
  private noise?: AudioBuffer;
  private voices = 0;
  private budget = 17;
  private last = new Map<string, number>();
  muted = false;
  unlock() {
    if (this.muted || !window.AudioContext) return;
    try {
      if (!this.ctx) {
        const c = (this.ctx = new AudioContext());
        const bus = (this.bus = c.createGain()),
          limit = c.createDynamicsCompressor(),
          filter = c.createBiquadFilter();
        filter.frequency.value = 3600;
        limit.threshold.value = -15;
        limit.ratio.value = 5;
        limit.attack.value = 0.003;
        limit.release.value = 0.14;
        bus.gain.value = 0.72;
        bus.connect(filter).connect(limit).connect(c.destination);
        const buf = (this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate)),
          a = buf.getChannelData(0);
        for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
    } catch {
      this.muted = true;
    }
  }
  mute(m: boolean) {
    this.muted = m;
    if (!m) this.unlock();
    if (this.ctx && this.bus) this.bus.gain.setTargetAtTime(m ? 0 : 0.72, this.ctx.currentTime, 0.012);
  }
  pause() {
    if (this.ctx?.state === 'running') void this.ctx.suspend().catch(() => {});
  }
  private note(freq: number, end: number, vol: number, life: number, delay = 0, noise = false) {
    const c = this.ctx;
    if (!c || !this.bus || this.muted || this.voices >= this.budget) return;
    const t = c.currentTime + delay,
      g = c.createGain();
    const src = noise ? c.createBufferSource() : c.createOscillator();
    if (src instanceof OscillatorNode) {
      src.type = 'sine';
      src.frequency.setValueAtTime(freq, t);
      src.frequency.exponentialRampToValueAtTime(end, t + life * 0.7);
      src.connect(g);
    } else {
      src.buffer = this.noise!;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq, t);
      filter.frequency.exponentialRampToValueAtTime(end, t + life);
      src.connect(filter).connect(g);
    }
    this.voices++;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + life);
    g.connect(this.bus);
    src.onended = () => {
      this.voices--;
      src.disconnect();
      g.disconnect();
    };
    src.start(t);
    src.stop(t + life + 0.01);
  }
  batch(events: GameEvent[]) {
    // 给闷响和终章和弦预留声部，同一次连锁只奏最高一音。
    const seen = new Set<string>();
    const finale = events.some((e) => e.type === 'heart');
    for (let i = events.length - 1; i >= 0; i--) {
      const e = events[i];
      if (seen.has(e.type) || (finale && e.type === 'clear')) continue;
      seen.add(e.type);
      this.play(e);
    }
  }
  play(event: GameEvent | { type: 'buy' | 'beat' | 'next' }) {
    const c = this.ctx;
    if (!c || this.muted || c.state !== 'running') return;
    const key = event.type,
      t = c.currentTime;
    if (t - (this.last.get(key) ?? -1) < (key === 'beat' ? 0.49 : key === 'hit' ? 0.052 : 0.039)) return;
    this.last.set(key, t);
    this.budget = key === 'heart' ? 27 : key === 'clear' || key === 'fall' || key === 'beat' ? 20 : 17;
    const n = this.note.bind(this);
    switch (event.type) {
      case 'strike':
        n(1750, 440, 0.12, 0.105, 0, true);
        n(880, 660, 0.035, 0.11);
        break;
      case 'hit':
        n(event.crit ? 760 : 370, 155, event.crit ? 0.18 : 0.095, 0.095);
        n(1700, 800, 0.085, 0.06, 0, true);
        break;
      case 'break': {
        const step = Math.min(13, event.combo - 1);
        const f = 261.63 * 2 ** (Math.floor(step / 5) + [0, 2, 4, 7, 9][step % 5] / 12);
        n(f, f, 0.117, 0.39);
        n(f * 2.002, f * 2, 0.026, 0.19);
        n(f / 2, f / 2, 0.061, 0.28);
        break;
      }
      case 'fall':
        n(160, 43, 0.38, 0.46);
        n(850, 110, 0.38, 0.22, 0, true);
        n(360, 120, 0.19, 0.13, 0.046, true);
        break;
      case 'explode':
        n(230, 38, 0.32, 0.38);
        n(1450, 130, 0.4, 0.44, 0, true);
        break;
      case 'chain':
        n(630, 1480, 0.093, 0.135);
        n(1200, 620, 0.12, 0.12, 0.04, true);
        break;
      case 'rabbit':
        n(490, 720, 0.06, 0.12);
        break;
      case 'clear':
        n(146, 55, 0.32, 0.46);
        n(523, 784, 0.12, 0.42, 0.06);
        n(1046, 1046, 0.09, 0.55, 0.11);
        break;
      case 'heart':
        n(125, 31, 0.42, 0.94);
        n(2400, 100, 0.42, 0.92, 0, true);
        [196, 294, 392, 587, 784].forEach((f, i) => n(f, f, 0.126, 0.9, i * 0.087));
        break;
      case 'buy':
      case 'next':
      case 'time':
        [392, 587, 784].forEach((f, i) => n(f, f, 0.115, 0.53, i * 0.065));
        break;
      case 'beat':
        n(96, 52, 0.27, 0.185);
        n(82, 45, 0.19, 0.164, 0.148);
        break;
    }
  }
  dispose() {
    void this.ctx?.close().catch(() => {});
    this.ctx = undefined;
  }
}
