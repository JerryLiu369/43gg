// 用法：node design/tools/look.ts <输出目录> <场次或 title> [自动玩家秒数] [第几秒截图,逗号分隔]
// 用真实键鼠回放自动玩家的走法，截实机图。需要先在 4400 端口开着开发服务器。
import { chromium } from '@playwright/test';
import { ROOMS } from '../../rooms.ts';
import { explore, toInput } from '../../tests/explorer.ts';

const [out, id, seconds = '3', marks = '0.4,1.5,3'] = process.argv.slice(2);
const index = ROOMS.findIndex(r => r.id === id);
const moves = index < 0 ? [] : explore(ROOMS[index], { seconds: Number(seconds), noPress: false }).moves;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', e => console.log('页面错误', e.message));
page.on('console', m => m.type() === 'error' && console.log('控制台', m.text()));
await page.goto('http://127.0.0.1:4400/?app=jie-guang');
await page.waitForSelector('[data-testid=jg-start]');
await page.waitForTimeout(300);
if (index < 0) {
  await page.mouse.move(560, 700, { steps: 6 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/title.png` });
} else {
  const shots = marks.split(',').map(Number);
  // 直接按步推进同一份模拟，截图时刻不受机器快慢影响
  for (const [n, at] of shots.entries()) {
    await page.evaluate(([i, list, until]) => {
      const live = (window as any).__jieGuang;
      cancelAnimationFrame(live.frame);
      live.play(i); live.actCard = -1; live.emit();
      const real = live.tick; live.tick = () => {};
      let left = (until as number) * 120;
      const w = live.world;
      // 和自动玩家从同一个灯位起步，走法才对得上
      const h = w.hero;
      Object.assign(w.lamp, { x: h.x, y: h.y - 160 });
      for (const m of list as [number, any][]) {
        for (let k = 0; k < m[0] && left > 0; k++, left--) {
          live.stepFor(m[1]);
          if (k % 2) live.scene.react(w.events.splice(0), w), live.scene.draw(w, 1 / 60, { deadFor: 0, wonFor: 0, dawn: w.room.act === 5 ? 1 : 0 });
        }
      }
      live.tick = real;
    }, [index, moves.map(m => [m[0], toInput(m)]), at] as any);
    console.log(id, at, JSON.stringify(await page.evaluate(() => (window as any).__jieGuang.peek())));
    await page.waitForTimeout(60);
    if (process.env.CLEAN) await page.addStyleTag({ content: '.jg > div, .jg > p { display: none !important }' });
    await page.screenshot({ path: `${out}/${id}-${n}.png` });
  }
}
await browser.close();
