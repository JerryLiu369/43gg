/**
 * 武生：靠旗、翎子、铠甲、长枪的多部件骨骼角色。
 * 每个招式都是「蓄力（预读下一板）→ 爆发（敲中瞬间）→ 收招（惯性回落）」三段曲线。
 */
import { TAU, easeInOut, easeOut } from '../core.ts';
import { GOLD, GOLD_DEEP, INK, IVORY, JADE, VERMILION, circle, ik, limb, paint, poly, rrect, smooth, type Pt } from './draw.ts';

export type HeroMove = 'idle' | 'thrust' | 'cleave' | 'pose' | 'guard' | 'flourish' | 'hurt' | 'down' | 'finale';

export interface HeroPose {
  lean: number;
  crouch: number;
  lunge: number;
  lift: number;
  spear: number;
  push: number;
  raise: number;
  flags: number;
  head: number;
  spin: number;
  kneel: number;
  trail: number;
}

export interface HeroAnim {
  move: HeroMove;
  /** 当前招式已经过了多久（秒） */
  t: number;
  dur: number;
  /** 即将到来那一板所在的道，-1 表示没有 */
  pre: number;
  /** 0..1 蓄力程度 */
  preAmt: number;
  time: number;
  glow: number;
  flash: number;
  /** 舞花累计转角 */
  spin: number;
}

const IDLE: HeroPose = { lean: 0.07, crouch: 0.12, lunge: 0, lift: 0, spear: -0.52, push: 0, raise: 0, flags: 0.15, head: 0, spin: 0, kneel: 0, trail: 0 };

const PEAK: Record<HeroMove, Partial<HeroPose>> = {
  idle: {},
  thrust: { lean: 0.36, crouch: 0.3, lunge: 46, spear: 0.03, push: 62, flags: 0.5, trail: 1 },
  cleave: { lean: 0.5, crouch: 0.34, lunge: 26, spear: 0.62, push: 34, raise: 0.1, flags: 0.8, trail: 1 },
  pose: { lean: -0.06, crouch: 0.05, lift: 1, spear: -1.5, push: -8, flags: 1, head: -0.12, trail: 0.6 },
  guard: { lean: 0.14, crouch: 0.52, spear: 0.12, push: 22, raise: 0.2, flags: 0.35, trail: 0.7 },
  flourish: { lean: 0.1, crouch: 0.22, raise: 0.85, flags: 0.7 },
  hurt: { lean: -0.38, crouch: 0.25, lunge: -30, spear: -1.0, head: -0.35, flags: -0.2 },
  down: { lean: 0.5, crouch: 0.9, kneel: 1, spear: -1.45, push: -30, head: 0.45, flags: -0.3 },
  finale: { lean: -0.1, lift: 1, raise: 1, spear: -1.57, flags: 1, head: -0.2, trail: 0.5 },
};

/** 预读下一板时的蓄力姿态：板=收枪、鼓=举枪、锣=沉身、钹=压枪 */
const PRE: Array<Partial<HeroPose>> = [
  { lean: -0.1, crouch: 0.32, spear: 0.04, push: -34, flags: 0 },
  { lean: -0.16, crouch: 0.2, spear: -2.25, raise: 1, flags: 0.1 },
  { lean: 0, crouch: 0.46, spear: -1.05, push: -10, flags: -0.1 },
  { lean: 0.1, crouch: 0.38, spear: 0.32, push: -12, raise: 0.1 },
];

function mix(a: HeroPose, b: Partial<HeroPose>, k: number): HeroPose {
  const out: HeroPose = { ...a };
  for (const key of Object.keys(b) as Array<keyof HeroPose>) {
    const v = b[key];
    if (typeof v === 'number') out[key] = a[key] + (v - a[key]) * k;
  }
  return out;
}

/** 爆发在 16% 处到位，其余全是惯性收招 */
function attackCurve(u: number): number {
  if (u <= 0) return 0;
  if (u < 0.16) return easeOut(u / 0.16);
  return 1 - easeInOut((u - 0.16) / 0.84);
}

