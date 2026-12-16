import { SKILLS } from '../engine.ts';
import { expect, test } from '../../../../playtests/game';
test.use({ webglCanvas: '[data-testid="zg-canvas"]', pauseAtTestId: 'zg-canvas' });

test('扫花折枝，点亮月宫图并开始下一轮', async ({ page, game }) => {
  const canvas = page.getByTestId('zg-canvas'),
    timer = page.getByTestId('zg-timer'),
    heart = page.getByTestId('zg-heart'),
    petals = page.getByTestId('zg-petals');
  await expect(canvas).toBeVisible();
  await expect(timer).toHaveText('14.0 秒');
  const step = (ms: number) => page.clock.fastForward(ms);
  await step(400);
  await expect(timer).toHaveText('14.0 秒');
  await game.capture('before');
  const touch = game.mobile ? await page.context().newCDPSession(page) : null;
  let pressed = false;
  async function aim() {
    const [x, y] = await canvas.evaluate((el) => [Number(el.dataset.aimX), Number(el.dataset.aimY)]);
    if (!Number.isFinite(x)) return;
    if (touch) {
      await touch.send('Input.dispatchTouchEvent', {
        type: pressed ? 'touchMove' : 'touchStart',
        touchPoints: [{ x, y }],
      });
      pressed = true;
    } else await page.mouse.move(x, y);
  }
  await aim();
  await step(40);
  await step(360);
  await expect(petals).not.toHaveText('0');
  await expect(heart).not.toContainText('100%');
  await aim();
  await step(360);
  await step(350);
  await step(230);
  await expect(page.getByText('连 2', { exact: true })).toBeVisible();
  await game.capture('normal');
  for (let i = 0; i < 15 && Number(await petals.textContent()) < SKILLS.edge.base; i++) {
    await aim();
    await step(400);
  }
  expect(Number(await petals.textContent())).toBeGreaterThanOrEqual(SKILLS.edge.base);
  if (touch) {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await touch.detach();
  } else await page.mouse.move(30, 250);
  const shop = page.getByTestId('zg-shop');
  for (let i = 0; i < 39 && !(await shop.isVisible()); i++) await step(480);
  await expect(shop).toBeVisible();
  await step(490);
  const edge = page.getByTestId('zg-skill-edge');
  await game.press(edge);
  await expect(page.getByTestId('zg-skill-wide')).toBeVisible();
  await step(450);
  await game.capture('after');
  if (game.mobile) await game.press(page.getByTestId('zg-next'));
  else await page.keyboard.press('Space');
  await expect(timer).toHaveText('14.0 秒');
  await expect(shop).toHaveCount(0);
  await game.reload(canvas);
  await expect(page.getByTestId('zg-skill-wide')).toBeVisible();
});
