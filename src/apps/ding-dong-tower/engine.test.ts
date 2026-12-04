import test from 'node:test';
import assert from 'node:assert/strict';
import { botPick, botStep, createBotMemory, type BotMemory } from './bot.ts';
import {
  BASE_CAPACITY,
  DAY_COUNT,
  DIFFICULTY_DEFS,
  PASSENGER_DEFS,
  UPGRADE_DEFS,
  clockLabel,
  dayShape,
  floorTheme,
  floorsForDay,
} from './content.ts';
import {
  STEP,
  canServeFloor,
  carSpeed,
  createRun,
  dispatch,
  dispatchAuto,
  makeCheckpoint,
  mostUrgentFloor,
  pickUpgrade,
  restoreRun,
  skipUpgrade,
  spawnPassenger,
  stepRun,
} from './engine.ts';
import { DDT_META_KEY, DDT_RUN_KEY, defaultMeta, parseCheckpoint, parseMeta } from './storage.ts';
import type { Car, Difficulty, GameEvent, RunState } from './types.ts';

function advance(s: RunState, seconds: number, bot?: BotMemory): GameEvent[] {
  const out: GameEvent[] = [];
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (bot) botStep(s, bot);
    stepRun(s, STEP);
    if (s.events.length > 0) {
      out.push(...s.events);
      s.events.length = 0;
    }
    if (s.phase === 'summary' || s.phase === 'gameover') break;
  }
  return out;
}

function stateOf(car: Car): string {
  return car.state;
}

/** 带教局：没有客流、不走时钟，可以随便摆人；轿厢数量由调用方指定 */
function sandbox(cars = 1): RunState {
  const s = createRun('standard', 7, true);
  const blank = (id: number): Car => ({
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
  });
  s.cars = Array.from({ length: cars }, (_, i) => blank(i));
  return s;
}

/** 正式规则的安静局：真实扣信誉，但不刷客流 */
function quietRun(difficulty: Difficulty = 'standard', seed = 11): RunState {
  const s = createRun(difficulty, seed);
  s.spawnAcc = -1e9;
  s.eventAt = -1;
  s.burst = [];
  s.passengers = [];
  s.events.length = 0;
  return s;
}

test('同样的种子与操作必然得到同样的一局', () => {
  const play = () => {
    const s = createRun('standard', 20261204);
    advance(s, 60, createBotMemory('ace', 99));
    return {
      tips: s.tips,
      hearts: s.hearts,
      delivered: s.totals.delivered,
      combo: s.bestCombo,
      ids: s.passengers.map((p) => `${p.kind}:${p.from}>${p.to}`).join(','),
      cars: s.cars.map((c) => `${c.y.toFixed(3)}:${c.state}`).join(','),
    };
  };
  assert.deepEqual(play(), play());

  const other = createRun('standard', 20261205);
  advance(other, 60, createBotMemory('ace', 99));
  const base = createRun('standard', 20261204);
  advance(base, 60, createBotMemory('ace', 99));
  assert.notEqual(other.tips, base.tips, '换种子应当换出一局不同的客流');
});

test('轿厢从大堂出发，精确停在目标楼层，中途不会冲过头', () => {
  const s = sandbox();
  const car = s.cars[0];
  assert.equal(car.y, 0);
  assert.equal(dispatch(s, 0, 3), true);
  assert.equal(stateOf(car), 'moving');
  let maxY = 0;
  let arrived = false;
  for (let i = 0; i < 600 && !arrived; i += 1) {
    stepRun(s, STEP);
    maxY = Math.max(maxY, car.y);
    if (stateOf(car) === 'stopped') arrived = true;
  }
  assert.ok(arrived, '应当到达');
  assert.equal(car.y, 3);
  assert.ok(maxY <= 3 + 1e-6, `不应冲过头，实际最高 ${maxY}`);
  assert.equal(car.v, 0);
});

