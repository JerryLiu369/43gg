/** View-only juice: debris, shockwaves, flashes and floating text. Never feeds back into the game. */
import { ENEMY_DEFS } from '../game/enemies.ts';
import type { GameEvent } from '../game/types.ts';
import { MATERIALS } from '../sim/materials.ts';
import { disc } from './sprites.ts';

interface Dot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  g: number;
  glow: boolean;
  size: number;
}

interface Ring {
  x: number;
  y: number;
  r: number;
  age: number;
  color: string;
}

export interface FloatText {
  x: number;
  y: number;
  s: string;
  c: string;
  big: boolean;
  age: number;
}

export interface Glare {
  x: number;
  y: number;
  r: number;
  power: number;
  color: [number, number, number];
}

const MAX_DOTS = 700;

export class Fx {
  dots: Dot[] = [];
  rings: Ring[] = [];
  glares: Glare[] = [];
  texts: FloatText[] = [];
  shake = 0;
  flash = 0;
  private seed = 1;

  rand(): number {
    this.seed = (this.seed * 48271) % 2147483647;
    return this.seed / 2147483647;
  }

  clear(): void {
    this.dots = [];
    this.rings = [];
    this.glares = [];
    this.texts = [];
    this.shake = 0;
    this.flash = 0;
  }

  burst(x: number, y: number, n: number, colors: ReadonlyArray<string>, speed: number, opts: { glow?: boolean; g?: number; life?: number; size?: number } = {}): void {
    for (let i = 0; i < n && this.dots.length < MAX_DOTS; i++) {
      const a = this.rand() * Math.PI * 2;
      const v = speed * (0.25 + this.rand() * 0.75);
      const life = (opts.life ?? 26) * (0.6 + this.rand() * 0.7);
      this.dots.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - speed * 0.25,
        life,
        max: life,
        color: colors[Math.floor(this.rand() * colors.length)]!,
        g: opts.g ?? 0.07,
        glow: opts.glow ?? false,
        size: opts.size ?? 1,
      });
    }
  }

  puff(x: number, y: number, vx: number, vy: number, color: string, life: number, glow: boolean, size = 1, g = 0): void {
    if (this.dots.length < MAX_DOTS) this.dots.push({ x, y, vx, vy, life, max: life, color, g, glow, size });
  }

  event(e: GameEvent): void {
    switch (e.t) {
      case 'boom':
        this.rings.push({ x: e.x, y: e.y, r: e.r * 1.35, age: 0, color: '#ffe7a8' });
        this.glares.push({ x: e.x, y: e.y, r: e.r * 7, power: 1.5, color: [1, 0.66, 0.3] });
        this.burst(e.x, e.y, Math.min(46, 8 + e.r * 2), ['#fff3b0', '#ffae2e', '#ff5a1c'], 1 + e.r * 0.17, { glow: true, life: 24 });
        this.burst(e.x, e.y, Math.min(24, e.r), ['#4c4658', '#6a6276'], 0.8 + e.r * 0.06, { g: -0.012, life: 46, size: 2 });
        this.flash = Math.max(this.flash, Math.min(0.2, e.r * 0.011));
        break;
      case 'kill': {
        const spill = ENEMY_DEFS[e.kind].spill[0];
        const tint = spill ? [...MATERIALS[spill]!.colors] : ['#c9a8ff', '#7e5fd0'];
        this.burst(e.x, e.y, 24, [...tint, '#ffffff'], 2.1, { glow: true, life: 24 });
        this.rings.push({ x: e.x, y: e.y, r: 11, age: 0, color: '#ffffff' });
        this.glares.push({ x: e.x, y: e.y, r: 40, power: 0.8, color: [1, 0.95, 0.8] });
        break;
      }
      case 'text':
        this.texts.push({ x: e.x, y: e.y, s: e.s, c: e.c, big: !!e.big, age: 0 });
        if (this.texts.length > 26) this.texts.shift();
        break;
      case 'shake':
        this.shake = Math.min(15, Math.max(this.shake, e.k));
        break;
      case 'discover':
        this.flash = Math.max(this.flash, 0.1);
        break;
      case 'spark':
        this.glares.push({ x: NaN, y: NaN, r: 46, power: 0.9, color: [1, 0.85, 0.5] });
        break;
      default:
        break;
    }
  }

  step(): void {
    for (let i = this.dots.length - 1; i >= 0; i--) {
      const d = this.dots[i]!;
      d.vy += d.g;
      d.vx *= 0.96;
      d.vy *= 0.97;
      d.x += d.vx;
      d.y += d.vy;
      if (--d.life <= 0) {
        this.dots[i] = this.dots[this.dots.length - 1]!;
        this.dots.pop();
      }
    }
    for (const r of this.rings) r.age++;
    this.rings = this.rings.filter((r) => r.age < 14);
    for (const g of this.glares) g.power *= 0.86;
    this.glares = this.glares.filter((g) => g.power > 0.06);
    for (const t of this.texts) t.age++;
    this.texts = this.texts.filter((t) => t.age < (t.big ? 130 : 46));
    this.shake *= 0.86;
    if (this.shake < 0.12) this.shake = 0;
    this.flash *= 0.82;
  }

  draw(solid: CanvasRenderingContext2D, glow: CanvasRenderingContext2D, ox: number, oy: number): void {
    for (const d of this.dots) {
      const ctx = d.glow ? glow : solid;
      ctx.globalAlpha = Math.min(1, (d.life / d.max) * 1.8);
      ctx.fillStyle = d.color;
      ctx.fillRect(Math.round(d.x - ox), Math.round(d.y - oy), d.size, d.size);
    }
    for (const r of this.rings) {
      const t = r.age / 14;
      const radius = r.r * (0.35 + 0.75 * Math.sqrt(t));
      glow.globalAlpha = (1 - t) * 0.9;
      if (r.age < 3) disc(glow, r.x - ox, r.y - oy, r.r * 0.55, '#fff6d4');
      glow.fillStyle = r.color;
      const n = Math.max(12, Math.round(radius * 5));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        glow.fillRect(Math.round(r.x - ox + Math.cos(a) * radius), Math.round(r.y - oy + Math.sin(a) * radius), 1, 1);
      }
    }
    solid.globalAlpha = 1;
    glow.globalAlpha = 1;
  }
}
