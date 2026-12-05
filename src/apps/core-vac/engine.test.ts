import test from 'node:test';
import assert from 'node:assert/strict';
import { Bot } from './game/bot.ts';
import { BOSS_FLOOR, FLOORS } from './game/floors.ts';
import { Game } from './game/engine.ts';
import { generateFloor, settle } from './game/levelgen.ts';
import type { FloorData } from './game/levelgen.ts';
import { blockedAt } from './game/physics.ts';
import { buyHeal, buyUpgrade, createRun, offerPrice, openShop, reroll } from './game/run.ts';
import { TUTORIAL_STEPS, createTutorial } from './game/tutorial.ts';
import { idleInput } from './game/types.ts';
import type { InputFrame } from './game/types.ts';
import { deriveStats } from './game/upgrades.ts';
import { M } from './sim/materials.ts';
import { World } from './sim/world.ts';

/** An open room with a floor, so mechanics can be checked without level noise. */
function room(): FloorData {
  const world = new World(160, 96, 3);
  for (let y = 70; y < 95; y++) for (let x = 1; x < 159; x++) world.set(x, y, M.DIRT);
  settle(world, 2);
  return { floor: 0, world, spawn: { x: 40, y: 59 }, exit: { x: 130, y: 54, w: 14, h: 16 }, enemies: [], boss: null };
}

function input(patch: Partial<InputFrame> = {}): InputFrame {
  return { ...idleInput(), ...patch };
}

function play(g: Game, ticks: number, patch: Partial<InputFrame> = {}): void {
  for (let i = 0; i < ticks; i++) g.step(input(patch));
}

function tankTotal(g: Game, mat: number): number {
  return g.run.tanks.filter((t) => t.mat === mat).reduce((s, t) => s + t.amount, 0);
}

test('level generation is deterministic for a seed, floor and difficulty', () => {
  for (const floor of [0, 3, BOSS_FLOOR]) {
    const a = generateFloor(1234, floor, 'regular');
    const b = generateFloor(1234, floor, 'regular');
    assert.deepEqual(a.world.mat, b.world.mat);
    assert.deepEqual(a.enemies, b.enemies);
  }
});

test('every floor starts the janitor in open space and has a reachable drill', () => {
  for (let floor = 0; floor < BOSS_FLOOR; floor++) {
    for (const seed of [5, 77, 4096, 90001]) {
      const data = generateFloor(seed, floor, 'regular');
      assert.ok(!blockedAt(data.world, data.spawn.x, data.spawn.y, 5, 11, false), `spawn blocked ${floor}/${seed}`);
      assert.ok(data.exit, 'non-boss floors have a drill');
      const g = new Game(data, createRun(seed, 'regular'));
      assert.ok(new Bot().reachable(g), `drill unreachable on floor ${floor} seed ${seed}`);
      const minimum = FLOORS[floor]!.enemies.reduce((s, [, n]) => s + n, 0) * 0.7;
      assert.ok(data.enemies.length >= minimum, `too few pests on ${floor}/${seed}: ${data.enemies.length}`);
    }
  }
});

test('the boss floor has a boss and no drill', () => {
  const data = generateFloor(9, BOSS_FLOOR, 'regular');
  assert.ok(data.boss);
  assert.equal(data.exit, null);
});

test('suction digs dirt into sand and spraying empties the tank again', () => {
  const g = new Game(room(), createRun(1, 'regular'));
  g.run.tanks = [{ mat: M.EMPTY, amount: 0 }, { mat: M.EMPTY, amount: 0 }, { mat: M.EMPTY, amount: 0 }];
  play(g, 20);
  play(g, 90, { suck: true, aimX: 0.4, aimY: 1 });
  const got = tankTotal(g, M.SAND);
  assert.ok(got > 80, `expected to collect sand, got ${got}`);
  play(g, 30, { spray: true, aimX: 1, aimY: -0.2 });
  assert.ok(tankTotal(g, M.SAND) <= got - 100);
});

