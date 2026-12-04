/** 场面：四条鼓谱道、板眼线、四件家伙与鼓点。 */
import { TAU, clamp } from '../core.ts';
import { LANE_NAMES } from '../content.ts';
import type { Note, RunState } from '../types.ts';
import { GOLD, GOLD_DEEP, INK, IVORY, SERIF, VERMILION, circle, glow, paint, poly, rrect } from './draw.ts';
import { laneX, type Layout } from './layout.ts';

export const LANE_COLORS = ['#f2e2c0', '#e0483a', '#f0b63c', '#3fb8a8'] as const;
const GLYPHS = ['板', '鼓', '锣', '钹'] as const;
const KEY_HINTS = ['D', 'F', 'J', 'K'] as const;

export interface LaneFx {
  time: number;
  approach: number;
  /** 每道被敲中的余震 0..1 */
  hit: number[];
  /** 每道空槌的余震 0..1 */
  stray: number[];
  held: boolean[];
  burst: boolean;
  showKeys: boolean;
}

function noteY(L: Layout, t: number, now: number, approach: number): number {
  return L.stageH + (1 - (t - now) / approach) * (L.hitY - L.stageH);
}

function instrument(ctx: CanvasRenderingContext2D, lane: number, x: number, y: number, r: number, hit: number, time: number, held: boolean): void {
  const bounce = 1 + hit * 0.16;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(bounce, bounce);
  glow(ctx, 0, 0, r * 2.4, LANE_COLORS[lane], 0.25 + hit * 0.5);
  if (lane === 0) {
    // 板：两片檀木，合击
    const gap = 0.42 - hit * 0.34 - (held ? 0.1 : 0);
    for (const k of [-1, 1]) {
      ctx.save();
      ctx.rotate(k * gap);
      rrect(ctx, -r * 0.34, -r * 0.95, r * 0.68, r * 1.9, r * 0.16);
      paint(ctx, k < 0 ? '#d9b56a' : '#f0d9a2', INK, 2);
      ctx.strokeStyle = 'rgba(120,78,30,0.7)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.7);
      ctx.lineTo(0, r * 0.7);
      ctx.stroke();
      ctx.restore();
    }
  } else if (lane === 1) {
    // 堂鼓：鼓身、鼓面、鼓钉
    ctx.beginPath();
    ctx.ellipse(0, r * 0.28, r * 0.95, r * 0.72, 0, 0, TAU);
    paint(ctx, VERMILION, INK, 2.2);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.1, r * 0.95, r * 0.5, 0, 0, TAU);
    paint(ctx, IVORY, INK, 2);
    ctx.strokeStyle = 'rgba(216,64,44,0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.1, r * (0.35 + hit * 0.5), r * (0.18 + hit * 0.25), 0, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    for (let i = 0; i < 7; i += 1) {
      const a = 0.25 + (i / 6) * (Math.PI - 0.5);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.86, r * 0.26 + Math.sin(a) * r * 0.56, r * 0.07, 0, TAU);
      ctx.fill();
    }
  } else if (lane === 2) {
    // 小锣：铜盘同心纹，敲时晃动
    ctx.rotate(Math.sin(time * 3 + hit * 9) * (0.05 + hit * 0.22));
    circle(ctx, 0, 0, r * 0.95);
    paint(ctx, '#e8b84a', INK, 2.2);
    ctx.strokeStyle = 'rgba(120,78,30,0.75)';
    ctx.lineWidth = 1.5;
    for (const k of [0.72, 0.48]) {
      ctx.beginPath();
      ctx.arc(0, 0, r * k, 0, TAU);
      ctx.stroke();
    }
    circle(ctx, 0, 0, r * 0.24);
    paint(ctx, '#b9811f', INK, 1.6);
  } else {
    // 铙钹：两片铜钹相击
    const apart = hit * r * 0.5 + (held ? r * 0.12 : 0);
    for (const k of [-1, 1]) {
      ctx.save();
      ctx.translate(k * (r * 0.3 + apart), 0);
      ctx.rotate(k * 0.5);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.82, r * 0.3, 0, 0, TAU);
      paint(ctx, k < 0 ? '#d8a53a' : '#f0c860', INK, 2);
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.08, r * 0.3, r * 0.12, 0, 0, TAU);
      paint(ctx, '#b9811f', INK, 1.2);
      ctx.restore();
    }
  }
  ctx.restore();
}

function token(ctx: CanvasRenderingContext2D, n: Note, x: number, y: number, r: number, time: number): void {
  if (n.kind === 'kill') {
    const pulse = 0.5 + 0.5 * Math.sin(time * 14);
    glow(ctx, x, y, r * 3.2, 'rgba(255,60,40,1)', 0.35 + pulse * 0.25);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * TAU + time * 2.2;
      poly(ctx, [
        [x + Math.cos(a - 0.16) * r * 1.02, y + Math.sin(a - 0.16) * r * 1.02],
        [x + Math.cos(a) * r * (1.5 + pulse * 0.2), y + Math.sin(a) * r * (1.5 + pulse * 0.2)],
        [x + Math.cos(a + 0.16) * r * 1.02, y + Math.sin(a + 0.16) * r * 1.02],
      ]);
      paint(ctx, '#ff5a3c', INK, 1.4);
    }
    circle(ctx, x, y, r * 1.12);
    paint(ctx, '#a8141c', INK, 2.4);
    ctx.font = `900 ${Math.round(r * 1.25)}px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = IVORY;
    ctx.fillText('杀', x, y + r * 0.06);
    return;
  }
  circle(ctx, x, y, r);
  paint(ctx, LANE_COLORS[n.lane], INK, 2.2);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.72, Math.PI * 1.1, Math.PI * 1.75);
  ctx.stroke();
  ctx.font = `700 ${Math.round(r * 1.02)}px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = INK;
  ctx.fillText(GLYPHS[n.lane], x, y + r * 0.06);
}

