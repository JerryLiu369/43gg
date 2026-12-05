/** The backpack: suction, spray and the spark striker. */
import { KIND, KIND_GAS, KIND_LIQUID, KIND_PLANT, KIND_POWDER, KIND_SOLID, M, tankYield } from '../sim/materials.ts';
import { OWNER_PLAYER } from '../sim/particles.ts';
import type { Game } from './engine.ts';
import { centerX, centerY } from './physics.ts';
import type { InputFrame, RunState } from './types.ts';

export const NOZZLE = 6;
export const SUCK_CONE = 1.05;
const RAYS = 15;
const BORE_DEPTH = 7;
export const MAX_INBOUND = 900;

/** Matter already caught by the suction and flying to the nozzle. */
export class Inbound {
  count = 0;
  readonly x = new Float32Array(MAX_INBOUND);
  readonly y = new Float32Array(MAX_INBOUND);
  readonly m = new Uint8Array(MAX_INBOUND);
  readonly age = new Uint8Array(MAX_INBOUND);

  add(x: number, y: number, m: number): boolean {
    if (this.count >= MAX_INBOUND) return false;
    const i = this.count++;
    this.x[i] = x;
    this.y[i] = y;
    this.m[i] = m;
    this.age[i] = 0;
    return true;
  }

  remove(i: number): void {
    const l = --this.count;
    if (i === l) return;
    this.x[i] = this.x[l]!;
    this.y[i] = this.y[l]!;
    this.m[i] = this.m[l]!;
    this.age[i] = this.age[l]!;
  }
}

function isTreasure(m: number): boolean {
  return m === M.GOLD || m === M.CRYSTAL;
}

/**
 * Index of the tank that would take this material right now, or -1. A material claims one tank on
 * its own; overflowing into a second one only happens if the player selects an empty tank, so a long
 * dig can never clog the whole backpack with sand.
 */
export function tankFor(run: RunState, y: number, cap: number): number {
  const a = run.tanks[run.active]!;
  if (a.mat === y && a.amount > 0 && a.amount < cap) return run.active;
  let held = false;
  for (let i = 0; i < run.tanks.length; i++) {
    const t = run.tanks[i]!;
    if (t.mat !== y || t.amount <= 0) continue;
    if (t.amount < cap) return i;
    held = true;
  }
  if (a.amount <= 0) return run.active;
  if (held) return -1;
  for (let i = 0; i < run.tanks.length; i++) if (run.tanks[i]!.amount <= 0) return i;
  return -1;
}

function accepts(g: Game, m: number): boolean {
  const y = tankYield(m);
  return y === M.EMPTY || isTreasure(m) || tankFor(g.run, y, g.stats.tankCap) >= 0;
}

function absorb(g: Game, m: number): void {
  if (isTreasure(m)) {
    g.earn(m === M.CRYSTAL ? 2 : 1);
    return;
  }
  const y = tankYield(m);
  if (y === M.EMPTY) return;
  const i = tankFor(g.run, y, g.stats.tankCap);
  if (i < 0) {
    g.emitFull(y);
    return;
  }
  const t = g.run.tanks[i]!;
  if (t.amount <= 0) {
    t.mat = y;
    t.amount = 0;
  }
  // Digging solid ground yields loose grains at a slight compression.
  t.amount += 1;
  g.run.stats.sucked++;
  if (y === M.WATER && g.stats.waterHeal && ++g.waterSipped >= 630) {
    g.waterSipped = 0;
    g.heal(6);
  }
}

