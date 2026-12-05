/** Procedural strata. Same seed, floor and difficulty always produce the same level. */
import { KIND, KIND_SOLID, M } from '../sim/materials.ts';
import { Rng, fbm, hashSeed } from '../sim/rng.ts';
import { World } from '../sim/world.ts';
import { BOSS_FLOOR, FLOORS } from './floors.ts';
import { blockedAt } from './physics.ts';
import { DIFFICULTIES } from './types.ts';
import type { Difficulty, EnemyKind, Rect } from './types.ts';

export const LEVEL_W = 352;
export const LEVEL_H = 448;
export const ARENA_W = 320;
export const ARENA_H = 232;
/** Ceiling chutes in the boss arena that the company keeps restocking. */
export const SUPPLY_PIPES: ReadonlyArray<number> = [108, 212];

export interface Spawn {
  kind: EnemyKind;
  x: number;
  y: number;
  /** Ticks it waits after noticing the janitor before making its first move. */
  nap?: number;
}

export interface FloorData {
  floor: number;
  world: World;
  spawn: { x: number; y: number };
  exit: Rect | null;
  enemies: Spawn[];
  boss: { x: number; y: number } | null;
}

export const ENEMY_SIZE: Record<EnemyKind, readonly [number, number]> = {
  slime: [9, 7],
  bat: [8, 6],
  beetle: [10, 7],
  shroom: [9, 11],
  toad: [11, 8],
  imp: [7, 9],
  slug: [13, 7],
  wisp: [8, 8],
  dummy: [7, 12],
};

export const FLYERS: ReadonlySet<EnemyKind> = new Set<EnemyKind>(['bat', 'imp', 'wisp']);

type Point = { x: number; y: number };

function ellipse(world: World, cx: number, cy: number, rx: number, ry: number, fn: (x: number, y: number, t: number) => void): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      const t = dx * dx + dy * dy;
      if (t <= 1 && world.inside(x, y) && world.get(x, y) !== M.BEDROCK) fn(x, y, t);
    }
  }
}

export function fillRect(world: World, x: number, y: number, w: number, h: number, m: number, data = 0): void {
  for (let cy = Math.floor(y); cy < y + h; cy++) {
    for (let cx = Math.floor(x); cx < x + w; cx++) {
      if (world.get(cx, cy) !== M.BEDROCK) world.set(cx, cy, m, data);
    }
  }
}

function bedrockFrame(world: World, thick: number): void {
  for (let y = 0; y < world.h; y++) {
    for (let x = 0; x < world.w; x++) {
      if (x < thick || y < thick || x >= world.w - thick || y >= world.h - thick) {
        world.mat[y * world.w + x] = M.BEDROCK;
      }
    }
  }
}

function tunnel(world: World, a: Point, b: Point, radius: number, rng: Rng, fn: (x: number, y: number) => void): void {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const steps = Math.ceil(len / 3);
  const phase = rng.next() * 6.28;
  const amp = rng.range(4, 14);
  for (let i = 0; i <= steps; i++) {
    const t = i / Math.max(1, steps);
    const wob = Math.sin(t * Math.PI * 2 + phase) * amp * Math.sin(t * Math.PI);
    const x = a.x + (b.x - a.x) * t + wob;
    const y = a.y + (b.y - a.y) * t;
    ellipse(world, x, y, radius, radius, fn);
  }
}

/** A cavity whose lower half holds liquid inside a shell the backpack can break open. */
function pool(world: World, rng: Rng, cx: number, cy: number, rx: number, ry: number, liquid: number, shell: number): void {
  const level = cy - ry * 0.15 + rng.range(-1, 2);
  ellipse(world, cx, cy, rx + 3, ry + 3, (x, y) => {
    if (y >= level - 1) world.set(x, y, shell);
  });
  ellipse(world, cx, cy, rx, ry, (x, y) => {
    world.set(x, y, y >= level ? liquid : M.EMPTY);
  });
}

/** A seam of loose matter packed inside rock; it pours out when breached. */
function seam(world: World, rng: Rng, cx: number, cy: number, rx: number, ry: number, m: number): void {
  const wob = rng.int(1, 9999);
  ellipse(world, cx, cy, rx, ry, (x, y, t) => {
    const d = world.get(x, y);
    if (KIND[d] === KIND_SOLID && t < 0.65 + fbm(wob, x / 6, y / 6) * 0.6) world.set(x, y, m);
  });
}

