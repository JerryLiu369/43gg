/** Procedurally drawn set pieces: the drill rig, supply chutes and the worm. */
import { POWDER_NEEDED } from '../game/boss.ts';
import type { Boss } from '../game/boss.ts';
import type { Rect } from '../game/types.ts';
import { disc, line } from './sprites.ts';

type Ctx = CanvasRenderingContext2D;

export function drawDrill(solid: Ctx, glow: Ctx, r: Rect, ox: number, oy: number, powered: boolean, time: number): void {
  const x = Math.round(r.x - ox);
  const y = Math.round(r.y - oy);
  const w = r.w;
  const base = y + r.h;
  const apex = y - 14;
  // Derrick legs and bracing.
  line(solid, x - 8, base - 1, x + 2, apex, '#140d1f', 3);
  line(solid, x + w + 7, base - 1, x + w - 3, apex, '#140d1f', 3);
  line(solid, x - 8, base - 1, x + 2, apex, '#8997b0');
  line(solid, x + w + 7, base - 1, x + w - 3, apex, '#8997b0');
  for (const [a, b] of [[-5, 9], [-1, -1]] as const) {
    line(solid, x + a, y + b, x + w - 1 - a, y + b - 9, '#5b6781');
    line(solid, x + w - 1 - a, y + b, x + a, y + b - 9, '#5b6781');
  }
  solid.fillStyle = '#140d1f';
  solid.fillRect(x, apex - 4, w, 6);
  for (let i = 0; i < w - 2; i++) {
    solid.fillStyle = (i >> 1) & 1 ? '#ffd23c' : '#241a2e';
    solid.fillRect(x + 1 + i, apex - 3, 1, 3);
  }
  // Drill string and spinning bit.
  const bob = powered ? Math.round(Math.sin(time * 9) * 1) : 0;
  const bit = y + 1 + bob;
  line(solid, x + w / 2, apex + 2, x + w / 2, bit, '#c4cee0', 2);
  for (let k = 0; k < 7; k++) {
    const half = 5 - Math.floor(k * 0.72);
    solid.fillStyle = (k + (powered ? Math.floor(time * 22) : 0)) % 3 === 0 ? '#e9f1ff' : '#8693ad';
    solid.fillRect(x + Math.floor(w / 2) - half, bit + k, half * 2, 1);
  }
  // Hatch in the deck and the status lamp.
  solid.fillStyle = '#140d1f';
  solid.fillRect(x + 1, base - 2, w - 2, 3);
  const pulse = 0.6 + 0.4 * Math.sin(time * (powered ? 7 : 3));
  const lamp = powered ? '#6dffa0' : '#ff5266';
  disc(solid, x + w / 2, apex - 7, 2, lamp);
  glow.globalAlpha = pulse;
  disc(glow, x + w / 2, apex - 7, 2, lamp);
  if (powered) {
    for (let k = 0; k < 6; k++) {
      const t = (time * 0.9 + k / 6) % 1;
      glow.globalAlpha = (1 - t) * 0.85;
      glow.fillStyle = '#8dffc0';
      glow.fillRect(x + 2 + ((k * 5) % (w - 4)), Math.round(base - 3 - t * 20), 1, 3);
    }
    // A bouncing chevron: come here.
    const cy = apex - 17 + Math.round(Math.sin(time * 5) * 2);
    glow.globalAlpha = 1;
    for (let k = 0; k < 4; k++) {
      glow.fillStyle = '#b8ffd6';
      glow.fillRect(x + w / 2 - 4 + k, cy + k, 2, 1);
      glow.fillRect(x + w / 2 + 3 - k, cy + k, 2, 1);
    }
  }
  glow.globalAlpha = 1;
}

export function drawPipe(solid: Ctx, glow: Ctx, x: number, y: number, ox: number, oy: number, active: boolean, time: number): void {
  const px = Math.round(x - ox);
  const py = Math.round(y - oy);
  solid.fillStyle = '#140d1f';
  solid.fillRect(px - 8, py - 6, 17, 13);
  solid.fillStyle = '#74839d';
  solid.fillRect(px - 6, py - 6, 13, 9);
  solid.fillStyle = '#a9b6cd';
  solid.fillRect(px - 5, py - 6, 2, 9);
  for (let i = 0; i < 15; i++) {
    solid.fillStyle = (i >> 1) & 1 ? '#ffd23c' : '#241a2e';
    solid.fillRect(px - 7 + i, py + 3, 1, 3);
  }
  glow.globalAlpha = active ? 1 : 0.35;
  disc(glow, px, py - 2, 1, active && Math.floor(time * 8) % 2 ? '#baffd0' : '#4dd98a');
  glow.globalAlpha = 1;
}