test('each material gets its own tank and a full backpack rejects a fourth', () => {
  const g = new Game(room(), createRun(1, 'regular'));
  const cap = g.stats.tankCap;
  g.run.tanks = [
    { mat: M.SAND, amount: cap },
    { mat: M.WATER, amount: cap },
    { mat: M.OIL, amount: cap },
  ];
  for (let x = 48; x < 62; x++) for (let y = 60; y < 70; y++) g.world.set(x, y, M.LAVA);
  g.player.inv = 9999;
  play(g, 30, { suck: true, aimX: 1, aimY: 0.2 });
  assert.equal(tankTotal(g, M.LAVA), 0);
  assert.ok(g.run.tanks.every((t) => t.amount <= cap));
});

test('sprayed sand wounds a creature and pays out gold when it dies', () => {
  const g = new Game(room(), createRun(1, 'regular'));
  const e = g.spawnEnemy('beetle', 70, 62);
  e.aggro = false;
  g.run.tanks[0] = { mat: M.SAND, amount: 420 };
  g.player.inv = 99999;
  for (let i = 0; i < 400 && !e.dead; i++) {
    g.run.tanks[0] = { mat: M.SAND, amount: 420 };
    g.step(input({ spray: true, aimX: e.x - g.player.x, aimY: e.y - g.player.y - 3 }));
  }
  assert.ok(e.dead, `beetle survived with ${e.hp}`);
  assert.equal(g.run.stats.kills, 1);
  assert.ok(g.pickups.length > 0 || g.run.gold > 0);
});

test('oil then a spark sets a creature ablaze and records the trick', () => {
  const g = new Game(room(), createRun(1, 'regular'));
  const e = g.spawnEnemy('toad', 68, 61);
  g.player.inv = 99999;
  e.cd = 99999;
  g.run.tanks[0] = { mat: M.OIL, amount: 420 };
  const aim = () => ({ aimX: e.x + e.w / 2 - (g.player.x + 2.5), aimY: e.y + 2 - (g.player.y + 4) });
  for (let i = 0; i < 45; i++) g.step(input({ spray: true, ...aim() }));
  assert.ok(e.oil > 0, 'toad should be oiled');
  for (let i = 0; i < 40 && e.burn <= 0; i++) g.step(input({ spark: true, ...aim() }));
  assert.ok(e.burn > 0, 'toad should catch fire');
  for (let i = 0; i < 600 && !e.dead; i++) {
    e.cd = 99999;
    g.step(input());
  }
  assert.ok(e.dead);
  assert.ok(g.discovered.has('torch'));
});

test('water petrifies fire creatures into stone', () => {
  const g = new Game(room(), createRun(1, 'regular'));
  const e = g.spawnEnemy('slug', 68, 62);
  e.cd = 99999;
  g.player.inv = 99999;
  for (let i = 0; i < 500 && !e.dead; i++) {
    g.run.tanks[0] = { mat: M.WATER, amount: 420 };
    e.cd = 99999;
    g.step(input({ spray: true, aimX: e.x + 4 - g.player.x, aimY: e.y - g.player.y - 4 }));
  }
  assert.ok(e.dead);
  assert.ok(g.discovered.has('petrify'));
  assert.ok(g.world.mat.includes(M.STONE));
});

test('standing in lava kills, and the run records it', () => {
  const g = new Game(room(), createRun(1, 'regular'));
  for (let x = 20; x < 70; x++) for (let y = 62; y < 70; y++) g.world.set(x, y, M.LAVA);
  for (let i = 0; i < 600 && g.status !== 'dead'; i++) g.step(input());
  assert.equal(g.status, 'dead');
  assert.equal(g.run.hp, 0);
});

test('the drill stays shut until the quota is met, then finishes the floor', () => {
  const data = room();
  data.enemies = [{ kind: 'slime', x: 100, y: 60 }];
  const g = new Game(data, createRun(1, 'regular'));
  g.player.inv = 99999;
  g.player.x = 134;
  g.player.y = 59;
  play(g, 30);
  assert.equal(g.status, 'playing');
  assert.equal(g.powered(), false);
  g.killEnemy(g.enemies[0]!);
  assert.ok(g.powered());
  play(g, 90);
  assert.equal(g.status, 'cleared');
});

