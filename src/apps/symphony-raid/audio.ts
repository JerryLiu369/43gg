import type { HeroClassId, SimEvent } from './types.ts';

// D minor -> Bb major -> G minor -> A7 (8 bars = 32 beats = 64 eighth-steps in 16s)
const BASS_NOTES_MIDI = [
  // Bars 1-2: Dm
  38, 38, 45, 50, 38, 38, 45, 48,
  38, 38, 45, 50, 38, 41, 45, 48,
  // Bars 3-4: Bbmaj7
  34, 34, 41, 46, 34, 34, 41, 45,
  34, 34, 41, 46, 34, 38, 41, 45,
  // Bars 5-6: Gm7
  43, 43, 50, 55, 43, 43, 50, 53,
  43, 43, 50, 55, 43, 46, 50, 53,
  // Bars 7-8: A7sus4 -> A7 turnaround
  33, 33, 40, 45, 33, 33, 40, 47,
  33, 37, 40, 45, 49, 45, 40, 37,
];

const ARP_CHORDS_MIDI: ReadonlyArray<ReadonlyArray<number>> = [
  [62, 65, 69, 74], // Dm9
  [62, 65, 69, 76],
  [58, 62, 65, 72], // Bbmaj9
  [58, 62, 69, 74],
  [55, 58, 62, 69], // Gm9
  [55, 62, 65, 70],
  [57, 62, 64, 69], // A7sus4
  [57, 61, 64, 73], // A7
];

