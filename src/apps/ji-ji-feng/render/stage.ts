/** 戏台：守旧、台口、灯笼、台板与台下的观众。静态部分缓存成离屏底图，动态部分只画光与人。 */
import { TAU, hash } from '../core.ts';
import { GOLD, GOLD_DEEP, INK, NIGHT, SERIF, circle, glow, paint, poly, rrect } from './draw.ts';
import type { Layout } from './layout.ts';

const LANTERN_X = [0.1, 0.24, 0.38, 0.62, 0.76, 0.9];
const COUPLET_LEFT = '一通鼓响风云起';
const COUPLET_RIGHT = '四件家伙定乾坤';

export interface StageMood {
  time: number;
  /** 0..1：观众热度 */
  cheer: number;
  /** 0..1：刚过板眼的一下脉冲 */
  beat: number;
  burst: boolean;
}

function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, alpha: number): void {
  ctx.save();
  ctx.strokeStyle = `rgba(226,171,61,${alpha})`;
  ctx.lineWidth = Math.max(1, s * 0.07);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y, s * 0.5, Math.PI * 0.95, Math.PI * 2.05);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x - s * 0.58, y + s * 0.14, s * 0.3, Math.PI * 0.6, Math.PI * 2.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + s * 0.58, y + s * 0.14, s * 0.3, Math.PI * 0.8, Math.PI * 2.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - s * 1.0, y + s * 0.5);
  ctx.quadraticCurveTo(x, y + s * 0.78, x + s * 1.0, y + s * 0.5);
  ctx.stroke();
  ctx.restore();
}

function medallion(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.save();
  ctx.translate(x, y);
  circle(ctx, 0, 0, r);
  paint(ctx, 'rgba(40,6,10,0.55)', GOLD, Math.max(1.5, r * 0.05));
  circle(ctx, 0, 0, r * 0.84);
  ctx.strokeStyle = 'rgba(226,171,61,0.55)';
  ctx.lineWidth = Math.max(1, r * 0.025);
  ctx.stroke();
  for (let i = 0; i < 8; i += 1) {
    ctx.save();
    ctx.rotate((i / 8) * TAU);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.46, r * 0.15, r * 0.32, 0, 0, TAU);
    paint(ctx, 'rgba(226,171,61,0.2)', 'rgba(226,171,61,0.7)', Math.max(1, r * 0.02));
    ctx.restore();
  }
  circle(ctx, 0, 0, r * 0.2);
  paint(ctx, 'rgba(216,64,44,0.5)', GOLD, Math.max(1, r * 0.03));
  ctx.restore();
}

function lantern(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.save();
  ctx.strokeStyle = GOLD_DEEP;
  ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.beginPath();
  ctx.moveTo(x, y - r * 2.1);
  ctx.lineTo(x, y - r * 0.95);
  ctx.stroke();
  const body = ctx.createRadialGradient(x - r * 0.2, y - r * 0.2, r * 0.1, x, y, r * 1.05);
  body.addColorStop(0, '#f0603a');
  body.addColorStop(0.6, '#c92a22');
  body.addColorStop(1, '#7c1218');
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.86, 0, 0, TAU);
  paint(ctx, body, INK, Math.max(1, r * 0.08));
  ctx.strokeStyle = 'rgba(226,171,61,0.55)';
  ctx.lineWidth = Math.max(1, r * 0.06);
  for (const k of [-0.5, 0, 0.5]) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.abs(k) * r + r * 0.08, r * 0.86, 0, 0, TAU);
    ctx.stroke();
  }
  rrect(ctx, x - r * 0.42, y - r * 1.02, r * 0.84, r * 0.2, r * 0.06);
  paint(ctx, GOLD, INK, Math.max(1, r * 0.06));
  rrect(ctx, x - r * 0.42, y + r * 0.82, r * 0.84, r * 0.2, r * 0.06);
  paint(ctx, GOLD, INK, Math.max(1, r * 0.06));
  ctx.strokeStyle = VERMILION_TASSEL;
  ctx.lineWidth = Math.max(1, r * 0.14);
  ctx.beginPath();
  ctx.moveTo(x, y + r * 1.02);
  ctx.lineTo(x, y + r * 1.75);
  ctx.stroke();
  ctx.restore();
}

const VERMILION_TASSEL = '#d8402c';

