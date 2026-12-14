import test from 'node:test';
import assert from 'node:assert/strict';
import { begin, stitch, replay, moves, solve, outcome, edges } from './loom.ts';
import { patterns } from './patterns.ts';
import { decode, record } from './storage.ts';

test('二十幅从空绷到放飞，每幅金绣都可达且已最短', () => {
  let album = decode(null);
  for (const [level, p] of patterns.entries()) {
    assert.equal(p.silk.length, edges.length);
    assert.match(p.silk, /^[LRlr-]+$/);
    const path = solve(p)!;
    assert.equal(path.length, p.par, p.name);
    const final = replay(p, path).at(-1)!;
    assert.equal(outcome(p, final), 'win');
    assert.equal(stitch(p, final, moves(final)[0]), null);
    album = record({ ...album, level }, path);
  }
  assert.equal(album.records.length, 20);
  assert.deepEqual(decode(JSON.stringify(album)), album);
});
test('对称的两针轮流借同一根丝，无效输入不改变起点', () => {
  const p = patterns[0],
    f = begin(p);
  assert.deepEqual(moves(f), [15]);
  assert.equal(stitch(p, f, 7), null);
  const s = stitch(p, f, 15)!;
  assert.deepEqual(moves(s.next), [7]);
  assert.deepEqual(f, begin(p));
  assert.equal(stitch(p, s.next, 7)!.next.right, f.right);
});
test('旋梭的来路只翻一次，远端同时开放给两针', () => {
  const p = patterns[4],
    f = replay(p, [4, 12]).at(-1)!;
  const turn = stitch(p, f, 13)!;
  assert.deepEqual(turn.flipped, [4, 6]);
  assert.deepEqual(moves(turn.next), [10, 5, 0]);
  assert.equal(solve(p, turn.next)?.length, 2);
  assert.equal(solve(p, stitch(p, begin(p), 1)!.next)?.length, 6);
});
test('孤针离开时双生花仍在等，绣成后可各自离开', () => {
  const p = patterns[8];
  const wait = replay(p, [6, 3, 14]).at(-1)!;
  assert.equal(wait.buds, (1 << 6) | (1 << 14));
  const pair = replay(p, [12, 6, 14, 3]);
  assert.equal(pair[3].buds, 1 << 3);
  assert.equal(pair[4].buds, 0);
});
test('刺丝断后不会送到对面，提前抢花会断掉解法', () => {
  const p = patterns[14],
    start = begin(p);
  const early = stitch(p, start, 9)!;
  assert.deepEqual(early.snapped, [1]);
  assert.ok(early.next.cut & 2);
  assert.equal(solve(p, early.next), null);
  assert.equal(solve(p, stitch(p, start, 13)!.next)?.length, 10);
});
test('死路、余针用完与最后一针胜利分开结算', () => {
  const p = patterns[1];
  assert.equal(outcome(p, replay(p, [1, 11, 5, 7]).at(-1)!), 'stuck');
  const short = { ...p, par: 1, spare: 0 };
  const end = stitch(short, begin(short), 1)!.next;
  assert.equal(outcome(short, end), 'empty');
  assert.equal(stitch(short, end, 9), null);
  const exact = { ...p, spare: 0 };
  assert.equal(outcome(exact, replay(exact, [1, 9, 5, 13]).at(-1)!), 'win');
});
test('终局先会合仍锁住双生花，改走旋梭能在翼尖结束', () => {
  const p = patterns.at(-1)!;
  const early = replay(p, [10, 13, 4, 5, 2, 10]).at(-1)!;
  assert.deepEqual(early.pins, [2, 10]);
  assert.ok(early.buds & (1 << 2));
  assert.equal(solve(p, early), null);
  const f = replay(p, solve(p)!).at(-1)!;
  assert.deepEqual(f.pins, [2, 10]);
});
test('存档只恢复可回放的合法前缀，不能用坏记录越级', () => {
  const clean = decode(null);
  assert.deepEqual(decode('{'), clean);
  assert.deepEqual(decode('{"level":5,"records":[[7]]}'), clean);
  const a = decode('{"level":1,"records":[[15,7]],"path":[1,9,99,5]}');
  assert.deepEqual(a.path, [1, 9]);
  assert.deepEqual(a.records, [[15, 7]]);
  assert.deepEqual(record(record(a, [1, 9, 5, 13]), [1]).records[1], [1, 9, 5, 13]);
});
