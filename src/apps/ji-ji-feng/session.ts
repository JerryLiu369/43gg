/** 与 React 无关的编排：标题演示局与带教脚本。 */
import { botActions, createBotMemory, type BotAction, type BotMemory } from './bot.ts';
import { TUTORIAL_STEPS } from './content.ts';
import { STEP, chooseBoon, createRun } from './engine.ts';
import type { GameEvent, RunState } from './types.ts';

/** 标题页背后自己打给自己看的一局：不会输，也不会存档 */
export function createDemoRun(seed: number): RunState {
  const s = createRun('casual', seed);
  s.stage = 'play';
  s.stageT = 0;
  s.hero.cheer = 55;
  s.events.length = 0;
  return s;
}

export function keepDemoAlive(s: RunState, seed: number): RunState {
  s.hero.hp = s.hero.maxHp;
  if (s.stage === 'boon') {
    if (s.offers.length > 0) chooseBoon(s, s.offers[0]);
    return s;
  }
  if (s.stage === 'victory' || s.stage === 'defeat' || s.time > 150) return createDemoRun(seed);
  return s;
}

export interface TutorialProgress {
  step: number;
  lanes: boolean[];
  hits: number;
  parries: number;
  demo: boolean;
  demoT: number;
  bot: BotMemory;
}

export const TUTORIAL_DONE = TUTORIAL_STEPS.length;

export function createTutorialProgress(): TutorialProgress {
  return { step: 0, lanes: [false, false, false, false], hits: 0, parries: 0, demo: false, demoT: 0, bot: createBotMemory('ace') };
}

function advance(t: TutorialProgress): void {
  t.step += 1;
  t.demo = false;
  t.lanes = [false, false, false, false];
  t.hits = 0;
  t.parries = 0;
}

/** 进入某一步时把台面摆好：最后一步直接把彩头充满 */
export function enterTutorialStep(t: TutorialProgress, s: RunState): void {
  if (t.step === 3) s.hero.cheer = 100;
}

/** 只按玩家真实动作推进步骤 */
export function updateTutorial(t: TutorialProgress, _s: RunState, events: ReadonlyArray<GameEvent>): void {
  if (t.step >= TUTORIAL_DONE) return;
  for (const e of events) {
    if (t.step === 0) {
      if (e.type === 'stray' || e.type === 'hit') t.lanes[e.lane] = true;
      if (t.lanes.every(Boolean)) {
        advance(t);
        return;
      }
    } else if (t.step === 1) {
      if (e.type === 'hit') {
        t.hits += 1;
        if (t.hits >= 4) {
          advance(t);
          return;
        }
      }
    } else if (t.step === 2) {
      if (e.type === 'hit' && e.kind === 'kill') {
        advance(t);
        return;
      }
    } else if (t.step === 3) {
      if (e.type === 'burst') {
        advance(t);
        return;
      }
    }
  }
}

/** 示范时替玩家出手 */
export function tutorialDemoActions(s: RunState, t: TutorialProgress): BotAction[] {
  t.demoT += STEP;
  return botActions(s, t.bot);
}

export function tutorialDemoBurst(t: TutorialProgress): boolean {
  return t.demo && t.step === 3;
}
