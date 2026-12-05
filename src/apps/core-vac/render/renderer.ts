/**
 * The view. The visible slice of the matter grid is uploaded each frame and coloured on the GPU;
 * sprites are drawn at cell resolution on a canvas, lit by the same pass, then the whole low-res
 * image is scaled up with a sub-cell offset so the camera glides while pixels stay crisp.
 */
import { ENEMY_DEFS } from '../game/enemies.ts';
import type { Game } from '../game/engine.ts';
import type { FloorTheme } from '../game/floors.ts';
import { SUPPLY_PIPES } from '../game/levelgen.ts';
import { centerX, centerY } from '../game/physics.ts';
import type { Enemy, GameEvent } from '../game/types.ts';
import { NOZZLE, SUCK_CONE } from '../game/vac.ts';
import { KIND, KIND_EMPTY, KIND_FIRE, KIND_GAS, M, MATERIALS, MATERIAL_COUNT } from '../sim/materials.ts';
import { Fx } from './fx.ts';
import { Gl } from './gl.ts';
import type { Target } from './gl.ts';
import { drawBoss, drawDrill, drawPipe } from './scenery.ts';
import { BLUR_FRAGMENT, COMPOSITE_FRAGMENT, DOWNSAMPLE_FRAGMENT, MAX_LIGHTS, PRESENT_FRAGMENT, VERTEX, WORLD_FRAGMENT } from './shaders.ts';
import { SpriteBank, context, disc, line, makeCanvas } from './sprites.ts';
import type { Tint } from './sprites.ts';

export interface ViewOptions {
  time: number;
  shake: boolean;
  /** Mouse position in CSS pixels over the view, if a mouse is being used. */
  cursor: { x: number; y: number } | null;
  touch: boolean;
  /** Pulsing objective marker in world cells. */
  marker: { x: number; y: number } | null;
  /** 1 = normal; lower while menus are up. */
  dim: number;
  /** Fixes the camera on a point instead of the player (title backdrop). */
  focus: { x: number; y: number } | null;
  hud: boolean;
}

interface Light {
  x: number;
  y: number;
  r: number;
  i: number;
  c: readonly [number, number, number];
}

function rgb(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
}

