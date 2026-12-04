/** 渲染总控：单画布挂载、随楼层与电梯数重排布局、把引擎事件翻译成特效，并提供点击/拖拽命中。 */
import { PASSENGER_DEFS } from '../content.ts';
import { clamp, lerp } from '../core.ts';
import type { GameEvent, RunState } from '../types.ts';
import {
  CALM,
  COIN,
  DANGER,
  HEART,
  INK,
  WARN,
  paintBubble,
  paintCar,
  paintCables,
  paintFigure,
  paintFloorHighlight,
  paintFloors,
  paintPatience,
  paintRoof,
  paintShafts,
  paintShell,
  paintSky,
  paintSkyline,
  paintStreet,
} from './art.ts';
import { Fx } from './fx.ts';
import {
  carBox,
  floorBaseY,
  floorFromY,
  floorMidY,
  pointInBox,
  queueX,
  riderX,
  shaftLeft,
  computeLayout,
  type Layout,
} from './layout.ts';

export interface RenderOptions {
  /** 标题演示与正式对局用同一套绘制 */
  time: number;
  selectedCar: number;
  dragCar: number;
  dragFloor: number;
  hoverFloor: number;
  /** 带教局要强调的楼层，-1 表示没有 */
  focusFloor: number;
  /** 底部界面面板占掉的高度，竖屏带教时把楼体顶上去 */
  reserveBottom: number;
}

const BOARD_ANIM = 0.2;

export class Renderer {
  private readonly host: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private layout: Layout = computeLayout(960, 600, 6, 2);
  private dpr = 1;
  private scale = 1;
  private slow = 0.016;
  private reserveBottom = 0;
  readonly fx = new Fx();

  constructor(host: HTMLElement) {
    this.host = host;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'ddt-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(this.canvas);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('无法创建 2D 画布');
    this.ctx = ctx;
    this.resize(this.layout.floors, this.layout.cars);
  }

  get L(): Layout {
    return this.layout;
  }

  get element(): HTMLCanvasElement {
    return this.canvas;
  }

  resize(floors = this.layout.floors, cars = this.layout.cars): void {
    const w = Math.max(280, this.host.clientWidth || 960);
    const h = Math.max(320, this.host.clientHeight || 600);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.layout = computeLayout(w, h, floors, cars, this.reserveBottom);
    const { w: lw, h: lh } = this.layout;
    const pw = Math.max(1, Math.round(lw * this.dpr * this.scale));
    const ph = Math.max(1, Math.round(lh * this.dpr * this.scale));
    this.canvas.width = pw;
    this.canvas.height = ph;
    this.canvas.style.width = `${lw}px`;
    this.canvas.style.height = `${lh}px`;
  }

  /** 按帧耗时自动升降渲染分辨率：软件渲染环境也能保持可玩 */
  govern(real: number): void {
    if (real > 0.5) return;
    this.slow = this.slow * 0.9 + real * 0.1;
    if (this.slow > 0.03 && this.scale > 0.6) {
      this.scale = Math.max(0.6, this.scale - 0.1);
      this.slow = 0.016;
      this.resize(this.layout.floors, this.layout.cars);
    } else if (this.slow < 0.0135 && this.scale < 1) {
      this.scale = Math.min(1, this.scale + 0.05);
      this.slow = 0.016;
      this.resize(this.layout.floors, this.layout.cars);
    }
  }

  reset(): void {
    this.fx.reset();
  }

  /** 推进特效时钟：粒子、涟漪与浮动文字靠它老去，必须每帧调用 */
  update(dt: number): void {
    this.fx.update(dt);
  }

  dispose(): void {
    this.canvas.remove();
  }

  /* ---------- 命中 ---------- */

  /** 画布坐标 → 楼层；不在楼体里返回 -1 */
  floorAt(x: number, y: number): number {
    const L = this.layout;
    if (x < L.bx - 6 || x > L.bx + L.bw + 6) return -1;
    if (y < L.roofY - 6 || y > L.groundY + 6) return -1;
    return floorFromY(L, y);
  }

