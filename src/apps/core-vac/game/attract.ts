/** The title backdrop: a small self-running sculpture of everything the simulation can do. */
import { M } from '../sim/materials.ts';
import { World } from '../sim/world.ts';
import { Game } from './engine.ts';
import { fillRect, settle } from './levelgen.ts';
import type { FloorData } from './levelgen.ts';
import { createRun } from './run.ts';

export const ATTRACT_W = 420;
export const ATTRACT_H = 300;

function build(): FloorData {
  const world = new World(ATTRACT_W, ATTRACT_H, 0x5eed);
  const W = ATTRACT_W;
  const H = ATTRACT_H;
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const floor = 236 + Math.sin(x / 31) * 9 + Math.sin(x / 11) * 3;
      const roof = 26 + Math.sin(x / 19) * 7 + Math.sin(x / 7) * 2;
      world.mat[y * W + x] = y > floor ? M.DIRT : y < roof ? M.DIRT : M.EMPTY;
    }
  }
  const ledge = (x: number, y: number, w: number, m: number) => fillRect(world, x, y, w, 5, m);
  ledge(34, 118, 74, M.STONE);
  ledge(150, 156, 66, M.METAL);
  ledge(262, 104, 78, M.STONE);
  ledge(330, 178, 60, M.WOOD);
  ledge(60, 188, 52, M.WOOD);
  // Basins.
  for (const [x, m] of [[44, M.WATER], [178, M.LAVA], [298, M.OIL]] as const) {
    fillRect(world, x, 232, 84, 30, M.EMPTY);
    fillRect(world, x - 4, 232, 4, 34, M.STONE);
    fillRect(world, x + 84, 232, 4, 34, M.STONE);
    fillRect(world, x - 4, 262, 92, 4, M.STONE);
    fillRect(world, x, 242, 84, 20, m);
  }
  for (let x = 14; x < W - 14; x += 17) {
    const roof = Math.floor(26 + Math.sin(x / 19) * 7 + Math.sin(x / 7) * 2);
    for (let k = 0; k < 2 + ((x * 7) % 6); k++) fillRect(world, x, roof + k, 2, 1, M.CRYSTAL);
  }
  for (let x = 20; x < W - 20; x += 9) {
    for (let y = 150; y < H - 40; y++) {
      if (world.get(x, y) === M.DIRT && world.get(x, y - 1) === M.EMPTY) {
        if ((x * 13) % 5 < 2) fillRect(world, x, y - 3, 1, 3, (x * 3) % 4 < 2 ? M.FUNGUS : M.MOSS);
        break;
      }
    }
  }
  for (const [x, y] of [[48, 150], [250, 210], [370, 120], [140, 80], [390, 230]] as const) fillRect(world, x, y, 7, 5, M.GOLD);
  settle(world, 30);
  return { floor: 0, world, spawn: { x: 4, y: 4 }, exit: null, enemies: [], boss: null };
}

const SPOUTS: ReadonlyArray<{ x: number; y: number; m: number; period: number; on: number; phase: number; vx: number }> = [
  { x: 72, y: 36, m: M.SAND, period: 520, on: 150, phase: 0, vx: 0.2 },
  { x: 170, y: 38, m: M.WATER, period: 430, on: 190, phase: 90, vx: 0.5 },
  { x: 236, y: 40, m: M.LAVA, period: 610, on: 130, phase: 240, vx: -0.35 },
  { x: 318, y: 36, m: M.OIL, period: 560, on: 140, phase: 330, vx: -0.15 },
  { x: 378, y: 40, m: M.ACID, period: 700, on: 90, phase: 130, vx: -0.6 },
];

export function createAttract(): { game: Game; step: () => void } {
  const game = new Game(build(), createRun(7, 'regular'));
  let t = 0;
  const step = () => {
    t++;
    const w = game.world;
    for (const s of SPOUTS) {
      if ((t + s.phase) % s.period < s.on) {
        for (let i = 0; i < 6; i++) w.particles.add(s.x + game.rng.range(-3, 3), s.y + game.rng.range(-1, 1), s.vx + game.rng.range(-0.18, 0.18), 1.2, s.m, 0);
      }
    }
    if (t % 340 === 200) w.detonate(game.rng.int(300, 372), game.rng.int(226, 240), 7);
    if (t % 190 === 60) {
      const x = game.rng.int(306, 374);
      for (let y = 225; y < 250; y++) {
        if (w.get(x, y) === M.OIL) {
          w.set(x, y - 1, M.FIRE, 40);
          break;
        }
      }
    }
    // Drain the basins and ledges so the show never silts up.
    if (t % 3 === 0) {
      for (let i = 0; i < 60; i++) {
        const x = game.rng.int(2, ATTRACT_W - 3);
        const y = game.rng.int(40, 231);
        const m = w.get(x, y);
        if (m === M.SAND || m === M.STONE && y > 150 && y < 230 || m === M.ASH) w.set(x, y, M.EMPTY);
      }
      for (const x0 of [44, 178, 298]) {
        for (let i = 0; i < 4; i++) {
          const x = x0 + game.rng.int(0, 83);
          for (let y = 224; y < 244; y++) {
            const m = w.get(x, y);
            if (m !== M.EMPTY) {
              if (y < 239 && m !== M.FIRE) w.set(x, y, M.EMPTY);
              break;
            }
          }
        }
      }
    }
    w.step();
    w.stepParticles();
    for (const b of w.blasts) game.events.push({ t: 'boom', x: b.x, y: b.y, r: b.r });
    w.blasts = [];
    w.clearReactions();
  };
  for (let i = 0; i < 420; i++) step();
  game.events = [];
  return { game, step };
}
