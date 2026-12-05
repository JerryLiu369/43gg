/** Axis-aligned bodies against the matter grid. */
import { KIND, KIND_POWDER, KIND_SOLID, M } from '../sim/materials.ts';
import type { World } from '../sim/world.ts';
import type { Body } from './types.ts';

const EDGE = 0.001;

export function blockedAt(world: World, x: number, y: number, w: number, h: number, throughPowder: boolean): boolean {
  const x0 = Math.floor(x);
  const x1 = Math.floor(x + w - EDGE);
  const y0 = Math.floor(y);
  const y1 = Math.floor(y + h - EDGE);
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const k = KIND[world.get(cx, cy)];
      if (k === KIND_SOLID || (k === KIND_POWDER && !throughPowder)) return true;
    }
  }
  return false;
}

/** Fraction of the body's cells occupied by each kind of matter. */
export interface Soak {
  liquid: number;
  powder: number;
  water: number;
  lava: number;
  acid: number;
  fire: number;
  burnoil: number;
  oil: number;
  cryo: number;
}

export function soak(world: World, b: Body): Soak {
  const s: Soak = { liquid: 0, powder: 0, water: 0, lava: 0, acid: 0, fire: 0, burnoil: 0, oil: 0, cryo: 0 };
  const x0 = Math.floor(b.x);
  const x1 = Math.floor(b.x + b.w - EDGE);
  const y0 = Math.floor(b.y);
  // Include the row under the feet so standing on lava or acid counts.
  const y1 = Math.floor(b.y + b.h + 0.6);
  let total = 0;
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      total++;
      const m = world.get(cx, cy);
      switch (m) {
        case M.WATER:
          s.water++;
          s.liquid++;
          break;
        case M.LAVA:
          s.lava++;
          s.liquid++;
          break;
        case M.ACID:
          s.acid++;
          s.liquid++;
          break;
        case M.OIL:
          s.oil++;
          s.liquid++;
          break;
        case M.BURNOIL:
          s.burnoil++;
          s.liquid++;
          break;
        case M.CRYO:
          s.cryo++;
          s.liquid++;
          break;
        case M.FIRE:
        case M.EMBER:
          s.fire++;
          break;
        default:
          if (KIND[m] === KIND_POWDER && cy < Math.floor(b.y + b.h - EDGE)) s.powder++;
      }
    }
  }
  const inv = 1 / Math.max(1, total);
  for (const k of Object.keys(s) as (keyof Soak)[]) s[k] *= inv;
  return s;
}

/**
 * Moves a body by its velocity, one cell at a time per axis. Small ledges are stepped over, and a
 * body already inside powder (buried) pushes through it instead of locking up.
 */
export function moveBody(world: World, b: Body, stepUp: number, throughPowder: boolean): void {
  // Something solidified around the body (quenched lava, fresh ice): climb out.
  if (blockedAt(world, b.x, b.y, b.w, b.h, true)) {
    b.y -= 0.7;
    if (b.y < 5) b.y = 5;
    b.vy = Math.min(b.vy, 0);
    b.onGround = true;
    return;
  }
  const ghost = throughPowder || blockedAt(world, b.x, b.y, b.w, b.h, false);

  let left = b.vx;
  while (Math.abs(left) > 1e-4) {
    const s = Math.max(-1, Math.min(1, left));
    left -= s;
    const nx = b.x + s;
    if (!blockedAt(world, nx, b.y, b.w, b.h, ghost)) {
      b.x = nx;
      continue;
    }
    let stepped = false;
    for (let up = 1; up <= stepUp; up++) {
      if (!blockedAt(world, nx, b.y - up, b.w, b.h, ghost) && !blockedAt(world, b.x, b.y - up, b.w, b.h, ghost)) {
        b.x = nx;
        b.y -= up;
        stepped = true;
        break;
      }
    }
    if (!stepped) {
      b.vx = 0;
      break;
    }
  }

  b.onGround = false;
  left = b.vy;
  while (Math.abs(left) > 1e-4) {
    const s = Math.max(-1, Math.min(1, left));
    left -= s;
    const ny = b.y + s;
    if (!blockedAt(world, b.x, ny, b.w, b.h, ghost)) {
      b.y = ny;
      continue;
    }
    if (s > 0) {
      const snapped = Math.floor(ny + b.h - EDGE) - b.h;
      if (snapped > b.y && !blockedAt(world, b.x, snapped, b.w, b.h, ghost)) b.y = snapped;
      b.onGround = true;
      b.vy = 0;
      break;
    }
    // Bonked a ceiling: slide around a corner if it is only a nub.
    let slid = false;
    for (const off of [1, -1, 2, -2]) {
      if (!blockedAt(world, b.x + off, ny, b.w, b.h, ghost) && !blockedAt(world, b.x + off, b.y, b.w, b.h, ghost)) {
        b.x += off;
        b.y = ny;
        slid = true;
        break;
      }
    }
    if (!slid) {
      b.vy = 0;
      break;
    }
  }
  if (!b.onGround && b.vy >= 0 && blockedAt(world, b.x, b.y + 0.1, b.w, b.h, ghost)) b.onGround = true;
}

export function centerX(b: Body): number {
  return b.x + b.w / 2;
}

export function centerY(b: Body): number {
  return b.y + b.h / 2;
}

export function overlaps(b: Body, x: number, y: number, pad = 0): boolean {
  return x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad;
}

/** True when no solid cell lies on the straight line between two points. */
export function lineOfSight(world: World, x0: number, y0: number, x1: number, y1: number): boolean {
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (KIND[world.get(Math.floor(x0 + (x1 - x0) * t), Math.floor(y0 + (y1 - y0) * t))] === KIND_SOLID) return false;
  }
  return true;
}
