import { courses, HZ, type Run } from './engine.ts';

export const KEY = '43gg.snow_rush.records.v1';
export type RecordRun = { best: number; inputs: number[]; stars: number };
export type Save = { records: (RecordRun | null)[]; muted: boolean; course: number };
export function readSave(raw: string | null): Save {
  let data;
  try {
    data = JSON.parse(raw ?? '{}');
  } catch {
    data = null;
  }
  const records = courses.map((_, i) => {
    const v = data?.records?.[i];
    if (
      !v ||
      !Number.isInteger(v.best) ||
      v.best < HZ ||
      v.best > 200 * HZ ||
      !Number.isInteger(v.stars) ||
      v.stars < 0 ||
      v.stars > courses[i].hills * 8 ||
      !Array.isArray(v.inputs) ||
      v.inputs.length > v.best ||
      !v.inputs.every(
        (n: number, j: number) =>
          Number.isInteger(n) && n >= 0 && n < v.best && (!j || n > v.inputs[j - 1]),
      )
    )
      return null;
    return { best: v.best, stars: v.stars, inputs: v.inputs };
  });
  return {
    records,
    muted: data?.muted === true,
    course: Number.isInteger(data?.course) && courses[data.course] ? data.course : 0,
  };
}

export function record(save: Save, r: Run) {
  if (!r.finished) return false;
  const old = save.records[r.track.id];
  const faster = !old || r.tick < old.best;
  save.records[r.track.id] = {
    best: faster ? r.tick : old.best,
    inputs: faster ? r.inputs.slice() : old.inputs,
    stars: Math.max(r.stars, old?.stars ?? 0),
  };
  return faster;
}

export function load() {
  try {
    return readSave(localStorage.getItem(KEY));
  } catch {
    return readSave(null);
  }
}
export function persist(save: Save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    /* 隐私模式仍保留本次游玩记录 */
  }
}
