import test from 'node:test';
import assert from 'node:assert/strict';
import { Feedback, gain } from '../render/feedback.ts';
import { createState, startRound, tick, type GameEvent } from '../engine.ts';

const crit: GameEvent = { type: 'hit', cluster: 0, crit: true, damage: 1 };
const fall: GameEvent = { type: 'fall', branch: 2, value: 4.4, size: 2 };
const drop = (x: number, value: number): GameEvent => ({
  type: 'break',
  x,
  y: 10,
  value,
  kind: 'gold',
  cluster: 1,
  combo: 2,
});
test('收益先合并再取整，最少显示一朵，邻近跨帧重弹', () => {
  const f = new Feedback();
  assert.equal(gain(0.1), '+1');
  assert.equal(gain(1243.6), '+1,244');
  f.push([drop(0, 1.4), fall], 1);
  f.age(0.21);
  f.push([drop(18, 1.4), fall], 1);
  assert.equal(f.drops.length, 1);
  assert.equal(gain(f.drops[0].value), '+3');
  assert.equal(f.drops[0].bump, 0);
  assert.equal(f.limb?.value, 8.8);
  f.age(1);
  assert.equal(f.limb, undefined);
  assert.equal(f.drops.length, 0);
});
test('望月密集爆燃最多六组打落，折枝合一，两类收益均不丢失', () => {
  const s = {
    ...createState(),
    phase: 5,
    lv: { edge: 16, wide: 8, crit: 6, critx: 4, chain: 5, red: 6, boom: 5, silver: 3, moon: 2, rich: 11, limb: 5 },
  };
  const r = startRound(s, 405),
    events = tick(s, r, 1 / 60, r.clusters[12]);
  const f = new Feedback();
  f.push(events, 1.5);
  assert.ok(events.filter((e) => e.type === 'explode').length >= 15);
  assert.equal(f.drops.length, 6);
  const total = (kind: 'break' | 'fall') => events.reduce((v, e) => (e.type === kind ? v + e.value : v), 0);
  assert.ok(Math.abs(f.drops.reduce((sum, d) => sum + d.value, 0) - total('break')) < 1e-6);
  assert.equal(f.limb?.value ?? 0, total('fall'));
});
test('会心与折枝分别限频，同一批次只顿一次', () => {
  const f = new Feedback();
  assert.equal(f.push([crit, crit], 1), 0.04);
  f.age(0.1);
  assert.equal(f.push([crit, fall, fall], 1), 0.06);
  f.age(0.49);
  assert.equal(f.push([crit, fall], 1), 0);
  f.age(0.01);
  assert.equal(f.push([fall], 1), 0.06);
  f.age(0.19);
  assert.equal(f.push([crit], 1), 0);
  f.age(0.01);
  assert.equal(f.push([crit], 1), 0.04);
});
