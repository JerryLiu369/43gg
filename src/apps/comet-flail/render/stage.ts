/** The mountain-top star terrace under an eclipsing moon. */
import { ARENA_R } from '../content.ts';
import { TAU, clamp, hash } from '../mathx.ts';
import { TILT, blob, drawGlow, makeCanvas, oval, paint, poly, type Ctx, type Glow, type Rim } from './draw.ts';

const FLOOR_SCALE = 1.5;
const EDGE = 26;

export const LANTERN_ANGLES = [0.1, 0.3, 0.7, 0.9, 1.1, 1.3, 1.7, 1.9].map((k) => k * Math.PI);

export function lanternPosts(): Array<{ x: number; y: number }> {
  return LANTERN_ANGLES.map((a) => ({ x: Math.cos(a) * (ARENA_R + 12), y: Math.sin(a) * (ARENA_R + 12) }));
}

export function buildFloor(): HTMLCanvasElement {
  const R = ARENA_R + EDGE;
  const c = makeCanvas(R * 2 * FLOOR_SCALE, R * 2 * TILT * FLOOR_SCALE);
  const g = c.getContext('2d')!;
  g.setTransform(FLOOR_SCALE, 0, 0, FLOOR_SCALE * TILT, R * FLOOR_SCALE, R * TILT * FLOOR_SCALE);

  const disc = (r: number, fill: string | CanvasGradient) => {
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.fillStyle = fill;
    g.fill();
  };
  disc(R, '#8b86ad');
  disc(R - 7, '#3d3a5a');
  const base = g.createRadialGradient(0, -60, 40, 0, 0, ARENA_R);
  base.addColorStop(0, '#777096');
  base.addColorStop(0.65, '#625c84');
  base.addColorStop(1, '#4d486e');
  disc(ARENA_R, base);

  // Slabs: concentric courses of weathered stone
  const courses = [92, 168, 252, 340, 428, 500, ARENA_R];
  for (let c0 = 0; c0 < courses.length - 1; c0 += 1) {
    const r0 = courses[c0];
    const r1 = courses[c0 + 1];
    const n = Math.round((r0 + r1) / 38);
    const offset = hash(c0 * 31) * TAU;
    for (let i = 0; i < n; i += 1) {
      const a0 = offset + (i / n) * TAU;
      const a1 = offset + ((i + 1) / n) * TAU;
      const shade = hash(c0 * 97 + i * 13) - 0.5;
      g.beginPath();
      g.arc(0, 0, r1 - 1.4, a0 + 1.4 / r1, a1 - 1.4 / r1);
      g.arc(0, 0, r0 + 1.4, a1 - 1.4 / r0, a0 + 1.4 / r0, true);
      g.closePath();
      g.fillStyle = shade > 0 ? `rgba(190,178,226,${shade * 0.3})` : `rgba(20,14,44,${-shade * 0.38})`;
      g.fill();
      // Top edge highlight and bottom shadow give each slab a bevel
      g.strokeStyle = 'rgba(214,204,244,0.2)';
      g.lineWidth = 1;
      g.beginPath();
      g.arc(0, 0, r0 + 2.6, a0 + 0.012, a1 - 0.012);
      g.stroke();
      g.strokeStyle = 'rgba(16,10,34,0.55)';
      g.lineWidth = 1.8;
      g.beginPath();
      g.arc(0, 0, r1 - 0.8, a0, a1);
      g.moveTo(Math.cos(a0) * r0, Math.sin(a0) * r0);
      g.lineTo(Math.cos(a0) * r1, Math.sin(a0) * r1);
      g.stroke();
    }
  }

  // Grain, pits and hairline cracks
  for (let i = 0; i < 2600; i += 1) {
    const a = hash(i) * TAU;
    const r = Math.sqrt(hash(i + 5000)) * (ARENA_R - 6);
    const size = 0.7 + hash(i + 900) * 2.1;
    g.fillStyle = hash(i + 77) > 0.5 ? 'rgba(220,212,250,0.16)' : 'rgba(18,10,36,0.3)';
    g.beginPath();
    g.arc(Math.cos(a) * r, Math.sin(a) * r, size, 0, TAU);
    g.fill();
  }
  g.strokeStyle = 'rgba(18,10,38,0.62)';
  for (let i = 0; i < 26; i += 1) {
    const a = hash(i * 7 + 1) * TAU;
    const r = 130 + hash(i * 7 + 2) * (ARENA_R - 160);
    let x = Math.cos(a) * r;
    let y = Math.sin(a) * r;
    let dir = hash(i * 7 + 3) * TAU;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 6; k += 1) {
      dir += (hash(i * 31 + k) - 0.5) * 1.5;
      x += Math.cos(dir) * 11;
      y += Math.sin(dir) * 11;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  // Moss creeping in from the rim
  for (let i = 0; i < 420; i += 1) {
    const cluster = Math.floor(i / 30);
    const a = hash(cluster * 51) * TAU + (hash(i * 3) - 0.5) * 0.28;
    const r = ARENA_R - 4 - Math.pow(hash(i * 5), 2) * 62;
    g.fillStyle = hash(i) > 0.5 ? 'rgba(84,150,122,0.35)' : 'rgba(50,100,98,0.42)';
    g.beginPath();
    g.arc(Math.cos(a) * r, Math.sin(a) * r, 2 + hash(i * 11) * 4.5, 0, TAU);
    g.fill();
  }

  // Inlaid bronze star chart
  const ring = (r: number, w: number, alpha: number) => {
    g.strokeStyle = `rgba(222,178,98,${alpha})`;
    g.lineWidth = w;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.stroke();
  };
  ring(92, 3.4, 0.72);
  ring(80, 1.2, 0.45);
  ring(252, 2.2, 0.48);
  ring(265, 1, 0.3);
  ring(ARENA_R - 22, 2.6, 0.52);
  for (let i = 0; i < 28; i += 1) {
    const a = (i / 28) * TAU;
    g.strokeStyle = 'rgba(222,178,98,0.48)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(Math.cos(a) * 252, Math.sin(a) * 252);
    g.lineTo(Math.cos(a) * 265, Math.sin(a) * 265);
    g.stroke();
    // One small constellation per lunar mansion
    const pts: Array<[number, number]> = [];
    const count = 3 + Math.floor(hash(i * 19) * 3);
    for (let k = 0; k < count; k += 1) {
      const aa = a + 0.03 + (k / count) * (TAU / 28 - 0.06);
      const rr = 292 + hash(i * 41 + k) * 40;
      pts.push([Math.cos(aa) * rr, Math.sin(aa) * rr]);
    }
    g.strokeStyle = 'rgba(190,206,255,0.24)';
    g.lineWidth = 1;
    g.beginPath();
    pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    for (const [x, y] of pts) {
      g.fillStyle = 'rgba(240,214,150,0.7)';
      g.beginPath();
      g.arc(x, y, 2.2, 0, TAU);
      g.fill();
    }
  }
  // Eight trigrams around the centre
  for (let i = 0; i < 8; i += 1) {
    g.save();
    g.rotate((i / 8) * TAU);
    g.fillStyle = 'rgba(222,178,98,0.5)';
    for (let line = 0; line < 3; line += 1) {
      const y = -150 + line * 9;
      if ((i >> line) & 1) g.fillRect(-17, y, 34, 4);
      else {
        g.fillRect(-17, y, 14, 4);
        g.fillRect(3, y, 14, 4);
      }
    }
    g.restore();
  }
  // Central medallion: a crescent cradling a star
  disc(74, 'rgba(30,22,58,0.55)');
  g.fillStyle = 'rgba(226,186,108,0.72)';
  g.beginPath();
  g.arc(0, 0, 54, 0.35, TAU - 1.2);
  g.arc(10, -11, 43, TAU - 1.35, 0.5, true);
  g.closePath();
  g.fill();
  g.beginPath();
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * TAU - Math.PI / 2;
    const r = i % 2 ? 7 : 23;
    g.lineTo(13 + Math.cos(a) * r, -13 + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  // Carved cloud scrolls along the rim stones
  g.strokeStyle = 'rgba(30,22,56,0.6)';
  g.lineWidth = 2;
  for (let i = 0; i < 44; i += 1) {
    g.save();
    g.rotate((i / 44) * TAU);
    g.beginPath();
    g.arc(-9, -(ARENA_R + 14), 8, Math.PI * 0.9, Math.PI * 2.3);
    g.arc(5, -(ARENA_R + 11), 6, Math.PI * 0.6, Math.PI * 2.2);
    g.stroke();
    g.restore();
  }
  return c;
}

export function drawFloor(ctx: Ctx, floor: HTMLCanvasElement, decals: HTMLCanvasElement, time: number): void {
  const R = ARENA_R + EDGE;
  // The pillar of rock the terrace stands on
  const depth = 150;
  const cliff = ctx.createLinearGradient(0, 0, 0, R * TILT + depth);
  cliff.addColorStop(0, '#3a3358');
  cliff.addColorStop(0.6, '#251f44');
  cliff.addColorStop(1, 'rgba(30,24,66,0)');
  ctx.fillStyle = cliff;
  ctx.beginPath();
  ctx.ellipse(0, 0, R, R * TILT, 0, 0, Math.PI);
  for (let i = 24; i >= 0; i -= 1) {
    const a = (i / 24) * Math.PI;
    const jag = depth * (0.5 + hash(i * 17) * 0.62) * (0.35 + Math.sin(a) * 0.65);
    ctx.lineTo(Math.cos(a) * R * 0.93, Math.sin(a) * R * TILT + jag);
  }
  ctx.closePath();
  ctx.fill();
  for (let i = 1; i < 30; i += 1) {
    const a = (i / 30) * Math.PI;
    const x = Math.cos(a) * R;
    const y = Math.sin(a) * R * TILT;
    ctx.strokeStyle = 'rgba(150,134,200,0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y + 4);
    ctx.lineTo(x * 0.985 + (hash(i * 3) - 0.5) * 14, y + 36 + hash(i * 5) * 52);
    ctx.stroke();
  }
  // Rim course with hanging banners that stir in the wind
  ctx.strokeStyle = '#625b86';
  ctx.lineWidth = 20;
  ctx.beginPath();
  ctx.ellipse(0, 10, R - 2, (R - 2) * TILT, 0, 0.02, Math.PI - 0.02);
  ctx.stroke();
  for (let i = 0; i < 7; i += 1) {
    const a = ((i + 1) / 8) * Math.PI;
    const x = Math.cos(a) * R;
    const y = Math.sin(a) * R * TILT + 16;
    const sway = Math.sin(time * 1.7 + i * 1.3) * 7;
    paint(ctx, null, () => poly(ctx, [x - 11, y, x + 11, y, x + 11 + sway, y + 52, x + sway, y + 43, x - 11 + sway, y + 52]), i % 2 ? '#7c2a30' : '#8d3a2c');
    ctx.strokeStyle = '#d3a760';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x + sway * 0.45, y + 21, 5.5, 0.4, 5.2);
    ctx.stroke();
  }
  ctx.drawImage(floor, -R, -R * TILT, R * 2, R * 2 * TILT);
  ctx.drawImage(decals, -ARENA_R, -ARENA_R * TILT, ARENA_R * 2, ARENA_R * 2 * TILT);
}

/** A stone lantern post at the terrace edge, feet at (x, y) in draw space */
export function drawPost(ctx: Ctx, x: number, y: number, rim: Rim | null, glows: Glow[], time: number, index: number, dim: number): void {
  const flick = 1 + (hash(Math.floor(time * 9) + index * 31) - 0.5) * 0.18;
  paint(ctx, rim, () => poly(ctx, [x - 20, y + 5, x - 15, y - 9, x + 15, y - 9, x + 20, y + 5, x, y + 11]), '#6d688e');
  paint(ctx, rim, () => poly(ctx, [x - 7, y - 9, x - 6, y - 52, x + 6, y - 52, x + 7, y - 9]), '#7a749c');
  paint(ctx, rim, () => poly(ctx, [x - 16, y - 52, x + 16, y - 52, x + 13, y - 58, x - 13, y - 58]), '#8f89b0');
  paint(ctx, rim, () => poly(ctx, [x - 12, y - 58, x + 12, y - 58, x + 13, y - 80, x - 13, y - 80]), '#57517a');
  paint(ctx, null, () => poly(ctx, [x - 8, y - 61, x + 8, y - 61, x + 8.5, y - 77, x - 8.5, y - 77]), dim > 0.5 ? '#6d3448' : '#ffc66a');
  ctx.strokeStyle = '#3c3658';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y - 60);
  ctx.lineTo(x, y - 78);
  ctx.moveTo(x - 8, y - 69);
  ctx.lineTo(x + 8, y - 69);
  ctx.stroke();
  paint(ctx, rim, () => blob(ctx, [x - 27, y - 79, x - 12, y - 84, x - 5, y - 96, x + 5, y - 96, x + 12, y - 84, x + 27, y - 79, x, y - 76]), '#9a94ba');
  paint(ctx, rim, () => oval(ctx, x, y - 99, 5, 6), '#a9a3c6');
  glows.push({ x, y: y - 69, r: 27 * flick, color: 'orange', a: 0.66 * (1 - dim * 0.75) });
}

