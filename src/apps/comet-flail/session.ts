/** Orchestration that is independent of React: the title demo and the tutorial script. */
import { botInput, createBotMemory, type BotMemory } from './bot.ts';
import { chooseBoon, createRun, startEncounter } from './engine.ts';
import { HEAT_HOT } from './star.ts';
import type { GameEvent, InputFrame, RunState } from './types.ts';

/** A self-playing run shown behind the title. It never ends and never loses. */
export function createDemoRun(seed: number): RunState {
  const s = createRun('casual', seed);
  s.boons = { twin: 1, tail: 1 };
  startEncounter(s, 2);
  s.phase = 'fight';
  s.hero.invuln = 0;
  s.events.length = 0;
  return s;
}

export function keepDemoAlive(s: RunState, seed: number): RunState {
  // Topped up rather than made invulnerable, which would draw the watcher half transparent.
  s.hero.hp = s.hero.maxHp;
  if (s.phase === 'boon') {
    chooseBoon(s, s.offers[0]);
    if (s.encounter === 3 || s.encounter > 5) startEncounter(s, 4);
    return s;
  }
  if (s.phase === 'victory' || s.phase === 'defeat' || s.time > 150) return createDemoRun(seed);
  return s;
}

export interface TutorialProgress {
  step: number;
  travelled: number;
  /** Seconds since the last well-timed throw */
  sincePerfect: number;
  /** Seconds since any throw */
  sinceThrow: number;
  kills: number;
  demo: boolean;
  demoT: number;
  bot: BotMemory;
}

export function createTutorialProgress(): TutorialProgress {
  return { step: 0, travelled: 0, sincePerfect: 99, sinceThrow: 99, kills: 0, demo: false, demoT: 0, bot: createBotMemory() };
}

export const TUTORIAL_DONE = 4;

function advance(t: TutorialProgress): void {
  t.step += 1;
  t.demo = false;
  t.kills = 0;
}

/** Replaces the player's input while a demonstration is running */
export function tutorialDemoInput(s: RunState, t: TutorialProgress, dt: number): InputFrame {
  const input = botInput(s, t.bot, dt);
  t.demoT += dt;
  if (t.step === 0) {
    input.moveX = Math.cos(t.demoT * 3.2);
    input.moveY = Math.sin(t.demoT * 3.2);
    input.whirlHeld = false;
    input.whirlPress = false;
    t.bot.held = false;
  } else if (t.step === 1) {
    input.whirlHeld = true;
    input.whirlPress = !t.bot.held;
    input.moveX = 0;
    input.moveY = 0;
    t.bot.held = true;
  }
  return input;
}

export function updateTutorial(t: TutorialProgress, s: RunState, events: ReadonlyArray<GameEvent>, dt: number): void {
  if (t.step >= TUTORIAL_DONE) return;
  t.sincePerfect += dt;
  t.sinceThrow += dt;
  if (t.step === 0) {
    t.travelled += Math.hypot(s.hero.vx, s.hero.vy) * dt;
    if (t.travelled > 260) advance(t);
    return;
  }
  for (const e of events) {
    if (t.step === 1 && e.type === 'tier' && e.tier >= 2) {
      advance(t);
      break;
    }
    if (t.step === 2) {
      if (e.type === 'throw') {
        t.sinceThrow = 0;
        t.sincePerfect = e.perfect && e.heat >= HEAT_HOT * 0.45 ? 0 : 99;
      }
      if (e.type === 'kill' || (e.type === 'hit' && e.power >= 30)) {
        if (t.sincePerfect < 1.2) {
          advance(t);
          break;
        }
        // Never trap a player: smashing enough dummies with ordinary throws also passes.
        if (e.type === 'kill' && t.sinceThrow < 1.2) t.kills += 1;
        if (t.kills >= 5) {
          advance(t);
          break;
        }
      }
    }
    if (t.step === 3 && e.type === 'catch' && e.good) {
      advance(t);
      break;
    }
  }
}
