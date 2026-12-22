// 把一帧世界画到画布上。顺序就是光的顺序：灯光打在纸上，远景薄纸、道具的影子、小人，最后是灯芯的眩光。
import { anchorOf, lightRadius, VIEW_H, VIEW_W, type GameEvent, type Rect, type Room, type World } from '../engine.ts';
import { bake, drawScissors, seeded, type Palette, type Sprite } from './art.ts';
import { bakeBackdrop, bakePaper, FAR_H, FAR_W } from './backdrop.ts';
import { createLook, drawHero, drawPieces, moveLook, type HeroLook } from './hero.ts';
import { PALETTES } from './palettes.ts';

type Ctx = CanvasRenderingContext2D;
type Speck = { x: number; y: number; vx: number; vy: number; t: number; life: number; size: number; color: string; kind: 'dust' | 'petal' | 'ring' | 'drop' };
const TAU = Math.PI * 2;

const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

export class Scene {
  readonly canvas: HTMLCanvasElement;
  private c: Ctx;
  private paper: CanvasPattern;
  private far = new Map<number, HTMLCanvasElement[]>();
  private sprites = new Map<string, Sprite>();
  private walls: { image: HTMLCanvasElement; x: number; y: number; w: number; h: number }[] = [];
  private room: Room | null = null;
  private p: Palette = PALETTES[0];
  private specks: Speck[] = [];
  private trail: { x: number; y: number; t: number }[] = [];
  private motes = Array.from({ length: 46 }, (_, i) => ({ x: (i * 379) % VIEW_W, y: (i * 617) % VIEW_H, s: 0.6 + (i % 5) * 0.35, k: i }));
  look: HeroLook = createLook(0, 0);
  scale = 1;
  ox = 0;
  oy = 0;
  private dpr = 1;
  shake = 0;
  calm = false;
  private spin = 0;
  private clock = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d', { alpha: false })!;
    this.paper = this.c.createPattern(bakePaper(), 'repeat')!;
  }

  /** 画不动时降内部分辨率，构图和操作坐标都不变 */
  quality = 1;
  private size: [number, number, number] = [1, 1, 1];

  setQuality(quality: number) {
    if (quality === this.quality) return;
    this.quality = quality;
    this.resize(...this.size);
  }

  resize(width: number, height: number, dpr: number) {
    this.size = [width, height, dpr];
    this.dpr = Math.min(dpr, 2, Math.sqrt(3.4e6 / Math.max(1, width * height))) * this.quality;
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.scale = Math.min(width / VIEW_W, height / VIEW_H);
    this.ox = (width - VIEW_W * this.scale) / 2;
    this.oy = (height - VIEW_H * this.scale) / 2;
    this.sprites.clear();
    if (this.room) this.bakeWalls(this.room);
  }

  /** 画布上的像素换算成镜头内坐标 */
  toView(px: number, py: number) {
    return { x: (px - this.ox) / this.scale, y: (py - this.oy) / this.scale };
  }

  setRoom(room: Room, world: World) {
    this.p = PALETTES[room.act];
    if (this.room !== room) {
      if (this.room?.act !== room.act) {
        this.sprites.clear();
        for (const act of this.far.keys()) if (act !== room.act) this.far.delete(act);
      }
      this.room = room;
      this.bakeWalls(room);
      this.specks = [];
    }
    if (!this.far.has(room.act)) this.far.set(room.act, bakeBackdrop(room.act, this.p));
    this.look = createLook(world.hero.x, world.hero.y);
    this.trail = [];
  }

  dispose() {
    this.far.clear();
    this.sprites.clear();
    this.walls = [];
    this.canvas.width = this.canvas.height = 1;
  }

  private bakeWalls(room: Room) {
    const res = this.scale * this.dpr;
    this.walls = room.walls.map((r, i) => {
      const pad = 16;
      const h = Math.min(r.h, room.h - r.y + 60);
      const image = document.createElement('canvas');
      image.width = Math.ceil((r.w + pad * 2) * res);
      image.height = Math.ceil((h + pad * 2) * res);
      const c = image.getContext('2d')!;
      c.scale(res, res);
      c.translate(pad, pad);
      drawWall(c, { ...r, h }, this.p, i + room.act * 10);
      return { image, x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: h + pad * 2 };
    });
  }

  private sprite(art: string, w: number, h: number, d: number) {
    const key = `${art}|${Math.round(w)}|${Math.round(h)}|${d}`;
    let s = this.sprites.get(key);
    if (!s) {
      s = bake(art, w, h, d, this.p, this.scale * this.dpr * (1 + d * 0.8));
      this.sprites.set(key, s);
    }
    return s;
  }

  react(events: GameEvent[], world: World) {
    const p = this.p;
    const burst = (n: number, x: number, y: number, power: number, kind: Speck['kind'], colors: string[]) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, v = (40 + Math.random() * 200) * power;
        this.specks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60 * power, t: 0, life: 0.4 + Math.random() * 0.7, size: 1.5 + Math.random() * 3, color: colors[i % colors.length], kind });
      }
    };
    for (const e of events) {
      if (e.kind === 'land' || e.kind === 'catch') {
        this.look.squash = Math.max(this.look.squash, 0.3 + e.power * 0.9);
        burst(Math.round(3 + e.power * 14), e.x, e.y, 0.35 + e.power * 0.5, 'dust', [p.ink]);
        if (e.kind === 'catch') this.specks.push({ x: e.x, y: e.y, vx: 0, vy: 0, t: 0, life: 0.45, size: 90, color: p.core, kind: 'ring' });
      } else if (e.kind === 'launch') {
        this.shake = Math.max(this.shake, e.power * 7);
        this.specks.push({ x: e.x, y: e.y, vx: 0, vy: 0, t: 0, life: 0.5, size: 60 + e.power * 130, color: p.core, kind: 'ring' });
        burst(12, e.x, e.y, 0.8, 'petal', [p.glass[0], p.glass[1], p.core]);
      } else if (e.kind === 'jump') {
        this.look.squash = -0.35;
        burst(4, e.x, e.y, 0.3, 'dust', [p.ink]);
      } else if (e.kind === 'star' || e.kind === 'oil' || e.kind === 'mark') burst(30, e.x, e.y, 1.3, 'petal', [p.glass[0], p.glass[1], p.glass[2], p.core]);
      else if (e.kind === 'splash' || e.kind === 'leap') burst(Math.round(8 + e.power * 18), e.x, e.y, 0.6 + e.power * 0.7, 'drop', ['#dffcff', '#7fd4ff']);
      else if (e.kind === 'die') { this.shake = 9; burst(24, e.x, e.y, 1, 'petal', ['#e8381e', '#ffc94a', p.ink]); }
      else if (e.kind === 'press') this.specks.push({ x: world.lamp.x, y: world.lamp.y, vx: 0, vy: 0, t: 0, life: 0.3, size: 120, color: p.core, kind: 'ring' });
    }
  }

  draw(world: World, dt: number, extra: { deadFor: number; wonFor: number; dawn?: number; ghost?: { x: number; y: number } | null }) {
    const { c, p } = this;
    const { room, lamp, hero } = world;
    this.clock += dt;
    const time = this.clock;
    const s = this.scale * this.dpr;
    this.shake *= Math.exp(-dt * 11);
    const jolt = this.calm ? 0 : this.shake;
    const camX = world.camX + Math.sin(time * 83) * jolt;
    const camY = world.camY + Math.cos(time * 71) * jolt;
    const left = -this.ox / this.scale, top = -this.oy / this.scale;
    const viewW = this.canvas.width / s, viewH = this.canvas.height / s;
    const dawn = extra.dawn ?? 0;

    // 灯光。灯油越少光圈越小，火苗自己会抖
    const flicker = 1 + Math.sin(time * 13) * 0.008 + Math.sin(time * 31 + 2) * 0.006;
    const R = lightRadius(world) * flicker;
    const lx = lamp.x - camX, ly = lamp.y - camY;
    c.setTransform(s, 0, 0, s, this.ox * this.dpr, this.oy * this.dpr);
    if (dawn >= 1) {
      const g = c.createLinearGradient(0, top, 0, top + viewH);
      g.addColorStop(0, '#ffd9b8'); g.addColorStop(0.55, '#fff3dc'); g.addColorStop(1, '#ffdcc0');
      c.fillStyle = g;
    } else {
      const g = c.createRadialGradient(lx, ly, 0, lx, ly, R * 1.55);
      g.addColorStop(0, p.core);
      g.addColorStop(0.13, mix(p.core, p.mid, 0.45));
      g.addColorStop(0.34, p.mid);
      g.addColorStop(0.57, mix(p.mid, p.edge, 0.72));
      g.addColorStop(0.645, p.edge);
      g.addColorStop(0.7, mix(p.edge, p.dark, 0.72));
      g.addColorStop(1, p.dark);
      c.fillStyle = g;
    }
    c.fillRect(left, top, viewW, viewH);

    // 月窗：平行光，不靠灯也亮
    for (const m of dawn >= 1 ? [] : room.moons ?? []) {
      const g = c.createRadialGradient(m.x - camX, m.y - camY, 0, m.x - camX, m.y - camY, m.r * 1.12);
      g.addColorStop(0, 'rgba(206,228,255,.62)'); g.addColorStop(0.8, 'rgba(160,196,245,.46)'); g.addColorStop(0.9, 'rgba(140,180,240,.36)'); g.addColorStop(1, 'rgba(120,160,230,0)');
      c.fillStyle = g;
      c.fillRect(m.x - camX - m.r * 1.2, m.y - camY - m.r * 1.2, m.r * 2.4, m.r * 2.4);
      c.strokeStyle = 'rgba(230,240,255,.35)'; c.lineWidth = 2;
      c.beginPath(); c.arc(m.x - camX, m.y - camY, m.r, 0, TAU); c.stroke();
    }

    // 远景薄纸
    const far = this.far.get(room.act)!;
    far.forEach((image, i) => {
      const g = 0.03 + i * 0.045;
      const follow = 0.12 + i * 0.16;
      let x = -(camX * follow) + (VIEW_W - FAR_W) / 2 + g * (VIEW_W / 2 - lx);
      const y = -(camY * follow * 0.22) + (VIEW_H - FAR_H) / 2 + g * (VIEW_H / 2 - ly);
      x = ((x - left) % FAR_W + FAR_W) % FAR_W + left - FAR_W;
      c.globalAlpha = room.act === 5 ? 0.3 + i * 0.12 : 0.26 + i * 0.1;
      c.globalCompositeOperation = room.act === 5 ? 'source-over' : 'multiply';
      for (; x < left + viewW; x += FAR_W) if (x + FAR_W > left) c.drawImage(image, x, y, FAR_W, FAR_H);
    });
    c.globalAlpha = 1;

    // 纸纹
    c.globalCompositeOperation = 'multiply';
    c.save();
    c.translate(-camX, -camY);
    c.fillStyle = this.paper;
    c.globalAlpha = dawn >= 1 ? 0.42 : 0.9;
    c.fillRect(left + camX, top + camY, viewW, viewH);
    c.restore();
    c.globalCompositeOperation = 'source-over';

    c.save();
    c.translate(-camX, -camY);
    this.drawWater(world, time);
    this.drawThreads(world);
    for (const w of this.walls) if (w.x < camX + VIEW_W + 200 && w.x + w.w > camX - 200 && w.y < camY + VIEW_H + 200 && w.y + w.h > camY - 200) {
      c.drawImage(w.image, w.x, w.y, w.w, w.h);
      if (dawn < 1) {
        c.strokeStyle = rgba(p.mid, 0.5); c.lineWidth = 2;
        c.beginPath(); c.moveTo(w.x + 18, w.y + 16); c.lineTo(w.x + w.w - 18, w.y + 16); c.stroke();
      }
    }
    this.drawExit(world, time, extra.wonFor);
    // 远的先画，贴近幕布的压在上面
    room.shades.map((sh, i) => [sh.d, i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => this.drawShade(world, i, time));
    this.spin += dt * (1.5 + Math.hypot(lamp.vx, lamp.vy) / 90);
    room.marks?.forEach(([x, y], i) => this.drawStand(x, y, i <= world.mark, time));
    if (!world.star) this.drawPinwheel(room.star[0], room.star[1], time);
    room.oils?.forEach(([x, y], i) => { if (!world.oilTaken[i]) this.drawOil(x, y, time); });
    this.drawTrail(world, dt);
    if (extra.ghost) {
      c.save(); c.globalAlpha = 0.34; c.fillStyle = p.ink;
      c.beginPath(); c.arc(extra.ghost.x, extra.ghost.y - 43, 9, 0, TAU); c.fill();
      c.beginPath(); c.moveTo(extra.ghost.x - 5, extra.ghost.y - 36); c.lineTo(extra.ghost.x + 5, extra.ghost.y - 36); c.lineTo(extra.ghost.x + 11, extra.ghost.y); c.lineTo(extra.ghost.x - 11, extra.ghost.y); c.fill();
      c.restore();
    }
    if (world.status === 'dead') drawPieces(c, hero.x, hero.y, hero.vx, extra.deadFor);
    else {
      if (dt > 0) moveLook(this.look, world, Math.min(dt, 0.04));
      drawHero(c, this.look, world, world.status === 'won' ? Math.max(0, 1 - extra.wonFor * 2.4) : 1 - hero.dark * 0.55);
    }
    this.drawSpecks(dt);
    this.drawChase(world, time, left, top, viewW, viewH);
    c.restore();
    // 小人快被黑暗吃掉时，四周往里合。灯画在黑暗之上，落脚处也留个影，好把灯追上去救人
    if (hero.dark > 0.02 && world.status === 'play') {
      const hx = hero.x - camX, hy = hero.y - 24 - camY;
      const r = 60 + (1 - hero.dark) * 420;
      const g = c.createRadialGradient(hx, hy, r * 0.55, hx, hy, r + 260);
      g.addColorStop(0, 'rgba(4,2,10,0)'); g.addColorStop(1, `rgba(4,2,10,${hero.dark * 0.62})`);
      c.fillStyle = g; c.fillRect(left, top, viewW, viewH);
    }
    if (dawn < 1) this.drawLamp(world, lx, ly, R, time);
    else this.drawGuest(lx, ly, lamp.vx, time);
    this.drawMotes(lx, ly, R, time, dt, camX, camY);
  }

  private drawThreads(world: World) {
    const { c, p } = this;
    world.room.shades.forEach((s, i) => {
      if (s.d < 0.05 || s.kind === 'moth') return;
      const [ax, ay] = anchorOf(world, i);
      const x = world.cur[i * 4], y = world.cur[i * 4 + 1] + (s.kind === 'plat' ? 4 : world.cur[i * 4 + 3] / 2);
      c.strokeStyle = rgba(p.ink, 0.34); c.lineWidth = 1.3;
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(x, y); c.stroke();
      c.fillStyle = rgba(p.ink, 0.5); c.beginPath(); c.arc(ax, ay, 4, 0, TAU); c.fill();
      c.fillStyle = p.core; c.beginPath(); c.arc(ax, ay, 1.6, 0, TAU); c.fill();
    });
    world.room.shades.forEach((s, i) => {
      if (s.kind !== 'moth') return;
      const [ax, ay] = anchorOf(world, i);
      c.setLineDash([3, 9]); c.strokeStyle = rgba(p.ink, 0.28); c.lineWidth = 1.5;
      c.beginPath(); c.arc(s.x, s.y, s.leash ?? 260, 0, TAU); c.stroke(); c.setLineDash([]);
      c.strokeStyle = rgba(p.ink, 0.4); c.beginPath(); c.moveTo(s.x, s.y); c.quadraticCurveTo((s.x + ax) / 2, Math.max(s.y, ay) + 30, ax, ay); c.stroke();
      c.fillStyle = p.ink; c.beginPath(); c.arc(s.x, s.y, 4, 0, TAU); c.fill();
    });
  }

  private drawShade(world: World, i: number, time: number) {
    const { c } = this;
    const s = world.room.shades[i];
    if (s.kind === 'water') return;
    const x = world.cur[i * 4], y = world.cur[i * 4 + 1], w = world.cur[i * 4 + 2], h = world.cur[i * 4 + 3];
    if (y > world.camY + VIEW_H + 160 || y + h < world.camY - 160 || x - w > world.camX + VIEW_W + 160 || x + w < world.camX - 160) return;
    if (s.kind === 'moth') {
      this.drawMoth(world, i, x, y, w, h, time);
      return;
    }
    const sp = this.sprite(s.art, s.w, s.h, s.d);
    const k = w / s.w;
    const res = sp.res;
    const spin = s.art === 'burr' ? time * 0.9 + i : 0;
    c.save();
    c.translate(x, y + (spin ? h / 2 : 0));
    if (spin) { c.rotate(spin); c.translate(0, -h / 2); }
    // 站上去的影子会微微一沉
    if (world.hero.on === i) c.translate(0, Math.min(3, Math.abs(world.hero.liftY) / 200));
    c.drawImage(sp.image, -(sp.w / 2 + sp.pad) * k, -sp.pad * k, sp.image.width / res * k, sp.image.height / res * k);
    c.restore();
    if (s.kind === 'plat' && s.art[0] !== '字') {
      // 能站的那条边始终清楚，不管半影多宽
      this.drawEdge(world, x, y, w);
    }
  }

  /** 灯下是黑边，灯外翻成一道微光，还没走到也能先看好落脚处 */
  private drawEdge(world: World, x: number, y: number, w: number) {
    const { c, p } = this;
    const away = Math.hypot(x - world.lamp.x, y - world.lamp.y) / lightRadius(world);
    const outside = world.room.act === 5 ? 0 : Math.min(1, Math.max(0, (away - 0.8) / 0.25));
    c.fillStyle = rgba(p.ink, 0.95);
    c.beginPath(); c.roundRect(x - w / 2, y, w, 3.5, 2); c.fill();
    if (outside) {
      c.fillStyle = rgba(p.mid, outside * 0.62);
      c.beginPath(); c.roundRect(x - w / 2, y - 1, w, 3, 1.5); c.fill();
    }
  }

  private drawMoth(world: World, i: number, x: number, y: number, w: number, h: number, time: number) {
    const { c, p } = this;
    const at = i * 4;
    const speed = Math.hypot(world.moths[at + 2], world.moths[at + 3]);
    const flap = 0.8 + 0.2 * Math.sin(time * (9 + speed / 14) + i);
    const sp = this.sprite('wing', w / 2 / (w / world.room.shades[i].w), world.room.shades[i].h, 0.12);
    const k = w / world.room.shades[i].w;
    for (const side of [1, -1]) {
      c.save();
      c.translate(x, y);
      c.scale(side, 0.72 + 0.28 * flap);
      c.drawImage(sp.image, -sp.pad * k, -sp.pad * k, sp.image.width / sp.res * k, sp.image.height / sp.res * k);
      c.restore();
    }
    c.fillStyle = p.ink;
    c.beginPath(); c.ellipse(x, y + h * 0.3, w * 0.035 + 3, h * 0.36, 0, 0, TAU); c.fill();
    c.strokeStyle = p.ink; c.lineWidth = 2;
    for (const side of [-1, 1]) { c.beginPath(); c.moveTo(x, y + 3); c.quadraticCurveTo(x + side * 5, y - 9, x + side * 15, y - 12); c.stroke(); }
    this.drawEdge(world, x, y, w);
  }

  private drawWater(world: World, time: number) {
    const { c } = this;
    world.room.shades.forEach((s, i) => {
      if (s.kind !== 'water') return;
      const x = world.cur[i * 4], w = world.cur[i * 4 + 2], h = world.cur[i * 4 + 3], y = world.cur[i * 4 + 1] + h / 2;
      c.save();
      c.beginPath(); c.ellipse(x, y, w / 2, h / 2, 0, 0, TAU);
      c.globalCompositeOperation = 'multiply';
      const g = c.createRadialGradient(x, y - h * 0.2, 0, x, y, Math.max(w, h) / 2);
      g.addColorStop(0, '#9fe8ff'); g.addColorStop(0.72, '#4aaef2'); g.addColorStop(1, '#2b6fd6');
      c.fillStyle = g; c.fill();
      c.clip();
      // 焦散的光网，跟着影子一起放大
      c.globalCompositeOperation = 'screen';
      c.lineWidth = 2.2; c.strokeStyle = 'rgba(200,250,255,.4)';
      for (let k = 0; k < 6; k++) {
        c.beginPath();
        for (let u = -1; u <= 1.01; u += 0.08) {
          const yy = y - h / 2 + (k + 0.5) * h / 6 + Math.sin(u * 8 + time * 1.6 + k * 1.7) * h * 0.035 + Math.sin(u * 17 - time * 2.1 + k) * h * 0.017;
          c.lineTo(x + u * w / 2, yy);
        }
        c.stroke();
      }
      for (let k = 0; k < 7; k++) {
        const u = (k * 0.37 + time * 0.09 * (1 + k % 3)) % 1;
        c.beginPath(); c.arc(x + Math.sin(k * 2.4) * w * 0.36 + Math.sin(time * 2 + k) * 6, y + h / 2 - u * h, 3 + k % 3 * 2, 0, TAU); c.stroke();
      }
      c.restore();
      c.strokeStyle = 'rgba(226,253,255,.85)'; c.lineWidth = 3;
      c.beginPath(); c.ellipse(x, y, w / 2, h / 2, 0, 0, TAU); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 7; c.lineCap = 'round';
      c.beginPath(); c.ellipse(x, y, w / 2 - 17, h / 2 - 17, 0, Math.PI * 1.1, Math.PI * 1.36); c.stroke();
    });
  }

  private drawExit(world: World, time: number, wonFor: number) {
    const { c, p } = this;
    const [x, y] = world.room.exit;
    c.save();
    c.translate(x, y);
    const open = 0.55 + 0.05 * Math.sin(time * 2) + Math.min(0.4, wonFor * 1.4);
    c.fillStyle = p.ink;
    c.beginPath(); c.moveTo(-40, 0); c.lineTo(-40, -76); c.quadraticCurveTo(-38, -112, 0, -116); c.quadraticCurveTo(38, -112, 40, -76); c.lineTo(40, 0); c.closePath(); c.fill();
    const g = c.createLinearGradient(0, -106, 0, 0);
    g.addColorStop(0, '#fff8dc'); g.addColorStop(1, p.glass[1]);
    c.fillStyle = g;
    c.beginPath(); c.moveTo(-32, 0); c.lineTo(-32, -74); c.quadraticCurveTo(-30, -104, 0, -107); c.quadraticCurveTo(30, -104, 32, -74); c.lineTo(32, 0); c.closePath(); c.fill();
    c.save(); c.clip();
    for (const side of [-1, 1]) {
      c.fillStyle = '#c92f20';
      c.beginPath(); c.moveTo(0, -110); c.lineTo(side * 34, -110); c.lineTo(side * 34, 0);
      c.lineTo(side * (34 - 16 * (1 - open) - 2), 0);
      c.quadraticCurveTo(side * (32 - 20 * (1 - open)), -40, side * (34 * open * 0.6), -78);
      c.quadraticCurveTo(side * 4, -96, 0, -110); c.fill();
      c.strokeStyle = 'rgba(90,10,16,.6)'; c.lineWidth = 2;
      for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(side * (9 + k * 9), -108); c.quadraticCurveTo(side * (22 + k * 4), -60, side * (27 + k * 3), 0); c.stroke(); }
    }
    c.restore();
    c.fillStyle = p.glass[0]; c.beginPath(); c.arc(0, -111, 6, 0, TAU); c.fill();
    c.globalCompositeOperation = 'lighter';
    const halo = c.createRadialGradient(0, -52, 8, 0, -52, 150);
    halo.addColorStop(0, 'rgba(255,214,130,.34)'); halo.addColorStop(1, 'rgba(255,190,90,0)');
    c.fillStyle = halo; c.fillRect(-150, -202, 300, 300);
    c.restore();
  }

  private drawPinwheel(x: number, y: number, time: number) {
    const { c, p } = this;
    c.save();
    c.translate(x, y + Math.sin(time * 2.2) * 4);
    c.strokeStyle = p.ink; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 42); c.stroke();
    c.globalCompositeOperation = 'lighter';
    const halo = c.createRadialGradient(0, 0, 4, 0, 0, 60);
    halo.addColorStop(0, 'rgba(255,236,170,.4)'); halo.addColorStop(1, 'rgba(255,220,130,0)');
    c.fillStyle = halo; c.fillRect(-60, -60, 120, 120);
    c.globalCompositeOperation = 'source-over';
    c.rotate(this.spin);
    for (let i = 0; i < 6; i++) {
      c.rotate(TAU / 6);
      c.fillStyle = ['#ffd552', '#fff3cf', '#ee4a2c'][i % 3];
      c.strokeStyle = p.ink; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(20, -4, 24, -18); c.quadraticCurveTo(10, -22, 0, 0); c.fill(); c.stroke();
    }
    c.fillStyle = p.ink; c.beginPath(); c.arc(0, 0, 3.6, 0, TAU); c.fill();
    c.restore();
  }

  /** 灯座：黄铜小台，点亮后留一朵火 */
  private drawStand(x: number, y: number, lit: boolean, time: number) {
    const { c, p } = this;
    c.save();
    c.translate(x, y);
    c.fillStyle = p.ink; c.strokeStyle = p.glass[0]; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-15, 0); c.lineTo(15, 0); c.lineTo(5, -9); c.lineTo(4, -44); c.lineTo(17, -52); c.lineTo(-17, -52); c.lineTo(-4, -44); c.lineTo(-5, -9); c.closePath(); c.fill(); c.stroke();
    if (lit) {
      c.globalCompositeOperation = 'lighter';
      const g = c.createRadialGradient(0, -66, 3, 0, -66, 90);
      g.addColorStop(0, 'rgba(255,220,130,.6)'); g.addColorStop(1, 'rgba(255,170,60,0)');
      c.fillStyle = g; c.fillRect(-90, -156, 180, 180);
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = '#ffd35c'; c.beginPath(); c.moveTo(Math.sin(time * 9) * 2, -86); c.quadraticCurveTo(11, -64, 0, -54); c.quadraticCurveTo(-11, -64, Math.sin(time * 9) * 2, -86); c.fill();
    }
    c.restore();
  }

  private drawOil(x: number, y: number, time: number) {
    const { c } = this;
    c.save();
    c.translate(x, y + Math.sin(time * 2.6 + x) * 5);
    c.globalCompositeOperation = 'lighter';
    const halo = c.createRadialGradient(0, 0, 4, 0, 0, 74);
    halo.addColorStop(0, 'rgba(255,200,80,.55)'); halo.addColorStop(1, 'rgba(255,150,40,0)');
    c.fillStyle = halo; c.fillRect(-74, -74, 148, 148);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#ffc23a'; c.strokeStyle = '#7a2a0a'; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(0, -24); c.bezierCurveTo(6, -9, 16, 0, 14, 10); c.arc(0, 10, 14, 0, Math.PI); c.bezierCurveTo(-16, 0, -6, -9, 0, -24); c.fill(); c.stroke();
    c.fillStyle = '#fff6cf'; c.beginPath(); c.ellipse(-5, 9, 3, 6, 0.3, 0, TAU); c.fill();
    c.restore();
  }

  private drawTrail(world: World, dt: number) {
    const { c } = this;
    const h = world.hero;
    if (world.status === 'play' && h.on === -1 && Math.hypot(h.vx, h.vy) > 640) this.trail.push({ x: h.x, y: h.y - 24, t: 0 });
    for (const q of this.trail) q.t += dt;
    this.trail = this.trail.filter(q => q.t < 0.32);
    // 收成一条越来越细的红绸，速度和方向一眼能读
    c.strokeStyle = '#ff5a32'; c.lineCap = 'round';
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1], b = this.trail[i], u = 1 - b.t / 0.32;
      if (Math.hypot(a.x - b.x, a.y - b.y) > 90) continue;
      c.globalAlpha = u * 0.42; c.lineWidth = 22 * u;
      c.lineCap = 'butt';
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    }
    c.globalAlpha = 1;
  }

  private drawSpecks(dt: number) {
    const { c } = this;
    this.specks = this.specks.filter(q => (q.t += dt) < q.life);
    for (const q of this.specks) {
      const u = q.t / q.life;
      c.globalAlpha = 1 - u;
      if (q.kind === 'ring') {
        c.strokeStyle = q.color; c.lineWidth = 5 * (1 - u) + 0.5; c.globalAlpha = (1 - u) * 0.75;
        c.beginPath(); c.arc(q.x, q.y, q.size * (1 - (1 - u) ** 3), 0, TAU); c.stroke();
        continue;
      }
      q.vy += (q.kind === 'petal' ? 260 : q.kind === 'drop' ? 900 : 120) * dt;
      q.vx *= 1 - dt * 2.4; q.vy *= 1 - dt * (q.kind === 'petal' ? 2.4 : 0.8);
      q.x += q.vx * dt; q.y += q.vy * dt;
      c.fillStyle = q.color;
      c.beginPath();
      if (q.kind === 'petal') c.ellipse(q.x, q.y, q.size * 1.7, q.size * (0.4 + 0.6 * Math.abs(Math.sin(q.t * 9 + q.size * 5))), q.t * 6 + q.size, 0, TAU);
      else c.arc(q.x, q.y, q.size * (1 - u * 0.5), 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  private drawChase(world: World, time: number, left: number, top: number, viewW: number, viewH: number) {
    const chase = world.room.chase;
    if (!chase) return;
    const { c, p } = this;
    const line = world.chaseLine;
    const x0 = left + world.camX, y0 = top + world.camY;
    if (chase.dir === 'up') {
      c.fillStyle = '#06030a';
      c.beginPath(); c.moveTo(x0, y0 + viewH + 10);
      for (let x = x0; x <= x0 + viewW + 14; x += 14) {
        const lick = Math.max(0, Math.sin(x * 0.021 + time * 1.5) * Math.sin(x * 0.0083 - time * 0.9)) ** 2;
        c.lineTo(x, line + 6 + Math.sin(x * 0.03 + time * 3) * 6 - lick * 26);
      }
      c.lineTo(x0 + viewW + 14, y0 + viewH + 10); c.fill();
      c.strokeStyle = 'rgba(224,31,156,.65)'; c.lineWidth = 2.5; c.beginPath();
      for (let x = x0; x <= x0 + viewW + 14; x += 14) c.lineTo(x, line + 12 + Math.sin(x * 0.03 + time * 3) * 6);
      c.stroke();
      return;
    }
    // 剪刀咬过的幕布：锯齿状的黑边一口一口推过来
    c.fillStyle = '#06030a';
    c.beginPath(); c.moveTo(x0 - 10, y0 - 10);
    c.lineTo(line - 26, y0 - 10);
    for (let k = 0, y = y0 - 10; y < y0 + viewH + 60; k++, y += 34) c.lineTo(line - (k % 2 ? 4 : 34), y);
    c.lineTo(x0 - 10, y0 + viewH + 60); c.fill();
    c.strokeStyle = 'rgba(224,31,156,.7)'; c.lineWidth = 2.5; c.beginPath();
    for (let k = 0, y = y0 - 10; y < y0 + viewH + 60; k++, y += 34) c.lineTo(line - (k % 2 ? 4 : 34), y);
    c.stroke();
    for (const [dy, size, ph] of [[0.24, 300, 0], [0.62, 380, 1.4]]) {
      c.save();
      c.translate(line - size * 0.42, y0 + viewH * dy + Math.sin(time * 1.3 + ph) * 30);
      c.shadowColor = rgba(p.glass[0], 0.7); c.shadowBlur = 14;
      drawScissors(c, size, 0.07 + 0.34 * Math.abs(Math.sin(time * 5.2 + ph)), { ...p, ink: '#1b0a14' });
      c.restore();
    }
  }

  private drawLamp(world: World, x: number, y: number, R: number, time: number) {
    const { c, p } = this;
    const press = Math.max(0, (1 - world.lamp.D) / 0.32);
    c.save();
    c.globalCompositeOperation = 'screen';
    const g = c.createRadialGradient(x, y, 0, x, y, R * 0.62);
    g.addColorStop(0, rgba(p.core, 0.72 + press * 0.2)); g.addColorStop(0.12, rgba(p.core, 0.34)); g.addColorStop(0.4, rgba(p.mid, 0.12)); g.addColorStop(1, rgba(p.mid, 0));
    c.fillStyle = g; c.fillRect(x - R, y - R, R * 2, R * 2);
    c.restore();
    // 火苗
    const sway = Math.sin(time * 9) * 2 - world.lamp.vx * 0.012;
    const lift = 27 - press * 5 + Math.sin(time * 17) * 1.6;
    c.fillStyle = '#ffb02e';
    c.beginPath(); c.moveTo(x + sway, y - lift); c.bezierCurveTo(x + 6 + sway * 0.5, y - 11, x + 12, y - 2, x + 9, y + 6); c.arc(x, y + 6, 9, 0, Math.PI); c.bezierCurveTo(x - 12, y - 2, x - 6 + sway * 0.5, y - 11, x + sway, y - lift); c.fill();
    c.fillStyle = '#fffdf0'; c.beginPath(); c.ellipse(x, y + 4, 5.5, 9.5, 0, 0, TAU); c.fill();
    c.strokeStyle = rgba(p.ink, 0.6); c.lineWidth = 2; c.beginPath(); c.arc(x, y, 21 - press * 5, 0.2, Math.PI - 0.2); c.stroke();
    c.strokeStyle = `rgba(255,246,214,${0.2 + press * 0.2})`; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, R, 0, TAU); c.stroke();
  }

  /** 天亮以后不用灯了。手边换成一只放了线的纸蛾 */
  private drawGuest(x: number, y: number, vx: number, time: number) {
    const { c } = this;
    const sp = this.sprite('wing', 34, 30, 0.1);
    c.save();
    c.translate(x, y + Math.sin(time * 3) * 7);
    c.rotate(Math.max(-0.5, Math.min(0.5, vx / 1400)));
    for (const side of [1, -1]) {
      c.save(); c.scale(side * (0.45 + 0.55 * Math.abs(Math.sin(time * 9))), 1);
      c.drawImage(sp.image, -sp.pad, -sp.pad, sp.image.width / sp.res, sp.image.height / sp.res);
      c.restore();
    }
    c.fillStyle = this.p.ink; c.beginPath(); c.ellipse(0, 12, 3, 14, 0, 0, TAU); c.fill();
    c.restore();
  }

  private drawMotes(lx: number, ly: number, R: number, time: number, dt: number, camX: number, camY: number) {
    const { c } = this;
    for (const m of this.motes) {
      m.x += Math.sin(time * 0.4 + m.k) * 9 * dt; m.y -= (5 + m.s * 4) * dt;
      const x = ((m.x - camX * 0.7) % VIEW_W + VIEW_W) % VIEW_W, y = ((m.y - camY * 0.7) % VIEW_H + VIEW_H) % VIEW_H;
      const near = 1 - Math.hypot(x - lx, y - ly) / R;
      if (near <= 0) continue;
      c.globalAlpha = near * 0.75; c.fillStyle = '#fffbe8';
      c.beginPath(); c.arc(x, y, m.s, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  }
}

function mix(a: string, b: string, t: number) {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((x >> sh) & 255) * (1 - t) + ((y >> sh) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

/** 固定台面：贴在幕上的厚皮影，灯走到背后时窗格会亮 */
function drawWall(c: Ctx, r: Rect, p: Palette, seed: number) {
  const rnd = seeded(seed * 31 + Math.round(r.w + r.x));
  const { w, h } = r;
  c.fillStyle = p.ink;
  c.beginPath(); c.roundRect(0, 0, w, h, h < 80 ? 6 : 3); c.fill();
  const hole = (path: () => void, tint: string, a: number) => {
    c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.beginPath(); path(); c.fill();
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = a; c.fillStyle = tint; c.beginPath(); path(); c.fill(); c.globalAlpha = 1;
  };
  // 顶边一条回纹花边
  const n = Math.max(2, Math.floor((w - 20) / 26));
  const gap = (w - 20) / n;
  if (h > 34) for (let i = 0; i < n; i++) {
    const x = 10 + i * gap + 4;
    if (i % 2) hole(() => { c.moveTo(x, 20); c.quadraticCurveTo(x + (gap - 8) / 2, 7, x + gap - 8, 20); c.quadraticCurveTo(x + (gap - 8) / 2, 31, x, 20); }, p.glass[1], 0.75);
    else hole(() => c.arc(x + (gap - 8) / 2, 19, 4, 0, TAU), p.glass[0], 0.9);
  }
  // 台子里的窗格
  if (h > 150 && w > 110) {
    const cols = Math.max(1, Math.floor(w / 150)), cw = w / cols;
    for (let row = 0; row * 138 + 170 < h; row++) for (let i = 0; i < cols; i++) {
      const x = i * cw + cw / 2, y = 112 + row * 138, kind = Math.floor(rnd() * 3), s = 36;
      const tint = p.glass[Math.floor(rnd() * 3)];
      if (kind === 0) for (let k = 0; k < 8; k++) hole(() => { const a = k / 8 * TAU; c.moveTo(x + Math.cos(a) * 8, y + Math.sin(a) * 8); c.quadraticCurveTo(x + Math.cos(a - 0.36) * s, y + Math.sin(a - 0.36) * s, x + Math.cos(a) * s * 1.2, y + Math.sin(a) * s * 1.2); c.quadraticCurveTo(x + Math.cos(a + 0.36) * s, y + Math.sin(a + 0.36) * s, x + Math.cos(a) * 8, y + Math.sin(a) * 8); }, tint, 0.6);
      else if (kind === 1) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) hole(() => c.roundRect(x + a * 25 - 10, y + b * 25 - 10, 20, 20, (a + b) % 2 ? 10 : 2), tint, 0.55);
      else for (let k = 0; k < 3; k++) hole(() => { const q = 14 + k * 13; c.arc(x, y + 14, q, Math.PI, 0); c.arc(x, y + 14, q - 7, 0, Math.PI, true); }, tint, 0.6);
    }
  }
}
