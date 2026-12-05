/**
 * Cellular matter simulation. Deterministic for a given seed and call order; no DOM, no clocks.
 *
 * The grid is processed bottom-up in 32×32 chunks. A chunk only runs when something in it (or on
 * its border) changed last step, so settled rock costs nothing. The outer ring is always bedrock,
 * which lets the hot loop read neighbours without bounds checks.
 */
import {
  DENSITY,
  HARDNESS,
  KIND,
  KIND_FIRE,
  KIND_GAS,
  KIND_LIQUID,
  KIND_PLANT,
  KIND_POWDER,
  KIND_SOLID,
  M,
  MATERIAL_COUNT,
  REACTIONS,
} from './materials.ts';
import type { ReactionId } from './materials.ts';
import { ParticlePool } from './particles.ts';
import { Rng } from './rng.ts';

export const CHUNK = 32;
const SHIFT = 5;

export interface Blast {
  x: number;
  y: number;
  r: number;
}

export interface Region {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const R = Object.fromEntries(REACTIONS.map((id, i) => [id, i])) as Record<ReactionId, number>;

/** Materials that need an update call; everything else is inert until something acts on it. */
const ACTIVE = new Uint8Array(MATERIAL_COUNT);
for (const id of [
  M.SAND, M.WATER, M.OIL, M.LAVA, M.ACID, M.FIRE, M.SMOKE, M.STEAM, M.GAS,
  M.GUNPOWDER, M.EMBER, M.SNOW, M.CRYO, M.BURNOIL, M.ASH,
]) ACTIVE[id] = 1;

/** Per-touch chance that acid eats a neighbour. */
const CORRODE = new Float32Array(MATERIAL_COUNT);
CORRODE[M.DIRT] = 0.085;
CORRODE[M.WOOD] = 0.07;
CORRODE[M.EMBER] = 0.07;
CORRODE[M.STONE] = 0.016;
CORRODE[M.SAND] = 0.05;
CORRODE[M.ICE] = 0.05;
CORRODE[M.MOSS] = 0.3;
CORRODE[M.FUNGUS] = 0.2;
CORRODE[M.ASH] = 0.2;

const MAX_BLASTS_PER_STEP = 5;

export class World {
  readonly w: number;
  readonly h: number;
  readonly mat: Uint8Array;
  /** Per-cell state: remaining life for fire and gases, fuse for gunpowder. */
  readonly data: Uint8Array;
  /** Per-cell colour variant, travels with the grain. */
  readonly shade: Uint8Array;
  private readonly stamp: Uint8Array;
  private readonly digProgress: Uint8Array;
  private readonly cw: number;
  private readonly ch: number;
  private awake: Uint8Array;
  private awakeNext: Uint8Array;
  frame = 1;
  readonly rng: Rng;
  readonly particles = new ParticlePool();
  /** Reaction tallies since the last `drainReactions`. */
  readonly reactionCount = new Uint32Array(REACTIONS.length);
  readonly reactionX = new Int16Array(REACTIONS.length);
  readonly reactionY = new Int16Array(REACTIONS.length);
  /** Explosions that went off since the game last read them. */
  blasts: Blast[] = [];
  private pending: Blast[] = [];

  constructor(w: number, h: number, seed: number) {
    this.w = w;
    this.h = h;
    this.rng = new Rng(seed);
    const n = w * h;
    this.mat = new Uint8Array(n);
    this.data = new Uint8Array(n);
    this.shade = new Uint8Array(n);
    this.stamp = new Uint8Array(n);
    this.digProgress = new Uint8Array(n);
    this.cw = Math.ceil(w / CHUNK);
    this.ch = Math.ceil(h / CHUNK);
    this.awake = new Uint8Array(this.cw * this.ch);
    this.awakeNext = new Uint8Array(this.cw * this.ch);
    for (let i = 0; i < n; i++) this.shade[i] = this.rng.nextUint() & 255;
    this.border();
  }

  private border(): void {
    for (let x = 0; x < this.w; x++) {
      this.mat[x] = M.BEDROCK;
      this.mat[(this.h - 1) * this.w + x] = M.BEDROCK;
    }
    for (let y = 0; y < this.h; y++) {
      this.mat[y * this.w] = M.BEDROCK;
      this.mat[y * this.w + this.w - 1] = M.BEDROCK;
    }
  }

