import type { Move } from './engine.ts';

export const key = '43gg.cloudpost.book.v1';
export type Book = {
  assisted: boolean;
  cleared: number;
  index: number;
  stamps: number[];
  history: Move[];
  muted: boolean;
};
const fresh = (): Book => ({ assisted: false, cleared: 0, index: 0, stamps: [], history: [], muted: false });
const valid = (n: number, max: number) => Number.isInteger(n) && n >= 0 && n <= max;
const seats = (s: number[]) => Array.isArray(s) && s.length <= 2 && s.every((n) => valid(n, 4));

export function readBook(storage?: Pick<Storage, 'getItem'>): Book {
  try {
    const b: Book = JSON.parse((storage ?? localStorage).getItem(key) ?? 'null');
    if (
      !b ||
      !valid(b.cleared, 18) ||
      !valid(b.index, Math.min(b.cleared, 17)) ||
      !Array.isArray(b.stamps) ||
      !b.stamps.every((i) => valid(i, b.cleared - 1)) ||
      !Array.isArray(b.history) ||
      b.history.length > 5 ||
      !b.history.every((m) => seats(m.top) && seats(m.bottom))
    )
      return fresh();
    return { ...b, assisted: b.assisted === true, stamps: [...new Set(b.stamps)], muted: b.muted === true };
  } catch {
    return fresh();
  }
}

export function saveBook(book: Book) {
  try {
    localStorage.setItem(key, JSON.stringify(book));
  } catch {
    /* 无存储权限时仍能玩完整趟旅程。 */
  }
}