test('the boss can be force-fed gunpowder and detonated from inside', () => {
  const g = new Game(generateFloor(3, BOSS_FLOOR, 'regular'), createRun(3, 'regular'));
  const b = g.boss!;
  g.player.inv = 999999;
  g.invincible = true;
  b.state = 'inhale';
  b.t = 60;
  b.powder = 40;
  const before = b.hp;
  b.x = g.player.x + 60;
  b.y = g.player.y;
  b.heading = Math.PI;
  g.step(input({ spark: true, aimX: 1, aimY: 0 }));
  for (let i = 0; i < 20 && b.state === 'inhale'; i++) g.step(input({ spark: i % 5 === 0, aimX: 1 }));
  assert.equal(b.state, 'stunned');
  assert.ok(b.hp <= before - b.maxHp * 0.15);
  assert.ok(g.discovered.has('gutboom'));
});

test('killing the boss ends the shift in victory', () => {
  const g = new Game(generateFloor(3, BOSS_FLOOR, 'rookie'), createRun(3, 'rookie'));
  g.invincible = true;
  const b = g.boss!;
  b.state = 'roam';
  b.t = 0;
  b.hp = 1;
  g.run.tanks[0] = { mat: M.WATER, amount: 420 };
  for (let i = 0; i < 900 && g.status !== 'victory'; i++) {
    g.run.tanks[0] = { mat: M.WATER, amount: 420 };
    g.step(input({ spray: (b.state as string) !== 'dying', aimX: b.x - g.player.x, aimY: b.y - g.player.y - 10 }));
  }
  assert.equal(g.status, 'victory');
});

test('the training shaft can be completed through ordinary inputs', () => {
  const { game, tutorial } = createTutorial(new Set());
  const p = game.player;
  const until = (step: number, make: () => Partial<InputFrame>, limit = 1500) => {
    let n = 0;
    while (tutorial.index < step && n++ < limit) game.step(input(make()));
    assert.ok(tutorial.index >= step, `stuck before step ${step} (${TUTORIAL_STEPS[step - 1]!.title}) at ${p.x.toFixed(0)},${p.y.toFixed(0)}`);
  };
  const aimAt = (x: number, y: number) => ({ aimX: x - (p.x + 2.5), aimY: y - (p.y + 4) });

  until(1, () => ({ moveX: 1 }));
  until(2, () => ({ moveX: p.x < 96 ? 1 : 0, jet: p.x > 62 && p.y + p.h > 86 }));
  until(3, () => ({ moveX: 1, suck: true, aimX: 1, aimY: p.y > 99 ? -0.05 : 0.25, jet: false }));
  until(4, () => {
    const dummy = game.enemies.find((e) => e.kind === 'dummy');
    return { spray: true, moveX: p.x < 163 ? 1 : 0, jet: p.x < 176 && p.x > 156, ...aimAt(dummy ? dummy.x + 3 : 190, dummy ? dummy.y + 4 : 104) };
  });
  until(5, () => {
    const water = tankTotal(game, M.WATER);
    if (water < 60 || (p.x < 214 && water < 300)) {
      return { moveX: p.x < 207 ? 1 : p.x > 212 ? -1 : 0, jet: p.x > 160 && p.x < 176, suck: true, ...aimAt(220, 116) };
    }
    const slot = game.run.tanks.findIndex((t) => t.mat === M.WATER);
    return { slot, spray: true, moveX: p.x < 218 ? 1 : 0, jet: p.x > 212 && p.x < 230 && p.y > 96, ...aimAt(243, 98) };
  }, 3000);
  until(6, () => {
    const dummy = game.enemies.find((e) => e.kind === 'dummy');
    const oil = tankTotal(game, M.OIL);
    if (!dummy) return {};
    if (dummy.oil < 200 && oil < 60) {
      return { moveX: p.x < 252 ? 1 : p.x > 256 ? -1 : 0, jet: p.x > 228 && p.x < 240, suck: true, ...aimAt(264, 116) };
    }
    if (dummy.oil < 200) {
      const slot = game.run.tanks.findIndex((t) => t.mat === M.OIL);
      return { slot, spray: true, jet: p.x > 255 && p.x < 275 && p.y > 94, moveX: p.x < 276 ? 1 : 0, ...aimAt(dummy.x + 3, dummy.y + 3) };
    }
    return { spark: true, ...aimAt(dummy.x + 3, dummy.y + 5) };
  }, 3000);
  let n = 0;
  while (game.status !== 'cleared' && n++ < 900) game.step(input({ moveX: 1, jet: (p.y + p.h > 113 && n % 40 < 30) || (p.x > 304 && p.x < 316 && p.y > 100) }));
  assert.equal(game.status, 'cleared', `did not reach the drill, at ${p.x.toFixed(0)},${p.y.toFixed(0)}`);
});

