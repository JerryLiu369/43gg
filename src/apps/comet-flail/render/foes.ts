/**
 * Rank-and-file spirits of the eclipse. Each is built from separate body parts and posed from the
 * simulation state, so wind-up, strike, recovery and being knocked about all read differently.
 */
import { clamp, easeIn, easeOut, lerp } from '../mathx.ts';
import type { Enemy, EnemyKind, EnemyState } from '../types.ts';
import { TILT, blob, joint, limb, oval, paint, poly, type Ctx, type Glow, type Rim } from './draw.ts';

export interface FoeView {
  kind: EnemyKind;
  state: EnemyState;
  t: number;
  dur: number;
  face: number;
  walk: number;
  seed: number;
  moving: number;
  knock: number;
  stage: number;
  time: number;
}

export function viewOf(e: Enemy, time: number): FoeView {
  return {
    kind: e.kind,
    state: e.state,
    t: e.t,
    dur: e.dur,
    face: e.face,
    walk: e.walk,
    seed: e.seed,
    moving: clamp(Math.hypot(e.vx, e.vy) / 100, 0, 1),
    knock: Math.hypot(e.kx, e.ky),
    stage: e.stage,
    time,
  };
}

interface Pose {
  /** Anticipation 0..1, eased */
  wind: number;
  /** Strike 0..1 */
  strike: number;
  /** Follow-through weight 1..0 */
  follow: number;
}

function poseOf(v: FoeView): Pose {
  const p = v.dur > 0 ? clamp(v.t / v.dur, 0, 1) : 0;
  return {
    wind: v.state === 'windup' ? easeOut(Math.min(1, p * 1.35)) : 0,
    strike: v.state === 'act' ? easeOut(Math.min(1, p * 2.2)) : 0,
    follow: v.state === 'recover' ? 1 - easeIn(p) : 0,
  };
}

const MASKS = [
  { face: '#c8402c', trim: '#f1d38a', brow: '#1c1020' },
  { face: '#e8dcc0', trim: '#b8352a', brow: '#2c2038' },
  { face: '#2f8b7c', trim: '#eecb77', brow: '#101826' },
];

function nuoMask(ctx: Ctx, rim: Rim | null, glows: Glow[], gx: number, gy: number, seed: number, flare: number, flip: number): void {
  const m = MASKS[Math.floor(seed * MASKS.length) % MASKS.length];
  // Horns sweep up and back
  for (const side of [-1, 1] as const) {
    paint(ctx, rim, () => {
      ctx.beginPath();
      ctx.moveTo(side * 6, -8);
      ctx.quadraticCurveTo(side * 17, -12, side * 14 - 2, -23 - seed * 4);
      ctx.quadraticCurveTo(side * 10, -14, side * 2, -10);
      ctx.closePath();
    }, '#d8c9a8');
  }
  paint(ctx, rim, () => blob(ctx, [-11, -10, 0, -14, 11, -10, 12, 2, 6, 11, 0, 13, -6, 11, -12, 2]), m.face);
  ctx.strokeStyle = m.trim;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-9, -8);
  ctx.quadraticCurveTo(-4, -12, 0, -6);
  ctx.quadraticCurveTo(4, -12, 9, -8);
  ctx.stroke();
  // Angry brows, round bulging eyes, tusked grin
  ctx.strokeStyle = m.brow;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-9, -5.5);
  ctx.lineTo(-2, -2);
  ctx.moveTo(9, -5.5);
  ctx.lineTo(2, -2);
  ctx.stroke();
  for (const side of [-1, 1] as const) {
    paint(ctx, null, () => oval(ctx, side * 5, 0, 3.2, 2.8), '#fdf3d6');
    paint(ctx, null, () => oval(ctx, side * 5 + 0.8, 0.2, 1.4, 1.6), flare > 0.4 ? '#ff4030' : '#150c18');
  }
  paint(ctx, null, () => blob(ctx, [-6.5, 5, 0, 4, 6.5, 5, 3, 8.5 + flare * 3, -3, 8.5 + flare * 3]), '#190c14');
  ctx.fillStyle = '#fdf3d6';
  poly(ctx, [-5.4, 5.2, -3.4, 5, -4.6, 9]);
  ctx.fill();
  poly(ctx, [5.4, 5.2, 3.4, 5, 4.6, 9]);
  ctx.fill();
  if (flare > 0) {
    glows.push({ x: gx - 5 * flip, y: gy, r: 6 + flare * 8, color: 'red', a: flare });
    glows.push({ x: gx + 5 * flip, y: gy, r: 6 + flare * 8, color: 'red', a: flare });
  }
}

