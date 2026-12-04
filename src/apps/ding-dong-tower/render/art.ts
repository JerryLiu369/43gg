/** 《叮咚大厦》的美术：天空与街景随营业时间从清晨走到深夜，大厦剖面、电梯井、轿厢与四种客人。 */
import { clamp, hash, lerp, TAU } from '../core.ts';
import { floorLabel, floorTheme } from '../content.ts';
import type { Car, Passenger, PassengerKind, RunState } from '../types.ts';
import { carBox, floorBaseY, floorMidY, riderX, shaftLeft, type Layout } from './layout.ts';

export const INK = '#1d2330';
export const SHELL = '#f6efe4';
export const SHELL_SHADE = '#ded3c3';
export const STEEL = '#8d98a8';
export const STEEL_DARK = '#5b6675';
export const CABLE = '#2c3442';
export const GLASS = '#cfeaf6';
export const COIN = '#f6b93b';
export const COIN_DARK = '#c98a1a';
export const HEART = '#e5484d';
export const CALM = '#2fb7a8';
export const WARN = '#f0a93a';
export const DANGER = '#e5484d';
export const SANS = "'PingFang SC', 'Hiragino Sans GB', 'Noto Sans CJK SC', 'Microsoft YaHei', sans-serif";

/* ---------- 基础图元 ---------- */

export function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function box(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string,
  lw = 1.5,
): void {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

export function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function glow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  alpha: number,
): void {
  if (alpha <= 0.01) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, t));
  const g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t));
  const bl = Math.round(lerp(pa & 255, pb & 255, t));
  return `rgb(${r},${g},${bl})`;
}

/* ---------- 天空与街景 ---------- */

const SKY: ReadonlyArray<{ u: number; top: string; bottom: string }> = [
  { u: 0, top: '#7cc7f2', bottom: '#fdf3df' },
  { u: 0.3, top: '#4fb2ee', bottom: '#e4f5ff' },
  { u: 0.52, top: '#58b4ec', bottom: '#eaf5fc' },
  // 蓝直接混橙会变成土黄，先垫一档淡蓝把浑浊段压到傍晚前后的几秒
  { u: 0.64, top: '#9fc0e2', bottom: '#fbe9d2' },
  { u: 0.72, top: '#f6a65c', bottom: '#ffe3b0' },
  { u: 0.86, top: '#6a4f9c', bottom: '#f0876a' },
  { u: 1, top: '#131a3d', bottom: '#2e3166' },
];

/** 夜色浓度：0 为白天，1 为深夜 */
export function nightAmount(u: number): number {
  const t = clamp((u - 0.64) / 0.3, 0, 1);
  return t * t * (3 - 2 * t);
}

export function skyColors(u: number): { top: string; bottom: string } {
  const x = clamp(u, 0, 1);
  for (let i = 1; i < SKY.length; i += 1) {
    if (x <= SKY[i].u) {
      const a = SKY[i - 1];
      const b = SKY[i];
      const t = (x - a.u) / (b.u - a.u);
      return { top: mix(a.top, b.top, t), bottom: mix(a.bottom, b.bottom, t) };
    }
  }
  return { top: SKY[SKY.length - 1].top, bottom: SKY[SKY.length - 1].bottom };
}

