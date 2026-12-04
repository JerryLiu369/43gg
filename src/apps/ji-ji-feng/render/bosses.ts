/**
 * 三折首领与带教木桩：多部件结构，蓄力—出招—收招各有曲线。
 * 局部坐标里角色面朝 +x，绘制时水平翻转成面向主角。
 */
import { TAU, clamp, easeInOut, easeOut } from '../core.ts';
import { GOLD, GOLD_DEEP, INK, IVORY, VERMILION, circle, glow, ik, limb, paint, poly, rrect, smooth, type Pt } from './draw.ts';

export type BossMove = 'idle' | 'windup' | 'strike' | 'recoil' | 'stagger' | 'roar' | 'down';

export interface BossPose {
  /** 前倾（正 = 逼近主角） */
  lean: number;
  /** 0..1 蓄力后扬 */
  rear: number;
  /** 0..1 出招前冲 */
  thrust: number;
  mouth: number;
  /** 0..1 破防瘫软 */
  slump: number;
  /** 0..1 展臂 / 展翼 */
  spread: number;
  /** 0..1 倒台 */
  down: number;
}

export interface BossAnim {
  move: BossMove;
  t: number;
  dur: number;
  time: number;
  flash: number;
}

export function computeBossPose(a: BossAnim): BossPose {
  const p: BossPose = { lean: 0.04 + Math.sin(a.time * 1.9) * 0.02, rear: 0, thrust: 0, mouth: 0.06, slump: 0, spread: 0.15, down: 0 };
  const u = a.dur > 0 ? clamp(a.t / a.dur, 0, 1) : 1;
  const v = easeInOut(u);
  switch (a.move) {
    case 'windup':
      p.rear = v;
      p.lean = -0.2 * v;
      p.mouth = 0.35 * v;
      p.spread = 0.45 * v;
      break;
    case 'strike': {
      const hit = u < 0.22 ? easeOut(u / 0.22) : 1 - easeInOut((u - 0.22) / 0.78);
      p.thrust = hit;
      p.rear = 1 - Math.min(1, u / 0.18);
      p.lean = 0.5 * hit;
      p.mouth = 0.85 * hit;
      p.spread = 0.5 * (1 - hit);
      break;
    }
    case 'recoil':
      p.lean = -0.32 * v;
      p.spread = 0.65 * v;
      p.mouth = 0.45 * v;
      break;
    case 'stagger':
      p.slump = v;
      p.lean = 0.28 * v;
      p.mouth = 0.25 * v;
      break;
    case 'roar':
      p.spread = 0.4 + 0.6 * v;
      p.mouth = 0.5 + 0.5 * v;
      p.rear = 0.3 * v;
      p.lean = -0.16 * v;
      break;
    case 'down':
      p.down = v;
      p.slump = v;
      p.mouth = 0.4;
      break;
    default:
      break;
  }
  return p;
}

function impactFlash(ctx: CanvasRenderingContext2D, x: number, y: number, unit: number, flash: number): void {
  if (flash > 0.02) glow(ctx, x, y - 130 * unit, 105 * unit, 'rgba(255,236,206,1)', flash * 0.3);
}

/* ───────────── 巡山夜叉：钢叉、披风、虬髯 ───────────── */

