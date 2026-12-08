export const SAVE_KEY = '43gg.return_protocol.records.v1';
export type Records = { runs: number; wins: number; best: number; biggest: number; returned: number };
export type StorageLike = { getItem(key: string): string | null; setItem(key: string, value: string): void };
export const emptyRecords = (): Records => ({ runs: 0, wins: 0, best: 0, biggest: 0, returned: 0 });
export function readRecords(storage: Pick<StorageLike, 'getItem'>): Records {
  try {
    const data: unknown = JSON.parse(storage.getItem(SAVE_KEY) ?? 'null');
    if (!data || typeof data !== 'object' || Array.isArray(data)) return emptyRecords();
    const result = emptyRecords();
    for (const key of Object.keys(result) as (keyof Records)[]) {
      const value = (data as Record<string, unknown>)[key];
      if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) return emptyRecords();
      result[key] = value;
    }
    if (result.wins > result.runs) return emptyRecords();
    return result;
  } catch { return emptyRecords(); }
}
export function recordRun(previous: Records, run: { score: number; biggest: number; returned: number; won: boolean }): Records {
  return { runs: previous.runs + 1, wins: previous.wins + Number(run.won), best: Math.max(previous.best, run.score), biggest: Math.max(previous.biggest, run.biggest), returned: previous.returned + run.returned };
}
export function writeRecords(storage: Pick<StorageLike, 'setItem'>, records: Records): boolean {
  try { storage.setItem(SAVE_KEY, JSON.stringify(records)); return true; } catch { return false; }
}
