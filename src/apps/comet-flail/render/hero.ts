/** The night watcher, the vermilion scarf, the bronze chain and the fallen star. */
import { TAU, clamp, damp, easeOut, hash, lerp } from '../mathx.ts';
import { heatTier } from '../star.ts';
import type { RunState } from '../types.ts';
import { TILT, blob, drawGlow, joint, limb, mix, oval, paint, poly, type Ctx, type GlowColor, type Rim } from './draw.ts';

/** Verlet ribbon in screen-aligned world units */
export class Ribbon {
  readonly xs: number[];
  readonly ys: number[];
  private readonly px: number[];
  private readonly py: number[];
  private ready = false;

  constructor(private readonly count: number, private readonly seg: number) {
    this.xs = new Array(count).fill(0);
    this.ys = new Array(count).fill(0);
    this.px = new Array(count).fill(0);
    this.py = new Array(count).fill(0);
  }

  update(ax: number, ay: number, windX: number, windY: number, dt: number, time: number): void {
    const jumped = Math.hypot(ax - this.xs[0], ay - this.ys[0]) > 260;
    if (!this.ready || jumped) {
      for (let i = 0; i < this.count; i += 1) {
        this.xs[i] = this.px[i] = ax - i * this.seg * 0.8;
        this.ys[i] = this.py[i] = ay + i * this.seg * 0.4;
      }
      this.ready = true;
    }
    const h = Math.min(dt, 1 / 30);
    for (let i = 1; i < this.count; i += 1) {
      const vx = (this.xs[i] - this.px[i]) * 0.9;
      const vy = (this.ys[i] - this.py[i]) * 0.9;
      this.px[i] = this.xs[i];
      this.py[i] = this.ys[i];
      const flutter = Math.sin(time * 9 - i * 0.9) * 130;
      this.xs[i] += vx + (windX + flutter * 0.35) * h * h;
      this.ys[i] += vy + (windY + flutter) * h * h;
    }
    this.xs[0] = ax;
    this.ys[0] = ay;
    for (let k = 0; k < 3; k += 1) {
      for (let i = 1; i < this.count; i += 1) {
        const dx = this.xs[i] - this.xs[i - 1];
        const dy = this.ys[i] - this.ys[i - 1];
        const d = Math.hypot(dx, dy) || 1;
        this.xs[i] = this.xs[i - 1] + (dx / d) * this.seg;
        this.ys[i] = this.ys[i - 1] + (dy / d) * this.seg;
      }
    }
  }

