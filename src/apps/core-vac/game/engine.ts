/** One floor in progress. Fixed 60 Hz steps, fed only by InputFrames; emits events for the view. */
import { KIND, KIND_POWDER, M, MATERIALS, REACTIONS } from '../sim/materials.ts';
import { OWNER_ENEMY, OWNER_PLAYER } from '../sim/particles.ts';
import { Rng, hashSeed } from '../sim/rng.ts';
import type { World } from '../sim/world.ts';
import { blastHitsBoss, grainHitsBoss, makeBoss, sparkHitsBoss, updateBoss } from './boss.ts';
import type { Boss } from './boss.ts';
import { CODEX_BY_ID } from './codex.ts';
import { ENEMY_DEFS, damageEnemy, grainHits, makeEnemy, updateEnemy } from './enemies.ts';
import { SUPPLY_PIPES } from './levelgen.ts';
import type { FloorData } from './levelgen.ts';
import { centerX, centerY, moveBody, overlaps, soak } from './physics.ts';
import { DIFFICULTIES } from './types.ts';
import type { Bomb, Enemy, EnemyKind, GameEvent, GameStatus, InputFrame, Pickup, Player, Rect, RunState, Spark } from './types.ts';
import { deriveStats } from './upgrades.ts';
import type { Stats } from './upgrades.ts';
import { Inbound, applySpray, applySuction, selectTank, throwSparks, updateInbound, updateSparks } from './vac.ts';

export const PLAYER_W = 5;
export const PLAYER_H = 11;
const SIM_HALF_W = 188;
const SIM_UP = 176;
const SIM_DOWN = 196;
const ENEMY_RANGE = 230;
const DISCOVER_RANGE = 150;
/** How coarsely, and for how long, the janitor's meddling is remembered for codex credit. */
const MEDDLE_TILE = 16;
const MEDDLE_TICKS = 420;
export const QUOTA_SHARE = 0.45;
export const ALL_CLEAR_BONUS = 60;
const SUPPLY_EVERY = 560;
const SUPPLY_FIRST = 420;
const SUPPLY_POUR = 100;
const SUPPLY_CYCLE: ReadonlyArray<number> = [M.WATER, M.GUNPOWDER, M.WATER, M.CRYO];

/** Scripted levels (the training shaft) hang extra rules off the engine. */
export interface Script {
  update(g: Game): void;
  /** Returns true when the scripted scenery swallowed a sprayed grain. */
  grain(g: Game, x: number, y: number, m: number): boolean;
}

export class Game {
  readonly world: World;
  readonly data: FloorData;
  readonly run: RunState;
  stats: Stats;
  readonly player: Player;
  enemies: Enemy[] = [];
  boss: Boss | null = null;
  pickups: Pickup[] = [];
  sparks: Spark[] = [];
  bombs: Bomb[] = [];
  readonly inbound = new Inbound();
  readonly exit: Rect | null;
  events: GameEvent[] = [];
  status: GameStatus = 'playing';
  statusT = 0;
  tick = 0;
  readonly rng: Rng;
  readonly discovered: Set<string>;
  script: Script | null = null;
  /** The training shaft cannot kill. */
  invincible = false;
  /** Pests that must be cleared before the drill powers up. */
  readonly quota: number;
  cleared = 0;
  private allClearPaid = false;
  waterSipped = 0;
  private nextId = 1;
  private sprayHeld = false;
  private fullCooldown = 0;
  private coinCooldown = 0;
  private textCooldown = 0;
  private readonly meddled: Int32Array;
  private readonly meddleCols: number;

