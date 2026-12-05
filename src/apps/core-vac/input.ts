/** Turns keyboard, mouse and thumbs into one InputFrame per tick. */
import type { Game } from './game/engine.ts';
import { centerX, centerY, lineOfSight } from './game/physics.ts';
import { idleInput } from './game/types.ts';
import type { InputFrame } from './game/types.ts';
import { KIND, KIND_LIQUID, KIND_POWDER } from './sim/materials.ts';

export interface PadState {
  active: boolean;
  /** Drag from where the thumb landed, in CSS pixels. */
  dx: number;
  dy: number;
}

export const DRAG_DEADZONE = 14;

export class InputController {
  private keys = new Set<string>();
  private mouse = { x: 0, y: 0, left: false, right: false, seen: false };
  private usingMouse = false;
  private pendingSlot = -1;
  private pendingCycle = 0;
  private sparkQueued = false;
  readonly stick = { x: 0, y: 0 };
  readonly suckPad: PadState = { active: false, dx: 0, dy: 0 };
  readonly sprayPad: PadState = { active: false, dx: 0, dy: 0 };
  sparkPad = false;
  private aim = { x: 1, y: 0 };
  capturing = false;
  /** Called for keys that act on the shell rather than the janitor. */
  onCommand: ((c: 'pause' | 'mute') => void) | null = null;
  private detachers: Array<() => void> = [];

  attach(surface: HTMLElement): void {
    const on = <K extends keyof WindowEventMap>(target: Window | HTMLElement, type: K, fn: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      target.addEventListener(type, fn as EventListener, opts);
      this.detachers.push(() => target.removeEventListener(type, fn as EventListener, opts));
    };
    on(window, 'keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      const k = e.code;
      if (k === 'Escape' || k === 'KeyP') {
        if (!e.repeat) this.onCommand?.('pause');
        return;
      }
      if (k === 'KeyM') {
        if (!e.repeat) this.onCommand?.('mute');
        return;
      }
      // Only while playing: menus still need Space and the arrows.
      if (this.capturing && (k.startsWith('Arrow') || k === 'Space')) e.preventDefault();
      if (!e.repeat) {
        if (k === 'KeyQ') this.pendingCycle = 1;
        if (k.startsWith('Digit')) {
          const n = Number(k.slice(5));
          if (n >= 1 && n <= 4) this.pendingSlot = n - 1;
        }
        if (k === 'KeyF' || k === 'KeyE') this.sparkQueued = true;
        if (k === 'KeyJ' || k === 'KeyK') this.usingMouse = false;
      }
      this.keys.add(k);
    });
    on(window, 'keyup', (e) => this.keys.delete(e.code));
    on(window, 'blur', () => this.release());
    const hidden = () => {
      if (document.hidden) this.release();
    };
    document.addEventListener('visibilitychange', hidden);
    this.detachers.push(() => document.removeEventListener('visibilitychange', hidden));

