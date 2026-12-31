// 《回澜》本地存档：最佳成绩、最远更次、设置。损坏数据安全回退，绝不白屏。
// 键名遵循 43gg.<id 下划线>.<用途>.v<版本>。

import type { RunResult } from './engine/types.ts';

export const STORAGE_KEY = '43gg.hui_lan.meta.v1';

export interface HuiLanMeta {
  version: 1;
  bestScore: number;
  bestWatch: number; // 战役最远到达的更次（1..5），无尽不计入
  endlessBest: number;
  runs: number;
  wins: number;
  muted: boolean;
  seenHowTo: boolean;
}

export function defaultMeta(): HuiLanMeta {
  return {
    version: 1,
    bestScore: 0,
    bestWatch: 0,
    endlessBest: 0,
    runs: 0,
    wins: 0,
    muted: false,
    seenHowTo: false,
  };
}

function clampNum(v: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

/** 解析任意未知数据为合法 meta；字段缺失 / 类型错误都回退默认。 */
export function normalizeMeta(raw: unknown): HuiLanMeta {
  const d = defaultMeta();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, unknown>;
  return {
    version: 1,
    bestScore: clampNum(r.bestScore, 0),
    bestWatch: clampNum(r.bestWatch, 0, 0, 5),
    endlessBest: clampNum(r.endlessBest, 0),
    runs: clampNum(r.runs, 0),
    wins: clampNum(r.wins, 0),
    muted: r.muted === true,
    seenHowTo: r.seenHowTo === true,
  };
}

export function loadMeta(storage?: Pick<Storage, 'getItem'> | null): HuiLanMeta {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return defaultMeta();
    const text = store.getItem(STORAGE_KEY);
    if (!text) return defaultMeta();
    return normalizeMeta(JSON.parse(text));
  } catch {
    return defaultMeta();
  }
}

export function saveMeta(meta: HuiLanMeta, storage?: Pick<Storage, 'setItem'> | null): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!store) return;
    store.setItem(STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // 隐私模式 / 配额失败：本局仍可玩，只是不持久化。
  }
}

/** 一局结束后更新最佳与统计（不负责持久化，调用方 save）。 */
export function recordResult(meta: HuiLanMeta, result: RunResult): HuiLanMeta {
  const next: HuiLanMeta = { ...meta, runs: meta.runs + 1 };
  if (result.won && !result.endless) {
    next.wins = meta.wins + 1;
    next.bestWatch = 5;
    next.bestScore = Math.max(meta.bestScore, result.score);
  } else if (result.endless) {
    next.endlessBest = Math.max(meta.endlessBest, result.score);
    next.bestScore = Math.max(meta.bestScore, result.score);
  } else {
    // 失败也记录到达更次（result.watch 为 1-based 当前更）
    next.bestWatch = Math.max(meta.bestWatch, Math.min(5, result.watch));
    next.bestScore = Math.max(meta.bestScore, result.score);
  }
  return next;
}

/** 大厅进度摘要；无存档或损坏时返回 null。 */
export function readProgress(storage: Pick<Storage, 'getItem'>): string | null {
  try {
    const meta = loadMeta(storage);
    if (meta.runs <= 0 && meta.bestScore <= 0) return null;
    const parts: string[] = [];
    if (meta.bestScore > 0) parts.push(`最佳 ${meta.bestScore.toLocaleString('zh-CN')} 分`);
    if (meta.bestWatch >= 5) parts.push('已守到天明');
    else if (meta.bestWatch > 0) parts.push(`守到第 ${meta.bestWatch} 更`);
    if (meta.endlessBest > 0) parts.push(`无尽 ${meta.endlessBest.toLocaleString('zh-CN')}`);
    return parts.slice(0, 2).join(' · ') || null;
  } catch {
    return null;
  }
}