export function computeHeroPose(a: HeroAnim): HeroPose {
  const breath = Math.sin(a.time * 2.1);
  let base: HeroPose = { ...IDLE, lean: IDLE.lean + breath * 0.015, crouch: IDLE.crouch + breath * 0.02, spear: IDLE.spear + Math.sin(a.time * 1.7) * 0.03 };
  if (a.pre >= 0 && a.move !== 'down' && a.move !== 'finale') base = mix(base, PRE[a.pre], easeInOut(a.preAmt));
  if (a.move === 'idle') return base;
  const v = attackCurve(a.t / a.dur);
  const pose = mix(base, PEAK[a.move], v);
  if (a.move === 'flourish') {
    pose.spin = a.spin;
    pose.spear = -0.4;
  }
  return pose;
}

function boot(ctx: CanvasRenderingContext2D, fx: number, fy: number): void {
  poly(ctx, [
    [fx - 9, fy - 13],
    [fx + 9, fy - 13],
    [fx + 18, fy - 3],
    [fx + 18, fy],
    [fx - 10, fy],
    [fx - 10, fy - 5],
  ]);
  paint(ctx, '#171012', INK, 2);
  rrect(ctx, fx - 10, fy - 4.5, 28, 5, 1.5);
  paint(ctx, IVORY, INK, 1.4);
}

function flag(ctx: CanvasRenderingContext2D, bx: number, by: number, ang: number, len: number, fill: string): void {
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(ang);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -len);
  ctx.stroke();
  poly(ctx, [
    [0, -len * 0.98],
    [30, -len * 0.74],
    [21, -len * 0.52],
    [31, -len * 0.3],
    [0, -len * 0.12],
  ]);
  paint(ctx, fill, INK, 2);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(8, -len * 0.88);
  ctx.lineTo(17, -len * 0.52);
  ctx.lineTo(9, -len * 0.22);
  ctx.stroke();
  circle(ctx, 11, -len * 0.55, 4.2);
  paint(ctx, GOLD, INK, 1);
  ctx.restore();
}

