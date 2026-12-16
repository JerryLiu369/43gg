import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, SKILLS } from '../engine.ts';
import { load, save, clear } from '../storage.ts';
import entry from '../entry.ts';

const key = '43gg.zhe_gui.save.v2';

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
    clear: () => data.clear(),
    key: (i) => Array.from(data.keys())[i] ?? null,
  };
}

test('二版存档往返、进度摘要和清除', (t) => {
  const db = memory(),
    s = createState();
  Object.assign(s, { petals: 52, lifetime: 100, last: 45, phase: 2, rounds: 7, best: 0.45, lv: { edge: 1 } });
  t.mock.method(Date, 'now', () => 20000);
  save(db, s, 5000);
  assert.deepEqual(load(db), { state: s, awaySeconds: 15 });
  assert.match(String(entry.readProgress(db)), /上弦/);
  save(db, s, 30000);
  assert.equal(load(db)?.awaySeconds, 0);
  clear(db);
  assert.equal(load(db), null);
});
test('存档边界与技能表一致', () => {
  const s = createState(),
    db = memory();
  for (const [id, k] of Object.entries(SKILLS)) {
    s.lv = { [id]: k.max };
    save(db, s);
    assert.ok(load(db));
    s.lv = { [id]: k.max + 1 };
    save(db, s);
    assert.equal(load(db), null);
  }
});
test('损坏、错版、非法等级或异常存储安全回退', () => {
  const db = memory();
  db.setItem(key, '{');
  assert.equal(load(db), null);
  for (const patch of [
    { version: 1 },
    { phase: -1 },
    { phase: 6 },
    { petals: 1 },
    { lv: { edge: -1 } },
    { lv: { ghost: 1 } },
    { lv: [] },
    { finished: 1 },
    { best: 2 },
    { rounds: 1.1 },
    { last: '3' },
  ]) {
    db.setItem(key, JSON.stringify({ state: { ...createState(), ...patch }, now: 4 }));
    assert.equal(load(db), null);
    assert.equal(entry.readProgress(db), null);
  }
  const fail = () => {
    throw Error('不可用');
  };
  Object.assign(db, { getItem: fail, setItem: fail, removeItem: fail });
  assert.equal(load(db), null);
  save(db, createState());
  clear(db);
});
