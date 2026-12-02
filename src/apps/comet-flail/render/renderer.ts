/** Composes the scene: sky, terrace, depth-sorted actors, lighting, telegraphs, the star and post. */
import { ARENA_R, ENCOUNTERS } from '../content.ts';
import { diff, isBoss, isTargetable } from '../core.ts';
import { TAU, clamp, damp, easeOut, hash, lerp } from '../mathx.ts';
import { HEAT_WARM, aimAngle, chainLength, inSweetArc, starRadius, twinPosition } from '../star.ts';
import type { Enemy, GameEvent, RunState } from '../types.ts';
import { drawBoss } from './bossArt.ts';
import { TILT, drawGlow, makeCanvas, oval, type Ctx, type Glow, type GlowColor, type Rim } from './draw.ts';
import { FOE_DEBRIS, FOE_HEIGHT, drawFoe, viewOf, type FoeView } from './foes.ts';
import { Effects } from './fx.ts';
import { createHeroRig, drawChain, drawHero, drawStar, drawTrail, heroPose, starColor, type TrailPoint } from './hero.ts';
import { PostPass, type Shock } from './post.ts';
import { buildFloor, drawClouds, drawFloor, drawGate, drawPost, drawSky, lanternPosts } from './stage.ts';

export interface RenderView {
  mode: 'title' | 'play';
  aimX: number;
  aimY: number;
}

/** Art is drawn slightly larger than its collision circle so details stay readable */
const ACTOR_SCALE = 1.18;

interface LiveShock {
  x: number;
  y: number;
  t: number;
  power: number;
}

interface Item {
  y: number;
  draw: () => void;
}

export class Renderer {
  private readonly display: HTMLCanvasElement;
  private readonly scene: HTMLCanvasElement;
  private readonly ctx: Ctx;
  private readonly post: PostPass | null;
  private readonly light = makeCanvas(2, 2);
  private readonly flashPad = makeCanvas(420, 420);
  private readonly floor: HTMLCanvasElement;
  private readonly decals = makeCanvas(ARENA_R * 2, ARENA_R * 2);
  private readonly fx = new Effects();
  private rig = createHeroRig();
  private trail: TrailPoint[] = [];
  private twinTrail: TrailPoint[] = [];
  private shocks: LiveShock[] = [];
  private glows: Glow[] = [];
  private trauma = 0;
  private fringe = 0;
  private hurt = 0;
  private time = 0;
  private ghostT = 0;
  private width = 1;
  private height = 1;
  private dpr = 1;
  private camX = 0;
  private camY = 0;
  private zoom = 1;
  private offsetX = 0;
  private offsetY = 0;
  private camReady = false;
  private eclipse = 0;
  private dark = 0;
  private dawn = 0;
  private quality = 1;
  private frameAvg = 1 / 60;
  private slowFor = 0;
  /** Multiplier on camera shake, lowered for players who prefer reduced motion */
  shakeScale = 1;

  constructor(private readonly host: HTMLElement) {
    this.display = document.createElement('canvas');
    this.display.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    this.display.setAttribute('aria-hidden', 'true');
    host.appendChild(this.display);
    this.post = PostPass.create(this.display);
    this.scene = this.post ? document.createElement('canvas') : this.display;
    this.ctx = this.scene.getContext('2d', { alpha: false })!;
    this.floor = buildFloor();
    this.resize();
  }

  resize(): void {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const budget = 2_600_000;
    if (w * h * dpr * dpr > budget) dpr = Math.max(1, Math.sqrt(budget / (w * h)));
    dpr = Math.max(0.6, dpr * this.quality);
    this.dpr = dpr;
    this.width = w;
    this.height = h;
    this.display.width = this.scene.width = Math.round(w * dpr);
    this.display.height = this.scene.height = Math.round(h * dpr);
    this.light.width = Math.ceil(this.scene.width / 4);
    this.light.height = Math.ceil(this.scene.height / 4);
    this.camReady = false;
  }

  /** Trades resolution for frame rate on devices that cannot keep up */
  govern(realDt: number): void {
    this.frameAvg += (realDt - this.frameAvg) * 0.05;
    this.slowFor = this.frameAvg > 1 / 42 ? this.slowFor + realDt : 0;
    if (this.slowFor > 3 && this.quality > 0.56) {
      this.quality *= 0.75;
      this.slowFor = 0;
      this.frameAvg = 1 / 60;
      const ready = this.camReady;
      const zoom = this.zoom / this.dpr;
      this.resize();
      this.zoom = zoom * this.dpr;
      this.camReady = ready;
    }
  }

  reset(): void {
    this.fx.clear();
    this.trail = [];
    this.twinTrail = [];
    this.shocks = [];
    this.trauma = 0;
    this.fringe = 0;
    this.hurt = 0;
    this.dawn = 0;
    this.rig = createHeroRig();
    this.camReady = false;
    this.clearDecals();
  }

  dispose(): void {
    this.post?.dispose();
    this.display.remove();
    this.fx.clear();
  }

  /** Client (CSS pixel, host relative) position to a point on the ground plane */
  screenToWorld(px: number, py: number, lift = 22): { x: number; y: number } {
    const x = (px * this.dpr - this.offsetX) / this.zoom;
    const y = (py * this.dpr - this.offsetY) / this.zoom;
    return { x, y: (y + lift) / TILT };
  }

  private clearDecals(): void {
    this.decals.getContext('2d')!.clearRect(0, 0, this.decals.width, this.decals.height);
  }