function drawImp(ctx: Ctx, v: FoeView, rim: Rim | null, glows: Glow[], ox: number, oy: number, f: number): void {
  const { wind, strike, follow } = poseOf(v);
  const run = v.state === 'move' ? v.moving : 0;
  const hop = Math.abs(Math.sin(v.walk * 1.4)) * 4 * run;
  const lean = 0.2 * run - wind * 0.45 + strike * 0.65 + follow * 0.3;
  const hipX = -wind * 5 + strike * 8;
  const hipY = -15 - hop + wind * 3 + follow * 4;
  // Whip tail
  ctx.strokeStyle = '#2b1c46';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hipX - 6, hipY + 1);
  ctx.quadraticCurveTo(hipX - 22, hipY + 6 + Math.sin(v.time * 6 + v.seed * 9) * 6, hipX - 25, hipY - 10 + Math.sin(v.time * 7) * 4);
  ctx.stroke();
  for (const side of [-1, 1] as const) {
    const ph = v.walk * 1.4 + (side > 0 ? 0 : Math.PI);
    const fx = side * 7 + Math.sin(ph) * 10 * run;
    const fy = -Math.max(0, Math.cos(ph)) * 7 * run;
    const [kx, ky] = joint(hipX + side * 3, hipY, fx, fy - 2, 10, 10, -1);
    limb(ctx, rim, hipX + side * 3, hipY, kx, ky, 4, 2.8, '#2b1c46');
    limb(ctx, rim, kx, ky, fx, fy - 2, 2.8, 2, '#21143a');
    ctx.fillStyle = '#d8c9a8';
    poly(ctx, [fx, fy - 4, fx + 7, fy - 1, fx, fy]);
    ctx.fill();
  }
  const chestX = hipX + Math.sin(lean) * 16;
  const chestY = hipY - Math.cos(lean) * 15;
  const arm = (side: 1 | -1) => {
    let hx = chestX + side * 15 + Math.sin(v.walk * 1.4 + side) * 7 * run;
    let hy = chestY + 14;
    if (wind > 0) {
      hx = lerp(hx, chestX + side * 9 - 7, wind);
      hy = lerp(hy, chestY - 21, wind);
    }
    if (strike > 0) {
      hx = lerp(chestX + side * 9 - 7, chestX + 25 + side * 4, strike);
      hy = lerp(chestY - 21, chestY + 9 + side * 3, strike);
    }
    if (follow > 0) {
      hx = lerp(hx, chestX + 17 + side * 5, follow);
      hy = lerp(hy, chestY + 16, follow);
    }
    const [ex, ey] = joint(chestX + side * 6, chestY - 1, hx, hy, 11, 12, side);
    limb(ctx, rim, chestX + side * 6, chestY - 1, ex, ey, 3.8, 2.8, '#3a2860');
    limb(ctx, rim, ex, ey, hx, hy, 2.9, 3.4, '#4a3478');
    ctx.strokeStyle = '#f0e3c4';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let c = -1; c <= 1; c += 1) {
      ctx.moveTo(hx + 1, hy + c * 2.5);
      ctx.quadraticCurveTo(hx + 7, hy + c * 3.5, hx + 8, hy + c * 3 + 4);
    }
    ctx.stroke();
  };
  arm(-1);
  // Tattered body with a ragged hem
  paint(ctx, rim, () => poly(ctx, [chestX - 11, chestY - 4, chestX, chestY - 9, chestX + 10, chestY - 3, hipX + 11, hipY + 5, hipX + 5, hipY + 1, hipX + 1, hipY + 8, hipX - 4, hipY + 2, hipX - 11, hipY + 7]), '#3a2860');
  ctx.strokeStyle = '#8a5fb8';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(chestX - 6, chestY - 2);
  ctx.lineTo(hipX + 3, hipY + 1);
  ctx.stroke();
  const headX = chestX + 5 + strike * 5;
  const headY = chestY - 12 + follow * 4;
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(lean * 0.4 + (v.knock > 130 ? -0.6 : 0));
  nuoMask(ctx, rim, glows, ox + headX * f, oy + headY, v.seed, Math.max(0.25, wind, strike), f);
  ctx.restore();
  arm(1);
  if (strike > 0 && v.t < v.dur) {
    ctx.strokeStyle = `rgba(255,226,190,${0.85 * (1 - v.t / v.dur)})`;
    ctx.lineWidth = 3;
    for (let c = 0; c < 3; c += 1) {
      ctx.beginPath();
      ctx.arc(chestX + 6, chestY + 2, 24 + c * 5, -1.25, -1.25 + strike * 2.2);
      ctx.stroke();
    }
  }
}

