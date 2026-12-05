/** Cave fauna: how each one moves, attacks and reacts to matter. */
import { KIND, KIND_GAS, KIND_LIQUID, M } from '../sim/materials.ts';
import { OWNER_ENEMY } from '../sim/particles.ts';
import type { Game } from './engine.ts';
import { ENEMY_SIZE, FLYERS } from './levelgen.ts';
import { blockedAt, centerX, centerY, lineOfSight, moveBody, overlaps, soak } from './physics.ts';
import type { DamageSource, Enemy, EnemyKind } from './types.ts';

export interface EnemyDef {
  name: string;
  hp: number;
  touch: number;
  gold: number;
  fireproof?: boolean;
  /** Liquid spilled on death. */
  spill: readonly [number, number];
}

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  slime: { name: '软泥怪', hp: 40, touch: 9, gold: 9, spill: [M.WATER, 30] },
  bat: { name: '石翼蝠', hp: 22, touch: 7, gold: 8, spill: [M.EMPTY, 0] },
  beetle: { name: '钻壳虫', hp: 76, touch: 13, gold: 15, spill: [M.SAND, 18] },
  shroom: { name: '爆爆菇', hp: 62, touch: 6, gold: 17, spill: [M.GUNPOWDER, 40] },
  toad: { name: '酸蟾', hp: 88, touch: 12, gold: 19, spill: [M.ACID, 24] },
  imp: { name: '火灵', hp: 52, touch: 10, gold: 18, fireproof: true, spill: [M.FIRE, 14] },
  slug: { name: '熔岩蛞蝓', hp: 150, touch: 16, gold: 28, fireproof: true, spill: [M.LAVA, 22] },
  wisp: { name: '霜灵', hp: 46, touch: 8, gold: 16, spill: [M.SNOW, 34] },
  dummy: { name: '培训假人', hp: 45, touch: 0, gold: 5, spill: [M.EMPTY, 0] },
};

export function makeEnemy(id: number, kind: EnemyKind, x: number, y: number, hpMult: number): Enemy {
  const [w, h] = ENEMY_SIZE[kind];
  const hp = Math.round(ENEMY_DEFS[kind].hp * hpMult);
  return {
    id,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    w,
    h,
    onGround: false,
    hp,
    maxHp: hp,
    oil: 0,
    burn: 0,
    wet: 0,
    chill: 0,
    frozen: 0,
    powder: 0,
    flash: 0,
    facing: -1,
    t: (id * 37) % 97,
    cd: kind === 'dummy' ? 0 : 60 + ((id * 53) % 80),
    aggro: false,
    dead: false,
    unshown: 0,
    cause: 'impact',
    windup: 0,
  };
}

export function damageEnemy(g: Game, e: Enemy, amount: number, cause: DamageSource): void {
  if (e.dead || amount <= 0) return;
  // The second training dummy only counts a proper oil-and-spark.
  if (e.kind === 'dummy' && e.cd === 1 && !(cause === 'fire' && e.oil > 0)) {
    e.flash = 4;
    return;
  }
  e.hp -= amount;
  e.unshown += amount;
  if (amount > 0.5) e.flash = 5;
  e.cause = cause;
  e.aggro = true;
  if (e.hp <= 0) g.killEnemy(e);
}

