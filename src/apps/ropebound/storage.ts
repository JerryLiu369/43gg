import { readSave, type GameState, writeResult } from './engine.ts';

export const KEY = '43gg.ropebound.progress.v1';
export type Save = ReturnType<typeof readSave>;

export function load(): Save {
  try { return readSave(localStorage.getItem(KEY)); } catch { return readSave(null); }
}
export function persist(save: Save) {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* 仅保留本次游玩 */ }
}
export function record(save: Save, state: GameState) {
  const next = writeResult(save, state);
  persist(next);
  return next;
}
