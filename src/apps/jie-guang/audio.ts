// 全部现场合成。八音盒、木鱼、低鼓加一层纸响：灯甩得越快，幕布的风声越高。
import type { GameEvent, World } from './engine.ts';

type Tune = { bpm: number; beats: number; scale: number[]; root: number; bass: number[]; lead: (number | null)[][]; box: OscillatorType };

const TUNES: Tune[] = [
  { bpm: 156, beats: 6, root: 62, scale: [0, 2, 3, 5, 7, 9, 10], bass: [0, 5, 3, 4], box: 'triangle',
    lead: [[4, null, 2, 4, null, 7], [6, null, 5, 4, null, null], [2, null, 4, 3, null, 1], [1, 2, 1, -3, null, null], [4, null, 7, 9, null, 7], [8, null, 6, 5, null, 3], [4, 5, 4, 2, null, 1], [0, null, null, null, null, null]] },
  { bpm: 132, beats: 8, root: 57, scale: [0, 2, 4, 5, 7, 9, 10], bass: [0, 3, 6, 4], box: 'triangle',
    lead: [[0, null, 4, null, 5, 4, null, 2], [3, null, null, 5, null, 3, null, null], [6, null, 5, null, 4, null, 2, 1], [4, null, null, null, 1, null, 2, null], [7, null, 4, 5, null, 7, null, 8], [9, null, 7, null, 5, null, 3, null], [6, 5, 4, null, 2, null, 1, null], [0, null, null, null, null, null, null, null]] },
  { bpm: 168, beats: 6, root: 64, scale: [0, 1, 4, 5, 7, 8, 10], bass: [0, 1, 5, 4], box: 'square',
    lead: [[7, 6, 5, 4, null, 2], [3, null, 4, 5, null, null], [5, 6, 5, 4, null, 3], [4, null, null, 1, null, 2], [7, null, 9, 8, 7, 6], [5, null, 8, 7, null, 5], [4, 5, 3, 2, null, 1], [0, null, null, 4, null, null]] },
  { bpm: 104, beats: 8, root: 60, scale: [0, 2, 4, 6, 7, 9, 11], bass: [0, 4, 1, 5], box: 'sine',
    lead: [[4, null, null, 6, null, null, 8, null], [7, null, null, null, 4, null, null, null], [5, null, 8, null, null, 7, null, 5], [6, null, null, null, null, null, 3, null], [9, null, null, 8, null, 6, null, null], [4, null, 6, null, 8, null, null, null], [7, null, null, 5, null, 3, null, 2], [1, null, null, null, null, null, null, null]] },
  { bpm: 184, beats: 8, root: 57, scale: [0, 2, 3, 5, 7, 8, 11], bass: [0, 0, 5, 4], box: 'square',
    lead: [[0, 2, 4, null, 7, null, 6, 7], [5, null, 4, null, 2, null, 4, null], [5, 4, 5, null, 9, null, 8, 7], [6, null, 4, null, 6, null, null, null], [7, null, 7, 8, 9, null, 7, null], [8, null, 7, null, 5, null, 3, null], [4, 5, 4, 2, 3, 2, 1, -1], [0, null, null, null, 4, null, 6, null]] },
  { bpm: 88, beats: 6, root: 62, scale: [0, 2, 4, 5, 7, 9, 11], bass: [0, 3, 4, 0], box: 'sine',
    lead: [[4, null, null, 5, null, 7], [9, null, null, 7, null, null], [8, null, 7, 5, null, 4], [4, null, null, null, null, null], [2, null, 4, 5, null, 7], [9, null, 11, 9, null, 7], [5, null, 4, 1, null, 2], [0, null, null, null, null, null]] },
];