/** A sprayed grain has struck a creature. */
export function grainHits(g: Game, e: Enemy, m: number, vx: number, vy: number): void {
  const power = g.stats.impact;
  const kind = e.kind;
  const push = kind === 'dummy' || kind === 'shroom' ? 0 : kind === 'slug' || kind === 'beetle' ? 0.008 : 0.018;
  e.vx += vx * push;
  e.vy += vy * push * 0.6;
  let dmg = 0;
  let cause: DamageSource = 'impact';
  switch (m) {
    case M.SAND:
      dmg = 1.18;
      if (e.frozen > 0) {
        dmg *= 2.6;
        cause = 'shatter';
      }
      break;
    case M.WATER:
      dmg = 0.42;
      e.wet = 90;
      if (e.burn > 0 && !ENEMY_DEFS[kind].fireproof) e.burn = 0;
      if (ENEMY_DEFS[kind].fireproof) {
        dmg = 2.7;
        cause = 'quench';
      }
      break;
    case M.OIL:
      dmg = 0.1;
      e.oil = 480;
      e.wet = 0;
      break;
    case M.LAVA:
      if (!ENEMY_DEFS[kind].fireproof) {
        dmg = 2.5;
        cause = 'lava';
        e.burn = Math.max(e.burn, 90);
      }
      break;
    case M.ACID:
      if (kind !== 'toad') {
        dmg = 1.9;
        cause = 'acid';
      } else dmg = 0.2;
      break;
    case M.GUNPOWDER:
      dmg = 0.3;
      e.powder = Math.min(60, e.powder + 1);
      if (e.burn > 0 && e.powder >= 14) {
        g.world.detonate(centerX(e), centerY(e), 9);
        e.powder = 0;
      }
      break;
    case M.SNOW:
      dmg = kind === 'imp' || kind === 'slug' ? 1.9 : kind === 'wisp' ? 0.1 : 0.55;
      if (kind !== 'wisp') e.chill += 1.1;
      if (kind === 'imp' || kind === 'slug') cause = 'quench';
      break;
    case M.CRYO:
      dmg = kind === 'imp' || kind === 'slug' ? 3.2 : kind === 'wisp' ? 0.1 : 0.7;
      if (kind !== 'wisp') e.chill += 3;
      if (kind === 'imp' || kind === 'slug') cause = 'quench';
      break;
    case M.FIRE:
      if (!ENEMY_DEFS[kind].fireproof) {
        dmg = 0.8;
        cause = 'fire';
        e.burn = Math.max(e.burn, e.oil > 0 ? 260 : 90);
      }
      break;
    default:
      dmg = 0.08;
  }
  damageEnemy(g, e, dmg * power, cause);
}

function environment(g: Game, e: Enemy): void {
  const s = soak(g.world, e);
  const fireproof = !!ENEMY_DEFS[e.kind].fireproof;
  if (!fireproof) {
    if (s.fire + s.burnoil > 0.035) {
      e.burn = Math.max(e.burn, e.oil > 0 || s.burnoil > 0 ? 240 : 80);
      if (e.frozen > 0) e.frozen = 0;
    }
    if (s.burnoil > 0.05) damageEnemy(g, e, 0.5 * g.stats.burnBonus, 'fire');
    if (s.lava > 0.04) {
      e.burn = Math.max(e.burn, 120);
      damageEnemy(g, e, 1.5, 'lava');
    }
  }
  if (s.acid > 0.07 && e.kind !== 'toad') damageEnemy(g, e, 0.75, 'acid');
  if (s.oil > 0.15) e.oil = Math.max(e.oil, 300);
  if (s.water > 0.18) {
    e.wet = 60;
    e.burn = 0;
    if (e.oil > 0) e.oil = Math.max(0, e.oil - 4);
    if (fireproof) damageEnemy(g, e, 2.1, 'quench');
  }
  if (s.cryo > 0.07 && e.kind !== 'wisp') {
    e.chill += 1.4;
    damageEnemy(g, e, 0.2, 'impact');
  }
  if (s.powder > 0.42 && e.kind !== 'beetle') {
    damageEnemy(g, e, 0.32, 'bury');
    e.vx *= 0.5;
    e.vy *= 0.5;
  }
}

