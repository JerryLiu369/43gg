import { test, expect } from './game';

test('移动带动坠星，按住抡星蓄热', async ({ page, game }) => {
  const start = page.getByText('开始夜巡', { exact: true });
  const step = (n: number) => page.getByText(n + '/4', { exact: true });
  await game.press(start);
  await expect(step(1)).toBeVisible();
  const input = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
    input.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });

  if (game.mobile) {
    await touch('touchStart', 80, 752);
    await touch('touchMove', 130, 725);
  } else {
    await page.keyboard.down('KeyD');
  }
  await expect(step(2)).toBeVisible({ timeout: 30_000 });
  await game.capture('01-move');
  if (game.mobile) {
    await touch('touchEnd');
    await touch('touchStart', 315, 765);
  } else {
    await page.keyboard.up('KeyD');
    await page.mouse.move(980, 410);
    await page.mouse.down();
  }
  // 蓄热过程中可能直接进入接星教学，只检查已通过抡星教学。
  await expect(step(3).or(step(4))).toBeVisible({ timeout: 30_000 });
  await game.capture('02-spin');
  if (game.mobile) await touch('touchEnd');
  else await page.mouse.up();
  await game.reload(start);
});
