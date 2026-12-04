/**
 * 确定性对局模拟：客流、轿厢运动、上下客、耐心、小费、连击、每日事件与升级。
 * 纯 TypeScript：不碰 DOM、计时器与音频；固定步长推进，测试按步复现。
 */
import {
  ALIGHT_TIME,
  AUTO_DELAY,
  BASE_ACCEL,
  BASE_CAPACITY,
  BASE_SPEED,
  BOARD_TIME,
  CLOSE_TIME,
  COMBO_CAP,
  COMBO_WINDOW,
  DAY_COUNT,
  DAY_EVENTS,
  DIFFICULTY_DEFS,
  OPEN_TIME,
  PASSENGER_DEFS,
  PASSENGER_KINDS,
  PHASE_BIAS,
  UPGRADE_DEFS,
  UPGRADE_IDS,
  dayLength,
  dayShape,
  floorsForDay,
  kindWeights,
  passengersPerMinute,
  phaseAt,
  type DayEventWave,
  type DifficultyDef,
} from './content.ts';
import { clamp, random, randomInt, weightedIndex } from './core.ts';
import type {
  Car,
  Checkpoint,
  DayStats,
  Difficulty,
  GameEvent,
  Passenger,
  PassengerKind,
  RunState,
  UpgradeId,
} from './types.ts';

/** 固定步长：模拟与渲染解耦，测试按步推进 */
export const STEP = 1 / 60;

function emit(s: RunState, e: GameEvent): void {
  s.events.push(e);
}

function emptyDayStats(): DayStats {
  return { spawned: 0, delivered: 0, stormed: 0, tips: 0, bestCombo: 0 };
}

function makeCar(id: number): Car {
  return {
    id,
    y: 0,
    v: 0,
    target: -1,
    state: 'idle',
    door: 0,
    stage: 'open',
    stageT: 0,
    riders: [],
    load: 0,
    peak: 0,
    idleT: 0,
  };
}

export function diff(s: RunState): DifficultyDef {
  return DIFFICULTY_DEFS[s.difficulty];
}

export function level(s: RunState, id: UpgradeId): number {
  return s.upgrades[id] ?? 0;
}

/** 轿厢最高速度（层/秒） */
export function carSpeed(s: RunState): number {
  return BASE_SPEED * (1 + 0.18 * level(s, 'speed'));
}

/** 开关门与上下客的时间倍率 */
export function doorScale(s: RunState): number {
  return Math.max(0.4, 1 - 0.2 * level(s, 'door'));
}

export function patienceScale(s: RunState): number {
  return diff(s).patience * (1 + 0.18 * level(s, 'patience'));
}

export function tipScale(s: RunState): number {
  return diff(s).tip * (1 + 0.25 * level(s, 'tips'));
}

/** 每多一位同乘乘客，小费多几成 */
export function chainRate(s: RunState): number {
  return 0.15 + 0.1 * level(s, 'chain');
}

function byId(s: RunState, id: number): Passenger | null {
  for (const p of s.passengers) if (p.id === id) return p;
  return null;
}

function carryingBoss(s: RunState, car: Car): boolean {
  for (const id of car.riders) {
    if (byId(s, id)?.kind === 'boss') return true;
  }
  return false;
}

/** 这位乘客现在能不能上这辆车 */
export function canBoard(s: RunState, car: Car, p: Passenger): boolean {
  if (p.state !== 'waiting') return false;
  if (car.load + p.slots > s.capacity) return false;
  if (p.kind === 'boss') return car.riders.length === 0;
  return !carryingBoss(s, car);
}

function nextBoardable(s: RunState, car: Car, floor: number): Passenger | null {
  for (const p of s.passengers) {
    if (p.from !== floor) continue;
    if (canBoard(s, car, p)) return p;
  }
  return null;
}