function statuses(g: Game, e: Enemy): void {
  if (e.flash > 0) e.flash--;
  if (e.wet > 0) e.wet--;
  if (e.oil > 0 && e.burn <= 0) e.oil--;
  if (e.chill > 0) e.chill = Math.max(0, e.chill - 0.12);
  if (e.chill >= 34 && e.frozen <= 0) {
    e.frozen = 170;
    e.chill = 0;
    e.burn = 0;
    g.events.push({ t: 'text', x: centerX(e), y: e.y - 4, s: '冻结', c: '#a6f7ff' });
  }
  if (e.frozen > 0) e.frozen--;
  if (e.burn > 0) {
    e.burn--;
    const mult = (e.oil > 0 ? 2.5 : 1) * g.stats.burnBonus * (e.kind === 'wisp' ? 2.6 : 1);
    if (e.oil > 0 && e.t % 3 === 0) {
      const x = Math.floor(e.x + g.rng.next() * e.w);
      const y = Math.floor(e.y + g.rng.next() * 3) - 1;
      if (g.world.get(x, y) === M.EMPTY) g.world.set(x, y, M.FIRE, g.rng.int(8, 16));
    }
    if (e.burn <= 0) e.oil = 0;
    damageEnemy(g, e, 0.27 * mult, 'fire');
  }
}

/** Launch velocity that lands a lobbed shot near the target. */
export function lob(dx: number, dy: number, gravity: number): { vx: number; vy: number } {
  const t = Math.max(16, Math.min(46, Math.hypot(dx, dy) / 2.1));
  return { vx: dx / t, vy: dy / t - 0.5 * gravity * t };
}

function spit(g: Game, e: Enemy, m: number, n: number, dx: number, dy: number, spread: number): void {
  const gravity = KIND[m] === KIND_GAS ? 0 : 0.11;
  const v = lob(dx, dy, gravity);
  for (let i = 0; i < n; i++) {
    g.world.particles.add(
      centerX(e) + g.rng.range(-2, 2),
      e.y - 1 + g.rng.range(-1, 1),
      v.vx + g.rng.range(-spread, spread),
      v.vy + g.rng.range(-spread, spread),
      m,
      OWNER_ENEMY,
    );
  }
  g.events.push({ t: 'spit' });
}

function fly(g: Game, e: Enemy, tx: number, ty: number, accel: number, top: number): void {
  const dx = tx - centerX(e);
  const dy = ty - centerY(e);
  const d = Math.hypot(dx, dy) || 1;
  e.vx += (dx / d) * accel + g.rng.range(-0.025, 0.025);
  e.vy += (dy / d) * accel + g.rng.range(-0.025, 0.025);
  const v = Math.hypot(e.vx, e.vy);
  if (v > top) {
    e.vx *= 0.94;
    e.vy *= 0.94;
  }
}

