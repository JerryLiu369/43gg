import test from 'node:test';
import assert from 'node:assert/strict';
import { M, REACTIONS } from './sim/materials.ts';
import { World } from './sim/world.ts';

function box(w = 64, h = 64, seed = 1): World {
  return new World(w, h, seed);
}

function fill(world: World, x: number, y: number, w: number, h: number, m: number, data = 0): void {
  for (let cy = y; cy < y + h; cy++) for (let cx = x; cx < x + w; cx++) world.set(cx, cy, m, data);
}

function count(world: World, m: number): number {
  let n = 0;
  for (const v of world.mat) if (v === m) n++;
  return n;
}

function averageRow(world: World, m: number): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < world.mat.length; i++) {
    if (world.mat[i] === m) {
      sum += (i / world.w) | 0;
      n++;
    }
  }
  return sum / n;
}

function run(world: World, ticks: number): Set<string> {
  const seen = new Set<string>();
  for (let t = 0; t < ticks; t++) {
    world.step();
    world.stepParticles();
    REACTIONS.forEach((id, i) => {
      if (world.reactionCount[i]) seen.add(id);
    });
    world.clearReactions();
  }
  return seen;
}

test('sand falls, piles on the floor and is conserved', () => {
  const w = box();
  fill(w, 28, 6, 8, 8, M.SAND);
  run(w, 200);
  assert.equal(count(w, M.SAND), 64);
  assert.ok(averageRow(w, M.SAND) > 55, 'sand should rest near the floor');
  assert.equal(w.get(28, 6), M.EMPTY);
});

test('water spreads flat and oil floats above it', () => {
  const w = box();
  fill(w, 2, 20, 30, 12, M.WATER);
  fill(w, 2, 44, 60, 8, M.OIL);
  const water = count(w, M.WATER);
  const oil = count(w, M.OIL);
  run(w, 900);
  assert.equal(count(w, M.WATER), water);
  assert.equal(count(w, M.OIL), oil);
  assert.ok(averageRow(w, M.WATER) > averageRow(w, M.OIL) + 3, 'water must end up under the oil');
});

test('a settled world goes to sleep', () => {
  const w = box();
  fill(w, 1, 40, 62, 8, M.DIRT);
  fill(w, 20, 30, 8, 4, M.SAND);
  run(w, 300);
  assert.equal(w.awakeChunks(), 0);
});

test('lava quenched by water becomes stone and steam', () => {
  const w = box();
  fill(w, 10, 55, 40, 8, M.LAVA);
  fill(w, 10, 30, 40, 8, M.WATER);
  const seen = run(w, 120);
  assert.ok(seen.has('quench'));
  assert.ok(count(w, M.STONE) > 30);
});

test('fire ignites oil, and water puts fire out', () => {
  const w = box();
  fill(w, 1, 58, 62, 5, M.OIL);
  fill(w, 5, 57, 4, 1, M.FIRE, 60);
  const seen = run(w, 30);
  assert.ok(seen.has('ignite'));
  assert.ok(count(w, M.BURNOIL) > 20);

  const d = box();
  fill(d, 20, 62, 10, 1, M.FIRE, 250);
  fill(d, 1, 40, 62, 8, M.WATER);
  const seen2 = run(d, 90);
  assert.ok(seen2.has('extinguish'));
  assert.equal(count(d, M.FIRE), 0);
});

test('gunpowder goes off as a chain and the blast carves dirt', () => {
  const w = box(96, 64);
  fill(w, 1, 50, 94, 13, M.DIRT);
  fill(w, 20, 46, 40, 4, M.GUNPOWDER);
  fill(w, 18, 47, 2, 2, M.FIRE, 30);
  const dirt = count(w, M.DIRT);
  const seen = run(w, 160);
  assert.ok(seen.has('boom'));
  assert.ok(count(w, M.GUNPOWDER) < 20, 'the keg should be spent');
  assert.ok(count(w, M.DIRT) < dirt - 40, 'the ground should be cratered');
  assert.ok(w.blasts.length > 1, 'a long seam explodes in several steps');
});

test('bedrock and steel survive explosions', () => {
  const w = box();
  fill(w, 20, 40, 20, 3, M.METAL);
  w.detonate(30, 38, 10);
  run(w, 5);
  assert.equal(count(w, M.METAL), 60);
  for (let x = 0; x < w.w; x++) assert.equal(w.get(x, 0), M.BEDROCK);
});

test('acid eats through dirt but not steel', () => {
  const w = box();
  fill(w, 1, 40, 62, 6, M.DIRT);
  fill(w, 1, 56, 62, 2, M.METAL);
  fill(w, 20, 24, 20, 14, M.ACID);
  const seen = run(w, 500);
  assert.ok(seen.has('corrode'));
  assert.ok(count(w, M.DIRT) < 62 * 6 - 60);
  assert.equal(count(w, M.METAL), 124);
});

test('cryo freezes water and turns lava into obsidian', () => {
  const w = box();
  fill(w, 5, 56, 20, 7, M.WATER);
  fill(w, 8, 40, 10, 6, M.CRYO);
  fill(w, 40, 58, 18, 5, M.LAVA);
  fill(w, 44, 40, 10, 6, M.CRYO);
  const seen = run(w, 150);
  assert.ok(seen.has('freeze'));
  assert.ok(seen.has('obsidian'));
  assert.ok(count(w, M.ICE) > 10);
  assert.ok(count(w, M.OBSIDIAN) > 5);
});

test('methane flashes through in a blink', () => {
  const w = box();
  fill(w, 1, 1, 62, 14, M.GAS);
  fill(w, 2, 2, 2, 2, M.FIRE, 30);
  const seen = run(w, 90);
  assert.ok(seen.has('gasflash'));
  assert.ok(count(w, M.GAS) < 60);
});

test('flying grains land as cells', () => {
  const w = box();
  for (let i = 0; i < 40; i++) w.particles.add(8 + (i % 5), 20 + (i % 4), 0.4 + i * 0.045, -1, M.SAND, 1);
  run(w, 200);
  assert.equal(w.particles.count, 0);
  assert.ok(count(w, M.SAND) >= 36);
});

test('the same seed and inputs give the same world', () => {
  const make = () => {
    const w = box(96, 96, 42);
    fill(w, 10, 10, 30, 20, M.WATER);
    fill(w, 50, 10, 30, 20, M.SAND);
    fill(w, 10, 60, 30, 10, M.LAVA);
    fill(w, 50, 60, 30, 10, M.OIL);
    run(w, 250);
    return w;
  };
  assert.deepEqual(make().mat, make().mat);
});
