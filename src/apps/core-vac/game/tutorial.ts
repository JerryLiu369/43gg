/** 岗前培训: a hand-built shaft that teaches one verb per room, behind doors that open on success. */
import { M } from '../sim/materials.ts';
import { World } from '../sim/world.ts';
import { Game } from './engine.ts';
import type { Script } from './engine.ts';
import { fillRect, settle } from './levelgen.ts';
import type { FloorData } from './levelgen.ts';
import { createRun } from './run.ts';
import type { Enemy } from './types.ts';

export interface TutorialStep {
  title: string;
  desktop: string;
  touch: string;
  marker: { x: number; y: number } | null;
}

export const TUTORIAL_STEPS: ReadonlyArray<TutorialStep> = [
  { title: '走两步', desktop: '按 A / D 走到闪烁的标记处', touch: '推左下角摇杆走到闪烁的标记处', marker: { x: 62, y: 102 } },
  { title: '喷气背包', desktop: '按住 W 或空格，飞上前面的钢台', touch: '把摇杆往上推，飞上前面的钢台', marker: { x: 100, y: 78 } },
  { title: '吸开一条路', desktop: '鼠标对准土墙，按住右键吸穿它', touch: '朝土墙按住「吸」（可拖动瞄准）', marker: { x: 148, y: 92 } },
  { title: '喷出去', desktop: '沙子进罐了。瞄准假人，按住左键喷倒它', touch: '沙子进罐了。按住「喷」打倒假人', marker: { x: 189, y: 90 } },
  { title: '灭火', desktop: '吸起坑里的清水（掉进去就按 W 飞出来），按 Q 切到水罐，浇灭火墙', touch: '吸起坑里的清水（掉进去就上推摇杆），点底部水罐切换，浇灭火墙', marker: { x: 242, y: 70 } },
  { title: '涂油，点火', desktop: '飞过水坑去吸油，喷满假人，再按 F 打火星点燃它', touch: '飞过水坑去吸油，喷满假人，再点「火」把它点燃', marker: { x: 297, y: 86 } },
  { title: '打卡下井', desktop: '培训结束。走进钻井，开始上班', touch: '培训结束。走进钻井，开始上班', marker: { x: 331, y: 98 } },
];

const FLOOR = 112;
const GATE_X = 240;
const GATE_W = 6;
const GATE_HEAT = 130;

function buildLevel(): FloorData {
  const W = 344;
  const H = 150;
  const world = new World(W, H, 0x7a17);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) world.mat[y * W + x] = y < 44 ? M.STONE : M.EMPTY;
  fillRect(world, 1, FLOOR, W - 2, H - FLOOR - 1, M.METAL);
  fillRect(world, 1, 44, 8, FLOOR - 44, M.STONE);
  fillRect(world, 76, 88, 46, FLOOR - 88, M.METAL);
  fillRect(world, 140, 44, 17, FLOOR - 44, M.DIRT);
  fillRect(world, 163, 102, 11, FLOOR - 102, M.DIRT);
  fillRect(world, 206, 44, 4, FLOOR - 44, M.METAL);
  fillRect(world, 216, FLOOR, 18, 11, M.WATER);
  fillRect(world, GATE_X, 44, GATE_W, FLOOR - 44, M.EMBER, 200);
  fillRect(world, 258, FLOOR, 19, 11, M.OIL);
  fillRect(world, 311, 44, 4, FLOOR - 44, M.METAL);
  for (const [x, h] of [[14, 3], [44, 2], [128, 3], [180, 2], [199, 4], [251, 3], [306, 2]] as const) {
    for (let k = 0; k < h; k++) fillRect(world, x, 44 + k, 2, 1, M.CRYSTAL);
  }
  settle(world, 4);
  return { floor: 0, world, spawn: { x: 22, y: 99 }, exit: { x: 324, y: 96, w: 14, h: 16 }, enemies: [], boss: null };
}

export class Tutorial implements Script {
  index = 0;
  private heat = GATE_HEAT;
  private dummy: Enemy | null = null;
  private clock = 0;

  get step(): TutorialStep {
    return TUTORIAL_STEPS[this.index]!;
  }

