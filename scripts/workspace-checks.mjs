import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, relative, resolve } from 'node:path';

// Git worktree 的 .git 可以是文件。下载的源码包没有 Git 索引，不能声称已通过检查。
export function checkTrackedFiles(root) {
  if (!existsSync(resolve(root, '.git'))) return false;
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', stdio: 'pipe' }).split('\0');
  const blocked = files.filter(file => {
    const name = basename(file);
    return (name.startsWith('.env') && !name.endsWith('.example')) ||
      /(^|\/)\.aistudio(\/|$)/.test(file) ||
      /^(src\/)?apps\/[^/]+\/design\/local(\/|$)/.test(file);
  });
  if (blocked.length) throw new Error(`请从 Git 索引中移除本地文件：${blocked.join('、')}`);
  return true;
}

// 对源目录和发布目录执行相同检查，避免引用只在本地存在的设计或测试文件。
export function checkStaticHtmlAssets(root, htmlPath) {
  const html = readFileSync(htmlPath, 'utf8')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(<(script|style)\b[^>]*>)[\s\S]*?<\/\2\s*>/gi, '$1');
  const missing = new Set();
  for (const [tag] of html.matchAll(/<[a-z][^>]*>/gi)) {
    for (const [, , value] of tag.matchAll(/\s(?:src|href)\s*=\s*(["'])(.*?)\1/gi)) {
      const ref = value.trim();
      if (!ref || /^(?:[a-z][\w+.-]*:|\/\/|#|\?)/i.test(ref)) continue;
      const local = decodeURIComponent(ref.split(/[?#]/, 1)[0]);
      if (!existsSync(resolve(dirname(htmlPath), local.replace(/^\//, '')))) missing.add(ref);
    }
  }
  if (missing.size) {
    throw new Error(`${relative(root, htmlPath)} 缺少本地资源：${[...missing].join('、')}`);
  }
}
