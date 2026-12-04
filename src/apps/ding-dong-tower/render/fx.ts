/** 特效：小费金币飞向账本、飘字、开门涟漪、气走的烟尘、完美一天的彩纸与镜头震动。 */

import { clamp, easeOut, TAU } from '../core.ts';
import { COIN, COIN_DARK, INK, SANS } from './art.ts';

interface FloatText {
  x: number;
  y: number;
  vy: number;
  life: number;
  max: number;
  text: string;
  color: string;
  size: number;
}

interface Coin {
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  tx: number;
  ty: number;
  life: number;
  max: number;
  spin: number;
}

interface Ripple {
  x: number;
  y: number;
  r0: number;
  r1: number;
  life: number;
  max: number;
  color: string;
}

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  r: number;
  color: string;
}

interface Confetti {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  rot: number;
  spin: number;
}

const CONFETTI = ['#e0563b', '#f6b93b', '#2fb7a8', '#3d6fb8', '#7a63b8', '#ffffff'];

export class Fx {
  private texts: FloatText[] = [];
  private coins: Coin[] = [];
  private ripples: Ripple[] = [];
  private puffs: Puff[] = [];
  private confetti: Confetti[] = [];
  private shakeAmt = 0;
  private shakeT = 0;
  private flashColor = '#e5484d';
  private flashAmt = 0;
  /** 金币飞向的账本位置（画布坐标） */
  targetX = 46;
  targetY = 26;
  shakeX = 0;
  shakeY = 0;

  reset(): void {
    this.texts = [];
    this.coins = [];
    this.ripples = [];
    this.puffs = [];
    this.confetti = [];
    this.shakeAmt = 0;
    this.flashAmt = 0;
    this.shakeX = 0;
    this.shakeY = 0;
  }

  text(x: number, y: number, text: string, color = INK, size = 15): void {
    this.texts.push({ x, y, vy: -34, life: 0, max: 1.05, text, color, size });
  }

  coin(x: number, y: number, count: number): void {
    const n = clamp(Math.round(count), 1, 9);
    for (let i = 0; i < n; i += 1) {
      const spread = (i - (n - 1) / 2) * 16;
      this.coins.push({
        sx: x,
        sy: y,
        cx: x + spread * 2.2,
        cy: y - 46 - Math.abs(spread),
        tx: this.targetX,
        ty: this.targetY,
        life: -i * 0.035,
        max: 0.62,
        spin: i * 1.7,
      });
    }
  }

  ripple(x: number, y: number, color: string, r1 = 26): void {
    this.ripples.push({ x, y, r0: 6, r1, life: 0, max: 0.42, color });
  }

  puff(x: number, y: number, color: string, count = 6): void {
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * TAU + 0.4;
      this.puffs.push({
        x,
        y,
        vx: Math.cos(a) * 46,
        vy: Math.sin(a) * 46 - 18,
        life: 0,
        max: 0.5,
        r: 5 + (i % 3) * 2,
        color,
      });
    }
  }

  burst(w: number, h: number, count = 60): void {
    for (let i = 0; i < count; i += 1) {
      this.confetti.push({
        x: w * (0.15 + 0.7 * ((i * 0.618) % 1)),
        y: h * 0.18,
        vx: (((i * 0.37) % 1) - 0.5) * 180,
        vy: -120 - ((i * 0.53) % 1) * 180,
        life: 0,
        max: 1.6 + ((i * 0.29) % 1) * 0.8,
        color: CONFETTI[i % CONFETTI.length],
        rot: i,
        spin: 4 + (i % 5),
      });
    }
  }

  shake(amount: number): void {
    this.shakeAmt = Math.min(14, Math.max(this.shakeAmt, amount));
  }

  flash(color: string, amount: number): void {
    this.flashColor = color;
    this.flashAmt = Math.max(this.flashAmt, amount);
  }

  update(dt: number): void {
    for (const t of this.texts) {
      t.life += dt;
      t.y += t.vy * dt;
      t.vy *= 1 - 2.2 * dt;
    }
    this.texts = this.texts.filter((t) => t.life < t.max);

    for (const c of this.coins) c.life += dt;
    this.coins = this.coins.filter((c) => c.life < c.max);

    for (const r of this.ripples) r.life += dt;
    this.ripples = this.ripples.filter((r) => r.life < r.max);

    for (const p of this.puffs) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 3 * dt;
      p.vy *= 1 - 3 * dt;
    }
    this.puffs = this.puffs.filter((p) => p.life < p.max);

    for (const c of this.confetti) {
      c.life += dt;
      c.vy += 320 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.spin * dt;
    }
    this.confetti = this.confetti.filter((c) => c.life < c.max);

    this.shakeT += dt;
    this.shakeAmt *= Math.exp(-7 * dt);
    if (this.shakeAmt < 0.2) this.shakeAmt = 0;
    this.shakeX = Math.sin(this.shakeT * 61) * this.shakeAmt;
    this.shakeY = Math.cos(this.shakeT * 47) * this.shakeAmt;
    this.flashAmt *= Math.exp(-5 * dt);
    if (this.flashAmt < 0.01) this.flashAmt = 0;
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    for (const r of this.ripples) {
      const k = r.life / r.max;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * easeOut(k), 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    for (const p of this.puffs) {
      const k = p.life / p.max;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.6 + k), 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    for (const c of this.coins) {
      if (c.life < 0) continue;
      const k = easeOut(c.life / c.max);
      const a = (1 - k) * (1 - k);
      const x = a * c.sx + 2 * (1 - k) * k * c.cx + k * k * c.tx;
      const y = a * c.sy + 2 * (1 - k) * k * c.cy + k * k * c.ty;
      const squash = Math.abs(Math.cos(c.life * 14 + c.spin));
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(0.35 + 0.65 * squash, 1);
      ctx.fillStyle = COIN_DARK;
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = COIN;
      ctx.beginPath();
      ctx.arc(0, 0, 4.6, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    for (const c of this.confetti) {
      const k = c.life / c.max;
      ctx.save();
      ctx.globalAlpha = clamp((1 - k) * 2.2, 0, 1);
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-4, -2.5, 8, 5);
      ctx.restore();
    }
    for (const t of this.texts) {
      const k = t.life / t.max;
      ctx.save();
      ctx.globalAlpha = clamp((1 - k) * 2.4, 0, 1);
      ctx.font = `800 ${t.size}px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineJoin = 'round';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    }
    if (this.flashAmt > 0) {
      ctx.save();
      ctx.globalAlpha = this.flashAmt;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }
}
