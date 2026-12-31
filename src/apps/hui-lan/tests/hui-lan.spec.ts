// 《回澜》实机试玩：真实键鼠 / 触控完成一次移动 + 摆尾，断言可见状态变化并取景。
import { test, expect } from '../../../../playtests/game';

type DebugState = {
  phase: string;
  fish: { x: number; y: number };
  pulses: number;
  vents: Array<{ hits: number; sealed: boolean }>;
};

async function debugState(page: import('@playwright/test').Page): Promise<DebugState | null> {
  return page.evaluate(() => {
    const w = window as unknown as { __HUI_LAN__?: { state: () => DebugState } };
    return w.__HUI_LAN__ ? w.__HUI_LAN__.state() : null;
  });
}

test('回澜：游动摆尾，澜数与池塘响应', async ({ page, game }) => {
  // 主菜单 -> 开始守夜
  await expect(page.getByTestId('start-button')).toBeVisible();
  await game.press(page.getByTestId('start-button'));
  await expect(page.getByTestId('hui-lan-ready')).toHaveAttribute('data-phase', 'playing');
  await expect(page.getByTestId('hui-lan-canvas')).toBeVisible();

  const before = await debugState(page);
  expect(before?.phase).toBe('playing');
  const x0 = before?.fish.x ?? 500;

  if (game.mobile) {
    // 触屏：右下大按钮摆尾（真实 touch 指针）
    await game.press(page.getByTestId('pulse-button'));
    await expect(page.getByTestId('stat-pulses')).not.toHaveText('澜 0');
    await page.waitForTimeout(200);
  } else {
    // 桌面：按住 D 向右游动，银鱼应明显位移
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(560);
    await page.keyboard.up('KeyD');
    const moved = await debugState(page);
    expect((moved?.fish.x ?? x0) - x0).toBeGreaterThan(60);

    // 空格摆尾：可见的「澜 N」计数 +1，趁涟漪环最新时取景
    await page.keyboard.press('Space');
    await expect(page.getByTestId('stat-pulses')).toHaveText('澜 1');
    await page.waitForTimeout(170);
  }

  // 波场 / 涟漪渲染后取景（normal 为日常验收必留图）
  await game.capture('normal');

  // 桌面验证刷新后可从菜单重新进入，且无残留 / 报错
  if (!game.mobile) {
    await game.reload(page.getByTestId('start-button'));
    await expect(page.getByTestId('start-button')).toBeVisible();
  }
});
