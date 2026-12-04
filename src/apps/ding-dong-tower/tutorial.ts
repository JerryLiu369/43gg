/** 带教局脚本：四步实战带教，每一步摆好客人、盯着他们被接走就进入下一步。纯逻辑，不碰界面。 */
import { TUTORIAL_DONE } from './content.ts';
import { spawnPassenger } from './engine.ts';
import type { RunState } from './types.ts';

export interface TutorialProgress {
  step: number;
  /** 这一步的客人摆好了没有 */
  ready: boolean;
  targetIds: number[];
}

export function createTutorialProgress(): TutorialProgress {
  return { step: 0, ready: false, targetIds: [] };
}

/** 这一步要玩家注意的楼层，-1 表示没有 */
export function tutorialFocusFloor(p: TutorialProgress): number {
  switch (p.step) {
    case 0:
      return 2;
    case 1:
      return 0;
    case 2:
      return 1;
    default:
      return -1;
  }
}

function stateOf(s: RunState, id: number): string {
  const p = s.passengers.find((x) => x.id === id);
  return p ? p.state : 'done';
}

export function updateTutorial(s: RunState, p: TutorialProgress): void {
  if (p.step >= TUTORIAL_DONE || s.phase !== 'tutorial') return;

  if (!p.ready) {
    p.ready = true;
    p.targetIds = [];
    if (p.step === 0) {
      p.targetIds.push(spawnPassenger(s, 2, 3, 'worker'));
    } else if (p.step === 1) {
      p.targetIds.push(spawnPassenger(s, 0, 3, 'worker'));
      p.targetIds.push(spawnPassenger(s, 0, 2, 'worker'));
    } else if (p.step === 2) {
      p.targetIds.push(spawnPassenger(s, 1, 0, 'courier'));
    } else if (p.step === 3) {
      p.targetIds.push(spawnPassenger(s, 1, 3, 'boss'));
      p.targetIds.push(spawnPassenger(s, 2, 0, 'mover'));
    }
    return;
  }

  const all = (pred: (id: number) => boolean) => p.targetIds.length > 0 && p.targetIds.every(pred);
  let advance = false;
  if (p.step === 0 || p.step === 2) {
    // 目标：把客人接上车
    advance = all((id) => stateOf(s, id) !== 'waiting');
  } else if (p.step === 1) {
    // 目标：让这两位都被送到
    advance = all((id) => stateOf(s, id) === 'done');
  } else if (p.step === 3) {
    // 目标：老板和搬家工都下车
    advance = all((id) => stateOf(s, id) === 'done');
  }
  if (advance) {
    p.step += 1;
    p.ready = false;
    p.targetIds = [];
  }
}
