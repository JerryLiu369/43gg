/** 绘制小工具：路径、填色描边、两段骨骼反解。 */

export const INK = '#1b100c';
export const GOLD = '#e2ab3d';
export const GOLD_DEEP = '#a8741f';
export const VERMILION = '#d8402c';
export const CRIMSON = '#8f1622';
export const JADE = '#3fb8a8';
export const IVORY = '#f4e6c8';
export const NIGHT = '#120a0a';
export const SERIF = "'Noto Serif CJK SC', 'Source Han Serif SC', 'Songti SC', 'STSong', 'SimSun', serif";

export type Pt = [number, number];

export function poly(ctx: CanvasRenderingContext2D, pts: Pt[], close = true): void {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  if (close) ctx.closePath();
}

/** 过各点中点的平滑闭合曲线，用来做有机的轮廓 */
export function smooth(ctx: CanvasRenderingContext2D, pts: Pt[]): void {
  const n = pts.length;
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(pts[n - 1], pts[0]);
  ctx.beginPath();
  ctx.moveTo(start[0], start[1]);
  for (let i = 0; i < n; i += 1) {
    const p = pts[i];
    const m = mid(p, pts[(i + 1) % n]);
    ctx.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  ctx.closePath();
}

export function rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function paint(ctx: CanvasRenderingContext2D, fill: string | CanvasGradient, stroke = INK, lw = 2): void {
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw > 0) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

export function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

/** 两段骨骼的肘 / 膝位置；bend 决定往哪边弯 */
export function ik(sx: number, sy: number, tx: number, ty: number, l1: number, l2: number, bend: 1 | -1): Pt {
  const dx = tx - sx;
  const dy = ty - sy;
  const raw = Math.hypot(dx, dy) || 1e-3;
  const d = Math.max(1e-3, Math.min(raw, l1 + l2 - 0.01));
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const ux = dx / raw;
  const uy = dy / raw;
  return [sx + ux * a - uy * h * bend, sy + uy * a + ux * h * bend];
}

/** 渐细的肢体段 */
export function limb(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, w1: number, w2: number, fill: string | CanvasGradient, stroke = INK, lw = 2): void {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  poly(ctx, [
    [a[0] + nx * w1, a[1] + ny * w1],
    [b[0] + nx * w2, b[1] + ny * w2],
    [b[0] - nx * w2, b[1] - ny * w2],
    [a[0] - nx * w1, a[1] - ny * w1],
  ]);
  paint(ctx, fill, stroke, lw);
}

/** 柔和光晕（加色） */
export function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number): void {
  if (alpha <= 0.003 || r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}