test('行驶途中改派会折返，最终仍精确停在新目标', () => {
  const s = sandbox();
  const car = s.cars[0];
  dispatch(s, 0, 6);
  advance(s, 0.6);
  assert.ok(car.y > 0.2, '应当已经离开大堂');
  dispatch(s, 0, 2);
  for (let i = 0; i < 900 && stateOf(car) !== 'stopped'; i += 1) stepRun(s, STEP);
  assert.equal(stateOf(car), 'stopped');
  assert.equal(car.y, 2);
});

test('把电梯派到有人的楼层，客人上车后自动送达，小费与连击入账', () => {
  const s = sandbox();
  const id = spawnPassenger(s, 2, 4, 'worker');
  assert.equal(dispatch(s, 0, 2), true);
  const events = advance(s, 12);
  const types = events.map((e) => e.type);
  assert.ok(types.includes('board'), '应当有人上车');
  assert.ok(types.includes('deliver'), '不需再下指令就应当送达');
  const deliver = events.find((e) => e.type === 'deliver');
  assert.ok(deliver && deliver.type === 'deliver');
  assert.equal(deliver.id, id);
  assert.equal(deliver.floor, 4);
  assert.ok(deliver.tip >= 1);
  assert.equal(s.tips, deliver.tip);
  assert.equal(s.totals.delivered, 1);
  assert.equal(s.passengers.length, 0);
  assert.equal(s.cars[0].load, 0);
  assert.equal(stateOf(s.cars[0]), 'idle');
});

test('停在门口的电梯会自己开门迎客', () => {
  const s = sandbox();
  spawnPassenger(s, 0, 3, 'worker');
  const events = advance(s, 8);
  assert.ok(events.some((e) => e.type === 'doors' && e.open), '应当自动开门');
  assert.equal(s.totals.delivered, 1);
});

test('满载后不再上人，剩下的继续等下一趟', () => {
  const s = sandbox();
  assert.equal(s.capacity, BASE_CAPACITY);
  for (let i = 0; i < 6; i += 1) spawnPassenger(s, 0, 3, 'worker');
  advance(s, 1.6);
  assert.equal(s.cars[0].riders.length, BASE_CAPACITY);
  assert.equal(s.cars[0].load, BASE_CAPACITY);
  assert.equal(s.passengers.filter((p) => p.state === 'waiting').length, 2);
  advance(s, 8);
  assert.equal(s.totals.delivered, BASE_CAPACITY);
  assert.equal(s.passengers.filter((p) => p.state === 'waiting').length, 2, '没挤上去的两位还在等');
});

test('老板只上空轿厢；载着老板的轿厢谁也挤不上去', () => {
  const loaded = sandbox();
  spawnPassenger(loaded, 0, 3, 'worker');
  spawnPassenger(loaded, 0, 2, 'boss');
  advance(loaded, 1.2);
  assert.equal(loaded.cars[0].riders.length, 1);
  assert.equal(loaded.passengers.find((p) => p.kind === 'boss')?.state, 'waiting');
  assert.equal(canServeFloor(loaded, loaded.cars[0], 0), false, '载着人的轿厢接不了老板');

  const solo = sandbox();
  spawnPassenger(solo, 1, 3, 'boss');
  spawnPassenger(solo, 1, 2, 'worker');
  dispatch(solo, 0, 1);
  advance(solo, 1.4);
  assert.equal(solo.cars[0].riders.length, 1, '老板上车后工人挤不上去');
  assert.equal(solo.passengers.find((p) => p.kind === 'worker')?.state, 'waiting');
  advance(solo, 8);
  assert.equal(solo.totals.delivered, 1);
  assert.equal(solo.passengers.find((p) => p.kind === 'worker')?.state, 'waiting');
});

test('搬家工占两个名额', () => {
  const s = sandbox();
  spawnPassenger(s, 0, 3, 'mover');
  spawnPassenger(s, 0, 2, 'worker');
  advance(s, 1.2);
  assert.equal(s.cars[0].load, PASSENGER_DEFS.mover.slots + 1);
  assert.equal(s.cars[0].riders.length, 2);
  advance(s, 8);
  assert.equal(s.totals.delivered, 2);
});

