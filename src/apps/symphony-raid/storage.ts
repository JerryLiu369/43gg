import { DIFFICULTY_DEFS, ENCOUNTER_DEFS } from './content.ts';
import type { RaidDifficulty, SymphonyMetaSave } from './types.ts';

export const SYMPHONY_META_KEY = '43gg.symphony_raid.meta.v1';

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getBrowserStorage(): KeyValueStorage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function createInitialSymphonyMeta(): SymphonyMetaSave {
  return {
    version: 1,
    highestUnlockedEncounter: 0,
    runsPlayed: 0,
    victories: 0,
    bestScore: 0,
    bestEncore: 0,
    preferredDifficulty: 'standard',
    tutorialCompleted: false,
    muted: false,
  };
}

function isValidDifficulty(val: unknown): val is RaidDifficulty {
  return typeof val === 'string' && val in DIFFICULTY_DEFS;
}

export function loadSymphonyMeta(
  storage: KeyValueStorage | null = getBrowserStorage(),
): SymphonyMetaSave {
  const fallback = createInitialSymphonyMeta();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(SYMPHONY_META_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SymphonyMetaSave> | null;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const maxIdx = ENCOUNTER_DEFS.length - 1;
    const highestUnlockedEncounter =
      typeof parsed.highestUnlockedEncounter === 'number' &&
      Number.isFinite(parsed.highestUnlockedEncounter)
        ? Math.max(0, Math.min(maxIdx, Math.floor(parsed.highestUnlockedEncounter)))
        : 0;

    return {
      version: 1,
      highestUnlockedEncounter,
      runsPlayed:
        typeof parsed.runsPlayed === 'number' && Number.isFinite(parsed.runsPlayed)
          ? Math.max(0, Math.floor(parsed.runsPlayed))
          : 0,
      victories:
        typeof parsed.victories === 'number' && Number.isFinite(parsed.victories)
          ? Math.max(0, Math.floor(parsed.victories))
          : 0,
      bestScore:
        typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore)
          ? Math.max(0, Math.floor(parsed.bestScore))
          : 0,
      bestEncore:
        typeof parsed.bestEncore === 'number' && Number.isFinite(parsed.bestEncore)
          ? Math.max(0, Math.floor(parsed.bestEncore))
          : 0,
      preferredDifficulty: isValidDifficulty(parsed.preferredDifficulty)
        ? parsed.preferredDifficulty
        : 'standard',
      tutorialCompleted: Boolean(parsed.tutorialCompleted),
      muted: Boolean(parsed.muted),
    };
  } catch {
    return fallback;
  }
}

export function saveSymphonyMeta(
  meta: SymphonyMetaSave,
  storage: KeyValueStorage | null = getBrowserStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(SYMPHONY_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota or sandbox errors
  }
}

export function recordSymphonyOutcome(
  prev: SymphonyMetaSave,
  encounterIndex: number,
  won: boolean,
  score: number,
  endlessEncore: number,
  storage: KeyValueStorage | null = getBrowserStorage(),
): SymphonyMetaSave {
  const maxIdx = ENCOUNTER_DEFS.length - 1;
  const unlockedNext = won
    ? Math.min(maxIdx, Math.max(prev.highestUnlockedEncounter, encounterIndex + 1))
    : prev.highestUnlockedEncounter;

  const next: SymphonyMetaSave = {
    ...prev,
    highestUnlockedEncounter: unlockedNext,
    runsPlayed: prev.runsPlayed + 1,
    victories: prev.victories + (won ? 1 : 0),
    bestScore: Math.max(prev.bestScore, Math.floor(score)),
    bestEncore: Math.max(prev.bestEncore, Math.floor(endlessEncore)),
  };
  saveSymphonyMeta(next, storage);
  return next;
}