  grain(g: Game, x: number, y: number, m: number): boolean {
    if (this.heat <= 0 || x < GATE_X - 1 || x > GATE_X + GATE_W + 1 || y < 44 || y > FLOOR) return false;
    if (m === M.WATER || m === M.SNOW || m === M.CRYO) {
      if (this.index >= 4) {
        this.heat -= 1;
        if (this.heat % 5 === 0) g.world.particles.add(x - 1.5, y, -0.6, -0.8, M.STEAM, 0);
        if (this.heat % 9 === 0) g.events.push({ t: 'sizzle', strength: 0.6 });
      }
    }
    // Anything else just spatters off the burning timber.
    return true;
  }

  private advance(g: Game): void {
    this.index = Math.min(TUTORIAL_STEPS.length - 1, this.index + 1);
    g.events.push({ t: 'heal' });
  }

  private openDoor(g: Game, x: number): void {
    fillRect(g.world, x, 62, 4, FLOOR - 62, M.EMPTY);
    g.events.push({ t: 'shake', k: 3 }, { t: 'boom', x: x + 2, y: FLOOR - 2, r: 4 });
  }

  private placeDummy(g: Game, x: number, hp: number, fireOnly: boolean): Enemy {
    const e = g.spawnEnemy('dummy', x, FLOOR - 12);
    e.hp = e.maxHp = hp;
    e.cd = fireOnly ? 1 : 0;
    e.aggro = false;
    return e;
  }

  update(g: Game): void {
    this.clock++;
    const p = g.player;
    const w = g.world;
    const feet = p.y + p.h;

    if (this.heat > 0) {
      const lit = Math.ceil((FLOOR - 44) * (this.heat / GATE_HEAT));
      for (let y = 44; y < FLOOR; y++) {
        const burning = y >= FLOOR - lit;
        for (let x = GATE_X; x < GATE_X + GATE_W; x++) {
          const want = burning ? M.EMBER : M.WOOD;
          if (w.get(x, y) !== want) w.set(x, y, want, 200);
          else if (burning) w.data[y * w.w + x] = 200;
        }
      }
      if (this.clock % 3 === 0) {
        const x = g.rng.chance(0.5) ? GATE_X - 1 : GATE_X + GATE_W;
        const y = g.rng.int(FLOOR - lit, FLOOR - 1);
        if (w.get(x, y) === M.EMPTY) w.set(x, y, M.FIRE, g.rng.int(8, 18));
      }
    }

    // The basins never run dry, so a wasted tank is never a dead end.
    if (this.clock % 40 === 0) {
      for (const [x0, m] of [[216, M.WATER], [258, M.OIL]] as const) {
        for (let x = x0 + 2; x < x0 + 16; x++) if (w.get(x, FLOOR) === M.EMPTY && Math.abs(p.x - x) > 4) w.set(x, FLOOR, m);
      }
    }
    if ((this.index === 4 || this.index === 5) && this.clock % 30 === 0) {
      const need = this.index === 4 ? M.WATER : M.OIL;
      const tanks = g.run.tanks;
      if (!tanks.some((t) => t.amount <= 0 || t.mat === need)) {
        const spare = tanks[tanks.length - 1]!;
        spare.amount = 0;
        spare.mat = M.EMPTY;
      }
    }

    switch (this.index) {
      case 0:
        if (p.x > 57) this.advance(g);
        break;
      case 1:
        if ((p.x > 86 && feet <= 89.5 && p.onGround) || p.x > 123) this.advance(g);
        break;
      case 2:
        if (p.x > 157) {
          this.advance(g);
          this.dummy = this.placeDummy(g, 186, 55, false);
          const tank = g.run.tanks[g.run.active]!;
          if (tank.amount < 120) {
            tank.mat = M.SAND;
            tank.amount = 220;
          }
        }
        break;
      case 3:
        if (this.dummy?.dead) {
          this.openDoor(g, 206);
          this.advance(g);
        }
        break;
      case 4:
        if (this.heat <= 0) {
          fillRect(w, GATE_X, 62, GATE_W, FLOOR - 62, M.EMPTY);
          g.events.push({ t: 'shake', k: 3 });
          this.advance(g);
          this.dummy = this.placeDummy(g, 294, 120, true);
        }
        break;
      case 5:
        if (this.dummy?.dead) {
          this.openDoor(g, 311);
          this.advance(g);
        }
        break;
    }
  }
}

export function createTutorial(discovered: Set<string>): { game: Game; tutorial: Tutorial } {
  const run = createRun(1, 'rookie');
  run.tanks[0] = { mat: M.EMPTY, amount: 0 };
  const game = new Game(buildLevel(), run, discovered);
  const tutorial = new Tutorial();
  game.script = tutorial;
  game.invincible = true;
  return { game, tutorial };
}
