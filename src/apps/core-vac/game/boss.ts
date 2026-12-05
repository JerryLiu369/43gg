/** 地心大胃王: a burrowing worm that eats the arena, and can be force-fed. */
import { M, isLoose } from '../sim/materials.ts';
import { OWNER_ENEMY, OWNER_PLAYER } from '../sim/particles.ts';
import type { Game } from './engine.ts';
import { ARENA_TAP_BOTTOM } from './levelgen.ts';
import { centerX, centerY } from './physics.ts';

export type BossState = 'intro' | 'roam' | 'telegraph' | 'charge' | 'vomit' | 'inhale' | 'stunned' | 'dying';

export interface Segment {
  x: number;
  y: number;
  r: number;
}

export interface Boss {
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number;
  segments: Segment[];
  hp: number;
  maxHp: number;
  state: BossState;
  t: number;
  move: number;
  mouth: number;
  /** Gunpowder and water swallowed during the current gulp. */
  powder: number;
  water: number;
  /** How much of that water the janitor served personally. */
  served: number;
  oil: number;
  burn: number;
  flash: number;
  phase: 1 | 2;
  orbit: number;
  tx: number;
  ty: number;
  charges: number;
  unshown: number;
  dead: boolean;
}

export const BOSS_HP = 3500;
export const POWDER_NEEDED = 30;
export const WATER_NEEDED = 55;
const HEAD_R = 12;
const SPACING = 8;
const ATTACKS: ReadonlyArray<'charge' | 'vomit' | 'inhale'> = ['charge', 'inhale', 'vomit', 'charge', 'inhale', 'vomit'];

export function makeBoss(x: number, y: number, hpMult: number): Boss {
  const segments: Segment[] = [];
  for (let i = 0; i < 13; i++) segments.push({ x: x + (i + 1) * SPACING * 0.7, y: y + i * 1.2, r: 10 - i * 0.42 });
  const hp = Math.round(BOSS_HP * hpMult);
  return {
    x,
    y,
    vx: 0,
    vy: -1,
    heading: -Math.PI / 2,
    segments,
    hp,
    maxHp: hp,
    state: 'intro',
    t: 0,
    move: 0,
    mouth: 0,
    powder: 0,
    water: 0,
    served: 0,
    oil: 0,
    burn: 0,
    flash: 0,
    phase: 1,
    orbit: 0,
    tx: x,
    ty: y,
    charges: 0,
    unshown: 0,
    dead: false,
  };
}

export const HEAD_RADIUS = HEAD_R;

/** -1 for a miss, 0 for the head, n for the nth body segment. */
export function bossPartAt(b: Boss, x: number, y: number): number {
  if (b.dead) return -1;
  if ((x - b.x) ** 2 + (y - b.y) ** 2 <= (HEAD_R + 0.5) ** 2) return 0;
  for (let i = 0; i < b.segments.length; i++) {
    const s = b.segments[i]!;
    if ((x - s.x) ** 2 + (y - s.y) ** 2 <= (s.r + 0.5) ** 2) return i + 1;
  }
  return -1;
}

export function damageBoss(g: Game, amount: number): void {
  const b = g.boss;
  if (!b || b.dead || b.state === 'dying' || b.state === 'intro' || amount <= 0) return;
  const dealt = amount * (b.state === 'stunned' ? 1.8 : 1);
  b.hp -= dealt;
  b.unshown += dealt;
  if (amount > 0.4) b.flash = 4;
  if (b.hp <= 0) {
    b.hp = 0;
    enter(g, b, 'dying');
    g.events.push({ t: 'boss', s: 'die' });
    return;
  }
  if (b.phase === 1 && b.hp < b.maxHp * 0.5) {
    b.phase = 2;
    g.events.push({ t: 'boss', s: 'phase' });
    g.events.push({ t: 'shake', k: 8 });
    g.events.push({ t: 'text', x: b.x, y: b.y - 20, s: '它饿急了！', c: '#ff7ab0', big: true });
    g.spawnEnemy('imp', Math.max(20, b.x - 30), 60);
    g.spawnEnemy('imp', Math.min(g.world.w - 30, b.x + 30), 60);
  }
}

