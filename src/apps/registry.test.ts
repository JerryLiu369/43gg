import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { APP_REGISTRY } from './registry.ts';
import { devicesFor, pendingPlaytests, reviewScope, specPaths } from '../../playtests/coverage.ts';

test('新作需提供一个可复现的试玩脚本', () => {
  for (const app of APP_REGISTRY) {
    if (pendingPlaytests.has(app.id)) continue;
    const files = specPaths(app);
    const found = files.filter(file => existsSync(new URL('../../' + file, import.meta.url)));
    assert.equal(found.length, 1, `请在 ${files[0]} 验证核心操作，旧路径和新路径只保留一份`);
  }
});

test('大厅游戏均有 README 直达链接', () => {
  const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
  for (const { id } of APP_REGISTRY) {
    assert.ok(readme.includes(`?app=${id})`), `请在 README 游戏列表追加 ${id} 的直达链接`);
  }
});

test('仅桌面省去触控用例，未声明平台沿用双端', () => {
  assert.deepEqual(devicesFor({}), ['desktop', 'mobile']);
  assert.deepEqual(devicesFor({ platform: 'universal' }), ['desktop', 'mobile']);
  assert.deepEqual(devicesFor({ platform: 'desktop-first' }), ['desktop', 'mobile']);
  assert.deepEqual(devicesFor({ platform: 'desktop-only' }), ['desktop']);
  assert.deepEqual(specPaths({ id: 'demo', sourceDir: 'apps/demo' }),
    ['apps/demo/tests/demo.spec.ts', 'playtests/demo.spec.ts']);
});

test('纯设计免浏览器，单包只跑本作，共享改动保留全量', () => {
  const apps = [{ id: 'demo', sourceDir: 'src/apps/demo' }, { id: 'other', sourceDir: 'apps/other' }];
  const scope = (...paths: string[]) => reviewScope(paths, apps);
  assert.deepEqual(scope('README.md', 'src/apps/new/design/assets/a.png', 'docs/game-quality.md'), []);
  assert.deepEqual(scope('src/apps/demo/index.tsx', 'playtests/demo.spec.ts'), ['demo']);
  assert.deepEqual(scope('apps/other/tests/other.spec.ts', 'src/apps/demo/entry.ts'), ['other', 'demo']);
  assert.equal(scope('src/apps/demo2/index.tsx'), 'all');
  assert.equal(scope('src/apps/demo/engine.ts', 'src/App.tsx'), 'all');
  assert.equal(scope('src/apps/registry.ts'), 'all');
});
