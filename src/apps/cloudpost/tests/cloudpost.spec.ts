import { test, expect } from '../../../../playtests/game';
import { levels } from '../levels';
import { names } from '../engine';

test.use({ pauseAtTestId: 'launch' });

// 每趟的山顶和山脚人选，以动物体重表示，0 是砝码。
const timetable = [
  '3/1',
  '25/13',
  '5/2 4/',
  '5/12 11/1',
  '1/ 3/1 4/2',
  '4/1 4/2 15/4',
  '03/4',
  '05/5 4/01',
  '0/ 5/02 35/24',
  '5/0 04/5 22/1',
  '5/02 02/ 35/02',
  '3/0 04/5 5/0 02/1',
  '3/2 5/3',
  '5/4 2/ 3/13',
  '2/ /1 35/23',
  '13/0 0/ 45/35',
  '04/23 5/0 0/1 3/0',
  '0/ 4/02 0/ /1 35/03',
];

test('从晨铃到云顶，换乘砝码并让雪拉起小鸡', async ({ page, game }) => {
  test.setTimeout(180_000);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const delta = page.getByTestId('delta');
  async function board(pair: string) {
    for (const [i, seats] of pair.split('/').entries()) {
      for (const id of seats) {
        const name = new RegExp((i ? '山脚' : '山顶') + names[Number(id)]);
        await game.press(page.getByRole('button', { name, pressed: false }).first());
      }
    }
  }
  async function capture(stage: string) {
    // 等当前上车的跳跃落地，保留背景、呼吸和雪花动画。
    await page.locator('.cp-rider').evaluateAll((buttons) =>
      Promise.all(
        buttons.flatMap((button) =>
          button
            .getAnimations()
            .filter((a) => Number.isFinite(a.effect?.getTiming().iterations))
            .map((a) => a.finished),
        ),
      ),
    );
    await game.capture(stage);
  }
  async function launch() {
    await game.press(button('发车'));
    await expect(page.getByRole('status')).toContainText('行驶中');
    await page.clock.runFor(1650);
  }
  for (const [index, station] of timetable.entries()) {
    await expect(button('选站')).toContainText(levels[index].name);
    if (index === 4) {
      await board('13/12');
      await expect(delta).toHaveText('1');
      await launch();
      await expect(page.getByRole('status')).toContainText('撤回');
      await game.press(button('撤回'));
      await expect(page.getByRole('status')).toHaveText(levels[4].tip);
    }
    for (const [trip, pair] of station.split(' ').entries()) {
      await board(pair);
      await expect(delta).toHaveText(String(levels[index].targets[trip]));
      if (index === 5 && trip === 0) await capture('normal');
      if (index === 7 && trip === 0) await capture('before');
      if (index === 17 && trip === 3) {
        await expect(page.getByText('积雪 +2')).toBeVisible();
        await capture('late');
      }
      await launch();
      if (index === 7 && trip === 0) {
        const weight = page.getByRole('button', { name: /山脚砝码/ });
        await expect(weight).toBeVisible();
        await game.reload(weight);
        await capture('after');
      }
    }
    await expect(page.getByRole('dialog')).toContainText('金星');
    if (index !== 17) await game.press(button('下一站'));
  }
  await expect(page.getByRole('dialog')).toContainText('全员到家');
  await expect(page.getByRole('dialog')).toContainText('18 / 18');
  await game.press(button('查看手册'));
  await expect(button('18云顶')).toBeEnabled();
});