function drawLantern(ctx: Ctx, v: FoeView, rim: Rim | null, glows: Glow[], ox: number, oy: number, f: number): void {
  const fuse = v.state === 'fuse' ? clamp(v.t / v.dur, 0, 1) : 0;
  const float = -30 + Math.sin(v.time * 3 + v.seed * 11) * 4;
  const swell = 1 + easeIn(fuse) * 0.34;
  const flick = fuse > 0 ? (Math.sin(v.t * (18 + fuse * 40)) > 0 ? 1 : 0) : 0;
  const sway = Math.sin(v.time * 2.4 + v.seed * 5) * 0.12 + v.moving * 0.2;
  ctx.save();
  ctx.translate(0, float);
  ctx.rotate(sway);
  // Spirit wisp beneath
  ctx.fillStyle = 'rgba(255,150,90,0.55)';
  ctx.beginPath();
  ctx.moveTo(-8, 13);
  ctx.quadraticCurveTo(-3 - v.moving * 10, 26, -12 - v.moving * 16 + Math.sin(v.time * 8) * 4, 33);
  ctx.quadraticCurveTo(0, 24, 8, 13);
  ctx.fill();
  // Tassels
  for (let i = -1; i <= 1; i += 1) {
    ctx.strokeStyle = '#e8b04a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(i * 7, 15);
    ctx.quadraticCurveTo(i * 9 - v.moving * 8, 22, i * 8 + Math.sin(v.time * 5 + i) * 3 - v.moving * 13, 29);
    ctx.stroke();
  }
  ctx.scale(swell, swell);
  paint(ctx, rim, () => blob(ctx, [-18, -9, -10, -17, 10, -17, 18, -9, 18, 8, 10, 16, -10, 16, -18, 8]), flick ? '#fff0c0' : '#c8341f');
  const inner = ctx.createRadialGradient(0, 0, 1, 0, 0, 18);
  inner.addColorStop(0, flick ? '#ffffff' : '#ffd36a');
  inner.addColorStop(1, 'rgba(210,60,30,0)');
  ctx.fillStyle = inner;
  oval(ctx, 0, 0, 16, 14);
  ctx.fill();
  ctx.strokeStyle = '#6e1710';
  ctx.lineWidth = 1.1;
  for (const k of [-0.72, -0.28, 0.28, 0.72]) {
    ctx.beginPath();
    ctx.moveTo(k * 11, -15);
    ctx.quadraticCurveTo(k * 24, 0, k * 11, 15);
    ctx.stroke();
  }
  paint(ctx, rim, () => poly(ctx, [-10, -19, 10, -19, 8, -14, -8, -14]), '#2a1b24');
  paint(ctx, rim, () => poly(ctx, [-8, 13, 8, 13, 10, 18, -10, 18]), '#2a1b24');
  ctx.strokeStyle = '#2a1b24';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, -20, 5, Math.PI, 0);
  ctx.stroke();
  // Cut-paper face
  ctx.fillStyle = flick ? '#c8341f' : '#2b0b0a';
  poly(ctx, [-11, -6, -3, -2, -10, 0]);
  ctx.fill();
  poly(ctx, [11, -6, 3, -2, 10, 0]);
  ctx.fill();
  poly(ctx, [-11, 4, -6, 7, -3, 4.5, 0, 8, 3, 4.5, 6, 7, 11, 4, 6, 12, -6, 12]);
  ctx.fill();
  ctx.restore();
  // Little grasping hands
  for (const side of [-1, 1] as const) {
    const hx = side * (23 + fuse * 5);
    const hy = float + 4 + Math.sin(v.time * 6 + side) * 3 - fuse * 8;
    limb(ctx, rim, side * 16, float + 2, hx, hy, 2.6, 1.8, '#3b2036');
    paint(ctx, null, () => oval(ctx, hx, hy, 3.2, 2.8), '#5a2c3c');
  }
  glows.push({ x: ox, y: oy + float, r: 30 + fuse * 38, color: 'orange', a: 0.5 + flick * 0.5 });
  glows.push({ x: ox - 6 * f, y: oy + float - 3, r: 5, color: 'gold', a: 0.9 });
}