export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private tone!: BiquadFilterNode;
  private wind!: GainNode;
  private windTone!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private timer = 0;
  private nextAt = 0;
  private stepNo = 0;
  private act = 0;
  private heartAt = 0;
  private danger = 0;
  muted = false;

  /** 只在玩家点下去之后调用 */
  start() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      this.ctx = new AudioContext();
    } catch {
      return;
    }
    const a = this.ctx;
    this.master = a.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    const limit = a.createDynamicsCompressor();
    limit.threshold.value = -14;
    this.master.connect(limit).connect(a.destination);
    this.tone = a.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 9000;
    this.music = a.createGain();
    this.music.gain.value = 1.05;
    // 一点小屋子的回声
    const echo = a.createDelay(1);
    echo.delayTime.value = 0.23;
    const back = a.createGain();
    back.gain.value = 0.27;
    this.music.connect(this.tone).connect(this.master);
    this.tone.connect(echo).connect(back).connect(echo);
    back.connect(this.master);
    this.noise = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = a.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    this.windTone = a.createBiquadFilter();
    this.windTone.type = 'bandpass';
    this.windTone.Q.value = 1.1;
    this.wind = a.createGain();
    this.wind.gain.value = 0;
    src.connect(this.windTone).connect(this.wind).connect(this.master);
    src.start();
    this.nextAt = a.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 40);
  }

  dispose() {
    clearInterval(this.timer);
    void this.ctx?.close();
    this.ctx = null;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.8, this.ctx.currentTime, 0.03);
  }

  setAct(act: number) {
    if (act === this.act) return;
    this.act = act;
    this.stepNo = 0;
  }

  pause(on: boolean) {
    if (!this.ctx) return;
    if (on) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  /** 每帧跟着局面走：水里发闷，黑里只剩心跳，灯速推着纸响 */
  follow(world: World) {
    const a = this.ctx;
    if (!a) return;
    const h = world.hero;
    const t = a.currentTime;
    const speed = Math.hypot(world.lamp.vx, world.lamp.vy);
    this.wind.gain.setTargetAtTime(Math.min(0.2, speed / 9000), t, 0.04);
    this.windTone.frequency.setTargetAtTime(280 + speed * 0.75, t, 0.04);
    this.tone.frequency.setTargetAtTime(h.wet ? 520 : h.dark > 0.1 ? 1500 - h.dark * 1150 : 9000, t, 0.09);
    const c = world.room.chase;
    this.danger = c ? Math.max(0, 1 - Math.abs((c.dir === 'right' ? h.x : h.y) - world.chaseLine) / 700) : 0;
    if (h.dark > 0.08 && t > this.heartAt) {
      this.heartAt = t + 0.42 - h.dark * 0.17;
      this.thump(t, 62, 0.5, 0.16);
      this.thump(t + 0.12, 50, 0.32, 0.16);
    }
  }

  private schedule() {
    const a = this.ctx;
    if (!a || a.state !== 'running') return;
    const tune = TUNES[this.act];
    const len = 60 / tune.bpm / (tune.beats === 6 ? 1 : 2) * (tune.beats === 6 ? 0.62 : 1);
    if (this.nextAt < a.currentTime - 0.3) this.nextAt = a.currentTime + 0.05;
    while (this.nextAt < a.currentTime + 0.14) {
      const { beats } = tune;
      const beat = this.stepNo % beats;
      const bar = Math.floor(this.stepNo / beats);
      const pitch = (deg: number) => {
        const n = tune.scale.length, oct = Math.floor(deg / n);
        return 440 * 2 ** ((tune.root + tune.scale[deg - oct * n] + oct * 12 - 69) / 12);
      };
      const t = this.nextAt + (beat % 2 ? len * 0.09 : 0);
      const base = tune.bass[bar % tune.bass.length];
      const note = tune.lead[bar % tune.lead.length][beat];
      // 每四小节让旋律歇一轮，只留伴奏，听久了不腻
      const rest = Math.floor(bar / 8) % 3 === 2 && bar % 8 < 4;
      if (note !== null && !rest) this.pluck(t, pitch(note + 7), 0.15, 0.75, tune.box);
      if (beat === 0) this.pluck(t, pitch(base) / 2, 0.24, 1.1, 'triangle');
      else if (beat % (beats === 6 ? 3 : 2) === 0) this.pluck(t, pitch(base + (beat % 4 ? 4 : 2)), 0.075, 0.4, 'triangle');
      if (beat === beats / 2 || (this.danger > 0.3 && beat % 2 === 1)) this.wood(t, 0.1 + this.danger * 0.16);
      if (this.danger > 0.1 && beat % 2 === 0) this.thump(t, 72, 0.25 * this.danger + 0.1, 0.12, this.music);
      this.stepNo++;
      this.nextAt += len;
    }
  }

  private pluck(t: number, freq: number, gain: number, len: number, type: OscillatorType) {
    const a = this.ctx!;
    const g = a.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(type === 'square' ? gain * 0.42 : gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0006, t + len);
    g.connect(this.music);
    for (const [mul, vol] of [[1, 1], [3.01, 0.16]]) {
      const o = a.createOscillator();
      const v = a.createGain();
      v.gain.value = vol;
      o.type = type;
      o.frequency.value = freq * mul;
      o.connect(v).connect(g);
      o.start(t);
      o.stop(t + len);
    }
  }

  private wood(t: number, gain: number) {
    const a = this.ctx!;
    const o = a.createOscillator(), g = a.createGain();
    o.frequency.setValueAtTime(980, t);
    o.frequency.exponentialRampToValueAtTime(620, t + 0.04);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.07);
    o.connect(g).connect(this.music);
    o.start(t);
    o.stop(t + 0.08);
  }

  private thump(t: number, freq: number, gain: number, len: number, out: AudioNode = this.master) {
    const a = this.ctx!;
    const o = a.createOscillator(), g = a.createGain();
    o.frequency.setValueAtTime(freq * 2.2, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.7, t + len);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0006, t + len);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + len + 0.01);
  }

  private hiss(t: number, from: number, to: number, gain: number, len: number, q = 1.4) {
    const a = this.ctx!;
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = this.noise;
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0006, t + len);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random());
    s.stop(t + len);
  }

  private slide(t: number, from: number, to: number, gain: number, len: number, type: OscillatorType = 'triangle') {
    const a = this.ctx!;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0006, t + len);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + len);
  }

  react(events: GameEvent[]) {
    const a = this.ctx;
    if (!a || a.state !== 'running') return;
    const t = a.currentTime;
    for (const { kind, power } of events) {
      if (kind === 'jump') this.slide(t, 260 + power * 260, 520 + power * 620, 0.11, 0.13);
      else if (kind === 'land') { this.thump(t, 80 + power * 40, 0.12 + power * 0.3, 0.09); this.hiss(t, 1800, 500, 0.05 + power * 0.1, 0.07); }
      // 弹射的音高随力道走，闭着眼也知道这一下够不够高
      else if (kind === 'launch') { this.slide(t, 180, 420 + power * 1100, 0.24, 0.26); this.hiss(t, 500, 3800, 0.12 + power * 0.18, 0.32); }
      else if (kind === 'catch') { this.thump(t, 96, 0.4, 0.14); [0, 0.06, 0.12].forEach((d, i) => this.slide(t + d, 520 * 1.26 ** i, 530 * 1.26 ** i, 0.12, 0.22)); }
      else if (kind === 'press') this.hiss(t, 240, 1500, 0.32, 0.18, 0.8);
      else if (kind === 'release') this.hiss(t, 900, 260, 0.1, 0.2, 0.8);
      else if (kind === 'splash') { this.hiss(t, 2600, 380, 0.14 + power * 0.2, 0.3); this.slide(t, 700, 170, 0.12, 0.16, 'sine'); }
      else if (kind === 'leap') { this.hiss(t, 500, 3000, 0.24, 0.3); this.slide(t, 300, 980, 0.14, 0.22, 'sine'); }
      else if (kind === 'star' || kind === 'oil' || kind === 'mark') [0, 4, 7, 12].forEach((n, i) => this.slide(t + i * 0.055, 660 * 2 ** (n / 12), 662 * 2 ** (n / 12), 0.15, 0.4));
      else if (kind === 'die') { this.hiss(t, 2400, 160, 0.4, 0.34); [0, 0.05, 0.11, 0.19].forEach(d => this.thump(t + d, 150 - d * 300, 0.24, 0.07)); }
      else if (kind === 'exit') { this.thump(t, 70, 0.4, 0.2); [0, 7, 12, 16, 19].forEach((n, i) => this.slide(t + i * 0.075, 392 * 2 ** (n / 12), 394 * 2 ** (n / 12), 0.14, 0.6)); }
    }
  }
}
