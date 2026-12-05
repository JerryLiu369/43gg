import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, openShop } from './game/run.ts';
import { META_KEY, RUN_KEY, clearRun, defaultMeta, loadMeta, loadRun, saveMeta, saveRun } from './storage.ts';
import type { Store } from './storage.ts';
import { M } from './sim/materials.ts';

function memory(initial: Record<string, string> = {}): Store & { dump: Map<string, string> } {
  const dump = new Map(Object.entries(initial));
  return {
    dump,
    getItem: (k) => dump.get(k) ?? null,
    setItem: (k, v) => void dump.set(k, v),
    removeItem: (k) => void dump.delete(k),
  };
}

test('save keys follow the 43gg.<id>.<purpose>.v<n> contract', () => {
  assert.equal(META_KEY, '43gg.core_vac.meta.v1');
  assert.equal(RUN_KEY, '43gg.core_vac.run.v1');
});

test('meta and run round-trip', () => {
  const s = memory();
  const meta = { ...defaultMeta(), runs: 3, discoveries: ['quench', 'boom'], difficulty: 'brutal' as const, music: false };
  saveMeta(meta, s);
  assert.deepEqual(loadMeta(s), meta);
  const run = createRun(99, 'regular');
  run.floor = 2;
  run.gold = 250;
  run.upgrades = { slot: 1, tank: 2 };
  run.tanks.push({ mat: M.LAVA, amount: 300 });
  const shop = openShop(run);
  saveRun({ run, shop }, s);
  assert.deepEqual(loadRun(s), { run, shop });
  clearRun(s);
  assert.equal(loadRun(s), null);
});

test('corrupt or hostile saves fall back safely', () => {
  for (const junk of ['', 'not json', '[]', '"text"', '{"discoveries":5,"runs":"many"}', 'null']) {
    const s = memory({ [META_KEY]: junk, [RUN_KEY]: junk });
    assert.deepEqual(loadMeta(s), defaultMeta());
    assert.equal(loadRun(s), null);
  }
  const s = memory({
    [META_KEY]: JSON.stringify({ discoveries: ['quench', 'quench', 'toString', 'nope'], difficulty: 'constructor', bestFloor: 999 }),
    [RUN_KEY]: JSON.stringify({
      run: { seed: 1, floor: 2, hp: 5000, upgrades: { suit: 99, bogus: 4 }, tanks: [{ mat: M.BEDROCK, amount: 50 }, { mat: M.WATER, amount: 1e9 }], active: 40 },
      shop: { offers: ['suit', '__proto__'] },
    }),
  });
  const meta = loadMeta(s);
  assert.deepEqual(meta.discoveries, ['quench']);
  assert.equal(meta.difficulty, 'regular');
  assert.ok(meta.bestFloor <= 6);
  const saved = loadRun(s)!;
  assert.equal(saved.run.hp, 190);
  assert.deepEqual(saved.run.upgrades, { suit: 3 });
  assert.equal(saved.run.tanks.length, 3);
  assert.equal(saved.run.tanks[0]!.amount, 0);
  assert.equal(saved.run.tanks[1]!.amount, 420);
  assert.equal(saved.run.active, 2);
  assert.deepEqual(saved.shop!.offers, ['suit']);
});

test('a dead or out-of-range run is not resumed', () => {
  for (const run of [{ seed: 1, floor: 0, hp: 0 }, { seed: 1, floor: 40, hp: 10 }, { seed: 1, floor: -1, hp: 10 }]) {
    assert.equal(loadRun(memory({ [RUN_KEY]: JSON.stringify({ run }) })), null);
  }
});

test('a storage that throws never takes the game down', () => {
  const broken: Store = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('quota');
    },
    removeItem: () => {
      throw new Error('blocked');
    },
  };
  assert.deepEqual(loadMeta(broken), defaultMeta());
  assert.equal(loadRun(broken), null);
  assert.doesNotThrow(() => saveMeta(defaultMeta(), broken));
  assert.doesNotThrow(() => clearRun(broken));
});