export function drawLanes(ctx: CanvasRenderingContext2D, L: Layout, s: RunState, fx: LaneFx): void {
  const { w, h, stageH, hitY, cx } = L;
  const now = s.time;

  // 场面底板
  const panel = ctx.createLinearGradient(0, stageH, 0, h);
  panel.addColorStop(0, '#1d0e0b');
  panel.addColorStop(1, '#0f0706');
  ctx.fillStyle = panel;
  ctx.fillRect(0, stageH, w, h - stageH);
  ctx.fillStyle = GOLD_DEEP;
  ctx.fillRect(0, stageH, w, Math.max(2, h * 0.004));

  // 四条道
  for (let i = 0; i < 4; i += 1) {
    const xTop = laneX(L, i, stageH);
    const xHit = laneX(L, i, hitY);
    // 入场到判定线是近大远小的梯形，判定线以下是等宽的鼓架台面
    poly(ctx, [
      [xTop - L.topW / 2, stageH],
      [xTop + L.topW / 2, stageH],
      [xHit + L.laneW / 2, hitY],
      [xHit + L.laneW / 2, h],
      [xHit - L.laneW / 2, h],
      [xHit - L.laneW / 2, hitY],
    ]);
    const lit = fx.held[i] ? 0.2 : 0.07 + fx.hit[i] * 0.25;
    ctx.fillStyle = LANE_COLORS[i];
    ctx.globalAlpha = lit;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(226,171,61,0.28)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // 板眼线：强拍亮，弱拍暗
  const beat = 60 / Math.max(1, s.bpm);
  for (let k = Math.max(0, s.beatIndex - 2); k < s.beatIndex + 16; k += 1) {
    const t = s.beatT + (k - s.beatIndex) * beat;
    if (t > now + fx.approach) break;
    if (t < now) continue;
    const y = noteY(L, t, now, fx.approach);
    if (y < stageH) continue;
    const strong = k % 2 === 0;
    const half = (L.topW + (L.laneW - L.topW) * clamp((y - stageH) / (hitY - stageH), 0, 1)) * 2;
    ctx.strokeStyle = strong ? 'rgba(226,171,61,0.42)' : 'rgba(226,171,61,0.16)';
    ctx.lineWidth = strong ? 1.8 : 1;
    ctx.beginPath();
    ctx.moveTo(cx - half, y);
    ctx.lineTo(cx + half, y);
    ctx.stroke();
  }

  // 判定线
  ctx.strokeStyle = fx.burst ? '#ffe9a8' : 'rgba(244,230,200,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - L.laneW * 2, hitY);
  ctx.lineTo(cx + L.laneW * 2, hitY);
  ctx.stroke();

  // 鼓点
  const hitR = Math.min(L.laneW * 0.36, L.padH * 0.36);
  const topR = hitR * 0.6;
  for (let i = s.cursor; i < s.notes.length; i += 1) {
    const n = s.notes[i];
    if (n.t - now > fx.approach) break;
    if (n.done || n.cancelled) continue;
    if (n.t + 0.4 < now) continue;
    const y = Math.min(hitY + hitR * 0.6, noteY(L, n.t, now, fx.approach));
    const k = clamp((y - stageH) / (hitY - stageH), 0, 1);
    const x = laneX(L, n.lane, y);
    const r = topR + (hitR - topR) * k;
    if (n.kind === 'roll') {
      const endY = Math.max(stageH, noteY(L, n.t + n.dur, now, fx.approach));
      const width = r * 0.9;
      const g = ctx.createLinearGradient(0, endY, 0, y);
      g.addColorStop(0, 'rgba(255,255,255,0.05)');
      g.addColorStop(1, LANE_COLORS[n.lane]);
      ctx.globalAlpha = n.holding ? 0.5 : 0.85;
      rrect(ctx, x - width / 2, endY, width, Math.max(2, y - endY), width / 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    token(ctx, n, x, y, r, fx.time);
  }

  // 四件家伙
  const ir = Math.min(L.laneW * 0.4, L.padH * 0.34);
  for (let i = 0; i < 4; i += 1) {
    const x = laneX(L, i, hitY);
    instrument(ctx, i, x, hitY, ir, Math.max(fx.hit[i], fx.stray[i] * 0.6), fx.time, fx.held[i]);
    if (fx.showKeys) {
      ctx.font = `700 ${Math.round(Math.max(11, ir * 0.34))}px ui-monospace, 'JetBrains Mono', monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(244,230,200,0.6)';
      ctx.fillText(KEY_HINTS[i], x, h - L.padH * 0.1);
    }
    ctx.font = `700 ${Math.round(Math.max(10, ir * 0.3))}px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(226,171,61,0.55)';
    ctx.fillText(LANE_NAMES[i], x, hitY - ir * 1.45);
  }
}

/** 透明触控键的位置：与四件家伙一一对齐 */
export function padRect(L: Layout, lane: number): { x: number; y: number; w: number; h: number } {
  const x = laneX(L, lane, L.hitY);
  // 比鼓道略窄一圈，相邻两键之间留一道缝，触屏不会串键
  const w = L.laneW - 2;
  return { x: x - w / 2, y: L.padTop - L.padH * 0.12, w, h: L.padH * 1.12 };
}
