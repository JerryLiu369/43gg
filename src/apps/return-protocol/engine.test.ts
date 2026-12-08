import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WIDTH, HEIGHT, STEP, STAGES, UPGRADES, EMPTY_INPUT,
  createGame, startGame, random, capacity, catchRadius, release, chooseUpgrade, step,
  type Game, type Input, type Bullet, type Enemy, type Difficulty, type UpgradeId,
} from './engine.ts';

const HOLD: Input = { ...EMPTY_INPUT, holding: true };

function near(actual: number, expected: number, epsilon = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} != ${expected}`);
}

// 边界测试隔离自然刷怪；完整通关测试不使用此夹具，不改生命或敌人属性。
function arena(): Game {
  const g = createGame(4317);
  startGame(g);
  g.spawnTimer = 10000;
  return g;
}

function incoming(g: Game, overrides: Partial<Bullet> = {}): Bullet {
  const b: Bullet = {
    id: g.nextId++, x: g.player.x, y: g.player.y, vx: 0, vy: 0,
    friendly: false, power: 1, target: -1, life: 10, heavy: false, ...overrides,
  };
  g.bullets.push(b);
  return b;
}

function recipient(g: Game, overrides: Partial<Enemy> = {}): Enemy {
  const e: Enemy = {
    id: g.nextId++, x: 360, y: 160, homeX: 360, kind: 'drone', hp: 100,
    maxHp: 100, radius: 27, timer: 10000, age: 0, hit: 0, pattern: 0, ...overrides,
  };
  g.enemies.push(e);
  return e;
}

function advance(g: Game, frames: number, input: Input = EMPTY_INPUT) {
  for (let i = 0; i < frames; i++) step(g, input);
}

function assertFinite(value: unknown, path = 'game') {
  if (typeof value === 'number') assert.ok(Number.isFinite(value), `${path}: ${value}`);
  else if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) assertFinite(child, `${path}.${key}`);
  }
}

test('同种子与相同输入得到逐帧一致的状态，随机种子相互隔离', () => {
  const a = createGame(2026);
  const b = createGame(2026);
  const c = createGame(2027);
  assert.deepEqual(a, b);
  assert.notEqual(random(a), random(c));
  near(random(b), a.seed / 4294967296);
  startGame(a);
  startGame(b);
  for (let frame = 0; frame < 1800; frame++) {
    const input: Input = {
      x: Math.sin(frame / 40), y: Math.cos(frame / 70), target: null,
      holding: frame % 300 < 216, pulse: frame % 720 === 0,
    };
    step(a, input);
    step(b, input);
    assert.deepEqual(a, b, `第 ${frame} 帧发生分歧`);
  }
});

for (const phase of ['ready', 'upgrade', 'won', 'lost'] as const) {
  test(`${phase} 暂停阶段不推进时钟、弹幕、热量、位置或事件`, () => {
    const g = arena();
    incoming(g);
    recipient(g);
    g.beams.push({ x: g.player.x, age: 1.3, life: 1, width: 38 });
    g.player.holding = true;
    g.player.orbit = [1];
    g.player.heat = 0.5;
    g.player.pulseCooldown = 4;
    g.phase = phase;
    const before = structuredClone(g);
    advance(g, 300, { x: 1, y: -1, target: { x: 20, y: 20 }, holding: false, pulse: true });
    assert.deepEqual(g, before);
    startGame(g);
    assert.equal(g.phase, phase === 'ready' ? 'playing' : phase);
  });
}

test('按住可在碰撞前吸收普通弹和重弹，不扣护盾', () => {
  const g = arena();
  incoming(g);
  incoming(g, { x: g.player.x + 70, heavy: true });
  step(g, HOLD);
  assert.equal(g.player.hp, g.player.maxHp);
  assert.deepEqual(g.player.orbit, [1, 1.7]);
  assert.equal(g.caught, 2);
  assert.equal(g.score, 10);
  assert.equal(g.bullets.length, 0);
  assert.equal(g.events.filter(e => e === 'catch').length, 2);
  assert.equal(g.events.includes('hurt'), false);
  assert.equal(g.tutorial, 1);
});

test('满仓仍拦截弹幕但不额外计分，容量和磁吸升级扩大上限', () => {
  const g = arena();
  assert.equal(capacity(g), 18);
  assert.equal(catchRadius(g), 116);
  g.upgrades.pocket = 2;
  g.upgrades.magnet = 1;
  assert.equal(capacity(g), 34);
  assert.equal(catchRadius(g), 140);
  g.player.orbit = Array(capacity(g)).fill(1);
  incoming(g);
  step(g, HOLD);
  assert.equal(g.player.orbit.length, 34);
  assert.equal(g.player.hp, 6);
  assert.equal(g.caught, 0);
  assert.equal(g.score, 0);
  assert.ok(g.player.heat > 0.017);
  assert.equal(g.bullets.length, 0);
});

test('松手自动退回、弹仓归零，并追踪移动目标命中', () => {
  const g = arena();
  const e = recipient(g);
  incoming(g);
  step(g, HOLD);
  step(g, EMPTY_INPUT);
  assert.equal(g.player.holding, false);
  assert.equal(g.player.orbit.length, 0);
  assert.equal(g.returned, 1);
  assert.equal(g.lastVolley, 1);
  assert.equal(g.biggest, 1);
  assert.equal(g.bullets[0].target, e.id);
  assert.equal(g.bullets[0].friendly, true);
  assert.ok(g.events.includes('send'));
  advance(g, 180);
  near(e.hp, 97);
  assert.ok(g.events.includes('hit'));
  assert.equal(g.bullets.length, 0);
  assert.equal(g.tutorial, 2);
});

test('原目标消失后会重新追踪最近的存活敌人', () => {
  const g = arena();
  const first = recipient(g, { y: 400 });
  const second = recipient(g, { x: 450, homeX: 450 });
  g.player.orbit = [1];
  release(g);
  assert.equal(g.bullets[0].target, first.id);
  first.hp = 0;
  step(g, EMPTY_INPUT);
  assert.equal(g.bullets[0].target, second.id);
  advance(g, 180);
  near(second.hp, 97);
});

test('12 发恰好触发 1.5 倍批量加成，保留重弹、急件章和复写倍率', () => {
  const small = arena();
  small.player.orbit = Array(11).fill(1);
  release(small);
  assert.equal(small.bullets.length, 11);
  assert.ok(small.bullets.every(b => b.power === 3 && !b.heavy));
  assert.ok(small.events.includes('send'));
  const batch = arena();
  batch.upgrades.stamp = 1;
  batch.upgrades.carbon = 2;
  batch.player.orbit = [1.7, ...Array(11).fill(1)];
  release(batch);
  assert.equal(batch.bullets.length, 20);
  near(batch.bullets[0].power, 4 * 1.5 * 1.7);
  near(batch.bullets[1].power, 4 * 1.5);
  near(batch.bullets[12].power, batch.bullets[0].power);
  assert.ok(batch.bullets.every(b => b.heavy));
  assert.equal(batch.returned, 20);
  assert.equal(batch.biggest, 12);
  assert.equal(batch.player.orbit.length, 0);
  assert.ok(batch.events.includes('mega'));
});

test('过载强制弱化退件并锁定吸收，冷却后恢复', () => {
  const g = arena();
  g.player.orbit = [1];
  g.player.holding = true;
  g.player.heat = 0.999;
  step(g, HOLD);
  assert.equal(g.player.holding, false);
  assert.equal(g.player.orbit.length, 0);
  near(g.bullets[0].power, 3 * 0.65);
  near(g.player.cooldown, 1.35);
  near(g.player.heat, 1);
  assert.ok(g.events.includes('overheat'));
  advance(g, 120, HOLD);
  assert.equal(g.player.holding, false);
  assert.ok(g.player.cooldown > 0);
  assert.ok(g.player.heat < 0.6);
  advance(g, 50, HOLD);
  near(g.player.cooldown, 0);
  assert.equal(g.player.holding, true);
  assert.equal(g.events.filter(e => e === 'overheat').length, 1);
});

test('冷却升级降低持有热量并加速释放后的散热', () => {
  const plain = arena();
  const cold = arena();
  plain.player.orbit = [1];
  cold.player.orbit = [1];
  cold.upgrades.coolant = 2;
  advance(plain, 120, HOLD);
  advance(cold, 120, HOLD);
  near(cold.player.heat, plain.player.heat * 0.75 ** 2);
  release(plain);
  release(cold);
  plain.player.heat = cold.player.heat = 0.8;
  advance(plain, 60);
  advance(cold, 60);
  near(plain.player.heat, 0.59);
  near(cold.player.heat, 0.47);
});

test('同帧多次伤害只扣一格，1.6 秒无敌结束后才能再次受伤', () => {
  const g = arena();
  incoming(g);
  incoming(g);
  step(g, EMPTY_INPUT);
  assert.equal(g.player.hp, 5);
  near(g.player.invulnerable, 1.6);
  advance(g, 120);
  incoming(g);
  step(g, EMPTY_INPUT);
  assert.equal(g.player.hp, 5);
  advance(g, 74);
  incoming(g);
  step(g, EMPTY_INPUT);
  assert.equal(g.player.hp, 4);
  assert.equal(g.events.filter(e => e === 'hurt').length, 2);
});

test('护盾耗尽进入失败，随后再输入也不会继续模拟', () => {
  const g = arena();
  g.player.hp = 1;
  g.combo = 4;
  incoming(g);
  step(g, EMPTY_INPUT);
  assert.equal(g.phase, 'lost');
  assert.equal(g.player.hp, 0);
  assert.equal(g.combo, 0);
  assert.equal(g.player.holding, false);
  const lost = structuredClone(g);
  advance(g, 300, HOLD);
  assert.deepEqual(g, lost);
});

test('紧急签收覆盖 210 半径并提供无敌，六秒内不能重复触发', () => {
  const g = arena();
  incoming(g, { x: g.player.x + 190 });
  const outside = incoming(g, { x: g.player.x + 211 });
  step(g, { ...EMPTY_INPUT, pulse: true });
  assert.deepEqual(g.player.orbit, [1]);
  assert.equal(g.caught, 1);
  near(g.player.pulseCooldown, 6);
  near(g.player.invulnerable, 0.8);
  assert.ok(g.bullets.some(b => b.id === outside.id));
  incoming(g, { x: g.player.x + 150 });
  advance(g, 719, { ...EMPTY_INPUT, pulse: true });
  assert.equal(g.events.filter(e => e === 'pulse').length, 1);
  assert.equal(g.caught, 1);
  advance(g, 2, { ...EMPTY_INPUT, pulse: true });
  assert.equal(g.events.filter(e => e === 'pulse').length, 2);
  assert.equal(g.caught, 2);
  assert.equal(g.player.hp, g.player.maxHp);
});

test('激光有预警，激活后不能被持有吸收，离开扫描线可避免伤害', () => {
  const g = arena();
  g.beams.push({ x: g.player.x, age: 0, life: 1.8, width: 38 });
  advance(g, 120, HOLD);
  assert.equal(g.player.hp, 6);
  assert.equal(g.caught, 0);
  advance(g, 102, HOLD);
  assert.equal(g.player.hp, 5);
  assert.equal(g.player.orbit.length, 0);
  const safe = arena();
  safe.beams.push({ x: safe.player.x + 80, age: 1.25, life: 0.5, width: 38 });
  advance(safe, 120, HOLD);
  assert.equal(safe.player.hp, 6);
  assert.equal(safe.caught, 0);
  assert.equal(safe.beams.length, 0);
});

test('紧急签收不消除激光，只用其有限无敌窗口抵挡', () => {
  const g = arena();
  g.beams.push({ x: g.player.x, age: 1.25, life: 1.8, width: 38 });
  step(g, { ...HOLD, pulse: true });
  assert.equal(g.beams.length, 1);
  assert.equal(g.caught, 0);
  assert.equal(g.player.hp, 6);
  advance(g, 100, HOLD);
  assert.equal(g.player.hp, 5);
});

test('只接受升级阶段内的合法候选，升关时复位资源与弹幕', () => {
  const g = arena();
  const before = structuredClone(g);
  assert.equal(chooseUpgrade(g, 'stamp'), false);
  assert.deepEqual(g, before);
  g.phase = 'upgrade';
  g.choices = ['insurance', 'stamp', 'carbon'];
  const waiting = structuredClone(g);
  assert.equal(chooseUpgrade(g, 'nova'), false);
  assert.equal(chooseUpgrade(g, 'not-an-upgrade' as UpgradeId), false);
  assert.deepEqual(g, waiting);
  g.player.hp = 3;
  g.player.x = 100;
  g.player.orbit = [1];
  g.player.heat = 1;
  g.player.cooldown = 1;
  g.player.pulseCooldown = 6;
  incoming(g);
  g.beams.push({ x: 100, age: 0, life: 1, width: 38 });
  assert.equal(chooseUpgrade(g, 'insurance'), true);
  assert.equal(g.stage, 1);
  assert.equal(g.phase, 'playing');
  assert.equal(g.upgrades.insurance, 1);
  assert.equal(g.player.maxHp, 7);
  assert.equal(g.player.hp, 6);
  near(g.player.x, WIDTH / 2);
  near(g.player.y, HEIGHT * 0.73);
  near(g.player.invulnerable, 1.5);
  assert.equal(g.player.heat + g.player.cooldown + g.player.pulseCooldown, 0);
  assert.deepEqual(g.player.orbit, []);
  assert.deepEqual(g.bullets, []);
  assert.deepEqual(g.beams, []);
  assert.deepEqual(g.choices, []);
  assert.equal(chooseUpgrade(g, 'insurance'), false);
});

test('六关三首领完整推进，候选不重复且排除满级项，终关进入胜利', () => {
  const g = arena();
  assert.equal(STAGES.length, 6);
  assert.equal(STAGES.filter(s => s.boss).length, 3);
  g.upgrades.stamp = 3;
  for (let stage = 0; stage < STAGES.length; stage++) {
    assert.equal(g.stage, stage);
    g.spawned = STAGES[stage].count;
    g.stageKills = STAGES[stage].count;
    g.player.hp = 2;
    g.player.orbit = [1];
    incoming(g, { x: 40 });
    advance(g, 149);
    assert.equal(g.phase, 'playing');
    advance(g, 2);
    assert.equal(g.player.hp, 3);
    assert.deepEqual(g.player.orbit, []);
    assert.deepEqual(g.bullets, []);
    if (stage < STAGES.length - 1) {
      assert.equal(g.phase, 'upgrade');
      assert.equal(g.choices.length, 3);
      assert.equal(new Set(g.choices).size, 3);
      assert.ok(g.choices.every(id => UPGRADES.some(u => u.id === id) && g.upgrades[id] < 3));
      assert.equal(g.choices.includes('stamp'), false);
      assert.equal(chooseUpgrade(g, g.choices[0]), true);
    } else {
      assert.equal(g.phase, 'won');
      assert.equal(chooseUpgrade(g, 'stamp'), false);
    }
  }
  assert.equal(g.score, 3000);
  assert.equal(g.events.filter(e => e === 'clear').length, 6);
});

test('无目标退件与大幅移动、零/负/过长时间步保持有限数值和边界', () => {
  const g = arena();
  g.player.orbit = Array(18).fill(1.7);
  release(g);
  assert.ok(g.bullets.every(b => b.target === -1));
  for (let frame = 0; frame < 1000; frame++) {
    const before = g.time;
    const dt = [-1, 0, STEP, 0.25][frame % 4];
    step(g, { ...EMPTY_INPUT, target: { x: frame % 2 ? -10000 : 10000, y: frame % 3 ? -10000 : 10000 } }, dt);
    near(g.time - before, Math.max(0, Math.min(dt, 1 / 30)));
    assert.ok(g.player.x >= 28 && g.player.x <= WIDTH - 28);
    assert.ok(g.player.y >= 65 && g.player.y <= HEIGHT - 35);
    assertFinite(g);
  }
});

type StageReport = { stage: number; seconds: number; damage: number; hp: number };
type Playthrough = {
  phase: Game['phase']; seconds: number; damage: number; hp: number;
  caught: number; returned: number; stages: StageReport[]; upgrades: Game['upgrades'];
};

// 仅通过正常输入与升级选择完成整局，不改生命、敌人或阶段。
function playthrough(seed: number, difficulty: Difficulty): Playthrough {
  const g = createGame(seed, difficulty);
  startGame(g);
  const priority: UpgradeId[] = ['insurance', 'stamp', 'carbon', 'magnet', 'coolant', 'pocket', 'lightning', 'nova'];
  const stages: StageReport[] = [];
  let targetX = WIDTH / 2;
  let damage = 0;
  let eventCursor = 0;
  let previousTime = 0;
  let previousDamage = 0;
  const recordStage = () => {
    stages.push({ stage: g.stage + 1, seconds: +(g.time - previousTime).toFixed(2), damage: damage - previousDamage, hp: g.player.hp });
    previousTime = g.time;
    previousDamage = damage;
  };
  for (let frame = 0; frame < 120 * 360 && g.phase !== 'won' && g.phase !== 'lost'; frame++) {
    if (g.phase === 'upgrade') {
      recordStage();
      const id = priority.find(candidate => g.choices.includes(candidate));
      assert.ok(id, '每次升关至少有一个合法候选');
      assert.equal(chooseUpgrade(g, id), true);
      targetX = WIDTH / 2;
    }
    const forbidden = g.beams.map(beam => beam.x);
    if (forbidden.some(x => Math.abs(targetX - x) < 85)) {
      const safe = [100, 200, 300, 420, 520, 620].filter(x => forbidden.every(bx => Math.abs(x - bx) > 90));
      targetX = safe.sort((a, b) => Math.abs(a - g.player.x) - Math.abs(b - g.player.x))[0] ?? WIDTH / 2;
    }
    const holding = g.stageTime % 2.5 < 1.8;
    const pulse = !holding && g.bullets.some(b => !b.friendly && Math.hypot(b.x - g.player.x, b.y - g.player.y) < 85);
    step(g, { x: 0, y: 0, target: { x: targetX, y: 614 }, holding, pulse });
    for (; eventCursor < g.events.length; eventCursor++) if (g.events[eventCursor] === 'hurt') damage++;
    assert.ok(g.player.hp >= 0 && g.player.hp <= g.player.maxHp);
    assert.ok(g.player.heat >= 0 && g.player.heat <= 1);
    assert.ok(g.player.orbit.length <= capacity(g));
    if (frame % 120 === 0) assertFinite(g);
  }
  assertFinite(g);
  recordStage();
  return {
    phase: g.phase, seconds: +g.time.toFixed(2), damage, hp: g.player.hp,
    caught: g.caught, returned: g.returned, stages, upgrades: g.upgrades,
  };
}

for (const difficulty of ['casual', 'standard'] as const) {
  for (const seed of [4317, 17, 2026]) {
    test(`正常输入完整通关且无 NaN：${difficulty} / 种子 ${seed}`, t => {
      const result = playthrough(seed, difficulty);
      t.diagnostic(JSON.stringify({ difficulty, seed, ...result }));
      assert.equal(result.phase, 'won', JSON.stringify(result));
      assert.deepEqual(result.stages.map(s => s.stage), [1, 2, 3, 4, 5, 6]);
      assert.ok(result.seconds > 60 && result.seconds < 240, '完整流程应在 1–4 分钟内结束');
      assert.ok(result.stages.every(s => s.seconds > 0 && s.seconds < 90), '任何单关不应阻塞超过 90 秒');
      assert.ok(result.caught > 0 && result.returned > 0);
    });
  }
}

test('加急难度正常输入可通关，同种子完整流程可重放', t => {
  const a = playthrough(4317, 'express');
  const b = playthrough(4317, 'express');
  assert.deepEqual(a, b);
  t.diagnostic(JSON.stringify({ difficulty: 'express', seed: 4317, ...a }));
  assert.equal(a.phase, 'won');
  assert.equal(a.stages.length, 6);
  assert.ok(a.seconds < 240);
});
