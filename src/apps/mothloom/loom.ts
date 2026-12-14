// 两翼共用同一张拓扑图。0…7 为左翼，8…15 为右翼。每条丝只能在一侧。
export const edges = [
  [0, 1],
  [1, 2],
  [0, 3],
  [1, 4],
  [2, 5],
  [3, 4],
  [4, 5],
  [3, 6],
  [4, 6],
  [4, 7],
  [5, 7],
  [6, 7],
  [0, 4],
  [1, 5],
];
export interface Pattern {
  name: string;
  start: [number, number];
  silk: string; // 按 edges 顺序，L/R 为整丝，l/r 为一次性的刺丝，- 为空
  flowers: number[];
  wheels: number[];
  twin?: number; // 两针须同时停在一对镜像花上
  finale?: boolean;
  par: number;
  spare: number;
}
export interface Frame {
  pins: [number, number];
  right: number;
  cut: number;
  buds: number;
  steps: number;
}
const bit = (i: number) => 1 << i;
const mask = (ids: number[]) => ids.reduce((m, i) => m | bit(i), 0);
export function begin(p: Pattern): Frame {
  let right = 0,
    cut = 0;
  edges.forEach((_, i) => {
    const thread = p.silk[i]?.toUpperCase();
    if (thread === 'R') right |= bit(i);
    else if (thread !== 'L') cut |= bit(i);
  });
  return {
    pins: p.start,
    right,
    cut,
    buds: mask(p.flowers) | (p.twin === undefined ? 0 : bit(p.twin) | bit(p.twin + 8)),
    steps: 0,
  };
}
const local = (n: number) => n % 8;
export function moves(f: Frame): number[] {
  const result: number[] = [];
  edges.forEach(([a, b], i) => {
    if (f.cut & bit(i)) return;
    const wing = Number(!!(f.right & bit(i)));
    const from = local(f.pins[wing]);
    if (a === from || b === from) result.push(wing * 8 + (from === a ? b : a));
  });
  return result;
}
export type Stitch = {
  next: Frame;
  flipped: number[];
  snapped: number[];
  wheel: boolean;
  flower: boolean;
};
export function stitch(p: Pattern, f: Frame, to: number): Stitch | null {
  if (!f.buds || f.steps >= p.par + p.spare || !moves(f).includes(to)) return null;
  const wing = Number(to >= 8),
    from = local(f.pins[wing]);
  const wheel = p.wheels.includes(to);
  const twin = p.twin === local(to);
  const dormant = p.finale && !!(f.buds & mask(p.flowers));
  const clear =
    twin && dormant
      ? 0
      : twin
        ? local(f.pins[1 - wing]) === p.twin
          ? bit(p.twin) | bit(p.twin + 8)
          : 0
        : bit(to);
  const flower = !!(f.buds & clear);
  const next: Frame = { ...f, pins: [...f.pins], steps: f.steps + 1, buds: f.buds & ~clear };
  next.pins[wing] = to;
  const flipped: number[] = [],
    snapped: number[] = [];
  edges.forEach((ends, i) => {
    if (f.cut & bit(i) || !ends.includes(local(to))) return;
    const used = ends.includes(from);
    if (!used && !wheel) return;
    if (used && /[lr]/.test(p.silk[i])) {
      next.cut |= bit(i);
      snapped.push(i);
    } else {
      next.right ^= bit(i);
      flipped.push(i);
    }
  });
  return { next, flipped, snapped, wheel, flower };
}
export function replay(p: Pattern, path: number[]) {
  const frames = [begin(p)];
  for (const n of path) {
    const step = stitch(p, frames[frames.length - 1], n);
    if (!step) break;
    frames.push(step.next);
  }
  return frames;
}
export function outcome(p: Pattern, f: Frame) {
  if (!f.buds) return 'win';
  if (f.steps === p.par + p.spare) return 'empty';
  return moves(f).length ? 'play' : 'stuck';
}
// 广度优先，等价盘面只保留最早到达的一条路径。
export function solve(p: Pattern, start = begin(p)): number[] | null {
  const queue = [{ f: start, path: [] as number[] }];
  const seen = new Set<number>();
  for (let i = 0; i < queue.length; i++) {
    const { f, path } = queue[i];
    if (!f.buds) return path;
    if (f.steps >= p.par + p.spare) continue;
    const key =
      ((f.buds * 64 + local(f.pins[0]) * 8 + local(f.pins[1])) * 16384 + f.right) * 16384 + f.cut;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const n of moves(f)) {
      const step = stitch(p, f, n)!;
      queue.push({ f: step.next, path: [...path, n] });
    }
  }
  return null;
}
