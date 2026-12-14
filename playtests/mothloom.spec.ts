import { test, expect } from './game';

// 每个十六进制数是一针，0…7 在左，8…f 在右。全部从空档实走。
const routes = [
  'f7',
  '195d',
  '1c945',
  'bc430f',
  '4cda5',
  'd54c630',
  '91c47f43',
  'd54c3b89a',
  'c6e3',
  'cb34c5',
  '8bc74f7',
  '8c9ad2a1',
  'bc5d40',
  '25df763e',
  'd5a9c47feb8',
  'c6e45210fda',
  '4c80129147',
  'bef6ecd795da',
  'a12df547ce43',
  '4cb308c4da52',
];

test('从渡丝到破茧，失手回针、换翼、断丝、放飞与重绣', async ({ game, page }) => {
  test.setTimeout(180000);
  const press = (name: string) => game.press(page.getByRole('button', { name, exact: true }));
  const node = (n: number) => page.locator('.ml-node[data-n="' + n + '"]');
  const status = page.locator('.ml-status');
  const foot = page.locator('.ml footer');
  const play = async (route: string) => {
    for (const step of route) {
      const target = node(parseInt(step, 16));
      await expect(target).toHaveClass(/ml-can/);
      await game.press(target);
    }
  };
  async function snap(name: string) {
    await page.locator('.ml-board').evaluate(async (board) => {
      await Promise.all(
        board
          .getAnimations({ subtree: true })
          .filter((a) => a.effect?.getTiming().iterations === 1)
          .map((a) => a.finished),
      );
    });
    await game.capture(name);
  }
  await press('规则');
  await expect(page.getByRole('dialog')).toContainText('紫色旋梭');
  await press('继续绣');
  if (!game.mobile) {
    await node(15).hover();
    await page.mouse.down();
    await expect(foot).toContainText('滑出取消');
    await page.mouse.move(100, 150);
    await page.mouse.up();
    await expect(status).toContainText('0 / 2');
  }
  for (const [i, path] of routes.entries()) {
    await expect(page.locator('.ml header small')).toContainText(String(i + 1).padStart(2, '0'));
    if (i === 1) {
      await play('1');
      await expect(status).toContainText('1 / 3');
      await expect(node(9)).toHaveClass(/ml-can/);
      await game.reload(node(9));
      await expect(status).toContainText('1 / 3');
      await snap('normal');
      await play('b57');
      await expect(foot).toContainText('无路可走');
      if (game.mobile) await press('回针');
      else await page.keyboard.press('z');
      await expect(foot).not.toContainText('无路可走');
      await press('提示');
      await expect(foot).toContainText('回针 2 次');
      await press('回针');
      await press('回针');
      await play(path.slice(1));
    } else if (i === 4) {
      await play('4c');
      await expect(node(13)).toHaveAccessibleName(/旋梭可落针/);
      await expect(node(5)).not.toHaveClass(/ml-can/);
      await snap('before');
      await play('d');
      await expect(foot).toContainText('翻动了 2 根丝');
      await expect(node(5)).toHaveClass(/ml-can/);
      await expect(node(10)).toHaveClass(/ml-can/);
      await snap('after');
      await play('a5');
    } else if (i === 8) {
      await play('6');
      await expect(status).toContainText('0 / 3');
      await expect(foot).toContainText('一针在等');
      await snap('twin');
      await press('重绣');
      await play('c6e');
      await expect(status).toContainText('2 / 3');
      await play('3');
    } else if (i === 14) {
      await play('9');
      await expect(foot).toContainText('刺丝已断');
      await press('提示');
      await expect(foot).toContainText('回针 1 次');
      await press('回针');
      await play(path);
    } else if (i === 15) {
      await play('c');
      await snap('shuttle');
      await play('6e4');
      await snap('crossing');
      await play(path.slice(4));
    } else if (i === 18) {
      await play('3');
      await press('提示');
      await expect(foot).toContainText('无法完成');
      await press('回针');
      await expect(node(10)).toHaveAccessibleName(/双生花可落针/);
      await expect(node(3)).toHaveClass(/ml-can/);
      await snap('late');
      await play('a12');
      await expect(status).toContainText('2 / 5');
      await expect(foot).toContainText('双生花已开');
      await play(path.slice(3));
    } else if (i === 19) {
      await play('ad452a');
      await expect(status).toContainText('1 / 5');
      await expect(foot).toContainText('先绣完红花');
      await press('重绣');
      await play(path.slice(0, -1));
      await expect(foot).toContainText('蓝花醒了');
      await snap('reunion');
      await play('2');
    } else await play(path);
    await expect(foot).toContainText('金绣 · 最短走法');
    if (i < routes.length - 1) await press('下一幅');
  }
  await press('放飞');
  await expect(page.getByRole('dialog')).toContainText('金绣 20 幅');
  await game.capture('ending');
  await press('再走四季');
  await expect(status).toContainText('0 / 2');
  await press('绣谱');
  await expect(page.getByRole('dialog')).toContainText('绣成 20 / 20');
  await game.capture('book');
  await game.press(page.getByRole('button', { name: /破茧/ }));
  await expect(page.locator('.ml h1')).toHaveText('破茧');
  await press('静音');
  await play(routes.at(-1)![0]);
  await expect(page.getByRole('button', { name: '打开声音' })).toBeVisible();
});
