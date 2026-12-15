import { DAYS } from './levels.ts';
import type { DayResult } from './session.ts';

export const SAVE_KEY = '43gg.tidekeep.progress.v1';

export interface DayRecord {
  /** 最好成绩 0–3 星 */
  stars: number;
  /** 至少守住过一次主塔 */
  done: boolean;
  plays: number;
}

export interface SaveData {
  v: 1;
  days: Record<string, DayRecord>;
  muted: boolean;
  /** 第一天的教学走完过 */
  tutorialSeen: boolean;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function emptySave(): SaveData {
  return { v: 1, days: {}, muted: false, tutorialSeen: false };
}

const int = (v: unknown, lo: number, hi: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : lo;

/** 读档：任何损坏或未知字段都安全回退，不让游戏白屏。 */
export function parseSave(raw: string | null): SaveData {
  const save = emptySave();
  if (!raw) return save;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return save;
  }
  if (!data || typeof data !== 'object') return save;
  const d = data as Record<string, unknown>;
  if (d.v !== 1) return save;
  save.muted = d.muted === true;
  save.tutorialSeen = d.tutorialSeen === true;
  const days = d.days;
  if (days && typeof days === 'object') {
    for (const day of DAYS) {
      const r = (days as Record<string, unknown>)[day.id];
      if (!r || typeof r !== 'object') continue;
      const rec = r as Record<string, unknown>;
      save.days[day.id] = {
        stars: int(rec.stars, 0, 3),
        done: rec.done === true,
        plays: int(rec.plays, 0, 1e6),
      };
    }
  }
  return save;
}

export function serializeSave(save: SaveData) {
  return JSON.stringify(save);
}

export function recordResult(save: SaveData, dayId: string, result: DayResult): SaveData {
  const prev = save.days[dayId] ?? { stars: 0, done: false, plays: 0 };
  return {
    ...save,
    tutorialSeen: save.tutorialSeen || dayId === DAYS[0].id,
    days: {
      ...save.days,
      [dayId]: {
        stars: Math.max(prev.stars, result.stars),
        done: prev.done || result.survived,
        plays: prev.plays + 1,
      },
    },
  };
}

/** 第 index 天是否开放：第一天总开放，之后要守住前一天。 */
export function isUnlocked(save: SaveData, index: number) {
  if (index <= 0) return true;
  const prev = DAYS[index - 1];
  return !!prev && save.days[prev.id]?.done === true;
}

export function totalStars(save: SaveData) {
  return DAYS.reduce((a, d) => a + (save.days[d.id]?.stars ?? 0), 0);
}

export function loadSave(store: KeyValueStore | null): SaveData {
  if (!store) return emptySave();
  try {
    return parseSave(store.getItem(SAVE_KEY));
  } catch {
    return emptySave();
  }
}

export function writeSave(store: KeyValueStore | null, save: SaveData) {
  if (!store) return;
  try {
    store.setItem(SAVE_KEY, serializeSave(save));
  } catch {
    /* 隐私模式或配额满：本次不存 */
  }
}

/** 大厅进度摘要 */
export function summarize(save: SaveData) {
  const done = DAYS.filter(d => save.days[d.id]?.done).length;
  if (done === 0) return null;
  return `守住 ${done} / ${DAYS.length} 天 · ${totalStars(save)} 星`;
}