  draw(ctx: Ctx, width: number, fill: string, edge: string): void {
    const left: number[] = [];
    const right: number[] = [];
    for (let i = 0; i < this.count; i += 1) {
      const j = Math.min(this.count - 1, i + 1);
      const k = Math.max(0, i - 1);
      const a = Math.atan2(this.ys[j] - this.ys[k], this.xs[j] - this.xs[k]) + Math.PI / 2;
      const w = width * (1 - (i / this.count) * 0.55) * (1 + Math.sin(i * 1.7) * 0.16);
      left.push(this.xs[i] + Math.cos(a) * w, this.ys[i] + Math.sin(a) * w);
      right.push(this.xs[i] - Math.cos(a) * w, this.ys[i] - Math.sin(a) * w);
    }
    ctx.beginPath();
    ctx.moveTo(left[0], left[1]);
    for (let i = 2; i < left.length; i += 2) ctx.lineTo(left[i], left[i + 1]);
    const n = this.count - 1;
    // Swallow-tail end
    ctx.lineTo((this.xs[n] + this.xs[n - 1]) / 2, (this.ys[n] + this.ys[n - 1]) / 2);
    for (let i = right.length - 2; i >= 0; i -= 2) ctx.lineTo(right[i], right[i + 1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(left[0], left[1]);
    for (let i = 2; i < left.length; i += 2) ctx.lineTo(left[i], left[i + 1]);
    ctx.stroke();
  }
}

export interface HeroPose {
  lean: number;
  handX: number;
  handY: number;
}

export interface HeroRig {
  scarfA: Ribbon;
  scarfB: Ribbon;
  lean: number;
}

export function createHeroRig(): HeroRig {
  return { scarfA: new Ribbon(10, 7.2), scarfB: new Ribbon(8, 6.4), lean: 0 };
}

/** Where the hand holding the chain is, in world draw coordinates */
export function heroPose(s: RunState, rig: HeroRig, dt: number): HeroPose {
  const h = s.hero;
  const st = s.star;
  const sx = st.x - h.x;
  const sy = (st.y - h.y) * TILT - (st.z - 30);
  const d = Math.hypot(sx, sy) || 1;
  let lean = clamp(h.vx / 900, -0.22, 0.22);
  if (st.mode === 'whirl') lean -= clamp(sx / 120, -1, 1) * (0.1 + st.heat * 0.16);
  if (h.throwAnim > 0) lean += h.facing * Math.sin(clamp(h.throwAnim / 0.34, 0, 1) * Math.PI) * 0.34;
  if (h.hurtAnim > 0) lean -= h.facing * (h.hurtAnim / 0.35) * 0.35;
  if (st.mode === 'slam') lean -= h.facing * 0.22;
  rig.lean += (lean - rig.lean) * damp(20, dt);
  const reach = st.mode === 'whirl' ? 20 : h.throwAnim > 0 ? 24 : 14;
  let handX = h.x + (sx / d) * reach + rig.lean * 24;
  let handY = h.y * TILT - 31 + (sy / d) * reach * 0.8;
  if (st.mode === 'slam') {
    handX = h.x + h.facing * 6;
    handY = h.y * TILT - 62;
  }
  if (h.catchAnim > 0) handX -= (sx / d) * h.catchAnim * 24;
  return { lean: rig.lean, handX, handY };
}

export function drawHero(ctx: Ctx, s: RunState, rig: HeroRig, pose: HeroPose, rim: Rim | null, dt: number, time: number): void {
  const h = s.hero;
  const f = h.facing;
  const speed = Math.hypot(h.vx, h.vy);
  const moving = clamp(speed / 220, 0, 1);
  const bob = Math.abs(Math.sin(h.walk)) * 2.6 * moving + Math.sin(time * 2.1) * 0.7 * (1 - moving);
  const feetY = h.y * TILT;
  const neckX = h.x + Math.sin(pose.lean) * 36;
  const neckY = feetY - Math.cos(pose.lean) * 39 - bob;
  const windX = -h.vx * 7 - f * 260;
  const windY = -h.vy * 4 + 190;
  rig.scarfA.update(neckX - f * 4, neckY + 1, windX, windY, dt, time);
  rig.scarfB.update(neckX - f * 6, neckY + 3, windX * 0.8, windY + 150, dt, time + 1.7);

  if (h.hp <= 0) {
    drawFallen(ctx, h.x, feetY, f, rig);
    return;
  }

  ctx.save();
  if (h.invuln > 0 && h.hurtAnim <= 0 && h.dashT <= 0 && s.star.mode !== 'slam' && s.phase === 'fight') {
    ctx.globalAlpha = Math.floor(time * 18) % 2 ? 0.55 : 1;
  }
  rig.scarfB.draw(ctx, 3.6, '#8e2418', '#c4452a');

  // Legs: a striding cycle with planted-foot arcs
  const hipY = feetY - 19 - bob;
  const hipX = h.x + Math.sin(pose.lean) * 14;
  for (const side of [-1, 1] as const) {
    const phase = h.walk + (side > 0 ? 0 : Math.PI);
    const stride = Math.sin(phase) * 11 * moving;
    const lift = Math.max(0, Math.cos(phase)) * 7 * moving;
    const stance = side * 6.5 * (s.star.mode === 'whirl' ? 1.55 : 1);
    const fx = h.x + stance * (1 - moving * 0.6) + (stride * (h.vx >= 0 ? 1 : -1));
    const fy = feetY - lift + side * 1.6;
    const [kx, ky] = joint(hipX + side * 3.5, hipY, fx, fy - 3, 10.5, 10.5, -f);
    limb(ctx, rim, hipX + side * 3.5, hipY, kx, ky, 4.6, 3.6, side > 0 ? '#2d3157' : '#232745');
    limb(ctx, rim, kx, ky, fx, fy - 3, 3.7, 3, side > 0 ? '#2d3157' : '#232745');
    paint(ctx, rim, () => oval(ctx, fx + f * 2.4, fy - 2, 5.6, 3.2), '#15131f');
    ctx.strokeStyle = '#c9a25a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(fx - 3, fy - 6.5);
    ctx.lineTo(fx + 3, fy - 5.5);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(h.x, hipY);
  ctx.rotate(pose.lean);
  const flare = clamp(speed / 500, 0, 1) * 9 + (s.star.mode === 'whirl' ? s.star.heat * 5 : 0);
  const localRim = rim ? rotateRim(rim, -pose.lean) : null;
  // Coat tails
  paint(ctx, localRim, () => poly(ctx, [-8, -6, -13 - flare * (f > 0 ? 1 : 0.4), 13, -5, 10, -1, 15, 3, 9, 12 + flare * (f < 0 ? 1 : 0.4), 12, 8, -6]), '#cfc4ae');
  poly(ctx, [-1.4, -4, 1.4, -4, 3, 11, -1, 15, -4, 10]);
  ctx.fillStyle = '#35305a';
  ctx.fill();
  // Torso
  paint(ctx, localRim, () => blob(ctx, [-10, -23, 10, -23, 12, -12, 8, 1, -8, 1, -12, -12]), '#e9dfc8');
  ctx.strokeStyle = '#8c7d66';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-7 * f, -22);
  ctx.quadraticCurveTo(f * 4, -14, f * 6, -3);
  ctx.stroke();
  // Sash with a bronze buckle and a swinging talisman
  paint(ctx, null, () => poly(ctx, [-9.5, -5, 9.5, -5, 9, 1.5, -9, 1.5]), '#a8321f');
  paint(ctx, null, () => oval(ctx, f * 2, -2, 3, 3), '#e0b45c');
  const swing = Math.sin(time * 5 + h.walk) * 2.5;
  paint(ctx, null, () => poly(ctx, [f * 6, 0, f * 9, 0, f * 9 + swing, 11, f * 6 + swing, 11]), '#e8c877');
  ctx.restore();

  // Rear arm braces against the chain
  const shoulderBackX = neckX - f * 7;
  const shoulderY = neckY + 4;
  const bracing = s.star.mode === 'whirl' || s.star.mode === 'slam';
  const backHandX = bracing ? pose.handX - f * 5 : h.x - f * 13 - Math.sin(h.walk) * 6 * moving;
  const backHandY = bracing ? pose.handY + 4 : feetY - 20 - bob;
  const [be0, be1] = joint(shoulderBackX, shoulderY, backHandX, backHandY, 10, 10, f);
  limb(ctx, rim, shoulderBackX, shoulderY, be0, be1, 4.4, 3.8, '#bfb39b');
  limb(ctx, rim, be0, be1, backHandX, backHandY, 4.2, 2.8, '#3a345e');

  rig.scarfA.draw(ctx, 5, '#d4402a', '#ff8a55');

  drawHead(ctx, neckX, neckY - 9, f, pose.lean, rim, h.hurtAnim > 0);

  // Bronze shoulder guard and chain arm drawn over everything
  const shX = neckX + f * 6;
  const [ex, ey] = joint(shX, shoulderY, pose.handX, pose.handY, 11.5, 11.5, -f);
  limb(ctx, rim, shX, shoulderY, ex, ey, 4.8, 4, '#e9dfc8');
  limb(ctx, rim, ex, ey, pose.handX, pose.handY, 4.4, 3.2, '#4a3b2c');
  ctx.strokeStyle = '#e0b45c';
  ctx.lineWidth = 1.2;
  for (let i = 1; i <= 3; i += 1) {
    const t = i / 4;
    const x = lerp(ex, pose.handX, t);
    const y = lerp(ey, pose.handY, t);
    const a = Math.atan2(pose.handY - ey, pose.handX - ex) + Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(a) * 4, y - Math.sin(a) * 4);
    ctx.lineTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4);
    ctx.stroke();
  }
  paint(ctx, rim, () => blob(ctx, [shX - 8, shoulderY - 3, shX, shoulderY - 9, shX + 8, shoulderY - 3, shX + 5, shoulderY + 5, shX - 5, shoulderY + 5]), '#9a7436');
  paint(ctx, null, () => oval(ctx, shX, shoulderY - 2, 2.4, 2.4), '#f3d58e');
  paint(ctx, rim, () => oval(ctx, pose.handX, pose.handY, 3.8, 3.8), '#e8c4a0');
  ctx.restore();

