import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { APP_REGISTRY } from '../src/apps/registry.ts';
import { devicesFor, reviewIds } from '../playtests/coverage.ts';
import { collectEvidence } from '../playtests/evidence.ts';

const args = process.argv.slice(2);
const full = args.includes('--full');
const ids = args.filter(arg => arg !== '--full');
if (ids.some(id => !APP_REGISTRY.some(app => app.id === id))) {
  console.error('请使用 npm run game:review -- <游戏 id> [--full]。');
  process.exit(1);
}

const root = 'test-results';
const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');
try {
  const filters = ids.map(id => `[\\\\/]${id}\\.spec\\.ts$`);
  execFileSync(process.execPath, [cli, 'test', '--output', root, ...filters], { stdio: 'inherit' });
} catch {
  process.exit(1);
}

const reviews = APP_REGISTRY.filter(app =>
  reviewIds.includes(app.id) && (!ids.length || ids.includes(app.id)));

if (reviews.length) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1728, height: 1200 } });
    const labels = ['普通游玩', '关键选择前', '选择后果', '后段挑战'];
    for (const app of reviews) {
      const views = devicesFor(app).map(device => {
        const detail = full && (device === 'desktop' || app.platform !== 'desktop-first');
        return collectEvidence(root, app.id, device, detail ? 'full' : 'quick');
      });
      const sections = (full ? [0, 1, 3, 2] : [0]).map(i => `
        <section><h2>${labels[i]}</h2><div>
          ${views.filter(images => images[i]).map(images =>
            `<img src="data:image/png;base64,${images[i].toString('base64')}">`).join('')}
        </div></section>`);
      await page.setContent(`<!doctype html><html lang="zh-CN"><style>
        body { margin: 0; padding: 24px; background: #141518; color: white; font: 16px sans-serif;
          display: grid; grid-template-columns: ${full ? '1fr 1fr' : '1fr'}; gap: 24px; }
        h2 { margin: 0 0 12px; font-size: 20px; }
        div { display: flex; gap: 12px; align-items: center; }
        img { min-width: 0; max-height: ${full ? 396 : 800}px; object-fit: contain; }
      </style><body>${sections.join('')}</body></html>`);
      const path = join(root, `${app.id}-review.png`);
      await page.locator('body').screenshot({ path });
      console.log(`实机图已生成 ${path}`);
    }
  } finally {
    await browser.close();
  }
}