function think(g: Game, e: Enemy): void {
  const p = g.player;
  const dx = centerX(p) - centerX(e);
  const dy = centerY(p) - centerY(e);
  const dist = Math.hypot(dx, dy);
  const alive = g.status === 'playing';
  if (!e.aggro && alive && dist < 112 && (e.t & 7) === 0) {
    e.aggro = lineOfSight(g.world, centerX(e), centerY(e), centerX(p), centerY(p)) || dist < 46;
  }
  const hunting = e.aggro && alive && dist < 190;
  if (hunting && Math.abs(dx) > 2) e.facing = dx > 0 ? 1 : -1;
  if (e.cd > 0 && hunting && e.kind !== 'dummy') e.cd--;
  e.windup = 0;

  switch (e.kind) {
    case 'slime': {
      if (e.onGround) {
        e.vx *= 0.62;
        if (!hunting && e.cd <= 0) e.cd = 90;
        if (hunting && e.cd < 16) e.windup = 16 - e.cd;
        if (e.cd <= 0 && hunting) {
          e.vy = -2.15 - g.rng.range(0, 0.35);
          e.vx = Math.sign(dx) * g.rng.range(0.7, 1.05);
          e.cd = g.rng.int(46, 72);
        } else if (!hunting && e.t % 120 === 0) {
          e.vy = -1.2;
          e.vx = g.rng.range(-0.6, 0.6);
        }
      }
      return;
    }
    case 'bat': {
      if (!hunting) {
        e.vx = e.vx * 0.9 + Math.sin(e.t * 0.03) * 0.03;
        e.vy = e.vy * 0.9 + Math.cos(e.t * 0.05) * 0.04;
        return;
      }
      const swoop = dist < 44;
      fly(g, e, centerX(p) + (swoop ? 0 : Math.sin(e.t * 0.045) * 26), centerY(p) + (swoop ? 0 : -18), swoop ? 0.085 : 0.055, swoop ? 1.35 : 0.85);
      return;
    }
    case 'imp': {
      if (!hunting) {
        e.vx *= 0.92;
        e.vy = e.vy * 0.9 + Math.cos(e.t * 0.06) * 0.03;
        return;
      }
      const side = dx > 0 ? -1 : 1;
      fly(g, e, centerX(p) + side * 46, centerY(p) - 20 + Math.sin(e.t * 0.05) * 10, 0.05, 0.85);
      if (e.cd < 28) e.windup = 28 - e.cd;
      if (e.cd <= 0) {
        if (lineOfSight(g.world, centerX(e), centerY(e), centerX(p), centerY(p))) spit(g, e, M.FIRE, 9, dx, dy, 0.18);
        e.cd = g.rng.int(110, 160);
      }
      if (e.t % 26 === 0) {
        const x = Math.floor(centerX(e));
        const y = Math.floor(e.y + e.h);
        if (g.world.get(x, y) === M.EMPTY) g.world.set(x, y, M.FIRE, 22);
      }
      return;
    }
    case 'wisp': {
      if (!hunting) {
        e.vx *= 0.92;
        e.vy = e.vy * 0.9 + Math.sin(e.t * 0.04) * 0.03;
        return;
      }
      const side = dx > 0 ? -1 : 1;
      fly(g, e, centerX(p) + side * 52, centerY(p) - 26, 0.045, 0.72);
      if (e.cd < 30) e.windup = 30 - e.cd;
      if (e.cd <= 0) {
        if (lineOfSight(g.world, centerX(e), centerY(e), centerX(p), centerY(p))) {
          spit(g, e, M.SNOW, 20, dx, dy, 0.3);
          if (g.rng.chance(0.35)) spit(g, e, M.CRYO, 7, dx, dy, 0.15);
        }
        e.cd = g.rng.int(105, 150);
      }
      return;
    }
    case 'beetle': {
      if (!hunting) {
        if (e.onGround) e.vx = e.t % 240 < 120 ? 0.22 : -0.22;
        return;
      }
      // cd counts down to a charge; negative t window is the dash itself.
      if (e.cd <= 0) {
        if (Math.abs(dx) < 52 && Math.abs(dy) < 14) e.cd = 150;
        else e.cd = 30;
      }
      if (e.cd > 126 && e.cd <= 150) {
        e.windup = 150 - e.cd;
        e.vx *= 0.6;
      } else if (e.cd > 98 && e.cd <= 126) {
        e.vx = e.facing * 1.9;
      } else if (e.onGround) {
        e.vx = e.facing * 0.55;
      }
      const stuck = e.onGround && Math.abs(e.vx) > 0.3 && blockedAt(g.world, e.x + e.facing * 1.5, e.y - 3, e.w, e.h, false);
      if (stuck && e.t % 5 === 0) {
        const fx = e.facing > 0 ? Math.floor(e.x + e.w) : Math.floor(e.x) - 3;
        let dug = false;
        for (let y = Math.floor(e.y) - 1; y < e.y + e.h; y++) {
          for (let x = fx; x < fx + 3; x++) {
            const m = g.world.get(x, y);
            if (m === M.DIRT || m === M.SAND || m === M.WOOD || m === M.SNOW) {
              g.world.set(x, y, M.EMPTY);
              dug = true;
            }
          }
        }
        if (!dug) e.vy = -2;
      }
      if (e.onGround && dy > 20 && Math.abs(dx) < 22 && e.t % 9 === 0) {
        for (let x = Math.floor(e.x); x < e.x + e.w; x++) {
          for (let y = Math.floor(e.y + e.h); y < e.y + e.h + 2; y++) {
            const m = g.world.get(x, y);
            if (m === M.DIRT || m === M.SAND || m === M.WOOD || m === M.SNOW) g.world.set(x, y, M.EMPTY);
          }
        }
      }
      return;
    }
    case 'shroom': {
      e.vx *= 0.5;
      if (!hunting || dist > 135) return;
      if (e.cd < 36) e.windup = 36 - e.cd;
      if (e.cd <= 0) {
        const v = lob(dx, dy - 4, 0.1);
        g.bombs.push({ x: centerX(e), y: e.y - 2, vx: v.vx, vy: v.vy, fuse: 96 });
        g.events.push({ t: 'spit' });
        e.cd = g.rng.int(150, 210);
      }
      return;
    }
    case 'toad': {
      if (e.onGround) e.vx *= 0.6;
      if (!hunting) return;
      if (e.cd < 30) e.windup = 30 - e.cd;
      if (e.cd <= 0) {
        if (dist < 120 && lineOfSight(g.world, centerX(e), e.y, centerX(p), centerY(p))) {
          spit(g, e, M.ACID, 20, dx, dy, 0.16);
        } else if (e.onGround) {
          e.vy = -2.5;
          e.vx = Math.sign(dx) * 1.1;
        }
        e.cd = g.rng.int(100, 150);
      } else if (e.onGround && e.cd === 55) {
        e.vy = -1.8;
        e.vx = Math.sign(dx) * 0.8;
      }
      return;
    }
    case 'slug': {
      if (e.onGround) e.vx = hunting ? e.facing * 0.26 : 0;
      if (e.t % 75 === 0) {
        const x = Math.floor(e.facing > 0 ? e.x - 1 : e.x + e.w);
        const y = Math.floor(e.y + e.h - 1);
        if (g.world.get(x, y) === M.EMPTY) g.world.set(x, y, M.LAVA);
      }
      if (!hunting) return;
      if (e.cd < 40) {
        e.windup = 40 - e.cd;
        e.vx *= 0.4;
      }
      if (e.cd <= 0) {
        if (dist < 115) spit(g, e, M.LAVA, 11, dx, dy, 0.2);
        e.cd = g.rng.int(160, 220);
      }
      return;
    }
    case 'dummy':
      e.vx *= 0.5;
      return;
  }
}

