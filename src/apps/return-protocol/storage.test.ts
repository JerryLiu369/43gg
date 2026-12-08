import test from 'node:test';
import assert from 'node:assert/strict';
import { SAVE_KEY, emptyRecords, readRecords, recordRun, writeRecords, type StorageLike } from './storage.ts';

function memory(raw: string | null = null): StorageLike {
  return { getItem(key) { assert.equal(key, SAVE_KEY); return raw; }, setItem(key, value) { assert.equal(key, SAVE_KEY); raw = value; } };
}

test('空存档、损坏 JSON、缺字段、负值、小数与未知结构安全回退', () => {
  for (const raw of [null, '{', 'null', '[]', '42', '{}', '{"runs":-1}', JSON.stringify({ runs: 1, wins: 2, best: 1, biggest: 1, returned: 1 }), JSON.stringify({ runs: 1, wins: 0, best: 1.5, biggest: 1, returned: 1 })]) {
    assert.deepEqual(readRecords(memory(raw)), emptyRecords());
  }
});

test('结算累计出勤、胜场与退件，但最高记录只增不减', () => {
  const first = recordRun(emptyRecords(), { score: 900, biggest: 18, returned: 200, won: true });
  const next = recordRun(first, { score: 300, biggest: 12, returned: 60, won: false });
  assert.deepEqual(first, { runs: 1, wins: 1, best: 900, biggest: 18, returned: 200 });
  assert.deepEqual(next, { runs: 2, wins: 1, best: 900, biggest: 18, returned: 260 });
  const storage = memory();
  assert.equal(writeRecords(storage, next), true);
  assert.deepEqual(readRecords(storage), next);
});

test('浏览器拒绝读取或写入时不抛错', () => {
  assert.deepEqual(readRecords({ getItem() { throw new Error('blocked'); } }), emptyRecords());
  assert.equal(writeRecords({ setItem() { throw new Error('quota'); } }, emptyRecords()), false);
});