  /** 画布坐标 → 轿厢编号；没抓到返回 -1 */
  carAt(x: number, y: number, s: RunState): number {
    const L = this.layout;
    for (const car of s.cars) {
      const b = carBox(L, car.id, car.y);
      if (pointInBox(b, x, y, 10)) return car.id;
      const left = shaftLeft(L, car.id);
      const mid = b.y + b.h / 2;
      if (x >= left && x <= left + L.shaftW && Math.abs(y - mid) < L.floorH * 0.62) return car.id;
    }
    return -1;
  }

  /* ---------- 事件 → 特效 ---------- */

  handleEvents(events: ReadonlyArray<GameEvent>, s: RunState): void {
    const L = this.layout;
    for (const e of events) {
      switch (e.type) {
        case 'deliver': {
          const car = s.cars[e.car];
          const b = car ? carBox(L, car.id, car.y) : null;
          const x = b ? b.x + b.w / 2 : L.roomX + 20;
          const y = b ? b.y : floorMidY(L, e.floor);
          this.fx.coin(x, y + 6, e.tip / 6);
          this.fx.text(x, y - 8, `+${e.tip}`, '#b9770f', 16);
          if (e.combo >= 3) this.fx.text(x + 4, y - 28, `连击 ×${e.combo}`, COIN, 13);
          this.fx.ripple(x, y + (b ? b.h / 2 : 0), CALM, 24);
          break;
        }
        case 'storm': {
          const x = L.roomX + 22;
          const y = floorMidY(L, e.floor);
          const loss = PASSENGER_DEFS[e.kind].heartLoss;
          this.fx.puff(x, y, DANGER, 9);
          this.fx.text(x + 16, y - 16, `气走 −${loss}`, DANGER, 15);
          this.fx.shake(5 + loss * 2);
          this.fx.flash(DANGER, 0.2);
          break;
        }
        case 'doors': {
          const car = s.cars[e.car];
          if (!car || !e.open) break;
          const b = carBox(L, car.id, car.y);
          this.fx.ripple(b.x + b.w / 2, b.y + b.h / 2, '#ffffff', 22);
          break;
        }
        case 'board': {
          const car = s.cars[e.car];
          if (!car) break;
          const b = carBox(L, car.id, car.y);
          this.fx.puff(b.x + b.w / 2, b.y + b.h * 0.8, '#fff3c4', 4);
          break;
        }
        case 'reject': {
          const car = e.car >= 0 ? s.cars[e.car] : null;
          const b = car ? carBox(L, car.id, car.y) : null;
          const x = b ? b.x + b.w / 2 : L.roomX + L.roomW * 0.5;
          const y = b ? b.y - 10 : floorMidY(L, e.floor);
          const msg = e.reason === 'full' ? '全满' : e.reason === 'same' ? '已在此层' : '派不了';
          this.fx.text(x, y, msg, INK, 13);
          if (b) this.fx.shake(2.5);
          break;
        }
        case 'perfect': {
          this.fx.burst(L.w, L.h, 70);
          this.fx.text(L.w / 2, L.h * 0.36, `完美一天 +${e.bonus}`, '#b9770f', 22);
          break;
        }
        case 'heal':
          this.fx.text(L.w / 2, L.h * 0.42, '信誉 +1', HEART, 18);
          break;
        case 'upgrade':
          this.fx.burst(L.w, L.h, 30);
          break;
        case 'comboBreak':
          if (e.combo >= 5) this.fx.text(L.w / 2, L.top + 30, `连击 ${e.combo} 中断`, WARN, 14);
          break;
        default:
          break;
      }
    }
  }

  /* ---------- 绘制 ---------- */