  inside(x: number, y: number): boolean {
    return x > 0 && y > 0 && x < this.w - 1 && y < this.h - 1;
  }

  get(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return M.BEDROCK;
    return this.mat[y * this.w + x]!;
  }

  /** Writes one cell inside the border and wakes its surroundings. */
  set(x: number, y: number, m: number, data = 0): void {
    if (!this.inside(x, y)) return;
    this.put(y * this.w + x, x, y, m, data);
  }

  private put(i: number, x: number, y: number, m: number, data: number): void {
    this.mat[i] = m;
    this.data[i] = data;
    this.shade[i] = this.rng.nextUint() & 255;
    this.stamp[i] = this.frame;
    this.digProgress[i] = 0;
    this.wake(x, y);
  }

  private putAt(i: number, m: number, data = 0): void {
    const y = (i / this.w) | 0;
    const x = i - y * this.w;
    if (!this.inside(x, y)) return;
    this.put(i, x, y, m, data);
  }

  wake(x: number, y: number): void {
    const cx = x >> SHIFT;
    const cy = y >> SHIFT;
    const cw = this.cw;
    const n = this.awakeNext;
    const c = cy * cw + cx;
    n[c] = 1;
    const lx = x & (CHUNK - 1);
    const ly = y & (CHUNK - 1);
    if (lx === 0 && cx > 0) n[c - 1] = 1;
    else if (lx === CHUNK - 1 && cx < cw - 1) n[c + 1] = 1;
    if (ly === 0 && cy > 0) n[c - cw] = 1;
    else if (ly === CHUNK - 1 && cy < this.ch - 1) n[c + cw] = 1;
  }

  wakeAll(): void {
    this.awakeNext.fill(1);
  }

  awakeChunks(): number {
    let n = 0;
    for (let i = 0; i < this.awakeNext.length; i++) n += this.awakeNext[i]!;
    return n;
  }

  private report(r: number, x: number, y: number): void {
    this.reactionCount[r] = this.reactionCount[r]! + 1;
    this.reactionX[r] = x;
    this.reactionY[r] = y;
  }

  clearReactions(): void {
    this.reactionCount.fill(0);
  }

  /** Queues an explosion; it resolves at the end of the next step. */
  detonate(x: number, y: number, r: number): void {
    this.pending.push({ x: Math.round(x), y: Math.round(y), r });
  }

  /** Accumulates suction wear on a diggable cell; true once it breaks free. */
  wear(i: number, power: number): boolean {
    const need = HARDNESS[this.mat[i]!]!;
    if (need === 0) return false;
    const next = this.digProgress[i]! + power;
    if (next >= need) {
      this.digProgress[i] = 0;
      return true;
    }
    this.digProgress[i] = next;
    return false;
  }

  step(region?: Region): void {
    this.frame = this.frame >= 255 ? 1 : this.frame + 1;
    const cur = this.awakeNext;
    this.awakeNext = this.awake;
    this.awake = cur;
    this.awakeNext.fill(0);

    const x0 = Math.max(1, region ? region.x0 | 0 : 1);
    const y0 = Math.max(1, region ? region.y0 | 0 : 1);
    const x1 = Math.min(this.w - 2, region ? region.x1 | 0 : this.w - 2);
    const y1 = Math.min(this.h - 2, region ? region.y1 | 0 : this.h - 2);
    const cx0 = x0 >> SHIFT;
    const cx1 = x1 >> SHIFT;
    const cy0 = y0 >> SHIFT;
    const cy1 = y1 >> SHIFT;

    // Chunks that are awake but out of range stay awake until the camera comes back.
    for (let cy = 0; cy < this.ch; cy++) {
      for (let cx = 0; cx < this.cw; cx++) {
        const c = cy * this.cw + cx;
        if (cur[c] && (cx < cx0 || cx > cx1 || cy < cy0 || cy > cy1)) this.awakeNext[c] = 1;
      }
    }

    for (let y = y1; y >= y0; y--) {
      const cy = y >> SHIFT;
      const ltr = ((y + this.frame) & 1) === 0;
      const row = y * this.w;
      for (let k = 0; k <= cx1 - cx0; k++) {
        const cx = ltr ? cx0 + k : cx1 - k;
        if (!cur[cy * this.cw + cx]) continue;
        const a = Math.max(x0, cx << SHIFT);
        const b = Math.min(x1, (cx << SHIFT) + CHUNK - 1);
        if (ltr) {
          for (let x = a; x <= b; x++) {
            const i = row + x;
            const m = this.mat[i]!;
            if (ACTIVE[m] && this.stamp[i] !== this.frame) this.update(x, y, i, m);
          }
        } else {
          for (let x = b; x >= a; x--) {
            const i = row + x;
            const m = this.mat[i]!;
            if (ACTIVE[m] && this.stamp[i] !== this.frame) this.update(x, y, i, m);
          }
        }
      }
    }

    this.resolveBlasts();
  }

