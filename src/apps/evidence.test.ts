import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { collectEvidence, stages } from '../../playtests/evidence.ts';

function results(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), '43gg-review-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function record(name: string, captures: readonly string[], refreshed = true, key = 'demo.desktop') {
    const folder = join(root, name);
    mkdirSync(folder);
    writeFileSync(join(folder, key + '.json'), JSON.stringify({ captures, refreshed }));
    for (const stage of captures) writeFileSync(join(folder, stage + '.png'), stage);
    return folder;
  }
  return { root, record, collect: () => collectEvidence(root, 'demo', 'desktop') };
}

test('试玩对照允许分用例到达后段，按固定顺序收集实机画面', t => {
  const { root, record, collect } = results(t);
  record('a', ['late'], false);
  record('b', ['normal', 'before', 'after']);
  assert.deepEqual(collect().map(data => data.toString()), stages);
  assert.throws(() => collectEvidence(root, 'demo', 'mobile'), /mobile 缺少/);
});

test('其他游戏或另一端的画面和刷新不能补齐本端缺项', t => {
  const { record, collect } = results(t);
  record('a', ['normal', 'before', 'after'], false);
  record('b', stages, true, 'demo.mobile');
  record('c', stages, true, 'other.desktop');
  assert.throws(collect, /late、game.reload/);
});

test('关键操作须在同一用例里按顺序复现', t => {
  const { record, collect } = results(t);
  record('a', ['before', 'normal']);
  record('b', ['after', 'late']);
  assert.throws(collect, /同一用例/);
  const reversed = results(t);
  reversed.record('c', ['after', 'before', 'normal', 'late']);
  assert.throws(reversed.collect, /先记录/);
});

test('拒绝重复命名和直接复用相同画面', t => {
  const { record, collect } = results(t);
  const folder = record('a', stages);
  writeFileSync(join(folder, 'after.png'), 'before');
  assert.throws(collect, /关键操作前后画面完全相同/);
  writeFileSync(join(folder, 'after.png'), 'after');
  writeFileSync(join(folder, 'late.png'), 'normal');
  assert.throws(collect, /普通和后段画面完全相同/);
  record('b', ['normal']);
  assert.throws(collect, /重复取景/);
});

test('日常试玩只取普通实机，桌面保留刷新，深入复盘仍要求完整过程', t => {
  const { root, record, collect } = results(t);
  record('a', ['normal'], false);
  record('b', ['normal'], false, 'demo.mobile');
  assert.throws(() => collectEvidence(root, 'demo', 'desktop', 'quick'), /game.reload/);
  record('c', [], true);
  for (const device of ['desktop', 'mobile'] as const) {
    assert.equal(collectEvidence(root, 'demo', device, 'quick')[0].toString(), 'normal');
  }
  assert.throws(collect, /before、after、late/);
});
