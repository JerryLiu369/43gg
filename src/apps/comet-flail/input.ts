/** Merges keyboard, mouse, touch and gamepad into one InputFrame per simulation step. */
import { emptyInput } from './engine.ts';
import { isTargetable } from './core.ts';
import type { InputFrame, RunState } from './types.ts';

export type WhirlSource = 'mouse' | 'key' | 'touch' | 'pad';

export class InputHub {
  readonly keys = new Set<string>();
  private readonly holds = new Set<WhirlSource>();
  private whirlPress = false;
  private dashPress = false;
  private ultPress = false;
  /** Pointer position relative to the stage, CSS pixels */
  mouse: { x: number; y: number } | null = null;
  stickX = 0;
  stickY = 0;
  /** Direction dragged on the touch whirl button; zero means auto-aim */
  touchAimX = 0;
  touchAimY = 0;
  usingTouch = false;
  private pad = { x: 0, y: 0, ax: 0, ay: 0, buttons: [] as boolean[] };
  private lastAim = { x: 200, y: 0 };

  holdWhirl(source: WhirlSource): void {
    if (!this.holds.has(source)) {
      this.holds.add(source);
      this.whirlPress = true;
    }
  }

  releaseWhirl(source: WhirlSource): void {
    this.holds.delete(source);
  }

  dash(): void {
    this.dashPress = true;
  }

  ult(): void {
    this.ultPress = true;
  }

  releaseAll(): void {
    this.keys.clear();
    this.holds.clear();
    this.whirlPress = false;
    this.dashPress = false;
    this.ultPress = false;
    this.stickX = 0;
    this.stickY = 0;
    this.touchAimX = 0;
    this.touchAimY = 0;
  }

  /** Polls the first connected gamepad. Returns true when its start button was newly pressed. */
  pollPad(): boolean {
    const list = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = Array.from(list).find((p): p is Gamepad => !!p);
    if (!gp) {
      this.holds.delete('pad');
      this.pad = { x: 0, y: 0, ax: 0, ay: 0, buttons: [] };
      return false;
    }
    const dz = (v: number) => (Math.abs(v) > 0.2 ? v : 0);
    const buttons = gp.buttons.map((b) => b.pressed);
    const edge = (i: number) => buttons[i] && !this.pad.buttons[i];
    if (buttons[7] || buttons[2]) this.holdWhirl('pad');
    else this.holds.delete('pad');
    if (edge(0) || edge(6)) this.dashPress = true;
    if (edge(3) || edge(5)) this.ultPress = true;
    const start = edge(9);
    this.pad = { x: dz(gp.axes[0] ?? 0), y: dz(gp.axes[1] ?? 0), ax: dz(gp.axes[2] ?? 0), ay: dz(gp.axes[3] ?? 0), buttons };
    return !!start;
  }

  private autoAim(s: RunState): { x: number; y: number } {
    let best: { x: number; y: number } | null = null;
    let bestD = 620;
    for (const e of s.enemies) {
      if (!isTargetable(e)) continue;
      const d = Math.hypot(e.x - s.hero.x, e.y - s.hero.y) - e.r;
      if (d < bestD) {
        bestD = d;
        best = { x: e.x, y: e.y };
      }
    }
    return best ?? { x: s.hero.x + s.hero.facing * 200, y: s.hero.y };
  }

  /** Builds the frame for one step; press edges are delivered exactly once */
  frame(s: RunState, toWorld: (x: number, y: number) => { x: number; y: number }): InputFrame {
    const input = emptyInput();
    const k = this.keys;
    let mx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let my = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
    mx += this.stickX + this.pad.x;
    my += this.stickY + this.pad.y;
    input.moveX = Math.max(-1, Math.min(1, mx));
    input.moveY = Math.max(-1, Math.min(1, my));

    let aim: { x: number; y: number };
    if (this.pad.ax || this.pad.ay) aim = { x: s.hero.x + this.pad.ax * 240, y: s.hero.y + this.pad.ay * 240 };
    else if (this.usingTouch) {
      if (this.touchAimX || this.touchAimY) aim = { x: s.hero.x + this.touchAimX * 240, y: s.hero.y + this.touchAimY * 240 };
      else aim = this.autoAim(s);
      // Lifting the thumb must keep the direction that was being dragged for the release itself.
      if (!this.holds.has('touch') && s.star.mode === 'whirl') aim = this.lastAim;
    } else if (this.mouse) aim = toWorld(this.mouse.x, this.mouse.y);
    else aim = this.autoAim(s);
    this.lastAim = aim;
    input.aimX = aim.x;
    input.aimY = aim.y;

    input.whirlHeld = this.holds.size > 0;
    input.whirlPress = this.whirlPress;
    input.dashPress = this.dashPress;
    input.ultPress = this.ultPress;
    this.whirlPress = false;
    this.dashPress = false;
    this.ultPress = false;
    return input;
  }
}
