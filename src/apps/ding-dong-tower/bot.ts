/**
 * 自动调度：标题演示、带教示范与单元测试共用同一套「只出派梯指令」的代码。
 * `ace` 会救急改派、空闲预停；`casual` 只把空梯派去最近的一层；`novice` 还会走神。
 */
import { random } from './core.ts';
import { canServeFloor, dispatch } from './engine.ts';
import type { RunState, UpgradeId } from './types.ts';

export type BotProfile = 'ace' | 'casual' | 'novice';

export interface BotMemory {
  profile: BotProfile;
  /** 下一次出手的时刻（模拟秒） */
  nextAt: number;
  rng: number;
}

export function createBotMemory(profile: BotProfile = 'ace', seed = 20261204): BotMemory {
  return { profile, nextAt: 0, rng: seed | 0 };
}

interface FloorCall {
  floor: number;
  remain: number;
  count: number;
}

function calls(s: RunState): FloorCall[] {
  const out: FloorCall[] = [];
  for (let f = 0; f < s.floors; f += 1) {
    let remain = Infinity;
    let count = 0;
    for (const p of s.passengers) {
      if (p.state !== 'waiting' || p.from !== f) continue;
      count += 1;
      remain = Math.min(remain, p.patience - p.waited);
    }
    if (count > 0) out.push({ floor: f, remain, count });
  }
  return out;
}

const DELAY: Readonly<Record<BotProfile, number>> = { ace: 0.28, casual: 2.2, novice: 3.4 };
const SKIP: Readonly<Record<BotProfile, number>> = { ace: 0, casual: 0.15, novice: 0.3 };

export function botStep(s: RunState, m: BotMemory): void {
  if (s.phase !== 'day' && s.phase !== 'tutorial') return;
  if (s.time < m.nextAt) return;
  m.nextAt = s.time + DELAY[m.profile];
  if (random(m) < SKIP[m.profile]) return;

  const list = calls(s);
  if (list.length === 0) return;
  if (m.profile === 'ace') {
    list.sort((a, b) => a.remain - b.remain || b.count - a.count || a.floor - b.floor);
  }

  const taken = new Set<number>();
  for (const car of s.cars) if (car.state !== 'idle' && car.target >= 0) taken.add(car.target);

  for (const car of s.cars) {
    if (car.state !== 'idle') continue;
    const options = list.filter((c) => !taken.has(c.floor) && canServeFloor(s, car, c.floor));
    if (options.length === 0) continue;
    let pick = options[0];
    if (m.profile === 'casual') {
      for (const c of options) {
        if (Math.abs(c.floor - car.y) < Math.abs(pick.floor - car.y)) pick = c;
      }
    } else if (m.profile === 'novice') {
      pick = options[Math.floor(random(m) * options.length)];
    }
    dispatch(s, car.id, pick.floor);
    taken.add(pick.floor);
  }
  if (m.profile !== 'ace') return;

  // 没人等的时候把空梯停到客流要来的地方：早午停大堂，傍晚停高层
  const park = s.clock / s.dayLen < 0.6 ? 0 : s.floors - 1;
  for (const car of s.cars) {
    if (car.state !== 'idle' || car.riders.length > 0) continue;
    if (Math.round(car.y) === park) continue;
    dispatch(s, car.id, park);
  }

  // 救急：有人快等不及了，就近改派一部能载他的电梯
  const urgent = list.find((c) => c.remain < 5 && !taken.has(c.floor));
  if (!urgent) return;
  let best = -1;
  let bestScore = Infinity;
  for (const car of s.cars) {
    if (!canServeFloor(s, car, urgent.floor)) continue;
    if (car.state === 'stopped' && Math.round(car.y) === urgent.floor) continue;
    const score = Math.abs(car.y - urgent.floor) + (car.riders.length > 0 ? 1.5 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = car.id;
    }
  }
  if (best >= 0) dispatch(s, best, urgent.floor);
}

/** 结算时替玩家挑一项升级：先加梯，再扩容提速，最后才是小费 */
export function botPick(s: RunState): UpgradeId | null {
  if (s.offers.length === 0) return null;
  const order: UpgradeId[] = ['shaft', 'capacity', 'speed', 'door', 'patience', 'chain', 'tips', 'auto', 'rep'];
  for (const id of order) {
    if (s.offers.includes(id)) return id;
  }
  return s.offers[0];
}
