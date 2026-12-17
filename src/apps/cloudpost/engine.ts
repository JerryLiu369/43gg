export type Level = {
  name: string;
  tip: string;
  top: number[];
  bottom: number[];
  targets: number[];
  snow?: boolean;
};
export type Side = 'top' | 'bottom';
// 选座保存候车队列的下标，同重的乘客也能单独操作。
export type Move = Record<Side, number[]>;
export type Stop = Move & { snow: number; trip: number };
export const empty = (): Move => ({ top: [], bottom: [] });
export const start = ({ top, bottom }: Level): Stop => ({ top, bottom, snow: 0, trip: 0 });
export const weight = (id: number) => (id === 0 ? 2 : id);
export const names = ['砝码', '小鸡', '白兔', '狐狸', '棕熊', '熊猫'];
export const sides: Side[] = ['top', 'bottom'];

export function toggle(move: Move, side: Side, index: number): Move {
  const list = move[side];
  if (list.includes(index)) return { ...move, [side]: list.filter((n) => n !== index) };
  if (list.length === 2) return move;
  return { ...move, [side]: [...list, index] };
}

export function weigh(stop: Stop, move: Move, side: Side) {
  return move[side].reduce((w, i) => w + weight(stop[side][i]), side === 'top' ? stop.snow : 0);
}

export function difference(stop: Stop, move: Move) {
  return weigh(stop, move, 'top') - weigh(stop, move, 'bottom');
}

export function ride(level: Level, stop: Stop, move: Move): Stop | null {
  if (stop.trip >= level.targets.length || (!move.top.length && !move.bottom.length)) return null;
  for (const side of sides) {
    const seats = move[side];
    if (
      seats.length > 2 ||
      new Set(seats).size !== seats.length ||
      seats.some((i) => !Number.isInteger(i) || i < 0 || i >= stop[side].length)
    )
      return null;
  }
  if (difference(stop, move) !== level.targets[stop.trip]) return null;

  function arrive(here: Side, there: Side) {
    const waiting = stop[here].filter((_, i) => !move[here].includes(i));
    if (move[there].some((i) => stop[there][i] === 0)) waiting.push(0);
    return waiting;
  }
  return {
    trip: stop.trip + 1,
    snow: level.snow ? 2 - move.bottom.length : 0,
    top: arrive('top', 'bottom'),
    bottom: arrive('bottom', 'top'),
  };
}

export const done = (level: Level, stop: Stop) =>
  stop.trip === level.targets.length && !stop.top.some(Boolean) && !stop.bottom.some(Boolean);

function groups(list: number[]) {
  const choices: number[][] = [[]];
  for (let i = 0; i < list.length; i++) {
    choices.push([i]);
    for (let j = i + 1; j < list.length; j++) choices.push([i, j]);
  }
  return choices;
}

export function* departures(level: Level, stop: Stop) {
  for (const top of groups(stop.top)) {
    for (const bottom of groups(stop.bottom)) {
      const move = { top, bottom };
      const next = ride(level, stop, move);
      if (next) yield { move, next };
    }
  }
}

// 只在请求提示时寻找完整路线。对重复的无解局面剪枝。
export function solve(level: Level, stop = start(level), dead = new Set<string>()): Move[] | null {
  if (done(level, stop)) return [];
  const key = [stop.trip, stop.snow, stop.top.join(''), stop.bottom.join('')].join('/');
  if (dead.has(key)) return null;
  for (const { move, next } of departures(level, stop)) {
    const path = solve(level, next, dead);
    if (path) return [move, ...path];
  }
  dead.add(key);
  return null;
}

export function replay(level: Level, history: Move[]) {
  const stops = [start(level)];
  for (const move of history) {
    const next = ride(level, stops[stops.length - 1], move);
    if (!next) return null;
    stops.push(next);
  }
  return stops;
}