  constructor(data: FloorData, run: RunState, discovered: Set<string> = new Set()) {
    this.data = data;
    this.world = data.world;
    this.run = run;
    this.discovered = discovered;
    this.stats = deriveStats(run.upgrades);
    this.rng = new Rng(hashSeed(run.seed, data.floor, 0x71c));
    this.exit = data.exit;
    this.meddleCols = Math.ceil(data.world.w / MEDDLE_TILE);
    this.meddled = new Int32Array(this.meddleCols * Math.ceil(data.world.h / MEDDLE_TILE));
    this.player = {
      x: data.spawn.x,
      y: data.spawn.y,
      vx: 0,
      vy: 0,
      w: PLAYER_W,
      h: PLAYER_H,
      onGround: false,
      hp: Math.max(1, Math.min(run.hp, this.stats.maxHp)),
      fuel: this.stats.fuelMax,
      aimX: 1,
      aimY: 0,
      facing: 1,
      inv: 60,
      burn: 0,
      sparkCd: 0,
      hurt: 0,
      sucking: false,
      spraying: false,
      jetting: false,
      buried: false,
      swimming: false,
      walk: 0,
    };
    const hp = DIFFICULTIES[run.difficulty].enemyHp * (1 + 0.07 * data.floor);
    for (const s of data.enemies) {
      const e = makeEnemy(this.nextId++, s.kind, s.x, s.y, hp);
      if (s.nap) e.cd = s.nap;
      this.enemies.push(e);
    }
    this.quota = Math.ceil(data.enemies.length * QUOTA_SHARE);
    if (data.boss) {
      this.boss = makeBoss(data.boss.x, data.boss.y, DIFFICULTIES[run.difficulty].enemyHp);
      // The company insists on a full check-up before anyone is fed to the worm.
      this.player.hp = this.stats.maxHp;
    }
  }

  spawnEnemy(kind: EnemyKind, x: number, y: number): Enemy {
    const e = makeEnemy(this.nextId++, kind, x, y, DIFFICULTIES[this.run.difficulty].enemyHp);
    e.aggro = true;
    this.enemies.push(e);
    return e;
  }

  step(input: InputFrame): void {
    this.events = [];
    if (this.status === 'cleared' || this.status === 'dead' || this.status === 'victory') return;
    this.tick++;
    if (this.status === 'playing') this.run.stats.ticks++;
    if (this.fullCooldown > 0) this.fullCooldown--;
    if (this.coinCooldown > 0) this.coinCooldown--;
    if (this.textCooldown > 0) this.textCooldown--;

    const live = this.status === 'playing';
    if (live) this.control(input);
    else {
      this.player.sucking = this.player.spraying = this.player.jetting = false;
    }
    if (this.status !== 'exiting') this.movePlayer(live ? input : null);

    updateSparks(this);
    updateInbound(this);

    const px = centerX(this.player);
    const py = centerY(this.player);
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (Math.abs(e.x - px) < ENEMY_RANGE && Math.abs(e.y - py) < ENEMY_RANGE) updateEnemy(this, e);
    }
    updateBoss(this);
    this.supply();
    this.updateBombs();

