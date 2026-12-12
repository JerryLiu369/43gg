import { test, expect } from './game';

test('按住瞄准再松手疾斩', async ({ page, game }) => {
  const label = (text: string) => page.getByText(text, { exact: true });
  const start = label('拔刀入阵');
  await game.press(start);
  await game.press(label('跳过'));
  await expect(label('心眼')).toBeVisible();

  if (game.mobile) {
    const input = await page.context().newCDPSession(page);
    await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 326, y: 790 }] });
    await input.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 275, y: 716 }] });
    await expect(label('松手斩')).toBeVisible();
    await game.capture('01-aim');
    await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(label('按住慢镜')).toBeVisible();
  } else {
    await page.mouse.move(925, 337);
    await page.mouse.down();
    await game.capture('01-aim');
    await page.mouse.up();
    await expect(page.getByText(/^0\.\d+s$/)).toBeVisible();
  }
  await game.capture('02-release');
  await game.reload(start);
});