  private update(x: number, y: number, i: number, m: number): void {
    switch (m) {
      case M.SAND:
        this.movePowder(x, y, i, m);
        return;
      case M.ASH:
        if (this.rng.chance(0.004)) this.put(i, x, y, M.EMPTY, 0);
        else if (this.rng.chance(0.6)) this.movePowder(x, y, i, m);
        else this.wake(x, y);
        return;
      case M.SNOW:
        if (this.rng.chance(0.6)) this.movePowder(x, y, i, m);
        else if (this.couldFall(i, m)) this.wake(x, y);
        return;
      case M.GUNPOWDER: {
        const fuse = this.data[i]!;
        if (fuse > 0) {
          if (fuse === 1) {
            this.put(i, x, y, M.FIRE, 14);
            this.pending.push({ x, y, r: 8 });
          } else {
            this.data[i] = fuse - 1;
            this.wake(x, y);
          }
          return;
        }
        this.movePowder(x, y, i, m);
        return;
      }
      case M.WATER:
        this.moveLiquid(x, y, i, m, 6);
        return;
      case M.OIL:
        this.moveLiquid(x, y, i, m, 3);
        return;
      case M.LAVA:
        this.lava(x, y, i);
        return;
      case M.ACID:
        this.acid(x, y, i);
        return;
      case M.CRYO:
        this.cryo(x, y, i);
        return;
      case M.FIRE:
        this.fire(x, y, i);
        return;
      case M.BURNOIL:
        this.burningOil(x, y, i);
        return;
      case M.EMBER:
        this.ember(x, y, i);
        return;
      case M.SMOKE:
      case M.STEAM:
        this.fume(x, y, i, m);
        return;
      case M.GAS:
        if (this.rng.chance(0.00025)) this.put(i, x, y, M.EMPTY, 0);
        else this.moveGas(x, y, i);
        return;
    }
  }

  private canEnter(src: number, dst: number): boolean {
    if (dst === M.EMPTY) return true;
    const k = KIND[dst]!;
    if (k === KIND_GAS || k === KIND_FIRE || k === KIND_PLANT) return true;
    if (k === KIND_LIQUID && DENSITY[src]! > DENSITY[dst]!) {
      return this.rng.chance(KIND[src] === KIND_POWDER ? 0.55 : 0.3);
    }
    return false;
  }

  private couldFall(i: number, m: number): boolean {
    const w = this.w;
    const open = (j: number) => {
      const d = this.mat[j]!;
      return d === M.EMPTY || (KIND[d] === KIND_LIQUID && DENSITY[m]! > DENSITY[d]!);
    };
    return open(i + w) || open(i + w - 1) || open(i + w + 1);
  }

  /**
   * Matter falling into a flame consumes it. Letting the flame trade places instead would let a
   * falling column carry fire all the way to its top in a single step.
   */
  private smother(i: number, j: number, x2: number, y2: number): void {
    const src = this.mat[i]!;
    if (src === M.WATER) {
      this.mat[j] = M.STEAM;
      this.data[j] = 45;
      this.report(R.extinguish, x2, y2);
      return;
    }
    if (src === M.OIL) {
      this.mat[i] = M.BURNOIL;
      this.data[i] = 150;
      this.report(R.ignite, x2, y2);
    } else if (src === M.GUNPOWDER && this.data[i] === 0) {
      this.data[i] = 5;
    }
    this.mat[j] = M.EMPTY;
    this.data[j] = 0;
  }