function blob(world: World, rng: Rng, cx: number, cy: number, r: number, m: number): void {
  const wob = rng.int(1, 9999);
  ellipse(world, cx, cy, r * 1.35, r, (x, y, t) => {
    const d = world.get(x, y);
    if ((d === M.DIRT || d === M.STONE || d === M.ICE) && t < 0.4 + fbm(wob, x / 3, y / 3)) world.set(x, y, m);
  });
}

function findSpot(rng: Rng, world: World, avoid: Point[], minDist: number, margin = 20): Point {
  let best: Point = { x: world.w / 2, y: world.h / 2 };
  for (let tries = 0; tries < 60; tries++) {
    const p = { x: rng.int(margin, world.w - margin), y: rng.int(margin + 34, world.h - margin) };
    best = p;
    if (avoid.every((a) => Math.hypot(a.x - p.x, a.y - p.y) >= minDist)) return p;
  }
  return best;
}

function beam(world: World, rng: Rng, x: number, y: number): void {
  const len = rng.int(16, 34);
  for (let i = 0; i < len; i++) {
    if (world.get(x + i, y) === M.EMPTY) world.set(x + i, y, M.WOOD);
    if (world.get(x + i, y + 1) === M.EMPTY) world.set(x + i, y + 1, M.WOOD);
  }
  for (const px of [x + 2, x + len - 4]) {
    for (let yy = y + 2; yy < y + 34; yy++) {
      if (world.get(px, yy) !== M.EMPTY) break;
      world.set(px, yy, M.WOOD);
      world.set(px + 1, yy, M.WOOD);
    }
  }
}

/** Surface growth: moss lips, glowing fungus and crystals clinging to cave walls. */
function decorate(world: World, rng: Rng, floor: number): void {
  const w = world.w;
  const mossRate = floor === 0 ? 0.55 : floor === 3 ? 0.4 : 0;
  const fungusCount = [26, 12, 6, 44, 6][floor] ?? 0;
  const crystalCount = [9, 9, 20, 9, 14][floor] ?? 0;
  if (mossRate > 0) {
    for (let y = 8; y < world.h - 8; y++) {
      for (let x = 6; x < w - 6; x++) {
        if (world.get(x, y) !== M.DIRT || world.get(x, y - 1) !== M.EMPTY) continue;
        if (fbm(floor + 91, x / 14, y / 14) > 0.5 && rng.chance(mossRate)) {
          world.set(x, y - 1, M.MOSS);
          if (rng.chance(0.28) && world.get(x, y - 2) === M.EMPTY) world.set(x, y - 2, M.MOSS);
        }
      }
    }
  }
  let made = 0;
  for (let tries = 0; tries < 6000 && made < fungusCount; tries++) {
    const x = rng.int(8, w - 9);
    const y = rng.int(30, world.h - 10);
    if (world.get(x, y) !== M.EMPTY || KIND[world.get(x, y + 1)] !== KIND_SOLID) continue;
    const tall = rng.int(2, 4);
    for (let k = 0; k < tall; k++) if (world.get(x, y - k) === M.EMPTY) world.set(x, y - k, M.FUNGUS);
    for (let k = -2; k <= 2; k++) if (world.get(x + k, y - tall) === M.EMPTY) world.set(x + k, y - tall, M.FUNGUS);
    made++;
  }
  made = 0;
  for (let tries = 0; tries < 6000 && made < crystalCount; tries++) {
    const x = rng.int(8, w - 9);
    const y = rng.int(30, world.h - 10);
    if (world.get(x, y) !== M.EMPTY) continue;
    const below = KIND[world.get(x, y + 1)] === KIND_SOLID;
    const above = KIND[world.get(x, y - 1)] === KIND_SOLID;
    if (!below && !above) continue;
    const dir = below ? -1 : 1;
    const tall = rng.int(2, 5);
    for (let k = 0; k < tall; k++) {
      if (world.get(x, y + k * dir) === M.EMPTY) world.set(x, y + k * dir, M.CRYSTAL);
      if (k < tall - 2 && world.get(x + 1, y + k * dir) === M.EMPTY) world.set(x + 1, y + k * dir, M.CRYSTAL);
    }
    made++;
  }
}

export function settle(world: World, ticks: number): void {
  world.wakeAll();
  for (let i = 0; i < ticks; i++) {
    world.step();
    world.stepParticles();
  }
  world.particles.clear();
  world.blasts = [];
  world.clearReactions();
}

