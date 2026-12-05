/** localStorage persistence. Anything unreadable falls back to a clean slate instead of crashing. */
import { CODEX_BY_ID } from './game/codex.ts';
import { FLOORS } from './game/floors.ts';
import { emptyTank } from './game/run.ts';
import type { Shop } from './game/run.ts';
import { DIFFICULTIES } from './game/types.ts';
import type { Difficulty, RunState, Tank } from './game/types.ts';
import { UPGRADE_BY_ID, deriveStats } from './game/upgrades.ts';
import type { UpgradeId } from './game/upgrades.ts';
import { M, TANKABLE } from './sim/materials.ts';

export const META_KEY = '43gg.core_vac.meta.v1';
export const RUN_KEY = '43gg.core_vac.run.v1';

export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface Meta {
  runs: number;
  wins: number;
  /** Deepest floor reached, 1-based; 0 before the first shift. */
  bestFloor: number;
  /** Fastest clear in ticks, 0 if never. */
  bestTicks: number;
  kills: number;
  discoveries: string[];
  tutorialDone: boolean;
  difficulty: Difficulty;
  sound: boolean;
  music: boolean;
  shake: boolean;
}

export interface SavedRun {
  run: RunState;
  /** Set while standing at the vending machine between floors. */
  shop: Shop | null;
}

export function defaultMeta(): Meta {
  return {
    runs: 0,
    wins: 0,
    bestFloor: 0,
    bestTicks: 0,
    kills: 0,
    discoveries: [],
    tutorialDone: false,
    difficulty: 'regular',
    sound: true,
    music: true,
    shake: true,
  };
}

export function browserStore(): Store | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function parseObject(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const count = (v: unknown, max = 1e9): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0;
const flag = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
const difficultyOf = (v: unknown): Difficulty => (typeof v === 'string' && Object.hasOwn(DIFFICULTIES, v) ? (v as Difficulty) : 'regular');

export function parseMeta(raw: string | null): Meta {
  const d = defaultMeta();
  const o = parseObject(raw);
  if (!o) return d;
  const found = Array.isArray(o.discoveries)
    ? [...new Set(o.discoveries.filter((x): x is string => typeof x === 'string' && Object.hasOwn(CODEX_BY_ID, x)))]
    : [];
  return {
    runs: count(o.runs),
    wins: count(o.wins),
    bestFloor: count(o.bestFloor, FLOORS.length),
    bestTicks: count(o.bestTicks),
    kills: count(o.kills),
    discoveries: found,
    tutorialDone: flag(o.tutorialDone, false),
    difficulty: difficultyOf(o.difficulty),
    sound: flag(o.sound, d.sound),
    music: flag(o.music, d.music),
    shake: flag(o.shake, d.shake),
  };
}

export function loadMeta(store: Store | null = browserStore()): Meta {
  try {
    return parseMeta(store?.getItem(META_KEY) ?? null);
  } catch {
    return defaultMeta();
  }
}

export function saveMeta(meta: Meta, store: Store | null = browserStore()): void {
  try {
    store?.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    // Quota or private mode: play on without persistence.
  }
}

function parseTank(v: unknown, cap: number): Tank {
  if (!v || typeof v !== 'object') return emptyTank();
  const t = v as Record<string, unknown>;
  const mat = count(t.mat, 255);
  const amount = count(t.amount, cap);
  if (amount <= 0 || !(TANKABLE as ReadonlyArray<number>).includes(mat)) return emptyTank();
  return { mat, amount };
}

export function parseRun(raw: string | null): SavedRun | null {
  const o = parseObject(raw);
  if (!o || !o.run || typeof o.run !== 'object') return null;
  const r = o.run as Record<string, unknown>;
  if (typeof r.seed !== 'number' || typeof r.floor !== 'number' || typeof r.hp !== 'number') return null;
  const floor = Math.floor(r.floor);
  if (!Number.isFinite(floor) || floor < 0 || floor >= FLOORS.length || !(r.hp > 0)) return null;

  const upgrades: Record<string, number> = {};
  if (r.upgrades && typeof r.upgrades === 'object') {
    for (const [id, level] of Object.entries(r.upgrades as Record<string, unknown>)) {
      if (Object.hasOwn(UPGRADE_BY_ID, id)) upgrades[id] = count(level, UPGRADE_BY_ID[id as UpgradeId].max);
    }
  }
  const stats = deriveStats(upgrades);
  const rawTanks = Array.isArray(r.tanks) ? r.tanks : [];
  const tanks = Array.from({ length: stats.slots }, (_, i) => parseTank(rawTanks[i], stats.tankCap));
  const s = (r.stats && typeof r.stats === 'object' ? r.stats : {}) as Record<string, unknown>;

  const run: RunState = {
    seed: r.seed >>> 0,
    difficulty: difficultyOf(r.difficulty),
    floor,
    hp: Math.max(1, Math.min(stats.maxHp, Math.ceil(r.hp))),
    gold: count(r.gold),
    upgrades,
    tanks,
    active: Math.min(tanks.length - 1, count(r.active)),
    stats: {
      kills: count(s.kills),
      combos: count(s.combos),
      goldEarned: count(s.goldEarned),
      sucked: count(s.sucked),
      ticks: count(s.ticks),
    },
  };

  let shop: Shop | null = null;
  if (o.shop && typeof o.shop === 'object') {
    const sh = o.shop as Record<string, unknown>;
    const offers = Array.isArray(sh.offers)
      ? sh.offers.filter((x): x is UpgradeId => typeof x === 'string' && Object.hasOwn(UPGRADE_BY_ID, x)).slice(0, 3)
      : [];
    shop = { offers, rerolls: count(sh.rerolls), healed: flag(sh.healed, false) };
  }
  // A tank the save claims is empty must not keep a material.
  for (const t of run.tanks) if (t.amount <= 0) t.mat = M.EMPTY;
  return { run, shop };
}

export function loadRun(store: Store | null = browserStore()): SavedRun | null {
  try {
    return parseRun(store?.getItem(RUN_KEY) ?? null);
  } catch {
    return null;
  }
}

export function saveRun(saved: SavedRun, store: Store | null = browserStore()): void {
  try {
    store?.setItem(RUN_KEY, JSON.stringify(saved));
  } catch {
    // Same as above.
  }
}

export function clearRun(store: Store | null = browserStore()): void {
  try {
    store?.removeItem(RUN_KEY);
  } catch {
    // Same as above.
  }
}