function drawShieldBearer(ctx: Ctx, v: FoeView, rim: Rim | null, glows: Glow[], ox: number, oy: number, f: number): void {
  const { wind, strike, follow } = poseOf(v);
  const run = v.state === 'move' ? v.moving : 0;
  const bob = Math.abs(Math.sin(v.walk)) * 2.4 * run;
  const lean = -wind * 0.22 + strike * 0.36 + follow * 0.42;
  const broken = v.stage === 1;
  // Facing expressed in the mirrored local frame
  const fx = Math.cos(v.face) * f;
  const fy = Math.sin(v.face);
  const shield = () => {
    if (broken) return;
    const push = 21 - wind * 9 + strike * 13;
    const cx = fx * push;
    const cy = -27 + fy * push * TILT - bob + follow * 8;
    const wide = 8 + Math.abs(fy) * 13;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(follow * 0.28 * (fx >= 0 ? 1 : -1));
    paint(ctx, rim, () => blob(ctx, [-wide, -22, 0, -28, wide, -22, wide * 1.12, 6, wide * 0.6, 20, 0, 24, -wide * 0.6, 20, -wide * 1.12, 6]), fy < -0.35 ? '#5b4324' : '#a8762f');
    ctx.strokeStyle = '#f2d283';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    if (fy >= -0.35) {
      const w = wide / 21;
      // Painted tiger face
      paint(ctx, null, () => blob(ctx, [-15 * w, -13, 0, -17, 15 * w, -13, 14 * w, 7, 0, 18, -14 * w, 7]), '#e0a23c');
      ctx.strokeStyle = '#25140c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-5 * w, -15);
      ctx.lineTo(0, -9);
      ctx.lineTo(5 * w, -15);
      ctx.moveTo(-14 * w, -3);
      ctx.lineTo(-8 * w, -1);
      ctx.moveTo(14 * w, -3);
      ctx.lineTo(8 * w, -1);
      ctx.moveTo(-13 * w, 4);
      ctx.lineTo(-8 * w, 3.5);
      ctx.moveTo(13 * w, 4);
      ctx.lineTo(8 * w, 3.5);
      ctx.stroke();
      for (const side of [-1, 1] as const) {
        paint(ctx, null, () => oval(ctx, side * 7 * w, -4, 4.4 * w + 0.6, 3.4), '#fff3cc');
        paint(ctx, null, () => oval(ctx, side * 7 * w, -3.6, 1.7, 2.1), '#1b0d08');
      }
      paint(ctx, null, () => blob(ctx, [-8 * w, 7, 0, 5, 8 * w, 7, 5 * w, 13 + wind * 3, -5 * w, 13 + wind * 3]), '#3a0f0a');
      ctx.fillStyle = '#fff3cc';
      poly(ctx, [-6 * w, 7, -3 * w, 6.6, -4.6 * w, 12]);
      ctx.fill();
      poly(ctx, [6 * w, 7, 3 * w, 6.6, 4.6 * w, 12]);
      ctx.fill();
    }
    ctx.restore();
    if (wind > 0.2) glows.push({ x: ox + cx * f, y: oy + cy, r: 22 + wind * 22, color: 'orange', a: wind * 0.8 });
  };
  if (fy < 0) shield();
  const hipY = -19 - bob + follow * 3;
  for (const side of [-1, 1] as const) {
    const ph = v.walk + (side > 0 ? 0 : Math.PI);
    const px = side * 11 + Math.sin(ph) * 9 * run - side * strike * 3;
    const py = -Math.max(0, Math.cos(ph)) * 5 * run;
    limb(ctx, rim, side * 7, hipY, px, py - 5, 7.4, 5.6, '#33304f');
    paint(ctx, rim, () => oval(ctx, px + 3, py - 3, 9, 5), '#191525');
  }
  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(lean);
  paint(ctx, rim, () => blob(ctx, [-18, -30, 0, -36, 18, -30, 16, -4, 10, 8, -10, 8, -16, -4]), '#47427a');
  // Lamellar plates
  ctx.strokeStyle = '#a79ad8';
  ctx.lineWidth = 0.9;
  for (let row = 0; row < 4; row += 1) {
    ctx.beginPath();
    for (let i = -3; i < 3; i += 1) ctx.arc(i * 5 + (row % 2) * 2.5 + 2.5, -22 + row * 6.5, 2.8, 0, Math.PI);
    ctx.stroke();
  }
  paint(ctx, rim, () => poly(ctx, [-15, -2, 15, -2, 12, 9, 0, 6, -12, 9]), '#8e2a24');
  for (const side of [-1, 1] as const) paint(ctx, rim, () => oval(ctx, side * 18, -27, 9, 8, side * 0.4), '#b08440');
  // Head with iron helm and two pheasant plumes
  const sway = Math.sin(v.time * 3 + v.seed * 7) * 4 - strike * 12;
  ctx.strokeStyle = '#d9503a';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(side * 5, -50);
    ctx.bezierCurveTo(side * 15, -72, side * 28 + sway, -70, side * 31 + sway * 1.5, -52);
    ctx.stroke();
  }
  paint(ctx, rim, () => oval(ctx, 0, -42, 10, 10), '#5f7d6c');
  paint(ctx, rim, () => poly(ctx, [-13, -42, -10, -53, 0, -58, 10, -53, 13, -42, 6, -46, -6, -46]), '#6a6590');
  paint(ctx, null, () => oval(ctx, 0, -58, 3, 3), '#f2d283');
  ctx.fillStyle = '#ffd86a';
  oval(ctx, fx * 3 - 3.6, -40, 1.8, 1.4);
  ctx.fill();
  oval(ctx, fx * 3 + 3.6, -40, 1.8, 1.4);
  ctx.fill();
  paint(ctx, null, () => blob(ctx, [-8, -37, 0, -34, 8, -37, 5, -28, 0, -24, -5, -28]), '#1d1830');
  ctx.restore();
  limb(ctx, rim, -fx * 4 - 14, hipY - 24, -fx * 12 - 17, hipY - 4 - wind * 12, 6.5, 5, '#47427a');
  if (broken) {
    // Without the shield the strongman swings a pair of bronze fists
    limb(ctx, rim, 14, hipY - 24, 20 + strike * 17 - wind * 12, hipY - 10 - wind * 20 + strike * 12, 6.5, 7, '#6a6590');
  } else if (fy >= 0) shield();
  if (strike > 0 && v.t < v.dur) {
    ctx.strokeStyle = `rgba(255,206,140,${0.7 * (1 - v.t / v.dur)})`;
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(-26 - i * 5, -40 + i * 15);
      ctx.lineTo(-56 - i * 9, -40 + i * 15);
      ctx.stroke();
    }
  }
}

