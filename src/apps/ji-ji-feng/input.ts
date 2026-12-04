/** 键盘、触屏与鼠标统一成「带曲谱时刻的按下 / 松开 / 叫好」。 */

import type { Lane } from './types.ts';

export const KEY_LANES: Readonly<Record<string, Lane>> = {
  KeyD: 0,
  KeyF: 1,
  KeyJ: 2,
  KeyK: 3,
  Digit1: 0,
  Digit2: 1,
  Digit3: 2,
  Digit4: 3,
};

export interface Press {
  lane: Lane;
  t: number;
}

export class InputHub {
  private downs: Press[] = [];
  private ups: Press[] = [];
  private burst = false;

  press(lane: Lane, t: number): void {
    this.downs.push({ lane, t });
  }

  release(lane: Lane, t: number): void {
    this.ups.push({ lane, t });
  }

  wantBurst(): void {
    this.burst = true;
  }

  /** 取走这一帧攒下的输入 */
  drain(): { downs: Press[]; ups: Press[]; burst: boolean } {
    const out = { downs: this.downs, ups: this.ups, burst: this.burst };
    this.downs = [];
    this.ups = [];
    this.burst = false;
    return out;
  }

  clear(): void {
    this.downs = [];
    this.ups = [];
    this.burst = false;
  }
}
