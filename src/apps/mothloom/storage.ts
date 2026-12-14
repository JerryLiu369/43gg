import { patterns } from './patterns.ts';
import { replay } from './loom.ts';
export const key = '43gg.mothloom.silk.v1';
export type Album = { level: number; path: number[]; records: number[][]; mute: boolean };
export function decode(raw: string | null): Album {
  const save: Album = { level: 0, path: [], records: [], mute: false };
  try {
    const data = JSON.parse(raw || 'null');
    if (!data) return save;
    save.mute = data.mute === true;
    for (const [i, p] of patterns.entries()) {
      const best = data.records?.[i];
      if (!Array.isArray(best) || best.length > p.par + p.spare) break;
      const frames = replay(p, best);
      if (frames.length !== best.length + 1 || frames.at(-1)!.buds) break;
      save.records.push(best);
    }
    if (
      Number.isInteger(data.level) &&
      data.level >= 0 &&
      data.level <= save.records.length &&
      data.level < patterns.length
    ) {
      save.level = data.level;
      const p = patterns[save.level];
      if (Array.isArray(data.path)) {
        const path = data.path.slice(0, p.par + p.spare);
        const frames = replay(p, path);
        save.path = path.slice(0, frames.length - 1);
        if (!frames.at(-1)!.buds && !save.records[save.level]) save.records.push(save.path);
      }
    }
  } catch {
    /* 旧数据不能阻止开局 */
  }
  return save;
}
export function record(save: Album, path: number[]): Album {
  const { level } = save,
    records = save.records.slice();
  const last = replay(patterns[level], path).at(-1)!;
  if (!last.buds && (!records[level] || path.length < records[level].length)) records[level] = path;
  return { ...save, records, path };
}