function drawArcher(ctx: Ctx, v: FoeView, rim: Rim | null, glows: Glow[], ox: number, oy: number, f: number): void {
  const draw = v.state === 'windup' ? easeOut(Math.min(1, v.t / (v.dur * 0.75))) : 0;
  const recoil = v.state === 'recover' ? Math.max(0, 1 - v.t * 4) : 0;
  const run = v.state === 'move' ? v.moving : 0;
  const bob = Math.abs(Math.sin(v.walk * 1.2)) * 2.5 * run;
  const hipY = -18 - bob + draw * 2;
  for (const side of [-1, 1] as const) {
    const ph = v.walk * 1.2 + (side > 0 ? 0 : Math.PI);
    const px = side * (6 + draw * 5) + Math.sin(ph) * 9 * run;
    const py = -Math.max(0, Math.cos(ph)) * 6 * run;
    const [kx, ky] = joint(side * 4, hipY, px, py - 2, 10, 10, 1);
    limb(ctx, rim, side * 4, hipY, kx, ky, 3.4, 2.2, '#4d3a30');
    limb(ctx, rim, kx, ky, px, py - 2, 2, 1.6, '#d79c4a');
    ctx.strokeStyle = '#d79c4a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px, py - 2);
    ctx.lineTo(px + 7, py);
    ctx.moveTo(px, py - 2);
    ctx.lineTo(px - 4, py);
    ctx.moveTo(px, py - 2);
    ctx.lineTo(px + 4, py + 2);
    ctx.stroke();
  }
  // Layered feather cloak
  for (let layer = 3; layer >= 0; layer -= 1) {
    const y = hipY - 19 + layer * 7;
    const w = 10 + layer * 2.6;
    const flut = Math.sin(v.time * 5 + layer) * run * 2;
    paint(ctx, layer === 3 ? rim : null, () => poly(ctx, [-w - 2, y, 0, y - 7, w - 2, y, w * 0.7 - flut, y + 9, w * 0.2, y + 5, -w * 0.2, y + 11, -w * 0.65, y + 6, -w - 6 - flut - run * 4, y + 12]), layer % 2 ? '#34486b' : '#46618a');
  }
  const headY = hipY - 30;
  paint(ctx, rim, () => blob(ctx, [-13, headY - 7, -7, headY - 13, 0, headY - 9, 7, headY - 13, 13, headY - 7, 11, headY + 7, 0, headY + 12, -11, headY + 7]), '#6b7fa6');
  for (const side of [-1, 1] as const) {
    paint(ctx, rim, () => poly(ctx, [side * 6, headY - 9, side * 16, headY - 20, side * 12, headY - 6]), '#34486b');
    paint(ctx, null, () => oval(ctx, side * 5 + 1.5, headY - 1, 5.2, 5.2), '#e9dec2');
    paint(ctx, null, () => oval(ctx, side * 5 + 2, headY - 1, 3, 3), '#ffb12e');
    paint(ctx, null, () => oval(ctx, side * 5 + 2.4, headY - 1, 1.2, 1.5), '#1a0f10');
    glows.push({ x: ox + (side * 5 + 2) * f, y: oy + headY - 1, r: 7 + draw * 9, color: 'gold', a: 0.55 + draw * 0.45 });
  }
  ctx.fillStyle = '#d79c4a';
  poly(ctx, [-1, headY + 2, 4, headY + 2, 2, headY + 9]);
  ctx.fill();
  // Longbow aimed along the facing direction, string drawn with the wind-up
  const a = Math.atan2(Math.sin(v.face) * TILT, Math.cos(v.face) * f);
  const gx = Math.cos(a) * (17 - recoil * 3);
  const gy = hipY - 13 + Math.sin(a) * 12;
  limb(ctx, rim, 4, hipY - 17, gx, gy, 3.8, 2.8, '#46618a');
  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(a);
  const flex = draw * 6;
  ctx.strokeStyle = '#c98c46';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-8 - flex, -25 + flex * 0.4);
  ctx.quadraticCurveTo(8, -16, 3, 0);
  ctx.quadraticCurveTo(8, 16, -8 - flex, 25 - flex * 0.4);
  ctx.stroke();
  const pull = -8 - flex - draw * 13 + recoil * Math.sin(v.t * 70) * 4;
  ctx.strokeStyle = '#efe4c8';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-8 - flex, -25 + flex * 0.4);
  ctx.lineTo(v.state === 'windup' ? pull : -8 - flex, 0);
  ctx.lineTo(-8 - flex, 25 - flex * 0.4);
  ctx.stroke();
  if (v.state === 'windup') {
    ctx.strokeStyle = '#d9c6ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pull, 0);
    ctx.lineTo(pull + 31, 0);
    ctx.stroke();
    ctx.fillStyle = '#f1e6ff';
    poly(ctx, [pull + 38, 0, pull + 29, -4, pull + 29, 4]);
    ctx.fill();
    glows.push({ x: ox + (gx + Math.cos(a) * (pull + 34)) * f, y: oy + gy + Math.sin(a) * (pull + 34), r: 8 + draw * 14, color: 'violet', a: draw });
  }
  ctx.restore();
  if (v.state === 'windup') limb(ctx, rim, -5, hipY - 17, gx + Math.cos(a) * pull, gy + Math.sin(a) * pull, 3.6, 2.6, '#34486b');
}