    const place = (e: PointerEvent) => {
      const r = surface.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
      this.mouse.seen = true;
    };
    on(surface, 'pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      place(e);
      this.usingMouse = true;
    });
    on(surface, 'pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      place(e);
      this.usingMouse = true;
      if (e.button === 0) this.mouse.left = true;
      else if (e.button === 2) this.mouse.right = true;
      else if (e.button === 1) {
        this.sparkQueued = true;
        e.preventDefault();
      }
    });
    on(window, 'pointerup', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (e.button === 0) this.mouse.left = false;
      else if (e.button === 2) this.mouse.right = false;
    });
    on(surface, 'contextmenu', (e) => e.preventDefault());
    on(surface, 'wheel', (e) => {
      e.preventDefault();
      if (Math.abs(e.deltaY) > 4) this.pendingCycle = e.deltaY > 0 ? 1 : -1;
    }, { passive: false });
  }

  detach(): void {
    for (const d of this.detachers) d();
    this.detachers = [];
    this.release();
  }

  release(): void {
    this.keys.clear();
    this.mouse.left = this.mouse.right = false;
    this.stick.x = this.stick.y = 0;
    this.suckPad.active = this.sprayPad.active = false;
    this.sparkPad = false;
    this.sparkQueued = false;
    this.pendingSlot = -1;
    this.pendingCycle = 0;
  }

  selectSlot(n: number): void {
    this.pendingSlot = n;
  }

  spark(): void {
    this.sparkQueued = true;
  }

  cursor(): { x: number; y: number } | null {
    return this.usingMouse && this.mouse.seen ? { x: this.mouse.x, y: this.mouse.y } : null;
  }

  /** Auto-aim for a thumb that pressed without dragging. */
  private assist(g: Game, kind: 'spray' | 'suck'): { x: number; y: number } | null {
    const p = g.player;
    const px = centerX(p);
    const py = centerY(p) - 1;
    let best: { x: number; y: number } | null = null;
    let score = Infinity;
    const consider = (x: number, y: number, penalty = 0) => {
      const d = Math.hypot(x - px, y - py) + penalty;
      if (d < score) {
        score = d;
        best = { x: x - px, y: y - py };
      }
    };
    if (kind === 'spray') {
      for (const e of g.enemies) {
        const x = centerX(e);
        const y = centerY(e);
        if (Math.hypot(x - px, y - py) < 115 && lineOfSight(g.world, px, py, x, y)) consider(x, y);
      }
      const b = g.boss;
      if (b && !b.dead && Math.hypot(b.x - px, b.y - py) < 180) consider(b.x, b.y, -30);
      if (best) {
        // Lob a little high to make up for gravity.
        const t = best as { x: number; y: number };
        return { x: t.x, y: t.y - (t.x * t.x + t.y * t.y) * 0.0036 };
      }
      return null;
    }
    // Suction prefers what flies at us, then loot, unless the stick says where to dig.
    if (Math.hypot(this.stick.x, this.stick.y) > 0.35) return { x: this.stick.x, y: this.stick.y };
    for (const b of g.bombs) if (Math.hypot(b.x - px, b.y - py) < 55) consider(b.x, b.y, -40);
    for (const k of g.pickups) if (Math.hypot(k.x - px, k.y - py) < 70) consider(k.x, k.y);
    if (!best) {
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        for (let d = 5; d < 34; d += 2) {
          const m = g.world.get(Math.floor(px + Math.cos(a) * d), Math.floor(py + Math.sin(a) * d));
          const k = KIND[m];
          if (k === KIND_LIQUID || k === KIND_POWDER) {
            consider(px + Math.cos(a) * d, py + Math.sin(a) * d);
            break;
          }
          if (m !== 0) break;
        }
      }
    }
    return best;
  }

  frame(g: Game, screenToWorld: (x: number, y: number) => { x: number; y: number }): InputFrame {
    const out = idleInput();
    const k = this.keys;
    const left = k.has('KeyA') || k.has('ArrowLeft');
    const right = k.has('KeyD') || k.has('ArrowRight');
    out.moveX = (right ? 1 : 0) - (left ? 1 : 0);
    out.jet = k.has('KeyW') || k.has('ArrowUp') || k.has('Space');
    if (Math.abs(this.stick.x) > 0.22) out.moveX = Math.max(-1, Math.min(1, this.stick.x * 1.5));
    if (this.stick.y < -0.48) out.jet = true;

    const p = g.player;
    const pads = this.sprayPad.active || this.suckPad.active;
    out.spray = this.mouse.left || k.has('KeyJ') || this.sprayPad.active;
    out.suck = this.mouse.right || k.has('KeyK') || this.suckPad.active;

    if (pads) {
      const pad = this.sprayPad.active ? this.sprayPad : this.suckPad;
      if (Math.hypot(pad.dx, pad.dy) > DRAG_DEADZONE) {
        this.aim = { x: pad.dx, y: pad.dy };
      } else {
        const auto = this.assist(g, this.sprayPad.active ? 'spray' : 'suck');
        if (auto) this.aim = auto;
        else if (Math.hypot(this.stick.x, this.stick.y) > 0.3) this.aim = { x: this.stick.x, y: this.stick.y };
      }
    } else if (this.usingMouse && this.mouse.seen) {
      const w = screenToWorld(this.mouse.x, this.mouse.y);
      this.aim = { x: w.x - centerX(p), y: w.y - (centerY(p) - 1) };
    } else if (k.has('KeyJ') || k.has('KeyK') || this.sparkQueued) {
      // Keyboard only: aim with the direction keys, including S for downward.
      const up = k.has('KeyW') || k.has('ArrowUp');
      const down = k.has('KeyS') || k.has('ArrowDown');
      const ax = (right ? 1 : 0) - (left ? 1 : 0);
      const ay = (down ? 1 : 0) - (up ? 1 : 0);
      this.aim = ax || ay ? { x: ax, y: ay } : { x: p.facing, y: 0 };
    } else if (Math.abs(out.moveX) > 0.2) {
      this.aim = { x: Math.sign(out.moveX), y: this.stick.y * 0.6 };
    }
    out.aimX = this.aim.x;
    out.aimY = this.aim.y;
    out.spark = this.sparkQueued || this.sparkPad;
    out.slot = this.pendingSlot;
    out.cycle = this.pendingCycle;
    this.pendingSlot = -1;
    this.pendingCycle = 0;
    this.sparkQueued = false;
    return out;
  }
}