test('耐心耗尽会气走并扣信誉，信誉归零立即停业', () => {
  const s = quietRun('standard', 11);
  s.hearts = 2;
  s.maxHearts = 2;
  spawnPassenger(s, 3, 0, 'boss');
  const events = advance(s, 80);
  const storm = events.find((e) => e.type === 'storm');
  assert.ok(storm && storm.type === 'storm');
  assert.equal(storm.hearts, 0, '老板气走扣两颗心');
  assert.equal(s.phase, 'gameover');
  assert.equal(s.hearts, 0);
  assert.ok(events.some((e) => e.type === 'gameover'));
  assert.equal(s.passengers.length, 0);
  assert.equal(s.totals.stormed, 1);
});

test('上班族气走只扣一颗心，连击同时清零', () => {
  const s = quietRun('standard', 12);
  s.combo = 5;
  s.comboT = 3;
  spawnPassenger(s, 3, 0, 'worker');
  const events = advance(s, 60);
  assert.ok(events.some((e) => e.type === 'storm'));
  assert.equal(s.hearts, DIFFICULTY_DEFS.standard.hearts - 1);
  assert.equal(s.combo, 0);
});

test('带教局不掉信誉、不走时钟', () => {
  const s = createRun('casual', 5, true);
  const hearts = s.hearts;
  const id = spawnPassenger(s, 3, 0, 'courier');
  advance(s, 20);
  assert.equal(s.hearts, hearts);
  assert.equal(s.clock, 0);
  assert.equal(s.phase, 'tutorial');
  assert.equal(s.passengers.find((p) => p.id === id)?.state, 'waiting', '没人派梯，客人应当还在等');

  const events = advance(s, 60);
  assert.ok(events.some((e) => e.type === 'storm'), '带教局里客人照样会气走');
  assert.equal(s.hearts, hearts, '但不掉信誉');
  assert.equal(s.clock, 0);
  assert.equal(s.phase, 'tutorial');
});

test('派梯助手挑最近的空梯；全满时拒绝并给出反馈', () => {
  const s = sandbox(2);
  s.cars[1].y = 4;
  const picked = dispatchAuto(s, 3);
  assert.equal(picked, 1, '离 3 楼更近的是二号梯');

  const full = sandbox(1);
  for (let i = 0; i < BASE_CAPACITY; i += 1) spawnPassenger(full, 0, 2, 'worker');
  advance(full, 1.6);
  assert.equal(full.cars[0].load, BASE_CAPACITY);
  full.events.length = 0;
  assert.equal(dispatchAuto(full, 3), -1);
  assert.ok(full.events.some((e) => e.type === 'reject' && e.reason === 'full'));
});

test('智能调度升级让空闲电梯自己接客', () => {
  const s = sandbox();
  s.upgrades.auto = 1;
  spawnPassenger(s, 3, 0, 'worker');
  advance(s, 8);
  assert.equal(s.totals.delivered, 1, '没人操作也应当把客人送走');

  const manual = sandbox();
  spawnPassenger(manual, 3, 0, 'worker');
  advance(manual, 8);
  assert.equal(manual.totals.delivered, 0, '没有升级时不该自动派梯');
  assert.equal(mostUrgentFloor(manual), 3);
});

test('一天结束后进入结算，给出三项互不重复的升级', () => {
  const s = createRun('standard', 20261204);
  const events = advance(s, 200, createBotMemory('ace', 1));
  assert.equal(s.phase, 'summary');
  assert.ok(events.some((e) => e.type === 'dayEnd'));
  assert.equal(s.offers.length, 3);
  assert.equal(new Set(s.offers).size, 3);
  assert.equal(s.dayStats.spawned, s.dayStats.delivered + s.dayStats.stormed);
  assert.equal(s.dayStats.tips, s.tips);
  assert.ok(s.dayStats.delivered > 0);
  const frozen = s.time;
  stepRun(s, STEP);
  assert.equal(s.time, frozen, '结算期间不再推进');
});