function placeEnemies(world: World, rng: Rng, floor: number, difficulty: Difficulty, spawn: Point): Spawn[] {
  const out: Spawn[] = [];
  const mult = DIFFICULTIES[difficulty].enemyCount;
  for (const [kind, base] of FLOORS[floor]!.enemies) {
    const want = Math.max(1, Math.round(base * mult));
    const [w, h] = ENEMY_SIZE[kind];
    let made = 0;
    for (let tries = 0; tries < 2500 && made < want; tries++) {
      const x = rng.int(8, world.w - 20);
      const y = rng.int(50, world.h - 26);
      if (Math.hypot(x - spawn.x, y - spawn.y) < 105) continue;
      if (out.some((e) => Math.hypot(e.x - x, e.y - y) < 26)) continue;
      if (blockedAt(world, x, y, w, h, false)) continue;
      if (!FLYERS.has(kind) && !blockedAt(world, x, y + h, w, 2, false)) continue;
      let hot = false;
      for (let k = 0; k < w && !hot; k++) {
        const d = world.get(x + k, y + h - 1);
        hot = (d === M.LAVA && kind !== 'slug' && kind !== 'imp') || (d === M.ACID && kind !== 'toad');
      }
      if (hot) continue;
      out.push({ kind, x, y });
      made++;
    }
  }
  return out;
}

