import { execFileSync } from 'node:child_process';
import { reviewScope } from '../playtests/coverage.ts';

// PR 检出的是测试合并提交，与第一父提交比较。手动触发和缺少历史时跑全量。
let scope: ReturnType<typeof reviewScope> = 'all';
if (process.env.GITHUB_EVENT_NAME === 'pull_request') {
  try {
    const diff = execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', 'HEAD^1', 'HEAD']);
    scope = reviewScope(diff.toString().split('\0').filter(Boolean));
  } catch {
    console.warn('无法确定改动范围，使用全部试玩用例。');
  }
}
console.log(`browser=${scope === 'all' || scope.length > 0}`);
console.log(`games=${scope === 'all' ? '' : scope.join(' ')}`);