export function drawYaksha(ctx: CanvasRenderingContext2D, x: number, groundY: number, unit: number, p: BossPose, time: number, flash: number): void {
  ctx.save();
  ctx.translate(x - p.thrust * 70 * unit, groundY);
  ctx.scale(-unit, unit);
  ctx.rotate(p.down * 1.2);
  ctx.lineJoin = 'round';

  const hipY = -122 + p.slump * 44;
  const lean = p.lean + p.slump * 0.3;
  const shX = Math.sin(lean) * 88;
  const shY = hipY - Math.cos(lean) * 88;
  const headX = shX + Math.sin(lean * 1.2) * 36;
  const headY = shY - Math.cos(lean * 1.2) * 36;

  // 披风
  const sway = Math.sin(time * 2.2) * 8 + p.thrust * 30;
  poly(ctx, [
    [shX - 26, shY - 4],
    [shX + 10, shY],
    [shX - 8 - sway * 0.4, hipY + 30],
    [shX - 60 - sway, -8],
    [shX - 84 - sway, -22],
    [shX - 66 - sway * 0.6, hipY - 10],
  ]);
  paint(ctx, '#4a1220', INK, 2.2);

  // 腿
  const footB: Pt = [-48, 0];
  const footF: Pt = [42, 0];
  const kneeB = ik(-8, hipY, footB[0], footB[1] - 14, 60, 60, -1);
  const kneeF = ik(8, hipY, footF[0], footF[1] - 14, 60, 60, -1);
  limb(ctx, [-8, hipY], kneeB, 17, 13, '#2c2238');
  limb(ctx, kneeB, [footB[0], footB[1] - 14], 13, 10, '#2c2238');
  limb(ctx, [8, hipY], kneeF, 18, 14, '#3b2f4a');
  limb(ctx, kneeF, [footF[0], footF[1] - 14], 14, 11, '#3b2f4a');
  for (const f of [footB, footF]) {
    poly(ctx, [
      [f[0] - 14, f[1] - 16],
      [f[0] + 12, f[1] - 16],
      [f[0] + 22, f[1]],
      [f[0] - 14, f[1]],
    ]);
    paint(ctx, '#17101a', INK, 2);
  }

  // 躯干：重甲
  smooth(ctx, [
    [shX - 30, shY],
    [shX + 30, shY],
    [shX + 24, hipY - 10],
    [shX + 22, hipY + 14],
    [shX - 24, hipY + 14],
    [shX - 26, hipY - 10],
  ]);
  paint(ctx, '#3b2f4a', INK, 2.4);
  ctx.strokeStyle = 'rgba(226,171,61,0.7)';
  ctx.lineWidth = 1.6;
  for (let row = 0; row < 4; row += 1) {
    ctx.beginPath();
    ctx.moveTo(shX - 22, shY + 18 + row * 18);
    ctx.quadraticCurveTo(shX, shY + 26 + row * 18, shX + 22, shY + 18 + row * 18);
    ctx.stroke();
  }
  circle(ctx, shX + 2, shY + 30, 11);
  paint(ctx, GOLD, INK, 1.8);
  circle(ctx, shX + 2, shY + 30, 4.5);
  paint(ctx, VERMILION, INK, 0);
  // 肩刺
  for (const k of [-1, 1]) {
    poly(ctx, [
      [shX + k * 22, shY - 2],
      [shX + k * 40, shY - 26],
      [shX + k * 34, shY + 6],
    ]);
    paint(ctx, GOLD_DEEP, INK, 1.8);
  }
  rrect(ctx, shX - 26, hipY - 6, 52, 14, 4);
  paint(ctx, '#8f1622', INK, 1.8);

  // 远侧手臂（张开时外展）
  const armOut = p.spread * 70;
  const handFar: Pt = [shX - 30 - armOut * 0.6, shY + 56 - armOut];
  const elbFar = ik(shX - 22, shY + 6, handFar[0], handFar[1], 46, 44, -1);
  limb(ctx, [shX - 22, shY + 6], elbFar, 13, 11, '#2f6b5e');
  limb(ctx, elbFar, handFar, 11, 9, '#2f6b5e');
  circle(ctx, handFar[0], handFar[1], 9);
  paint(ctx, '#3f7d6e', INK, 1.8);

  // 头：赤发、獠牙、怒目
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(lean * 0.8);
  for (let i = 0; i < 9; i += 1) {
    const a = -2.6 + i * 0.36 + Math.sin(time * 3 + i) * 0.05;
    poly(ctx, [
      [Math.cos(a) * 16, Math.sin(a) * 16],
      [Math.cos(a + 0.2) * 46, Math.sin(a + 0.2) * 46 - 6],
      [Math.cos(a + 0.42) * 18, Math.sin(a + 0.42) * 18],
    ]);
    paint(ctx, i % 2 ? '#c2282e' : '#8f1622', INK, 1.6);
  }
  ctx.beginPath();
  ctx.ellipse(0, 0, 21, 24, 0, 0, TAU);
  paint(ctx, '#3f7d6e', INK, 2.2);
  // 下颌
  const jaw = p.mouth * 14;
  poly(ctx, [
    [-14, 8],
    [16, 8],
    [12, 18 + jaw],
    [-10, 18 + jaw],
  ]);
  paint(ctx, '#356b5e', INK, 2);
  for (const k of [-6, 8]) {
    poly(ctx, [
      [k - 3, 9],
      [k + 3, 9],
      [k, -4],
    ]);
    paint(ctx, IVORY, INK, 1.4);
  }
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.ellipse(-5, -6, 5, 3.4, -0.3, 0, TAU);
  ctx.ellipse(9, -6, 5, 3.4, 0.3, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(-4, -6, 1.7, 0, TAU);
  ctx.arc(10, -6, 1.7, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-13, -14);
  ctx.lineTo(-1, -10);
  ctx.moveTo(17, -14);
  ctx.lineTo(4, -10);
  ctx.stroke();
  ctx.restore();

  // 钢叉
  const wAng = -0.9 - 1.3 * p.rear + 1.3 * p.thrust + p.slump * 0.8;
  const dir: Pt = [Math.cos(wAng), Math.sin(wAng)];
  const grip: Pt = [shX + 34 + dir[0] * (10 + p.thrust * 40), shY + 52 - p.rear * 70 + dir[1] * (10 + p.thrust * 40)];
  const elbNear = ik(shX + 22, shY + 6, grip[0], grip[1], 46, 44, 1);
  limb(ctx, [shX + 22, shY + 6], elbNear, 14, 12, '#3f7d6e');
  limb(ctx, elbNear, grip, 12, 10, '#3f7d6e');
  const tail: Pt = [grip[0] - dir[0] * 70, grip[1] - dir[1] * 70];
  const tip: Pt = [grip[0] + dir[0] * 120, grip[1] + dir[1] * 120];
  for (const [color, width] of [[INK, 7], ['#6b4a2c', 4]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tail[0], tail[1]);
    ctx.lineTo(tip[0], tip[1]);
    ctx.stroke();
  }
  const nx = -dir[1];
  const ny = dir[0];
  for (const k of [-1, 0, 1]) {
    const bx = tip[0] + nx * k * 13;
    const by = tip[1] + ny * k * 13;
    poly(ctx, [
      [bx - dir[0] * 4 + nx * 4, by - dir[1] * 4 + ny * 4],
      [bx + dir[0] * 44, by + dir[1] * 44],
      [bx - dir[0] * 4 - nx * 4, by - dir[1] * 4 - ny * 4],
    ]);
    paint(ctx, '#d5dbe8', INK, 1.8);
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(tip[0] - nx * 15, tip[1] - ny * 15);
  ctx.lineTo(tip[0] + nx * 15, tip[1] + ny * 15);
  ctx.stroke();
  circle(ctx, grip[0], grip[1], 10);
  paint(ctx, '#3f7d6e', INK, 1.8);

  // 出招的叉影
  if (p.thrust > 0.1) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255,90,60,${(0.5 * p.thrust).toFixed(3)})`;
    ctx.lineWidth = 20;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(grip[0] + dir[0] * 30, grip[1] + dir[1] * 30);
    ctx.lineTo(tip[0] + dir[0] * 46, tip[1] + dir[1] * 46);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
  impactFlash(ctx, x, groundY, unit, flash);
}

/* ───────────── 青鳞蟒：十六节身体、蛇信、颈部兜风 ───────────── */

export function drawSerpent(ctx: CanvasRenderingContext2D, x: number, groundY: number, unit: number, p: BossPose, time: number, flash: number): void {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(-unit, unit);
  ctx.lineJoin = 'round';

  // 头部目标位置：蓄力后缩上昂，出招前扑，破防瘫在地上
  const hx = 34 + Math.sin(time * 1.3) * 12 - p.rear * 96 + p.thrust * 150 + p.slump * 20;
  const hy = -158 + Math.sin(time * 1.7) * 8 - p.rear * 52 + p.thrust * 62 + p.slump * 124 - p.spread * 60 + p.down * 40;
  const baseX = 10;
  const baseY = -26;
  const ctrlX = (hx + baseX) / 2 - 60 - p.rear * 30 + p.thrust * 30;
  const ctrlY = (hy + baseY) / 2 + 40 + p.slump * 30;

  const N = 16;
  const pts: Pt[] = [];
  for (let i = 0; i <= N; i += 1) {
    const t = i / N;
    const a = (1 - t) * (1 - t);
    const b = 2 * (1 - t) * t;
    const c = t * t;
    const wave = Math.sin(time * 2.6 + i * 0.7) * (6 + 10 * (1 - t)) * (1 - p.slump * 0.6);
    pts.push([a * hx + b * ctrlX + c * baseX + wave, a * hy + b * ctrlY + c * baseY + Math.cos(time * 2.1 + i * 0.5) * 3]);
  }

  // 盘在台板上的蛇身
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.ellipse(-26 + i * 26, -18 - (i % 2) * 6, 40 - i * 3, 20 - i * 1.5, 0, 0, TAU);
    paint(ctx, i % 2 ? '#1f6b5e' : '#185347', INK, 2.2);
    ctx.strokeStyle = 'rgba(226,171,61,0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(-26 + i * 26, -14 - (i % 2) * 6, 30 - i * 3, 10 - i, 0, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }

  // 由尾到头逐节绘制
  for (let i = N; i >= 1; i -= 1) {
    const [px, py] = pts[i];
    const [qx, qy] = pts[i - 1];
    const r = 12 + Math.sin((i / N) * Math.PI) * 14 + (i < 4 ? 5 : 0);
    const ang = Math.atan2(qy - py, qx - px);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.15, r, 0, 0, TAU);
    paint(ctx, i % 2 ? '#1f6b5e' : '#247a6a', INK, 2);
    ctx.strokeStyle = 'rgba(226,171,61,0.55)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, -0.9, 0.9);
    ctx.stroke();
    ctx.fillStyle = 'rgba(244,230,200,0.5)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.55, r * 0.8, r * 0.28, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // 颈兜
  const [nx1, ny1] = pts[1];
  const [nx2, ny2] = pts[2];
  const neckAng = Math.atan2(ny1 - ny2, nx1 - nx2);
  ctx.save();
  ctx.translate(nx1, ny1);
  ctx.rotate(neckAng);
  for (const k of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(-6, k * 22, 26, 16, k * 0.5, 0, TAU);
    paint(ctx, '#2b8a76', INK, 2);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(-6, k * 22, 15, 8, k * 0.5, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();

  // 蛇头
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(Math.atan2(hy - pts[2][1], hx - pts[2][0]) + p.mouth * 0.1);
  const jaw = p.mouth * 16;
  poly(ctx, [
    [-20, -16],
    [20, -13],
    [40, -2],
    [18, 6],
    [-20, 10],
  ]);
  paint(ctx, '#2b8a76', INK, 2.2);
  poly(ctx, [
    [-14, 6],
    [18, 6],
    [36, 4 + jaw],
    [14, 14 + jaw],
    [-14, 12 + jaw],
  ]);
  paint(ctx, '#1f6b5e', INK, 2);
  // 蛇信
  if (p.mouth > 0.15) {
    ctx.strokeStyle = VERMILION;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(30, 6 + jaw * 0.5);
    ctx.lineTo(54, 6 + jaw * 0.5);
    ctx.lineTo(62, 1 + jaw * 0.5);
    ctx.moveTo(54, 6 + jaw * 0.5);
    ctx.lineTo(62, 11 + jaw * 0.5);
    ctx.stroke();
  }
  // 獠牙与竖瞳
  for (const k of [10, 26]) {
    poly(ctx, [
      [k - 3, -2],
      [k + 3, -2],
      [k, 10 + jaw * 0.4],
    ]);
    paint(ctx, IVORY, INK, 1.2);
  }
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.ellipse(12, -8, 6.5, 4.2, -0.2, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(12, -8, 1.6, 3.8, 0, 0, TAU);
  ctx.fill();
  // 头冠
  for (const [kx, ky] of [[-16, -22], [-4, -26], [8, -22]] as const) {
    poly(ctx, [
      [kx - 6, -12],
      [kx + 6, -12],
      [kx, ky - 8],
    ]);
    paint(ctx, GOLD, INK, 1.6);
  }
  ctx.restore();

  ctx.restore();
  impactFlash(ctx, x, groundY, unit, flash);
}

/* ───────────── 金翅鹏王：双翼、钩爪、翎羽 ───────────── */

function plume(ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, len: number, wid: number, fill: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(wid, -len * 0.5, 0, -len);
  ctx.quadraticCurveTo(-wid, -len * 0.5, 0, 0);
  paint(ctx, fill, INK, 1.8);
  ctx.strokeStyle = 'rgba(168,116,31,0.8)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -len * 0.1);
  ctx.lineTo(0, -len * 0.86);
  ctx.stroke();
  ctx.restore();
}

function wing(ctx: CanvasRenderingContext2D, sx: number, sy: number, open: number, raise: number, sweep: number, side: 1 | -1, time: number): void {
  const a1 = side * (-1.9 + open * 0.9 - raise * 0.7 + sweep * 0.9) + Math.sin(time * 2.4 + side) * 0.04;
  const l1 = 62;
  const ex = sx + Math.cos(a1) * l1;
  const ey = sy + Math.sin(a1) * l1;
  const a2 = a1 + side * (0.55 - open * 0.35);
  const wx = ex + Math.cos(a2) * 58;
  const wy = ey + Math.sin(a2) * 58;
  for (let i = 0; i < 7; i += 1) {
    const k = i / 6;
    const bx = ex + (wx - ex) * k;
    const by = ey + (wy - ey) * k;
    const fa = a2 + side * (0.3 + k * 1.15) * (0.5 + open * 0.5) + Math.sin(time * 3 + i) * 0.03;
    plume(ctx, bx, by, fa, 92 - k * 26, 11, i % 2 ? '#c98a24' : '#e2ab3d');
  }
  for (let i = 0; i < 4; i += 1) {
    const k = i / 3;
    plume(ctx, sx + (ex - sx) * k, sy + (ey - sy) * k, a1 + side * (0.9 + k * 0.3), 64 - k * 12, 10, i % 2 ? '#a8741f' : '#c98a24');
  }
  for (const [color, width] of [[INK, 9], ['#f0c860', 5]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.lineTo(wx, wy);
    ctx.stroke();
  }
}

export function drawPeng(ctx: CanvasRenderingContext2D, x: number, groundY: number, unit: number, p: BossPose, time: number, flash: number): void {
  ctx.save();
  ctx.translate(x - p.thrust * 60 * unit, groundY - p.thrust * 20 * unit);
  ctx.scale(-unit, unit);
  ctx.rotate(p.down * 1.15);
  ctx.lineJoin = 'round';

  const hipY = -96 + p.slump * 30;
  const lean = p.lean + p.slump * 0.4;
  const shX = Math.sin(lean) * 70;
  const shY = hipY - Math.cos(lean) * 70;
  const headX = shX + Math.sin(lean * 1.3) * 44;
  const headY = shY - Math.cos(lean * 1.3) * 44;

  // 尾羽
  for (let i = 0; i < 5; i += 1) {
    const a = -2.3 + i * 0.22 + Math.sin(time * 2 + i) * 0.05 + p.slump * 0.4;
    plume(ctx, -18, hipY + 6, a, 118 - Math.abs(i - 2) * 14, 13, i % 2 ? '#c98a24' : '#e2ab3d');
  }

  // 翼：远侧先画
  wing(ctx, shX - 14, shY + 10, p.spread, p.rear, p.thrust, -1, time);

  // 腿与钩爪
  for (const [fx, k] of [[-22, -1], [22, 1]] as const) {
    const knee = ik(fx * 0.4, hipY, fx, -8, 46, 46, k as 1 | -1);
    limb(ctx, [fx * 0.4, hipY], knee, 10, 8, '#b9811f');
    limb(ctx, knee, [fx, -8], 8, 6, '#b9811f');
    for (const c of [-1, 0, 1]) {
      poly(ctx, [
        [fx - 4, -10],
        [fx + 4, -10],
        [fx + c * 12 + 4, 2],
      ]);
      paint(ctx, IVORY, INK, 1.4);
    }
  }

  // 躯干
  smooth(ctx, [
    [shX - 28, shY],
    [shX + 28, shY],
    [shX + 22, hipY - 4],
    [shX, hipY + 18],
    [shX - 24, hipY - 4],
  ]);
  paint(ctx, '#e2ab3d', INK, 2.4);
  ctx.strokeStyle = 'rgba(168,116,31,0.85)';
  ctx.lineWidth = 1.5;
  for (let row = 0; row < 5; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      const fx = shX - 16 + col * 10 + (row % 2) * 5;
      const fy = shY + 12 + row * 13;
      ctx.beginPath();
      ctx.arc(fx, fy, 5.5, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
  }
  ctx.beginPath();
  ctx.ellipse(shX + 4, shY + 26, 13, 20, 0, 0, TAU);
  paint(ctx, 'rgba(244,230,200,0.75)', INK, 1.4);

  // 头：凤冠、钩喙、怒目
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(lean * 0.9 - p.mouth * 0.15);
  for (let i = 0; i < 5; i += 1) {
    plume(ctx, -6 + i * 3, -18, -0.9 + i * 0.3 + Math.sin(time * 3 + i) * 0.05, 52 - Math.abs(i - 2) * 8, 8, i % 2 ? VERMILION : '#e2ab3d');
  }
  circle(ctx, 0, 0, 22);
  paint(ctx, '#e2ab3d', INK, 2.2);
  const jaw = p.mouth * 12;
  poly(ctx, [
    [14, -8],
    [48, -2],
    [44, 8 + jaw * 0.3],
    [16, 6],
  ]);
  paint(ctx, '#f0762a', INK, 2);
  poly(ctx, [
    [16, 6],
    [40, 6 + jaw * 0.5],
    [30, 14 + jaw],
    [14, 12 + jaw * 0.6],
  ]);
  paint(ctx, '#c9581c', INK, 1.8);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.ellipse(6, -6, 6.5, 4.5, -0.25, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = VERMILION;
  ctx.beginPath();
  ctx.arc(7, -6, 2.4, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-4, -15);
  ctx.lineTo(15, -12);
  ctx.stroke();
  ctx.restore();

  // 近侧翼
  wing(ctx, shX + 14, shY + 10, p.spread, p.rear, p.thrust, 1, time);

  ctx.restore();
  impactFlash(ctx, x, groundY, unit, flash);
}

/* ───────────── 练功木桩 ───────────── */

export function drawDummy(ctx: CanvasRenderingContext2D, x: number, groundY: number, unit: number, p: BossPose, time: number, flash: number): void {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(unit, unit);
  ctx.rotate(Math.sin(time * 1.6) * 0.02 + p.rear * -0.16 + p.thrust * 0.2 + p.slump * 0.05);
  ctx.lineJoin = 'round';
  const wood = ctx.createLinearGradient(-20, 0, 20, 0);
  wood.addColorStop(0, '#5b3a22');
  wood.addColorStop(0.5, '#8a5a34');
  wood.addColorStop(1, '#4a2e1b');
  rrect(ctx, -18, -210, 36, 200, 8);
  paint(ctx, wood, INK, 2.4);
  for (let i = 0; i < 4; i += 1) {
    rrect(ctx, -22, -186 + i * 44, 44, 13, 5);
    paint(ctx, '#c9a45c', INK, 1.8);
  }
  rrect(ctx, -62, -150, 124, 16, 7);
  paint(ctx, wood, INK, 2.2);
  for (const k of [-1, 1]) {
    circle(ctx, k * 62, -142, 11);
    paint(ctx, '#c9a45c', INK, 1.8);
  }
  circle(ctx, 0, -230, 24);
  paint(ctx, '#d9b56a', INK, 2.4);
  ctx.strokeStyle = VERMILION;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -230, 14, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -230, 5, 0, TAU);
  ctx.fillStyle = VERMILION;
  ctx.fill();
  rrect(ctx, -44, -14, 88, 16, 6);
  paint(ctx, '#3a2416', INK, 2.2);
  ctx.restore();
  impactFlash(ctx, x, groundY, unit, flash);
}