export function generateFloor(seed: number, floor: number, difficulty: Difficulty): FloorData {
  if (floor >= BOSS_FLOOR) return generateArena(seed);
  const rng = new Rng(hashSeed(seed, floor, 0xc0de));
  const world = new World(LEVEL_W, LEVEL_H, hashSeed(seed, floor, 7));
  const noise = rng.int(1, 100000);
  const W = LEVEL_W;
  const H = LEVEL_H;
  const frozen = floor === 2;

  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      let m: number = M.DIRT;
      const cave = fbm(noise, x / 40, y / 28);
      if (cave > 0.605) m = M.EMPTY;
      else if (fbm(noise + 777, x / 24, y / 22) > (floor === 4 ? 0.6 : 0.655)) m = M.STONE;
      else if (frozen && fbm(noise + 1234, x / 30, y / 14) > 0.63) m = M.ICE;
      world.mat[y * W + x] = m;
    }
  }
  bedrockFrame(world, 4);

  const spawn = { x: rng.int(70, W - 70), y: 34 };
  const path: Point[] = [spawn];
  let side = spawn.x < W / 2 ? 1 : 0;
  const hops = 4;
  for (let k = 1; k <= hops; k++) {
    const y = 34 + (k * (H - 82)) / hops;
    const x = side ? rng.int(W * 0.6, W - 56) : rng.int(56, W * 0.4);
    side ^= 1;
    path.push({ x, y: Math.round(y) });
  }
  const exitAt = path[path.length - 1]!;

  const carve = (x: number, y: number) => world.set(x, y, M.EMPTY);
  for (let k = 1; k < path.length; k++) {
    tunnel(world, path[k - 1]!, path[k]!, rng.int(7, 9), rng, carve);
    ellipse(world, path[k]!.x, path[k]!.y, rng.int(24, 38), rng.int(14, 20), carve);
  }

  const keepOut: Point[] = [spawn, exitAt];
  const spot = (minDist: number) => {
    const p = findSpot(rng, world, keepOut, minDist);
    keepOut.push(p);
    return p;
  };
  const pools = (n: number, liquid: number, shell: number = M.DIRT) => {
    for (let i = 0; i < n; i++) {
      const p = spot(34);
      pool(world, rng, p.x, p.y, rng.int(13, 24), rng.int(9, 15), liquid, shell);
    }
  };
  const seams = (n: number, m: number, rx = 17, ry = 10) => {
    for (let i = 0; i < n; i++) {
      const p = findSpot(rng, world, [spawn, exitAt], 46);
      seam(world, rng, p.x, p.y, rng.int(rx - 6, rx + 5), rng.int(ry - 3, ry + 4), m);
    }
  };
  const beams = (n: number) => {
    for (let i = 0, tries = 0; i < n && tries < 600; tries++) {
      const x = rng.int(10, W - 48);
      const y = rng.int(60, H - 60);
      if (world.get(x + 8, y) !== M.EMPTY || world.get(x + 8, y - 8) !== M.EMPTY) continue;
      beam(world, rng, x, y);
      i++;
    }
  };
  const gas = (n: number) => {
    for (let i = 0; i < n; i++) {
      const p = spot(30);
      const rx = rng.int(14, 22);
      const ry = rng.int(9, 13);
      ellipse(world, p.x, p.y, rx, ry, (x, y) => world.set(x, y, y < p.y + 2 ? M.GAS : M.EMPTY));
    }
  };

  switch (floor) {
    case 0:
      pools(6, M.WATER);
      pools(1, M.OIL);
      seams(9, M.SAND);
      seams(2, M.GUNPOWDER, 11, 7);
      beams(5);
      break;
    case 1:
      pools(8, M.OIL);
      pools(3, M.WATER);
      seams(8, M.GUNPOWDER, 15, 8);
      seams(5, M.SAND);
      beams(12);
      gas(3);
      break;
    case 2:
      pools(7, M.WATER, M.ICE);
      pools(3, M.CRYO, M.ICE);
      pools(1, M.OIL);
      seams(12, M.SNOW, 19, 11);
      seams(3, M.SAND);
      beams(4);
      break;
    case 3:
      pools(8, M.ACID, M.STONE);
      pools(3, M.WATER);
      pools(2, M.OIL);
      gas(6);
      seams(5, M.SAND);
      beams(9);
      break;
    default:
      pools(8, M.LAVA, M.STONE);
      pools(6, M.WATER, M.DIRT);
      pools(1, M.CRYO, M.STONE);
      pools(2, M.OIL);
      seams(4, M.GUNPOWDER, 12, 7);
      seams(5, M.SAND);
      beams(4);
      break;
  }

  const veins = 24 + floor * 3;
  for (let i = 0; i < veins; i++) {
    const p = findSpot(rng, world, [spawn], 40, 12);
    blob(world, rng, p.x, p.y, rng.int(3, 5), M.GOLD);
  }

  // Keep a diggable route: hard rock along the spine softens back into dirt.
  const soften = (x: number, y: number) => {
    const d = world.get(x, y);
    if (d === M.STONE || d === M.OBSIDIAN) world.set(x, y, M.DIRT);
  };
  for (let k = 1; k < path.length; k++) {
    tunnel(world, path[k - 1]!, path[k]!, 10, new Rng(hashSeed(seed, floor, k)), soften);
    const a = path[k - 1]!;
    const b = path[k]!;
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4);
    for (let i = 0; i <= steps; i++) {
      ellipse(world, a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps, 9, 9, soften);
    }
  }

  decorate(world, rng, floor);

  // Drop pad: a quiet pocket with a steel plate under the newcomer's boots.
  ellipse(world, spawn.x, spawn.y, 26, 18, carve);
  fillRect(world, spawn.x - 12, spawn.y + 9, 24, 3, M.METAL);
  fillRect(world, spawn.x - 9, spawn.y - 22, 18, 2, M.METAL);

  // The very first shift opens with one lone slime in plain view, so there is something to hose at once.
  let greeter: Point | null = null;
  if (floor === 0) {
    const side = path[1]!.x > spawn.x ? 1 : -1;
    greeter = { x: Math.max(30, Math.min(W - 30, spawn.x + side * 49)), y: spawn.y + 16 };
    ellipse(world, (spawn.x + greeter.x) / 2, spawn.y + 5, 18, 12, carve);
    ellipse(world, greeter.x, greeter.y - 2, 25, 13, carve);
    fillRect(world, greeter.x - 19, greeter.y + 9, 38, 4, M.DIRT);
  }

  // Drill shaft: the way down.
  const exit: Rect = { x: exitAt.x - 7, y: exitAt.y - 8, w: 14, h: 18 };
  ellipse(world, exitAt.x, exitAt.y, 30, 19, carve);
  // Only the landing deck is steel: the rig itself is scenery, so it can be walked into from either side.
  fillRect(world, exitAt.x - 22, exitAt.y + 10, 44, 4, M.METAL);

  settle(world, 70);
  // Whatever slumped into the safe rooms gets swept out.
  const sweep = (x: number, y: number) => {
    const d = world.get(x, y);
    if (d !== M.METAL && KIND[d] !== KIND_SOLID) world.set(x, y, M.EMPTY);
  };
  ellipse(world, spawn.x, spawn.y - 1, 18, 11, sweep);
  fillRect(world, exit.x, exit.y, exit.w, exit.h, M.EMPTY);

  const enemies = placeEnemies(world, rng, floor, difficulty, spawn);
  if (greeter) {
    ellipse(world, greeter.x, greeter.y, 14, 9, sweep);
    // It replaces one of the regulars rather than raising the head count.
    const spare = enemies.map((e) => e.kind).lastIndexOf('slime');
    if (spare >= 0) enemies.splice(spare, 1);
    enemies.unshift({ kind: 'slime', x: greeter.x - 4, y: greeter.y + 1, nap: 270 });
  }
  return { floor, world, spawn: { x: spawn.x - 2, y: spawn.y - 2 }, exit, enemies, boss: null };
}