const ORGAN_LEAD_MIDI = [
  74, -1, 77, 76, 74, -1, 69, -1,
  74, 76, 77, 81, 79, -1, 76, -1,
  74, -1, 70, -1, 72, 74, 77, -1,
  76, -1, 74, 72, 69, -1, -1, -1,
  70, -1, 74, -1, 79, -1, 77, 74,
  76, -1, 74, 70, 69, -1, 67, -1,
  69, -1, 73, -1, 76, -1, 81, -1,
  85, 81, 76, 73, 76, -1, -1, -1,
];

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class SymphonyAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted: boolean;
  private lastMusicEighth = -1;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.24;
        this.masterGain.connect(this.ctx.destination);
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : 0.24,
        this.ctx.currentTime,
        0.03,
      );
    }
  }

  public resetMeasureTracking(): void {
    this.lastMusicEighth = -1;
  }

  /**
   * Advances the 120 BPM 8-bar 4-stem procedural soundtrack synced to simulation `tick` (0..959).
   * Each active Hero Class in the current timeline unmutes its dedicated symphonic stem!
   */
  public syncSymphonicStems(
    tick: number,
    activeClasses: ReadonlySet<HeroClassId>,
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    // 960 ticks = 16s = 64 eighth notes -> 15 ticks per eighth note!
    const eighthIdx = Math.floor(tick / 15) % 64;
    if (eighthIdx === this.lastMusicEighth) return;
    this.lastMusicEighth = eighthIdx;

    const barIdx = Math.floor(eighthIdx / 8) % 8;
    const now = ctx.currentTime;

    // Stem 1: Bastion -> Warm Cello / Horn Bassline
    if (activeClasses.has('bastion')) {
      const midi = BASS_NOTES_MIDI[eighthIdx] ?? 38;
      this.playTone(ctx, midiToHz(midi), 'sawtooth', 0.085, 0.21, now, 340);
    }

    // Stem 2: Marksman -> Plucked Harp / Synth Arpeggio
    if (activeClasses.has('marksman')) {
      const chord = ARP_CHORDS_MIDI[barIdx] ?? ARP_CHORDS_MIDI[0];
      const note = chord[eighthIdx % chord.length];
      this.playTone(ctx, midiToHz(note), 'triangle', 0.065, 0.16, now, 2200);
      // Sub-sixteenth grace note when chord peaks
      if (eighthIdx % 2 === 1) {
        const upper = chord[(eighthIdx + 2) % chord.length] + 12;
        this.playTone(ctx, midiToHz(upper), 'sine', 0.035, 0.11, now + 0.12, 2600);
      }
    }

    // Stem 3: Cantor -> Shimmering Choir / Celesta Pad on bar & half-bar boundaries
    if (activeClasses.has('cantor') && eighthIdx % 4 === 0) {
      const chord = ARP_CHORDS_MIDI[barIdx] ?? ARP_CHORDS_MIDI[0];
      for (let i = 0; i < 3; i++) {
        this.playTone(
          ctx,
          midiToHz(chord[i]),
          'sine',
          0.042,
          0.85,
          now + i * 0.02,
          1600,
        );
      }
    }

    // Stem 4: Arcanist -> Cathedral Organ Lead Melody
    if (activeClasses.has('arcanist')) {
      const leadMidi = ORGAN_LEAD_MIDI[eighthIdx] ?? -1;
      if (leadMidi > 0) {
        this.playTone(ctx, midiToHz(leadMidi), 'square', 0.045, 0.24, now, 1500);
        this.playTone(ctx, midiToHz(leadMidi - 12), 'triangle', 0.038, 0.24, now, 1200);
      }
    }
  }

  private playTone(
    ctx: AudioContext,
    freq: number,
    type: OscillatorType,
    peakGain: number,
    duration: number,
    startTime: number,
    cutoffHz = 2800,
  ): void {
    if (!this.masterGain) return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  public playEvents(events: ReadonlyArray<SimEvent>): void {
    if (this.muted || events.length === 0) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    let playedLight = 0;
    for (const ev of events) {
      switch (ev.type) {
        case 'hero_attack': {
          if (playedLight++ < 2) {
            this.playTone(ctx, 145 + Math.random() * 20, 'triangle', 0.08, 0.1, now, 900);
          }
          break;
        }
        case 'hero_skill': {
          this.playTone(ctx, 392, 'triangle', 0.11, 0.22, now, 2400);
          this.playTone(ctx, 587.3, 'sine', 0.09, 0.26, now + 0.04, 3000);
          break;
        }
        case 'boss_melee_slash': {
          this.playTone(ctx, 82.41, 'sawtooth', 0.15, 0.34, now, 620);
          this.playTone(ctx, 164.81, 'triangle', 0.1, 0.28, now + 0.02, 1400);
          break;
        }
        case 'backstab_crit': {
          if (playedLight++ < 2) {
            this.playTone(ctx, 880, 'sine', 0.075, 0.12, now, 3600);
            this.playTone(ctx, 1174.6, 'triangle', 0.06, 0.14, now + 0.03, 3800);
          }
          break;
        }
        case 'beam_reflect': {
          this.playTone(ctx, 523.25, 'sawtooth', 0.1, 0.18, now, 2600);
          this.playTone(ctx, 1046.5, 'sine', 0.08, 0.22, now + 0.03, 3600);
          break;
        }
        case 'gate_split': {
          if (playedLight++ < 2) {
            this.playTone(ctx, 659.25, 'sine', 0.055, 0.11, now, 3200);
          }
          break;
        }
        case 'seal_shatter': {
          // Thunderous D-major harmonic shatter!
          for (const [idx, midi] of [50, 57, 62, 69, 74].entries()) {
            this.playTone(ctx, midiToHz(midi), 'sawtooth', 0.11, 0.55, now + idx * 0.03, 2800);
          }
          break;
        }
        case 'meteor_soaked': {
          this.playTone(ctx, 220, 'triangle', 0.13, 0.32, now, 1200);
          this.playTone(ctx, 440, 'sine', 0.1, 0.38, now + 0.05, 2400);
          break;
        }
        case 'causal_revive': {
          for (const [idx, midi] of [62, 66, 69, 74, 78].entries()) {
            this.playTone(ctx, midiToHz(midi), 'sine', 0.09, 0.42, now + idx * 0.04, 3400);
          }
          break;
        }
        case 'boss_phase_break': {
          this.playTone(ctx, 110, 'sawtooth', 0.16, 0.6, now, 900);
          this.playTone(ctx, 293.66, 'sawtooth', 0.12, 0.55, now + 0.06, 2000);
          break;
        }
        case 'player_hurt': {
          this.playTone(ctx, 118, 'sawtooth', 0.12, 0.16, now, 650);
          break;
        }
        case 'loop_rewind': {
          this.resetMeasureTracking();
          for (const [idx, midi] of [74, 69, 65, 62, 57].entries()) {
            this.playTone(ctx, midiToHz(midi), 'triangle', 0.085, 0.18, now + idx * 0.045, 2400);
          }
          break;
        }
        case 'boss_defeated': {
          // Picardy Third D-Major Grand Finale Chord!
          for (const [idx, midi] of [50, 57, 62, 66, 69, 74, 81].entries()) {
            this.playTone(ctx, midiToHz(midi), 'triangle', 0.11, 1.1, now + idx * 0.055, 3400);
          }
          break;
        }
        case 'raid_defeat': {
          for (const [idx, midi] of [57, 55, 53, 50].entries()) {
            this.playTone(ctx, midiToHz(midi), 'sawtooth', 0.09, 0.48, now + idx * 0.11, 1000);
          }
          break;
        }
      }
    }
  }

  public playUiSelect(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playTone(ctx, 587.33, 'sine', 0.06, 0.09, ctx.currentTime, 2400);
  }

  public dispose(): void {
    if (this.ctx) {
      const c = this.ctx;
      this.ctx = null;
      this.masterGain = null;
      c.close().catch(() => {});
    }
  }
}