export function applySuction(g: Game): void {
  const p = g.player;
  const w = g.world;
  const cx = centerX(p);
  const cy = centerY(p) - 1;
  const base = Math.atan2(p.aimY, p.aimX);
  const range = g.stats.suckRange;
  const rng = g.rng;
  let budget = g.stats.suckRate;
  const offset = rng.next();
  const start = rng.int(0, RAYS - 1);
  let rejected: number = M.EMPTY;

  const dig = (x: number, y: number, m: number): boolean => {
    const hard = m === M.STONE || m === M.OBSIDIAN;
    if (m === M.BEDROCK || m === M.METAL || (hard && !g.stats.canDrill)) return false;
    if (!w.wear(y * w.w + x, hard ? 3 : 1)) return true;
    w.set(x, y, M.EMPTY);
    g.meddle(x, y);
    const caught = accepts(g, m) ? m : M.EMPTY;
    g.inbound.add(x + 0.5, y + 0.5, caught);
    if (caught === M.EMPTY) rejected = tankYield(m);
    budget--;
    return true;
  };

  // A body-sized bore just ahead, so digging always leaves a tunnel the janitor actually fits through.
  const sideways = Math.abs(p.aimX) >= Math.abs(p.aimY) * 0.85;
  const dir = (sideways ? p.aimX : p.aimY) > 0 ? 1 : -1;
  const lead = sideways
    ? dir > 0 ? Math.floor(p.x + p.w) : Math.ceil(p.x) - 1
    : dir > 0 ? Math.floor(p.y + p.h) : Math.ceil(p.y) - 1;
  const from = sideways ? Math.floor(p.y) - (p.aimY < -0.3 ? 3 : 1) : Math.floor(p.x) - 2;
  const to = sideways ? Math.floor(p.y + p.h - 0.01) + (p.aimY > 0.34 ? 2 : 0) : Math.floor(p.x + p.w) + 1;
  for (let lane = from; lane <= to && budget > 0; lane++) {
    for (let d = 0; d < BORE_DEPTH; d++) {
      const x = sideways ? lead + dir * d : lane;
      const y = sideways ? lane : lead + dir * d;
      const m = w.get(x, y);
      if (KIND[m] !== KIND_SOLID) continue;
      dig(x, y, m);
      break;
    }
  }

  for (let n = 0; n < RAYS; n++) {
    const r = (start + n * 4) % RAYS;
    const ang = base + ((r + offset) / RAYS - 0.5) * SUCK_CONE;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    let taken = 0;
    for (let d = 2; d < range; d++) {
      const x = Math.floor(cx + dx * d);
      const y = Math.floor(cy + dy * d);
      const m = w.get(x, y);
      if (m === M.EMPTY) continue;
      const k = KIND[m]!;
      if (k === KIND_SOLID) {
        if (budget > 0 && d < range * 0.72) dig(x, y, m);
        break;
      }
      if (budget <= 0 || taken >= 2) continue;
      if (rng.next() > 0.55 - (0.3 * d) / range) continue;
      if (k === KIND_PLANT) {
        w.set(x, y, M.EMPTY);
        continue;
      }
      if (k === KIND_POWDER || k === KIND_LIQUID || k === KIND_GAS || m === M.FIRE) {
        if (!accepts(g, m)) {
          rejected = tankYield(m);
          continue;
        }
        w.set(x, y, M.EMPTY);
        g.meddle(x, y);
        g.inbound.add(x + 0.5, y + 0.5, m);
        budget--;
        taken++;
      }
    }
  }
  if (rejected !== M.EMPTY) g.emitFull(rejected);

  const half = SUCK_CONE / 2 + 0.12;
  const within = (x: number, y: number, reach: number) => {
    const ex = x - cx;
    const ey = y - cy;
    const d = Math.hypot(ex, ey);
    if (d > reach) return false;
    if (d < 5) return true;
    return (ex * p.aimX + ey * p.aimY) / d > Math.cos(half);
  };

  // Flying matter, including whatever monsters throw, can be caught out of the air.
  const parts = w.particles;
  for (let i = parts.count - 1; i >= 0; i--) {
    if (parts.owner[i] === OWNER_PLAYER && parts.age[i]! < 14) continue;
    if (!within(parts.x[i]!, parts.y[i]!, range + 6)) continue;
    const m = parts.m[i]!;
    if (!accepts(g, m)) continue;
    if (g.inbound.add(parts.x[i]!, parts.y[i]!, m)) parts.remove(i);
  }
  for (let i = g.bombs.length - 1; i >= 0; i--) {
    const b = g.bombs[i]!;
    if (!within(b.x, b.y, range + 8)) continue;
    const ex = cx - b.x;
    const ey = cy - b.y;
    const d = Math.hypot(ex, ey) || 1;
    b.vx = b.vx * 0.8 + (ex / d) * 0.75;
    b.vy = b.vy * 0.8 + (ey / d) * 0.75;
    if (d < 9) {
      g.bombs.splice(i, 1);
      for (let k = 0; k < 45; k++) absorb(g, M.GUNPOWDER);
      g.discover('defuse', b.x, b.y);
    }
  }
  // Light creatures get dragged toward the nozzle.
  for (const e of g.enemies) {
    if (e.kind !== 'bat' && e.kind !== 'wisp' && e.kind !== 'imp' && e.kind !== 'slime') continue;
    if (!within(centerX(e), centerY(e), range)) continue;
    e.vx -= p.aimX * 0.07;
    e.vy -= p.aimY * 0.07;
    e.aggro = true;
  }
  for (const k of g.pickups) {
    if (!within(k.x, k.y, range + 24)) continue;
    const ex = cx - k.x;
    const ey = cy - k.y;
    const d = Math.hypot(ex, ey) || 1;
    k.vx += (ex / d) * 0.45;
    k.vy += (ey / d) * 0.45;
    k.age = Math.max(k.age, 20);
  }
}