export function createRun(difficulty: Difficulty, seed: number, tutorial = false): RunState {
  const d = DIFFICULTY_DEFS[difficulty];
  const s: RunState = {
    difficulty,
    seed: seed | 0,
    rng: seed | 0,
    tutorial,
    time: 0,
    phase: tutorial ? 'tutorial' : 'day',
    day: 1,
    clock: 0,
    dayLen: dayLength(difficulty, 1),
    floors: tutorial ? 4 : d.floors,
    capacity: BASE_CAPACITY,
    cars: [],
    passengers: [],
    nextId: 1,
    spawnAcc: 0,
    eventAt: -1,
    eventId: null,
    burst: [],
    closing: false,
    upgrades: {},
    offers: [],
    tips: 0,
    hearts: d.hearts,
    maxHearts: d.hearts,
    combo: 0,
    comboT: 0,
    bestCombo: 0,
    dayStats: emptyDayStats(),
    totals: { delivered: 0, stormed: 0, tips: 0, days: 0 },
    cleared: false,
    events: [],
  };
  syncCars(s);
  if (!tutorial) beginDay(s, 1);
  return s;
}

/** 让轿厢数量与「加装电梯」的等级保持一致 */
function syncCars(s: RunState): void {
  const want = Math.min(diff(s).maxCars, diff(s).cars + level(s, 'shaft'));
  while (s.cars.length < want) s.cars.push(makeCar(s.cars.length));
  if (s.cars.length > want) s.cars.length = want;
}

function beginDay(s: RunState, day: number): void {
  s.day = day;
  s.phase = 'day';
  s.clock = 0;
  s.closing = false;
  s.dayLen = dayLength(s.difficulty, day);
  s.floors = floorsForDay(s.difficulty, day);
  s.capacity = BASE_CAPACITY + level(s, 'capacity');
  s.passengers = [];
  s.burst = [];
  s.spawnAcc = 0;
  s.combo = 0;
  s.comboT = 0;
  s.dayStats = emptyDayStats();
  for (const car of s.cars) {
    car.y = 0;
    car.v = 0;
    car.target = -1;
    car.state = 'idle';
    car.door = 0;
    car.stage = 'open';
    car.stageT = 0;
    car.riders = [];
    car.load = 0;
    car.peak = 0;
    car.idleT = 0;
  }
  s.eventId = null;
  s.eventAt = -1;
  if (day >= 2) {
    s.eventId = DAY_EVENTS[randomInt(s, 0, DAY_EVENTS.length - 1)].id;
    s.eventAt = s.dayLen * (0.26 + 0.42 * random(s));
  }
  emit(s, { type: 'banner', kind: 'day', day, eventId: null });
}

export function spawnPassenger(s: RunState, from: number, to: number, kind: PassengerKind): number {
  const def = PASSENGER_DEFS[kind];
  const p: Passenger = {
    id: s.nextId,
    kind,
    from,
    to,
    slots: def.slots,
    patience: def.patience * (s.tutorial ? 3 : patienceScale(s)),
    waited: 0,
    state: 'waiting',
    car: -1,
    t: 0,
    look: Math.floor(random(s) * 1e6),
  };
  s.nextId += 1;
  s.passengers.push(p);
  s.dayStats.spawned += 1;
  emit(s, { type: 'spawn', id: p.id, kind, from, to });
  return p.id;
}

function pickFloor(s: RunState, mode: DayEventWave['from']): number {
  if (mode === 'lobby') return 0;
  if (mode === 'top') return s.floors - 1;
  return randomInt(s, 0, s.floors - 1);
}

function spawnRandom(s: RunState, u: number): void {
  const phase = phaseAt(u);
  const bias = PHASE_BIAS[phase];
  const weights = kindWeights(s.day, phase);
  const kind = PASSENGER_KINDS[weightedIndex(s, PASSENGER_KINDS.map((k) => weights[k]))];
  const from = random(s) < bias.fromLobby ? 0 : randomInt(s, 1, s.floors - 1);
  let to = random(s) < bias.toLobby ? 0 : randomInt(s, 1, s.floors - 1);
  if (to === from) to = from === 0 ? randomInt(s, 1, s.floors - 1) : 0;
  spawnPassenger(s, from, to, kind);
}