function couplet(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, gap: number): void {
  ctx.save();
  ctx.font = `700 ${size}px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < text.length; i += 1) {
    const cy = y + i * gap;
    ctx.fillStyle = 'rgba(20,6,4,0.6)';
    ctx.fillText(text[i], x + size * 0.05, cy + size * 0.06);
    ctx.fillStyle = GOLD;
    ctx.fillText(text[i], x, cy);
  }
  ctx.restore();
}

/** 静态底图：只在尺寸变化时重画 */
export function paintBackdrop(ctx: CanvasRenderingContext2D, L: Layout): void {
  const { w, h, stageH, floorY, frontY, cx } = L;
  ctx.fillStyle = NIGHT;
  ctx.fillRect(0, 0, w, h);

  // 守旧（后幕）
  const back = ctx.createLinearGradient(0, 0, 0, floorY);
  back.addColorStop(0, '#30070f');
  back.addColorStop(0.52, '#6a1220');
  back.addColorStop(1, '#360812');
  ctx.fillStyle = back;
  ctx.fillRect(0, 0, w, floorY);
  const folds = Math.max(14, Math.round(w / 70));
  for (let i = 0; i < folds; i += 1) {
    const x = ((i + 0.5) / folds) * w;
    ctx.fillStyle = `rgba(0,0,0,${(0.05 + 0.07 * hash(i * 3.1 + 1)).toFixed(3)})`;
    ctx.fillRect(x - w / folds / 2, 0, w / folds, floorY);
  }
  glow(ctx, cx, stageH * 0.42, stageH * 0.95, 'rgba(255,186,104,1)', 0.36);

  medallion(ctx, cx, stageH * 0.36, Math.min(stageH * 0.2, w * 0.13));
  const cs = stageH * 0.085;
  for (const [fx, fy, k] of [[0.2, 0.26, 1], [0.8, 0.26, 1], [0.16, 0.58, 0.8], [0.84, 0.58, 0.8], [0.5, 0.16, 0.7], [0.33, 0.44, 0.6], [0.67, 0.44, 0.6]]) {
    cloud(ctx, w * fx, stageH * fy, cs * k, 0.42);
  }

  // 海水江崖
  const bandH = stageH * 0.1;
  const r = bandH * 0.55;
  const count = Math.ceil(w / (r * 2)) + 2;
  for (let row = 0; row < 3; row += 1) {
    for (let i = -1; i < count; i += 1) {
      const x = (i + (row % 2 ? 0.5 : 0)) * r * 2;
      const y = floorY - bandH * (0.2 + row * 0.28);
      ctx.beginPath();
      ctx.arc(x, y, r, Math.PI, TAU);
      paint(ctx, row === 2 ? '#1b5a55' : row === 1 ? '#174a47' : '#123b3a', 'rgba(226,171,61,0.6)', Math.max(1, r * 0.08));
    }
  }

  // 台板
  const fl = ctx.createLinearGradient(0, floorY, 0, frontY);
  fl.addColorStop(0, '#552c19');
  fl.addColorStop(1, '#8c4f2b');
  ctx.fillStyle = fl;
  ctx.fillRect(0, floorY, w, frontY - floorY);
  ctx.strokeStyle = 'rgba(20,8,4,0.4)';
  ctx.lineWidth = 1.2;
  for (let i = -16; i <= 16; i += 1) {
    const bx = cx + i * (w / 9);
    ctx.beginPath();
    ctx.moveTo(cx + (bx - cx) * 0.6, floorY);
    ctx.lineTo(bx, frontY);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(cx, (floorY + frontY) / 2);
  ctx.scale(1, 0.22);
  glow(ctx, 0, 0, w * 0.44, 'rgba(255,206,140,1)', 0.22);
  ctx.restore();

  // 台唇
  const lipY = frontY - (frontY - floorY) * 0.3;
  ctx.fillStyle = '#26100b';
  ctx.fillRect(0, lipY, w, frontY - lipY);
  ctx.fillStyle = GOLD_DEEP;
  ctx.fillRect(0, lipY, w, Math.max(2, stageH * 0.006));
  ctx.fillStyle = 'rgba(226,171,61,0.5)';
  ctx.fillRect(0, frontY - Math.max(2, stageH * 0.005), w, Math.max(2, stageH * 0.005));

  // 台口：横梁、挂落、幔帐
  const beamH = stageH * 0.075;
  const colW = Math.max(24, Math.min(w * 0.065, 96));
  ctx.fillStyle = '#22100b';
  ctx.fillRect(0, 0, w, beamH);
  ctx.fillStyle = GOLD_DEEP;
  ctx.fillRect(0, beamH - Math.max(2, stageH * 0.006), w, Math.max(2, stageH * 0.006));
  const swag = stageH * 0.06;
  const swagW = Math.max(40, w / 9);
  for (let i = -1; i < Math.ceil(w / swagW) + 1; i += 1) {
    const x = i * swagW;
    ctx.beginPath();
    ctx.moveTo(x, beamH);
    ctx.quadraticCurveTo(x + swagW / 2, beamH + swag * 2.2, x + swagW, beamH);
    ctx.closePath();
    paint(ctx, '#7a1420', GOLD_DEEP, Math.max(1.2, stageH * 0.004));
    ctx.beginPath();
    ctx.arc(x + swagW / 2, beamH + swag * 0.95, swag * 0.16, 0, TAU);
    paint(ctx, GOLD, INK, 1);
  }
  ctx.strokeStyle = 'rgba(226,171,61,0.55)';
  ctx.lineWidth = Math.max(1, stageH * 0.004);
  const latH = stageH * 0.035;
  const cell = Math.max(14, latH * 1.2);
  for (let x = colW; x < w - colW; x += cell) {
    ctx.beginPath();
    ctx.moveTo(x, beamH + 2);
    ctx.lineTo(x + cell / 2, beamH + latH);
    ctx.lineTo(x + cell, beamH + 2);
    ctx.stroke();
  }

  // 台柱与对联
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 0 : w - colW;
    const col = ctx.createLinearGradient(x0, 0, x0 + colW, 0);
    col.addColorStop(0, '#3a0c10');
    col.addColorStop(0.45, '#6b1820');
    col.addColorStop(1, '#2c090d');
    ctx.fillStyle = col;
    ctx.fillRect(x0, 0, colW, frontY);
    ctx.fillStyle = GOLD_DEEP;
    ctx.fillRect(x0, beamH, colW, Math.max(2, stageH * 0.005));
    ctx.fillRect(x0, frontY - stageH * 0.05, colW, Math.max(2, stageH * 0.005));
    const size = Math.min(colW * 0.62, stageH * 0.05);
    couplet(ctx, side === 0 ? COUPLET_LEFT : COUPLET_RIGHT, x0 + colW / 2, stageH * 0.2, size, size * 1.22);
  }

  for (const fx of LANTERN_X) lantern(ctx, w * fx, beamH + stageH * 0.11, stageH * 0.045);

  // 暗角
  const v = ctx.createRadialGradient(cx, stageH * 0.5, stageH * 0.4, cx, stageH * 0.5, Math.max(w, h) * 0.78);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}

function cone(ctx: CanvasRenderingContext2D, x: number, y1: number, spread: number, color: string, alpha: number): void {
  if (alpha <= 0.004) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(0, 0, 0, y1);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  poly(ctx, [
    [x - spread * 0.18, 0],
    [x + spread * 0.18, 0],
    [x + spread, y1],
    [x - spread, y1],
  ]);
  ctx.fill();
  ctx.restore();
}

/** 动态部分：灯笼的光、两道追光、台下观众 */
export function paintStage(ctx: CanvasRenderingContext2D, L: Layout, m: StageMood): void {
  const { w, stageH, frontY, heroX, bossX } = L;
  const beamH = stageH * 0.075;
  const lr = stageH * 0.045;
  for (let i = 0; i < LANTERN_X.length; i += 1) {
    const flicker = 0.78 + 0.22 * Math.sin(m.time * (5.3 + i * 0.7) + i * 1.9);
    glow(ctx, w * LANTERN_X[i], beamH + stageH * 0.11, lr * 4.6, 'rgba(255,120,60,1)', 0.2 * flicker * (1 + m.beat * 0.5));
  }
  const warm = m.burst ? 'rgba(255,214,120,1)' : 'rgba(255,236,206,1)';
  cone(ctx, heroX, L.floorY, stageH * 0.26, warm, 0.1 + m.beat * 0.03 + (m.burst ? 0.06 : 0));
  cone(ctx, bossX, L.floorY, stageH * 0.3, 'rgba(190,210,255,1)', 0.08 + (m.burst ? 0.03 : 0));

  // 观众：一排脑袋，跟着热度起伏
  const n = Math.max(8, Math.round(w / (stageH * 0.085)));
  const base = frontY - stageH * 0.035;
  for (let i = 0; i < n; i += 1) {
    const x = ((i + 0.5) / n) * w + (hash(i * 7.3) - 0.5) * stageH * 0.03;
    const r = stageH * (0.028 + 0.01 * hash(i * 2.7));
    const hop = m.cheer > 0.3 ? Math.max(0, Math.sin(m.time * (7 + hash(i) * 4) + i * 2.1)) * m.cheer * stageH * 0.03 : 0;
    const y = base + Math.sin(m.time * (1.4 + hash(i) * 1.2) + i) * stageH * 0.004 - hop;
    ctx.fillStyle = '#0d0707';
    rrect(ctx, x - r * 1.55, y + r * 0.55, r * 3.1, r * 2.6, r);
    ctx.fill();
    circle(ctx, x, y, r);
    ctx.fill();
    if (m.cheer > 0.55 && hash(i * 5.1) < m.cheer - 0.3) {
      ctx.strokeStyle = '#0d0707';
      ctx.lineWidth = r * 0.55;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + r * 1.2, y + r * 1.1);
      ctx.lineTo(x + r * (1.5 + hash(i * 3.3) * 0.6), y - r * (0.6 + hop / (stageH * 0.03)) );
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,186,110,0.16)';
    ctx.lineWidth = Math.max(1, r * 0.12);
    ctx.beginPath();
    ctx.arc(x, y, r, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }
}
