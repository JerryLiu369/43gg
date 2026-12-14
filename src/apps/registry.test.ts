import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { APP_REGISTRY } from './registry.ts';
import { pendingPlaytests } from '../../playtests/coverage.ts';

test('新作需提供可复现的双端试玩脚本', () => {
  for (const { id } of APP_REGISTRY) {
    if (pendingPlaytests.has(id)) continue;
    const file = `playtests/${id}.spec.ts`;
    assert.ok(existsSync(new URL('../../' + file, import.meta.url)),
      `请在 ${file} 验证核心操作及其后果，参见 docs/game-quality.md`);
  }
});

test('大厅游戏均有 README 直达链接', () => {
  const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
  for (const { id } of APP_REGISTRY) {
    assert.ok(readme.includes(`?app=${id})`), `请在 README 游戏列表追加 ${id} 的直达链接`);
  }
});