  /** Exchanges two cells, carrying state with them. Growth in the way is flattened. */
  private swap(i: number, x: number, y: number, j: number, x2: number, y2: number): void {
    const mat = this.mat;
    const data = this.data;
    const shade = this.shade;
    if (KIND[mat[j]!] === KIND_PLANT) mat[j] = M.EMPTY;
    else if (mat[j] === M.FIRE && mat[i] !== M.FIRE) this.smother(i, j, x2, y2);
    const m = mat[i]!;
    const d = data[i]!;
    const s = shade[i]!;
    mat[i] = mat[j]!;
    data[i] = data[j]!;
    shade[i] = shade[j]!;
    mat[j] = m;
    data[j] = d;
    shade[j] = s;
    this.stamp[i] = this.frame;
    this.stamp[j] = this.frame;
    this.digProgress[i] = 0;
    this.digProgress[j] = 0;
    this.wake(x, y);
    this.wake(x2, y2);
  }

  private movePowder(x: number, y: number, i: number, m: number): boolean {
    const below = i + this.w;
    if (this.canEnter(m, this.mat[below]!)) {
      this.swap(i, x, y, below, x, y + 1);
      return true;
    }
    const dir = this.rng.nextUint() & 1 ? 1 : -1;
    if (this.canEnter(m, this.mat[below + dir]!)) {
      this.swap(i, x, y, below + dir, x + dir, y + 1);
      return true;
    }
    if (this.canEnter(m, this.mat[below - dir]!)) {
      this.swap(i, x, y, below - dir, x - dir, y + 1);
      return true;
    }
    this.stayAwakeIfSinking(x, y, i, m);
    return false;
  }

  /** Sinking through a lighter liquid is probabilistic; a missed roll must not put the grain to sleep. */
  private stayAwakeIfSinking(x: number, y: number, i: number, m: number): void {
    const d = this.mat[i + this.w]!;
    if (KIND[d] === KIND_LIQUID && DENSITY[m]! > DENSITY[d]!) this.wake(x, y);
  }

  private moveLiquid(x: number, y: number, i: number, m: number, reach: number): boolean {
    const w = this.w;
    const below = i + w;
    if (this.canEnter(m, this.mat[below]!)) {
      this.swap(i, x, y, below, x, y + 1);
      return true;
    }
    const first = this.rng.nextUint() & 1 ? 1 : -1;
    if (this.canEnter(m, this.mat[below + first]!)) {
      this.swap(i, x, y, below + first, x + first, y + 1);
      return true;
    }
    if (this.canEnter(m, this.mat[below - first]!)) {
      this.swap(i, x, y, below - first, x - first, y + 1);
      return true;
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      const dir = attempt === 0 ? first : -first;
      let target = -1;
      let tx = x;
      for (let s = 1; s <= reach; s++) {
        const j = i + dir * s;
        const d = this.mat[j]!;
        const k = KIND[d]!;
        if (d === M.EMPTY || k === KIND_GAS || k === KIND_FIRE || k === KIND_PLANT) {
          target = j;
          tx = x + dir * s;
          const under = this.mat[j + w]!;
          if (under === M.EMPTY) break;
        } else if (k === KIND_LIQUID && DENSITY[m]! > DENSITY[d]! && s === 1 && this.rng.chance(0.2)) {
          target = j;
          tx = x + dir;
          break;
        } else {
          break;
        }
      }
      if (target >= 0) {
        this.swap(i, x, y, target, tx, y);
        return true;
      }
    }
    this.stayAwakeIfSinking(x, y, i, m);
    return false;
  }