  if (h.shield > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255,214,130,${0.55 + Math.sin(time * 6) * 0.2})`;
    ctx.lineWidth = 1.8;
    oval(ctx, h.x, feetY - 28, 30, 40);
    ctx.stroke();
    for (let i = 0; i < 6; i += 1) {
      const a = time * 1.6 + (i * TAU) / 6;
      drawGlow(ctx, h.x + Math.cos(a) * 30, feetY - 28 + Math.sin(a) * 40, 7, 'gold', 0.9);
    }
    ctx.restore();
  }
}

function rotateRim(rim: Rim, a: number): Rim {
  return { color: rim.color, dx: rim.dx * Math.cos(a) - rim.dy * Math.sin(a), dy: rim.dx * Math.sin(a) + rim.dy * Math.cos(a) };
}

function drawHead(ctx: Ctx, x: number, y: number, f: number, lean: number, rim: Rim | null, hurt: boolean): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean * 0.55);
  const r = rim ? rotateRim(rim, -lean * 0.55) : null;
  // Hair knot behind
  paint(ctx, r, () => blob(ctx, [-f * 5, -7, -f * 14, -4, -f * 15, 7, -f * 9, 3, -f * 3, 4]), '#1c1730');
  paint(ctx, r, () => oval(ctx, 0, 0, 8.4, 8.8), '#f0cfae');
  paint(ctx, null, () => blob(ctx, [-9, 0, -8, -8, 1, -10, 9, -6, 3 + f * 2, -4, -3 * f, -3, -7 * f, 6]), '#231c38');
  // Eyes narrow when hurt
  ctx.fillStyle = '#17121f';
  oval(ctx, f * 2.4, 0.6, 1.1, hurt ? 0.4 : 1.7);
  ctx.fill();
  oval(ctx, f * 6.3, 0.6, 1, hurt ? 0.4 : 1.5);
  ctx.fill();
  // Collar of the scarf
  paint(ctx, r, () => blob(ctx, [-9, 5, 0, 8.5, 9, 5, 8, 12, -8, 12]), '#d4402a');
  // Bamboo rain hat, the silhouette that reads at any size
  paint(ctx, r, () => {
    ctx.beginPath();
    ctx.moveTo(-23, -3.5);
    ctx.quadraticCurveTo(-8, -10, -2.5, -20);
    ctx.quadraticCurveTo(0, -22.5, 2.5, -20);
    ctx.quadraticCurveTo(8, -10, 23, -3.5);
    ctx.quadraticCurveTo(0, 2.6, -23, -3.5);
    ctx.closePath();
  }, '#6d5233');
  ctx.strokeStyle = '#b99458';
  ctx.lineWidth = 0.8;
  for (let i = -3; i <= 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.quadraticCurveTo(i * 4, -9, i * 6.6, -1.6 - Math.abs(i) * 0.4);
    ctx.stroke();
  }
  ctx.strokeStyle = '#e3c27c';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-23, -3.5);
  ctx.quadraticCurveTo(0, 2.6, 23, -3.5);
  ctx.stroke();
  paint(ctx, null, () => oval(ctx, 0, -21.5, 2.6, 2), '#c0392b');
  ctx.restore();
}

function drawFallen(ctx: Ctx, x: number, y: number, f: number, rig: HeroRig): void {
  rig.scarfA.draw(ctx, 5, '#d4402a', '#ff8a55');
  limb(ctx, null, x - f * 14, y - 4, x - f * 28, y + 1, 4.5, 3, '#232745');
  limb(ctx, null, x - f * 13, y - 7, x - f * 24, y - 8, 4.5, 3, '#2d3157');
  paint(ctx, null, () => blob(ctx, [x - f * 16, y - 12, x + f * 10, y - 18, x + f * 14, y - 5, x - f * 14, y]), '#cfc4ae');
  paint(ctx, null, () => oval(ctx, x + f * 18, y - 10, 7.5, 7.5), '#e8c4a0');
  paint(ctx, null, () => blob(ctx, [x + f * 14, y - 4, x + f * 34, y - 4, x + f * 40, y + 6, x + f * 20, y + 8]), '#6d5233');
}

export function starColor(heat: number): { core: string; glow: GlowColor; trail: string } {
  const tier = heatTier(heat);
  if (tier >= 3) return { core: '#effdff', glow: 'cyan', trail: '150,228,255' };
  if (tier === 2) return { core: '#fff1cf', glow: 'orange', trail: '255,142,62' };
  if (tier === 1) return { core: '#ffe3a1', glow: 'gold', trail: '255,184,82' };
  return { core: '#ffd488', glow: 'gold', trail: '236,164,88' };
}

/** Bronze links along a sagging or whip-bent curve from hand to star */
export function drawChain(ctx: Ctx, s: RunState, hx: number, hy: number, tx: number, ty: number, length: number, electric: boolean, time: number): void {
  const st = s.star;
  const dx = tx - hx;
  const dy = ty - hy;
  const d = Math.hypot(dx, dy) || 1;
  const slack = clamp((length * 0.85 - d) / length, 0, 1);
  let cx = (hx + tx) / 2;
  let cy = (hy + ty) / 2 + slack * 46;
  if (st.mode === 'whirl') {
    // The links lag behind the direction of spin
    cx += (dy / d) * st.spin * 20 * (1 - st.heat * 0.6);
    cy -= (dx / d) * st.spin * 20 * (1 - st.heat * 0.6);
  } else if (st.mode === 'recall') {
    cx += Math.sin(time * 38) * 9;
    cy += Math.cos(time * 31) * 9;
  }
  const arc = d * (1 + slack * 0.25);
  const n = Math.max(6, Math.min(90, Math.round(arc / 6.2)));
  let px = hx;
  let py = hy;
  for (let i = 1; i <= n; i += 1) {
    const t = i / n;
    const u = 1 - t;
    const x = u * u * hx + 2 * u * t * cx + t * t * tx;
    const y = u * u * hy + 2 * u * t * cy + t * t * ty;
    const a = Math.atan2(y - py, x - px);
    const mx = (x + px) / 2;
    const my = (y + py) / 2;
    if (i % 2) {
      ctx.strokeStyle = '#2b1d12';
      ctx.lineWidth = 3.6;
      oval(ctx, mx, my, 4.5, 2.9, a);
      ctx.stroke();
      ctx.strokeStyle = st.heat > 0.65 ? mix('#d9a85a', '#fff0c8', (st.heat - 0.65) * 2.6) : '#d9a85a';
      ctx.lineWidth = 1.7;
      oval(ctx, mx, my, 4.5, 2.9, a);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#2b1d12';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(mx - Math.cos(a) * 3.6, my - Math.sin(a) * 3.6);
      ctx.lineTo(mx + Math.cos(a) * 3.6, my + Math.sin(a) * 3.6);
      ctx.stroke();
      ctx.strokeStyle = '#f0c978';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    px = x;
    py = y;
  }
  if (electric) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(160,215,255,0.8)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    const frame = Math.floor(time * 22);
    for (let i = 1; i < 12; i += 1) {
      const t = i / 12;
      const u = 1 - t;
      const j = (hash(frame + i * 7.3) - 0.5) * 18;
      ctx.lineTo(u * u * hx + 2 * u * t * cx + t * t * tx - (dy / d) * j, u * u * hy + 2 * u * t * cy + t * t * ty + (dx / d) * j);
    }
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.restore();
  }
}

/** The meteor itself, drawn in the emissive pass */
export function drawStar(ctx: Ctx, x: number, y: number, radius: number, heat: number, vx: number, vy: number, time: number, scale = 1): void {
  const c = starColor(heat);
  const speed = Math.hypot(vx, vy * TILT);
  const r = radius * scale;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawGlow(ctx, x, y, r * (3.6 + heat * 2), c.glow, 0.38 + heat * 0.24);
  drawGlow(ctx, x, y, r * 1.8, c.glow, 0.5 + heat * 0.18);
  // Flame tongues stream away from the direction of travel
  const back = Math.atan2(-vy * TILT, -vx);
  const stretch = clamp(speed / 1500, 0, 1.2);
  for (let i = 0; i < 7; i += 1) {
    const wob = Math.sin(time * (13 + i * 2.7) + i * 2.1);
    const a = speed > 120 ? back + (i - 3) * 0.3 + wob * 0.12 : (i * TAU) / 7 + time * 1.4;
    const len = r * (1.35 + stretch * (2.6 - Math.abs(i - 3) * 0.55) + heat * 0.7 + wob * 0.25);
    ctx.fillStyle = `rgba(${c.trail},${0.34 + heat * 0.2})`;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a - 1.25) * r * 0.82, y + Math.sin(a - 1.25) * r * 0.82);
    ctx.quadraticCurveTo(x + Math.cos(a - 0.25) * len * 0.8, y + Math.sin(a - 0.25) * len * 0.8, x + Math.cos(a + wob * 0.16) * len, y + Math.sin(a + wob * 0.16) * len);
    ctx.quadraticCurveTo(x + Math.cos(a + 0.35) * len * 0.62, y + Math.sin(a + 0.35) * len * 0.62, x + Math.cos(a + 1.25) * r * 0.82, y + Math.sin(a + 1.25) * r * 0.82);
    ctx.fill();
  }
  ctx.restore();

  // A four-point flare keeps it reading as a star even when it hangs at rest
  const spin = time * (2 + heat * 11);
  const pulse = 1 + Math.sin(time * 5.3) * 0.09;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i += 1) {
    const a = 0.2 + (i * TAU) / 4 + Math.sin(time * 0.9) * 0.08;
    const len = r * (i % 2 ? 2.15 : 2.75) * pulse * (1 + heat * 0.45);
    const w = r * 0.3;
    ctx.fillStyle = `rgba(${c.trail},0.44)`;
    poly(ctx, [x + Math.cos(a - 1.57) * w, y + Math.sin(a - 1.57) * w, x + Math.cos(a) * len, y + Math.sin(a) * len, x + Math.cos(a + 1.57) * w, y + Math.sin(a + 1.57) * w]);
    ctx.fill();
  }
  ctx.restore();

  const hot = heatTier(heat) >= 3;
  // Broken crystal horns jut out of the rock at uneven angles
  for (const [turn, reach, half] of [[0.15, 1.62, 0.34], [1.35, 1.36, 0.28], [2.3, 1.74, 0.3], [3.85, 1.44, 0.36], [5.05, 1.58, 0.26]]) {
    const a = spin * 0.6 + turn;
    paint(
      ctx,
      null,
      () => poly(ctx, [x + Math.cos(a - half) * r * 0.82, y + Math.sin(a - half) * r * 0.82, x + Math.cos(a + 0.09) * r * reach, y + Math.sin(a + 0.09) * r * reach, x + Math.cos(a + half) * r * 0.82, y + Math.sin(a + half) * r * 0.82]),
      hot ? '#bdeeff' : '#ffc56a',
    );
  }

  // Molten rock
  const edge: number[] = [];
  for (let i = 0; i < 14; i += 1) {
    const a = spin * 0.6 + (i * TAU) / 14;
    const k = 0.92 + hash(i + 3) * 0.26;
    edge.push(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k);
  }
  blob(ctx, edge);
  const body = ctx.createRadialGradient(x - r * 0.22, y - r * 0.28, 0, x, y, r * 1.12);
  body.addColorStop(0, '#fffdf4');
  body.addColorStop(0.28, c.core);
  body.addColorStop(0.58, hot ? '#6fd2ff' : '#f58a30');
  body.addColorStop(0.84, hot ? '#3172c8' : '#a83418');
  body.addColorStop(1, hot ? '#1d2d68' : '#431016');
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = `rgba(${c.trail},0.95)`;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Scorched crust and crevices cover the skin and burn away as the star heats
  const crust = Math.max(0, 1 - heat * 1.15);
  if (crust > 0.02) {
    const at = (turn: number, dist: number) => [x + Math.cos(spin + turn) * r * dist, y + Math.sin(spin + turn) * r * dist];
    for (const shape of [
      [-0.35, 1.0, 0.2, 1.08, 0.85, 1.02, 1.5, 1.06, 2.05, 0.96, 1.55, 0.62, 1.2, 0.7, 0.8, 0.34, 0.3, 0.66],
      [3.55, 1.02, 4.1, 1.06, 4.55, 0.98, 4.3, 0.66, 3.85, 0.74],
    ]) {
      const slab: number[] = [];
      for (let i = 0; i < shape.length; i += 2) slab.push(...at(shape[i], shape[i + 1]));
      poly(ctx, slab);
      ctx.fillStyle = `rgba(62,18,28,${0.84 * crust})`;
      ctx.fill();
    }
    ctx.strokeStyle = `rgba(104,28,22,${0.85 * crust})`;
    ctx.lineWidth = 1.3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const crack of [[0.8, 0.34, 2.9, 0.24, 2.6, 0.62, 3.05, 0.92], [5.25, 0.96, 5.5, 0.6, 5.05, 0.42]]) {
      const [sx, sy] = at(crack[0], crack[1]);
      ctx.moveTo(sx, sy);
      for (let i = 2; i < crack.length; i += 2) {
        const [px, py] = at(crack[i], crack[i + 1]);
        ctx.lineTo(px, py);
      }
    }
    ctx.stroke();
  }

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawGlow(ctx, x, y, r * (0.9 + heat * 0.35), 'white', 0.22 + heat * 0.32);
  // Shards of the broken star circle it once it is hot
  if (heat > 0.28) {
    for (let i = 0; i < 4; i += 1) {
      const a = -spin * 0.7 + (i * TAU) / 4;
      const ox = x + Math.cos(a) * r * 1.75;
      const oy = y + Math.sin(a) * r * 0.9;
      ctx.fillStyle = c.core;
      poly(ctx, [ox, oy - 3.4, ox + 2.2, oy, ox, oy + 3.4, ox - 2.2, oy]);
      ctx.fill();
    }
  }
  ctx.restore();
}

export interface TrailPoint {
  x: number;
  y: number;
  t: number;
  heat: number;
}

export function drawTrail(ctx: Ctx, trail: TrailPoint[], now: number, width: number): void {
  if (trail.length < 3) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const life = 0.2;
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = 1; i < trail.length; i += 1) {
      const a = trail[i - 1];
      const b = trail[i];
      const age = (now - b.t) / life;
      if (age >= 1) continue;
      if (Math.hypot(b.x - a.x, b.y - a.y) > 140) continue;
      const k = easeOut(1 - age);
      const c = starColor(b.heat);
      ctx.strokeStyle = pass === 0 ? `rgba(${c.trail},${0.2 * k})` : `rgba(255,246,224,${0.34 * k * k * (0.35 + b.heat)})`;
      ctx.lineWidth = width * (pass === 0 ? 1.75 : 0.45) * k;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}