    this.world.step({ x0: px - SIM_HALF_W, x1: px + SIM_HALF_W, y0: py - SIM_UP, y1: py + SIM_DOWN });
    this.world.stepParticles((x, y, vx, vy, m, owner) => this.grain(x, y, vx, vy, m, owner));
    this.handleBlasts();
    this.handleReactions();
    this.updatePickups();
    this.hazards();
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.flushDamageText();
    this.script?.update(this);
    this.advanceStatus();
  }

  /** What the ceiling chutes are pouring right now, if anything. */
  supplying(): { x: number; m: number } | null {
    if (!this.boss || this.status !== 'playing' || this.tick < SUPPLY_FIRST) return null;
    const t = this.tick - SUPPLY_FIRST;
    if (t % SUPPLY_EVERY >= SUPPLY_POUR) return null;
    const n = Math.floor(t / SUPPLY_EVERY);
    return { x: SUPPLY_PIPES[n % SUPPLY_PIPES.length]!, m: SUPPLY_CYCLE[n % SUPPLY_CYCLE.length]! };
  }

  private supply(): void {
    const s = this.supplying();
    if (!s) return;
    if ((this.tick - SUPPLY_FIRST) % SUPPLY_EVERY === 0) {
      const name = s.m === M.WATER ? '清水' : s.m === M.CRYO ? '液氮' : '火药';
      this.events.push({ t: 'supply', x: s.x, m: s.m }, { t: 'text', x: s.x, y: 34, s: `公司补给：${name}`, c: '#7dffa1', big: true });
    }
    const n = s.m === M.CRYO ? 3 : 4;
    for (let i = 0; i < n; i++) this.world.particles.add(s.x + this.rng.range(-4, 4), 9 + this.rng.next() * 2, this.rng.range(-0.15, 0.15), 1.4, s.m, 0);
  }

  private control(input: InputFrame): void {
    const p = this.player;
    const len = Math.hypot(input.aimX, input.aimY);
    if (len > 0.01) {
      p.aimX = input.aimX / len;
      p.aimY = input.aimY / len;
    }
    selectTank(this.run, input);
    p.spraying = false;
    p.sucking = false;
    if (input.spray) applySpray(this, !this.sprayHeld);
    else if (input.suck) {
      p.sucking = true;
      applySuction(this);
    }
    this.sprayHeld = input.spray;
    if (p.sparkCd > 0) p.sparkCd--;
    if (input.spark && p.sparkCd <= 0) {
      p.sparkCd = this.stats.sparkCd;
      throwSparks(this);
    }
    if (p.sucking || p.spraying) {
      if (Math.abs(p.aimX) > 0.08) p.facing = p.aimX > 0 ? 1 : -1;
    } else if (Math.abs(input.moveX) > 0.15) p.facing = input.moveX > 0 ? 1 : -1;
    else if (Math.abs(p.aimX) > 0.08) p.facing = p.aimX > 0 ? 1 : -1;
  }

  private movePlayer(input: InputFrame | null): void {
    const p = this.player;
    const s = soak(this.world, p);
    p.swimming = s.liquid > 0.34;
    p.buried = s.powder > 0.26;
    const moveX = input ? Math.max(-1, Math.min(1, input.moveX)) : 0;

    if (moveX !== 0) {
      const accel = p.onGround ? 0.24 : 0.15;
      const top = 1.32 * (p.swimming ? 0.72 : 1) * (s.cryo > 0.05 ? 0.6 : 1);
      if (Math.abs(p.vx) <= top || Math.sign(p.vx) !== Math.sign(moveX)) {
        p.vx += moveX * accel;
        if (Math.abs(p.vx) > top) p.vx = Math.sign(p.vx) * top;
      } else p.vx *= 0.96;
    } else {
      p.vx *= p.onGround ? 0.66 : 0.93;
    }
    if (Math.abs(p.vx) > 3.2) p.vx *= 0.9;

    p.vy += p.swimming ? 0.045 : 0.125;
    p.jetting = false;
    if (input?.jet) {
      if (p.onGround && p.vy >= -0.2) {
        p.vy = -1.5;
        this.events.push({ t: 'jump' });
        p.jetting = true;
      } else if (p.swimming) {
        p.vy -= 0.15;
        p.jetting = true;
      } else if (p.fuel > 0) {
        p.vy -= p.vy > 0.6 ? 0.34 : 0.215;
        if (p.vy < -1.55) p.vy = Math.max(p.vy + 0.215, -1.55);
        p.fuel -= 1;
        p.jetting = true;
      }
    }
    if (!p.jetting || p.swimming) {
      p.fuel = Math.min(this.stats.fuelMax, p.fuel + (p.onGround ? this.stats.fuelRegen : p.swimming ? 1.2 : 0.22));
    }
    if (p.swimming) {
      p.vx *= 0.9;
      p.vy *= 0.9;
    }
    if (p.buried) {
      p.vx *= 0.6;
      p.vy = Math.max(-0.55, Math.min(0.12, p.vy));
    }
    p.vy = Math.max(-3.2, Math.min(3.1, p.vy));
    moveBody(this.world, p, p.onGround || p.swimming ? 4 : 2, p.buried);
    if (p.onGround && Math.abs(p.vx) > 0.2) p.walk += Math.abs(p.vx);
  }

  private hazards(): void {
    const p = this.player;
    if (p.inv > 0) p.inv--;
    if (p.hurt > 0) p.hurt--;
    if (this.status !== 'playing') return;
    const s = soak(this.world, p);
    const st = this.stats;
    let dps = 0;
    if (s.lava > 0.02) {
      // Lethal if you wallow, survivable if you jet straight out.
      dps += (12 + 36 * Math.min(1, s.lava * 2.6)) * st.heatTaken;
      p.burn = Math.max(p.burn, 70);
      if (this.tick % 6 === 0) this.events.push({ t: 'sizzle', strength: 1 });
    }
    if (s.fire > 0.03 || s.burnoil > 0.02) {
      dps += (6 + 22 * Math.min(1, s.fire + s.burnoil * 3)) * st.heatTaken;
      p.burn = Math.max(p.burn, 60);
    }
    if (s.acid > 0.03) dps += (10 + 34 * Math.min(1, s.acid * 2.5)) * st.acidTaken;
    if (s.water > 0.12 || s.cryo > 0.02) p.burn = 0;
    if (s.cryo > 0.04) dps += 7;
    if (p.burn > 0) {
      p.burn--;
      dps += 4.5 * st.heatTaken;
    }
    if (s.powder > 0.55) dps += 6 * st.buryTaken;
    if (dps > 0) this.hurtPlayer(dps / 60, false);
  }

  /** `hit` is a discrete blow with knockback and a grace period; otherwise a trickle of damage. */
  hurtPlayer(amount: number, hit: boolean): boolean {
    const p = this.player;
    if (this.status !== 'playing') return false;
    // Once the worm is going down, nothing may steal the win.
    if (this.boss && this.boss.hp <= 0) return false;
    if (hit && p.inv > 0) return false;
    const dealt = amount * DIFFICULTIES[this.run.difficulty].damage;
    p.hp -= dealt;
    if (this.invincible) p.hp = Math.max(35, p.hp);
    p.hurt = Math.min(24, p.hurt + (hit ? 16 : dealt * 4));
    if (hit) {
      p.inv = 55;
      this.events.push({ t: 'hurt', amount: dealt }, { t: 'shake', k: 4 });
    } else if (this.tick % 22 === 0) {
      this.events.push({ t: 'hurt', amount: dealt * 22 });
    }
    if (p.hp <= 0) {
      p.hp = 0;
      this.status = 'dying';
      this.statusT = 0;
      this.events.push({ t: 'dead' }, { t: 'shake', k: 12 });
    }
    return true;
  }

  heal(amount: number): void {
    const p = this.player;
    if (p.hp >= this.stats.maxHp) return;
    p.hp = Math.min(this.stats.maxHp, p.hp + amount);
    this.events.push({ t: 'heal' }, { t: 'text', x: centerX(p), y: p.y - 4, s: `+${amount}`, c: '#7dffa1' });
  }

  earn(value: number): void {
    const gained = value * this.stats.goldMult * DIFFICULTIES[this.run.difficulty].gold;
    this.run.gold += gained;
    this.run.stats.goldEarned += gained;
    if (this.coinCooldown <= 0) {
      this.coinCooldown = 4;
      this.events.push({ t: 'coin' });
    }
  }

  /** Something could not be stored; say why, but not on every grain. */
  emitFull(mat: number): void {
    if (this.fullCooldown > 0) return;
    this.fullCooldown = 120;
    const held = this.run.tanks.some((t) => t.amount > 0 && t.mat === mat);
    const spare = this.run.tanks.some((t) => t.amount <= 0);
    const s = held && spare ? `${MATERIALS[mat]!.name}罐满了 · 切空罐可多装` : held ? `${MATERIALS[mat]!.name}罐满了！` : '没有空罐了！先喷掉一些';
    this.events.push({ t: 'full' }, { t: 'text', x: centerX(this.player), y: this.player.y - 5, s, c: '#ffd0d0' });
  }

  discover(id: string, x: number, y: number): void {
    const entry = CODEX_BY_ID[id];
    if (!entry || this.discovered.has(id)) return;
    this.discovered.add(id);
    this.run.gold += entry.reward;
    this.run.stats.goldEarned += entry.reward;
    // The toast names it; the world only gets a burst, so a chain of discoveries stays legible.
    this.events.push({ t: 'discover', id, x, y });
  }

  /** The janitor just sprayed, dug or sparked here. */
  meddle(x: number, y: number): void {
    const cx = Math.floor(x / MEDDLE_TILE);
    const cy = Math.floor(y / MEDDLE_TILE);
    if (cx < 0 || cy < 0 || cx >= this.meddleCols) return;
    const i = cy * this.meddleCols + cx;
    if (i < this.meddled.length) this.meddled[i] = this.tick + 1;
  }

  /** The cave reacts on its own all the time; the codex only credits experiments near recent meddling. */
  private meddledNear(x: number, y: number): boolean {
    const cx = Math.floor(x / MEDDLE_TILE);
    const cy = Math.floor(y / MEDDLE_TILE);
    const rows = this.meddled.length / this.meddleCols;
    for (let j = Math.max(0, cy - 1); j <= Math.min(rows - 1, cy + 1); j++) {
      for (let i = Math.max(0, cx - 1); i <= Math.min(this.meddleCols - 1, cx + 1); i++) {
        const at = this.meddled[j * this.meddleCols + i]!;
        if (at > 0 && this.tick - at < MEDDLE_TICKS) return true;
      }
    }
    return false;
  }

  private grain(x: number, y: number, vx: number, vy: number, m: number, owner: number): boolean {
    if (owner === OWNER_PLAYER) {
      this.meddle(x, y);
      if (this.script?.grain(this, x, y, m)) return true;
      for (const e of this.enemies) {
        if (!e.dead && overlaps(e, x, y, 0.6)) {
          grainHits(this, e, m, vx, vy);
          if (this.tick % 4 === 0) this.events.push({ t: 'hit' });
          return true;
        }
      }
      for (let i = 0; i < this.bombs.length; i++) {
        const b = this.bombs[i]!;
        if (Math.abs(b.x - x) < 3 && Math.abs(b.y - y) < 3) {
          if (m === M.WATER || m === M.CRYO) this.bombs.splice(i, 1);
          else if (m === M.FIRE || m === M.LAVA) b.fuse = 1;
          else {
            b.vx += vx * 0.12;
            b.vy += vy * 0.12;
          }
          return true;
        }
      }
      if (this.boss && grainHitsBoss(this, x, y, m)) {
        if (this.tick % 4 === 0) this.events.push({ t: 'hit' });
        return true;
      }
      return false;
    }
    if (owner === OWNER_ENEMY) {
      const p = this.player;
      if (!overlaps(p, x, y, 0.3)) return false;
      const st = this.stats;
      if (m === M.ACID) this.hurtPlayer(0.75 * st.acidTaken, false);
      else if (m === M.LAVA) {
        this.hurtPlayer(1.25 * st.heatTaken, false);
        p.burn = Math.max(p.burn, 40);
      } else if (m === M.FIRE) {
        this.hurtPlayer(0.9 * st.heatTaken, false);
        p.burn = Math.max(p.burn, 55);
      } else if (m === M.SNOW) {
        this.hurtPlayer(0.34, false);
        p.vx *= 0.86;
      } else if (m === M.CRYO) {
        this.hurtPlayer(0.7, false);
        p.vx *= 0.7;
        p.vy *= 0.85;
      } else this.hurtPlayer(0.15, false);
      return true;
    }
    return false;
  }

  sparkHits(x: number, y: number): boolean {
    for (const e of this.enemies) {
      if (e.dead || !overlaps(e, x, y, 0.8)) continue;
      if (!ENEMY_DEFS[e.kind].fireproof) {
        if (e.oil > 0) e.burn = Math.max(e.burn, 280);
        else e.burn = Math.max(e.burn, 34);
      }
      e.frozen = 0;
      if (e.powder >= 14) {
        this.world.detonate(centerX(e), centerY(e), 9);
        e.powder = 0;
      }
      damageEnemy(this, e, ENEMY_DEFS[e.kind].fireproof ? 0.5 : 3, 'spark');
      return true;
    }
    for (const b of this.bombs) {
      if (Math.abs(b.x - x) < 3 && Math.abs(b.y - y) < 3) {
        b.fuse = 1;
        return true;
      }
    }
    return sparkHitsBoss(this, x, y);
  }

  private updateBombs(): void {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i]!;
      b.vy += 0.1;
      b.fuse--;
      const nx = b.x + b.vx;
      if (KIND[this.world.get(Math.floor(nx), Math.floor(b.y))] === 1 || KIND[this.world.get(Math.floor(nx), Math.floor(b.y))] === KIND_POWDER) {
        b.vx *= -0.45;
      } else b.x = nx;
      const ny = b.y + b.vy;
      const under = KIND[this.world.get(Math.floor(b.x), Math.floor(ny))];
      if (under === 1 || under === KIND_POWDER) {
        b.vy *= -0.34;
        b.vx *= 0.7;
      } else b.y = ny;
      const m = this.world.get(Math.floor(b.x), Math.floor(b.y));
      if (m === M.FIRE || m === M.LAVA || m === M.BURNOIL) b.fuse = Math.min(b.fuse, 2);
      if (m === M.WATER) b.fuse = Math.max(b.fuse, 30);
      const touching = overlaps(this.player, b.x, b.y, 1.5) && b.fuse < 80;
      if (b.fuse <= 0 || touching) {
        this.bombs.splice(i, 1);
        if (m === M.WATER) continue;
        this.world.detonate(b.x, b.y, 10);
        this.events.push({ t: 'bomb' });
      }
    }
  }

  private handleBlasts(): void {
    const blasts = this.world.blasts;
    if (blasts.length === 0) return;
    this.world.blasts = [];
    const p = this.player;
    for (const b of blasts) {
      const reach = b.r + 7;
      this.events.push({ t: 'boom', x: b.x, y: b.y, r: b.r }, { t: 'shake', k: Math.min(7, b.r * 0.55) });
      for (const e of this.enemies) {
        if (e.dead) continue;
        const ex = centerX(e) - b.x;
        const ey = centerY(e) - b.y;
        const d = Math.hypot(ex, ey);
        if (d > reach) continue;
        const f = 1 - d / reach;
        e.vx += (ex / (d || 1)) * 2.4 * f;
        e.vy += (ey / (d || 1)) * 2.4 * f - 1;
        e.frozen = 0;
        damageEnemy(this, e, 62 * this.stats.blastDealt * (0.35 + f), 'blast');
      }
      blastHitsBoss(this, b.x, b.y, b.r);
      const ex = centerX(p) - b.x;
      const ey = centerY(p) - b.y;
      const d = Math.hypot(ex, ey);
      if (d < reach) {
        const f = 1 - d / reach;
        if (this.hurtPlayer((8 + 22 * f) * this.stats.blastTaken, true)) {
          p.vx += (ex / (d || 1)) * 2.6 * f;
          p.vy += (ey / (d || 1)) * 2.6 * f - 1.2 * f;
        }
      }
      for (const k of this.pickups) {
        const kx = k.x - b.x;
        const ky = k.y - b.y;
        const kd = Math.hypot(kx, ky);
        if (kd < reach) {
          k.vx += (kx / (kd || 1)) * 2;
          k.vy += (ky / (kd || 1)) * 2 - 1;
        }
      }
    }
  }

  private handleReactions(): void {
    const w = this.world;
    const px = centerX(this.player);
    const py = centerY(this.player);
    for (let r = 0; r < REACTIONS.length; r++) {
      const count = w.reactionCount[r]!;
      if (count === 0) continue;
      const x = w.reactionX[r]!;
      const y = w.reactionY[r]!;
      if (Math.abs(x - px) > DISCOVER_RANGE || Math.abs(y - py) > DISCOVER_RANGE) continue;
      const id = REACTIONS[r]!;
      if (this.meddledNear(x, y)) this.discover(id, x, y);
      if ((id === 'quench' || id === 'extinguish' || id === 'obsidian') && this.tick % 7 === 0) {
        this.events.push({ t: 'sizzle', strength: Math.min(1, count / 8) });
      }
    }
    w.clearReactions();
  }

  killEnemy(e: Enemy): void {
    if (e.dead) return;
    e.dead = true;
    const def = ENEMY_DEFS[e.kind];
    const x = centerX(e);
    const y = centerY(e);
    const w = this.world;
    this.run.stats.kills++;
    this.events.push({ t: 'kill', x, y, kind: e.kind }, { t: 'shake', k: 2.5 });
    if (!this.boss && e.kind !== 'dummy') {
      this.cleared++;
      if (this.cleared === this.quota && this.exit) {
        this.events.push({ t: 'power' }, { t: 'text', x, y: y - 14, s: '指标达成！钻井启动', c: '#7dffa1', big: true });
      }
      if (this.cleared === this.data.enemies.length && !this.allClearPaid) {
        this.allClearPaid = true;
        this.earn(ALL_CLEAR_BONUS + this.data.floor * 12);
        this.events.push({ t: 'text', x, y: y - 24, s: `全勤清场！+${ALL_CLEAR_BONUS + this.data.floor * 12}`, c: '#ffd23c', big: true });
      }
    }

    let combo: string | null = null;
    if (e.cause === 'fire' && e.oil > 0) combo = 'torch';
    else if (e.cause === 'quench') combo = 'petrify';
    else if (e.cause === 'shatter') combo = 'shatter';
    else if (e.cause === 'bury') combo = 'bury';
    else if (e.cause === 'blast') combo = 'demolish';
    else if (e.cause === 'acid') combo = 'dissolve';
    if (e.kind === 'dummy') {
      combo = null;
      if (e.cause === 'fire') this.discover('torch', x, y);
    }

    if (combo) {
      this.run.stats.combos++;
      this.discover(combo, x, y);
      const name = CODEX_BY_ID[combo]!.name;
      this.events.push({ t: 'text', x, y: y - 6, s: `${name}！奖金×1.6`, c: '#ffb454' });
    }
    this.dropGold(x, y, Math.round(def.gold * (combo ? 1.6 : 1)));
    if (e.kind !== 'dummy' && this.rng.chance(0.11)) {
      this.pickups.push({ x, y, vx: this.rng.range(-0.6, 0.6), vy: -1.6, kind: 'can', value: 18, age: 0 });
    }

    const petrified = e.cause === 'quench' && def.fireproof;
    if (petrified) {
      for (let dy = 0; dy < e.h; dy++) {
        for (let dx = 1; dx < e.w - 1; dx++) {
          if (w.get(Math.floor(e.x) + dx, Math.floor(e.y) + dy) === M.EMPTY && this.rng.chance(0.7)) {
            w.set(Math.floor(e.x) + dx, Math.floor(e.y) + dy, M.STONE);
          }
        }
      }
    } else if (e.cause === 'shatter') {
      for (let i = 0; i < 26; i++) w.particles.add(x, y, this.rng.range(-2.4, 2.4), this.rng.range(-3, 0.4), M.SNOW, 0);
    } else {
      const [m, n] = def.spill;
      for (let i = 0; i < n; i++) {
        w.particles.add(x + this.rng.range(-2, 2), y + this.rng.range(-2, 1), this.rng.range(-1.5, 1.5), this.rng.range(-2.3, -0.1), m, 0);
      }
    }
  }

  dropGold(x: number, y: number, total: number): void {
    let left = total;
    while (left > 0 && this.pickups.length < 220) {
      const value = Math.min(left, left > 30 ? 6 : 3);
      left -= value;
      this.pickups.push({ x, y, vx: this.rng.range(-1.3, 1.3), vy: this.rng.range(-2.4, -0.6), kind: 'gold', value, age: 0 });
    }
  }

  private updatePickups(): void {
    const p = this.player;
    const px = centerX(p);
    const py = centerY(p);
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const k = this.pickups[i]!;
      k.age++;
      k.vy = Math.min(2.4, k.vy + 0.1);
      const dx = px - k.x;
      const dy = py - k.y;
      const d = Math.hypot(dx, dy) || 1;
      const pulled = this.status === 'playing' && k.age > 18 && d < this.stats.magnet && (k.kind === 'gold' || p.hp < this.stats.maxHp);
      if (pulled) {
        k.vx = k.vx * 0.82 + (dx / d) * 0.7;
        k.vy = k.vy * 0.82 + (dy / d) * 0.7;
        k.x += k.vx;
        k.y += k.vy;
      } else {
        k.vx *= 0.97;
        const nx = k.x + k.vx;
        const sideways = KIND[this.world.get(Math.floor(nx), Math.floor(k.y))];
        if (sideways === 1 || sideways === KIND_POWDER) k.vx *= -0.5;
        else k.x = nx;
        const ny = k.y + k.vy;
        const under = KIND[this.world.get(Math.floor(k.x), Math.floor(ny + 1))];
        if (k.vy > 0 && (under === 1 || under === KIND_POWDER)) {
          k.vy *= -0.4;
          if (Math.abs(k.vy) < 0.3) k.vy = 0;
          k.vx *= 0.85;
        } else if (k.vy < 0 && KIND[this.world.get(Math.floor(k.x), Math.floor(ny))] === 1) {
          k.vy = 0;
        } else k.y = ny;
        // Anything that gets buried floats back up.
        const here = KIND[this.world.get(Math.floor(k.x), Math.floor(k.y))];
        if (here === 1 || here === KIND_POWDER) {
          k.y -= 0.8;
          k.vy = 0;
        }
      }
      if (this.status === 'playing' && k.age > 10 && overlaps(p, k.x, k.y, 2.4)) {
        if (k.kind === 'gold') this.earn(k.value);
        else {
          if (p.hp >= this.stats.maxHp) continue;
          this.heal(k.value);
        }
        this.pickups.splice(i, 1);
      }
    }
  }

  private flushDamageText(): void {
    if (this.tick % 14 !== 0) return;
    for (const e of this.enemies) {
      if (e.unshown >= 1) {
        this.events.push({ t: 'text', x: centerX(e) + this.rng.range(-3, 3), y: e.y - 2, s: String(Math.round(e.unshown)), c: e.cause === 'fire' ? '#ff9a4a' : '#ffffff' });
        e.unshown = 0;
      }
    }
    const b = this.boss;
    if (b && b.unshown >= 1) {
      this.events.push({ t: 'text', x: b.x + this.rng.range(-8, 8), y: b.y - 14, s: String(Math.round(b.unshown)), c: '#ffffff' });
      b.unshown = 0;
    }
  }

  bossDown(): void {
    if (this.status !== 'playing') return;
    this.status = 'exiting';
    this.statusT = -150;
    this.player.inv = 9999;
  }

  private advanceStatus(): void {
    const p = this.player;
    if (this.status === 'playing') {
      const x = this.exit;
      if (x && overlaps({ ...p, x: x.x, y: x.y, w: x.w, h: x.h }, centerX(p), centerY(p))) {
        if (this.powered()) {
          this.status = 'exiting';
          this.statusT = 0;
          this.events.push({ t: 'exit' });
        } else if (this.fullCooldown <= 0) {
          this.fullCooldown = 90;
          this.events.push({ t: 'full' }, { t: 'text', x: centerX(p), y: p.y - 6, s: `钻井没电：还需清理 ${this.quota - this.cleared} 只`, c: '#ffd0d0', big: true });
        }
      }
      return;
    }
    this.statusT++;
    if (this.status === 'exiting') {
      if (this.exit && !this.boss) {
        // Reel the janitor into the drill.
        p.x += (this.exit.x + this.exit.w / 2 - p.w / 2 - p.x) * 0.12;
        p.y += 0.12;
      } else {
        this.movePlayer(null);
        for (let i = this.pickups.length - 1; i >= 0; i--) {
          const k = this.pickups[i]!;
          const dx = centerX(p) - k.x;
          const dy = centerY(p) - k.y;
          const d = Math.hypot(dx, dy) || 1;
          if (k.age > 30) {
            k.x += (dx / d) * 3;
            k.y += (dy / d) * 3;
            if (d < 5) {
              if (k.kind === 'gold') this.earn(k.value);
              this.pickups.splice(i, 1);
            }
          }
        }
      }
      if (this.statusT >= 52) {
        this.commit();
        this.status = this.boss ? 'victory' : 'cleared';
        if (this.status === 'victory') this.events.push({ t: 'victory' });
      }
    } else if (this.status === 'dying' && this.statusT >= 96) {
      this.commit();
      this.status = 'dead';
    }
  }

  /** Writes the player's condition back to the run. */
  commit(): void {
    this.run.hp = Math.ceil(this.player.hp);
    this.run.gold = Math.floor(this.run.gold);
    for (const t of this.run.tanks) if (t.amount <= 0) t.mat = M.EMPTY;
  }

  /** The drill only runs once the cleaning quota is met. */
  powered(): boolean {
    return this.cleared >= this.quota;
  }
}