export function paintSky(ctx: CanvasRenderingContext2D, L: Layout, u: number, time: number): void {
  const c = skyColors(u);
  const g = ctx.createLinearGradient(0, 0, 0, L.groundY);
  g.addColorStop(0, c.top);
  g.addColorStop(1, c.bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, L.w, L.h);

  const night = nightAmount(u);
  if (night > 0.05) {
    for (let i = 0; i < 46; i += 1) {
      const sx = hash(i * 3.1) * L.w;
      const sy = hash(i * 7.7) * L.groundY * 0.55;
      const tw = 0.55 + 0.45 * Math.sin(time * 1.6 + i * 2.3);
      ctx.globalAlpha = night * tw * 0.85;
      disc(ctx, sx, sy, 0.8 + hash(i * 1.7) * 1.1, '#ffffff');
    }
    ctx.globalAlpha = 1;
  }

  // 太阳沿弧线从左上走到右下，入夜后换成月亮
  const sunU = clamp(u / 0.78, 0, 1);
  const sunX = lerp(L.w * 0.08, L.w * 0.92, sunU);
  const sunY = L.groundY * (0.72 - 0.6 * Math.sin(sunU * Math.PI));
  if (u < 0.8) {
    const fade = clamp((0.8 - u) / 0.1, 0, 1);
    glow(ctx, sunX, sunY, 90, 'rgba(255,236,170,0.9)', 0.5 * fade);
    disc(ctx, sunX, sunY, 20, '#ffe38a');
    disc(ctx, sunX, sunY, 14, '#fff3c4');
  }
  if (night > 0.15) {
    const mx = lerp(L.w * 0.16, L.w * 0.8, clamp((u - 0.76) / 0.24, 0, 1));
    const my = L.groundY * 0.2;
    glow(ctx, mx, my, 60, 'rgba(190,205,255,0.8)', 0.4 * night);
    disc(ctx, mx, my, 15, '#eef2ff');
    disc(ctx, mx + 6, my - 4, 13, skyColors(u).top);
  }

  // 云：白天蓬松，入夜只剩淡淡的影子
  for (let i = 0; i < 5; i += 1) {
    const speed = 6 + hash(i) * 8;
    const cx = ((hash(i * 5.3) * (L.w + 240) + time * speed) % (L.w + 240)) - 120;
    const cy = L.top * 0.4 + hash(i * 9.1) * L.groundY * 0.36;
    const s = 0.7 + hash(i * 2.9) * 0.7;
    ctx.globalAlpha = (0.82 - night * 0.6) * (0.7 + 0.3 * hash(i * 4.4));
    ctx.fillStyle = night > 0.5 ? '#8f97c9' : '#ffffff';
    for (let k = 0; k < 4; k += 1) {
      ctx.beginPath();
      ctx.arc(cx + (k - 1.5) * 18 * s, cy + (k % 2 === 0 ? 0 : -7 * s), (15 - Math.abs(k - 1.5) * 3) * s, 0, TAU);
      ctx.fill();
    }
    ctx.fillRect(cx - 30 * s, cy, 60 * s, 9 * s);
  }
  ctx.globalAlpha = 1;
}

export function paintSkyline(ctx: CanvasRenderingContext2D, L: Layout, u: number): void {
  const night = nightAmount(u);
  const layers = [
    { seed: 11, hMax: 0.46, base: '#b7c6d8', night: '#232b57', win: 0.18 },
    { seed: 29, hMax: 0.3, base: '#9fb2c8', night: '#1a2046', win: 0.3 },
  ];
  for (const layer of layers) {
    const col = mix(layer.base, layer.night, night);
    let x = -20;
    let i = 0;
    while (x < L.w + 20) {
      const w = 26 + hash(layer.seed + i * 3.7) * 46;
      const h = L.groundY * layer.hMax * (0.45 + hash(layer.seed + i * 5.1) * 0.55);
      const top = L.groundY - h;
      ctx.fillStyle = col;
      ctx.fillRect(x, top, w, h);
      // 楼顶天线与水箱
      if (hash(layer.seed + i * 8.3) > 0.6) {
        ctx.fillRect(x + w * 0.3, top - 8, 2, 8);
        ctx.fillRect(x + w * 0.6, top - 5, w * 0.2, 5);
      }
      const cols = Math.max(2, Math.floor(w / 9));
      const rows = Math.max(2, Math.floor(h / 12));
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const lit = hash(layer.seed + i * 13.7 + r * 3.1 + c * 7.9);
          const wx = x + 3 + c * ((w - 6) / cols);
          const wy = top + 5 + r * ((h - 8) / rows);
          if (night > 0.25 && lit > 0.52) {
            ctx.globalAlpha = clamp((night - 0.2) * 1.4, 0, 1) * (0.55 + 0.45 * lit);
            ctx.fillStyle = lit > 0.86 ? '#9be7ff' : '#ffd98a';
          } else {
            ctx.globalAlpha = 0.35;
            ctx.fillStyle = night > 0.5 ? '#3a4480' : '#e8f1fa';
          }
          ctx.fillRect(wx, wy, Math.max(2, (w - 6) / cols - 3), Math.max(2, (h - 8) / rows - 5));
        }
      }
      ctx.globalAlpha = 1;
      x += w + 4;
      i += 1;
    }
  }
}