test('the vending machine charges, upgrades and never oversells', () => {
  const run = createRun(8, 'regular');
  run.floor = 1;
  run.hp = 40;
  run.gold = 1000;
  const shop = openShop(run);
  assert.equal(shop.offers.length, 3);
  assert.deepEqual(openShop(run).offers, shop.offers);
  const id = shop.offers[0]!;
  const price = offerPrice(run, id);
  assert.ok(buyUpgrade(run, shop, id));
  assert.equal(run.upgrades[id], 1);
  assert.equal(run.tanks.length, deriveStats(run.upgrades).slots);
  assert.ok(run.gold <= 1000 - price);
  assert.equal(buyUpgrade(run, shop, id), false);
  assert.ok(buyHeal(run, shop));
  assert.equal(buyHeal(run, shop), false);
  assert.ok(reroll(run, shop));
  assert.equal(shop.offers.length, 3);
  run.gold = 0;
  assert.equal(buyUpgrade(run, shop, shop.offers[0]!), false);
});

test('the same seed and inputs replay identically', () => {
  const make = () => {
    const g = new Game(generateFloor(55, 1, 'regular'), createRun(55, 'regular'));
    const bot = new Bot();
    for (let i = 0; i < 600; i++) g.step(bot.next(g));
    return [g.player.x, g.player.y, g.player.hp, g.run.gold, g.enemies.length, g.world.mat.reduce((s, v) => (s * 31 + v) >>> 0, 0)];
  };
  assert.deepEqual(make(), make());
});

test('the automated janitor can finish early floors on trainee difficulty', () => {
  let finished = 0;
  for (const [seed, floor] of [[11, 0], [22, 0], [33, 1]] as const) {
    const run = createRun(seed, 'rookie');
    run.floor = floor;
    const g = new Game(generateFloor(seed, floor, 'rookie'), run);
    const bot = new Bot();
    for (let i = 0; i < 60 * 120 && g.status !== 'cleared' && g.status !== 'dead'; i++) g.step(bot.next(g));
    if (g.status === 'cleared') finished++;
  }
  assert.ok(finished >= 2, `bot finished only ${finished}/3`);
});

test('the codex ignores reactions the cave stages by itself and credits the janitor’s own', () => {
  const pool = (g: Game) => {
    for (let x = 60; x < 80; x++) g.world.set(x, 69, M.LAVA);
  };
  const idle = new Game(room(), createRun(1, 'regular'));
  pool(idle);
  for (let i = 0; i < 90; i++) {
    for (let x = 62; x < 66; x++) idle.world.set(x, 68, M.WATER);
    idle.step(input());
  }
  assert.equal(idle.discovered.size, 0);

  const active = new Game(room(), createRun(1, 'regular'));
  active.player.inv = 99999;
  pool(active);
  for (let i = 0; i < 90; i++) {
    active.run.tanks[0] = { mat: M.WATER, amount: 420 };
    active.step(input({ spray: true, aimX: 1, aimY: 0.1 }));
  }
  assert.ok(active.discovered.has('quench') || active.discovered.has('obsidian'), [...active.discovered].join());
});

test('digging fills one tank per material unless an empty tank is selected', () => {
  const g = new Game(room(), createRun(1, 'regular'));
  g.run.tanks[0] = { mat: M.SAND, amount: g.stats.tankCap - 20 };
  play(g, 150, { suck: true, aimX: 1, aimY: 0.8 });
  assert.equal(g.run.tanks[0]!.amount, g.stats.tankCap);
  assert.equal(g.run.tanks.slice(1).filter((t) => t.amount > 0).length, 0);
  g.step(input({ slot: 1 }));
  play(g, 150, { suck: true, aimX: -1, aimY: 0.8 });
  assert.ok(tankTotal(g, M.SAND) > g.stats.tankCap, 'a selected empty tank takes more');
});