export function tankColor(mat: number): string {
  return mat === M.EMPTY ? '#3a3350' : MATERIALS[mat]!.colors[mat === M.OIL ? 2 : 0];
}

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  readonly overlay: HTMLCanvasElement;
  private readonly octx: CanvasRenderingContext2D;
  private readonly glx: Gl;
  private readonly pWorld: WebGLProgram;
  private readonly pDown: WebGLProgram;
  private readonly pBlur: WebGLProgram;
  private readonly pComposite: WebGLProgram;
  private readonly pPresent: WebGLProgram;
  private readonly palette: WebGLTexture;
  private cellTex: WebGLTexture | null = null;
  private spriteTex: WebGLTexture | null = null;
  private glowTex: WebGLTexture | null = null;
  private scene: Target | null = null;
  private nearA: Target | null = null;
  private nearB: Target | null = null;
  private wideA: Target | null = null;
  private wideB: Target | null = null;
  private final: Target | null = null;
  private cells = new Uint8Array(0);
  private sprites = makeCanvas(1, 1);
  private glow = makeCanvas(1, 1);
  private sctx = context(this.sprites);
  private gctx = context(this.glow);
  private readonly bank = new SpriteBank();
  readonly fx = new Fx();
  private theme: FloorTheme | null = null;
  cssW = 1;
  cssH = 1;
  private dpr = 1;
  /** Device pixels per world cell. */
  private scale = 4;
  private sw = 1;
  private sh = 1;
  private viewW = 1;
  private viewH = 1;
  private camX = 0;
  private camY = 0;
  private originX = 0;
  private originY = 0;
  private offX = 0;
  private offY = 0;
  private snap = true;
  private touch = false;

  constructor(private readonly container: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'cv-canvas';
    this.overlay = document.createElement('canvas');
    this.overlay.className = 'cv-overlay';
    this.glx = new Gl(this.canvas);
    const gl = this.glx.gl;
    this.pWorld = this.glx.program(VERTEX, WORLD_FRAGMENT);
    this.pDown = this.glx.program(VERTEX, DOWNSAMPLE_FRAGMENT);
    this.pBlur = this.glx.program(VERTEX, BLUR_FRAGMENT);
    this.pComposite = this.glx.program(VERTEX, COMPOSITE_FRAGMENT);
    this.pPresent = this.glx.program(VERTEX, PRESENT_FRAGMENT);
    this.palette = this.glx.texture(4, MATERIAL_COUNT, gl.NEAREST);
    container.append(this.canvas, this.overlay);
    this.octx = this.overlay.getContext('2d')!;
    this.resize();
  }

  setLevel(theme: FloorTheme): void {
    this.theme = theme;
    const data = new Uint8Array(4 * MATERIAL_COUNT * 4);
    MATERIALS.forEach((m, row) => {
      const colors = m.id === M.DIRT ? theme.dirt : m.colors;
      colors.forEach((hex, v) => {
        const [r, g, b] = rgb(hex);
        data.set([r * 255, g * 255, b * 255, 255], (row * 4 + v) * 4);
      });
    });
    const gl = this.glx.gl;
    this.glx.bind(0, this.palette);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 4, MATERIAL_COUNT, gl.RGBA, gl.UNSIGNED_BYTE, data);
    this.fx.clear();
    this.snap = true;
  }

  resize(touch = this.touch): void {
    this.touch = touch;
    const rect = this.container.getBoundingClientRect();
    const cssW = Math.max(64, rect.width);
    const cssH = Math.max(64, rect.height);
    this.cssW = cssW;
    this.cssH = cssH;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.round(cssW * this.dpr);
    const ch = Math.round(cssH * this.dpr);
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
      this.overlay.width = cw;
      this.overlay.height = ch;
    }
    // Aim for a roughly constant number of visible cells whatever the screen shape.
    const cssPerCell = Math.max(2.55, Math.min(6.4, Math.sqrt((cssW * cssH) / 52000)));
    this.scale = cssPerCell * this.dpr;
    this.viewW = cw / this.scale;
    this.viewH = ch / this.scale;
    const sw = Math.ceil(this.viewW) + 2;
    const sh = Math.ceil(this.viewH) + 2;
    if (sw !== this.sw || sh !== this.sh || !this.scene) this.allocate(sw, sh);
  }

  private allocate(sw: number, sh: number): void {
    const g = this.glx;
    const gl = g.gl;
    for (const t of [this.scene, this.nearA, this.nearB, this.wideA, this.wideB, this.final]) if (t) g.freeTarget(t);
    for (const t of [this.cellTex, this.spriteTex, this.glowTex]) if (t) g.freeTexture(t);
    this.sw = sw;
    this.sh = sh;
    this.cells = new Uint8Array(sw * sh * 4);
    this.sprites.width = this.glow.width = sw;
    this.sprites.height = this.glow.height = sh;
    this.sctx = context(this.sprites);
    this.gctx = context(this.glow);
    this.cellTex = g.texture(sw, sh, gl.NEAREST);
    this.spriteTex = g.texture(sw, sh, gl.NEAREST);
    this.glowTex = g.texture(sw, sh, gl.LINEAR);
    this.scene = g.target(sw, sh, gl.LINEAR, 2);
    const qw = Math.ceil(sw / 3);
    const qh = Math.ceil(sh / 3);
    this.nearA = g.target(qw, qh, gl.LINEAR);
    this.nearB = g.target(qw, qh, gl.LINEAR);
    const ew = Math.ceil(sw / 8);
    const eh = Math.ceil(sh / 8);
    this.wideA = g.target(ew, eh, gl.LINEAR);
    this.wideB = g.target(ew, eh, gl.LINEAR);
    this.final = g.target(sw, sh, gl.LINEAR);
  }

  consume(game: Game, events: ReadonlyArray<GameEvent>): void {
    const p = game.player;
    for (const e of events) {
      this.fx.event(e);
      if (e.t === 'spark') {
        const g = this.fx.glares[this.fx.glares.length - 1]!;
        g.x = centerX(p) + p.aimX * 8;
        g.y = centerY(p) + p.aimY * 8;
      } else if (e.t === 'jump') {
        for (let i = 0; i < 6; i++) this.fx.puff(centerX(p), p.y + p.h, (this.fx.rand() - 0.5) * 1.4, this.fx.rand() * 0.3, '#b9aec9', 16, false);
      } else if (e.t === 'heal') {
        this.fx.burst(centerX(p), centerY(p), 10, ['#8dffb0', '#e0ffe8'], 0.9, { glow: true, g: -0.03, life: 30 });
      } else if (e.t === 'discover') {
        this.fx.burst(e.x, e.y, 28, ['#fff1a8', '#ffd23c', '#ffffff'], 1.9, { glow: true, g: 0.02, life: 40 });
      } else if (e.t === 'power' && game.exit) {
        this.fx.burst(game.exit.x + 7, game.exit.y, 40, ['#8dffc0', '#e0ffe8'], 2.4, { glow: true, life: 44 });
      } else if (e.t === 'coin') {
        this.fx.puff(centerX(p) + (this.fx.rand() - 0.5) * 7, p.y + 2, 0, -0.5, '#ffe477', 14, true);
      }
    }
  }

  /** Advances view-only effects by one game tick. */
  tick(game: Game): void {
    this.fx.step();
    const p = game.player;
    const fx = this.fx;
    if (p.jetting && !p.swimming) {
      const bx = centerX(p) - p.facing * 4;
      const by = p.y + 8;
      for (let i = 0; i < 3; i++) {
        fx.puff(bx + fx.rand() * 2 - 1, by, (fx.rand() - 0.5) * 0.5 - p.vx * 0.2, 1.1 + fx.rand(), i ? '#ff8a1f' : '#fff0a0', 9 + fx.rand() * 6, true);
      }
      if (fx.rand() < 0.4) fx.puff(bx, by + 4, (fx.rand() - 0.5) * 0.4, 0.5, '#8d84a0', 26, false, 1, -0.01);
    }
    if (p.jetting && p.swimming && fx.rand() < 0.6) fx.puff(centerX(p) - p.facing * 3, p.y + 9, (fx.rand() - 0.5) * 0.6, 0.6, '#d6f4ff', 20, true, 1, -0.06);
    if (p.sucking) {
      // Streaks spiralling into the nozzle sell the vacuum even in empty air.
      const base = Math.atan2(p.aimY, p.aimX);
      for (let i = 0; i < 2; i++) {
        const a = base + (fx.rand() - 0.5) * SUCK_CONE;
        const d = 12 + fx.rand() * (game.stats.suckRange - 8);
        const life = 9;
        const x = centerX(p) + Math.cos(a) * d;
        const y = centerY(p) - 1 + Math.sin(a) * d;
        fx.puff(x, y, (-Math.cos(a) * (d - 7)) / life, (-Math.sin(a) * (d - 7)) / life, '#9fefff', life, true);
      }
    }
    for (const e of game.enemies) {
      if (e.windup > 0 && fx.rand() < 0.35) fx.puff(centerX(e) + (fx.rand() - 0.5) * e.w, e.y + fx.rand() * e.h, 0, -0.35, '#ff7a6a', 12, true);
      if (e.burn > 0 && fx.rand() < 0.5) fx.puff(centerX(e) + (fx.rand() - 0.5) * e.w, e.y + fx.rand() * 3, (fx.rand() - 0.5) * 0.3, -0.6, '#ffb23a', 16, true);
    }
    for (const s of game.sparks) fx.puff(s.x, s.y, (fx.rand() - 0.5) * 0.4, (fx.rand() - 0.5) * 0.4, '#ffcf5a', 10, true);
  }

  screenToWorld(cssX: number, cssY: number): { x: number; y: number } {
    return {
      x: (cssX * this.dpr) / this.scale + this.originX + this.offX,
      y: (cssY * this.dpr) / this.scale + this.originY + this.offY,
    };
  }

  worldToScreen(x: number, y: number): { x: number; y: number } {
    return {
      x: ((x - this.originX - this.offX) * this.scale) / this.dpr,
      y: ((y - this.originY - this.offY) * this.scale) / this.dpr,
    };
  }

  private aimCamera(game: Game, view: ViewOptions): void {
    const p = game.player;
    const w = game.world;
    const vw = this.viewW;
    const vh = this.viewH;
    const cssPerCell = this.scale / this.dpr;
    let fx: number;
    let fy: number;
    if (view.focus) {
      fx = view.focus.x;
      fy = view.focus.y;
    } else {
      fx = centerX(p) + p.aimX * 16 + p.vx * 6;
      fy = centerY(p) + p.aimY * 12 + p.vy * 4;
      // Thumbs cover the bottom of a phone, so keep the janitor above them.
      if (view.touch && this.cssH > this.cssW) fy += vh * 0.11;
      if (game.boss && !game.boss.dead) {
        fx += Math.max(-vw * 0.2, Math.min(vw * 0.2, (game.boss.x - fx) * 0.35));
        fy += Math.max(-vh * 0.14, Math.min(vh * 0.14, (game.boss.y - fy) * 0.3));
      }
    }
    const under = view.touch ? (this.cssH > this.cssW ? 190 : 90) / cssPerCell : 8;
    const over = view.hud ? 54 / cssPerCell : 0;
    const clampAxis = (target: number, size: number, world: number, before: number, after: number) => {
      const lo = -before;
      const hi = world - size + after;
      if (hi < lo) return (lo + hi) / 2;
      return Math.max(lo, Math.min(hi, target));
    };
    const tx = clampAxis(fx - vw / 2, vw, w.w, 0, 0);
    const ty = clampAxis(fy - vh / 2, vh, w.h, over, under);
    if (this.snap) {
      this.camX = tx;
      this.camY = ty;
      this.snap = false;
    } else {
      this.camX += (tx - this.camX) * 0.13;
      this.camY += (ty - this.camY) * 0.15;
    }
    let x = this.camX;
    let y = this.camY;
    if (view.shake && this.fx.shake > 0) {
      x += (this.fx.rand() - 0.5) * this.fx.shake * 0.9;
      y += (this.fx.rand() - 0.5) * this.fx.shake * 0.9;
    }
    this.originX = Math.floor(x);
    this.originY = Math.floor(y);
    this.offX = x - this.originX;
    this.offY = y - this.originY;
  }

  private fillCells(game: Game): void {
    const w = game.world;
    const out = this.cells;
    const { sw, sh, originX: ox, originY: oy } = this;
    let k = 0;
    for (let sy = 0; sy < sh; sy++) {
      const y = oy + sy;
      for (let sx = 0; sx < sw; sx++, k += 4) {
        const x = ox + sx;
        if (x < 0 || y < 0 || x >= w.w || y >= w.h) {
          out[k] = M.BEDROCK;
          out[k + 1] = (x * 7 + y * 13) & 255;
          out[k + 2] = 0;
        } else {
          const i = y * w.w + x;
          out[k] = w.mat[i]!;
          out[k + 1] = w.shade[i]!;
          out[k + 2] = w.data[i]!;
        }
        out[k + 3] = 0;
      }
    }
    const stamp = (x: number, y: number, m: number, seed: number) => {
      const sx = Math.floor(x) - ox;
      const sy = Math.floor(y) - oy;
      if (sx < 0 || sy < 0 || sx >= sw || sy >= sh) return;
      const j = (sy * sw + sx) * 4;
      const here = KIND[out[j]!]!;
      if (here !== KIND_EMPTY && here !== KIND_GAS && here !== KIND_FIRE) return;
      out[j] = m;
      out[j + 1] = (seed * 67) & 255;
      out[j + 2] = 24;
      out[j + 3] = 255;
    };
    const parts = w.particles;
    for (let i = 0; i < parts.count; i++) {
      stamp(parts.x[i]!, parts.y[i]!, parts.m[i]!, i);
      // A short tail turns a spray into a stream.
      if (parts.owner[i] !== 0 && (i & 1) === 0) stamp(parts.x[i]! - parts.vx[i]! * 0.45, parts.y[i]! - parts.vy[i]! * 0.45, parts.m[i]!, i);
    }
    const q = game.inbound;
    for (let i = 0; i < q.count; i++) if (q.m[i] !== M.EMPTY) stamp(q.x[i]!, q.y[i]!, q.m[i]!, i);
  }

  private tintOf(e: Enemy): Tint {
    if (e.flash > 2) return 'flash';
    if (e.frozen > 0) return 'frozen';
    if (e.windup > 0 && e.windup % 6 < 3) return 'wind';
    if (e.oil > 0) return 'oil';
    return 'none';
  }

  private drawSprites(game: Game, view: ViewOptions): void {
    const s = this.sctx;
    const g = this.gctx;
    s.clearRect(0, 0, this.sw, this.sh);
    g.clearRect(0, 0, this.sw, this.sh);
    const ox = this.originX;
    const oy = this.originY;
    const time = view.time;

    if (game.exit) drawDrill(s, g, game.exit, ox, oy, game.powered(), time);
    if (game.boss) {
      const feed = game.supplying();
      for (const x of SUPPLY_PIPES) drawPipe(s, g, x, 10, ox, oy, feed?.x === x, time);
    }

    for (const k of game.pickups) {
      const x = Math.round(k.x - ox);
      const y = Math.round(k.y - oy);
      if (k.kind === 'gold') {
        s.fillStyle = '#7a4d00';
        s.fillRect(x - 1, y - 1, 3, 3);
        g.fillStyle = (Math.floor(time * 7 + k.x) & 3) === 0 ? '#fffbe0' : '#ffcb2e';
        g.fillRect(x - 1, y - 1, 2, 2);
        g.fillStyle = '#e29a00';
        g.fillRect(x + 1, y, 1, 2);
        g.fillRect(x, y + 1, 1, 1);
      } else {
        s.fillStyle = '#140d1f';
        s.fillRect(x - 3, y - 4, 6, 8);
        s.fillStyle = '#38d97a';
        s.fillRect(x - 2, y - 3, 4, 6);
        g.fillStyle = '#ffffff';
        g.fillRect(x - 1, y - 1, 2, 2);
        g.fillRect(x, y - 2, 1, 4);
      }
    }

    for (const b of game.bombs) {
      const x = b.x - ox;
      const y = b.y - oy;
      disc(s, x, y, 3, '#140d1f');
      disc(s, x, y, 2, '#6b4a62');
      if (Math.floor(b.fuse / Math.max(3, b.fuse / 8)) % 2 === 0) disc(g, x, y, 1, '#ff4258');
      g.fillStyle = '#ffd25a';
      g.fillRect(Math.round(x + 1), Math.round(y - 4), 1, 1);
    }

    for (const e of game.enemies) {
      const x = e.x - ox;
      const y = e.y - oy;
      if (x < -20 || y < -20 || x > this.sw + 20 || y > this.sh + 20) continue;
      let frame = 0;
      switch (e.kind) {
        case 'slime':
          frame = !e.onGround ? 2 : e.windup > 0 || Math.floor(time * 3 + e.id) % 2 ? 1 : 0;
          break;
        case 'bat':
          frame = Math.floor(time * 9 + e.id) % 2;
          break;
        case 'beetle':
          frame = Math.abs(e.vx) > 0.1 ? Math.floor(time * 10) % 2 : 0;
          break;
        case 'shroom':
        case 'toad':
          frame = e.windup > 8 ? 1 : 0;
          break;
        case 'dummy':
          frame = 0;
          break;
        default:
          frame = Math.floor(time * 6 + e.id) % 2;
      }
      if (e.frozen > 0) frame = 0;
      const flip = e.facing < 0 && e.kind !== 'shroom' && e.kind !== 'dummy';
      const img = this.bank.enemy(e.kind, frame, flip, this.tintOf(e));
      const dx = Math.round(x + e.w / 2 - img.width / 2);
      const flyer = e.kind === 'bat' || e.kind === 'wisp' || e.kind === 'imp';
      const dy = Math.round(flyer ? y + e.h / 2 - img.height / 2 : y + e.h - img.height);
      s.drawImage(img, dx, dy);
      const lit = this.bank.enemyGlow(e.kind, frame, flip);
      if (lit && e.frozen <= 0 && e.flash <= 2) {
        g.globalAlpha = e.kind === 'imp' || e.kind === 'wisp' ? 0.72 : 1;
        g.drawImage(lit, dx, dy);
        g.globalAlpha = 1;
      }
      if (e.kind === 'dummy' && e.cd === 1) {
        g.fillStyle = '#ff9a2e';
        g.fillRect(dx + 3, dy - 5, 3, 3);
        g.fillStyle = '#fff0a0';
        g.fillRect(dx + 4, dy - 4, 1, 1);
      }
      if (e.frozen > 0) {
        g.fillStyle = '#dffbff';
        g.fillRect(dx + ((Math.floor(time * 4) * 3 + e.id) % img.width), dy + ((e.id * 5) % img.height), 1, 1);
      }
    }

    if (game.boss) drawBoss(s, g, game.boss, ox, oy, time);
    if (!view.focus && game.status !== 'dead') this.drawJanitor(game, view);

    for (const sp of game.sparks) {
      g.fillStyle = '#fff6c0';
      g.fillRect(Math.round(sp.x - ox), Math.round(sp.y - oy), 2, 2);
      line(g, sp.x - ox, sp.y - oy, sp.x - ox - sp.vx * 1.4, sp.y - oy - sp.vy * 1.4, '#ff9a2e');
    }
    this.fx.draw(s, g, ox, oy);
  }

  private drawJanitor(game: Game, view: ViewOptions): void {
    const p = game.player;
    const s = this.sctx;
    const g = this.gctx;
    if (game.status === 'dying' && Math.floor(view.time * 16) % 2) return;
    const shrink = game.status === 'exiting' && !game.boss ? Math.max(0, 1 - game.statusT / 46) : 1;
    if (shrink <= 0.05) return;
    const tank = game.run.tanks[game.run.active]!;
    let frame = 0;
    if (!p.onGround) frame = 3;
    else if (Math.abs(p.vx) > 0.18) frame = 1 + (Math.floor(p.walk / 5) % 2);
    const flip = p.facing < 0;
    const tint: Tint = p.hurt > 9 ? 'flash' : p.burn > 0 && Math.floor(view.time * 10) % 2 ? 'wind' : 'none';
    const img = this.bank.janitor(frame, flip, tint, tankColor(tank.mat));
    const x = Math.round(p.x - this.originX - (flip ? 2 : 4));
    const y = Math.round(p.y - this.originY - 4 + (p.onGround && frame === 0 && Math.floor(view.time * 2) % 2 ? 1 : 0));
    if (p.inv > 0 && p.inv < 40 && Math.floor(p.inv / 3) % 2) s.globalAlpha = 0.45;
    if (shrink < 1) s.drawImage(img, x + (img.width * (1 - shrink)) / 2, y + img.height * (1 - shrink), img.width * shrink, img.height * shrink);
    else s.drawImage(img, x, y);
    // Visor glint.
    g.fillStyle = '#9ff6ff';
    g.globalAlpha = 0.65;
    if (shrink >= 1) g.fillRect(x + (flip ? 2 : 7), y + 4, 2, 2);
    g.globalAlpha = 1;
    s.globalAlpha = 1;
    if (shrink < 1) return;

    // The hose and nozzle follow the aim.
    const cx = centerX(p) - this.originX;
    const cy = centerY(p) - this.originY;
    const kick = p.spraying ? (Math.floor(view.time * 30) % 2) * 0.8 : 0;
    const tx = cx + p.aimX * (NOZZLE + 1.5 - kick);
    const ty = cy + p.aimY * (NOZZLE + 1.5 - kick) + 0.5;
    line(s, cx + p.aimX, cy + 1, tx, ty, '#140d1f', 4);
    line(s, cx + p.aimX * 1.5, cy + 1, tx - p.aimX, ty - p.aimY, '#aab6cc', 2);
    const flare = p.sucking ? 3.4 : 1.8;
    line(s, tx - p.aimY * flare, ty + p.aimX * flare, tx + p.aimY * flare, ty - p.aimX * flare, '#140d1f', 3);
    line(s, tx - p.aimY * (flare - 0.6), ty + p.aimX * (flare - 0.6), tx + p.aimY * (flare - 0.6), ty - p.aimX * (flare - 0.6), p.sucking ? '#8df4ff' : '#ffd23c');
    if (p.spraying && tank.mat !== M.EMPTY) disc(g, tx + p.aimX * 2, ty + p.aimY * 2, 1 + (Math.floor(view.time * 24) % 2), tankColor(tank.mat));
    if (p.sucking) {
      g.globalAlpha = 0.8;
      disc(g, tx + p.aimX, ty + p.aimY, 1, '#bdf8ff');
      g.globalAlpha = 1;
    }
  }

  private lights(game: Game, view: ViewOptions): Light[] {
    const out: Light[] = [];
    const ox = this.originX;
    const oy = this.originY;
    const add = (x: number, y: number, r: number, i: number, c: readonly [number, number, number]) => {
      if (x - ox < -r || y - oy < -r || x - ox > this.sw + r || y - oy > this.sh + r) return;
      out.push({ x: x - ox, y: y - oy, r, i, c });
    };
    const p = game.player;
    if (!view.focus && game.status !== 'dead') {
      add(centerX(p), centerY(p), 100, 0.72, [1, 0.92, 0.78]);
      add(centerX(p) + p.aimX * 40, centerY(p) + p.aimY * 40, 62, 0.42, [0.86, 0.93, 1]);
      if (p.jetting) add(centerX(p), p.y + p.h + 3, 26, 0.9, [1, 0.62, 0.25]);
    }
    for (const g of this.fx.glares) add(g.x, g.y, g.r, g.power, g.color);
    if (game.exit) add(game.exit.x + game.exit.w / 2, game.exit.y - 8, 56, 0.85, game.powered() ? [0.35, 1, 0.6] : [1, 0.3, 0.38]);
    const b = game.boss;
    if (b && !b.dead) {
      add(b.x, b.y, 68, 0.7, b.phase === 2 ? [1, 0.35, 0.45] : [1, 0.5, 0.75]);
      if (b.mouth > 0.4) add(b.x + Math.cos(b.heading) * 10, b.y + Math.sin(b.heading) * 10, 46, b.mouth * 0.8, [1, 0.6, 0.2]);
    }
    for (const s of game.sparks) if (out.length < MAX_LIGHTS - 6) add(s.x, s.y, 24, 0.55, [1, 0.75, 0.35]);
    for (const e of game.enemies) {
      if (out.length >= MAX_LIGHTS) break;
      if (e.kind === 'imp' || e.kind === 'slug') add(centerX(e), centerY(e), 30, 0.7, [1, 0.5, 0.2]);
      else if (e.kind === 'wisp') add(centerX(e), centerY(e), 28, 0.6, [0.5, 0.85, 1]);
      else if (e.burn > 0) add(centerX(e), centerY(e), 26, 0.7, [1, 0.6, 0.25]);
    }
    return out.slice(0, MAX_LIGHTS);
  }

  draw(game: Game, view: ViewOptions): void {
    const theme = this.theme;
    const gl = this.glx.gl;
    if (!theme || gl.isContextLost() || !this.scene) return;
    this.aimCamera(game, view);
    this.fillCells(game);
    this.drawSprites(game, view);

    const g = this.glx;
    const { sw, sh } = this;
    g.bind(0, this.cellTex!);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, sw, sh, gl.RGBA, gl.UNSIGNED_BYTE, this.cells);
    g.bind(0, this.spriteTex!);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.sprites);
    g.bind(0, this.glowTex!);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.glow);

    // 1. Matter.
    gl.useProgram(this.pWorld);
    g.bind(0, this.cellTex!);
    g.bind(1, this.palette);
    gl.uniform1i(g.loc(this.pWorld, 'uCells'), 0);
    gl.uniform1i(g.loc(this.pWorld, 'uPalette'), 1);
    gl.uniform2i(g.loc(this.pWorld, 'uCam'), this.originX, this.originY);
    gl.uniform2i(g.loc(this.pWorld, 'uSize'), sw, sh);
    gl.uniform2f(g.loc(this.pWorld, 'uWorld'), game.world.w, game.world.h);
    gl.uniform1f(g.loc(this.pWorld, 'uTime'), view.time % 600);
    gl.uniform3f(g.loc(this.pWorld, 'uSkyTop'), ...rgb(theme.sky[0]));
    gl.uniform3f(g.loc(this.pWorld, 'uSkyBottom'), ...rgb(theme.sky[1]));
    gl.uniform3f(g.loc(this.pWorld, 'uLip'), ...rgb(theme.lip));
    g.draw(this.scene, sw, sh);

    // 2. Light bleeding off everything that glows.
    const near = this.nearA!;
    gl.useProgram(this.pDown);
    g.bind(0, this.scene.textures[1]!);
    g.bind(1, this.glowTex!);
    gl.uniform1i(g.loc(this.pDown, 'uA'), 0);
    gl.uniform1i(g.loc(this.pDown, 'uB'), 1);
    gl.uniform2f(g.loc(this.pDown, 'uTexel'), 0.75 / sw, 0.75 / sh);
    gl.uniform2f(g.loc(this.pDown, 'uTarget'), near.w, near.h);
    g.draw(near, near.w, near.h);
    this.blur(this.nearA!, this.nearB!, 2);

    const wide = this.wideA!;
    gl.useProgram(this.pDown);
    g.bind(0, near.textures[0]!);
    g.bind(1, near.textures[0]!);
    gl.uniform1i(g.loc(this.pDown, 'uA'), 0);
    gl.uniform1i(g.loc(this.pDown, 'uB'), 1);
    gl.uniform2f(g.loc(this.pDown, 'uTexel'), 1 / near.w, 1 / near.h);
    gl.uniform2f(g.loc(this.pDown, 'uTarget'), wide.w, wide.h);
    g.draw(wide, wide.w, wide.h);
    this.blur(this.wideA!, this.wideB!, 2);

    // 3. Composite at cell resolution.
    const c = this.pComposite;
    gl.useProgram(c);
    const inputs: Array<[string, WebGLTexture]> = [
      ['uScene', this.scene.textures[0]!],
      ['uEmit', this.scene.textures[1]!],
      ['uSprite', this.spriteTex!],
      ['uGlow', this.glowTex!],
      ['uNear', this.nearA!.textures[0]!],
      ['uWide', this.wideA!.textures[0]!],
    ];
    inputs.forEach(([name, tex], unit) => {
      g.bind(unit, tex);
      gl.uniform1i(g.loc(c, name), unit);
    });
    const a = theme.ambient;
    gl.uniform3f(g.loc(c, 'uAmbient'), a * 1.08, a * 1.1, a * 1.24);
    gl.uniform2f(g.loc(c, 'uSize'), sw, sh);
    const lights = this.lights(game, view);
    const pos = new Float32Array(MAX_LIGHTS * 4);
    const tint = new Float32Array(MAX_LIGHTS * 3);
    lights.forEach((l, i) => {
      pos.set([l.x, l.y, l.r, l.i], i * 4);
      tint.set(l.c, i * 3);
    });
    gl.uniform4fv(g.loc(c, 'uLights[0]'), pos);
    gl.uniform3fv(g.loc(c, 'uTints[0]'), tint);
    gl.uniform1i(g.loc(c, 'uLightCount'), lights.length);
    const p = game.player;
    const low = !view.focus && game.status === 'playing' && p.hp < game.stats.maxHp * 0.28 ? 0.16 + 0.1 * Math.sin(view.time * 6) : 0;
    gl.uniform1f(g.loc(c, 'uHurt'), view.focus ? 0 : Math.min(0.75, p.hurt / 34 + low));
    gl.uniform1f(g.loc(c, 'uFlash'), this.fx.flash);
    gl.uniform1f(g.loc(c, 'uDim'), view.dim);
    g.draw(this.final, sw, sh);

    // 4. Up to the screen.
    gl.useProgram(this.pPresent);
    g.bind(0, this.final!.textures[0]!);
    gl.uniform1i(g.loc(this.pPresent, 'uTex'), 0);
    gl.uniform2f(g.loc(this.pPresent, 'uTexSize'), sw, sh);
    gl.uniform2f(g.loc(this.pPresent, 'uOffset'), this.offX, this.offY);
    gl.uniform1f(g.loc(this.pPresent, 'uScale'), this.scale);
    gl.uniform2f(g.loc(this.pPresent, 'uCanvas'), this.canvas.width, this.canvas.height);
    g.draw(null, this.canvas.width, this.canvas.height);

    this.drawOverlay(game, view);
  }

  private blur(a: Target, b: Target, rounds: number): void {
    const g = this.glx;
    const gl = g.gl;
    gl.useProgram(this.pBlur);
    gl.uniform1i(g.loc(this.pBlur, 'uTex'), 0);
    gl.uniform2f(g.loc(this.pBlur, 'uTarget'), a.w, a.h);
    for (let i = 0; i < rounds; i++) {
      g.bind(0, a.textures[0]!);
      gl.uniform2f(g.loc(this.pBlur, 'uStep'), (1 + i * 0.6) / a.w, 0);
      g.draw(b, b.w, b.h);
      g.bind(0, b.textures[0]!);
      gl.uniform2f(g.loc(this.pBlur, 'uStep'), 0, (1 + i * 0.6) / a.h);
      g.draw(a, a.w, a.h);
    }
  }

  private drawOverlay(game: Game, view: ViewOptions): void {
    const o = this.octx;
    o.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    o.clearRect(0, 0, this.cssW, this.cssH);
    if (view.focus) return;
    const unit = this.scale / this.dpr;
    const p = game.player;

    for (const e of game.enemies) {
      if (e.hp >= e.maxHp || e.dead) continue;
      const at = this.worldToScreen(centerX(e), e.y - 4);
      const w = Math.max(20, e.w * unit);
      o.fillStyle = 'rgba(12,8,20,0.85)';
      o.fillRect(at.x - w / 2 - 1, at.y - 1, w + 2, 5);
      o.fillStyle = e.frozen > 0 ? '#9ff0ff' : e.burn > 0 ? '#ff9a2e' : e.oil > 0 ? '#b98ae0' : '#ff5a6e';
      o.fillRect(at.x - w / 2, at.y, w * Math.max(0, e.hp / e.maxHp), 3);
    }

    if (view.marker) {
      const at = this.worldToScreen(view.marker.x, view.marker.y + Math.sin(view.time * 4) * 2);
      o.save();
      o.translate(at.x, at.y);
      o.fillStyle = '#ffd53e';
      o.strokeStyle = '#140d1f';
      o.lineWidth = 3;
      o.beginPath();
      o.moveTo(-9, -12);
      o.lineTo(9, -12);
      o.lineTo(0, 2);
      o.closePath();
      o.stroke();
      o.fill();
      o.restore();
      this.edgeArrow(view.marker.x, view.marker.y, '#ffd53e', '', view);
    }

    if (view.hud && game.status === 'playing') {
      if (game.exit && !game.script) {
        if (game.powered()) this.edgeArrow(game.exit.x + 7, game.exit.y, '#6dffa0', '钻井', view);
        else {
          let best: Enemy | null = null;
          let bd = Infinity;
          for (const e of game.enemies) {
            const d = Math.hypot(centerX(e) - centerX(p), centerY(e) - centerY(p));
            if (d < bd) {
              bd = d;
              best = e;
            }
          }
          if (best) this.edgeArrow(centerX(best), centerY(best), '#ff7a8a', ENEMY_DEFS[best.kind].name, view);
        }
      }
      if (game.boss && !game.boss.dead) this.edgeArrow(game.boss.x, game.boss.y, '#ff7ab0', '大胃王', view);
    }

    o.textAlign = 'center';
    o.textBaseline = 'middle';
    o.lineJoin = 'round';
    for (const t of this.fx.texts) {
      const life = t.big ? 130 : 46;
      const rise = Math.min(t.age, 40) * (t.big ? 0.22 : 0.34);
      const at = this.worldToScreen(t.x, t.y - rise);
      const pop = t.age < 6 ? 1.35 - t.age * 0.058 : 1;
      const size = Math.round((t.big ? Math.max(14, unit * 3.4) : Math.max(11, unit * 2.6)) * pop);
      o.globalAlpha = Math.min(1, (life - t.age) / 14);
      o.font = `800 ${size}px system-ui, "Noto Sans SC", "PingFang SC", sans-serif`;
      const half = o.measureText(t.s).width / 2 + 6;
      const x = Math.max(half, Math.min(this.cssW - half, at.x));
      const y = Math.max(view.hud ? 92 : 20, at.y);
      o.lineWidth = Math.max(3, size / 4);
      o.strokeStyle = 'rgba(14,8,24,0.92)';
      o.strokeText(t.s, x, y);
      o.fillStyle = t.c;
      o.fillText(t.s, x, y);
    }
    o.globalAlpha = 1;

    if (!view.hud || game.status !== 'playing') return;
    // Fuel arc beside the janitor, only while it matters.
    if (p.fuel < game.stats.fuelMax - 1) {
      const at = this.worldToScreen(p.x + (p.facing > 0 ? -7 : p.w + 7), centerY(p));
      const f = p.fuel / game.stats.fuelMax;
      const h = 12 * unit;
      o.fillStyle = 'rgba(12,8,20,0.8)';
      o.fillRect(at.x - 3, at.y - h / 2 - 1, 6, h + 2);
      o.fillStyle = f > 0.28 ? '#ffb23a' : '#ff4a5e';
      o.fillRect(at.x - 2, at.y + h / 2 - h * f, 4, h * f);
    }
    if (view.cursor) {
      const tank = game.run.tanks[game.run.active]!;
      const { x, y } = view.cursor;
      o.lineWidth = 4;
      o.strokeStyle = 'rgba(12,8,20,0.7)';
      o.beginPath();
      o.arc(x, y, 10, 0, Math.PI * 2);
      o.stroke();
      o.lineWidth = 2;
      o.strokeStyle = 'rgba(255,255,255,0.45)';
      o.stroke();
      if (tank.amount > 0) {
        o.strokeStyle = tankColor(tank.mat);
        o.lineWidth = 3;
        o.beginPath();
        o.arc(x, y, 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, tank.amount / game.stats.tankCap));
        o.stroke();
      }
      o.fillStyle = p.sparkCd > 0 ? '#8a82a0' : '#ffe27a';
      o.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
  }

  /** An arrow clinging to the screen edge toward something off camera. */
  private edgeArrow(x: number, y: number, color: string, label: string, view: ViewOptions): void {
    const at = this.worldToScreen(x, y);
    const m = 30;
    const top = 96;
    // Keep clear of the thumb controls.
    const bottom = view.touch ? (this.cssH > this.cssW ? 268 : 176) : 92;
    if (at.x > 0 && at.x < this.cssW && at.y > 40 && at.y < this.cssH - 40) return;
    const cx = this.cssW / 2;
    const cy = this.cssH / 2;
    const px = Math.max(m, Math.min(this.cssW - m, at.x));
    const py = Math.max(top, Math.min(this.cssH - bottom, at.y));
    const a = Math.atan2(at.y - cy, at.x - cx);
    const o = this.octx;
    o.save();
    o.translate(px, py);
    o.rotate(a);
    o.fillStyle = color;
    o.strokeStyle = 'rgba(14,8,24,0.9)';
    o.lineWidth = 3;
    o.beginPath();
    o.moveTo(13, 0);
    o.lineTo(-6, -9);
    o.lineTo(-1, 0);
    o.lineTo(-6, 9);
    o.closePath();
    o.stroke();
    o.fill();
    o.restore();
    if (label) {
      o.font = '700 11px system-ui, "Noto Sans SC", sans-serif';
      o.textAlign = 'center';
      o.textBaseline = 'middle';
      const half = o.measureText(label).width / 2 + 4;
      const lx = Math.max(half, Math.min(this.cssW - half, px - Math.cos(a) * 26));
      const ly = py - Math.sin(a) * 20;
      o.lineWidth = 3;
      o.strokeStyle = 'rgba(14,8,24,0.9)';
      o.strokeText(label, lx, ly);
      o.fillStyle = color;
      o.fillText(label, lx, ly);
    }
  }

  dispose(): void {
    this.fx.clear();
    this.glx.dispose();
    this.canvas.remove();
    this.overlay.remove();
  }
}
