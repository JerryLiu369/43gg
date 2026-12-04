/** 本地存档：命名空间 `43gg.ding_dong_tower.*`，损坏或被拒时安全回退。 */
import { DIFFICULTY_DEFS, UPGRADE_DEFS, UPGRADE_IDS } from './content.ts';
import type { Checkpoint, Difficulty, Totals, UpgradeId } from './types.ts';

export const DDT_META_KEY = '43gg.ding_dong_tower.meta.v1';
export const DDT_RUN_KEY = '43gg.ding_dong_tower.run.v1';

export interface DingDongMeta {
  version: 1;
  preferredDifficulty: Difficulty;
  tutorialCompleted: boolean;
  muted: boolean;
  runs: number;
  /** 撑过第七天的次数 */
  victories: number;
  bestTips: number;
  /** 最远营业到第几天 */
  bestDay: number;
  bestCombo: number;
  totalDelivered: number;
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

export function defaultMeta(): DingDongMeta {
  return {
    version: 1,
    preferredDifficulty: 'standard',
    tutorialCompleted: false,
    muted: false,
    runs: 0,
    victories: 0,
    bestTips: 0,
    bestDay: 0,
    bestCombo: 0,
    totalDelivered: 0,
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

export function parseMeta(raw: string | null): DingDongMeta {
  const base = defaultMeta();
  const v = parseJson(raw);
  if (!v || v.version !== 1) return base;
  return {
    version: 1,
    preferredDifficulty: isDifficulty(v.preferredDifficulty) ? v.preferredDifficulty : 'standard',
    tutorialCompleted: v.tutorialCompleted === true,
    muted: v.muted === true,
    runs: Math.floor(count(v.runs)),
    victories: Math.floor(count(v.victories)),
    bestTips: Math.floor(count(v.bestTips)),
    bestDay: Math.floor(count(v.bestDay)),
    bestCombo: Math.floor(count(v.bestCombo)),
    totalDelivered: Math.floor(count(v.totalDelivered)),
  };
}

function parseTotals(v: unknown): Totals {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  return {
    delivered: Math.floor(count(o.delivered)),
    stormed: Math.floor(count(o.stormed)),
    tips: Math.floor(count(o.tips)),
    days: Math.floor(count(o.days)),
  };
}

export function parseCheckpoint(raw: string | null): Checkpoint | null {
  const v = parseJson(raw);
  if (!v || v.version !== 1 || !isDifficulty(v.difficulty)) return null;
  const day = v.day;
  if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 999) return null;
  const hearts = v.hearts;
  if (typeof hearts !== 'number' || !Number.isFinite(hearts) || hearts < 1) return null;
  const upgrades: Partial<Record<UpgradeId, number>> = {};
  const saved = v.upgrades && typeof v.upgrades === 'object' ? (v.upgrades as Record<string, unknown>) : {};
  for (const id of UPGRADE_IDS) {
    if (id === 'rep') continue;
    const lvl = Math.min(UPGRADE_DEFS[id].max, Math.floor(count(saved[id])));
    if (lvl > 0) upgrades[id] = lvl;
  }
  return {
    version: 1,
    difficulty: v.difficulty,
    seed: Math.trunc(Number(v.seed)) || 1,
    rng: Math.trunc(Number(v.rng)) || 1,
    day,
    tips: Math.floor(count(v.tips)),
    hearts: Math.min(DIFFICULTY_DEFS[v.difficulty].hearts, Math.floor(hearts)),
    maxHearts: DIFFICULTY_DEFS[v.difficulty].hearts,
    bestCombo: Math.floor(count(v.bestCombo)),
    cleared: v.cleared === true,
    upgrades,
    totals: parseTotals(v.totals),
  };
}

export function loadMeta(store: Store | null = browserStore()): DingDongMeta {
  try {
    return parseMeta(store?.getItem(DDT_META_KEY) ?? null);
  } catch {
    return defaultMeta();
  }
}

export function saveMeta(meta: DingDongMeta, store: Store | null = browserStore()): void {
  try {
    store?.setItem(DDT_META_KEY, JSON.stringify(meta));
  } catch {
    // 存储已满或被禁用：本局不落盘即可。
  }
}

export function loadCheckpoint(store: Store | null = browserStore()): Checkpoint | null {
  try {
    return parseCheckpoint(store?.getItem(DDT_RUN_KEY) ?? null);
  } catch {
    return null;
  }
}

export function saveCheckpoint(cp: Checkpoint | null, store: Store | null = browserStore()): void {
  try {
    if (cp) store?.setItem(DDT_RUN_KEY, JSON.stringify(cp));
    else store?.removeItem(DDT_RUN_KEY);
  } catch {
    // 同 saveMeta。
  }
}
