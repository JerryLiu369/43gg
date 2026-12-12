import { test, expect } from './game';

async function drawLoop(page: import('@playwright/test').Page) {
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(760);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.down('ArrowDown');
  await page.waitForTimeout(380);
  await page.keyboard.up('ArrowDown');
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(760);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(380);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.press('Space');
}

test('画线回到起点后形成闭环，圈线产生回响', async ({ page, game }) => {
  const start = page.getByRole('button', { name: '开始织网', exact: true });
  await game.press(start);
  await expect(page.getByText('潮汐回廊', { exact: true })).toBeVisible();
  await drawLoop(page);
  await expect(page.locator('.rb-message')).toContainText(/回响|光尘/, { timeout: 5000 });
  await game.capture('01-loop-capture');
  await game.reload(start);
});