function drawBrute(ctx: Ctx, v: FoeView, rim: Rim | null, glows: Glow[], ox: number, oy: number, f: number): void {
  const { wind, strike, follow } = poseOf(v);
  const run = v.state === 'move' ? v.moving : 0;
  const step = v.walk * 0.62;
  const bob = Math.abs(Math.sin(step)) * 4 * run;
  const crouch = strike * 11 + follow * 11;
  const hipY = -30 - bob + crouch * 0.7;
  const chestY = hipY - 29 + crouch * 0.4 - wind * 9;
  const chestX = 6 - wind * 10 + strike * 12 + follow * 11;
  const fist = (side: 1 | -1) => {
    let x = side * 38 + Math.sin(step + (side > 0 ? 0 : Math.PI)) * 17 * run + 6;
    let y = -9 - Math.max(0, Math.cos(step + (side > 0 ? 0 : Math.PI))) * 12 * run;
    if (wind > 0) {
      x = lerp(x, side * 18 - 8, wind);
      y = lerp(y, -112 - side * 3, wind);
    }
    if (strike > 0) {
      x = lerp(side * 18 - 8, 38 + side * 15, strike);
      y = lerp(-112, -4, strike);
    }
    if (follow > 0) {
      x = lerp(x, 38 + side * 15, follow);
      y = lerp(y, -6, follow);
    }
    const sx = chestX + side * 23;
    const sy = chestY - 8;
    const [ex, ey] = joint(sx, sy, x, y, 31, 31, wind > 0.4 ? -side : side);
    limb(ctx, rim, sx, sy, ex, ey, 12, 9, side > 0 ? '#5c4a6e' : '#43365a');
    limb(ctx, rim, ex, ey, x, y, 10, 12.5, side > 0 ? '#6a5a7c' : '#4d4064');
    paint(ctx, rim, () => blob(ctx, [x - 14, y - 6, x - 4, y - 14, x + 12, y - 9, x + 15, y + 5, x + 2, y + 12, x - 12, y + 7]), '#8b8794');
    ctx.strokeStyle = '#3b3548';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - 6, y - 8);
    ctx.lineTo(x - 1, y);
    ctx.lineTo(x + 8, y + 2);
    ctx.stroke();
    if (wind > 0.3) glows.push({ x: ox + x * f, y: oy + y, r: 18 + wind * 22, color: 'orange', a: wind * 0.85 });
  };
  fist(-1);
  for (const side of [-1, 1] as const) {
    const ph = step + (side > 0 ? Math.PI : 0);
    const px = side * 18 + Math.sin(ph) * 12 * run - 5;
    const py = -Math.max(0, Math.cos(ph)) * 8 * run;
    const [kx, ky] = joint(side * 10 - 6, hipY, px, py - 6, 18, 18, -1);
    limb(ctx, rim, side * 10 - 6, hipY, kx, ky, 12, 8, '#43365a');
    limb(ctx, rim, kx, ky, px, py - 6, 8, 7, '#4d4064');
    paint(ctx, rim, () => oval(ctx, px + 4, py - 4, 13, 6), '#2b2240');
  }
  paint(ctx, rim, () => blob(ctx, [chestX - 36, chestY - 8, chestX - 19, chestY - 33, chestX + 15, chestY - 30, chestX + 32, chestY - 6, chestX + 17, hipY + 4, -18, hipY + 8]), '#53436c');
  // Rocky mantle with moss
  const rocks: Array<[number, number, number]> = [[-22, -24, 13], [-6, -31, 15], [13, -26, 12], [-30, -9, 10]];
  rocks.forEach(([rx, ry, size], i) => {
    const x = chestX + rx;
    const y = chestY + ry;
    paint(ctx, rim, () => poly(ctx, [x - size, y + 4, x - size * 0.4, y - size * 0.8, x + size * 0.7, y - size * 0.55, x + size, y + 5, x, y + size * 0.7]), i % 2 ? '#817c8c' : '#6f6a7d');
    paint(ctx, null, () => blob(ctx, [x - size * 0.6, y - size * 0.45, x, y - size * 0.82, x + size * 0.55, y - size * 0.5, x, y - size * 0.25]), '#4e8a6a');
  });
  paint(ctx, null, () => blob(ctx, [chestX - 8, chestY - 2, chestX + 20, chestY - 6, chestX + 14, chestY + 20, chestX - 6, chestY + 18]), '#7a6690');
  // Mandrill face
  const hx = chestX + 25 + strike * 5;
  const hy = chestY - 15 + follow * 8;
  paint(ctx, rim, () => blob(ctx, [hx - 19, hy - 3, hx - 12, hy - 18, hx + 8, hy - 18, hx + 17, hy - 2, hx + 10, hy + 17, hx - 8, hy + 17]), '#2f2445');
  paint(ctx, rim, () => blob(ctx, [hx - 6, hy - 10, hx + 4, hy - 10, hx + 7, hy + 4, hx + 15, hy + 10, hx + 6, hy + 14, hx - 7, hy + 11]), '#d2452f');
  for (const side of [-1, 1] as const) {
    paint(ctx, null, () => blob(ctx, [hx + side * 6, hy - 7, hx + side * 14, hy - 3, hx + side * 12, hy + 8, hx + side * 6, hy + 5]), '#4f8fc4');
    paint(ctx, null, () => oval(ctx, hx + side * 6, hy - 8, 3, 2.2), '#ffd35a');
    glows.push({ x: ox + (hx + side * 6) * f, y: oy + hy - 8, r: 9 + wind * 10, color: 'orange', a: 0.8 });
  }
  const gape = wind * 7 + strike * 5;
  paint(ctx, null, () => blob(ctx, [hx - 8, hy + 10, hx + 3, hy + 9, hx + 13, hy + 11, hx + 7, hy + 18 + gape, hx - 4, hy + 17 + gape]), '#220d16');
  ctx.fillStyle = '#f5ead0';
  poly(ctx, [hx - 6, hy + 10, hx - 1, hy + 10, hx - 6, hy + 22]);
  ctx.fill();
  poly(ctx, [hx + 11, hy + 11, hx + 6, hy + 10, hx + 12, hy + 22]);
  ctx.fill();
  fist(1);
}