export function updateEnemy(g: Game, e: Enemy): void {
  e.t++;
  statuses(g, e);
  if (e.dead) return;
  environment(g, e);
  if (e.dead) return;
  const flying = FLYERS.has(e.kind);
  if (e.frozen > 0) {
    e.vx *= 0.85;
    e.vy = Math.min(3, e.vy + 0.13);
    moveBody(g.world, e, 1, false);
    return;
  }
  think(g, e);
  if (!flying) {
    const wetFeet = KIND[g.world.get(Math.floor(centerX(e)), Math.floor(centerY(e)))] === KIND_LIQUID;
    e.vy = Math.min(wetFeet ? 0.9 : 3, e.vy + (wetFeet ? 0.05 : 0.12));
    if (wetFeet && e.aggro && e.t % 20 === 0) e.vy = -1.1;
  }
  const wantX = e.vx;
  const wantY = e.vy;
  moveBody(g.world, e, flying ? 0 : 3, false);
  if (flying) {
    if (e.vx === 0 && wantX !== 0) e.vx = -wantX * 0.7;
    if (e.vy === 0 && wantY !== 0) e.vy = -wantY * 0.7;
  }

  const def = ENEMY_DEFS[e.kind];
  if (def.touch > 0 && e.frozen <= 0) {
    const p = g.player;
    if (overlaps(e, p.x + p.w / 2, p.y + p.h / 2, 3.2)) {
      if (g.hurtPlayer(def.touch, true)) {
        const s = Math.sign(centerX(p) - centerX(e)) || 1;
        p.vx = s * 1.8;
        p.vy = -1.5;
        e.vx = -s * 0.8;
      }
    }
  }
}
