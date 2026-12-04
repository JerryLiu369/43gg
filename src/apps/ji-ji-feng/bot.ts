/**
 * 自动驾驶：标题演示、带教示范与单元测试共用同一套「只出敲击动作」的代码。
 */
import { random } from './core.ts';
import { STEP } from './engine.ts';
import type { Lane, RunState } from './types.ts';

/** `ace` 稳准；`casual` 像第一次上手的玩家，用来校验难度曲线 */
export type BotProfile = 'ace' | 'casual';

export interface BotMemory {
  profile: BotProfile;
  rng: number;
  /** 音符 id → 计划敲击时刻；null 表示这一板故意漏掉 */
  plan: Map<number, number | null>;
  fired: Set<number>;
  released: Set<number>;
}

export interface BotAction {
  lane: Lane;
  t: number;
  down: boolean;
}

export function createBotMemory(profile: BotProfile = 'ace', seed = 20261204): BotMemory {
  return { profile, rng: seed | 0, plan: new Map(), fired: new Set(), released: new Set() };
}

/** 这一步该敲什么：返回带曲谱时刻的按下 / 松开动作 */
export function botActions(s: RunState, m: BotMemory, horizon = STEP): BotAction[] {
  const out: BotAction[] = [];
  const casual = m.profile === 'casual';
  for (let i = s.cursor; i < s.notes.length; i += 1) {
    const n = s.notes[i];
    if (n.t > s.time + horizon + 0.3) break;
    if (n.done || n.cancelled) continue;
    if (!m.plan.has(n.id)) {
      let t: number | null;
      if (casual) {
        // 第一次上手：偶尔整板漏掉，手也不稳，重音还会慢半拍
        if (random(m) < 0.16) t = null;
        else t = n.t + (random(m) - 0.5) * 0.18 + (random(m) < 0.2 ? 0.14 : 0);
      } else t = n.t + (random(m) - 0.5) * 0.012;
      m.plan.set(n.id, t);
    }
    const planned = m.plan.get(n.id);
    if (planned === null || planned === undefined) continue;
    if (!m.fired.has(n.id) && planned <= s.time + horizon) {
      m.fired.add(n.id);
      out.push({ lane: n.lane, t: planned, down: true });
    }
    if (n.kind === 'roll' && m.fired.has(n.id) && !m.released.has(n.id) && s.time + horizon >= n.t + n.dur - 0.02) {
      m.released.add(n.id);
      out.push({ lane: n.lane, t: n.t + n.dur, down: false });
    }
  }
  return out;
}

/** 彩头满了就立刻叫好 */
export function botWantsBurst(s: RunState): boolean {
  return s.stage === 'play' && s.hero.cheer >= 100 && s.hero.burst <= 0;
}
