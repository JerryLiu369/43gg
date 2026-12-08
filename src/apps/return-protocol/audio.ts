import type { GameEvent } from './engine.ts';

export class PostAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private lastCatch = 0;
  private beat = 0;
  private nextBeat = 0;
  enabled = false;

  async unlock() {
    try {
      if (!this.context) {
        this.context = new AudioContext();
        this.master = this.context.createGain();
        this.master.gain.value = 0.16;
        this.master.connect(this.context.destination);
      }
      if (this.context.state === 'suspended') await this.context.resume();
    } catch { this.enabled = false; }
  }

  private tone(frequency: number, duration: number, type: OscillatorType, volume: number, slide = 1) {
    const c = this.context;
    if (!this.enabled || !c || c.state !== 'running' || !this.master) return;
    const o = c.createOscillator();
    const gain = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(frequency, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, frequency * slide), c.currentTime + duration);
    gain.gain.setValueAtTime(volume, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
    o.connect(gain); gain.connect(this.master);
    o.onended = () => { o.disconnect(); gain.disconnect(); };
    o.start(); o.stop(c.currentTime + duration);
  }

  play(event: GameEvent, count: number) {
    if (!this.enabled || !this.context) return;
    const now = this.context.currentTime;
    if (event === 'catch') {
      if (now - this.lastCatch < 0.045) return;
      this.lastCatch = now;
      this.tone(320 * Math.pow(2, (count % 12) / 12), 0.095, 'sine', 0.5, 1.6);
    } else if (event === 'send' || event === 'mega') {
      this.tone(event === 'mega' ? 160 : 240, 0.4, 'sawtooth', 0.45, 0.2);
      this.tone(740, 0.2, 'triangle', 0.5, 0.45);
    } else if (event === 'kill') {
      this.tone(100, 0.25, 'sawtooth', 0.45, 0.2);
      this.tone(880, 0.2, 'sine', 0.4, 1.5);
    } else if (event === 'hurt' || event === 'overheat') {
      this.tone(170, 0.4, 'square', 0.3, 0.3);
    } else if (event === 'clear') {
      for (const f of [261.6, 329.6, 392, 523.2]) this.tone(f, 0.8, 'sine', 0.25);
    } else if (event === 'pulse') this.tone(180, 0.5, 'sine', 0.8, 4);
  }

  tick(playing: boolean) {
    const c = this.context;
    if (!this.enabled || !c || !playing) { this.nextBeat = 0; return; }
    if (c.currentTime < this.nextBeat) return;
    this.nextBeat = c.currentTime + 0.23;
    const bass = [65.4, 65.4, 98, 65.4, 82.4, 82.4, 110, 98];
    if (this.beat % 2 === 0) this.tone(bass[Math.floor(this.beat / 2) % bass.length], 0.18, 'triangle', 0.23);
    if (this.beat % 4 === 0) this.tone(100, 0.1, 'sine', 0.35, 0.3);
    if (this.beat % 4 === 2) this.tone(470, 0.045, 'triangle', 0.10, 0.35);
    this.beat++;
  }

  dispose() {
    this.enabled = false;
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {});
    this.context = null;
    this.master = null;
  }
}
