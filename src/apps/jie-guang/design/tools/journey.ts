// 用法：node design/tools/journey.ts。从空存档开始，用真实键鼠把每一场依次演完，直到结局。
// 需要 4400 端口的开发服务器。为了快，大多数帧不绘制，规则和输入都不变。
import { chromium } from '@playwright/test';
import { ROOMS } from '../../rooms.ts';
import { Hands, peek, toClient } from '../../tests/drive.ts';
import { REST, type Move } from '../../tests/explorer.ts';
import routes from '../../tests/routes.json' with { type: 'json' };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors: string[] = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => m.type() === 'error' && errors.push(m.text()));
const start = Date.now();
await page.clock.install({ time: start - 60_000 });
await page.goto('http://127.0.0.1:4400/?app=jie-guang');
await page.getByTestId('jg-start').waitFor();
await page.clock.pauseAt(start);
await page.evaluate(() => { const s = (window as any).__jieGuang.scene, draw = s.draw.bind(s); let n = 0; s.draw = (...a: any[]) => { if (n++ % 40 === 0) draw(...a); }; });
const hands = new Hands(page);
await page.getByTestId('jg-start').focus();
await page.mouse.move(...toClient(REST.x, REST.y));
await page.keyboard.press('Enter');
let total = 0;
for (const room of ROOMS) {
  const now = await peek(page);
  if (now.room !== room.id) throw new Error(`应到 ${room.id}，实际 ${now.room}`);
  await hands.run(routes.find(r => r.id === room.id && r.mark === -1)!.moves as Move[]);
  const end = await peek(page);
  if (end.status !== 'won') throw new Error(`${room.id} 没过：${JSON.stringify(end)}`);
  total += end.t;
  await hands.set(0, REST.x, REST.y);
  for (let i = 0; i < 40 && (await peek(page)).status === 'won' && (await peek(page)).mode === 'play'; i++) await hands.wait(6);
}
await page.getByTestId('jg-end').waitFor();
console.log(`27 场全部用真实键鼠演完，合计 ${total.toFixed(1)} 秒，散架 ${(await peek(page)).falls} 次，错误 ${errors.length}`, errors);
console.log(await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('43gg.jie_guang.save.v1')!); return { finished: s.finished, reached: s.reached, best: Object.keys(s.best).length }; }));
await browser.close();
