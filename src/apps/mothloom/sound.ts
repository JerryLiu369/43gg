import type { Stitch } from './loom';

export class Harp {
  context?: AudioContext;
  start() {
    if (!window.AudioContext) return;
    this.context ??= new AudioContext();
    if (this.context.state === 'suspended') void this.context.resume();
  }
  play(note: number, delay = 0, duration = 0.7, power = 0.09, pan = 0) {
    const a = this.context;
    if (!a || a.state === 'closed') return;
    const time = a.currentTime + delay;
    const stereo = a.createStereoPanner();
    stereo.pan.value = pan;
    stereo.connect(a.destination);
    for (const [ratio, vol] of [
      [1, 1],
      [2.01, 0.24],
      [3.98, 0.08],
    ]) {
      const voice = a.createOscillator(),
        gain = a.createGain();
      voice.type = 'sine';
      voice.frequency.value = 220 * 2 ** (note / 12) * ratio;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(vol * power, time + 0.009);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration / Math.sqrt(ratio));
      voice.connect(gain).connect(stereo);
      voice.start(time);
      voice.stop(time + duration);
    }
  }
  sew(s: Stitch, n: number) {
    const pan = n < 8 ? -0.65 : 0.65,
      root = [12, 9, 5, 7, 4, 2, 0, -3][n % 8];
    this.play(root, 0, 0.78, 0.125, pan);
    if (s.snapped.length) {
      this.play(-8, 0.04, 0.115, 0.14, pan);
      this.play(26, 0.05, 0.065, 0.05, pan);
    }
    if (s.flipped.length) this.play(root + 7, 0.19, 1, 0.09, -pan);
    if (s.wheel) [0, 4, 7, 12].forEach((m, i) => this.play(m, 0.07 * i, 0.86, 0.05));
    if (s.flower) this.play(root + 12, 0.31, 1.2, 0.07);
    if (!s.next.buds)
      [-12, 0, 4, 7, 11, 16].forEach((m, i) => this.play(m, 0.36 + 0.106 * i, 2.5, 0.085));
  }
  close() {
    void this.context?.close();
    this.context = undefined;
  }
}
