import type { Page } from '@playwright/test';
import { expect, test } from './game';

test.use({ pauseAtTestId: 'tk-start', webglCanvas: '.tk-canvas' });

type Probe = {
  day: string;
  phase: 'play' | 'ebb' | 'done';
  tide: number;
  tt: number;
  tutorialStep: number;
  bucket: number;
  seep: number;
  piledFront: number;
  pooledFront: number;
  towers: { kind: string; hp: number; fallen: boolean; x: number; y: number; r: number }[];
  grid: { keepX: number; keepY: number; keepR: number; shore: number };
};
type Pt = { x: number; y: number };

// 取前四天输入回放的成绩，只用来开放第五天。
const LATE_SAVE = {
  v: 1,
  muted: true,
  tutorialSeen: true,
  days: {
    d1: { stars: 3, done: true, plays: 1 },
    d2: { stars: 3, done: true, plays: 1 },
    d3: { stars: 3, done: true, plays: 1 },
    d4: { stars: 3, done: true, plays: 1 },
  },
};

const cell = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([x, y]) => (window as unknown as { __tidekeep: { cell(x: number, y: number): { b: number; h: number; b0: number } } }).__tidekeep.cell(x, y),
    [x, y],
  );

const probe = (page: Page) => page.evaluate(() => (window as unknown as { __tidekeep: { probe(): Probe } }).__tidekeep.probe());

/** 把沙滩格点换成页面坐标 */
const points = (page: Page, grid: [number, number][]) =>
  page.evaluate(
    g => g.map(([x, y]) => (window as unknown as { __tidekeep: { point(x: number, y: number): Pt } }).__tidekeep.point(x, y)),
    grid,
  );

// 每个落点推进 100 ms，控制器把路径均分给 6 个 1/60 秒物理步，倍速时为 12 步。
async function stroke(page: Page, mobile: boolean, path: Pt[], done: () => Promise<boolean>) {
  const cdp = mobile ? await page.context().newCDPSession(page) : null;
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: Pt) =>
    cdp!.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: Math.round(p.x), y: Math.round(p.y), id: 1 }] : [] });
  if (cdp) await touch('touchStart', path[0]);
  else {
    await page.mouse.move(path[0].x, path[0].y);
    await page.mouse.down();
  }
  const pass = [...path.slice(1), ...path.slice(0, -1).reverse()];
  try {
    for (let n = 0; n < 10; n++) {
      for (const p of pass) {
        if (cdp) await touch('touchMove', p);
        else await page.mouse.move(p.x, p.y);
        await page.clock.fastForward(100);
      }
      if (await done()) return true;
    }
    return false;
  } finally {
    if (cdp) {
      await touch('touchEnd');
      await cdp.detach();
    } else await page.mouse.up();
  }
}