  private scorch(x: number, y: number, r: number, cracks: boolean): void {
    const g = this.decals.getContext('2d')!;
    const cx = x + ARENA_R;
    const cy = y + ARENA_R;
    g.save();
    g.beginPath();
    g.arc(ARENA_R, ARENA_R, ARENA_R - 4, 0, TAU);
    g.clip();
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0, 'rgba(14,8,26,0.55)');
    grad.addColorStop(0.6, 'rgba(20,10,30,0.22)');
    grad.addColorStop(1, 'rgba(20,10,30,0)');
    g.fillStyle = grad;
    g.fillRect(cx - r, cy - r, r * 2, r * 2);
    if (cracks) {
      g.strokeStyle = 'rgba(16,8,30,0.6)';
      for (let i = 0; i < 9; i += 1) {
        let a = (i / 9) * TAU + Math.random() * 0.4;
        let px = cx;
        let py = cy;
        g.lineWidth = 2.6;
        g.beginPath();
        g.moveTo(px, py);
        for (let k = 0; k < 4; k += 1) {
          a += (Math.random() - 0.5) * 0.9;
          px += Math.cos(a) * r * 0.24;
          py += Math.sin(a) * r * 0.24;
          g.lineTo(px, py);
        }
        g.stroke();
      }
    }
    g.restore();
  }

  private shock(x: number, y: number, power: number): void {
    this.shocks.push({ x, y, t: 0, power });
    if (this.shocks.length > 4) this.shocks.shift();
  }

  private shake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  consume(s: RunState, events: ReadonlyArray<GameEvent>): void {
    const fx = this.fx;
    const color = starColor(s.star.heat);
    const trailHex = `rgb(${color.trail})`;
    for (const e of events) {
      switch (e.type) {
        case 'hit': {
          const n = Math.hypot(e.dx, e.dy) || 1;
          const strong = e.power >= 26;
          fx.sparks(e.x, e.y, 26, strong ? 12 : 4, strong ? 420 : 220, trailHex, e.dx / n, e.dy / n);
          if (strong) {
            fx.slash(e.x, e.y, e.dx, e.dy, Math.min(52, 18 + e.power * 0.34), '#ffe7bd');
            fx.flash(e.x, e.y, 24 + Math.min(40, e.power * 0.24), color.glow, 0.12);
            this.shake(Math.min(0.26, e.power / 420));
          }
          if (e.power >= 8) fx.text(e.x, e.y, FOE_HEIGHT[e.kind] * 0.9, String(Math.round(e.power)), e.power >= 55 ? '#ffd45e' : '#f6efff', e.power >= 55 ? 25 : 16);
          break;
        }
        case 'kill': {
          const n = Math.hypot(e.dx, e.dy) || 1;
          fx.chunks(e.x, e.y, FOE_DEBRIS[e.kind], e.kind === 'brute' ? 26 : 11, (e.dx / n) * 260, (e.dy / n) * 260);
          fx.smoke(e.x, e.y, 5, 14);
          fx.embers(e.x, e.y, 26, 9, 'violet', 190);
          fx.flash(e.x, e.y, 56, 'violet', 0.22);
          this.shake(e.kind === 'brute' ? 0.4 : 0.07);
          if (e.kind === 'brute') this.shock(e.x, e.y, 0.8);
          break;
        }
        case 'bowl':
          fx.sparks(e.x, e.y, 22, 6, 260, '#d9c6ff');
          this.shake(0.04);
          break;
        case 'block':
          fx.sparks(e.x, e.y, 34, 16, 380, '#ffe3a0');
          fx.ring(e.x, e.y, 36, '#ffe3a0', 0.25, 3);
          fx.text(e.x, e.y, 78, '格挡', '#ffe3a0', 18);
          this.shake(0.12);
          break;
        case 'throw':
          fx.ring(s.hero.x, s.hero.y, e.perfect ? 110 : 60, trailHex, 0.3, e.perfect ? 7 : 3);
          if (e.perfect) {
            fx.flash(e.x, e.y, 62, 'cyan', 0.18);
            fx.sparks(e.x, e.y, 26, 18, 520, '#fff5da', s.star.vx, s.star.vy);
            fx.text(s.hero.x, s.hero.y, 96, '顺势', '#ffe08a', 22);
            this.shock(e.x, e.y, 0.55);
            this.fringe = Math.max(this.fringe, 0.55);
            this.shake(0.18);
          }
          break;
        case 'catch':
          if (e.good) {
            fx.ring(e.x, e.y, 78, '#ffe9a8', 0.34, 6);
            fx.flash(e.x, e.y, 76, 'gold', 0.24);
            fx.sparks(e.x, e.y, 30, 16, 340, '#ffe9a8');
            fx.text(e.x, e.y, 96, '接星', '#9ff0ff', 22);
            this.shock(e.x, e.y, 0.32);
          } else fx.sparks(e.x, e.y, 30, 4, 140, '#e8c27a');
          break;
        case 'tier':
          fx.ring(e.x, e.y, 30 + e.tier * 14, trailHex, 0.28, 4);
          fx.flash(e.x, e.y, 60 + e.tier * 28, color.glow, 0.22);
          break;
        case 'dash':
          fx.smoke(e.x, e.y, 7, 11, '150,130,200');
          break;
        case 'wall':
          fx.sparks(e.x, e.y, 20, Math.min(26, Math.round(e.power / 55)), 340, '#ffd79a');
          fx.ring(e.x, e.y, 60, '#ffd79a', 0.3, 3);
          this.shake(Math.min(0.5, e.power / 3200));
          if (e.power > 900) {
            this.scorch(e.x * 0.97, e.y * 0.97, 70, true);
            this.shock(e.x, e.y, 0.7);
          }
          break;
        case 'hurt':
          fx.sparks(e.x, e.y, 34, 16, 360, '#ff6a55');
          fx.text(e.x, e.y, 90, `-${e.dmg}`, '#ff7a68', 24);
          this.hurt = 1;
          this.fringe = 1;
          this.shake(0.5);
          break;
        case 'shieldBreak':
          fx.chunks(e.x, e.y, ['#f2d283', '#a8762f', '#fff3cc'], 18, 0, 0);
          fx.ring(e.x, e.y, 70, '#ffe3a0', 0.35, 5);
          this.shake(0.25);
          break;
        case 'slamStart':
          fx.ring(e.x, e.y, 90, '#bff4ff', 0.4, 4);
          fx.flash(e.x, e.y, 180, 'cyan', 0.5);
          break;
        case 'slam':
          fx.flash(e.x, e.y, 420, 'white', 0.45);
          fx.ring(e.x, e.y, e.r * 1.25, '#dff8ff', 0.55, 16);
          fx.ring(e.x, e.y, e.r * 0.82, '#ffb35c', 0.42, 10);
          fx.sparks(e.x, e.y, 6, 60, 760, '#ffe6b0');
          fx.chunks(e.x, e.y, ['#8b86ad', '#5d5781', '#ffb35c'], 34, 0, 0);
          fx.smoke(e.x, e.y, 20, 34, '130,112,176');
          this.scorch(e.x, e.y, e.r * 0.85, true);
          this.shock(e.x, e.y, 1.7);
          this.fringe = 1;
          this.shake(0.95);
          break;
        case 'explode':
          fx.flash(e.x, e.y, 250, 'orange', 0.36);
          fx.ring(e.x, e.y, e.r, '#ffb45a', 0.4, 10);
          fx.sparks(e.x, e.y, 24, 30, 520, '#ffc46a');
          fx.embers(e.x, e.y, 24, 18, 'orange', 280);
          fx.smoke(e.x, e.y, 12, 22, '80,44,62');
          this.scorch(e.x, e.y, 74, false);
          this.shock(e.x, e.y, 0.8);
          this.shake(0.36);
          break;
        case 'stomp':
          fx.smoke(e.x, e.y, 14, 24, '130,116,170');
          fx.chunks(e.x, e.y, ['#8b86ad', '#5d5781'], 14, 0, 0);
          fx.ring(e.x, e.y, e.r, '#cbbcff', 0.35, 7);
          this.scorch(e.x, e.y, e.r * 0.7, true);
          this.shock(e.x, e.y, 0.75);
          this.shake(0.42);
          break;
        case 'crack':
          fx.chunks(e.x, e.y, ['#a3bbae', '#5d7470', '#8dffd8'], 30, 0, 0);
          fx.flash(e.x, e.y, 200, 'jade', 0.4);
          fx.text(e.x, e.y, 160, e.left > 0 ? '裂甲' : '石甲崩解', '#9dffdb', 28);
          this.shock(e.x, e.y, 0.9);
          this.shake(0.45);
          break;
        case 'stun':
          fx.embers(e.x, e.y, 90, 20, 'jade', 200);
          fx.text(e.x, e.y, 130, '破绽', '#9dffdb', 26);
          break;
        case 'roar':
          fx.ring(e.x, e.y, 340, e.kind === 'lion' ? '#9dffdb' : '#c3a4ff', 0.75, 9);
          this.shock(e.x, e.y, 1.1);
          this.fringe = 0.8;
          this.shake(0.55);
          break;
        case 'bolt':
          fx.lightning(e.x, e.y, e.tx, e.ty);
          fx.flash(e.tx, e.ty, 90, 'cyan', 0.2);
          break;
        case 'nova':
          fx.ring(e.x, e.y, e.r, '#ffe0a0', 0.38, 7);
          this.shock(e.x, e.y, 0.4);
          break;
        case 'deflect':
          fx.ring(e.x, e.y, 46, '#d9c6ff', 0.25, 4);
          fx.sparks(e.x, e.y, 28, 12, 330, '#e7d9ff');
          fx.text(e.x, e.y, 66, '弹返', '#e2d2ff', 18);
          break;
        case 'heal':
          fx.embers(e.x, e.y, 20, 8, 'jade', 80);
          break;
        case 'bossDown':
          fx.flash(e.x, e.y, 520, 'white', 0.9);
          fx.ring(e.x, e.y, 420, '#fff3d0', 1.1, 18);
          fx.chunks(e.x, e.y, FOE_DEBRIS[e.kind], 60, 0, 0);
          fx.embers(e.x, e.y, 60, 60, e.kind === 'lion' ? 'jade' : 'moon', 420);
          this.shock(e.x, e.y, 1.8);
          this.fringe = 1;
          this.shake(1);
          break;
        case 'spawn':
          fx.smoke(e.x, e.y, 6, 16, '74,40,128');
          break;
        case 'banner':
          this.clearDecals();
          this.trail = [];
          this.camReady = false;
          break;
        case 'victory':
          this.dawn = 0.001;
          break;
        default:
          break;
      }
    }
  }

  private updateCamera(s: RunState, view: RenderView, dt: number): void {
    const w = this.width;
    const h = this.height;
    const portrait = h > w * 1.05;
    let zoom = portrait ? clamp(w / 590, 0.58, 1.2) : clamp(Math.min(w / 1120, h / 620), 0.56, 1.7);
    let tx: number;
    let ty: number;
    if (view.mode === 'title') {
      zoom = portrait ? w / 820 : clamp(Math.min(w / 1560, h / 940), 0.42, 1.35);
      // Calm space for the title (left, or below on tall screens) and open sky for the bitten moon.
      tx = s.hero.x * 0.18 + (portrait ? 0 : (-w * 0.19) / zoom) + Math.sin(this.time * 0.13) * 24;
      ty = s.hero.y * 0.12 * TILT + (portrait ? (h * 0.1) / zoom : (-h * 0.17) / zoom);
    } else {
      const boss = s.enemies.find((e) => isBoss(e.kind));
      if (s.star.mode === 'slam') zoom *= 0.95;
      else if (s.star.mode === 'whirl') zoom *= 1 - s.star.heat * 0.025;
      if (boss) zoom *= 0.92;
      const lookX = clamp((view.aimX - s.hero.x) * 0.13, -80, 80);
      const lookY = clamp((view.aimY - s.hero.y) * 0.13, -60, 60);
      tx = s.hero.x + lookX;
      ty = (s.hero.y + lookY) * TILT - 26;
      if (boss) {
        const intro = s.phase === 'banner' ? 0.72 : boss.state === 'dying' ? 0.8 : 0.3;
        tx = lerp(tx, boss.x, intro);
        ty = lerp(ty, boss.y * TILT - 60, intro);
      }
      // Keep the terrace as the frame: never wander far past its rim.
      const limitX = Math.max(0, ARENA_R + 90 - w / 2 / zoom);
      const limitY = Math.max(0, ARENA_R * TILT + 130 - h / 2 / zoom);
      tx = clamp(tx, -limitX, limitX);
      ty = clamp(ty, -limitY - 40, limitY);
    }
    if (!this.camReady) {
      this.camX = tx;
      this.camY = ty;
      this.zoom = zoom * this.dpr;
      this.camReady = true;
    } else {
      const k = damp(view.mode === 'title' ? 1.6 : 6.5, dt);
      this.camX += (tx - this.camX) * k;
      this.camY += (ty - this.camY) * k;
      this.zoom += (zoom * this.dpr - this.zoom) * damp(4, dt);
    }
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const shake = this.trauma * this.trauma * 17 * this.shakeScale * this.dpr * (view.mode === 'title' ? 0.2 : 1);
    this.offsetX = this.scene.width / 2 - this.camX * this.zoom + Math.sin(this.time * 83) * shake;
    this.offsetY = this.scene.height / 2 - this.camY * this.zoom + Math.cos(this.time * 71) * shake;
  }

  private rimFor(s: RunState, x: number, y: number): Rim {
    const dx = s.star.x - x;
    const dy = (s.star.y - y) * TILT - s.star.z * 0.5 + 20;
    const d = Math.hypot(dx, dy) || 1;
    const near = clamp(1 - Math.hypot(s.star.x - x, s.star.y - y) / 430, 0, 1);
    if (near < 0.12) return { color: s.devoured ? 'rgba(255,92,104,0.6)' : 'rgba(168,186,255,0.62)', dx: 1.3, dy: -1.5 };
    const c = starColor(s.star.heat);
    const k = 1.5 + near * 1.6;
    return { color: `rgba(${c.trail},${0.5 + near * 0.5})`, dx: (dx / d) * k, dy: (dy / d) * k };
  }

  private shadow(s: RunState, x: number, y: number, r: number, lift: number): void {
    const ctx = this.ctx;
    const fade = 1 / (1 + lift / 130);
    ctx.fillStyle = `rgba(14,8,34,${0.42 * fade})`;
    oval(ctx, x, y * TILT, r * 1.15 * (0.6 + fade * 0.4), r * 0.55 * (0.6 + fade * 0.4));
    ctx.fill();
    // A second shadow thrown away from the star sells it as the brightest thing on the terrace.
    const dx = x - s.star.x;
    const dy = y - s.star.y;
    const d = Math.hypot(dx, dy);
    if (d < 14 || d > 380) return;
    const a = Math.atan2(dy * TILT, dx);
    const len = r * (1.2 + (d / 380) * 2.6);
    ctx.fillStyle = `rgba(14,8,34,${0.34 * (1 - d / 380) * fade})`;
    oval(ctx, x + Math.cos(a) * len * 0.8, y * TILT + Math.sin(a) * len * 0.8, len, r * 0.45, a);
    ctx.fill();
  }

  private drawEnemy(s: RunState, e: Enemy): void {
    const ctx = this.ctx;
    const spawning = e.state === 'spawn';
    const p = spawning ? clamp(e.t / e.dur, 0, 1) : 1;
    const x = e.x;
    const y = e.y * TILT - e.z;
    const rim = this.rimFor(s, e.x, e.y);
    const view = viewOf(e, this.time);
    const glows: Glow[] = [];
    const paintBody = (target: Ctx, ox: number, oy: number, out: Glow[]) => {
      if (isBoss(e.kind)) drawBoss(target, e, rim, out, ox, oy, this.time);
      else drawFoe(target, view, rim, out, ox, oy);
    };
    ctx.save();
    ctx.translate(x, y);
    if (!isBoss(e.kind)) ctx.scale(ACTOR_SCALE, ACTOR_SCALE);
    else ctx.scale(1.12, 1.12);
    if (spawning) {
      const k = easeOut(clamp((p - 0.25) / 0.75, 0, 1));
      ctx.globalAlpha = k;
      ctx.translate(0, (1 - k) * 26);
      ctx.scale(1.3 - k * 0.3, 0.45 + k * 0.55);
    } else if (!isBoss(e.kind)) {
      const knock = Math.hypot(e.kx, e.ky);
      if (knock > 60) ctx.rotate(clamp(e.kx / 900, -0.55, 0.55));
      if (e.flash > 0) {
        const k = e.flash / 0.13;
        ctx.scale(1 + k * 0.16, 1 - k * 0.12);
      }
    }
    if (e.flash > 0.04 && !spawning) {
      // Hit flash: paint the body on a scratch pad, whiten it, then composite.
      const pad = this.flashPad;
      const g = pad.getContext('2d')!;
      const size = pad.width;
      const scale = isBoss(e.kind) ? 1.1 : 1.9;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, size, size);
      g.setTransform(scale, 0, 0, scale, size / 2, size * 0.76);
      paintBody(g, x, y, glows);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = `rgba(255,236,214,${isBoss(e.kind) ? e.flash * 1.15 : e.flash * 3.8})`;
      g.fillRect(0, 0, size, size);
      ctx.drawImage(pad, -size / 2 / scale, (-size * 0.76) / scale, size / scale, size / scale);
    } else paintBody(ctx, x, y, glows);
    ctx.restore();
    if (!spawning || p > 0.5) this.glows.push(...glows);
  }

  private drawTelegraphs(s: RunState): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(1, TILT);
    const disc = (x: number, y: number, r: number, p: number, rgb: string) => {
      ctx.fillStyle = `rgba(${rgb},0.13)`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = `rgba(${rgb},${0.14 + p * 0.18})`;
      ctx.beginPath();
      ctx.arc(x, y, r * p, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = `rgba(${rgb},${0.5 + p * 0.45})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.stroke();
    };
    const lane = (x: number, y: number, a: number, len: number, half: number, p: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      const grad = ctx.createLinearGradient(0, 0, len, 0);
      grad.addColorStop(0, `rgba(255,80,66,${0.2 + p * 0.22})`);
      grad.addColorStop(1, 'rgba(255,80,66,0.03)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, -half, len, half * 2);
      ctx.fillStyle = `rgba(255,120,92,${0.28 + p * 0.3})`;
      ctx.fillRect(0, -half * p, len * p, half * 2 * p);
      ctx.strokeStyle = `rgba(255,146,112,${0.55 + p * 0.4})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -half);
      ctx.lineTo(len, -half);
      ctx.moveTo(0, half);
      ctx.lineTo(len, half);
      for (let d = 60; d < len; d += 70) {
        ctx.moveTo(d - 14, -half * 0.55);
        ctx.lineTo(d, 0);
        ctx.lineTo(d - 14, half * 0.55);
      }
      ctx.stroke();
      ctx.restore();
    };
    const toWall = (e: Enemy, a: number) => {
      const b = e.x * Math.cos(a) + e.y * Math.sin(a);
      return -b + Math.sqrt(Math.max(0, b * b - (e.x * e.x + e.y * e.y - ARENA_R * ARENA_R)));
    };
    for (const e of s.enemies) {
      if (e.hp <= 0) continue;
      const p = e.dur > 0 ? clamp(e.t / e.dur, 0, 1) : 0;
      if (e.state === 'spawn') {
        const k = Math.sin(clamp(p, 0, 1) * Math.PI);
        const r = e.r * 1.9;
        ctx.strokeStyle = `rgba(178,120,255,${0.8 * k})`;
        ctx.lineWidth = 2.4;
        for (let i = 0; i < 3; i += 1) {
          ctx.beginPath();
          ctx.arc(e.x, e.y, r * (1 - i * 0.25), this.time * (3 + i) + i * 2, this.time * (3 + i) + i * 2 + 4.1);
          ctx.stroke();
        }
        continue;
      }
      if (e.kind === 'lantern' && e.state === 'fuse') disc(e.x, e.y, 108, p, e.stage === 1 ? '255,190,90' : '255,84,62');
      if (e.state !== 'windup' && !(e.kind === 'hound' && e.state === 'leap')) continue;
      if (e.kind === 'brute') disc(e.aimX, e.aimY, 132, p, '255,92,62');
      else if (e.kind === 'imp') {
        ctx.fillStyle = `rgba(255,92,70,${0.12 + p * 0.28})`;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.arc(e.x, e.y, 30 + p * 62, e.face - 0.4, e.face + 0.4);
        ctx.fill();
      } else if (e.kind === 'shield') lane(e.x, e.y, e.face, 128, 24, p);
      else if (e.kind === 'archer') {
        const locked = e.dur - e.t < 0.28;
        ctx.strokeStyle = locked ? 'rgba(255,118,92,0.92)' : `rgba(194,160,255,${0.28 + p * 0.4})`;
        ctx.lineWidth = locked ? 2.8 : 1.4;
        ctx.setLineDash(locked ? [] : [9, 8]);
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.face) * 620, e.y + Math.sin(e.face) * 620);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (e.kind === 'lion') {
        if (e.attack === 'charge') lane(e.x, e.y, e.face, toWall(e, e.face), 46, p);
        else if (e.attack === 'stomp') disc(e.x, e.y, 130, p, '120,255,200');
      } else if (e.kind === 'hound') {
        if (e.attack === 'pounce') disc(e.aimX, e.aimY, 134, e.state === 'leap' ? 1 : p * 0.6, '255,86,96');
        else if (e.attack === 'bite') lane(e.x, e.y, e.face, 220, 46, p);
        else if (e.attack === 'rush') lane(e.x, e.y, e.face, Math.min(430, toWall(e, e.face)), 50, p);
        else if (e.attack === 'spit') {
          const count = e.stage === 3 ? 7 : 5;
          ctx.strokeStyle = `rgba(190,140,255,${0.2 + p * 0.55})`;
          ctx.lineWidth = 2;
          for (let i = 0; i < count; i += 1) {
            const a = e.face + (i - (count - 1) / 2) * 0.27;
            ctx.beginPath();
            ctx.moveTo(e.x + Math.cos(a) * e.r, e.y + Math.sin(a) * e.r);
            ctx.lineTo(e.x + Math.cos(a) * (e.r + 90 + p * 120), e.y + Math.sin(a) * (e.r + 90 + p * 120));
            ctx.stroke();
          }
        }
      }
    }
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const z of s.zones) {
      if (z.kind === 'ring') {
        const hound = s.enemies.some((e) => e.kind === 'hound');
        const rgb = hound ? '190,130,255' : '130,255,205';
        const fade = 1 - Math.pow(z.r / z.maxR, 4);
        for (const [dr, width, a] of [[0, 7, 0.62], [-14, 4, 0.28], [-27, 2, 0.14]]) {
          if (z.r + dr <= 0) continue;
          ctx.strokeStyle = `rgba(${rgb},${a * fade})`;
          ctx.lineWidth = width;
          ctx.beginPath();
          ctx.ellipse(z.x, z.y * TILT, z.r + dr, (z.r + dr) * TILT, 0, 0, TAU);
          ctx.stroke();
        }
        // Raised teeth of force around the front
        ctx.strokeStyle = `rgba(${rgb},${0.55 * fade})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 44; i += 1) {
          const a = (i / 44) * TAU;
          const x = z.x + Math.cos(a) * z.r;
          const y = (z.y + Math.sin(a) * z.r) * TILT;
          ctx.moveTo(x, y);
          ctx.lineTo(x, y - 7 - hash(i + Math.floor(this.time * 16)) * 13);
        }
        ctx.stroke();
      } else if (z.kind === 'burn') {
        const k = 1 - z.t / z.life;
        drawGlow(ctx, z.x, z.y * TILT, z.r * 1.7, 'orange', k * 0.7, TILT);
        drawGlow(ctx, z.x + (hash(z.x) - 0.5) * 18, z.y * TILT - 8 - z.t * 20, 7, 'gold', k);
      } else if (z.kind === 'nova' && z.friendly) {
        const k = 1 - z.t / z.life;
        drawGlow(ctx, z.x, z.y * TILT, z.r * 1.1, 'gold', k * 0.32, TILT);
      }
    }
    ctx.restore();
  }

  private drawGuides(s: RunState, view: RenderView): void {
    if (view.mode !== 'play' || s.hero.hp <= 0) return;
    const ctx = this.ctx;
    const h = s.hero;
    const st = s.star;
    const cx = h.x;
    const cy = h.y * TILT - 4;
    ctx.save();
    ctx.lineCap = 'round';
    if (st.mode === 'whirl') {
      const aim = aimAngle(s, view);
      const sweet = diff(s).sweet;
      const hot = st.heat >= HEAT_WARM;
      const inside = hot && inSweetArc(s, aim);
      const r = st.orbit;
      const y = cy - 22;
      ctx.strokeStyle = 'rgba(232,214,255,0.2)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(cx, y, r, r * TILT, 0, 0, TAU);
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = inside ? 'rgba(255,248,214,0.95)' : hot ? 'rgba(255,200,92,0.75)' : 'rgba(255,200,92,0.28)';
      ctx.lineWidth = inside ? 8 : 4.5;
      ctx.beginPath();
      ctx.ellipse(cx, y, r, r * TILT, 0, aim - sweet, aim + sweet);
      ctx.stroke();
      // Aim chevrons marching out along the throw line
      const reach = chainLength(s) * (1.5 + 0.85 * st.heat);
      for (let d = r + 26; d < reach; d += 30) {
        const march = d + ((this.time * 70) % 30);
        const x = cx + Math.cos(aim) * march;
        const yy = y + Math.sin(aim) * march * TILT;
        const back = Math.atan2(Math.sin(aim) * TILT, Math.cos(aim));
        ctx.strokeStyle = `rgba(255,214,128,${(hot ? 0.62 : 0.26) * (1 - march / (reach + 30))})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(back + 2.5) * 8, yy + Math.sin(back + 2.5) * 8);
        ctx.lineTo(x, yy);
        ctx.lineTo(x + Math.cos(back - 2.5) * 8, yy + Math.sin(back - 2.5) * 8);
        ctx.stroke();
      }
    } else if (st.mode === 'recall' && st.t >= 0) {
      const d = Math.hypot(st.x - h.x, st.y - h.y);
      const speed = Math.max(1, Math.hypot(st.vx, st.vy));
      const eta = Math.max(0, d - 30) / speed;
      const open = eta <= diff(s).catchWindow;
      const armed = st.catchTried && st.catchArmed === 1;
      const missed = st.catchTried && !armed;
      const base = 25;
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(236,224,255,0.42)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy, base, base * TILT, 0, 0, TAU);
      ctx.stroke();
      const r = base + Math.min(0.55, eta) * 125;
      ctx.strokeStyle = armed ? 'rgba(150,236,255,0.95)' : missed ? 'rgba(160,140,190,0.3)' : open ? 'rgba(255,238,170,0.98)' : 'rgba(255,196,90,0.5)';
      ctx.lineWidth = open && !missed ? 4.5 : 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * TILT, 0, 0, TAU);
      ctx.stroke();
    }
    if (h.dashCd > 0) {
      ctx.strokeStyle = 'rgba(160,220,255,0.65)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 3, 20, 20 * TILT, 0, 0.35, 0.35 + (Math.PI - 0.7) * (1 - h.dashCd / 1.05));
      ctx.stroke();
    }
    ctx.restore();
  }

  render(s: RunState, view: RenderView, dt: number, frozen = false): void {
    const ctx = this.ctx;
    const step = frozen ? 0 : dt;
    this.time += step;
    this.updateCamera(s, view, step);
    this.fx.update(step);
    this.fringe = Math.max(0, this.fringe - step * 2.8);
    this.hurt = Math.max(s.hero.hp > 0 && s.hero.hp < s.hero.maxHp * 0.25 ? 0.34 + Math.sin(this.time * 5) * 0.08 : 0, this.hurt - step * 2.2);

    const progress = s.training ? 0 : s.encounter / ENCOUNTERS.length;
    const eclipseGoal = view.mode === 'title' ? 0.46 : s.phase === 'victory' ? 0 : 0.1 + progress * 0.82;
    this.eclipse += (eclipseGoal - this.eclipse) * damp(1.2, step);
    this.dark += ((s.devoured ? 1 : 0) - this.dark) * damp(2.4, step);
    if (this.dawn > 0) this.dawn = Math.min(1, this.dawn + step * 0.5);

    const W = this.scene.width;
    const H = this.scene.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    const moon = drawSky(ctx, W, H, this.camX * this.zoom, this.camY * this.zoom, this.time, this.eclipse, this.dark > 0.5);

    ctx.setTransform(this.zoom, 0, 0, this.zoom, this.offsetX, this.offsetY);
    this.glows = [];
    drawFloor(ctx, this.floor, this.decals, this.time);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(ctx, s.star.x, s.star.y * TILT, 190 + s.star.heat * 90, starColor(s.star.heat).glow, 0.2 + s.star.heat * 0.1, TILT);
    ctx.restore();
    drawGate(ctx, this.time, this.glows, this.dark, view.mode === 'title');

    // Shadows
    for (const e of s.enemies) if (e.state !== 'spawn') this.shadow(s, e.x, e.y, e.r, e.z);
    for (const k of s.husks) this.shadow(s, k.x, k.y, k.r * 0.8, k.z);
    this.shadow(s, s.hero.x, s.hero.y, 15, 0);
    ctx.fillStyle = 'rgba(14,8,34,0.35)';
    oval(ctx, s.star.x, s.star.y * TILT, starRadius(s) * 0.9, starRadius(s) * 0.45);
    ctx.fill();

    const pose = heroPose(s, this.rig, step || 0.001);
    const items: Item[] = [];
    lanternPosts().forEach((p, i) => {
      items.push({ y: p.y, draw: () => drawPost(ctx, p.x, p.y * TILT, this.rimFor(s, p.x, p.y), this.glows, this.time, i, this.dark) });
    });
    for (const e of s.enemies) {
      if (e.kind === 'hound' && e.state !== 'dying') {
        // A halo of eclipse light keeps the black hound readable against the night stone.
        items.push({ y: e.y - 1, draw: () => drawGlow(ctx, e.x, e.y * TILT - 62 - e.z, 168, e.stage >= 3 ? 'red' : 'violet', 0.5, 0.72) });
      }
      items.push({ y: e.y + (e.state === 'leap' ? 200 : 0), draw: () => this.drawEnemy(s, e) });
    }
    for (const k of s.husks) {
      items.push({
        y: k.y,
        draw: () => {
          const v: FoeView = { kind: k.kind, state: 'recover', t: 0, dur: 1, face: k.face, walk: k.t * 20, seed: (k.hit[0] % 7) / 7, moving: 1, knock: 600, stage: k.kind === 'shield' ? 1 : 0, time: this.time };
          ctx.save();
          ctx.translate(k.x, k.y * TILT - k.z);
          ctx.scale(ACTOR_SCALE, ACTOR_SCALE);
          const mid = FOE_HEIGHT[k.kind] * 0.42;
          ctx.translate(0, -mid);
          ctx.rotate(k.rot);
          ctx.translate(0, mid);
          ctx.globalAlpha = clamp((1.05 - k.t) / 0.5, 0, 1);
          drawFoe(ctx, v, this.rimFor(s, k.x, k.y), [], 0, 0);
          ctx.restore();
        },
      });
    }
    items.push({
      y: s.hero.y,
      draw: () => {
        ctx.save();
        ctx.translate(s.hero.x, s.hero.y * TILT);
        ctx.scale(ACTOR_SCALE, ACTOR_SCALE);
        ctx.translate(-s.hero.x, -s.hero.y * TILT);
        drawHero(ctx, s, this.rig, pose, this.rimFor(s, s.hero.x, s.hero.y), step || 0.001, this.time);
        ctx.restore();
      },
    });
    items.sort((a, b) => a.y - b.y);
    for (const item of items) item.draw();

    const starX = s.star.x;
    const starY = s.star.y * TILT - s.star.z;
    const handX = s.hero.x + (pose.handX - s.hero.x) * ACTOR_SCALE;
    const handY = s.hero.y * TILT + (pose.handY - s.hero.y * TILT) * ACTOR_SCALE;
    if (s.hero.hp > 0) drawChain(ctx, s, handX, handY, starX, starY, chainLength(s), (s.boons.binding ?? 0) > 0 && s.star.mode !== 'drag', this.time);
    this.fx.drawSolid(ctx);

    this.applyLight(s, moon);

    ctx.setTransform(this.zoom, 0, 0, this.zoom, this.offsetX, this.offsetY);
    this.drawTelegraphs(s);
    this.drawGuides(s, view);

    if (s.hero.dashT > 0 && step > 0) {
      this.ghostT -= step;
      if (this.ghostT <= 0) {
        this.ghostT = 0.03;
        this.fx.ghost(s.hero.x, s.hero.y, s.hero.facing);
      }
    }

    // Star trail history
    if (step > 0) {
      this.trail.push({ x: starX, y: starY, t: this.time, heat: s.star.heat });
      while (this.trail.length > 2 && this.time - this.trail[0].t > 0.24) this.trail.shift();
      const twin = twinPosition(s);
      if (twin) this.twinTrail.push({ x: twin.x, y: twin.y * TILT - s.star.z, t: this.time, heat: s.star.heat });
      while (this.twinTrail.length > 0 && (!twin || this.time - this.twinTrail[0].t > 0.2)) this.twinTrail.shift();
      const speed = Math.hypot(s.star.vx, s.star.vy);
      if (speed > 500 && Math.random() < step * 40 * (0.4 + s.star.heat)) this.fx.embers(s.star.x, s.star.y, s.star.z, 1, starColor(s.star.heat).glow, 60);
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const g of this.glows) drawGlow(ctx, g.x, g.y, g.r, g.color, g.a * 0.82);
    for (const m of s.motes) {
      const y = m.y * TILT - 18 - Math.sin(this.time * 9 + m.x) * 3;
      drawGlow(ctx, m.x, y, m.kind === 'heal' ? 20 : 11, m.kind === 'heal' ? 'jade' : 'cyan', 0.95);
      drawGlow(ctx, m.x, y, 4.5, 'white', 1);
    }
    for (const p of s.shards) {
      const y = p.y * TILT - 26;
      drawGlow(ctx, p.x, y, 15, 'gold', 0.9);
      ctx.strokeStyle = '#fff3cf';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(p.x, y);
      ctx.lineTo(p.x - p.vx * 0.032, y - p.vy * TILT * 0.032);
      ctx.stroke();
    }
    ctx.restore();

    this.drawBolts(s);
    drawTrail(ctx, this.trail, this.time, starRadius(s) * 1.15);
    const twin = twinPosition(s);
    if (twin) {
      drawTrail(ctx, this.twinTrail, this.time, starRadius(s) * 0.7);
      drawStar(ctx, twin.x, twin.y * TILT - s.star.z, starRadius(s), s.star.heat * 0.8, -s.star.vx, -s.star.vy, this.time + 2, 0.66);
    }
    drawStar(ctx, starX, starY, starRadius(s), s.star.heat, s.star.vx, s.star.vy, this.time);
    if (s.star.mode === 'slam') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const k = clamp(s.star.t / 0.52, 0, 1);
      ctx.strokeStyle = `rgba(190,238,255,${0.35 + k * 0.6})`;
      ctx.lineWidth = 3;
      for (const r of [215 * (1 - k) + 36, 215]) {
        ctx.beginPath();
        ctx.ellipse(s.star.slamX, s.star.slamY * TILT, r, r * TILT, 0, 0, TAU);
        ctx.stroke();
      }
      drawGlow(ctx, s.star.slamX, s.star.slamY * TILT, 120 * k + 40, 'cyan', 0.55, TILT);
      ctx.restore();
    }
    this.fx.drawLit(ctx);

    // Screen-space atmosphere
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawClouds(ctx, W, H, this.camX * this.zoom * 0.6, H * 1.02, this.time * 1.5, this.dark > 0.5, 0.42, 71);
    if (this.dawn > 0) {
      drawGlow(ctx, moon.moonX, moon.moonY, Math.max(W, H) * this.dawn, 'moon', 0.5 * this.dawn);
      drawGlow(ctx, W / 2, H * 1.05, Math.max(W, H) * 0.9, 'gold', 0.24 * this.dawn);
    }
    ctx.restore();

    if (this.post) {
      for (const k of this.shocks) k.t += step;
      this.shocks = this.shocks.filter((k) => k.t < 0.6);
      const shocks: Shock[] = this.shocks.map((k) => ({
        x: (k.x * this.zoom + this.offsetX) / W,
        y: (k.y * TILT * this.zoom + this.offsetY) / H,
        r: ((k.t * 900 + 20) * this.zoom) / H,
        strength: k.power * Math.pow(1 - k.t / 0.6, 2),
      }));
      this.post.render(this.scene, shocks, this.fringe, this.hurt, view.mode === 'title' ? 0.48 : 0.4);
    } else if (this.hurt > 0.01) {
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.68);
      g.addColorStop(0, 'rgba(180,20,30,0)');
      g.addColorStop(1, `rgba(180,20,30,${this.hurt * 0.55})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
  }

  private drawBolts(s: RunState): void {
    const ctx = this.ctx;
    for (const b of s.bolts) {
      const x = b.x;
      const y = b.y * TILT - 28;
      const a = Math.atan2(b.vy * TILT, b.vx);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (b.kind === 'arrow') {
        drawGlow(ctx, x, y, 18, b.friendly ? 'gold' : 'violet', 0.85);
        ctx.translate(x, y);
        ctx.rotate(a);
        ctx.strokeStyle = b.friendly ? '#ffe7a8' : '#e6d4ff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-22, 0);
        ctx.lineTo(10, 0);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(5, -5);
        ctx.lineTo(5, 5);
        ctx.fill();
      } else {
        const color: GlowColor = b.friendly ? 'gold' : 'violet';
        drawGlow(ctx, x, y, 42, color, 0.85);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = b.friendly ? '#fff0c2' : '#1d0c34';
        oval(ctx, x, y, b.r * 0.82, b.r * 0.82);
        ctx.fill();
        ctx.strokeStyle = b.friendly ? '#ffffff' : '#cfa8ff';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(x, y, b.r, this.time * 9 + b.id, this.time * 9 + b.id + 4);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private applyLight(s: RunState, moon: { moonX: number; moonY: number; moonR: number }): void {
    const g = this.light.getContext('2d')!;
    const lw = this.light.width;
    const lh = this.light.height;
    const kx = lw / this.scene.width;
    const ky = lh / this.scene.height;
    g.globalCompositeOperation = 'source-over';
    const dim = this.dark;
    const dawn = this.dawn;
    g.fillStyle = `rgb(${Math.round(lerp(lerp(180, 62, dim), 255, dawn))},${Math.round(lerp(lerp(176, 40, dim), 242, dawn))},${Math.round(lerp(lerp(222, 94, dim), 232, dawn))})`;
    g.fillRect(0, 0, lw, lh);
    g.globalCompositeOperation = 'lighter';
    const add = (x: number, y: number, r: number, color: GlowColor, a: number) => {
      const sx = (x * this.zoom + this.offsetX) * kx;
      const sy = (y * this.zoom + this.offsetY) * ky;
      const sr = r * this.zoom * kx;
      if (sx + sr < 0 || sx - sr > lw || sy + sr < 0 || sy - sr > lh) return;
      drawGlow(g, sx, sy, sr, color, a);
    };
    const c = starColor(s.star.heat);
    add(s.star.x, s.star.y * TILT - s.star.z, 330 + s.star.heat * 200, c.glow, 0.85);
    add(s.star.x, s.star.y * TILT - s.star.z, 180, 'white', 0.48 + s.star.heat * 0.3);
    add(s.hero.x, s.hero.y * TILT - 30, 150, 'moon', 0.5 + dim * 0.2);
    for (const glow of this.glows) if (glow.r >= 14) add(glow.x, glow.y, glow.r * 4.2, glow.color, glow.a * 0.62);
    this.fx.lights(add);
    for (const e of s.enemies) if (isBoss(e.kind) && isTargetable(e)) add(e.x, e.y * TILT - 60, 200, e.kind === 'lion' ? 'jade' : 'violet', 0.2);
    for (const b of s.bolts) add(b.x, b.y * TILT - 28, 110, b.friendly ? 'gold' : 'violet', 0.8);
    for (const z of s.zones) if (z.kind === 'burn') add(z.x, z.y * TILT, 80, 'orange', 0.5 * (1 - z.t / z.life));
    // The moon keeps its own face bright
    if (dim < 0.5) drawGlow(g, moon.moonX * kx, moon.moonY * ky, moon.moonR * 2.4 * kx, 'moon', 0.2);

    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.globalCompositeOperation = 'multiply';
    this.ctx.drawImage(this.light, 0, 0, this.scene.width, this.scene.height);
    this.ctx.globalCompositeOperation = 'source-over';
  }
}