export function paintStreet(ctx: CanvasRenderingContext2D, L: Layout, u: number, time: number): void {
  const night = nightAmount(u);
  const gy = L.groundY;
  const walkH = Math.max(12, (L.h - gy) * 0.38);
  ctx.fillStyle = mix('#d8d2c8', '#3b3f63', night);
  ctx.fillRect(0, gy, L.w, walkH);
  ctx.fillStyle = mix('#b9b2a6', '#2a2d4d', night);
  ctx.fillRect(0, gy, L.w, 2);
  ctx.fillStyle = mix('#5c6370', '#1c1f38', night);
  ctx.fillRect(0, gy + walkH, L.w, L.h - gy - walkH);
  ctx.fillStyle = mix('#f2e9c9', '#6f6a4a', night);
  const dash = 22;
  const offset = (time * 18) % (dash * 2);
  for (let x = -dash * 2 + offset; x < L.w + dash; x += dash * 2) {
    ctx.fillRect(x, gy + walkH + (L.h - gy - walkH) * 0.5, dash, 2);
  }

  // 行道树与路灯
  const spots = [L.bx - 46, L.bx + L.bw + 46];
  for (const sx of spots) {
    if (sx < 12 || sx > L.w - 12) continue;
    ctx.fillStyle = mix('#7a5a3c', '#2c2440', night);
    ctx.fillRect(sx - 3, gy - 30, 6, 30);
    const sway = Math.sin(time * 1.2 + sx) * 1.5;
    disc(ctx, sx + sway, gy - 42, 18, mix('#4fa860', '#1f4a44', night));
    disc(ctx, sx - 9 + sway, gy - 34, 12, mix('#3f9454', '#1a3f3c', night));
    disc(ctx, sx + 10 + sway, gy - 35, 11, mix('#62b872', '#23554c', night));
  }
  for (const lx of [L.bx - 96, L.bx + L.bw + 96]) {
    if (lx < 10 || lx > L.w - 10) continue;
    ctx.fillStyle = mix('#4a5262', '#191c33', night);
    ctx.fillRect(lx - 2, gy - 58, 4, 58);
    ctx.fillRect(lx - 2, gy - 58, 14, 3);
    box(ctx, lx + 8, gy - 56, 8, 5, 2, night > 0.4 ? '#ffe9a8' : '#cfd6e0');
    if (night > 0.3) glow(ctx, lx + 12, gy - 50, 46, 'rgba(255,224,150,0.75)', night * 0.6);
  }
}

/* ---------- 大厦 ---------- */

