type Cue = 'board' | 'off' | 'ready' | 'error' | 'go' | 'arrive' | 'win' | 'final' | 'undo' | 'click';

const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);

// 六八拍。低音、拨弦与山谷对面的应答共用一条和声线。
const seasons = [
  {
    beat: 0.37,
    bass: [48, 41, 43, 48, 45, 41, 43, 48],
    melody: [[64, 67, 72], [69], [62, 64, 67], [], [72, 76, 79], [77, 76], [74, 71, 67], [72]],
  },
  {
    beat: 0.43,
    bass: [45, 40, 41, 48, 45, 41, 43, 45],
    melody: [[69, 72, 76], [71, 67], [69, 67, 65], [], [64, 69, 72], [69], [67, 71, 74], [72, 69]],
  },
  {
    beat: 0.49,
    bass: [38, 41, 48, 43, 38, 41, 43, 48],
    melody: [[74, 76, 81], [], [79, 76, 72], [74], [69, 72, 74], [76, 77], [74, 71], [72]],
  },
];

export class AlpineSound {
  private context?: AudioContext;
  private mix!: GainNode;
  private output!: GainNode;
  private noise!: AudioBuffer;
  private muted = false;
  private landscape = 0;
  private bar = 0;
  private timer?: number;
  private nextBar = 0;

  unlock() {
    if (this.muted || !window.AudioContext) return;
    if (!this.context) {
      try {
        const ctx = new AudioContext();
        this.context = ctx;
        this.mix = ctx.createGain();
        this.output = ctx.createGain();
        this.output.gain.value = 0.67;
        this.mix.connect(this.output).connect(ctx.destination);
        // 两道石壁的短回声，不反馈，以免连续点选时尾音糊在一起。
        for (const [seconds, volume] of [
          [0.101, 0.105],
          [0.283, 0.052],
        ]) {
          const delay = ctx.createDelay();
          const level = ctx.createGain();
          delay.delayTime.value = seconds;
          level.gain.value = volume;
          this.mix.connect(delay).connect(level).connect(this.output);
        }
        this.noise = ctx.createBuffer(1, 2 * ctx.sampleRate, ctx.sampleRate);
        const samples = this.noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1;
        document.addEventListener('visibilitychange', this.visibility);
        this.nextBar = ctx.currentTime + 0.37;
        this.schedule();
      } catch {
        this.dispose();
        return;
      }
    }
    if (this.context.state !== 'running') void this.context.resume().catch(() => {});
  }