/** The ceremonial gate on the far side of the terrace */
export function drawGate(ctx: Ctx, time: number, glows: Glow[], dim: number, lettered: boolean): void {
  const y = -(ARENA_R + 6) * TILT;
  for (const side of [-1, 1] as const) {
    const x = side * 118;
    paint(ctx, null, () => poly(ctx, [x - 19, y + 12, x - 15, y - 6, x + 15, y - 6, x + 19, y + 12]), '#6d688e');
    paint(ctx, null, () => poly(ctx, [x - 10, y - 6, x - 9, y - 168, x + 9, y - 168, x + 10, y - 6]), '#8d3b34');
    ctx.fillStyle = 'rgba(255,196,150,0.3)';
    ctx.fillRect(x - 6, y - 164, 3, 156);
    const sway = Math.sin(time * 1.4 + side) * 5;
    paint(ctx, null, () => poly(ctx, [x + side * 15, y - 140, x + side * 35, y - 140, x + side * 35 + sway, y - 55, x + side * 25 + sway, y - 66, x + side * 15 + sway, y - 55]), '#a8452f');
    ctx.strokeStyle = '#e2b866';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 4; i += 1) ctx.arc(x + side * 25 + sway * (0.2 + i * 0.18), y - 126 + i * 17, 4.5, i, i + 4.6);
    ctx.stroke();
  }
  paint(ctx, null, () => poly(ctx, [-138, y - 140, 138, y - 140, 138, y - 126, -138, y - 126]), '#7d322f');
  paint(ctx, null, () => poly(ctx, [-132, y - 172, 132, y - 172, 132, y - 160, -132, y - 160]), '#8d3b34');
  const roof = (ry: number, w: number) => {
    paint(ctx, null, () => {
      ctx.beginPath();
      ctx.moveTo(-w - 30, ry - 26);
      ctx.quadraticCurveTo(-w + 6, ry - 2, -w * 0.5, ry);
      ctx.lineTo(w * 0.5, ry);
      ctx.quadraticCurveTo(w - 6, ry - 2, w + 30, ry - 26);
      ctx.quadraticCurveTo(w - 14, ry - 24, w * 0.55, ry - 29);
      ctx.lineTo(-w * 0.55, ry - 29);
      ctx.quadraticCurveTo(-w + 14, ry - 24, -w - 30, ry - 26);
      ctx.closePath();
    }, '#2f3a66');
    ctx.strokeStyle = '#7f95c8';
    ctx.lineWidth = 1.3;
    for (let x = -w * 0.8; x <= w * 0.8; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x * 0.72, ry - 28);
      ctx.lineTo(x, ry - 3);
      ctx.stroke();
    }
    ctx.strokeStyle = '#d8ad62';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-w * 0.55, ry - 29);
    ctx.lineTo(w * 0.55, ry - 29);
    ctx.stroke();
  };
  roof(y - 172, 142);
  roof(y - 199, 76);
  paint(ctx, null, () => poly(ctx, [-42, y - 160, 42, y - 160, 42, y - 128, -42, y - 128]), '#1d1836');
  ctx.strokeStyle = '#d8ad62';
  ctx.lineWidth = 2;
  ctx.strokeRect(-42, y - 160, 84, 32);
  ctx.fillStyle = '#f2d391';
  ctx.font = '700 19px "Noto Serif SC", "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // The name plaque is for the title view; in play it would fight the wave heading above it.
  if (lettered) ctx.fillText('观星台', 0, y - 143);
  else {
    ctx.beginPath();
    ctx.arc(0, y - 144, 8, 0.7, 5.6);
    ctx.stroke();
  }
  for (const side of [-1, 1] as const) {
    const x = side * 70;
    const sway = Math.sin(time * 2 + side * 2) * 4;
    ctx.strokeStyle = '#d8ad62';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y - 126);
    ctx.lineTo(x + sway, y - 108);
    ctx.stroke();
    paint(ctx, null, () => oval(ctx, x + sway, y - 95, 13, 15), dim > 0.5 ? '#5a2130' : '#d94a2c');
    paint(ctx, null, () => oval(ctx, x + sway, y - 95, 6, 14), dim > 0.5 ? '#7c3038' : '#ff8a45');
    glows.push({ x: x + sway, y: y - 95, r: 34, color: 'orange', a: 0.75 * (1 - dim * 0.8) });
  }
}