function enter(g: Game, b: Boss, state: BossState): void {
  b.state = state;
  b.t = 0;
  if (state === 'inhale') {
    b.powder = 0;
    b.water = 0;
    b.served = 0;
    g.events.push({ t: 'boss', s: 'inhale' });
    g.events.push({ t: 'text', x: b.x, y: b.y - 22, s: '张嘴了！喂火药再点火，或灌清水', c: '#ffe58a', big: true });
  }
  if (state === 'vomit') g.events.push({ t: 'boss', s: 'vomit' });
  if (state === 'telegraph') g.events.push({ t: 'boss', s: 'charge' });
}

function stun(g: Game, b: Boss, ticks: number): void {
  b.state = 'stunned';
  b.t = -ticks;
  b.powder = 0;
  b.water = 0;
  g.events.push({ t: 'boss', s: 'stun' });
}

function gutBoom(g: Game, b: Boss): void {
  g.events.push({ t: 'boss', s: 'gutboom' });
  g.events.push({ t: 'shake', k: 14 });
  g.events.push({ t: 'boom', x: b.x, y: b.y, r: 22 });
  g.events.push({ t: 'text', x: b.x, y: b.y - 24, s: '内爆！', c: '#fff1a8', big: true });
  g.discover('gutboom', b.x, b.y);
  const dmg = b.maxHp * 0.2 * g.stats.blastDealt ** 0.4;
  stun(g, b, 230);
  damageBoss(g, dmg / 1.8);
}

/** The mouth is open and this swallowed matter counts. */
function swallow(g: Game, b: Boss, m: number, own: boolean): void {
  if (own && (m === M.WATER || m === M.SNOW || m === M.CRYO)) b.served += 1;
  if (m === M.GUNPOWDER) b.powder += 1;
  else if (m === M.OIL || m === M.GAS) b.powder += 0.4;
  else if (m === M.WATER) b.water += 1;
  else if (m === M.SNOW) b.water += 1.2;
  else if (m === M.CRYO) b.water += 2.4;
  else if (m === M.FIRE || m === M.BURNOIL || m === M.EMBER) {
    if (b.powder >= POWDER_NEEDED) gutBoom(g, b);
    return;
  }
  if (b.state === 'inhale' && b.water >= WATER_NEEDED) {
    g.events.push({ t: 'text', x: b.x, y: b.y - 24, s: '淬火！它噎住了', c: '#8fd8ff', big: true });
    if (b.served >= 10) g.discover('petrify', b.x, b.y);
    stun(g, b, 200);
    damageBoss(g, b.maxHp * 0.045 / 1.8);
  }
}

function inMouthCone(b: Boss, x: number, y: number, reach: number): boolean {
  const ex = x - b.x;
  const ey = y - b.y;
  const d = Math.hypot(ex, ey);
  if (d > reach) return false;
  if (d < HEAD_R + 2) return true;
  return (ex * Math.cos(b.heading) + ey * Math.sin(b.heading)) / d > 0.78;
}

export function sparkHitsBoss(g: Game, x: number, y: number): boolean {
  const b = g.boss;
  if (!b || b.dead || b.state === 'dying') return false;
  if (b.state === 'inhale' && inMouthCone(b, x, y, HEAD_R + 16)) {
    if (b.powder >= POWDER_NEEDED) {
      gutBoom(g, b);
      return true;
    }
  }
  if (bossPartAt(b, x, y) < 0) return false;
  if (b.oil > 0) b.burn = 300;
  damageBoss(g, 4);
  return true;
}

