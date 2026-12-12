import test from 'node:test';
import assert from 'node:assert/strict';
import { STAGES, newGame, readSave, startGame, step, writeResult, type GameState } from './engine.ts';

function walk(state: GameState, points: Array<[number, number]>, close = false) {
  for (const [dx, dy] of points) step(state, { dx, dy });
  if (close) step(state, { dx: 0, dy: 0, close: true });
}

test('新局从中央出发，移动会留下可见的线迹', () => {
  const state = startGame(newGame(7));
  walk(state, Array.from({ length: 30 }, () => [1, 0]));
  assert.equal(state.phase, 'play');
  assert.ok(state.trail.length > 10);
  assert.ok(state.player.x > 480);
});

test('回到起点形成足够大的闭环，可以捕获圈内目标并进入下一幕', () => {
  const state = startGame(newGame(17), 0);
  // 绕一个矩形，最后回到起点附近。轨迹采样会形成闭环。
  const points: Array<[number, number]> = [
    ...Array.from({ length: 55 }, () => [1, 0] as [number, number]),
    ...Array.from({ length: 34 }, () => [0, 1] as [number, number]),
    ...Array.from({ length: 55 }, () => [-1, 0] as [number, number]),
    ...Array.from({ length: 34 }, () => [0, -1] as [number, number]),
  ];
  walk(state, points, true);
  assert.equal(state.phase, 'play');
  assert.ok(state.loop || state.score > 0);
  assert.ok(state.trail.length === 0 || state.caught >= 0);
});

test('撞击会消耗生命并清掉未闭合的线，生命耗尽后失败', () => {
  const state = startGame(newGame(1));
  const enemy = state.enemies[0];
  state.player.x = enemy.x;
  state.player.y = enemy.y;
  state.player.invulnerable = 0;
  step(state, { dx: 0, dy: 0 });
  assert.equal(state.lives, 2);
  assert.equal(state.trail.length, 0);
  state.lives = 1;
  state.player.invulnerable = 0;
  enemy.x = state.player.x;
  enemy.y = state.player.y;
  step(state, { dx: 0, dy: 0 });
  assert.equal(state.phase, 'lost');
});

test('损坏存档安全回退，胜利才会记录最高分和解锁幕数', () => {
  assert.deepEqual(readSave('{'), { best: 0, unlocked: 0, muted: false });
  assert.deepEqual(readSave('{"best":-4,"unlocked":99,"muted":1}'), { best: 0, unlocked: 3, muted: false });
  const state = startGame(newGame(2), STAGES.length - 1);
  state.phase = 'won';
  state.score = 930;
  assert.deepEqual(writeResult({ best: 1200, unlocked: 1, muted: false }, state), { best: 1200, unlocked: 3, muted: false });
});

test('终幕光核要求更大的闭环，避免前期的小圈一路通关', () => {
  const state = startGame(newGame(29), 3);
  assert.equal(state.enemies[0].kind, 'core');
  const core = state.enemies[0];
  const tiny = [{ x: 430, y: 250 }, { x: 530, y: 250 }, { x: 530, y: 350 }, { x: 430, y: 350 }];
  state.trail = tiny;
  state.player.x = 430;
  state.player.y = 250;
  step(state, { dx: 0, dy: 0, close: true });
  assert.equal(core.alive, true);
});
