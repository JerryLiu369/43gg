import type { EventKind } from './engine.ts';

export function soundtrack() {
  let ctx: AudioContext | undefined;
  let out: GainNode;
  let beat = 0,
    next = 0,
    last = 0;
  function wake() {
    if (!window.AudioContext) return;
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createGain();
      out.gain.value = 0.28;
      out.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
  }
  function note(
    pitch: number,
    duration = 0.14,
    delay = 0,
    volume = 0.15,
    wave: OscillatorType = 'triangle',
    slide = 0,
  ) {
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator(),
      amp = ctx.createGain();
    const hz = 440 * 2 ** ((pitch - 69) / 12);
    osc.frequency.setValueAtTime(hz, start);
    osc.frequency.exponentialRampToValueAtTime(hz * 2 ** (slide / 12), start + duration);
    osc.type = wave;
    amp.gain.setValueAtTime(0, start);
    amp.gain.linearRampToValueAtTime(volume, start + 0.009);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(amp);
    amp.connect(out);
    osc.start(start);
    osc.stop(start + duration);
  }
  function event(kind: EventKind, stars: number) {
    if (!ctx) return;
    if (kind === 'jump') note(58, 0.28, 0, 0.22, 'sine', 19);
    if (kind === 'star') note([76, 79, 81, 84, 86, 88, 91, 93][(stars - 1) % 8], 0.24, 0, 0.1, 'square');
    if (kind === 'rush' || kind === 'finish' || kind === 'perfect') {
      const song =
        kind === 'finish'
          ? [67, 72, 76, 79, 84, 79, 88]
          : kind === 'perfect'
            ? [76, 84]
            : [72, 76, 79, 84, 88];
      song.forEach((n, i) => note(n, 0.4, i * 0.075, 0.22));
    }
    if (kind === 'bump' || kind === 'land')
      note(kind === 'land' ? 45 : 52, 0.18, 0, 0.18, 'triangle', -16);
  }
  function music(rush: boolean, id: number) {
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now - last > 0.3) next = now;
    last = now;
    const notes = [
      72, 76, 79, 83, 84, 0, 79, 0, 76, 79, 81, 0, 76, 0, 74, 0, 69, 72, 76, 79, 81, 0, 76, 0, 74, 0, 71,
      74, 67, 0, 71, 0,
    ];
    while (next < now + 0.1) {
      const root = [48, 45, 41, 43][(beat >> 3) % 4] + id * 2;
      if (!(beat % 2)) note(root + (beat % 4 ? 7 : 0), 0.23, next - now, 0.25);
      const melody = notes[beat % 32];
      if (melody) note(melody + id * 2, 0.28, next - now, 0.052, 'square');
      if (rush) note(root + 24, 0.08, next - now, 0.095, 'sine');
      next += rush ? 0.117 : 0.139;
      beat++;
    }
  }
  return {
    wake,
    event,
    music,
    reset() {
      beat = 0;
      next = ctx?.currentTime ?? 0;
    },
    mute(value: boolean) {
      if (ctx) out.gain.setTargetAtTime(value ? 0 : 0.28, ctx.currentTime, 0.01);
    },
    close() {
      void ctx?.close();
    },
  };
}