export function grainHitsBoss(g: Game, x: number, y: number, m: number): boolean {
  const b = g.boss;
  if (!b || b.dead || b.state === 'dying') return false;
  if (b.state === 'inhale' && inMouthCone(b, x, y, HEAD_R + 5)) {
    swallow(g, b, m, true);
    return true;
  }
  const part = bossPartAt(b, x, y);
  if (part < 0) return false;
  let dmg = 0;
  switch (m) {
    case M.SAND:
      dmg = 0.8;
      break;
    case M.WATER:
      dmg = 2.2;
      b.burn = 0;
      break;
    case M.CRYO:
      dmg = 3;
      break;
    case M.SNOW:
      dmg = 1.6;
      break;
    case M.ACID:
      dmg = 1.8;
      break;
    case M.OIL:
      dmg = 0.1;
      b.oil = 420;
      break;
    case M.GUNPOWDER:
      dmg = 0.5;
      break;
    case M.FIRE:
      if (b.oil > 0) b.burn = 260;
      break;
    case M.LAVA:
      dmg = 0;
      break;
    default:
      dmg = 0.1;
  }
  damageBoss(g, dmg * g.stats.impact * (part === 0 ? 1.35 : 1));
  return true;
}

export function blastHitsBoss(g: Game, x: number, y: number, r: number): void {
  const b = g.boss;
  if (!b || b.dead || b.state === 'dying') return;
  if (b.state === 'inhale' && inMouthCone(b, x, y, HEAD_R + r + 6) && b.powder >= POWDER_NEEDED) {
    gutBoom(g, b);
    return;
  }
  let best = Math.hypot(x - b.x, y - b.y) - HEAD_R;
  for (const s of b.segments) best = Math.min(best, Math.hypot(x - s.x, y - s.y) - s.r);
  if (best > r + 3) return;
  damageBoss(g, 70 * g.stats.blastDealt * Math.max(0.25, 1 - Math.max(0, best) / (r + 3)));
}

function steer(b: Boss, tx: number, ty: number, turn: number, speed: number): void {
  const want = Math.atan2(ty - b.y, tx - b.x);
  let d = want - b.heading;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  b.heading += Math.max(-turn, Math.min(turn, d));
  b.vx = Math.cos(b.heading) * speed;
  b.vy = Math.sin(b.heading) * speed;
}

function chew(g: Game, b: Boss): void {
  const w = g.world;
  const r = HEAD_R - 3;
  const crunch = b.state === 'charge' || b.phase === 2;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      const x = Math.floor(b.x) + dx;
      const y = Math.floor(b.y) + dy;
      // The overhead taps are the janitor's to open, not the worm's.
      if (y < ARENA_TAP_BOTTOM) continue;
      const m = w.get(x, y);
      if (m === M.DIRT || m === M.WOOD || m === M.ICE || m === M.CRYSTAL || (crunch && (m === M.STONE || m === M.GLASS))) {
        w.set(x, y, M.EMPTY);
        if (g.rng.chance(0.03)) w.particles.add(x, y, g.rng.range(-1.5, 1.5), g.rng.range(-2, 0), M.SAND, 0);
      }
    }
  }
}

function follow(b: Boss): void {
  let px = b.x;
  let py = b.y;
  for (const s of b.segments) {
    const ex = s.x - px;
    const ey = s.y - py;
    const d = Math.hypot(ex, ey) || 1;
    if (d > SPACING) {
      s.x = px + (ex / d) * SPACING;
      s.y = py + (ey / d) * SPACING;
    }
    px = s.x;
    py = s.y;
  }
}