function drawDummy(ctx: Ctx, v: FoeView, rim: Rim | null): void {
  const wobble = Math.sin(v.time * 20) * Math.min(0.35, v.knock / 900) + Math.sin(v.time * 1.6 + v.seed * 7) * 0.025;
  ctx.save();
  ctx.rotate(wobble);
  limb(ctx, rim, 0, 0, 0, -22, 4, 3.4, '#6b4a2e');
  paint(ctx, rim, () => oval(ctx, 0, -1, 14, 5), '#4a3524');
  paint(ctx, rim, () => poly(ctx, [-13, -45, 13, -45, 17, -17, 9, -19, 6, -13, 0, -18, -5, -12, -9, -19, -17, -16]), '#c9a456');
  ctx.strokeStyle = '#8a6a2c';
  ctx.lineWidth = 1;
  for (let i = -10; i <= 10; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i * 0.7, -43);
    ctx.lineTo(i * 1.35, -18);
    ctx.stroke();
  }
  paint(ctx, null, () => poly(ctx, [-15, -32, 15, -32, 15.5, -27, -15.5, -27]), '#8e2a24');
  limb(ctx, rim, -12, -40, -29, -33, 3, 2, '#b8954c');
  limb(ctx, rim, 12, -40, 29, -33, 3, 2, '#b8954c');
  paint(ctx, rim, () => oval(ctx, 0, -55, 11, 12), '#efe4c8');
  ctx.strokeStyle = '#b8352a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-7, -59);
  ctx.lineTo(-2, -55);
  ctx.moveTo(7, -59);
  ctx.lineTo(2, -55);
  ctx.moveTo(-5, -49);
  ctx.quadraticCurveTo(0, -46, 5, -49);
  ctx.stroke();
  paint(ctx, rim, () => poly(ctx, [-17, -61, 0, -76, 17, -61, 0, -65]), '#a98a45');
  ctx.restore();
}

