import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { reviewIds } from '../playtests/coverage.ts';
import { collectEvidence } from '../playtests/evidence.ts';

const [id, ...extra] = process.argv.slice(2);
if (extra.length || (id !== undefined && !reviewIds.includes(id))) {
  console.error('请使用 npm run game:review -- <新作 id>。旧作或单个用例调试请用 npm run game:play。');
  process.exit(1);
}

// 先跑本轮完整双端测试，由 Playwright 清空旧产物。CI 无参数时也覆盖已有的回归用例。
const root = 'test-results';
const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');
try {
  execFileSync(process.execPath, [cli, 'test', '--output', root, ...(id ? [`[\\\\/]${id}\\.spec\\.ts$`] : [])], {
    stdio: 'inherit',
  });
} catch {
  process.exit(1);
}

const reviews = id ? [id] : reviewIds;

if (reviews.length) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1728, height: 1200 } });
    const labels = ['普通游玩', '关键选择前', '选择后果', '后段挑战'];
    for (const slug of reviews) {
      const desktop = collectEvidence(root, slug, 'desktop');
      const mobile = collectEvidence(root, slug, 'mobile');
      // 左列看进程，右列看同一次操作的前后。保留整个视口，不裁剪原画。
      const sections = [0, 1, 3, 2].map(i => `
        <section><h2>${labels[i]}</h2>
          <div><img src="data:image/png;base64,${desktop[i].toString('base64')}">
               <img src="data:image/png;base64,${mobile[i].toString('base64')}"></div>
        </section>`);
      await page.setContent(`<!doctype html><html lang="zh-CN"><style>
        body { margin: 0; padding: 24px; background: #141518; color: white; font: 16px sans-serif;
          display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
        h2 { margin: 0 0 12px; font-size: 20px; }
        div { display: flex; gap: 12px; align-items: center; }
        img { width: auto; height: 396px; }
      </style><body>${sections.join('')}</body></html>`);
      const path = join(root, `${slug}-review.png`);
      await page.locator('body').screenshot({ path });
      console.log(`请打开 ${path} 对照桌面与手机画面，并复查原图。创意、可玩性和美术仍需实玩评审。`);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}