  private moveGas(x: number, y: number, i: number): void {
    const w = this.w;
    const r = this.rng.nextUint();
    const dir = r & 1 ? 1 : -1;
    const roll = (r >>> 1) & 15;
    const rises = (d: number) => d === M.EMPTY || KIND[d] === KIND_LIQUID;
    if (roll < 9 && rises(this.mat[i - w]!)) {
      this.swap(i, x, y, i - w, x, y - 1);
    } else if (roll < 13 && rises(this.mat[i - w + dir]!)) {
      this.swap(i, x, y, i - w + dir, x + dir, y - 1);
    } else if (this.mat[i + dir] === M.EMPTY) {
      this.swap(i, x, y, i + dir, x + dir, y);
    } else {
      this.wake(x, y);
    }
  }

  /** What a hot cell does to one neighbour. */
  private heat(j: number, power: number): void {
    const n = this.mat[j]!;
    if (n === M.EMPTY) return;
    const rng = this.rng;
    const y = (j / this.w) | 0;
    const x = j - y * this.w;
    switch (n) {
      case M.OIL:
        if (rng.chance(0.22 * power)) {
          this.put(j, x, y, M.BURNOIL, rng.int(110, 200));
          this.report(R.ignite, x, y);
        }
        return;
      case M.GAS:
        if (rng.chance(0.75 * power)) {
          this.put(j, x, y, M.FIRE, rng.int(16, 30));
          this.report(R.gasflash, x, y);
        }
        return;
      case M.GUNPOWDER:
        if (this.data[j] === 0 && rng.chance(0.6 * power)) {
          this.data[j] = rng.int(3, 9);
          this.wake(x, y);
        }
        return;
      case M.WOOD:
        if (rng.chance(0.014 * power)) {
          this.put(j, x, y, M.EMBER, rng.int(150, 250));
          this.report(R.burnwood, x, y);
        }
        return;
      case M.MOSS:
        if (rng.chance(0.09 * power)) this.put(j, x, y, M.FIRE, rng.int(20, 44));
        return;
      case M.FUNGUS:
        if (rng.chance(0.05 * power)) this.put(j, x, y, M.FIRE, rng.int(20, 40));
        return;
      case M.ICE:
        if (rng.chance(0.025 * power)) {
          this.put(j, x, y, M.WATER, 0);
          this.report(R.melt, x, y);
        }
        return;
      case M.SNOW:
        if (rng.chance(0.14 * power)) {
          this.put(j, x, y, M.WATER, 0);
          this.report(R.melt, x, y);
        }
        return;
    }
  }

  private lava(x: number, y: number, i: number): void {
    const w = this.w;
    const rng = this.rng;
    for (let k = 0; k < 4; k++) {
      const j = k === 0 ? i + w : k === 1 ? i - w : k === 2 ? i - 1 : i + 1;
      const n = this.mat[j]!;
      if (n === M.WATER) {
        this.putAt(j, M.STEAM, rng.int(70, 150));
        this.put(i, x, y, M.STONE, 0);
        this.report(R.quench, x, y);
        return;
      }
      if (n === M.CRYO) {
        this.putAt(j, M.STEAM, rng.int(30, 70));
        this.put(i, x, y, M.OBSIDIAN, 0);
        this.report(R.obsidian, x, y);
        return;
      }
      if (n === M.SAND) {
        if (rng.chance(0.0035)) {
          this.putAt(j, M.GLASS);
          this.report(R.glass, x, y);
        }
        continue;
      }
      if ((n === M.ICE || n === M.SNOW) && rng.chance(0.04)) {
        this.put(i, x, y, M.STONE, 0);
        this.heat(j, 1);
        return;
      }
      this.heat(j, 1);
    }
    if (this.mat[i - w] === M.EMPTY && rng.chance(0.0025)) this.putAt(i - w, M.FIRE, rng.int(8, 18));
    // Lava is thick: it only flows on some ticks, and always stays awake to react.
    this.wake(x, y);
    if (rng.chance(0.5)) this.moveLiquid(x, y, i, M.LAVA, 2);
  }

