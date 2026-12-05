/**
 * A simple automated janitor. Not clever, but it digs toward the drill, hoses whatever gets close,
 * and so proves in tests that floors can actually be finished through the real input interface.
 */
import { KIND, KIND_LIQUID, KIND_SOLID, M } from '../sim/materials.ts';
import type { Game } from './engine.ts';
import { centerX, centerY, lineOfSight } from './physics.ts';
import { idleInput } from './types.ts';
import type { InputFrame } from './types.ts';

const CELL = 4;

export class Bot {
  private field: Float64Array | null = null;
  private cols = 0;
  private rows = 0;
  private age = 0;
  private lastX = 0;
  private lastY = 0;
  private stuck = 0;
  private flail = 0;
  private quarry = -1;
  private chase = 0;
  private readonly skipped = new Set<number>();

  private cost(g: Game, cx: number, cy: number): number {
    const w = g.world;
    const x = cx * CELL + 2;
    const y = cy * CELL + 2;
    let c = 1;
    for (let dy = -4; dy <= 4; dy += 2) {
      for (let dx = -3; dx <= 3; dx += 2) {
        const m = w.get(x + dx, y + dy);
        if (m === M.BEDROCK || m === M.METAL) return Infinity;
        if ((m === M.STONE || m === M.OBSIDIAN) && !g.stats.canDrill) return Infinity;
        if (m === M.LAVA) c += 4;
        else if (m === M.ACID) c += 1.6;
        else if (KIND[m] === KIND_SOLID) c += 0.22;
        else if (KIND[m] === KIND_LIQUID) c += 0.05;
      }
    }
    return c;
  }

