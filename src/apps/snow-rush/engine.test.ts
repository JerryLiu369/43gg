import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BURST,
  HZ,
  TANK,
  courses,
  makeTrack,
  medals,
  newRun,
  step,
  surface,
  type Run,
} from './engine.ts';
import { readSave, record } from './storage.ts';

function slide(id: number, press: (run: Run) => boolean) {
  const r = newRun(makeTrack(id));
  while (!r.finished && r.tick < HZ * 200) {
    step(r, press(r));
    assert.ok(r.y <= surface(r.track, r.x).y);
    assert.ok(r.vx > 0 && Number.isFinite(r.vy));
  }
  assert.ok(r.finished);
  return r;
}
function followFlag(r: Run) {
  return surface(r.track, r.x).flag < 0;
}

for (const [id, course] of courses.entries()) {
  test(course.name + '沿旗起跳可以三星通关，比全程压坡快', () => {
    const r = slide(id, followFlag);
    assert.deepEqual(medals(r), [true, true, true]);
    assert.ok(r.perfect >= course.hills / 2);
    assert.equal(r.stars, r.caught.size);
    assert.ok(r.tick < slide(id, () => true).tick);
    const finish = r.tick;
    step(r, false);
    assert.equal(r.tick, finish);
    assert.deepEqual(r.events, []);
  });
}

test('松手起跳、再次按住俯冲，空中不能二段跳', () => {
  const r = newRun(makeTrack(0));
  while (r.x < 47) step(r, true);
  step(r, false);
  assert.ok(r.vy < 0 && !r.ground);
  const copy = structuredClone(r);
  for (let i = 0; i < 24; i++) {
    step(r, true);
    step(copy, false);
  }
  assert.ok(r.y > copy.y);
  step(r, false);
  assert.equal(r.jumps, 1);
});

test('集满八星触发四秒冲刺，冲刺期间不重复充能', () => {
  const r = newRun(makeTrack(0));
  while (!r.rush && !r.finished) step(r, followFlag(r));
  assert.equal(r.stars, TANK);
  assert.equal(r.rush, BURST);
  for (let i = 0; i < BURST - 1; i++) step(r, followFlag(r));
  assert.ok(r.stars > TANK);
  assert.equal(r.fuel, 0);
  assert.equal(r.rush, 1);
  step(r, true);
  assert.equal(r.rush, 0);
});

test('影子按帧重放最快成绩，慢速或未完成的滑行不会覆盖它', () => {
  const save = readSave(null);
  const best = slide(1, followFlag);
  assert.equal(record(save, best), true);
  assert.equal(
    record(
      save,
      slide(1, () => true),
    ),
    false,
  );
  assert.equal(record(save, newRun(makeTrack(1))), false);
  const stored = readSave(JSON.stringify(save)).records[1]!;
  const replay = slide(1, (r) => (stored.inputs[r.inputs.length] === r.tick ? !r.held : r.held));
  assert.deepEqual(replay, best);
  assert.equal(replay.tick, stored.best);
});

test('损坏存档、非法雪道与乱序影子安全回退', () => {
  for (const raw of [
    '{',
    'null',
    '[]',
    '{"course":42,"muted":1,"records":[{"inputs":[2,1],"best":1000,"stars":4}]}',
  ])
    assert.deepEqual(readSave(raw), readSave(null));
});