  private acid(x: number, y: number, i: number): void {
    const w = this.w;
    const rng = this.rng;
    const pick = rng.nextUint() & 3;
    const j = pick === 0 ? i + w : pick === 1 ? i - w : pick === 2 ? i - 1 : i + 1;
    const n = this.mat[j]!;
    const bite = CORRODE[n]!;
    if (bite > 0 && rng.chance(bite)) {
      this.putAt(j, rng.chance(0.035) ? M.GAS : M.EMPTY);
      this.report(R.corrode, x, y);
      if (rng.chance(0.42)) {
        this.put(i, x, y, rng.chance(0.18) ? M.SMOKE : M.EMPTY, rng.int(30, 60));
        return;
      }
    } else if (n === M.WATER && rng.chance(0.003)) {
      this.put(i, x, y, M.WATER, 0);
      return;
    }
    if (this.moveLiquid(x, y, i, M.ACID, 4)) return;
    if (CORRODE[this.mat[i + w]!]! > 0 || CORRODE[this.mat[i - 1]!]! > 0 || CORRODE[this.mat[i + 1]!]! > 0) {
      this.wake(x, y);
    }
  }

  private cryo(x: number, y: number, i: number): void {
    const w = this.w;
    const rng = this.rng;
    for (let k = 0; k < 4; k++) {
      const j = k === 0 ? i + w : k === 1 ? i - w : k === 2 ? i - 1 : i + 1;
      const n = this.mat[j]!;
      if (n === M.WATER) {
        this.putAt(j, M.ICE);
        this.report(R.freeze, x, y);
        if (rng.chance(0.3)) {
          this.put(i, x, y, M.EMPTY, 0);
          return;
        }
      } else if (n === M.FIRE) {
        this.putAt(j, M.EMPTY);
      } else if (n === M.BURNOIL) {
        this.putAt(j, M.OIL);
      } else if (n === M.EMBER) {
        this.putAt(j, M.WOOD);
      }
    }
    if (rng.chance(0.0028)) {
      this.put(i, x, y, rng.chance(0.4) ? M.STEAM : M.EMPTY, rng.int(20, 50));
      return;
    }
    this.wake(x, y);
    this.moveLiquid(x, y, i, M.CRYO, 5);
  }

  private fire(x: number, y: number, i: number): void {
    const w = this.w;
    const rng = this.rng;
    const life = this.data[i]!;
    if (life <= 1) {
      if (rng.chance(0.22)) this.put(i, x, y, M.SMOKE, rng.int(40, 90));
      else this.put(i, x, y, M.EMPTY, 0);
      return;
    }
    this.data[i] = life - 1;
    for (let k = 0; k < 4; k++) {
      const j = k === 0 ? i + w : k === 1 ? i - w : k === 2 ? i - 1 : i + 1;
      const n = this.mat[j]!;
      if (n === M.WATER) {
        this.put(i, x, y, M.STEAM, rng.int(30, 70));
        if (rng.chance(0.35)) this.putAt(j, M.STEAM, rng.int(40, 90));
        this.report(R.extinguish, x, y);
        return;
      }
      if (n === M.CRYO) {
        this.put(i, x, y, M.EMPTY, 0);
        return;
      }
      this.heat(j, 1);
    }
    this.wake(x, y);
    if (rng.chance(0.4)) {
      const dir = (rng.nextUint() % 3) - 1;
      const j = i - w + dir;
      if (this.mat[j] === M.EMPTY) this.swap(i, x, y, j, x + dir, y - 1);
    }
  }

  private burningOil(x: number, y: number, i: number): void {
    const w = this.w;
    const rng = this.rng;
    const life = this.data[i]!;
    if (life <= 1) {
      this.put(i, x, y, M.FIRE, rng.int(12, 26));
      return;
    }
    this.data[i] = life - 1;
    for (let k = 0; k < 4; k++) {
      const j = k === 0 ? i + w : k === 1 ? i - w : k === 2 ? i - 1 : i + 1;
      const n = this.mat[j]!;
      if (n === M.CRYO) {
        this.put(i, x, y, M.OIL, 0);
        return;
      }
      if (n === M.WATER) {
        // Water mostly slides under burning oil; only a real dousing smothers it.
        if (rng.chance(0.012)) {
          this.put(i, x, y, M.OIL, 0);
          this.putAt(j, M.STEAM, rng.int(40, 90));
          this.report(R.extinguish, x, y);
          return;
        }
        continue;
      }
      this.heat(j, 0.9);
    }
    if (this.mat[i - w] === M.EMPTY && rng.chance(0.24)) this.putAt(i - w, M.FIRE, rng.int(10, 28));
    this.wake(x, y);
    this.moveLiquid(x, y, i, M.BURNOIL, 2);
  }