export function drawBoss(solid: Ctx, glow: Ctx, b: Boss, ox: number, oy: number, time: number): void {
  if (b.dead) return;
  const stunned = b.state === 'stunned';
  const hot = b.flash > 0;
  const skin = hot ? '#ffffff' : stunned ? '#6a6f94' : b.oil > 0 ? '#58305e' : b.phase === 2 ? '#b13550' : '#93305a';
  const lit = hot ? '#ffffff' : stunned ? '#a0a8cc' : b.oil > 0 ? '#8a5a8e' : '#d25a80';
  const plate = hot ? '#ffffff' : stunned ? '#3d425e' : '#4c1b36';

  for (let i = b.segments.length - 1; i >= 0; i--) {
    const s = b.segments[i]!;
    const x = s.x - ox;
    const y = s.y - oy;
    const prev = i === 0 ? b : b.segments[i - 1]!;
    const a = Math.atan2(prev.y - s.y, prev.x - s.x);
    const nx = -Math.sin(a);
    const ny = Math.cos(a);
    // Side spines.
    for (const side of [1, -1]) {
      const wag = Math.sin(time * 7 + i * 0.9) * 0.22 * side;
      const dx = nx * side - Math.cos(a) * (0.55 + wag);
      const dy = ny * side - Math.sin(a) * (0.55 + wag);
      line(solid, x + nx * side * (s.r - 2), y + ny * side * (s.r - 2), x + dx * (s.r + 4), y + dy * (s.r + 4), '#140d1f', 3);
      line(solid, x + nx * side * (s.r - 2), y + ny * side * (s.r - 2), x + dx * (s.r + 3), y + dy * (s.r + 3), '#e9cfa8');
    }
    disc(solid, x, y, s.r + 1, '#140d1f');
    disc(solid, x, y, s.r, skin);
    disc(solid, x - 2, y - 3, s.r * 0.48, lit);
    line(solid, x + nx * (s.r - 1), y + ny * (s.r - 1), x - nx * (s.r - 1), y - ny * (s.r - 1), plate, 2);
    if (!stunned) {
      glow.globalAlpha = 0.55 + 0.45 * Math.sin(time * 4 - i * 0.8);
      glow.fillStyle = '#ff8a2a';
      for (const k of [-0.5, 0.15, 0.6]) {
        glow.fillRect(Math.round(x + Math.cos(a) * 2 + nx * k * s.r), Math.round(y + Math.sin(a) * 2 + ny * k * s.r), 1, 2);
      }
      glow.globalAlpha = 1;
    }
    if (i === 2 && (b.powder >= POWDER_NEEDED || b.powder > 4)) {
      const full = b.powder >= POWDER_NEEDED;
      glow.globalAlpha = full ? 0.6 + 0.4 * Math.sin(time * 16) : Math.min(0.55, b.powder / POWDER_NEEDED / 2);
      disc(glow, x, y, s.r * 0.6, full ? '#fff08a' : '#ff6a4a');
      glow.globalAlpha = 1;
    }
  }

  const hx = b.x - ox;
  const hy = b.y - oy;
  const ca = Math.cos(b.heading);
  const sa = Math.sin(b.heading);
  const gape = 0.28 + b.mouth * 0.62;
  disc(solid, hx, hy, 13, '#140d1f');
  disc(solid, hx, hy, 12, skin);
  disc(solid, hx - 3, hy - 4, 5, lit);
  // Gullet.
  if (b.mouth > 0.2) {
    const mx = hx + ca * 7;
    const my = hy + sa * 7;
    disc(solid, mx, my, 2 + b.mouth * 5, '#140d1f');
    disc(solid, mx, my, 1 + b.mouth * 4, '#7a1020');
    glow.globalAlpha = Math.min(1, b.mouth * 0.8);
    disc(glow, mx - ca * 2, my - sa * 2, b.mouth * 2.6, b.state === 'inhale' ? '#ffd27a' : '#ff5a1c');
    glow.globalAlpha = 1;
  }
  // Mandibles.
  for (const side of [1, -1]) {
    const a = b.heading + side * (gape + 0.5);
    const tipA = b.heading + side * gape * 0.75;
    const bx = hx + Math.cos(a) * 11;
    const by = hy + Math.sin(a) * 11;
    const tx = hx + Math.cos(tipA) * (21 + b.mouth * 3);
    const ty = hy + Math.sin(tipA) * (21 + b.mouth * 3);
    line(solid, bx, by, tx, ty, '#140d1f', 5);
    line(solid, bx, by, tx, ty, '#f1d9ae', 3);
    for (let k = 1; k <= 3; k++) {
      const t = k / 4;
      const ex = bx + (tx - bx) * t;
      const ey = by + (ty - by) * t;
      line(solid, ex, ey, ex + Math.cos(b.heading - side * 1.5) * 3, ey + Math.sin(b.heading - side * 1.5) * 3, '#fff4da');
    }
  }
  // Eyes.
  for (const side of [1, -1]) {
    for (const [along, across, r] of [[2, 7, 2], [-4, 8, 1]] as const) {
      const ex = hx + ca * along - sa * across * side;
      const ey = hy + sa * along + ca * across * side;
      disc(solid, ex, ey, r, '#140d1f');
      if (stunned) {
        solid.fillStyle = '#dfe4ff';
        solid.fillRect(Math.round(ex), Math.round(ey), 1, 1);
      } else {
        glow.fillStyle = b.state === 'telegraph' ? '#ffffff' : '#ffe24a';
        glow.fillRect(Math.round(ex), Math.round(ey), r, r);
      }
    }
  }
  if (stunned) {
    glow.fillStyle = '#fff6a8';
    for (let k = 0; k < 4; k++) {
      const a = time * 5 + (k * Math.PI) / 2;
      glow.fillRect(Math.round(hx + Math.cos(a) * 14), Math.round(hy - 15 + Math.sin(a) * 3), 2, 2);
    }
  }
  if (b.state === 'telegraph') {
    glow.globalAlpha = 0.4 + 0.5 * Math.abs(Math.sin(time * 20));
    const dx = b.tx - b.x;
    const dy = b.ty - b.y;
    const d = Math.hypot(dx, dy) || 1;
    glow.fillStyle = '#ff4a5e';
    for (let k = 20; k < d + 24; k += 6) glow.fillRect(Math.round(hx + (dx / d) * k), Math.round(hy + (dy / d) * k), 2, 2);
    glow.globalAlpha = 1;
  }
}