/** Draws one spirit with its feet at the local origin; `ox`/`oy` place its glows in the world */
export function drawFoe(ctx: Ctx, v: FoeView, rim: Rim | null, glows: Glow[], ox: number, oy: number): void {
  const f = Math.cos(v.face) >= 0 ? 1 : -1;
  const r = rim ? { color: rim.color, dx: rim.dx * f, dy: rim.dy } : null;
  ctx.save();
  if (v.kind !== 'lantern' && v.kind !== 'dummy') ctx.scale(f, 1);
  const localF = v.kind !== 'lantern' && v.kind !== 'dummy' ? f : 1;
  const local = v.kind === 'lantern' || v.kind === 'dummy' ? rim : r;
  switch (v.kind) {
    case 'imp':
      ctx.scale(1.12, 1.12);
      drawImp(ctx, v, local, glows, ox, oy, localF);
      break;
    case 'lantern':
      drawLantern(ctx, v, local, glows, ox, oy, localF);
      break;
    case 'shield':
      drawShieldBearer(ctx, v, local, glows, ox, oy, localF);
      break;
    case 'archer':
      ctx.scale(1.08, 1.08);
      drawArcher(ctx, v, local, glows, ox, oy, localF);
      break;
    case 'brute':
      drawBrute(ctx, v, local, glows, ox, oy, localF);
      break;
    case 'dummy':
      drawDummy(ctx, v, local);
      break;
    default:
      break;
  }
  ctx.restore();
}

export const FOE_HEIGHT: Record<EnemyKind, number> = {
  dummy: 76,
  imp: 62,
  lantern: 56,
  shield: 82,
  archer: 66,
  brute: 112,
  lion: 150,
  hound: 160,
};

/** Palette of the fragments a defeated body bursts into */
export const FOE_DEBRIS: Record<EnemyKind, string[]> = {
  dummy: ['#c9a456', '#efe4c8', '#8e2a24'],
  imp: ['#3a2860', '#c8402c', '#d8c9a8'],
  lantern: ['#c8341f', '#ffd36a', '#2a1b24'],
  shield: ['#47427a', '#a8762f', '#f2d283'],
  archer: ['#46618a', '#6b7fa6', '#d79c4a'],
  brute: ['#817c8c', '#53436c', '#4e8a6a'],
  lion: ['#8fa39a', '#5d7470', '#58ffbe'],
  hound: ['#171030', '#6a4cc0', '#ffe9b0'],
};
