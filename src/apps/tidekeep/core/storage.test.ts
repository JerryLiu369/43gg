import assert from 'node:assert/strict';
import test from 'node:test';
import { DAYS } from './levels.ts';
import {
  emptySave,
  isUnlocked,
  loadSave,
  parseSave,
  recordResult,
  SAVE_KEY,
  serializeSave,
  summarize,
  totalStars,
  writeSave,
} from './storage.ts';

const win = { survived: true, standing: 3, total: 3, stars: 3 };
const lose = { survived: false, standing: 0, total: 3, stars: 0 };

test('损坏或陌生的存档都回退为空档', () => {
  for (const raw of [null, '', '{', 'null', '42', '[]', '{"v":2,"days":{}}', '{"v":1,"days":"x"}']) {
    const s = parseSave(raw);
    assert.deepEqual(s, emptySave(), String(raw));
  }
});

test('读档会夹紧星数并丢弃未知关卡', () => {
  const raw = JSON.stringify({
    v: 1,
    muted: true,
    days: { d1: { stars: 9, done: true, plays: -4 }, d2: { stars: 'x', done: 'yes' }, zz: { stars: 3, done: true } },
  });
  const s = parseSave(raw);
  assert.equal(s.muted, true);
  assert.deepEqual(s.days.d1, { stars: 3, done: true, plays: 0 });
  assert.deepEqual(s.days.d2, { stars: 0, done: false, plays: 0 });
  assert.equal('zz' in s.days, false);
});

test('成绩只取最好，失败不会抹掉已守住的天', () => {
  let s = emptySave();
  s = recordResult(s, 'd1', { ...win, stars: 2 });
  s = recordResult(s, 'd1', lose);
  s = recordResult(s, 'd1', win);
  assert.deepEqual(s.days.d1, { stars: 3, done: true, plays: 3 });
  assert.equal(s.tutorialSeen, true);
  assert.equal(totalStars(s), 3);
  assert.equal(parseSave(serializeSave(s)).days.d1.stars, 3);
});

test('守住前一天才开放下一天', () => {
  let s = emptySave();
  assert.equal(isUnlocked(s, 0), true);
  assert.equal(isUnlocked(s, 1), false);
  s = recordResult(s, 'd1', lose);
  assert.equal(isUnlocked(s, 1), false);
  s = recordResult(s, 'd1', { ...win, stars: 1 });
  assert.equal(isUnlocked(s, 1), true);
  assert.equal(isUnlocked(s, 2), false);
  assert.equal(summarize(s), `守住 1 / ${DAYS.length} 天 · 1 星`);
  assert.equal(summarize(emptySave()), null);
});

test('存储不可用时读写都不抛错', () => {
  const broken = {
    getItem() {
      throw new Error('denied');
    },
    setItem() {
      throw new Error('quota');
    },
  };
  assert.deepEqual(loadSave(broken), emptySave());
  assert.doesNotThrow(() => writeSave(broken, emptySave()));
  assert.deepEqual(loadSave(null), emptySave());
  const mem = new Map<string, string>();
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  writeSave(store, recordResult(emptySave(), 'd1', win));
  assert.ok(mem.has(SAVE_KEY));
  assert.equal(loadSave(store).days.d1.done, true);
});
