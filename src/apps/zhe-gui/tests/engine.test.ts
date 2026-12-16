import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createState,
  buildTree,
  startRound,
  tick,
  stats,
  buy,
  costOf,
  visible,
  away,
  SKILLS,
  PHASE_NAME,
  CLUSTER_HP,
  MOON_SECONDS,
  MOON_LIMIT,
  TIPS,
  type GameEvent,
} from '../engine.ts';
import { run } from '../design/balance.ts';

test('月相固定树形，子枝的花恰好组成父枝的花', () => {
  PHASE_NAME.forEach((_, phase) => {
    const tree = buildTree(phase);
    assert.deepEqual(tree, buildTree(phase));
    assert.equal(tree.points.length, TIPS[phase]);
    for (const b of tree.branches) {
      if (b.cluster >= 0) {
        assert.deepEqual(b.leaves, [b.cluster]);
        assert.equal(tree.points[b.cluster].branch, b.id);
      } else {
        const children = tree.branches.filter((c) => c.parent === b.id);
        assert.equal(children.length, 2);
        assert.deepEqual(
          children.flatMap((c) => c.leaves),
          b.leaves,
        );
      }
    }
  });
});
test('第一次扫中才计时，连续命中、打落、收成并重开', () => {
  const s = createState(),
    r = startRound(s, 37),
    c = r.clusters[0];
  assert.deepEqual(tick(s, r, 10, null), []);
  assert.equal(r.time, 14);
  assert.deepEqual(
    tick(s, r, 0.01, c).map((e) => e.type),
    ['strike', 'hit'],
  );
  assert.equal(c.hp, 1);
  assert.deepEqual(tick(s, r, 0.1, c), []);
  const list = tick(s, r, 0.23, c);
  assert.equal(list.at(-1)?.type, 'break');
  assert.equal(s.petals, 1.04);
  assert.equal(s.lifetime, r.earned);
  assert.equal(r.heart, r.heartMax - c.max);
  assert.equal(tick(s, r, 2.81, null)[0].type, 'sprout');
  assert.equal(c.hp, c.max);
});
test('相邻姐妹枝同时打空只折一次，奖励和桂心额外扣除各计一次', () => {
  const s = createState();
  s.lv.edge = 2;
  const r = startRound(s, 22);
  tick(s, r, 0.01, r.clusters[0]);
  const list = tick(s, r, 0.33, r.clusters[1]);
  assert.equal(r.combo, 2);
  const f = list.filter((e) => e.type === 'fall');
  assert.equal(f.length, 1);
  assert.equal(f[0].size, 2);
  assert.equal(f[0].value, 1.2);
  assert.equal(r.heart, r.heartMax - 4 - 1.4);
  assert.ok(r.branches[f[0].branch].fallen > 0);
  assert.equal(tick(s, r, 3.65, null).filter((e) => e.type === 'sprout').length, 2);
  assert.ok(r.branches.every((b) => !b.fallen));
});
test('一扫而空吞掉子枝奖励，0.7 秒全树重开', () => {
  const s = createState(),
    r = startRound(s, 123);
  s.lv.edge = 9;
  const first = r.clusters[0];
  for (const c of r.clusters) {
    c.x = first.x;
    c.y = first.y;
  }
  const list = tick(s, r, 0.02, first);
  assert.equal(list.filter((e) => e.type === 'clear').length, 1);
  assert.ok(!list.some((e) => e.type === 'fall'));
  assert.equal(tick(s, r, 0.7, null).length, 8);
});
test('月桂子续时、丹桂引爆、银桂八倍，连锁不重复发奖', () => {
  const s = createState();
  s.lv = { edge: 6, chain: 8 };
  const r = startRound(s, 123);
  const [a, b, c] = r.clusters;
  a.kind = 'red';
  b.kind = 'moon';
  c.kind = 'silver';
  c.hp = c.max = 6;
  const list = tick(s, r, 0.1, a);
  assert.ok(list.some((e) => e.type === 'explode'));
  assert.ok(list.some((e) => e.type === 'time'));
  assert.equal(r.total, stats(s).duration + MOON_SECONDS);
  assert.equal(r.time, r.total - 0.1);
  const drops = list.filter((e) => e.type === 'break');
  assert.equal(new Set(drops.map((e) => e.cluster)).size, drops.length);
  const silver = drops.find((e) => e.kind === 'silver');
  assert.ok(silver);
  assert.equal(silver.value, 8 * (1 + 0.04 * silver.combo));
  assert.ok(list.some((e) => e.type === 'chain'));
});
test('玉兔在起斧后代劳，回合收成只结算一次', () => {
  const s = createState();
  s.lv.rabbit = 2;
  const r = startRound(s, 8);
  assert.equal(tick(s, r, 5, null).length, 0);
  tick(s, r, 0.01, r.clusters[0]);
  assert.equal(tick(s, r, 1.12, null).filter((e) => e.type === 'rabbit').length, 2);
  assert.equal(tick(s, r, 13, null).at(-1)?.type, 'end');
  assert.equal(s.rounds, 1);
  assert.equal(s.last, r.earned);
  assert.deepEqual(tick(s, r, 20, null), []);
  assert.equal(s.rounds, 1);
});
test('倒树演出完整结束才换月，望月通关仍可继续', () => {
  for (const phase of [0, 5]) {
    const s = createState();
    s.phase = phase;
    s.lv.edge = 24;
    const r = startRound(s, 7);
    r.heart = 1;
    const events: GameEvent[] = tick(s, r, 0.01, r.clusters[0]);
    assert.ok(events.some((e) => e.type === 'heart'));
    assert.equal(r.heart, 0);
    tick(s, r, 2.59, null);
    assert.equal(s.phase, phase);
    assert.ok(!r.over);
    assert.equal(tick(s, r, 0.011, null)[0].type, 'end');
    assert.equal(s.finished, phase === 5);
    assert.equal(s.phase, Math.min(5, phase + 1));
    assert.equal(startRound(s, 8).clusters[0].hp, CLUSTER_HP[s.phase]);
  }
});
test('技能需前置、月相、足额桂花，满级后不扣款', () => {
  const s = createState();
  assert.ok(!buy(s, 'edge'));
  s.petals = 1e16;
  assert.ok(!visible(s, 'wide'));
  assert.ok(!buy(s, 'wide'));
  assert.ok(buy(s, 'edge'));
  assert.ok(buy(s, 'wide'));
  assert.ok(buy(s, 'limb'));
  assert.ok(!buy(s, 'red'));
  s.phase = 1;
  assert.ok(buy(s, 'red'));
  const price = costOf(s, 'edge');
  assert.equal(price, Math.round(SKILLS.edge.base * SKILLS.edge.growth));
  for (let i = 1; i < SKILLS.edge.max; i++) assert.ok(buy(s, 'edge'));
  const remain = s.petals;
  assert.ok(!buy(s, 'edge'));
  assert.equal(s.petals, remain);
  assert.ok(stats(s).damage > 3000);
});
test('守月只按上轮收成结算，至多一小时', () => {
  const s = createState();
  s.last = 100;
  assert.equal(away(s, 3600), 0);
  s.lv.store = 2;
  assert.equal(away(s, -50), 0);
  assert.equal(away(s, 30), 8);
  assert.equal(away(s, 7200), 960);
  assert.equal(s.petals, 968);
  assert.equal(s.lifetime, 968);
});
test('定稿节奏机器人不改数值即可折下望月之树', () => {
  const result = run(550);
  assert.ok(result.finished);
  assert.ok(result.per.every((n) => n > 0));
  assert.ok(result.rounds < 60);
  assert.equal(result.broke, 0);
});
test('扫到就中：冷却按花簇各算，挪到新花不必等上一斧', () => {
  const s = createState(), r = startRound(s, 1);
  const [a, b] = [r.clusters[0], r.clusters.reduce((far, c) => (Math.hypot(c.x - r.clusters[0].x, c.y - r.clusters[0].y) > Math.hypot(far.x - r.clusters[0].x, far.y - r.clusters[0].y) ? c : far))];
  const hits = (at: typeof a) => tick(s, r, 1 / 60, at).filter((e) => e.type === 'hit').length;
  assert.ok(hits(a) > 0);
  assert.equal(hits(a), 0);
  assert.ok(hits(b) > 0);
});
test('月桂子续时有上限', () => {
  const s = { ...createState(), phase: 5, lv: { edge: 24, wide: 10, swift: 10, moon: 5, regrow: 8 } };
  const r = startRound(s, 9), base = r.total;
  for (let i = 0; !r.over && !r.felled && i < 6000; i++) {
    const c = r.clusters.find((q) => q.dead <= 0) ?? r.clusters[0];
    tick(s, r, 1 / 60, c);
  }
  assert.ok(r.total > base);
  assert.ok(r.total <= base + MOON_LIMIT);
});
