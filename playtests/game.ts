import { writeFileSync } from 'node:fs';
import type { CaptureCanvas } from '../src/playtestWebGL';
import { stages } from './evidence';
import { test as base, expect, type Locator, type Page } from '@playwright/test';

export { expect };

type Game = {
  mobile: boolean;
  press: (target: Locator) => Promise<void>;
  capture: (name: string) => Promise<void>;
  reload: (ready: Locator) => Promise<void>;
};

async function checkWidth(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
}

async function captureWebGL(page: Page, canvas: Locator, path: string) {
  const redraw = (full: boolean) => canvas.evaluate((node, full) => {
    const c = node as CaptureCanvas;
    if (!c.redrawForCapture) throw new Error('请在开发环境为 WebGL 画布绑定 bindCapture');
    c.redrawForCapture(full);
    if (full && (c.width < c.clientWidth || c.height < c.clientHeight)) {
      throw new Error('截图时 WebGL 画布仍低于显示分辨率');
    }
  }, full);
  await expect(canvas).toBeVisible();
  try {
    await redraw(true);
    await page.screenshot({ path });
  } finally {
    await redraw(false);
  }
}

// 文件名即应用 id。每个测试使用独立的浏览器上下文，不继承上次的教学或进度。
export const test = base.extend<{ game: Game; pauseAtTestId: string; webglCanvas: string }>({
  pauseAtTestId: ['', { option: true }],
  webglCanvas: ['', { option: true }],
  game: async ({ page, isMobile, pauseAtTestId, webglCanvas }, use, info) => {
    const id = info.file.split(/[/\\]/).pop()!.replace(/\.spec\.ts$/, '');
    const errors = new Set<string>();
    page.on('pageerror', error => errors.add(error.message));
    page.on('console', message => {
      if (message.type() === 'error') errors.add(message.text());
    });
    page.on('response', response => {
      if (response.status() >= 400) errors.add(`${response.status()} ${response.url()}`);
    });
    page.on('requestfailed', request => {
      errors.add(`${request.failure()?.errorText} ${request.url()}`);
    });

    const captures: string[] = [];
    let refreshed = false;
    const mobile = !!isMobile;
    const press = (target: Locator) => mobile ? target.tap() : target.click();
    const back = page.getByTestId('back-to-hub');
    // 先安装时钟，等 React 懒加载完成才暂停。旧用例仍走真实时间。
    // 给慢机器预留一分钟加载时间，避免读完页面时间后下一条指令已错过暂停点。
    const start = Date.now();
    if (pauseAtTestId) await page.clock.install({ time: start - 60_000 });
    await page.goto('/?app=' + encodeURIComponent(id));
    await expect(back).toBeVisible();
    if (pauseAtTestId) {
      await expect(page.getByTestId(pauseAtTestId)).toBeVisible();
      await page.clock.pauseAt(start);
    }
    await use({
      mobile,
      press,
      async capture(name) {
        await checkWidth(page);
        const path = info.outputPath(name + '.png');
        if (webglCanvas) await captureWebGL(page, page.locator(webglCanvas), path);
        else await page.screenshot({ path });
        if (stages.some(stage => stage === name)) captures.push(name);
      },
      async reload(ready) {
        await press(page.getByTestId('reload-active-app'));
        await expect(ready).toBeVisible();
        refreshed = true;
      },
    });

    await press(back);
    await expect(page.getByTestId('hub-search-input')).toBeVisible();
    await expect(page.locator('canvas, iframe')).toHaveCount(0);
    await checkWidth(page);
    expect([...errors], '控制台、页面异常和网络错误').toEqual([]);
    if (info.status === 'passed' && info.expectedStatus === 'passed') {
      writeFileSync(info.outputPath(`${id}.${info.project.name}.json`), JSON.stringify({ captures, refreshed }));
    }
  },
});