function feather(ctx: CanvasRenderingContext2D, hx: number, hy: number, ang: number, len: number, bend: number): void {
  const tx = hx + Math.sin(ang) * len;
  const ty = hy - Math.cos(ang) * len;
  const mx = hx + Math.sin(ang - bend) * len * 0.55;
  const my = hy - Math.cos(ang - bend) * len * 0.55;
  for (const [color, width] of [[INK, 5.4], ['#d8b46a', 2.6]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.quadraticCurveTo(mx, my, tx, ty);
    ctx.stroke();
  }
  circle(ctx, tx, ty, 5);
  paint(ctx, JADE, INK, 1.2);
  circle(ctx, tx, ty, 2);
  paint(ctx, GOLD, INK, 0);
}

export function drawHero(ctx: CanvasRenderingContext2D, x: number, groundY: number, unit: number, p: HeroPose, time: number, glowAmt: number): void {
  ctx.save();
  ctx.translate(x + p.lunge * unit, groundY);
  ctx.scale(unit, unit);
  ctx.lineJoin = 'round';

  if (glowAmt > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, -130, 10, 0, -130, 190);
    g.addColorStop(0, 'rgba(255,206,110,0.55)');
    g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.globalAlpha = glowAmt;
    ctx.fillStyle = g;
    ctx.fillRect(-200, -330, 400, 360);
    ctx.restore();
  }

  const hipX = 0;
  const hipY = -112 + p.crouch * 30 + p.kneel * 42;
  const shX = hipX + Math.sin(p.lean) * 78;
  const shY = hipY - Math.cos(p.lean) * 78;
  const headX = shX + Math.sin(p.lean + p.head) * 32;
  const headY = shY - Math.cos(p.lean + p.head) * 32;
  const footB: Pt = [-40, 0];
  const footF: Pt = [26, -p.lift * 46];
  const kneeB = ik(hipX - 6, hipY, footB[0], footB[1] - 12, 56, 56, -1);
  const kneeF = ik(hipX + 6, hipY, footF[0], footF[1] - 12, 56, 56, -1);

  const ang = p.spear + p.spin;
  const dir: Pt = [Math.cos(ang), Math.sin(ang)];
  const gripX = shX + 26 + dir[0] * p.push;
  const gripY = shY + 40 - p.raise * 96 + dir[1] * p.push;
  const handA: Pt = [gripX - dir[0] * 30, gripY - dir[1] * 30];
  const handB: Pt = [gripX + dir[0] * 26, gripY + dir[1] * 26];
  const shB: Pt = [shX - 10, shY + 6];
  const shF: Pt = [shX + 10, shY + 6];
  const elbB = ik(shB[0], shB[1], handA[0], handA[1], 40, 38, 1);
  const elbF = ik(shF[0], shF[1], handB[0], handB[1], 40, 38, 1);

  // 靠旗：四杆，随招式张合
  for (let i = 0; i < 4; i += 1) {
    const a = -0.98 + i * 0.36 + (i - 1.5) * 0.17 * p.flags + Math.sin(time * 2.6 + i * 0.8) * 0.035;
    flag(ctx, shX - 8, shY + 6, a, 96, i % 2 ? '#8f1622' : VERMILION);
  }

  // 翎子：两根长翎，跟身体动作甩尾
  const lag = p.lean * 0.5;
  feather(ctx, headX - 4, headY - 24, -0.42 - lag + Math.sin(time * 2.2) * 0.06, 84, 0.55);
  feather(ctx, headX + 4, headY - 24, -0.16 - lag + Math.sin(time * 2.2 + 1) * 0.06, 78, 0.45);

  // 后腿、后臂（远侧压暗）
  limb(ctx, [hipX - 6, hipY], kneeB, 13, 11, '#70121c');
  limb(ctx, kneeB, [footB[0], footB[1] - 12], 11, 9, '#70121c');
  boot(ctx, footB[0], footB[1]);
  limb(ctx, shB, elbB, 9, 8, '#84181f');
  limb(ctx, elbB, handA, 8, 7, '#84181f');
  circle(ctx, handA[0], handA[1], 6);
  paint(ctx, '#e8c9a0', INK, 1.6);

  // 战裙后片
  const sway = Math.sin(time * 2.4) * 3 - p.lunge * 0.12;
  poly(ctx, [
    [hipX - 18, hipY + 4],
    [hipX + 16, hipY + 4],
    [hipX + 10 + sway, hipY + 64],
    [hipX - 30 + sway, hipY + 60],
  ]);
  paint(ctx, '#7a1420', INK, 2);

  // 靠（铠甲）
  smooth(ctx, [
    [shX - 21, shY + 2],
    [shX + 21, shY + 2],
    [hipX + 19, hipY - 6],
    [hipX + 20, hipY + 12],
    [hipX - 20, hipY + 12],
    [hipX - 19, hipY - 6],
  ]);
  paint(ctx, VERMILION, INK, 2.2);
  ctx.strokeStyle = 'rgba(226,171,61,0.75)';
  ctx.lineWidth = 1.3;
  for (let row = 0; row < 5; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      const sx = shX - 13 + col * 8 + (row % 2) * 4;
      const sy = shY + 16 + row * 12;
      ctx.beginPath();
      ctx.arc(sx, sy, 4.4, 0.15, Math.PI - 0.15);
      ctx.stroke();
    }
  }
  circle(ctx, shX + 2, shY + 26, 8.5);
  paint(ctx, GOLD, INK, 1.6);
  circle(ctx, shX + 2, shY + 26, 3.4);
  paint(ctx, IVORY, INK, 0);
  // 肩甲
  for (const [sx, k] of [[shB, -1], [shF, 1]] as const) {
    ctx.beginPath();
    ctx.ellipse(sx[0], sx[1] + 2, 13, 9, k * 0.3, 0, TAU);
    paint(ctx, GOLD, INK, 1.8);
  }
  // 腰封
  rrect(ctx, hipX - 21, hipY - 4, 42, 13, 4);
  paint(ctx, JADE, INK, 1.8);
  rrect(ctx, hipX - 6, hipY - 6, 12, 17, 3);
  paint(ctx, GOLD, INK, 1.4);

  // 战裙前片与飘带
  poly(ctx, [
    [hipX - 12, hipY + 8],
    [hipX + 20, hipY + 8],
    [hipX + 28 + sway * 0.6, hipY + 62],
    [hipX - 6 + sway * 0.6, hipY + 66],
  ]);
  paint(ctx, VERMILION, INK, 2);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(hipX + 6, hipY + 14);
  ctx.lineTo(hipX + 11 + sway * 0.5, hipY + 56);
  ctx.stroke();
  for (const [k, color] of [[-1, GOLD], [1, JADE]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hipX - 16, hipY + 6);
    ctx.quadraticCurveTo(hipX - 44 + sway, hipY + 26, hipX - 58 + sway * 2 + k * 6, hipY + 58 + Math.sin(time * 3 + k) * 5);
    ctx.stroke();
  }

  // 前腿
  limb(ctx, [hipX + 6, hipY], kneeF, 14, 12, '#b3222a');
  limb(ctx, kneeF, [footF[0], footF[1] - 12], 12, 10, '#b3222a');
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(kneeF[0] - 8, kneeF[1] + 8);
  ctx.lineTo(kneeF[0] + 8, kneeF[1] + 8);
  ctx.stroke();
  boot(ctx, footF[0], footF[1]);

  // 头：俊扮的脸与盔头
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(p.lean + p.head);
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 18, 0, 0, TAU);
  paint(ctx, IVORY, INK, 2);
  ctx.strokeStyle = VERMILION;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(1, -5);
  ctx.quadraticCurveTo(8, -9, 13, -4);
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(12, -11);
  ctx.moveTo(5, -3);
  ctx.lineTo(11, -3);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(8, -2, 1.8, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#8f1622';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(6, 8);
  ctx.lineTo(11, 8);
  ctx.stroke();
  // 盔
  ctx.beginPath();
  ctx.ellipse(0, -8, 18, 14, 0, Math.PI, TAU);
  ctx.closePath();
  paint(ctx, GOLD, INK, 2);
  ctx.strokeStyle = GOLD_DEEP;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-16, -8);
  ctx.lineTo(16, -8);
  ctx.stroke();
  for (const [px, py] of [[-9, -24], [2, -28], [12, -23]] as const) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px * 0.6, -18);
    ctx.lineTo(px, py);
    ctx.stroke();
    circle(ctx, px, py, 5);
    paint(ctx, VERMILION, INK, 1.4);
  }
  poly(ctx, [
    [-17, -8],
    [-22, 6],
    [-13, 4],
  ]);
  paint(ctx, GOLD, INK, 1.6);
  ctx.restore();

  // 长枪
  const tailX = gripX - dir[0] * 78;
  const tailY = gripY - dir[1] * 78;
  const tipX = gripX + dir[0] * 168;
  const tipY = gripY + dir[1] * 168;
  for (const [color, width] of [[INK, 6.6], ['#ead8b2', 3.6]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
  }
  const nx = -dir[1];
  const ny = dir[0];
  for (let k = -3; k <= 3; k += 1) {
    const bx = tipX - dir[0] * 20;
    const by = tipY - dir[1] * 20;
    ctx.strokeStyle = k % 2 ? VERMILION : '#f0603a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + nx * k * 4.5 - dir[0] * 12, by + ny * k * 4.5 - dir[1] * 12);
    ctx.stroke();
  }
  poly(ctx, [
    [tipX - dir[0] * 18 + nx * 6, tipY - dir[1] * 18 + ny * 6],
    [tipX + dir[0] * 6, tipY + dir[1] * 6],
    [tipX + dir[0] * 24, tipY + dir[1] * 24],
    [tipX + dir[0] * 6, tipY + dir[1] * 6],
    [tipX - dir[0] * 18 - nx * 6, tipY - dir[1] * 18 - ny * 6],
  ]);
  paint(ctx, '#f2f4f8', INK, 1.8);

  // 枪风：出招瞬间的弧光
  if (p.trail > 0.05) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(gripX, gripY, tipX + dir[0] * 30, tipY + dir[1] * 30);
    g.addColorStop(0, 'rgba(255,220,150,0)');
    g.addColorStop(1, `rgba(255,236,190,${(0.55 * p.trail).toFixed(3)})`);
    ctx.strokeStyle = g;
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(gripX + dir[0] * 30, gripY + dir[1] * 30);
    ctx.lineTo(tipX + dir[0] * 26, tipY + dir[1] * 26);
    ctx.stroke();
    ctx.restore();
  }

  // 前臂
  limb(ctx, shF, elbF, 10, 9, '#c2282e');
  limb(ctx, elbF, handB, 9, 8, '#c2282e');
  circle(ctx, handB[0], handB[1], 6.5);
  paint(ctx, '#e8c9a0', INK, 1.6);

  ctx.restore();
}