test('升级真实生效：加梯、扩容、提速、补信誉', () => {
  const s = createRun('standard', 42);
  advance(s, 200, createBotMemory('ace', 2));
  assert.equal(s.phase, 'summary');
  s.offers = ['shaft', 'capacity', 'speed'];
  const before = s.cars.length;
  const baseSpeed = carSpeed(s);
  assert.equal(pickUpgrade(s, 'shaft'), true);
  assert.equal(s.cars.length, before + 1);
  assert.equal(s.day, 2);
  assert.equal(s.phase, 'day');
  assert.equal(s.upgrades.shaft, 1);

  s.phase = 'summary';
  s.offers = ['capacity', 'speed', 'door'];
  pickUpgrade(s, 'capacity');
  assert.equal(s.capacity, BASE_CAPACITY + 1);
  assert.equal(s.day, 3);

  s.phase = 'summary';
  s.offers = ['speed', 'door', 'tips'];
  pickUpgrade(s, 'speed');
  assert.ok(carSpeed(s) > baseSpeed);

  s.phase = 'summary';
  s.offers = ['rep', 'door', 'tips'];
  s.hearts = 2;
  pickUpgrade(s, 'rep');
  assert.equal(s.hearts, 3);

  // 不在候选里的升级不能选；也可以什么都不选
  s.phase = 'summary';
  s.offers = ['door', 'tips', 'chain'];
  assert.equal(pickUpgrade(s, 'shaft'), false);
  assert.equal(skipUpgrade(s), true);
  assert.equal(s.phase, 'day');
  assert.equal(s.day, 6);
});

test('满级的升级不会再出现在候选里，信誉满时不卖公关', () => {
  const s = createRun('standard', 77);
  s.upgrades.speed = UPGRADE_DEFS.speed.max;
  s.upgrades.shaft = UPGRADE_DEFS.shaft.max;
  advance(s, 200, createBotMemory('ace', 3));
  assert.equal(s.phase, 'summary');
  assert.ok(!s.offers.includes('speed'));
  assert.ok(!s.offers.includes('shaft'));
  assert.ok(!s.offers.includes('rep'));
});

test('楼层逐日加高，第二天起每天有一场事件', () => {
  for (const d of ['casual', 'standard', 'hard'] as const) {
    const def = DIFFICULTY_DEFS[d];
    assert.equal(floorsForDay(d, 1), def.floors);
    assert.equal(floorsForDay(d, 30), def.maxFloors);
  }
  const s = createRun('standard', 8);
  assert.equal(s.eventId, null, '第一天不安排事件');
  advance(s, 200, createBotMemory('ace', 4));
  s.offers = ['tips', 'door', 'chain'];
  pickUpgrade(s, 'tips');
  assert.equal(s.floors, 7);
  assert.ok(s.eventId, '第二天应当安排一场事件');
  assert.ok(s.eventAt > 0 && s.eventAt < s.dayLen);
  const events = advance(s, s.dayLen + 30, createBotMemory('ace', 5));
  assert.ok(events.some((e) => e.type === 'banner' && e.kind === 'event'), '事件应当有横幅');
  assert.equal(s.passengers.length, 0);
});