function fireEvent(s: RunState): void {
  const def = DAY_EVENTS.find((e) => e.id === s.eventId);
  s.eventAt = -1;
  if (!def) return;
  emit(s, { type: 'banner', kind: 'event', day: s.day, eventId: def.id });
  for (const wave of def.waves) {
    for (let i = 0; i < wave.count; i += 1) {
      const from = pickFloor(s, wave.from);
      let to = pickFloor(s, wave.to);
      if (to === from) to = (from + 1) % s.floors;
      s.burst.push({ at: s.clock + (wave.spread * i) / Math.max(1, wave.count), from, to, kind: wave.kind });
    }
  }
}

function advanceClock(s: RunState, dt: number): void {
  s.clock += dt;
  if (s.clock < s.dayLen) {
    const u = s.clock / s.dayLen;
    s.spawnAcc += ((passengersPerMinute(s.day) * dayShape(u) * diff(s).rate) / 60) * dt;
    while (s.spawnAcc >= 1) {
      s.spawnAcc -= 1;
      spawnRandom(s, u);
    }
    if (s.eventAt >= 0 && s.clock >= s.eventAt) fireEvent(s);
  } else if (!s.closing) {
    // 停止进客后，剩下的人只肯再等几秒，免得一天的尾巴拖太久
    s.closing = true;
    for (const p of s.passengers) {
      if (p.state === 'waiting') p.patience = Math.min(p.patience, p.waited + 8);
    }
  }
  if (s.burst.length > 0) {
    const due: typeof s.burst = [];
    const rest: typeof s.burst = [];
    for (const b of s.burst) (b.at <= s.clock ? due : rest).push(b);
    if (due.length > 0) {
      s.burst = rest;
      for (const b of due) spawnPassenger(s, b.from, b.to, b.kind);
    }
  }
}

function storm(s: RunState, p: Passenger): boolean {
  p.state = 'done';
  s.dayStats.stormed += 1;
  s.totals.stormed += 1;
  s.combo = 0;
  s.comboT = 0;
  let hearts = s.hearts;
  if (!s.tutorial) hearts = Math.max(0, hearts - PASSENGER_DEFS[p.kind].heartLoss);
  s.hearts = hearts;
  emit(s, { type: 'storm', id: p.id, kind: p.kind, floor: p.from, hearts });
  if (!s.tutorial && hearts <= 0 && s.phase === 'day') {
    s.totals.days = s.day;
    s.phase = 'gameover';
    emit(s, { type: 'gameover', day: s.day, tips: s.tips });
    return true;
  }
  return false;
}

function openDoors(s: RunState, car: Car): void {
  car.state = 'stopped';
  car.stage = 'open';
  car.stageT = 0;
  car.target = -1;
  car.v = 0;
  emit(s, { type: 'doors', car: car.id, floor: Math.round(car.y), open: true });
}

function arrive(s: RunState, car: Car): void {
  car.y = car.target;
  openDoors(s, car);
  emit(s, { type: 'arrive', car: car.id, floor: Math.round(car.y) });
}

function moveCar(s: RunState, car: Car, dt: number): void {
  const d = car.target - car.y;
  const dist = Math.abs(d);
  const dir = d > 0 ? 1 : -1;
  const want = dir * Math.min(carSpeed(s), Math.sqrt(2 * BASE_ACCEL * dist));
  const dv = BASE_ACCEL * dt;
  car.v = car.v < want ? Math.min(want, car.v + dv) : Math.max(want, car.v - dv);
  const ny = car.y + car.v * dt;
  if ((dir > 0 && ny >= car.target) || (dir < 0 && ny <= car.target)) {
    if (Math.abs(car.v) <= carSpeed(s) * 0.4 + 0.05) {
      arrive(s, car);
      return;
    }
    // 目标中途被改、刹不住：先冲过去再折回来
    car.y = ny;
    return;
  }
  car.y = ny;
  if (dist < 1e-4 && Math.abs(car.v) < 0.05) arrive(s, car);
}

