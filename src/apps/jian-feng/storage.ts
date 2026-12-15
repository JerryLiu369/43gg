export const META_KEY = '43gg.jian_feng.meta.v1';

export interface JianFengMeta {
  bestScore: number;
  victories: number;
  bestEndlessWave: number;
  muted: boolean;
}

export const DEFAULT_META: JianFengMeta = {
  bestScore: 0,
  victories: 0,
  bestEndlessWave: 0,
  muted: false,
};

export interface StorageReader {
  getItem(key: string): string | null;
}

export interface StorageWriter extends StorageReader {
  setItem(key: string, value: string): void;
}

function toSafeInt(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const n = Math.floor(value);
  return n >= 0 ? n : fallback;
}

export function sanitizeMeta(raw: unknown): JianFengMeta {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_META };
  const record = raw as Record<string, unknown>;
  return {
    bestScore: toSafeInt(record.bestScore, 0),
    victories: toSafeInt(record.victories, 0),
    bestEndlessWave: toSafeInt(record.bestEndlessWave, 0),
    muted: record.muted === true,
  };
}

export function readMeta(storage: StorageReader | null): JianFengMeta {
  if (!storage) return { ...DEFAULT_META };
  try {
    const raw = storage.getItem(META_KEY);
    if (!raw) return { ...DEFAULT_META };
    return sanitizeMeta(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_META };
  }
}

export function writeMeta(storage: StorageWriter | null, meta: JianFengMeta): void {
  if (!storage) return;
  try {
    storage.setItem(META_KEY, JSON.stringify(sanitizeMeta(meta)));
  } catch {
    // 存储不可用或已满时静默回退
  }
}

export function getBrowserStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function summarizeMeta(meta: JianFengMeta): string | null {
  if (meta.victories > 0) {
    return `已胜 ${meta.victories} 次 · 最高 ${meta.bestScore} 分`;
  }
  if (meta.bestScore > 0) {
    return `最高 ${meta.bestScore} 分 · 尚未收风`;
  }
  return null;
}
