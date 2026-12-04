/** 零分配特效池：火花、震波、喝彩字、彩纸。 */
import { TAU } from '../core.ts';
import { INK, SERIF } from './draw.ts';

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  gravity: number;
}

interface Ring {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  max: number;
  color: string;
  width: number;
}

interface Pop {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  max: number;
  size: number;
}

interface Paper {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  life: number;
  max: number;
  color: string;
  w: number;
  h: number;
}

const PAPER_COLORS = ['#e2ab3d', '#d8402c', '#3fb8a8', '#f4e6c8', '#f0603a'];

export class Fx {
  private readonly sparks: Spark[] = [];
  private readonly rings: Ring[] = [];
  private readonly pops: Pop[] = [];
  private readonly papers: Paper[] = [];
  private si = 0;
  private ri = 0;
  private pi = 0;
  private ci = 0;
  shake = 0;
  flash = 0;
  flashColor = '#ffffff';
  /** 只冻结角色动作的顿帧，鼓点照常滚动 */
  hitstop = 0;
  /** 减弱动态时把震屏压低 */
  shakeScale = 1;

  constructor() {
    for (let i = 0; i < 240; i += 1) this.sparks.push({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 1, color: '#fff', gravity: 0 });
    for (let i = 0; i < 18; i += 1) this.rings.push({ x: 0, y: 0, r: 0, maxR: 1, life: 0, max: 1, color: '#fff', width: 2 });
    for (let i = 0; i < 22; i += 1) this.pops.push({ x: 0, y: 0, text: '', color: '#fff', life: 0, max: 1, size: 20 });
    for (let i = 0; i < 150; i += 1) this.papers.push({ x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, life: 0, max: 1, color: '#fff', w: 6, h: 3 });
  }

  reset(): void {
    for (const s of this.sparks) s.life = 0;
    for (const r of this.rings) r.life = 0;
    for (const p of this.pops) p.life = 0;
    for (const c of this.papers) c.life = 0;
    this.shake = 0;
    this.flash = 0;
    this.hitstop = 0;
  }

  burst(x: number, y: number, count: number, color: string, speed: number, size: number, life: number, gravity = 520): void {
    for (let i = 0; i < count; i += 1) {
      const s = this.sparks[this.si];
      this.si = (this.si + 1) % this.sparks.length;
      const a = Math.random() * TAU;
      const v = speed * (0.35 + Math.random() * 0.75);
      s.x = x;
      s.y = y;
      s.vx = Math.cos(a) * v;
      s.vy = Math.sin(a) * v - speed * 0.25;
      s.max = life * (0.6 + Math.random() * 0.6);
      s.life = s.max;
      s.size = size * (0.6 + Math.random() * 0.8);
      s.color = color;
      s.gravity = gravity;
    }
  }

  ring(x: number, y: number, maxR: number, color: string, width: number, life: number): void {
    const r = this.rings[this.ri];
    this.ri = (this.ri + 1) % this.rings.length;
    r.x = x;
    r.y = y;
    r.r = maxR * 0.15;
    r.maxR = maxR;
    r.max = life;
    r.life = life;
    r.color = color;
    r.width = width;
  }

  pop(x: number, y: number, text: string, color: string, size: number, life = 0.6): void {
    const p = this.pops[this.pi];
    this.pi = (this.pi + 1) % this.pops.length;
    p.x = x;
    p.y = y;
    p.text = text;
    p.color = color;
    p.size = size;
    p.max = life;
    p.life = life;
  }

  paper(x: number, y: number, count: number, spread: number): void {
    for (let i = 0; i < count; i += 1) {
      const c = this.papers[this.ci];
      this.ci = (this.ci + 1) % this.papers.length;
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const v = spread * (0.4 + Math.random() * 0.8);
      c.x = x + (Math.random() - 0.5) * 40;
      c.y = y;
      c.vx = Math.cos(a) * v;
      c.vy = Math.sin(a) * v;
      c.rot = Math.random() * TAU;
      c.vr = (Math.random() - 0.5) * 14;
      c.max = 1.4 + Math.random() * 1.2;
      c.life = c.max;
      c.color = PAPER_COLORS[Math.floor(Math.random() * PAPER_COLORS.length)];
      c.w = 5 + Math.random() * 6;
      c.h = 3 + Math.random() * 3;
    }
  }

  kick(amount: number): void {
    this.shake = Math.max(this.shake, amount * this.shakeScale);
  }

  update(dt: number): void {
    this.shake = Math.max(0, this.shake - dt * 46 * Math.max(0.4, this.shakeScale));
    this.flash = Math.max(0, this.flash - dt * 3.2);
    this.hitstop = Math.max(0, this.hitstop - dt);
    for (const s of this.sparks) {
      if (s.life <= 0) continue;
      s.life -= dt;
      s.vy += s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 1 - Math.min(1, dt * 2.2);
    }
    for (const r of this.rings) {
      if (r.life <= 0) continue;
      r.life -= dt;
      r.r += (r.maxR - r.r) * Math.min(1, dt * 11);
    }
    for (const p of this.pops) if (p.life > 0) p.life -= dt;
    for (const c of this.papers) {
      if (c.life <= 0) continue;
      c.life -= dt;
      c.vy += 420 * dt;
      c.vx *= 1 - Math.min(1, dt * 1.4);
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const r of this.rings) {
      if (r.life <= 0) continue;
      const k = r.life / r.max;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = k * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (0.4 + k * 0.6);
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const s of this.sparks) {
      if (s.life <= 0) continue;
      const k = s.life / s.max;
      ctx.globalAlpha = Math.min(1, k * 1.5);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.size * (0.4 + k * 0.6);
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 0.035, s.y - s.vy * 0.035);
      ctx.stroke();
    }
    ctx.restore();
    for (const c of this.papers) {
      if (c.life <= 0) continue;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.globalAlpha = Math.min(1, (c.life / c.max) * 2.2);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
    for (const p of this.pops) {
      if (p.life <= 0) continue;
      const k = p.life / p.max;
      const grow = k > 0.8 ? 1 + (1 - k) * 2.2 : 1;
      ctx.save();
      ctx.translate(p.x, p.y - (1 - k) * p.size * 0.9);
      ctx.scale(grow, grow);
      ctx.globalAlpha = Math.min(1, k * 2.4);
      ctx.font = `900 ${Math.round(p.size)}px ${SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(3, p.size * 0.22);
      ctx.strokeStyle = INK;
      ctx.lineJoin = 'round';
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, 0, 0);
      ctx.restore();
    }
  }
}