function deliver(s: RunState, car: Car, p: Passenger, floor: number): void {
  const riders = car.riders.length;
  const def = PASSENGER_DEFS[p.kind];
  const remain = clamp(1 - p.waited / p.patience, 0, 1);
  s.combo += 1;
  s.comboT = COMBO_WINDOW;
  const comboMul = 1 + 0.06 * Math.min(s.combo, COMBO_CAP);
  const chainMul = 1 + chainRate(s) * Math.max(0, riders - 1);
  const tip = Math.max(
    1,
    Math.round(def.tip * tipScale(s) * (0.5 + 0.5 * remain) * comboMul * chainMul),
  );
  s.tips += tip;
  s.dayStats.tips += tip;
  s.totals.tips += tip;
  s.dayStats.delivered += 1;
  s.totals.delivered += 1;
  if (s.combo > s.dayStats.bestCombo) s.dayStats.bestCombo = s.combo;
  if (s.combo > s.bestCombo) s.bestCombo = s.combo;
  p.state = 'done';
  const at = car.riders.indexOf(p.id);
  if (at >= 0) car.riders.splice(at, 1);
  car.load = Math.max(0, car.load - p.slots);
  if (car.riders.length === 0) car.peak = 0;
  emit(s, { type: 'deliver', id: p.id, car: car.id, floor, tip, combo: s.combo, riders });
}

/** 停靠时做一件上下客的事；返回 true 表示这一步还有事没做完 */
function serveOne(s: RunState, car: Car, floor: number, dt: number, k: number): boolean {
  for (const id of car.riders) {
    const p = byId(s, id);
    if (p && p.state === 'alighting') {
      p.t += dt;
      if (p.t < ALIGHT_TIME * k) return true;
      deliver(s, car, p, floor);
      return true;
    }
  }
  for (const id of car.riders) {
    const p = byId(s, id);
    if (p && p.state === 'riding' && p.to === floor) {
      p.state = 'alighting';
      p.t = 0;
      emit(s, { type: 'alight', id: p.id, car: car.id, floor });
      return true;
    }
  }
  for (const id of car.riders) {
    const p = byId(s, id);
    if (p && p.state === 'boarding') {
      p.t += dt;
      if (p.t < BOARD_TIME * k) return true;
      p.state = 'riding';
      return true;
    }
  }
  const cand = nextBoardable(s, car, floor);
  if (cand) {
    cand.state = 'boarding';
    cand.car = car.id;
    cand.t = 0;
    car.riders.push(cand.id);
    car.load += cand.slots;
    if (car.riders.length > car.peak) car.peak = car.riders.length;
    emit(s, { type: 'board', id: cand.id, car: car.id, floor });
    return true;
  }
  return false;
}

function depart(s: RunState, car: Car): void {
  const floor = Math.round(car.y);
  let next = car.target;
  if (next < 0) {
    const first = car.riders.length > 0 ? byId(s, car.riders[0]) : null;
    next = first ? first.to : -1;
  }
  car.door = 0;
  car.stageT = 0;
  if (next < 0 || next === floor) {
    car.target = -1;
    car.state = 'idle';
    car.idleT = 0;
    return;
  }
  car.target = next;
  car.state = 'moving';
  emit(s, { type: 'depart', car: car.id, from: floor, to: next });
}

function serveStop(s: RunState, car: Car, dt: number): void {
  const floor = Math.round(car.y);
  const k = doorScale(s);
  if (car.stage === 'open') {
    car.stageT += dt;
    car.door = Math.min(1, car.stageT / (OPEN_TIME * k));
    if (car.door >= 1) {
      car.stage = 'serve';
      car.stageT = 0;
    }
    return;
  }
  if (car.stage === 'serve') {
    if (serveOne(s, car, floor, dt, k)) return;
    car.stage = 'close';
    car.stageT = 0;
    return;
  }
  car.stageT += dt;
  car.door = Math.max(0, 1 - car.stageT / (CLOSE_TIME * k));
  if (car.door <= 0) {
    emit(s, { type: 'doors', car: car.id, floor, open: false });
    depart(s, car);
  }
}

function stepCar(s: RunState, car: Car, dt: number): void {
  if (car.state === 'moving') {
    moveCar(s, car, dt);
    return;
  }
  if (car.state === 'stopped') {
    serveStop(s, car, dt);
    return;
  }
  car.idleT += dt;
  // 有人走到这层来等，停在门口的电梯直接开门
  if (nextBoardable(s, car, Math.round(car.y))) openDoors(s, car);
}

