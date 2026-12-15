import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_META,
  META_KEY,
  readMeta,
  sanitizeMeta,
  summarizeMeta,
  writeMeta,
  type StorageReader,
  type StorageWriter,
} from './storage.ts';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const storage: StorageWriter = {
    getItem(key) {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key, value) {
      data.set(key, value);
    },
  };
  return { storage, data };
}

test('存档键名遵循 43gg 命名空间并安全回退损坏数据', () => {
  assert.equal(META_KEY, '43gg.jian_feng.meta.v1');
  assert.deepEqual(readMeta(null), DEFAULT_META);

  const corrupt: StorageReader = { getItem: () => '{not-json' };
  assert.deepEqual(readMeta(corrupt), DEFAULT_META);

  const wrongShape: StorageReader = { getItem: () => '[1,2,3]' };
  assert.deepEqual(readMeta(wrongShape), DEFAULT_META);

  assert.deepEqual(
    sanitizeMeta({ bestScore: -5, victories: '3', bestEndlessWave: 4.9, muted: 'yes' }),
    { bestScore: 0, victories: 0, bestEndlessWave: 4, muted: false },
  );
});

test('读写元数据并忽略存储异常', () => {
  const { storage, data } = memoryStorage();
  writeMeta(storage, { bestScore: 2410, victories: 2, bestEndlessWave: 5, muted: true });
  const stored = JSON.parse(data.get(META_KEY)!);
  assert.deepEqual(stored, { bestScore: 2410, victories: 2, bestEndlessWave: 5, muted: true });
  assert.deepEqual(readMeta(storage), stored);

  const broken: StorageWriter = {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('quota');
    },
  };
  assert.deepEqual(readMeta(broken), DEFAULT_META);
  assert.doesNotThrow(() => writeMeta(broken, DEFAULT_META));
});

test('大厅进度摘要只在有战绩时展示', () => {
  assert.equal(summarizeMeta(DEFAULT_META), null);
  assert.match(summarizeMeta({ ...DEFAULT_META, bestScore: 320 }) ?? '', /320/);
  assert.match(summarizeMeta({ ...DEFAULT_META, victories: 2, bestScore: 2400 }) ?? '', /已胜 2 次/);
});