export function paintRoof(ctx: CanvasRenderingContext2D, L: Layout, u: number, time: number): void {
  const night = nightAmount(u);
  const y = L.roofY;
  // 机房：曳引机与滑轮
  const mw = L.shaftW * L.cars + 10;
  box(ctx, L.shaftX - 5, y - 22, mw, 22, 4, mix('#cfd6de', '#3a4068', night), INK, 1.5);
  for (let c = 0; c < L.cars; c += 1) {
    const cx = shaftLeft(L, c) + L.shaftW / 2;
    const spin = time * 2;
    disc(ctx, cx, y - 11, 6, mix('#6b7686', '#1d2238', night));
    ctx.strokeStyle = mix('#e8eef5', '#5b649a', night);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, y - 11);
    ctx.lineTo(cx + Math.cos(spin + c) * 5, y - 11 + Math.sin(spin + c) * 5);
    ctx.stroke();
  }
  // 招牌
  const sw = Math.min(L.bw * 0.5, 190);
  const sx = L.bx + L.bw - sw - 8;
  box(ctx, sx, y - 30, sw, 24, 5, mix('#e0563b', '#7a2540', night), INK, 1.5);
  ctx.font = `700 ${Math.round(clamp(sw * 0.13, 12, 17))}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const blink = 0.75 + 0.25 * Math.sin(time * 3);
  ctx.fillStyle = night > 0.4 ? `rgba(255,236,190,${blink})` : '#fff7ea';
  ctx.fillText('叮咚大厦', sx + sw / 2, y - 18);
  if (night > 0.3) glow(ctx, sx + sw / 2, y - 18, sw * 0.6, 'rgba(255,170,120,0.6)', night * 0.5);
  // 屋顶护栏与天线
  ctx.strokeStyle = mix('#8d98a8', '#2c3258', night);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(L.bx + 4, y - 8);
  ctx.lineTo(L.bx + L.bw - 4, y - 8);
  ctx.stroke();
  ctx.fillStyle = mix('#8d98a8', '#2c3258', night);
  ctx.fillRect(L.bx + L.bw * 0.2, y - 34, 2, 34);
  disc(ctx, L.bx + L.bw * 0.2 + 1, y - 36, 2.5, Math.sin(time * 4) > 0 ? '#e5484d' : '#7a1f24');
}

export function paintShell(ctx: CanvasRenderingContext2D, L: Layout, u: number): void {
  const night = nightAmount(u);
  box(
    ctx,
    L.bx - 4,
    L.roofY - 4,
    L.bw + 8,
    L.groundY - L.roofY + 8,
    6,
    mix(SHELL, '#4a4f7a', night * 0.75),
    INK,
    2,
  );
}

function paintDecor(
  ctx: CanvasRenderingContext2D,
  id: string,
  x: number,
  base: number,
  w: number,
  h: number,
  accent: string,
  trim: string,
  time: number,
  night: number,
): void {
  const u = h / 60;
  ctx.save();
  ctx.translate(x, base);
  ctx.scale(u, u);
  const W = w / u;
  switch (id) {
    case 'lobby': {
      box(ctx, W * 0.2, -22, W * 0.5, 22, 3, trim, INK, 1.2);
      box(ctx, W * 0.24, -30, W * 0.42, 8, 2, '#fff8ec', INK, 1);
      disc(ctx, W * 0.86, -16, 9, '#4fa860');
      box(ctx, W * 0.82, -8, 8, 8, 2, '#c9853f');
      disc(ctx, W * 0.5, -44, 8, '#fff8ec');
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(W * 0.5, -44, 8, 0, TAU);
      ctx.moveTo(W * 0.5, -44);
      ctx.lineTo(W * 0.5 + Math.cos(time) * 5, -44 + Math.sin(time) * 5);
      ctx.stroke();
      break;
    }
    case 'cafe': {
      box(ctx, W * 0.12, -20, W * 0.56, 20, 3, trim, INK, 1.2);
      box(ctx, W * 0.2, -32, 14, 12, 2, '#d7dee6', INK, 1);
      box(ctx, W * 0.44, -26, 10, 6, 2, '#fff8ec', INK, 1);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(W * 0.7, -52);
      ctx.lineTo(W * 0.7, -40);
      ctx.stroke();
      disc(ctx, W * 0.7, -38, 6, '#ffd98a');
      if (night > 0.3) glow(ctx, W * 0.7, -36, 26, 'rgba(255,220,150,0.8)', night * 0.5);
      break;
    }
    case 'office': {
      box(ctx, W * 0.1, -18, W * 0.44, 5, 2, trim, INK, 1);
      box(ctx, W * 0.14, -13, 4, 13, 1, trim);
      box(ctx, W * 0.48, -13, 4, 13, 1, trim);
      box(ctx, W * 0.2, -34, 22, 14, 2, '#20242c');
      box(ctx, W * 0.2 + 2, -32, 18, 10, 1, mix('#5ec8e8', '#2a6f9c', night));
      box(ctx, W * 0.68, -16, 16, 16, 4, accent, INK, 1);
      box(ctx, W * 0.7, -4, 12, 4, 1, INK);
      break;
    }
    case 'gym': {
      box(ctx, W * 0.1, -10, W * 0.5, 10, 2, trim, INK, 1);
      for (let i = 0; i < 3; i += 1) {
        disc(ctx, W * 0.18 + i * 13, -18, 5, i % 2 === 0 ? accent : '#20242c');
      }
      box(ctx, W * 0.68, -14, 22, 4, 2, '#20242c');
      box(ctx, W * 0.72, -40, 14, 26, 3, trim, INK, 1);
      disc(ctx, W * 0.79, -32, 4, accent);
      break;
    }
    case 'flat': {
      box(ctx, W * 0.12, -16, W * 0.46, 12, 4, accent, INK, 1);
      box(ctx, W * 0.12, -24, W * 0.46, 10, 4, accent, INK, 1);
      box(ctx, W * 0.68, -46, 3, 46, 1, trim);
      disc(ctx, W * 0.68 + 1.5, -48, 7, '#ffe9a8');
      if (night > 0.3) glow(ctx, W * 0.68 + 1.5, -46, 28, 'rgba(255,220,150,0.8)', night * 0.55);
      break;
    }
    case 'books': {
      box(ctx, W * 0.1, -46, W * 0.6, 46, 2, trim, INK, 1.2);
      const spines = ['#b5443c', '#3d6fb8', '#e9a23b', '#4f9c8f', '#7a63b8', '#e0563b'];
      for (let r = 0; r < 3; r += 1) {
        for (let i = 0; i < 9; i += 1) {
          const bh = 9 + hash(r * 7 + i * 3.3) * 4;
          box(ctx, W * 0.12 + i * (W * 0.56 / 9), -14 - r * 14 - bh, W * 0.56 / 9 - 1.5, bh, 1, spines[(r * 3 + i) % spines.length]);
        }
      }
      break;
    }
    case 'clinic': {
      box(ctx, W * 0.12, -14, W * 0.5, 8, 3, '#fff8ec', INK, 1);
      box(ctx, W * 0.16, -6, 4, 6, 1, trim);
      box(ctx, W * 0.5, -6, 4, 6, 1, trim);
      box(ctx, W * 0.72, -40, 18, 18, 4, '#fff8ec', INK, 1.2);
      ctx.fillStyle = accent;
      ctx.fillRect(W * 0.72 + 7, -37, 4, 12);
      ctx.fillRect(W * 0.72 + 3, -33, 12, 4);
      break;
    }
    case 'studio': {
      box(ctx, W * 0.14, -44, W * 0.2, 30, 2, accent, INK, 1);
      box(ctx, W * 0.16, -40, W * 0.2 - 6, 22, 1, '#20242c');
      box(ctx, W * 0.5, -30, 3, 30, 1, trim);
      disc(ctx, W * 0.5 + 1.5, -34, 6, '#20242c');
      disc(ctx, W * 0.5 + 1.5, -34, 3.5, '#d7dee6');
      disc(ctx, W * 0.8, -16, 10, '#20242c');
      disc(ctx, W * 0.8, -16, 5, accent);
      break;
    }
    case 'gallery': {
      const frames = [
        { x: 0.1, w: 0.26, c: '#3d6fb8' },
        { x: 0.42, w: 0.2, c: '#e9a23b' },
        { x: 0.68, w: 0.24, c: accent },
      ];
      for (const f of frames) {
        box(ctx, W * f.x, -42, W * f.w, 26, 2, '#fff8ec', INK, 1.4);
        box(ctx, W * f.x + 3, -39, W * f.w - 6, 20, 1, f.c);
        disc(ctx, W * (f.x + f.w * 0.5), -29, 5, '#fff8ec');
      }
      break;
    }
    case 'bar': {
      box(ctx, W * 0.08, -26, W * 0.52, 6, 2, trim, INK, 1);
      const bottle = ['#2fb7a8', '#e0563b', '#f0a93a', '#7a63b8', '#3d6fb8'];
      for (let i = 0; i < 6; i += 1) {
        box(ctx, W * 0.1 + i * (W * 0.48 / 6), -38, 6, 12, 2, bottle[i % bottle.length], INK, 0.8);
      }
      box(ctx, W * 0.1, -14, W * 0.52, 14, 2, trim, INK, 1.2);
      const pulse = 0.6 + 0.4 * Math.sin(time * 2.4);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      rr(ctx, W * 0.68, -44, W * 0.24, 16, 5);
      ctx.stroke();
      if (night > 0.2) glow(ctx, W * 0.8, -36, 30, 'rgba(47,183,168,0.8)', night * 0.6 * pulse);
      break;
    }
    default:
      break;
  }
  ctx.restore();
}

export function paintFloors(ctx: CanvasRenderingContext2D, L: Layout, u: number, time: number): void {
  const night = nightAmount(u);
  for (let f = 0; f < L.floors; f += 1) {
    const theme = floorTheme(f, L.floors);
    const base = floorBaseY(L, f);
    const top = base - L.floorH;
    ctx.fillStyle = theme.wall;
    ctx.fillRect(L.roomX, top, L.roomW, L.floorH);
    // 吊顶灯带与踢脚线
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(L.roomX, top + 1, L.roomW, Math.max(1.5, L.floorH * 0.05));
    ctx.fillStyle = theme.trim;
    ctx.fillRect(L.roomX, base - Math.max(2, L.floorH * 0.06), L.roomW, Math.max(2, L.floorH * 0.06));
    ctx.fillStyle = 'rgba(29,35,48,0.14)';
    ctx.fillRect(L.roomX, base, L.roomW, 1.5);
    paintDecor(
      ctx,
      theme.id,
      L.roomX + L.roomW * 0.42,
      base - Math.max(2, L.floorH * 0.06),
      L.roomW * 0.54,
      L.floorH * 0.9,
      theme.accent,
      theme.trim,
      time,
      night,
    );
    // 楼层牌
    const lw = clamp(L.floorH * 0.5, 18, 30);
    const lh = clamp(L.floorH * 0.3, 11, 18);
    box(ctx, L.bx + L.bw - lw - 6, top + 4, lw, lh, 3, INK);
    ctx.font = `700 ${Math.round(lh * 0.72)}px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff7ea';
    ctx.fillText(floorLabel(f), L.bx + L.bw - lw / 2 - 6, top + 4 + lh / 2 + 0.5);
    if (night > 0.25) {
      ctx.fillStyle = `rgba(255,224,160,${0.16 * night})`;
      ctx.fillRect(L.roomX, top, L.roomW, L.floorH);
    }
  }
}

