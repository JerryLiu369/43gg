import { test, expect } from '../../../../playtests/game';
import { Hands, peek, toClient } from './drive';
import { REST, type Move } from './explorer';
import routes from './routes.json' with { type: 'json' };

test.use({ pauseAtTestId: 'jg-start', webglCanvas: '[data-testid="jg-stage"]' });

const SAVE = '43gg.jie_guang.save.v1';

test('左手跑跳，右手挪灯，把船划到对岸', async ({ page, game }) => {
  await game.press(page.getByTestId('jg-start'));
  const hands = new Hands(page);
  // 灯放右边，船就漂到左岸来
  await hands.set(0, 1080, 560);
  await hands.wait(60);
  for (let i = 0; i < 40 && (await peek(page)).x < 425; i++) {
    const { x } = await peek(page);
    await hands.set(2, Math.min(1080, x + 430), 560);
    await hands.wait(6);
  }
  await hands.set(2 | 8, 950, 560);
  for (let i = 0; i < 20 && (await peek(page)).on !== 0; i++) await hands.wait(6);
  await hands.set(0, 950, 560);
  await hands.wait(24);
  const aboard = await peek(page);
  expect(aboard.on, '小人站在船影上').toBe(0);
  // 不碰方向键，只把灯往左挪，船载着人往右走
  for (let x = 950; x >= 620; x -= 20) {
    await hands.set(0, x, 560);
    await hands.wait(6);
  }
  const ferried = await peek(page);
  expect(ferried.on).toBe(0);
  expect(ferried.x - aboard.x).toBeGreaterThan(90);
  await game.capture('normal');
  for (let i = 0; i < 60 && (await peek(page)).status === 'play'; i++) {
    const { x, on } = await peek(page);
    // 起跳前灯要稳住，这时往回收等于把船从脚下抽走
    await hands.set(x > 930 && on === 0 ? 2 | 8 : on === -1 ? 2 | 8 : 2, x < 1140 ? 620 : x - 150, 560);
    await hands.wait(6);
  }
  expect((await peek(page)).status).toBe('won');
  await hands.set(0, 800, 400);
  await hands.wait(150);
  await expect(page.getByTestId('jg-room')).toHaveText('1-2');
  await game.reload(page.getByTestId('jg-start'));
  await expect(page.getByTestId('jg-start')).toHaveText('接着演 1-2');
});

test('同一块影子，灯离脚下越远弹得越高', async ({ page, game }) => {
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify({ reached: 2, best: { '1-1': 14, '1-2': 13 } })), SAVE);
  await game.reload(page.getByTestId('jg-start'));
  await game.press(page.getByTestId('jg-start'));
  const hands = new Hands(page);
  const mount = async () => {
    await hands.set(0, 420, 500);
    await hands.wait(30);
    for (let i = 0; i < 80 && (await peek(page)).on !== 0; i++) {
      const { x, on } = await peek(page);
      await hands.set((x < 640 ? 2 : 0) | (x > 480 && i % 12 < 9 ? 8 : 0), 640, 500);
      await hands.wait(6);
    }
    await hands.set(0, 640, 500);
    await hands.wait(60);
    expect((await peek(page)).on, '站在书堆上').toBe(0);
  };
  const fling = async (y: number, shot?: () => Promise<void>) => {
    for (let at = 500; at <= y; at += 15) {
      await hands.set(0, 640, at);
      await hands.wait(6);
    }
    await hands.wait(30);
    const from = (await peek(page)).y;
    if (shot) await game.capture('before');
    await hands.set(16, 640, y);
    let top = from;
    for (let i = 0; i < 16; i++) {
      await hands.wait(6);
      const now = (await peek(page)).y;
      if (now > top && shot) { await shot(); shot = undefined; }
      top = Math.min(top, now);
    }
    return from - top;
  };
  await mount();
  const low = await fling(750);
  await page.keyboard.press('r');
  await mount();
  const high = await fling(870, () => game.capture('after'));
  expect(high).toBeGreaterThan(low + 80);
});

test('残烛一幕：剪刀追着，十三秒内穿过整条长廊', async ({ page, game }) => {
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify({ reached: 21 })), SAVE);
  await game.reload(page.getByTestId('jg-start'));
  // 刷新后的第一帧不足六步，先在标题页走掉它
  await page.clock.fastForward(50);
  await page.getByTestId('jg-start').focus();
  await page.mouse.move(...toClient(REST.x, REST.y));
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('jg-room')).toHaveText('5-1');
  const hands = new Hands(page);
  let shot = false;
  await hands.run(routes.find(r => r.id === '5-1' && r.mark === -1)!.moves as unknown as Move[], async () => {
    const { x, chaseLine } = await peek(page);
    if (shot || x < 900 || x - chaseLine > 520) return;
    shot = true;
    await game.capture('late');
  });
  if (!shot) await game.capture('late');
  expect((await peek(page)).status).toBe('won');
  await hands.set(0, 800, 400);
  await hands.wait(150);
  await expect(page.getByTestId('jg-room')).toHaveText('5-2');
});