export function updateInbound(g: Game): void {
  const p = g.player;
  const tx = centerX(p) + p.aimX * 4;
  const ty = centerY(p) - 1 + p.aimY * 4;
  const q = g.inbound;
  for (let i = q.count - 1; i >= 0; i--) {
    const ex = tx - q.x[i]!;
    const ey = ty - q.y[i]!;
    const d = Math.hypot(ex, ey);
    const age = Math.min(250, q.age[i]! + 1);
    q.age[i] = age;
    const speed = 1.1 + age * 0.22;
    if (d <= speed + 1.5 || age > 60) {
      absorb(g, q.m[i]!);
      q.remove(i);
      continue;
    }
    // A touch of swirl makes the stream read as a vortex.
    const swirl = (i & 1 ? 1 : -1) * Math.max(0, 0.45 - age * 0.02);
    q.x[i] = q.x[i]! + (ex / d) * speed - (ey / d) * swirl * speed;
    q.y[i] = q.y[i]! + (ey / d) * speed + (ex / d) * swirl * speed;
  }
}

export function applySpray(g: Game, justPressed: boolean): void {
  const p = g.player;
  const run = g.run;
  if (justPressed && run.tanks[run.active]!.amount <= 0) {
    let best = -1;
    for (let i = 0; i < run.tanks.length; i++) {
      if (run.tanks[i]!.amount > 0 && (best < 0 || run.tanks[i]!.amount > run.tanks[best]!.amount)) best = i;
    }
    if (best >= 0) run.active = best;
  }
  const tank = run.tanks[run.active]!;
  if (tank.amount <= 0) {
    p.spraying = false;
    return;
  }
  const rng = g.rng;
  const w = g.world;
  const cx = centerX(p);
  const cy = centerY(p) - 1;
  let sx = cx + p.aimX * NOZZLE;
  let sy = cy + p.aimY * NOZZLE;
  const front = KIND[w.get(Math.floor(sx), Math.floor(sy))];
  if (front === KIND_SOLID || front === KIND_POWDER) {
    sx = cx;
    sy = cy;
  }
  const base = Math.atan2(p.aimY, p.aimX);
  const mat = tank.mat;
  const gaseous = KIND[mat] === KIND_GAS;
  const count = Math.min(g.stats.sprayRate, tank.amount);
  for (let i = 0; i < count; i++) {
    const a = base + rng.range(-0.1, 0.1);
    const s = g.stats.spraySpeed * rng.range(0.82, 1.12) * (gaseous ? 1.15 : 1);
    const jitter = rng.range(-1.2, 1.2);
    w.particles.add(
      sx - p.aimY * jitter,
      sy + p.aimX * jitter,
      Math.cos(a) * s + p.vx * 0.35,
      Math.sin(a) * s + p.vy * 0.2 - 0.25,
      mat,
      OWNER_PLAYER,
    );
    tank.amount--;
  }
  if (tank.amount <= 0) {
    tank.amount = 0;
    tank.mat = M.EMPTY;
  }
  p.spraying = true;
  // Newton's third law doubles as a second jet.
  p.vx -= p.aimX * 0.055;
  if (p.aimY > 0.35) p.vy -= p.aimY * (p.vy > -1.35 ? 0.15 : 0.04);
  else if (p.aimY < -0.5) p.vy -= p.aimY * 0.05;
}