  private ember(x: number, y: number, i: number): void {
    const w = this.w;
    const rng = this.rng;
    const life = this.data[i]!;
    if (life <= 1) {
      this.put(i, x, y, rng.chance(0.3) ? M.ASH : M.FIRE, 18);
      return;
    }
    if (rng.chance(0.75)) this.data[i] = life - 1;
    for (let k = 0; k < 4; k++) {
      const j = k === 0 ? i + w : k === 1 ? i - w : k === 2 ? i - 1 : i + 1;
      const n = this.mat[j]!;
      if (n === M.WATER || n === M.CRYO) {
        this.put(i, x, y, M.WOOD, 0);
        if (n === M.WATER) this.putAt(j, M.STEAM, rng.int(40, 90));
        this.report(R.extinguish, x, y);
        return;
      }
      this.heat(j, 0.75);
    }
    if (this.mat[i - w] === M.EMPTY && rng.chance(0.09)) this.putAt(i - w, M.FIRE, rng.int(10, 24));
    this.wake(x, y);
  }

  private fume(x: number, y: number, i: number, m: number): void {
    const life = this.data[i]!;
    if (life <= 1) {
      if (m === M.STEAM && this.rng.chance(0.22)) {
        this.put(i, x, y, M.WATER, 0);
        this.report(R.condense, x, y);
      } else {
        this.put(i, x, y, M.EMPTY, 0);
      }
      return;
    }
    this.data[i] = life - 1;
    this.moveGas(x, y, i);
  }

  private resolveBlasts(): void {
    if (this.pending.length === 0) return;
    // A burning keg goes off as a rolling chain rather than one enormous frame.
    const now = this.pending.splice(0, MAX_BLASTS_PER_STEP);
    // Surplus cells sitting right next to a blast that already happened are absorbed by it.
    this.pending = this.pending.filter((p) => !now.some((n) => Math.abs(n.x - p.x) + Math.abs(n.y - p.y) < 6));
    const done: Blast[] = [];
    for (const b of now) {
      if (done.some((d) => Math.abs(d.x - b.x) + Math.abs(d.y - b.y) < 4)) continue;
      done.push(b);
      this.blast(b.x, b.y, b.r);
    }
  }