export function paintShafts(ctx: CanvasRenderingContext2D, L: Layout, u: number): void {
  const night = nightAmount(u);
  const top = L.roofY;
  const h = L.groundY - L.roofY;
  for (let c = 0; c < L.cars; c += 1) {
    const x = shaftLeft(L, c);
    ctx.fillStyle = mix('#2a3140', '#141833', night);
    ctx.fillRect(x, top, L.shaftW, h);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(x + 2, top, 2, h);
    ctx.fillRect(x + L.shaftW - 4, top, 2, h);
    // 导轨刻度：每层一道
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let f = 1; f < L.floors; f += 1) {
      ctx.fillRect(x + 4, floorBaseY(L, f) - 1, L.shaftW - 8, 1.5);
    }
  }
}

/* ---------- 轿厢 ---------- */

export interface CarPaint {
  selected: boolean;
  dragging: boolean;
  ghost: boolean;
  time: number;
  u: number;
}

export function paintCables(
  ctx: CanvasRenderingContext2D,
  L: Layout,
  car: Car,
  u: number,
): void {
  const b = carBox(L, car.id, car.y);
  const cx = b.x + b.w / 2;
  const night = nightAmount(u);
  ctx.strokeStyle = mix(CABLE, '#0d1024', night);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 4, L.roofY - 8);
  ctx.lineTo(cx - 4, b.y);
  ctx.moveTo(cx + 4, L.roofY - 8);
  ctx.lineTo(cx + 4, b.y);
  ctx.stroke();
  // 配重：与轿厢反向运动
  const cw = clamp(L.shaftW * 0.22, 6, 12);
  const cwY = L.groundY - (L.floors - 1 - car.y) * L.floorH - L.floorH * 0.3;
  box(ctx, shaftLeft(L, car.id) + 3, cwY, cw, L.floorH * 0.36, 2, mix('#59626f', '#262b4a', night), INK, 1);
}