function autoDispatch(s: RunState): void {
  if (level(s, 'auto') <= 0) return;
  for (const car of s.cars) {
    if (car.state !== 'idle' || car.idleT < AUTO_DELAY) continue;
    const floor = mostUrgentFloor(s);
    if (floor < 0) return;
    if (s.cars.some((c) => c !== car && c.target === floor && c.state !== 'idle')) continue;
    if (!nextBoardable(s, car, floor)) continue;
    dispatch(s, car.id, floor);
  }
}

/** 这部电梯现在去这层，能不能接到人 */
export function canServeFloor(s: RunState, car: Car, floor: number): boolean {
  return nextBoardable(s, car, floor) !== null;
}

/** 等得最着急的那一层；没有人等就返回 -1 */
export function mostUrgentFloor(s: RunState): number {
  let best = -1;
  let bestRemain = Infinity;
  let bestCount = 0;
  for (let f = 0; f < s.floors; f += 1) {
    let remain = Infinity;
    let count = 0;
    for (const p of s.passengers) {
      if (p.state !== 'waiting' || p.from !== f) continue;
      count += 1;
      remain = Math.min(remain, p.patience - p.waited);
    }
    if (count === 0) continue;
    if (remain < bestRemain - 1e-6 || (Math.abs(remain - bestRemain) <= 1e-6 && count > bestCount)) {
      bestRemain = remain;
      best = f;
      bestCount = count;
    }
  }
  return best;
}

/** 把某部电梯派去某层；返回是否真的改了指令 */
export function dispatch(s: RunState, carId: number, floor: number): boolean {
  if (s.phase !== 'day' && s.phase !== 'tutorial') return false;
  const car = s.cars[carId];
  if (!car) return false;
  const f = clamp(Math.round(floor), 0, s.floors - 1);
  if (car.state === 'stopped') {
    if (f === Math.round(car.y)) {
      emit(s, { type: 'reject', car: car.id, floor: f, reason: 'same' });
      return false;
    }
    car.target = f;
    emit(s, { type: 'dispatch', car: car.id, floor: f, auto: false });
    return true;
  }
  if (car.state === 'moving' && car.target === f) return false;
  if (car.state === 'idle' && Math.round(car.y) === f) {
    emit(s, { type: 'reject', car: car.id, floor: f, reason: 'same' });
    return false;
  }
  car.target = f;
  if (car.state === 'idle') {
    car.state = 'moving';
    car.idleT = 0;
    emit(s, { type: 'depart', car: car.id, from: Math.round(car.y), to: f });
  }
  emit(s, { type: 'dispatch', car: car.id, floor: f, auto: false });
  return true;
}

/** 替玩家挑一部最合适的电梯去某层；没有能载人的电梯时返回 -1 */
export function dispatchAuto(s: RunState, floor: number): number {
  if (s.phase !== 'day' && s.phase !== 'tutorial') return -1;
  const f = clamp(Math.round(floor), 0, s.floors - 1);
  let best = -1;
  let bestScore = Infinity;
  for (const car of s.cars) {
    if (car.load >= s.capacity) continue;
    if (car.state === 'stopped' && Math.round(car.y) === f) continue;
    if (car.state === 'moving' && car.target === f) continue;
    let score = Math.abs(car.y - f);
    if (car.riders.length > 0) score += 2.5;
    if (car.state === 'moving') score += 1;
    if (carryingBoss(s, car)) score += 8;
    if (score < bestScore) {
      bestScore = score;
      best = car.id;
    }
  }
  if (best < 0) {
    emit(s, { type: 'reject', car: -1, floor: f, reason: 'full' });
    return -1;
  }
  dispatch(s, best, f);
  return best;
}

function rollOffers(s: RunState): UpgradeId[] {
  const pool: UpgradeId[] = [];
  const weights: number[] = [];
  for (const id of UPGRADE_IDS) {
    const max = id === 'rep' ? (s.hearts < s.maxHearts ? 1 : 0) : UPGRADE_DEFS[id].max;
    if (level(s, id) >= max) continue;
    let w = 1;
    if (id === 'shaft') w = s.cars.length < 3 ? 3 : 1.4;
    if (id === 'rep') w = s.hearts <= 2 ? 3 : 1.2;
    if (id === 'auto') w = s.cars.length >= 3 ? 1.4 : 0.8;
    pool.push(id);
    weights.push(w);
  }
  const offers: UpgradeId[] = [];
  while (offers.length < 3 && pool.length > 0) {
    const i = weightedIndex(s, weights);
    offers.push(pool[i]);
    pool.splice(i, 1);
    weights.splice(i, 1);
  }
  return offers;
}