  /** Dijkstra outward from the exit over a coarse grid. */
  private flow(g: Game, tx: number, ty: number): void {
    this.cols = Math.floor(g.world.w / CELL);
    this.rows = Math.floor(g.world.h / CELL);
    const n = this.cols * this.rows;
    const dist = new Float64Array(n).fill(Infinity);
    const costs = new Float64Array(n);
    for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) costs[y * this.cols + x] = this.cost(g, x, y);
    const start = Math.floor(ty / CELL) * this.cols + Math.floor(tx / CELL);
    dist[start] = 0;
    const heap: Array<[number, number]> = [[0, start]];
    const push = (d: number, i: number) => {
      heap.push([d, i]);
      let k = heap.length - 1;
      while (k > 0) {
        const parent = (k - 1) >> 1;
        if (heap[parent]![0] <= heap[k]![0]) break;
        [heap[parent], heap[k]] = [heap[k]!, heap[parent]!];
        k = parent;
      }
    };
    const pop = (): [number, number] => {
      const top = heap[0]!;
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        let k = 0;
        for (;;) {
          const l = k * 2 + 1;
          let best = k;
          if (l < heap.length && heap[l]![0] < heap[best]![0]) best = l;
          if (l + 1 < heap.length && heap[l + 1]![0] < heap[best]![0]) best = l + 1;
          if (best === k) break;
          [heap[best], heap[k]] = [heap[k]!, heap[best]!];
          k = best;
        }
      }
      return top;
    };
    while (heap.length) {
      const [d, i] = pop();
      if (d > dist[i]!) continue;
      const x = i % this.cols;
      const y = (i / this.cols) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= this.cols || ny >= this.rows) continue;
        const j = ny * this.cols + nx;
        // Going up costs fuel; the search runs backwards, so moving down here means climbing there.
        const nd = d + costs[j]! * (dy === 1 ? 1.35 : 1);
        if (nd < dist[j]!) {
          dist[j] = nd;
          push(nd, j);
        }
      }
    }
    this.field = dist;
  }

  /** Is the drill reachable from this point at all? */
  reachable(g: Game): boolean {
    if (!g.exit) return true;
    this.flow(g, g.exit.x + g.exit.w / 2, g.exit.y + g.exit.h / 2);
    const x = Math.floor(centerX(g.player) / CELL);
    const y = Math.floor(centerY(g.player) / CELL);
    return Number.isFinite(this.field![y * this.cols + x]!);
  }

  private waypoint(px: number, py: number): { x: number; y: number } | null {
    const f = this.field;
    if (!f) return null;
    let x = Math.floor(px / CELL);
    let y = Math.floor(py / CELL);
    for (let hop = 0; hop < 4; hop++) {
      let best = f[y * this.cols + x]!;
      let bx = x;
      let by = y;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
        const j = (y + dy) * this.cols + (x + dx);
        if (j >= 0 && j < f.length && f[j]! < best) {
          best = f[j]!;
          bx = x + dx;
          by = y + dy;
        }
      }
      x = bx;
      y = by;
    }
    return { x: x * CELL + 2, y: y * CELL + 2 };
  }

  next(g: Game): InputFrame {
    const input = idleInput();
    const p = g.player;
    const px = centerX(p);
    const py = centerY(p);

    let foe: { x: number; y: number; d: number; oiled: boolean } | null = null;
    for (const e of g.enemies) {
      const x = centerX(e);
      const y = centerY(e);
      const d = Math.hypot(x - px, y - py);
      if (d < 80 && (!foe || d < foe.d) && lineOfSight(g.world, px, py, x, y)) foe = { x, y, d, oiled: e.oil > 0 };
    }
    const b = g.boss;
    if (b && !b.dead) foe = { x: b.x, y: b.y, d: Math.hypot(b.x - px, b.y - py), oiled: b.oil > 0 };

    const ammo = g.run.tanks.reduce((s, t) => s + t.amount, 0);
    if (foe && ammo > 20 && foe.d < (b ? 200 : 80)) {
      const lift = foe.d * foe.d * 0.0035;
      input.aimX = foe.x - px;
      input.aimY = foe.y - py - lift;
      input.spray = true;
      input.spark = foe.oiled;
      if (g.run.tanks[g.run.active]!.amount <= 0) input.cycle = 1;
      if (foe.d < 30) input.moveX = foe.x > px ? -1 : 1;
      if (b) {
        input.moveX = Math.abs(foe.x - px) < 70 ? (foe.x > px ? -1 : 1) : 0;
        if (px < 40) input.moveX = 1;
        if (px > g.world.w - 40) input.moveX = -1;
        input.jet = foe.d < 55 || (g.tick % 90 < 30 && p.fuel > 30);
      }
      return input;
    }

    if (b) {
      // Out of ammo in the arena: scoop whatever is underfoot.
      input.aimX = Math.sin(g.tick * 0.02);
      input.aimY = 1;
      input.suck = true;
      input.moveX = Math.sin(g.tick * 0.013) > 0 ? 1 : -1;
      input.jet = g.tick % 120 < 25;
      return input;
    }

    if (!g.exit) return input;
    // Head for the drill once it is powered, otherwise for the nearest pest.
    let gx = g.exit.x + g.exit.w / 2;
    let gy = g.exit.y + g.exit.h / 2;
    if (!g.powered()) {
      let best = Infinity;
      for (const e of g.enemies) {
        if (this.skipped.has(e.id)) continue;
        const d = Math.hypot(centerX(e) - px, centerY(e) - py);
        if (d < best) {
          best = d;
          gx = centerX(e);
          gy = centerY(e);
          this.quarry = e.id;
        }
      }
      if (++this.chase > 60 * 25) {
        this.skipped.add(this.quarry);
        this.chase = 0;
      }
    }
    if (this.age-- <= 0) {
      this.age = 45;
      this.flow(g, gx, gy);
    }
    const to = this.waypoint(px, py) ?? { x: gx, y: gy };
    const dx = to.x - px;
    const dy = to.y - py;
    input.moveX = Math.abs(dx) > 1.5 ? Math.sign(dx) : 0;
    input.jet = dy < -2.5;
    input.aimX = dx;
    input.aimY = dy || 0.01;

    // Dig when rock is in the way.
    const len = Math.hypot(dx, dy) || 1;
    let blocked = false;
    for (let d = 2; d < 17 && !blocked; d += 2) {
      for (const side of [-4, 0, 4]) {
        const x = Math.floor(px + (dx / len) * d - (dy / len) * side);
        const y = Math.floor(py + (dy / len) * d + (dx / len) * side);
        if (KIND[g.world.get(x, y)] === KIND_SOLID && g.world.get(x, y) !== M.METAL) blocked = true;
      }
    }
    input.suck = blocked || p.buried;

    if (g.tick % 60 === 0) {
      if (Math.hypot(px - this.lastX, py - this.lastY) < 5) this.stuck++;
      else this.stuck = 0;
      this.lastX = px;
      this.lastY = py;
      if (this.stuck >= 2) {
        this.flail = 70;
        this.stuck = 0;
      }
    }
    if (this.flail > 0) {
      this.flail--;
      const a = this.flail * 0.19;
      input.aimX = Math.cos(a);
      input.aimY = Math.sin(a);
      input.suck = true;
      input.jet = this.flail % 30 < 12;
      input.moveX = this.flail > 35 ? 1 : -1;
    }
    return input;
  }
}