/** Bottom edge of the dirt plugs under the arena's overhead tanks. */
export const ARENA_TAP_BOTTOM = 56;

function generateArena(seed: number): FloorData {
  const rng = new Rng(hashSeed(seed, BOSS_FLOOR, 0xb055));
  const world = new World(ARENA_W, ARENA_H, hashSeed(seed, BOSS_FLOOR, 9));
  const W = ARENA_W;
  const H = ARENA_H;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) world.mat[y * W + x] = M.EMPTY;
  bedrockFrame(world, 6);

  // Belly floor: rolling stone with two lava pits.
  for (let x = 6; x < W - 6; x++) {
    const top = Math.round(H - 30 + fbm(seed & 1023, x / 26, 3.1) * 12);
    for (let y = top; y < H - 6; y++) world.set(x, y, M.STONE);
  }
  for (const cx of [96, 224]) {
    ellipse(world, cx, H - 24, 22, 13, (x, y) => world.set(x, y, y >= H - 26 ? M.LAVA : M.EMPTY));
  }

  const ledge = (x: number, y: number, w: number) => {
    fillRect(world, x, y, w, 3, M.METAL);
    fillRect(world, x + 2, y + 3, w - 4, 2, M.STONE);
  };
  ledge(20, 150, 52);
  ledge(248, 150, 52);
  ledge(128, 128, 64);
  ledge(60, 96, 40);
  ledge(220, 96, 40);

  // Overhead tanks. The dirt plug is the tap.
  const tank = (x: number, w: number, liquid: number) => {
    fillRect(world, x - 3, 22, 3, 34, M.METAL);
    fillRect(world, x + w, 22, 3, 34, M.METAL);
    fillRect(world, x, 24, w, 24, liquid);
    fillRect(world, x, 48, w, ARENA_TAP_BOTTOM - 48, M.DIRT);
  };
  tank(36, 40, M.WATER);
  tank(140, 40, M.CRYO);
  tank(244, 40, M.WATER);

  // Ledge stock: powder kegs, a sand heap, gold dressing.
  const heap = (cx: number, base: number, r: number, m: number) => {
    for (let h = 0; h < r; h++) {
      for (let x = cx - (r - h); x <= cx + (r - h); x++) if (world.get(x, base - 1 - h) === M.EMPTY) world.set(x, base - 1 - h, m);
    }
  };
  heap(32, 150, 11, M.GUNPOWDER);
  heap(288, 150, 11, M.GUNPOWDER);
  heap(160, 128, 10, M.SAND);
  heap(72, 96, 7, M.SAND);
  heap(248, 96, 7, M.GUNPOWDER);

  // Standing water pools on the side shelves give an early drink.
  for (const x of [6, W - 36]) {
    fillRect(world, x, 188, 30, 3, M.METAL);
    fillRect(world, x === 6 ? 33 : W - 36, 176, 3, 12, M.METAL);
    fillRect(world, x === 6 ? 6 : W - 33, 178, 27, 10, M.WATER);
  }
  for (let i = 0; i < 22; i++) {
    const x = rng.int(10, W - 12);
    const y = rng.chance(0.5) ? 6 : rng.int(60, 130);
    const wall = y === 6 ? 0 : rng.chance(0.5) ? 6 : W - 8;
    const bx = y === 6 ? x : wall;
    for (let k = 0; k < rng.int(2, 6); k++) {
      if (world.get(bx, y + k) === M.EMPTY) world.set(bx, y + k, M.CRYSTAL);
      if (world.get(bx + 1, y + k) === M.EMPTY) world.set(bx + 1, y + k, M.CRYSTAL);
    }
  }

  settle(world, 40);
  return { floor: BOSS_FLOOR, world, spawn: { x: 42, y: 138 }, exit: null, enemies: [], boss: { x: 230, y: 200 } };
}