export function selectTank(run: RunState, input: InputFrame): boolean {
  const n = run.tanks.length;
  if (input.slot >= 0 && input.slot < n && input.slot !== run.active) {
    run.active = input.slot;
    return true;
  }
  if (input.cycle !== 0) {
    run.active = (run.active + (input.cycle > 0 ? 1 : n - 1)) % n;
    return true;
  }
  return false;
}

export function throwSparks(g: Game): void {
  const p = g.player;
  const base = Math.atan2(p.aimY, p.aimX);
  const n = g.stats.sparkCount;
  for (let i = 0; i < n; i++) {
    const a = base + (i - (n - 1) / 2) * 0.13 + g.rng.range(-0.03, 0.03);
    g.sparks.push({
      x: centerX(p) + p.aimX * NOZZLE,
      y: centerY(p) - 1 + p.aimY * NOZZLE,
      vx: Math.cos(a) * 4.4,
      vy: Math.sin(a) * 4.4 - 0.2,
      life: 26,
    });
  }
  g.events.push({ t: 'spark' });
}

/** Sets alight whatever is around a point. */
export function ignite(g: Game, x: number, y: number, r: number): void {
  const w = g.world;
  const rng = g.rng;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      const cx = Math.floor(x) + dx;
      const cy = Math.floor(y) + dy;
      const m = w.get(cx, cy);
      if (m === M.EMPTY) {
        if (rng.chance(0.45)) w.set(cx, cy, M.FIRE, rng.int(10, 24));
      } else if (m === M.OIL) {
        w.set(cx, cy, M.BURNOIL, rng.int(110, 200));
      } else if (m === M.GAS || m === M.MOSS || m === M.FUNGUS) {
        w.set(cx, cy, M.FIRE, rng.int(16, 30));
      } else if (m === M.GUNPOWDER) {
        if (w.data[cy * w.w + cx] === 0) {
          w.data[cy * w.w + cx] = rng.int(3, 9);
          w.wake(cx, cy);
        }
      } else if (m === M.WOOD) {
        if (rng.chance(0.3)) w.set(cx, cy, M.EMBER, rng.int(150, 250));
      } else if (m === M.SNOW || m === M.ICE) {
        if (rng.chance(0.18)) w.set(cx, cy, M.WATER);
      }
    }
  }
}

export function updateSparks(g: Game): void {
  for (let i = g.sparks.length - 1; i >= 0; i--) {
    const s = g.sparks[i]!;
    s.vy += 0.07;
    s.life--;
    const steps = Math.ceil(Math.max(Math.abs(s.vx), Math.abs(s.vy), 1));
    let dead = s.life <= 0;
    for (let k = 0; k < steps && !dead; k++) {
      s.x += s.vx / steps;
      s.y += s.vy / steps;
      if (g.sparkHits(s.x, s.y)) {
        ignite(g, s.x, s.y, 2);
        dead = true;
        break;
      }
      const m = g.world.get(Math.floor(s.x), Math.floor(s.y));
      if (m === M.EMPTY || m === M.SMOKE || m === M.STEAM) continue;
      if (m !== M.WATER && m !== M.CRYO) {
        // Back off into open air so the flame has somewhere to stand.
        ignite(g, s.x - s.vx / steps, s.y - s.vy / steps, 3);
      }
      dead = true;
    }
    g.meddle(s.x, s.y);
    if (dead) {
      if (s.life <= 0) ignite(g, s.x, s.y, 1);
      g.sparks.splice(i, 1);
    }
  }
}
