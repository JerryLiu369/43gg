/** Small vector-art toolkit shared by every painter. */
import { TAU } from '../mathx.ts';

export type Ctx = CanvasRenderingContext2D;

/** Ground-plane foreshortening of the 2.5D camera */
export const TILT = 0.66;

/** Rim light: a sliver of colour on the side of each part that faces the star */
export interface Rim {
  color: string;
  dx: number;
  dy: number;
}

export interface Glow {
  x: number;
  y: number;
  r: number;
  color: GlowColor;
  a: number;
}

export type GlowColor = 'gold' | 'orange' | 'cyan' | 'red' | 'jade' | 'violet' | 'white' | 'moon';

export const GLOW_RGB: Record<GlowColor, string> = {
  gold: '255,196,92',
  orange: '255,128,52',
  cyan: '128,224,255',
  red: '255,70,62',
  jade: '88,255,190',
  violet: '170,110,255',
  white: '255,244,224',
  moon: '196,214,255',
};

export function blob(ctx: Ctx, pts: ReadonlyArray<number>): void {
  // Closed smooth shape through midpoints of a flat [x0,y0,x1,y1,...] control polygon
  const n = pts.length / 2;
  ctx.beginPath();
  ctx.moveTo((pts[0] + pts[(n - 1) * 2]) / 2, (pts[1] + pts[(n - 1) * 2 + 1]) / 2);
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    ctx.quadraticCurveTo(pts[i * 2], pts[i * 2 + 1], (pts[i * 2] + pts[j * 2]) / 2, (pts[i * 2 + 1] + pts[j * 2 + 1]) / 2);
  }
  ctx.closePath();
}

export function poly(ctx: Ctx, pts: ReadonlyArray<number>): void {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}

export function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, rot = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU);
}

/** Fills the current-path builder twice so a rim crescent peeks out on the lit side */
export function paint(ctx: Ctx, rim: Rim | null, build: () => void, fill: string | CanvasGradient): void {
  if (rim) {
    ctx.save();
    ctx.translate(rim.dx, rim.dy);
    build();
    ctx.fillStyle = rim.color;
    ctx.fill();
    ctx.restore();
  }
  build();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** A tapered limb from (ax,ay) to (bx,by) */
export function limb(ctx: Ctx, rim: Rim | null, ax: number, ay: number, bx: number, by: number, wa: number, wb: number, fill: string): void {
  const a = Math.atan2(by - ay, bx - ax);
  const nx = -Math.sin(a);
  const ny = Math.cos(a);
  paint(
    ctx,
    rim,
    () => {
      ctx.beginPath();
      ctx.moveTo(ax + nx * wa, ay + ny * wa);
      ctx.lineTo(bx + nx * wb, by + ny * wb);
      ctx.arc(bx, by, wb, a + Math.PI / 2, a - Math.PI / 2, true);
      ctx.lineTo(ax - nx * wa, ay - ny * wa);
      ctx.arc(ax, ay, wa, a - Math.PI / 2, a + Math.PI / 2, true);
      ctx.closePath();
    },
    fill,
  );
}

/** Two-bone chain solved so the joint bends toward `bend` (-1 or 1) */
export function joint(ax: number, ay: number, bx: number, by: number, l1: number, l2: number, bend: number): [number, number] {
  const dx = bx - ax;
  const dy = by - ay;
  const d = Math.min(Math.hypot(dx, dy) || 0.001, l1 + l2 - 0.001);
  const base = Math.atan2(dy, dx);
  const cos = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const a = base + Math.acos(cos) * bend;
  return [ax + Math.cos(a) * l1, ay + Math.sin(a) * l1];
}

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

const sprites = new Map<GlowColor, HTMLCanvasElement>();

export function glowSprite(color: GlowColor): HTMLCanvasElement {
  let c = sprites.get(color);
  if (c) return c;
  c = makeCanvas(128, 128);
  const g = c.getContext('2d')!;
  const rgb = GLOW_RGB[color];
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, `rgba(${rgb},1)`);
  grad.addColorStop(0.18, `rgba(${rgb},0.68)`);
  grad.addColorStop(0.45, `rgba(${rgb},0.24)`);
  grad.addColorStop(0.75, `rgba(${rgb},0.06)`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  sprites.set(color, c);
  return c;
}

export function drawGlow(ctx: Ctx, x: number, y: number, r: number, color: GlowColor, a = 1, squash = 1): void {
  if (a <= 0 || r <= 0) return;
  ctx.globalAlpha = Math.min(1, a);
  ctx.drawImage(glowSprite(color), x - r, y - r * squash, r * 2, r * 2 * squash);
  ctx.globalAlpha = 1;
}

/** Mixes two #rrggbb colours */
export function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const k = Math.max(0, Math.min(1, t));
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) * (1 - k) + ((pb >> shift) & 255) * k);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}
