/** 本地存档：命名空间 `43gg.ji_ji_feng.*`，损坏或被拒时安全回退。 */
import { ACTS, BOON_DEFS, BOON_IDS, DIFFICULTY_DEFS } from './content.ts';
import type { BoonId, Checkpoint, Difficulty } from './types.ts';

export const JJF_META_KEY = '43gg.ji_ji_feng.meta.v1';
export const JJF_RUN_KEY = '43gg.ji_ji_feng.run.v1';

export interface JiJiFengMeta {
  version: 1;
  preferredDifficulty: Difficulty;
  tutorialCompleted: boolean;
  muted: boolean;
  /** 判定偏移（毫秒）：蓝牙耳机等输出延迟大时往上调 */
  offsetMs: number;
  runs: number;
  victories: number;
  bestScore: number;
  bestCombo: number;
  /** 最远唱到第几折（1..3），0 表示还没开过台 */
  furthest: number;
  /** 最快通关用时（秒），0 表示没有 */
  bestTime: number;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function browserStore(): Store | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function defaultMeta(): JiJiFengMeta {
  return {
    version: 1,
    preferredDifficulty: 'standard',
    tutorialCompleted: false,
    muted: false,
    offsetMs: 0,
    runs: 0,
    victories: 0,
    bestScore: 0,
    bestCombo: 0,
    furthest: 0,
    bestTime: 0,
  };
}

function count(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : 0;
}

function isDifficulty(v: unknown): v is Difficulty {
  return typeof v === 'string' && Object.hasOwn(DIFFICULTY_DEFS, v);
}

function parseJson(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function parseMeta(raw: string | null): JiJiFengMeta {
  const base = defaultMeta();
  const v = parseJson(raw);
  if (!v || v.version !== 1) return base;
  return {
    version: 1,
    preferredDifficulty: isDifficulty(v.preferredDifficulty) ? v.preferredDifficulty : 'standard',
    tutorialCompleted: v.tutorialCompleted === true,
    muted: v.muted === true,
    offsetMs: Math.max(-150, Math.min(250, Math.round(count(v.offsetMs)))),
    runs: Math.floor(count(v.runs)),
    victories: Math.floor(count(v.victories)),
    bestScore: Math.floor(count(v.bestScore)),
    bestCombo: Math.floor(count(v.bestCombo)),
    furthest: Math.min(ACTS.length, Math.floor(count(v.furthest))),
    bestTime: count(v.bestTime),
  };
}

export function parseCheckpoint(raw: string | null): Checkpoint | null {
  const v = parseJson(raw);
  if (!v || v.version !== 1 || !isDifficulty(v.difficulty)) return null;
  const act = v.act;
  if (typeof act !== 'number' || !Number.isInteger(act) || act < 0 || act >= ACTS.length) return null;
  if (typeof v.hp !== 'number' || !(v.hp > 0)) return null;
  const boons: Partial<Record<BoonId, number>> = {};
  const saved = v.boons && typeof v.boons === 'object' ? (v.boons as Record<string, unknown>) : {};
  for (const id of BOON_IDS) {
    const level = Math.min(BOON_DEFS[id].max, Math.floor(count(saved[id])));
    if (level > 0) boons[id] = level;
  }
  return {
    version: 1,
    difficulty: v.difficulty,
    seed: Math.trunc(Number(v.seed)) || 1,
    rng: Math.trunc(Number(v.rng)) || 1,
    act,
    hp: v.hp,
    maxHp: typeof v.maxHp === 'number' && v.maxHp > 0 ? v.maxHp : DIFFICULTY_DEFS[v.difficulty].heroHp,
    score: Math.floor(count(v.score)),
    perfects: Math.floor(count(v.perfects)),
    goods: Math.floor(count(v.goods)),
    misses: Math.floor(count(v.misses)),
    parries: Math.floor(count(v.parries)),
    rolls: Math.floor(count(v.rolls)),
    bestCombo: Math.floor(count(v.bestCombo)),
    boons,
    time: count(v.time),
  };
}

export function loadMeta(store: Store | null = browserStore()): JiJiFengMeta {
  try {
    return parseMeta(store?.getItem(JJF_META_KEY) ?? null);
  } catch {
    return defaultMeta();
  }
}

export function saveMeta(meta: JiJiFengMeta, store: Store | null = browserStore()): void {
  try {
    store?.setItem(JJF_META_KEY, JSON.stringify(meta));
  } catch {
    // 存储已满或被禁用：本局不落盘即可。
  }
}

export function loadCheckpoint(store: Store | null = browserStore()): Checkpoint | null {
  try {
    return parseCheckpoint(store?.getItem(JJF_RUN_KEY) ?? null);
  } catch {
    return null;
  }
}

export function saveCheckpoint(cp: Checkpoint | null, store: Store | null = browserStore()): void {
  try {
    if (cp) store?.setItem(JJF_RUN_KEY, JSON.stringify(cp));
    else store?.removeItem(JJF_RUN_KEY);
  } catch {
    // 同 saveMeta。
  }
}