  private visibility = () => {
    const ctx = this.context;
    if (ctx) void (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
  };

  mute(value: boolean) {
    this.muted = value;
    if (this.context) this.output.gain.setTargetAtTime(value ? 0 : 0.67, this.context.currentTime, 0.008);
  }

  season(n: number) {
    if (seasons[n] && n !== this.landscape) {
      this.landscape = n;
      this.bar = 0;
    }
  }

  dispose() {
    document.removeEventListener('visibilitychange', this.visibility);
    window.clearTimeout(this.timer);
    if (this.context) void this.context.close().catch(() => {});
    this.context = undefined;
  }

  private voice(start: number, duration: number, volume: number, attack: number, source: AudioNode) {
    const env = this.context!.createGain();
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(volume, start + attack);
    env.gain.exponentialRampToValueAtTime(0.00005, start + duration);
    source.connect(env).connect(this.mix);
  }

  private tone(t: number, f: number, duration: number, volume: number, end = f, attack = 0.005) {
    const osc = this.context!.createOscillator();
    osc.frequency.setValueAtTime(f, t);
    if (end !== f) osc.frequency.exponentialRampToValueAtTime(end, t + duration * 0.65);
    this.voice(t, duration, volume, attack, osc);
    osc.start(t);
    osc.stop(t + duration);
  }

  private air(t: number, center: number, duration: number, volume: number, attack = 0.008) {
    const ctx = this.context!;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = center;
    filter.Q.value = 1.4;
    source.connect(filter);
    this.voice(t, duration, volume, attack, filter);
    source.start(t);
    source.stop(t + duration);
  }

  private bell(t: number, note: number, volume: number, tail = 1.35) {
    const f = hz(note);
    this.tone(t, f, tail, volume);
    this.tone(t, f * 2.006, tail * 0.64, volume * 0.32);
    this.tone(t, f * 2.71, tail * 0.17, volume * 0.16);
  }

  private schedule = () => {
    const ctx = this.context!;
    const now = ctx.currentTime;
    if (!this.muted && ctx.state === 'running' && this.nextBar < now + 0.15) {
      const { beat, bass, melody } = seasons[this.landscape];
      const t = Math.max(this.nextBar, now + 0.02);
      const i = this.bar % bass.length;
      const answer = this.bar >= bass.length;
      const low = hz(bass[i]);
      this.tone(t, low, beat * 5, 0.067, low, 0.025);
      this.tone(t, low * 2, beat * 2, 0.023);
      this.tone(t + beat * 3, low * 1.5, beat * 3, 0.038);
      melody[i].forEach((note, step) => {
        const at = t + beat * (answer ? [0, 2, 3] : [0, 1, 3])[step];
        if (answer && step === 1) note -= 12;
        const f = hz(note);
        if (this.landscape === 2) this.bell(at, note, 0.032, 2);
        else {
          this.tone(at, f, 1.4, 0.047, f, this.landscape ? 0.11 : 0.018);
          this.tone(at, f * 2.001, 0.69, 0.009);
        }
      });
      if (i === 3 && !answer) {
        this.air(t, 510, 1.95, 0.045, 0.86);
        if (!this.landscape) {
          this.tone(t + 0.31, 1400, 0.16, 0.012, 2150, 0.033);
          this.tone(t + 0.48, 1800, 0.28, 0.01, 1260, 0.042);
        }
      }
      this.bar = (this.bar + 1) % (bass.length * 2);
      this.nextBar = t + beat * 6;
    }
    const wait =
      this.muted || ctx.state !== 'running' ? 250 : Math.max(75, (this.nextBar - now) * 1000 - 115);
    this.timer = window.setTimeout(this.schedule, wait);
  };

  play(event: Cue, weight = 1) {
    if (!this.context || this.muted) return;
    const t = this.context.currentTime + 0.006;
    switch (event) {
      case 'board':
      case 'off': {
        const up = event === 'board';
        const f = hz([48, 72, 69, 67, 64, 60][weight] ?? 60);
        this.air(t, 1120, 0.115, 0.135);
        this.tone(t, up ? f * 0.7 : f, 0.17, 0.16, up ? f : f * 0.65);
        if (up) this.tone(t + 0.04, f * 0.53, 0.26, 0.13, f * 0.5);
        break;
      }
      case 'ready':
        this.tone(t, 710, 0.048, 0.11, 380);
        this.bell(t + 0.046, 76, 0.077, 0.62);
        this.bell(t + 0.123, 79, 0.055, 0.65);
        break;
      case 'error':
        this.tone(t, 196, 0.18, 0.13, 151);
        this.tone(t + 0.095, 165, 0.23, 0.13, 123);
        break;
      case 'go':
        this.air(t, 1870, 0.24, 0.23);
        this.tone(t, 96, 0.28, 0.22, 64);
        this.air(t, 360, 1.59, 0.18, 0.7);
        this.tone(t, 86, 1.58, 0.061, 156, 0.62);
        // 等距索轮依次越过接缝，缓起、匀速、缓停。
        for (let i = 1; i < 19; i++) {
          const tick = t + (1.58 * Math.acos(1 - (2 * i) / 19)) / Math.PI;
          this.tone(tick, i % 2 ? 346 : 266, 0.067, 0.041, 120);
          this.air(tick, 1550, 0.045, 0.055);
        }
        this.air(t + 1.36, 1210, 0.24, 0.165, 0.08);
        break;
      case 'arrive':
      case 'win':
      case 'final': {
        const melody =
          event === 'arrive'
            ? [79, 72]
            : event === 'win'
              ? [72, 76, 79, 84]
              : [72, 76, 79, 84, 81, 79, 76, 84];
        this.tone(t, 128, 0.28, 0.2, 73);
        melody.forEach((note, i) => this.bell(t + i * 0.155, note, 0.097));
        if (event === 'final') {
          [48, 55, 64, 67].forEach((note) => this.tone(t + 1.08, hz(note), 2.85, 0.086, hz(note), 0.12));
          this.nextBar = t + 3.7;
        }
        break;
      }
      case 'undo':
        this.air(t, 920, 0.27, 0.115, 0.115);
        this.tone(t, 660, 0.27, 0.093, 330);
        break;
      case 'click':
        this.tone(t, 573, 0.075, 0.106, 365);
    }
  }
}