  draw(s: RunState, o: RenderOptions): void {
    if (
      s.floors !== this.layout.floors ||
      s.cars.length !== this.layout.cars ||
      o.reserveBottom !== this.reserveBottom
    ) {
      this.reserveBottom = o.reserveBottom;
      this.resize(s.floors, s.cars.length);
    }
    const L = this.layout;
    const ctx = this.ctx;
    ctx.setTransform(this.dpr * this.scale, 0, 0, this.dpr * this.scale, 0, 0);
    const u = s.tutorial ? 0.16 : clamp(s.clock / Math.max(1, s.dayLen), 0, 1);
    this.fx.targetX = clamp(L.bx * 0.5, 30, 80);
    this.fx.targetY = L.top * 0.45;

    ctx.save();
    ctx.translate(this.fx.shakeX, this.fx.shakeY);
    paintSky(ctx, L, u, o.time);
    paintSkyline(ctx, L, u);
    paintStreet(ctx, L, u, o.time);
    paintRoof(ctx, L, u, o.time);
    paintShell(ctx, L, u);
    paintFloors(ctx, L, u, o.time);
    paintShafts(ctx, L, u);

    if (o.focusFloor >= 0 && o.focusFloor < L.floors) {
      const pulse = 0.2 + 0.12 * Math.sin(o.time * 4);
      paintFloorHighlight(ctx, L, o.focusFloor, COIN, pulse);
    }
    if (o.hoverFloor >= 0 && o.hoverFloor < L.floors) {
      paintFloorHighlight(ctx, L, o.hoverFloor, '#ffffff', 0.16);
    }
    if (o.dragCar >= 0 && o.dragFloor >= 0 && o.dragFloor < L.floors) {
      paintFloorHighlight(ctx, L, o.dragFloor, COIN, 0.34);
    }

    for (const car of s.cars) paintCables(ctx, L, car, u);
    for (const car of s.cars) {
      paintCar(ctx, L, s, car, {
        selected: car.id === o.selectedCar,
        dragging: car.id === o.dragCar,
        ghost: false,
        time: o.time,
        u,
      });
    }
    this.paintPassengers(ctx, L, s, o.time);
    this.fx.draw(ctx, L.w, L.h);
    ctx.restore();
  }

  private paintPassengers(ctx: CanvasRenderingContext2D, L: Layout, s: RunState, time: number): void {
    const counts = new Array<number>(L.floors).fill(0);
    const slots = new Map<number, number>();
    for (const p of s.passengers) {
      if (p.state !== 'waiting' && p.state !== 'boarding') continue;
      slots.set(p.id, counts[p.from]++);
    }
    const baseOf = (floor: number) => floorBaseY(L, floor) - Math.max(2, L.floorH * 0.06);

    for (const p of s.passengers) {
      if (p.state === 'waiting') {
        const x = queueX(L, slots.get(p.id) ?? 0);
        const base = baseOf(p.from);
        const remain = 1 - p.waited / Math.max(0.001, p.patience);
        paintFigure(ctx, x, base, L.unit, p, time, { angry: remain < 0.2 ? 1 : 0 });
        paintPatience(ctx, x, base - 53 * L.unit, L.unit, remain, time);
        paintBubble(ctx, x + 13 * L.unit, base - 35 * L.unit, L.unit, p.to, p.from, remain < 0.28);
      } else if (p.state === 'boarding') {
        const car = s.cars[p.car];
        const from = queueX(L, slots.get(p.id) ?? 0);
        const to = car ? riderX(L, car.id, car.y, Math.max(0, car.riders.indexOf(p.id))) : from;
        const k = clamp(p.t / BOARD_ANIM, 0, 1);
        paintFigure(ctx, lerp(from, to, k), baseOf(p.from), L.unit, p, time, {
          walk: time * 22,
          flip: true,
        });
      } else if (p.state === 'alighting') {
        const car = s.cars[p.car];
        const from = car ? riderX(L, car.id, car.y, Math.max(0, car.riders.indexOf(p.id))) : L.roomX;
        const k = clamp(p.t / BOARD_ANIM, 0, 1);
        paintFigure(ctx, from + 34 * L.unit * k, baseOf(p.to), L.unit, p, time, {
          walk: time * 22,
          alpha: 1 - k * 0.85,
        });
      }
    }
  }
}