interface Ridge {
  base: number;
  amp: number;
  color: string;
  parallax: number;
  seed: number;
}

const RIDGES: Ridge[] = [
  { base: 0.4, amp: 0.2, color: '#352a63', parallax: 0.04, seed: 3 },
  { base: 0.56, amp: 0.17, color: '#2a2154', parallax: 0.08, seed: 17 },
  { base: 0.76, amp: 0.14, color: '#1e1944', parallax: 0.14, seed: 41 },
];

/** Screen-space sky: gradient, stars, the bitten moon, ridges and a sea of cloud */
export function drawSky(ctx: Ctx, w: number, h: number, camX: number, camY: number, time: number, eclipse: number, devoured: boolean): { moonX: number; moonY: number; moonR: number } {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, devoured ? '#0c0616' : '#111742');
  sky.addColorStop(0.42, devoured ? '#2a0f2c' : '#33296a');
  sky.addColorStop(0.72, devoured ? '#3a1830' : '#6a4684');
  sky.addColorStop(1, devoured ? '#160a24' : '#2b2358');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const unit = Math.min(w, h);
  for (let i = 0; i < 150; i += 1) {
    const x = ((hash(i * 3) * w - camX * 0.02) % w + w) % w;
    const y = hash(i * 3 + 1) * h * 0.7;
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(time * (0.5 + hash(i) * 1.6) + i));
    const size = (0.6 + hash(i * 3 + 2) * 1.5) * (unit / 700);
    ctx.fillStyle = `rgba(232,236,255,${tw * 0.85})`;
    ctx.fillRect(x, y, size, size);
  }
  const moonX = w * (w > h ? 0.84 : 0.8) - camX * 0.025;
  const moonY = h * (w > h ? 0.17 : 0.12) - camY * 0.015;
  const moonR = unit * 0.105;
  drawMoon(ctx, moonX, moonY, moonR, eclipse, devoured, time);

  RIDGES.forEach((ridge, index) => {
    const shift = camX * ridge.parallax;
    const baseY = h * ridge.base - camY * ridge.parallax * 0.5;
    ctx.fillStyle = devoured ? ['#2c1236', '#1f0d2c', '#150920'][index] : ridge.color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    const step = Math.max(18, w / 46);
    for (let x = -step; x <= w + step; x += step) {
      const u = (x + shift) / unit;
      const k = Math.abs(Math.sin(u * 3.1 + ridge.seed)) * 0.62 + Math.abs(Math.sin(u * 7.7 + ridge.seed * 2.3)) * 0.26 + hash(Math.floor((x + shift) / step) + ridge.seed) * 0.12;
      ctx.lineTo(x, baseY - Math.pow(k, 1.7) * ridge.amp * h);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    // Mist pooling at the foot of each range
    const mist = ctx.createLinearGradient(0, baseY - h * 0.07, 0, baseY + h * 0.08);
    mist.addColorStop(0, 'rgba(160,138,214,0)');
    mist.addColorStop(0.6, devoured ? 'rgba(130,50,90,0.2)' : 'rgba(160,140,220,0.22)');
    mist.addColorStop(1, 'rgba(160,138,214,0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, baseY - h * 0.07, w, h * 0.15);
  });
  drawClouds(ctx, w, h, camX * 0.24, h * 0.86 - camY * 0.12, time, devoured, 0.5, 5);
  return { moonX, moonY, moonR };
}

export function drawClouds(ctx: Ctx, w: number, h: number, shift: number, y: number, time: number, devoured: boolean, alpha: number, seed: number): void {
  const unit = Math.min(w, h);
  const span = w + unit * 0.7;
  for (let i = 0; i < 16; i += 1) {
    const speed = 6 + hash(i + seed) * 14;
    const x = ((((hash(i * 9 + seed) * span + time * speed - shift) % span) + span) % span) - unit * 0.35;
    const cy = y + (hash(i * 9 + seed + 1) - 0.4) * h * 0.2;
    const r = unit * (0.13 + hash(i * 9 + seed + 2) * 0.17);
    drawGlow(ctx, x, cy, r, devoured ? 'violet' : 'moon', alpha * (devoured ? 0.14 : 0.2), 0.34);
  }
}

export function drawMoon(ctx: Ctx, x: number, y: number, r: number, eclipse: number, devoured: boolean, time: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawGlow(ctx, x, y, r * 3.4, devoured ? 'red' : 'moon', devoured ? 0.34 : 0.36 * (1 - eclipse * 0.45));
  ctx.restore();
  ctx.save();
  oval(ctx, x, y, r, r);
  ctx.clip();
  const body = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0, x, y, r * 1.1);
  body.addColorStop(0, devoured ? '#4a1526' : '#efe7cd');
  body.addColorStop(1, devoured ? '#220a18' : '#b6aecd');
  ctx.fillStyle = body;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.fillStyle = devoured ? 'rgba(0,0,0,0.25)' : 'rgba(120,110,158,0.55)';
  for (const [cx, cy, cr] of [[-0.35, -0.2, 0.25], [0.18, 0.3, 0.19], [0.36, -0.34, 0.12], [-0.14, 0.45, 0.11], [0.05, -0.05, 0.08]]) {
    oval(ctx, x + cx * r, y + cy * r, cr * r, cr * r * 0.85, 0.5);
    ctx.fill();
  }
  if (eclipse > 0.01 && !devoured) {
    // The shadow of the jaws: a dark disc with teeth sliding across the face
    const k = clamp(eclipse, 0, 1);
    const sx = x - r * (2.05 - k * 1.55);
    const sy = y + r * (0.9 - k * 0.7);
    ctx.beginPath();
    for (let i = 0; i <= 64; i += 1) {
      const a = (i / 64) * TAU;
      const facing = Math.cos(a + 0.4) > 0.35;
      const rr = r * 1.13 * (facing && i % 4 === 0 ? 1.15 : 1);
      ctx.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr);
    }
    ctx.fillStyle = 'rgba(24,12,52,0.96)';
    ctx.fill();
  }
  ctx.restore();
  if (devoured) {
    ctx.strokeStyle = `rgba(255,96,80,${0.65 + Math.sin(time * 3) * 0.2})`;
    ctx.lineWidth = Math.max(1.5, r * 0.035);
    oval(ctx, x, y, r, r);
    ctx.stroke();
  }
}