function endDay(s: RunState): void {
  s.totals.days = s.day;
  if (s.dayStats.stormed === 0 && s.dayStats.delivered > 0) {
    const bonus = Math.round(20 + 6 * s.day);
    s.tips += bonus;
    s.dayStats.tips += bonus;
    s.totals.tips += bonus;
    if (s.hearts < s.maxHearts) {
      s.hearts += 1;
      emit(s, { type: 'heal', hearts: s.hearts });
    }
    emit(s, { type: 'perfect', bonus, hearts: s.hearts });
  }
  if (s.day >= DAY_COUNT && !s.cleared) {
    s.cleared = true;
    emit(s, { type: 'banner', kind: 'cleared', day: s.day, eventId: null });
  }
  s.offers = rollOffers(s);
  s.phase = 'summary';
  emit(s, { type: 'dayEnd', day: s.day });
}

/** 选一项升级并直接开门营业下一天 */
export function pickUpgrade(s: RunState, id: UpgradeId): boolean {
  if (s.phase !== 'summary' || !s.offers.includes(id)) return false;
  s.upgrades[id] = level(s, id) + 1;
  s.offers = [];
  if (id === 'rep') s.hearts = Math.min(s.maxHearts, s.hearts + 1);
  emit(s, { type: 'upgrade', id });
  syncCars(s);
  beginDay(s, s.day + 1);
  return true;
}

/** 什么都不选，直接开门 */
export function skipUpgrade(s: RunState): boolean {
  if (s.phase !== 'summary') return false;
  s.offers = [];
  beginDay(s, s.day + 1);
  return true;
}

export function stepRun(s: RunState, dt: number = STEP): void {
  if (s.phase !== 'day' && s.phase !== 'tutorial') return;
  s.time += dt;
  if (s.phase === 'day') advanceClock(s, dt);
  if (s.combo > 0) {
    s.comboT -= dt;
    if (s.comboT <= 0) {
      emit(s, { type: 'comboBreak', combo: s.combo });
      s.combo = 0;
      s.comboT = 0;
    }
  }
  let closed = false;
  for (const p of s.passengers) {
    if (p.state !== 'waiting') continue;
    p.waited += dt;
    if (p.waited >= p.patience && storm(s, p)) {
      closed = true;
      break;
    }
  }
  if (s.passengers.some((p) => p.state === 'done')) {
    s.passengers = s.passengers.filter((p) => p.state !== 'done');
  }
  if (closed) return;
  for (const car of s.cars) stepCar(s, car, dt);
  autoDispatch(s);
  if (s.passengers.some((p) => p.state === 'done')) {
    s.passengers = s.passengers.filter((p) => p.state !== 'done');
  }
  if (s.phase === 'day' && s.clock >= s.dayLen && s.burst.length === 0 && s.passengers.length === 0) {
    endDay(s);
  }
}

export function makeCheckpoint(s: RunState): Checkpoint {
  return {
    version: 1,
    difficulty: s.difficulty,
    seed: s.seed,
    rng: s.rng,
    day: s.day,
    tips: s.tips,
    hearts: s.hearts,
    maxHearts: s.maxHearts,
    bestCombo: s.bestCombo,
    cleared: s.cleared,
    upgrades: { ...s.upgrades },
    totals: { ...s.totals },
  };
}

export function restoreRun(cp: Checkpoint): RunState {
  const s = createRun(cp.difficulty, cp.seed);
  s.rng = cp.rng;
  s.tips = cp.tips;
  s.hearts = cp.hearts;
  s.maxHearts = cp.maxHearts;
  s.bestCombo = cp.bestCombo;
  s.cleared = cp.cleared;
  s.upgrades = { ...cp.upgrades };
  s.totals = { ...cp.totals };
  syncCars(s);
  s.events = [];
  beginDay(s, cp.day);
  return s;
}
