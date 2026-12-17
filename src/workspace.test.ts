import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { checkStaticHtmlAssets, checkTrackedFiles } from '../scripts/workspace-checks.mjs';

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), '43gg-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function write(name: string, content = '') {
    const file = join(root, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
    return file;
  }
  return { root, write };
}

test('区分非 Git 源码包与损坏的 Git 工作区', t => {
  const { root, write } = fixture(t);
  assert.equal(checkTrackedFiles(root), false);
  write('.git', 'gitdir: missing-directory');
  assert.throws(() => checkTrackedFiles(root));
});

test('跟踪文件检查识别中文、空格和两种包的本地草稿，只放行示例配置', t => {
  const { root, write } = fixture(t);
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root, stdio: 'pipe' });
  git('init', '-q');
  write('配置 示例/.env.example');
  write('.env');
  git('add', '-f', '配置 示例/.env.example');
  assert.equal(checkTrackedFiles(root), true);
  const files = [
    '配置 示例/.env.local',
    '.aistudio/cache',
    'apps/demo/design/local/plan',
    'src/apps/demo/design/local/plan',
  ];
  for (const file of files) write(file);
  git('add', '-f', ...files);
  assert.throws(() => checkTrackedFiles(root), (err: Error) => files.every(file => err.message.includes(file)));
});

test('从发布目录复查静态入口，捕获只在源目录存在的资源', t => {
  const { root, write } = fixture(t);
  const html = `
    <!-- <img src="sketch.png"> -->
    <link rel="stylesheet" href='ui%20kit.css?v=1#theme'>
    <a href="#play">开始</a><a href="https://example.com">说明</a>
    <script>const sample = '<img src="template.png">'</script>
    <script src = "tests/local.js"></script>
  `;
  const source = write('apps/demo/index.html', html);
  const built = write('dist/apps/demo/index.html', html);
  write('apps/demo/ui kit.css');
  write('dist/apps/demo/ui kit.css');
  write('apps/demo/tests/local.js');
  checkStaticHtmlAssets(root, source);
  assert.throws(() => checkStaticHtmlAssets(root, built), /dist.*tests\/local\.js/);
  write('dist/apps/demo/index.html', html.replace('tests/local.js', 'game.js'));
  write('dist/apps/demo/game.js');
  checkStaticHtmlAssets(root, built);
});
