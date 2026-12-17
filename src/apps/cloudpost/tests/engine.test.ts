import test from 'node:test';
import assert from 'node:assert/strict';
import { levels } from '../levels.ts';
import {
  start,
  done,
  ride,
  departures,
  solve,
  replay,
  weigh,
  empty,
  toggle,
  type Move,
  type Stop,
} from '../engine.ts';
import { key, readBook } from '../storage.ts';
import entry from '../entry.ts';

test('点第二次下车，两座满后保留人选，不能重复或越界选人', () => {
  const level = levels[5];
  const one = toggle(empty(), 'top', 2);
  assert.deepEqual(toggle(one, 'top', 2), empty());
  const full = toggle(one, 'top', 3);
  assert.equal(toggle(full, 'top', 1), full);
  for (const top of [[0, 0], [0, 1, 2], [1.5], [-1], [4], []]) {
    assert.equal(ride(level, start(level), { top, bottom: [] }), null);
  }
  assert.equal(ride(level, start(level), { top: [1], bottom: [] }), null);
});

test('沿全部可发车分支检查十八站，允许退回，可按时送达，不能抄近路', () => {
  assert.equal(levels.length, 18);
  let trips = 0;
  for (const level of levels) {
    const path = solve(level);
    assert.ok(path, level.name);
    trips += path.length;
    const stops = replay(level, path)!;
    assert.ok(done(level, stops.at(-1)!));
    assert.deepEqual(replay(level, path.slice(0, -1)), stops.slice(0, -1));
    assert.equal(replay(level, [...path, path[0]]), null);
    const pending: Stop[] = [start(level)];
    while (pending.length) {
      const state = pending.pop()!;
      assert.ok(Math.max(state.top.length, state.bottom.length) <= 5);
      if (state.trip < level.targets.length)
        assert.ok([...state.top, ...state.bottom].some(Boolean), level.name);
      for (const { next } of departures(level, state)) pending.push(next);
    }
  }
  assert.equal(trips, 48);
});

test('飞鸟岭满载虽可发车，却再也配不出第二趟', () => {
  const l = levels[4];
  const next = ride(l, start(l), { top: [0, 1], bottom: [0, 1] })!;
  assert.deepEqual(next.top, [4]);
  assert.equal(solve(l, next), null);
  assert.deepEqual(solve(l)![0], { top: [0], bottom: [] });
});

test('回声谷的砝码不消失，只有坐回来才过关', () => {
  const l = levels[7],
    path = solve(l)!;
  const [a, b, c] = replay(l, path)!;
  assert.equal(weigh(a, path[0], 'top'), 7);
  assert.deepEqual(b.bottom, [1, 0]);
  assert.deepEqual(c.top, [0]);
  assert.ok(done(l, c));
});

test('同一队旅客换时刻表后首趟从必须满座变成只能运砝码', () => {
  function openings(i: number) {
    const level = levels[i];
    return [...departures(level, start(level))]
      .filter(({ next }) => solve(level, next))
      .map(({ move }) => move);
  }
  assert.deepEqual(start(levels[16]), start(levels[17]));
  assert.deepEqual(openings(16), [{ top: [0, 2], bottom: [1, 2] }]);
  assert.deepEqual(openings(17), [{ top: [0], bottom: [] }]);
});

test('云顶两种排法都能让雪独自拉起小鸡，雪在下一趟更新', () => {
  const l = levels[17];
  const routes: Move[][] = [];
  function visit(stop: Stop, path: Move[]) {
    if (done(l, stop)) routes.push(path);
    for (const { move, next } of departures(l, stop)) visit(next, [...path, move]);
  }
  visit(start(l), []);
  assert.equal(routes.length, 2);
  for (const path of routes) {
    const stops = replay(l, path)!;
    assert.deepEqual(
      stops.map((s) => s.snow),
      [0, 2, 0, 2, 1, 0],
    );
    assert.equal(path[3].top.length, 0);
    assert.equal(weigh(stops[3], path[3], 'bottom'), 1);
  }
});

test('存档过滤损坏数据，大厅只读取这个包的通关数', () => {
  const storage = (raw: string) => ({
    getItem(k: string) {
      assert.equal(k, key);
      return raw;
    },
  });
  const fresh = readBook(storage('null'));
  for (const raw of [
    '{',
    '{}',
    'false',
    JSON.stringify({ ...fresh, history: [null] }),
    JSON.stringify({ ...fresh, index: 5 }),
    JSON.stringify({ ...fresh, cleared: 19 }),
  ]) {
    assert.deepEqual(readBook(storage(raw)), fresh);
    assert.equal(entry.readProgress(storage(raw)), null);
  }
  const valid = { ...fresh, index: 7, cleared: 8, stamps: [2, 4], history: solve(levels[7])!.slice(0, 1) };
  assert.deepEqual(readBook(storage(JSON.stringify(valid))), valid);
  assert.equal(entry.readProgress(storage(JSON.stringify(valid))), '已抵达 8 / 18 站');
});