export function paintCar(
  ctx: CanvasRenderingContext2D,
  L: Layout,
  s: RunState,
  car: Car,
  paint: CarPaint,
): void {
  const b = carBox(L, car.id, car.y);
  const open = car.door;
  ctx.save();
  if (paint.ghost) ctx.globalAlpha = 0.55;

  // 轿厢外壳
  const bodyTop = mix('#eef3f8', '#8a93b8', nightAmount(paint.u) * 0.5);
  box(ctx, b.x, b.y, b.w, b.h, Math.min(6, b.w * 0.16), bodyTop, INK, 2);
  // 顶灯
  box(ctx, b.x + b.w * 0.14, b.y + 2, b.w * 0.72, Math.max(3, b.h * 0.07), 2, car.state === 'idle' ? '#cfd8e2' : '#ffe9a8');
  // 轿厢内景
  const inner = { x: b.x + 3, y: b.y + b.h * 0.12, w: b.w - 6, h: b.h * 0.82 };
  box(ctx, inner.x, inner.y, inner.w, inner.h, 3, car.state === 'stopped' ? '#fff6dc' : '#e6edf3');
  // 乘客
  ctx.save();
  rr(ctx, inner.x, inner.y, inner.w, inner.h, 3);
  ctx.clip();
  const riders: Passenger[] = [];
  for (const id of car.riders) {
    const found = s.passengers.find((x) => x.id === id);
    if (found && found.state === 'riding') riders.push(found);
  }
  riders.forEach((p, i) => {
    paintFigure(ctx, riderX(L, car.id, car.y, i), b.y + b.h - 3, L.unit * 0.82, p, paint.time, { riding: true });
  });
  ctx.restore();
  // 门：两扇对开
  const half = inner.w / 2;
  const panel = half * (1 - open * 0.94);
  if (panel > 0.5) {
    box(ctx, inner.x, inner.y, panel, inner.h, 2, GLASS, INK, 1.2);
    box(ctx, inner.x + inner.w - panel, inner.y, panel, inner.h, 2, GLASS, INK, 1.2);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(inner.x + panel * 0.25, inner.y + 2, Math.max(1, panel * 0.2), inner.h - 4);
  }
  // 楼层显示
  const dw = Math.min(b.w * 0.86, 34);
  const dh = Math.max(8, b.h * 0.2);
  box(ctx, b.x + (b.w - dw) / 2, b.y - dh - 2, dw, dh, 2, INK);
  const arrow = car.state === 'moving' ? (car.v > 0.05 ? '▲' : car.v < -0.05 ? '▼' : '◆') : '●';
  ctx.font = `700 ${Math.round(dh * 0.72)}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = car.state === 'moving' ? '#ffd98a' : '#8fe3c8';
  const label = car.target >= 0 ? `${arrow}${car.target + 1}` : arrow;
  ctx.fillText(label, b.x + b.w / 2, b.y - dh / 2 - 1.5);
  // 编号与载重
  disc(ctx, b.x + 7, b.y + 7, 5.5, INK);
  ctx.font = `700 8px ${SANS}`;
  ctx.fillStyle = '#fff7ea';
  ctx.fillText(String(car.id + 1), b.x + 7, b.y + 7.5);
  const dots = s.capacity;
  const gap = Math.min(6, (b.w - 10) / dots);
  for (let i = 0; i < dots; i += 1) {
    disc(ctx, b.x + b.w - 6 - i * gap, b.y + 7, 1.8, i < car.load ? COIN : 'rgba(29,35,48,0.25)');
  }
  if (paint.selected || paint.dragging) {
    ctx.strokeStyle = paint.dragging ? COIN : '#ffffff';
    ctx.lineWidth = 2.5;
    rr(ctx, b.x - 3, b.y - 3, b.w + 6, b.h + 6, 8);
    ctx.stroke();
  }
  ctx.restore();
}

/* ---------- 客人 ---------- */

const SKIN = ['#f7d3b5', '#eec3a0', '#d9a47e', '#b9825c', '#8c5a3c'];
const SHIRT = ['#3d6fb8', '#e0563b', '#2f9c8f', '#7a63b8', '#e9a23b', '#d2452f', '#4f9c8f'];
const HAIR = ['#20242c', '#4a3324', '#7c4a2b', '#c98a1a', '#8b8f99'];

export interface FigureOpts {
  riding?: boolean;
  alpha?: number;
  /** 行走动画相位（0 表示站定） */
  walk?: number;
  flip?: boolean;
  /** 生气抖动 */
  angry?: number;
}

export function kindColor(kind: PassengerKind): string {
  switch (kind) {
    case 'courier':
      return '#ffb703';
    case 'boss':
      return '#1f2533';
    case 'mover':
      return '#3d6fb8';
    default:
      return '#3d6fb8';
  }
}

export function paintFigure(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  unit: number,
  p: Passenger,
  time: number,
  opts: FigureOpts = {},
): void {
  const u = unit;
  const look = p.look;
  const bob = opts.riding ? 0 : Math.sin(time * 2.2 + look) * 0.6;
  const jitter = opts.angry ? Math.sin(time * 40) * 1.4 * opts.angry : 0;
  const step = opts.walk ? Math.sin(opts.walk) * 3 : 0;
  ctx.save();
  ctx.translate(x + jitter, baseY);
  if (opts.flip) ctx.scale(-1, 1);
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;

  const skin = SKIN[look % SKIN.length];
  const shirt = p.kind === 'worker' ? SHIRT[(look >> 3) % SHIRT.length] : kindColor(p.kind);
  const pants = p.kind === 'boss' ? '#1f2533' : p.kind === 'mover' ? '#2b4f8a' : '#2b3445';
  const hair = HAIR[(look >> 5) % HAIR.length];

  // 腿
  box(ctx, -5.5 * u, -14 * u, 5 * u, 14 * u, 2 * u, pants);
  box(ctx, 0.5 * u, -14 * u, 5 * u, 14 * u, 2 * u, pants);
  if (step !== 0) {
    ctx.fillStyle = '#20242c';
    ctx.fillRect(-5.5 * u, -2 * u, 5 * u, 2 * u + step * u * 0.2);
    ctx.fillRect(0.5 * u, -2 * u, 5 * u, 2 * u - step * u * 0.2);
  }
  // 躯干
  const ty = (-30 + bob) * u;
  box(ctx, -7 * u, ty, 14 * u, 17 * u, 4 * u, shirt, INK, 1.2);
  // 手臂
  box(ctx, -10 * u, ty + 2 * u, 3.6 * u, 12 * u, 2 * u, shirt, INK, 1);
  box(ctx, 6.4 * u, ty + 2 * u, 3.6 * u, 12 * u, 2 * u, shirt, INK, 1);
  // 头
  const hy = (-37 + bob) * u;
  disc(ctx, 0, hy, 7 * u, skin);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, hy, 7 * u, 0, TAU);
  ctx.stroke();
  // 头发
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.arc(0, hy - 1.5 * u, 7.2 * u, Math.PI, TAU);
  ctx.fill();
  const style = (look >> 8) % 3;
  if (style === 1) {
    ctx.fillRect(-7.4 * u, hy - 2 * u, 3 * u, 6 * u);
    ctx.fillRect(4.4 * u, hy - 2 * u, 3 * u, 6 * u);
  } else if (style === 2) {
    disc(ctx, 0, hy - 8.5 * u, 3.4 * u, hair);
  }
  // 眼睛
  disc(ctx, -2.6 * u, hy + 0.5 * u, 0.9 * u, INK);
  disc(ctx, 2.6 * u, hy + 0.5 * u, 0.9 * u, INK);

  if (p.kind === 'worker') {
    // 工牌与挂绳
    ctx.strokeStyle = '#fff7ea';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-3 * u, ty + 1 * u);
    ctx.lineTo(0, ty + 8 * u);
    ctx.lineTo(3 * u, ty + 1 * u);
    ctx.stroke();
    box(ctx, -2.4 * u, ty + 8 * u, 4.8 * u, 5 * u, 1 * u, '#fff7ea', INK, 0.8);
  } else if (p.kind === 'courier') {
    // 头盔与外卖箱
    ctx.fillStyle = '#ffb703';
    ctx.beginPath();
    ctx.arc(0, hy - 1 * u, 7.6 * u, Math.PI, TAU);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    box(ctx, -8.5 * u, hy - 2 * u, 17 * u, 2.6 * u, 1 * u, '#20242c');
    box(ctx, 7 * u, ty - 1 * u, 8 * u, 13 * u, 2 * u, '#ffb703', INK, 1.1);
    box(ctx, 9 * u, ty + 2 * u, 4 * u, 4 * u, 1 * u, '#fff7ea');
  } else if (p.kind === 'boss') {
    // 金领带、墨镜与公文包
    ctx.fillStyle = '#f6b93b';
    ctx.beginPath();
    ctx.moveTo(0, ty + 1 * u);
    ctx.lineTo(2.2 * u, ty + 8 * u);
    ctx.lineTo(0, ty + 11 * u);
    ctx.lineTo(-2.2 * u, ty + 8 * u);
    ctx.closePath();
    ctx.fill();
    box(ctx, -5.4 * u, hy - 1.4 * u, 4.6 * u, 3 * u, 1 * u, INK);
    box(ctx, 0.8 * u, hy - 1.4 * u, 4.6 * u, 3 * u, 1 * u, INK);
    ctx.fillRect(-1 * u, hy - 0.6 * u, 2 * u, 1 * u);
    box(ctx, 6 * u, ty + 10 * u, 9 * u, 8 * u, 1.6 * u, '#7c4a2b', INK, 1);
  } else if (p.kind === 'mover') {
    // 鸭舌帽与头顶的纸箱
    ctx.fillStyle = '#e0563b';
    ctx.beginPath();
    ctx.arc(0, hy - 2 * u, 7.4 * u, Math.PI, TAU);
    ctx.fill();
    ctx.fillRect(0, hy - 3.2 * u, 10 * u, 2.4 * u);
    const by = hy - 20 * u;
    box(ctx, -13 * u, by, 26 * u, 16 * u, 2 * u, '#c89b6a', INK, 1.2);
    ctx.fillStyle = '#e8d2b0';
    ctx.fillRect(-13 * u, by + 7 * u, 26 * u, 2.4 * u);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-7 * u, ty + 2 * u);
    ctx.lineTo(-9 * u, by + 16 * u);
    ctx.moveTo(7 * u, ty + 2 * u);
    ctx.lineTo(9 * u, by + 16 * u);
    ctx.stroke();
  }
  ctx.restore();
}

/** 头顶的耐心圈：圈越空越红，快见底时会抖 */
export function paintPatience(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  unit: number,
  remain: number,
  time: number,
): void {
  const r = 6.2 * unit;
  const k = clamp(remain, 0, 1);
  const color = k > 0.55 ? CALM : k > 0.28 ? WARN : DANGER;
  const shake = k < 0.28 ? Math.sin(time * 30) * 1.2 : 0;
  ctx.save();
  ctx.translate(x + shake, y);
  disc(ctx, 0, 0, r + 1.6, 'rgba(255,255,255,0.9)');
  ctx.strokeStyle = 'rgba(29,35,48,0.16)';
  ctx.lineWidth = 2.4 * unit;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + TAU * k);
  ctx.stroke();
  ctx.restore();
}

/** 目的地气泡：写着要去几楼 */
export function paintBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  unit: number,
  to: number,
  from: number,
  urgent: boolean,
): void {
  const w = 26 * unit;
  const h = 14 * unit;
  const up = to > from;
  ctx.save();
  ctx.translate(x, y);
  box(ctx, -w / 2, -h, w, h, 4 * unit, urgent ? '#ffe1e1' : '#fffaf0', INK, 1.1);
  ctx.beginPath();
  ctx.moveTo(-3 * unit, -0.5);
  ctx.lineTo(0, 3.4 * unit);
  ctx.lineTo(3 * unit, -0.5);
  ctx.closePath();
  ctx.fillStyle = urgent ? '#ffe1e1' : '#fffaf0';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.font = `700 ${Math.round(8.4 * unit)}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = up ? '#2f7d4f' : '#b5443c';
  ctx.fillText(`${up ? '▲' : '▼'}${to + 1}F`, 0, -h / 2 + 0.5);
  ctx.restore();
}

/** 楼层高亮：拖拽时的落点、点选时的提示 */
export function paintFloorHighlight(
  ctx: CanvasRenderingContext2D,
  L: Layout,
  floor: number,
  color: string,
  alpha: number,
): void {
  const base = floorBaseY(L, floor);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(L.roomX, base - L.floorH, L.roomW, L.floorH);
  ctx.globalAlpha = Math.min(1, alpha + 0.3);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([7, 5]);
  rr(ctx, L.roomX + 1, base - L.floorH + 1, L.roomW - 2, L.floorH - 2, 4);
  ctx.stroke();
  ctx.restore();
}

export function floorMid(L: Layout, floor: number): number {
  return floorMidY(L, floor);
}
