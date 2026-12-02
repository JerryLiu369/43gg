import { BOON_DEFS, BOON_IDS, DIFFICULTY_DEFS, ENCOUNTERS } from './content.ts';
import type { BoonId, Checkpoint, Difficulty } from './types.ts';

export const COMET_META_KEY = '43gg.comet_flail.meta.v1';
export const COMET_RUN_KEY = '43gg.comet_flail.run.v1';

export interface CometMeta {
  version: 1;
  preferredDifficulty: Difficulty;
  tutorialCompleted: boolean;
  muted: boolean;
  runs: number;
  victories: number;
  bestScore: number;
  bestCombo: number;
  /** Highest encounter reached, 1-based; 0 before the first run */
  furthest: number;
  /** Fastest victory in seconds, 0 when none */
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

export function defaultMeta(): CometMeta {
  return { version: 1, preferredDifficulty: 'standard', tutorialCompleted: false, muted: false, runs: 0, victories: 0, bestScore: 0, bestCombo: 0, furthest: 0, bestTime: 0 };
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

export function parseMeta(raw: string | null): CometMeta {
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
    bestScore: Math.floor(count(v.bestScore)),
    bestCombo: Math.floor(count(v.bestCombo)),
    furthest: Math.min(ENCOUNTERS.length, Math.floor(count(v.furthest))),
    bestTime: count(v.bestTime),
  };
}

export function parseCheckpoint(raw: string | null): Checkpoint | null {
  const v = parseJson(raw);
  if (!v || v.version !== 1 || !isDifficulty(v.difficulty)) return null;
  const encounter = v.encounter;
  if (typeof encounter !== 'number' || !Number.isInteger(encounter) || encounter < 0 || encounter >= ENCOUNTERS.length) return null;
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
    encounter,
    hp: v.hp,
    energy: Math.min(100, count(v.energy)),
    boons,
    score: Math.floor(count(v.score)),
    kills: Math.floor(count(v.kills)),
    bestCombo: Math.floor(count(v.bestCombo)),
    perfects: Math.floor(count(v.perfects)),
    catches: Math.floor(count(v.catches)),
    damageTaken: count(v.damageTaken),
    time: count(v.time),
  };
}

export function loadMeta(store: Store | null = browserStore()): CometMeta {
  try {
    return parseMeta(store?.getItem(COMET_META_KEY) ?? null);
  } catch {
    return defaultMeta();
  }
}

export function saveMeta(meta: CometMeta, store: Store | null = browserStore()): void {
  try {
    store?.setItem(COMET_META_KEY, JSON.stringify(meta));
  } catch {
    // Storage full or blocked: the session simply will not persist.
  }
}

export function loadCheckpoint(store: Store | null = browserStore()): Checkpoint | null {
  try {
    return parseCheckpoint(store?.getItem(COMET_RUN_KEY) ?? null);
  } catch {
    return null;
  }
}

export function saveCheckpoint(cp: Checkpoint | null, store: Store | null = browserStore()): void {
  try {
    if (cp) store?.setItem(COMET_RUN_KEY, JSON.stringify(cp));
    else store?.removeItem(COMET_RUN_KEY);
  } catch {
    // See saveMeta.
  }
}