test('存档快照能原样恢复出一局，损坏的存档安全回退', () => {
  const s = createRun('standard', 909);
  advance(s, 200, createBotMemory('ace', 6));
  s.offers = ['shaft', 'tips', 'door'];
  pickUpgrade(s, 'shaft');
  const cp = makeCheckpoint(s);
  const back = restoreRun(cp);
  assert.equal(back.day, 2);
  assert.equal(back.tips, s.tips);
  assert.equal(back.hearts, s.hearts);
  assert.equal(back.cars.length, s.cars.length);
  assert.deepEqual(back.upgrades, s.upgrades);
  assert.equal(back.phase, 'day');
  assert.equal(back.clock, 0);

  const raw = JSON.stringify(cp);
  assert.deepEqual(parseCheckpoint(raw), cp);
  assert.equal(parseCheckpoint('{broken'), null);
  assert.equal(parseCheckpoint(null), null);
  assert.equal(parseCheckpoint(JSON.stringify({ ...cp, day: 0 })), null);
  assert.equal(parseCheckpoint(JSON.stringify({ ...cp, hearts: 0 })), null);
  assert.equal(parseCheckpoint(JSON.stringify({ ...cp, difficulty: 'nope' })), null);
  const trimmed = parseCheckpoint(JSON.stringify({ ...cp, upgrades: { speed: 99, bogus: 3 } }));
  assert.equal(trimmed?.upgrades.speed, UPGRADE_DEFS.speed.max);
  assert.deepEqual(Object.keys(trimmed?.upgrades ?? {}), ['speed']);

  const meta = defaultMeta();
  assert.equal(parseMeta(null).version, 1);
  assert.deepEqual(parseMeta(JSON.stringify(meta)), meta);
  assert.equal(parseMeta('{broken').runs, 0);
  assert.equal(parseMeta(JSON.stringify({ version: 2, runs: 9 })).runs, 0);
  assert.equal(parseMeta(JSON.stringify({ version: 1, preferredDifficulty: 'x' })).preferredDifficulty, 'standard');
  assert.ok(DDT_META_KEY.startsWith('43gg.ding_dong_tower.'));
  assert.ok(DDT_RUN_KEY.startsWith('43gg.ding_dong_tower.'));
});

test('数值与文案工具自洽', () => {
  let area = 0;
  const n = 600;
  for (let i = 0; i < n; i += 1) area += dayShape((i + 0.5) / n) / n;
  assert.ok(Math.abs(area - 1) < 0.01, `平均客流应为 1，实际 ${area}`);
  assert.ok(dayShape(0.17) > dayShape(0.34));
  assert.ok(dayShape(0.74) > dayShape(0.95));
  assert.equal(clockLabel(0, 100), '08:00');
  assert.equal(clockLabel(100, 100), '20:00');
  assert.equal(clockLabel(50, 100), '14:00');
  assert.equal(floorTheme(0, 6).id, 'lobby');
  assert.equal(floorTheme(5, 6).id, 'bar');
  assert.notEqual(floorTheme(2, 6).id, 'lobby');
});

test('会调度的人能撑过标准难度的一整周，放着不管或乱点会停业', () => {
  const ace = createRun('standard', 20261204);
  const aceBot = createBotMemory('ace', 11);
  for (let day = 1; day <= DAY_COUNT && ace.phase !== 'gameover'; day += 1) {
    advance(ace, 400, aceBot);
    if (ace.phase === 'summary') pickUpgrade(ace, botPick(ace)!);
  }
  assert.equal(ace.phase, 'day', '高手应当撑过第七天');
  assert.equal(ace.day, DAY_COUNT + 1);
  assert.ok(ace.cleared, '应当标记通关');
  assert.ok(ace.tips > 0);

  const idle = createRun('standard', 20261204);
  advance(idle, 400);
  assert.equal(idle.phase, 'gameover', '放着不管必然停业');
  assert.equal(idle.day, 1);

  const novice = createRun('standard', 20261204);
  const noviceBot = createBotMemory('novice', 12);
  for (let day = 1; day <= DAY_COUNT && novice.phase !== 'gameover'; day += 1) {
    advance(novice, 400, noviceBot);
    if (novice.phase === 'summary') pickUpgrade(novice, botPick(novice)!);
  }
  assert.equal(novice.phase, 'gameover', '乱点一通撑不到通关');
  assert.ok(novice.day < DAY_COUNT);
});

test('新手在轻松难度下靠最朴素的调度也能活过前三天', () => {
  const s = createRun('casual', 20261204);
  const bot = createBotMemory('novice', 21);
  for (let day = 1; day <= 3 && s.phase !== 'gameover'; day += 1) {
    advance(s, 400, bot);
    if (s.phase === 'summary') pickUpgrade(s, botPick(s)!);
  }
  assert.notEqual(s.phase, 'gameover');
  assert.equal(s.day, 4);
});