export function updateBoss(g: Game): void {
  const b = g.boss;
  if (!b || b.dead) return;
  const p = g.player;
  const w = g.world;
  const px = centerX(p);
  const py = centerY(p);
  const dist = Math.hypot(px - b.x, py - b.y);
  const fast = b.phase === 2;
  b.t++;
  if (b.flash > 0) b.flash--;
  if (b.oil > 0 && b.burn <= 0) b.oil--;
  if (b.burn > 0) {
    b.burn--;
    damageBoss(g, 0.65 * g.stats.burnBonus);
    if (b.burn <= 0) b.oil = 0;
    if (b.t % 4 === 0) {
      const s = b.segments[g.rng.int(0, b.segments.length - 1)]!;
      const x = Math.floor(s.x);
      const y = Math.floor(s.y - s.r - 1);
      if (w.get(x, y) === M.EMPTY) w.set(x, y, M.FIRE, 14);
    }
  }

  switch (b.state) {
    case 'intro': {
      steer(b, w.w / 2, 80, 0.045, 1.15);
      b.mouth = b.t > 60 && b.t < 120 ? 1 : 0.1;
      if (b.t === 62) {
        g.events.push({ t: 'boss', s: 'roar' });
        g.events.push({ t: 'shake', k: 9 });
      }
      if (b.t > 140) enter(g, b, 'roam');
      break;
    }
    case 'roam': {
      b.orbit += fast ? 0.028 : 0.021;
      steer(b, px + Math.cos(b.orbit) * 98, py - 26 + Math.sin(b.orbit * 1.6) * 52, 0.055, fast ? 1.55 : 1.12);
      b.mouth += (0.15 - b.mouth) * 0.1;
      if (b.t > (fast ? 130 : 185)) {
        const next = ATTACKS[b.move++ % ATTACKS.length]!;
        if (next === 'charge') {
          b.charges = fast ? 2 : 1;
          enter(g, b, 'telegraph');
        } else enter(g, b, next);
      }
      break;
    }
    case 'telegraph': {
      if (b.t < 36) {
        b.tx = px;
        b.ty = py;
      }
      steer(b, b.tx, b.ty, 0.09, b.t < 36 ? 0.35 : 0.1);
      b.mouth += (0.6 - b.mouth) * 0.15;
      if (b.t > 50) {
        b.heading = Math.atan2(b.ty - b.y, b.tx - b.x);
        b.state = 'charge';
        b.t = 0;
      }
      break;
    }
    case 'charge': {
      const speed = fast ? 3.35 : 2.8;
      b.vx = Math.cos(b.heading) * speed;
      b.vy = Math.sin(b.heading) * speed;
      b.mouth += (0.9 - b.mouth) * 0.2;
      const past = (b.tx - b.x) * b.vx + (b.ty - b.y) * b.vy < 0;
      if (b.t > 70 || (past && b.t > 22)) {
        if (--b.charges > 0) enter(g, b, 'telegraph');
        else enter(g, b, 'roam');
      }
      break;
    }
    case 'vomit': {
      steer(b, px, py - 6, 0.07, dist > 120 ? 0.9 : 0.22);
      b.mouth += (1 - b.mouth) * 0.12;
      if (b.t > 40 && b.t < 115) {
        const mx = b.x + Math.cos(b.heading) * HEAD_R;
        const my = b.y + Math.sin(b.heading) * HEAD_R;
        const t = Math.max(20, Math.min(46, dist / 2.2));
        for (let i = 0; i < (fast ? 2 : 1) + (b.t % 2); i++) {
          w.particles.add(mx, my, (px - mx) / t + g.rng.range(-0.5, 0.5), (py - my) / t - 0.055 * t + g.rng.range(-0.5, 0.3), fast && i === 2 ? M.FIRE : M.LAVA, OWNER_ENEMY);
        }
      }
      if (b.t > 135) enter(g, b, 'roam');
      break;
    }
    case 'inhale': {
      const side = px < w.w / 2 ? 1 : -1;
      const ax = Math.max(40, Math.min(w.w - 40, px + side * 66));
      const ay = Math.max(46, Math.min(w.h - 60, py - 8));
      if (b.t < 45) {
        steer(b, ax, ay, 0.1, 1.5);
        b.mouth += (0.5 - b.mouth) * 0.1;
        break;
      }
      steer(b, px, py, 0.026, 0.14);
      b.mouth += (1.35 - b.mouth) * 0.1;
      const reach = 92;
      if (inMouthCone(b, px, py, reach)) {
        const ex = b.x - px;
        const ey = b.y - py;
        const d = Math.hypot(ex, ey) || 1;
        p.vx += (ex / d) * 0.085;
        p.vy += (ey / d) * 0.06;
      }
      // Loose matter in front of the maw gets dragged in.
      for (let n = 0; n < 130; n++) {
        const a = b.heading + g.rng.range(-0.55, 0.55);
        const d = g.rng.range(HEAD_R - 4, 62);
        const x = Math.floor(b.x + Math.cos(a) * d);
        const y = Math.floor(b.y + Math.sin(a) * d);
        const m = w.get(x, y);
        if (!isLoose(m) || m === M.LAVA || m === M.SMOKE || m === M.STEAM) continue;
        if (d < HEAD_R + 8) {
          w.set(x, y, M.EMPTY);
          swallow(g, b, m, false);
        } else {
          w.set(x, y, M.EMPTY);
          w.particles.add(x + 0.5, y + 0.5, ((b.x - x) / d) * 2.2, ((b.y - y) / d) * 2.2 - 0.5, m, 0);
        }
        if (b.state !== 'inhale') break;
      }
      const parts = w.particles;
      for (let i = parts.count - 1; i >= 0 && b.state === 'inhale'; i--) {
        const x = parts.x[i]!;
        const y = parts.y[i]!;
        if (!inMouthCone(b, x, y, 70)) continue;
        const d = Math.hypot(b.x - x, b.y - y) || 1;
        if (d < HEAD_R + 3) {
          const m = parts.m[i]!;
          const own = parts.owner[i] === OWNER_PLAYER;
          parts.remove(i);
          swallow(g, b, m, own);
          continue;
        }
        const pull = parts.owner[i] === OWNER_PLAYER ? 0.55 : 0.35;
        parts.vx[i] = parts.vx[i]! * 0.9 + ((b.x - x) / d) * pull;
        parts.vy[i] = parts.vy[i]! * 0.9 + ((b.y - y) / d) * pull - 0.08;
      }
      if (b.state === 'inhale' && b.t > 255) enter(g, b, 'roam');
      break;
    }
    case 'stunned': {
      b.vx *= 0.92;
      b.vy = b.vy * 0.92 + (b.y < w.h - 52 ? 0.05 : -0.03);
      b.mouth += (0.55 - b.mouth) * 0.05;
      if (b.t >= 0) enter(g, b, 'roam');
      break;
    }
    case 'dying': {
      b.vx = Math.sin(b.t * 0.4) * 0.5;
      b.vy = 0.25;
      b.mouth = 1;
      if (b.t % 9 === 0) {
        const s = b.segments.pop();
        const at = s ?? { x: b.x, y: b.y, r: HEAD_R };
        g.events.push({ t: 'boom', x: at.x, y: at.y, r: at.r + 4 });
        g.events.push({ t: 'shake', k: 6 });
        g.dropGold(at.x, at.y, 36);
        if (!s) {
          b.dead = true;
          g.dropGold(b.x, b.y, 160);
          g.events.push({ t: 'boom', x: b.x, y: b.y, r: 34 });
          g.events.push({ t: 'shake', k: 18 });
          g.bossDown();
        }
      }
      break;
    }
  }

  b.x += b.vx;
  b.y += b.vy;
  const lo = HEAD_R + 8;
  if (b.x < lo || b.x > w.w - lo) {
    b.x = Math.max(lo, Math.min(w.w - lo, b.x));
    b.heading = Math.PI - b.heading;
    if (b.state === 'charge') enter(g, b, 'roam');
  }
  if (b.y < lo + 8 || b.y > w.h - lo) {
    b.y = Math.max(lo + 8, Math.min(w.h - lo, b.y));
    b.heading = -b.heading;
    if (b.state === 'charge') enter(g, b, 'roam');
  }
  chew(g, b);
  follow(b);

  if (b.state === 'dying' || b.state === 'intro' || b.state === 'stunned') return;
  const part = bossPartAt(b, px, py);
  if (part >= 0) {
    const from = part === 0 ? b : b.segments[part - 1]!;
    // The telegraphed charge is the blow to fear; brushing past it the rest of the time stings less.
    const charging = b.state === 'charge';
    if (g.hurtPlayer(part === 0 ? (charging ? 22 : 11) : charging ? 9 : 6, true)) {
      const ex = px - from.x;
      const ey = py - from.y;
      const d = Math.hypot(ex, ey) || 1;
      p.vx = (ex / d) * 2.6;
      p.vy = (ey / d) * 2.2 - 0.8;
      if (b.state === 'inhale') enter(g, b, 'roam');
    }
  }
}