/** 在两点之间插值成一串落点 */
function line(a: [number, number], b: [number, number], n: number): [number, number][] {
  return Array.from({ length: n + 1 }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
}

test('第一天：从水边挖湿沙，在城堡前堆墙拍实，浪打在墙上', async ({ page, game }) => {
  test.setTimeout(180_000);
  const start = page.getByTestId('tk-start');
  await expect(start).toBeVisible();
  await expect(page.getByTestId('tk-day-d2')).toBeDisabled();

  // 刷新后回到菜单，新档仍从第一天开始
  await game.reload(start);
  await game.press(start);
  await game.press(page.getByTestId('tk-begin'));
  const tutorial = page.getByTestId('tk-tutorial');
  await expect(tutorial).toContainText('1 / 3');

  let s = await probe(page);
  const { keepX, keepY, shore } = s.grid;
  // 教学第一步：水边那条湿沙带
  const wet = await points(page, line([keepX - 10, shore + 3], [keepX + 10, shore + 3], 8));
  const bucket = page.getByTestId('tk-bucket');
  expect(await stroke(page, game.mobile, wet, async () => Number(await bucket.getAttribute('data-fill')) >= 0.95)).toBe(true);
  await expect(tutorial).toContainText('2 / 3');
  await expect(bucket).toContainText('湿沙');

  // 招牌决策：满满一桶湿沙，墙堆在哪里
  await game.press(page.getByTestId('tk-tool-pile'));
  await expect(page.getByTestId('tk-tool-pile')).toHaveAttribute('aria-checked', 'true');
  s = await probe(page);
  const piled0 = s.piledFront;
  await game.capture('before');

  // 墙从左塔拉到右塔，离城几步远，浪先撞墙
  const wallLine = await points(page, line([keepX - 9, keepY - 13], [keepX + 9, keepY - 13], 3));
  expect(await stroke(page, game.mobile, wallLine, async () => Number(await bucket.getAttribute('data-fill')) <= 0.01)).toBe(true);
  await expect(tutorial).toContainText('3 / 3');
  // 拍实
  if (game.mobile) await game.press(page.getByTestId('tk-tool-pat'));
  else await page.keyboard.press('3');
  expect(
    await stroke(page, game.mobile, wallLine, async () => !(await tutorial.isVisible())),
  ).toBe(true);
  s = await probe(page);
  expect(s.piledFront - piled0, '城堡前多出一道沙墙').toBeGreaterThan(0.025);
  expect(s.towers.every(t => !t.fallen)).toBe(true);

  // 推进到第一道浪过后，核对潮汐时钟与塔的状态
  await game.press(page.getByTestId('tk-fast'));
  for (let i = 0; i < 61; i++) await page.clock.fastForward(100);
  expect((await probe(page)).tt - s.tt).toBeCloseTo(12.2, 2);
  await expect(page.getByTestId('tk-tide')).toContainText('潮水回头');
  s = await probe(page);
  expect(s.piledFront).toBeGreaterThan(0.02);
  expect(s.towers.every(t => t.hp > 0.9)).toBe(true);
  await game.capture('after');

  // 普通游玩：再挖一桶准备补墙
  await game.press(page.getByTestId('tk-fast'));
  await game.press(page.getByTestId('tk-tool-dig'));
  s = await probe(page);
  const wet2 = await points(page, line([keepX - 14, s.grid.shore + 2], [keepX + 14, s.grid.shore + 2], 8));
  expect(await stroke(page, game.mobile, wet2, async () => Number(await bucket.getAttribute('data-fill')) >= 0.5)).toBe(true);
  await game.capture('normal');
});

test('大潮夜：沟底渗出水，改往高处堆沙', async ({ page, game }) => {
  test.setTimeout(180_000);
  await page.evaluate(save => localStorage.setItem('43gg.tidekeep.progress.v1', JSON.stringify(save)), LATE_SAVE);
  const d5 = page.getByTestId('tk-day-d5');
  await game.reload(d5);
  await expect(d5).toBeEnabled();
  // 前四天都守住了，菜单直接停在第五天
  await expect(d5).toHaveClass(/is-picked/);
  await expect(page.getByTestId('tk-start')).toContainText('第五天');
  await game.press(page.getByTestId('tk-start'));
  await game.press(page.getByTestId('tk-begin'));
  await expect(page.getByTestId('tk-tutorial')).toHaveCount(0);

  let s = await probe(page);
  expect(s.day).toBe('d5');
  const { keepX, keepY, keepR } = s.grid;
  // 老习惯：在主塔前挖一道深沟，把沙堆到墙上
  const ditchY = keepY - keepR - 6;
  const ditch = await points(page, line([keepX - 3, ditchY], [keepX + 3, ditchY], 3));
  // 挖出来的沙从中间往两边倒，左右轮流
  const dumps = [
    await points(page, line([keepX, ditchY - 6], [keepX - 14, ditchY - 6], 4)),
    await points(page, line([keepX, ditchY - 6], [keepX + 14, ditchY - 6], 4)),
  ];
  const bucket = page.getByTestId('tk-bucket');
  await game.press(page.getByTestId('tk-fast'));
  for (let k = 0; k < 8; k++) {
    await game.press(page.getByTestId('tk-tool-dig'));
    await stroke(page, game.mobile, ditch, async () => Number(await bucket.getAttribute('data-fill')) >= 0.95 || (await probe(page)).seep > 0);
    if ((await probe(page)).seep > 0) break;
    await game.press(page.getByTestId('tk-tool-pile'));
    await stroke(page, game.mobile, dumps[k % 2], async () => Number(await bucket.getAttribute('data-fill')) <= 0.01);
  }
  // 潮位高过沟底，先让渗水汇成水洼。取沙过程也会涨水，在真正回填前测水深。
  expect((await probe(page)).seep).toBeGreaterThan(0);
  for (let i = 0; i < 15 && (await cell(page, keepX, ditchY)).h < 0.045; i++) {
    await page.clock.fastForward(100);
  }
  await expect(page.getByTestId('tk-seep')).toContainText('往高处堆');
  await game.capture('late');
  if (Number(await bucket.getAttribute('data-fill')) < 0.95) {
    await game.press(page.getByTestId('tk-tool-dig'));
    const far = await points(page, line([keepX - 14, ditchY - 12], [keepX + 14, ditchY - 12], 3));
    expect(await stroke(page, game.mobile, far, async () => Number(await bucket.getAttribute('data-fill')) >= 0.95)).toBe(true);
  }
  const ditch0 = await cell(page, keepX, ditchY);
  expect(ditch0.b, '沟底比原来的沙面低').toBeLessThan(ditch0.b0 - 0.03);
  expect(ditch0.h, '沟里积着渗出来的水').toBeGreaterThan(0.003);
  await game.press(page.getByTestId('tk-tool-pile'));
  const fill = await points(page, line([keepX - 3, ditchY], [keepX + 3, ditchY], 3));
  expect(await stroke(page, game.mobile, fill, async () => Number(await bucket.getAttribute('data-fill')) <= 0.01)).toBe(true);
  const ditch1 = await cell(page, keepX, ditchY);
  expect(ditch1.b, '沟底被垫高').toBeGreaterThan(ditch0.b + 0.008);
  expect(ditch1.h, '积水被挤走').toBeLessThan(ditch0.h);
  s = await probe(page);
  expect(s.towers.find(t => t.kind === 'keep')!.fallen).toBe(false);
});

test('掏空塔脚后主塔倒塌，再守一次重置城堡', async ({ page, game }) => {
  test.setTimeout(180_000);
  const begin = page.getByTestId('tk-begin');
  await game.press(page.getByTestId('tk-start'));
  await game.press(begin);
  await game.press(page.getByRole('button', { name: '跳过' }));
  await game.press(page.getByTestId('tk-fast'));
  const { keepX: x, keepY: y } = (await probe(page)).grid;
  const foot = await points(page, line([x - 5, y - 5], [x + 5, y - 5], 3));
  const away = await points(page, line([x - 9, y - 24], [x + 9, y - 24], 3));
  for (let k = 0; k < 6 && (await probe(page)).phase === 'play'; k++) {
    await game.press(page.getByTestId('tk-tool-dig'));
    await stroke(page, game.mobile, foot, async () => {
      const s = await probe(page);
      return s.bucket > 0.95 || s.phase !== 'play';
    });
    if ((await probe(page)).phase !== 'play') break;
    await game.press(page.getByTestId('tk-tool-pile'));
    await stroke(page, game.mobile, away, async () => {
      const s = await probe(page);
      return s.bucket < 0.01 || s.phase !== 'play';
    });
  }
  for (let i = 0; i < 24; i++) await page.clock.fastForward(100);
  await expect(page.getByTestId('tk-result')).toHaveAttribute('data-survived', '0');
  await game.capture('lost');
  await game.press(page.getByTestId('tk-retry'));
  await game.press(begin);
  await page.clock.fastForward(100);
  const again = await probe(page);
  expect(again.phase).toBe('play');
  expect(again.towers.every(t => t.hp === 1 && !t.fallen)).toBe(true);
  expect(again.bucket).toBe(0);
  await expect(page.getByTestId('tk-result')).toHaveCount(0);
});
