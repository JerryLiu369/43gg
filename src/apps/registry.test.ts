import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { APP_REGISTRY, resolveAppId } from './registry.ts';

// 引入双端试玩前已发布、尚无浏览器脚本的作品。补齐用例后从这里移除。
const pendingPlaytests = [
  'chrono-stage', 'lucky-landlord', 'astral-orrery', 'xuanji-breach',
  'meridian-rails', 'fangcun-realms', 'inch-of-shade', 'moon-mirror',
  'mistlight-voyage', 'ember-forge', 'symphony-raid', 'ji-ji-feng',
  'ding-dong-tower', 'core-vac', 'return-protocol', 'boba-soda', 'snow-rush',
];

test('新作需提供可复现的双端试玩脚本', () => {
  const pending = new Set(pendingPlaytests.map(resolveAppId));
  for (const { id } of APP_REGISTRY) {
    if (pending.has(id)) continue;
    const file = `playtests/${id}.spec.ts`;
    assert.ok(existsSync(new URL('../../' + file, import.meta.url)),
      `请在 ${file} 验证核心操作及其后果，参见 docs/game-quality.md`);
  }
});