  private blast(cx: number, cy: number, r: number): void {
    const rng = this.rng;
    this.blasts.push({ x: cx, y: cy, r });
    this.report(R.boom, cx, cy);
    for (let dy = -r; dy <= r; dy++) {
      const y = cy + dy;
      if (y <= 0 || y >= this.h - 1) continue;
      for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx;
        if (x <= 0 || x >= this.w - 1) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 > r * r) continue;
        const i = y * this.w + x;
        const m = this.mat[i]!;
        const t = Math.sqrt(d2) / r;
        switch (m) {
          case M.BEDROCK:
          case M.METAL:
          case M.GOLD:
          case M.CRYSTAL:
            continue;
          case M.EMPTY:
          case M.SMOKE:
          case M.STEAM:
            if (rng.chance(0.2 * (1 - t))) this.put(i, x, y, M.FIRE, rng.int(8, 22));
            continue;
          case M.GUNPOWDER:
            if (this.data[i] === 0) {
              this.data[i] = rng.int(3, 8);
              this.wake(x, y);
            }
            continue;
          case M.OIL:
            this.put(i, x, y, M.BURNOIL, rng.int(100, 180));
            continue;
          case M.GAS:
            this.put(i, x, y, M.FIRE, rng.int(14, 28));
            continue;
          case M.STONE:
            if (t < 0.55 && rng.chance(0.6)) this.put(i, x, y, rng.chance(0.25) ? M.SAND : M.EMPTY, 0);
            continue;
          case M.OBSIDIAN:
            if (t < 0.4 && rng.chance(0.35)) this.put(i, x, y, M.SAND, 0);
            continue;
        }
        const k = KIND[m]!;
        if (k === KIND_SOLID || k === KIND_PLANT) {
          if (t < 0.8 || rng.chance(0.35)) {
            if (k === KIND_SOLID && rng.chance(0.07)) this.fling(x, y, dx, dy, t, M.SAND);
            this.put(i, x, y, M.EMPTY, 0);
          }
        } else if (k === KIND_POWDER || k === KIND_LIQUID) {
          if (rng.chance(0.45) && this.fling(x, y, dx, dy, t, m)) this.put(i, x, y, M.EMPTY, 0);
        }
      }
    }
  }

  private fling(x: number, y: number, dx: number, dy: number, t: number, m: number): boolean {
    const len = Math.hypot(dx, dy) || 1;
    const speed = 1.2 + 2.6 * (1 - t) + this.rng.next();
    return this.particles.add(x + 0.5, y + 0.5, (dx / len) * speed, (dy / len) * speed - 0.9, m, 0);
  }

  /** Turns a flying grain back into a cell, searching just above if its spot is taken. */
  settle(x: number, y: number, m: number): boolean {
    const gx = Math.floor(x);
    let gy = Math.floor(y);
    for (let up = 0; up < 7; up++, gy--) {
      if (!this.inside(gx, gy)) return false;
      const d = this.mat[gy * this.w + gx]!;
      const k = KIND[d]!;
      if (d === M.EMPTY || k === KIND_GAS || k === KIND_FIRE || k === KIND_PLANT) {
        const life = m === M.FIRE ? 20 : m === M.STEAM || m === M.SMOKE ? 80 : 0;
        this.set(gx, gy, m, life);
        return true;
      }
    }
    return false;
  }

  /**
   * Advances flying matter. `hit` is asked at every sub-step and returns true when something solid
   * in the game layer (a creature) swallowed the grain.
   */
  stepParticles(hit?: (x: number, y: number, vx: number, vy: number, m: number, owner: number) => boolean): void {
    const p = this.particles;
    for (let n = p.count - 1; n >= 0; n--) {
      const m = p.m[n]!;
      const light = KIND[m] === KIND_GAS;
      let vx = p.vx[n]!;
      let vy = p.vy[n]!;
      if (light) {
        vx *= 0.9;
        vy = vy * 0.9 - 0.015;
      } else {
        vx *= 0.996;
        vy += 0.11;
      }
      if (vy > 5) vy = 5;
      p.vx[n] = vx;
      p.vy[n] = vy;
      const age = p.age[n]! + 1;
      p.age[n] = age;
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(vx), Math.abs(vy))));
      let x = p.x[n]!;
      let y = p.y[n]!;
      let gone = false;
      for (let s = 0; s < steps && !gone; s++) {
        const nx = x + vx / steps;
        const ny = y + vy / steps;
        if (hit && p.owner[n] !== 0 && hit(nx, ny, vx, vy, m, p.owner[n]!)) {
          gone = true;
          break;
        }
        const gx = Math.floor(nx);
        const gy = Math.floor(ny);
        const d = this.get(gx, gy);
        const k = KIND[d]!;
        if (d === M.EMPTY || k === KIND_GAS || k === KIND_PLANT) {
          x = nx;
          y = ny;
          continue;
        }
        if (k === KIND_FIRE) {
          if (m === M.WATER || m === M.CRYO || m === M.SNOW) {
            this.set(gx, gy, M.STEAM, 40);
            this.report(R.extinguish, gx, gy);
          } else if (m === M.OIL || m === M.GUNPOWDER || m === M.GAS) {
            // Fuel sprayed through flame catches on the way.
            this.settle(x, y, m);
            gone = true;
            break;
          }
          x = nx;
          y = ny;
          continue;
        }
        this.settle(x, y, m);
        gone = true;
      }
      if (!gone && (age > 220 || (light && Math.abs(vx) + Math.abs(vy) < 0.5))) {
        this.settle(x, y, m);
        gone = true;
      }
      if (gone) {
        p.remove(n);
      } else {
        p.x[n] = x;
        p.y[n] = y;
      }
    }
  }
}
