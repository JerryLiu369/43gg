// 把走法变成真实的键盘和鼠标事件。虚拟时钟每次推 50 毫秒，正好是游戏的六步。
import type { Page } from '@playwright/test';
import type { Move } from './explorer.ts';

const KEYS: [number, string][] = [[1, 'a'], [2, 'd'], [4, 's'], [8, 'Space']];
export const BAR = 44;
export const toClient = (x: number, y: number): [number, number] => [x * 0.9, BAR + 0.5 + y * 0.9];

export type Peek = { mode: string; room: string; x: number; y: number; vy: number; on: number; status: string; t: number; lampX: number; lampY: number; cause: string; falls: number; chaseLine: number };
export const peek = (page: Page) => page.evaluate(() => (window as unknown as { __jieGuang: { peek(): unknown } }).__jieGuang.peek()) as Promise<Peek>;

export class Hands {
  private held = 0;
  private page: Page;
  constructor(page: Page) { this.page = page; }

  async set(keys: number, x: number, y: number) {
    const { page } = this;
    await page.mouse.move(...toClient(x, y));
    const changed = keys ^ this.held;
    for (const [bit, key] of KEYS) if (changed & bit) await (keys & bit ? page.keyboard.down(key) : page.keyboard.up(key));
    if (changed & 16) await (keys & 16 ? page.mouse.down() : page.mouse.up());
    this.held = keys;
  }

  async wait(steps: number) {
    for (let i = 0; i < steps; i += 6) await this.page.clock.fastForward(50);
  }

  async run(moves: Move[], each?: (done: number) => Promise<void>) {
    let done = 0;
    for (const [steps, keys, x, y] of moves) {
      await this.set(keys, x, y);
      await this.wait(steps);
      done += steps;
      await each?.(done);
    }
  }
}
