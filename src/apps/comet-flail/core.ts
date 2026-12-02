/** Shared simulation primitives used by the engine, enemy AI and bosses. */
import { ARENA_R, DIFFICULTY_DEFS, ENEMY_DEFS, HERO_R } from './content.ts';
import { TAU, clamp } from './mathx.ts';
import type { BoonId, Bolt, Enemy, EnemyKind, EnemyState, GameEvent, RunState, Zone } from './types.ts';

export function random(s: RunState): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function boon(s: RunState, id: BoonId): number {
  return s.boons[id] ?? 0;
}

export function diff(s: RunState) {
  return DIFFICULTY_DEFS[s.difficulty];
}

export function emit(s: RunState, event: GameEvent): void {
  s.events.push(event);
}

export function isBoss(kind: EnemyKind): boolean {
  return kind === 'lion' || kind === 'hound';
}

/** Enemies that can currently be struck */
export function isTargetable(e: Enemy): boolean {
  return e.hp > 0 && e.state !== 'spawn' && e.state !== 'dying' && e.state !== 'leap';
}

export function setState(e: Enemy, state: EnemyState, dur = 0): void {
  e.state = state;
  e.t = 0;
  e.dur = dur;
  e.hitHero = false;
}

export function spawnEnemy(s: RunState, kind: EnemyKind, x: number, y: number, spawnTime = 0.8): Enemy {
  const def = ENEMY_DEFS[kind];
  const hp = Math.round(def.hp * (kind === 'dummy' ? 1 : diff(s).enemyHp));
  const e: Enemy = {
    id: s.nextId++,
    kind,
    x,
    y,
    z: 0,
    vx: 0,
    vy: 0,
    kx: 0,
    ky: 0,
    hp,
    maxHp: hp,
    r: def.r,
    mass: def.mass,
    state: 'spawn',
    t: 0,
    dur: spawnTime,
    face: Math.atan2(s.hero.y - y, s.hero.x - x),
    aimX: s.hero.x,
    aimY: s.hero.y,
    fromX: x,
    fromY: y,
    cd: 0.6 + random(s) * 1.2,
    starCd: 0,
    twinCd: 0,
    chainCd: 0,
    bowlCd: 0,
    flash: 0,
    walk: random(s) * TAU,
    seed: random(s),
    attack: 'none',
    armor: kind === 'lion' ? 3 : 0,
    crackCd: 0,
    stage: kind === 'hound' ? 1 : 0,
    count: 0,
    hitHero: false,
    orbHits: 0,
  };
  s.enemies.push(e);
  emit(s, { type: 'spawn', x, y, kind });
  return e;
}

/** A spawn point on the terrace, kept away from the hero */
export function pickSpawnPoint(s: RunState): { x: number; y: number } {
  let best = { x: 0, y: -ARENA_R * 0.7 };
  let bestScore = -1;
  for (let i = 0; i < 6; i += 1) {
    const a = random(s) * TAU;
    const r = ARENA_R * (0.55 + random(s) * 0.36);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    const d = Math.hypot(x - s.hero.x, y - s.hero.y);
    const score = Math.min(d, 420) + random(s) * 60;
    if (score > bestScore) {
      bestScore = score;
      best = { x, y };
    }
  }
  return best;
}

export function clampToArena(o: { x: number; y: number }, margin: number): boolean {
  const d = Math.hypot(o.x, o.y);
  const limit = ARENA_R - margin;
  if (d <= limit) return false;
  o.x *= limit / d;
  o.y *= limit / d;
  return true;
}

export function damageHero(s: RunState, raw: number): boolean {
  const h = s.hero;
  if (s.training || h.invuln > 0 || h.hp <= 0) return false;
  if (s.phase !== 'fight' && s.phase !== 'banner') return false;
  if (h.shield > 0) {
    h.shield -= 1;
    h.invuln = 0.7;
    emit(s, { type: 'shieldBreak', x: h.x, y: h.y });
    return false;
  }
  const dmg = Math.max(1, Math.round(raw * diff(s).damageTaken));
  h.hp = Math.max(0, h.hp - dmg);
  h.invuln = 0.75;
  h.hurtAnim = 0.35;
  s.combo = 0;
  s.damageTaken += dmg;
  s.hitstop = Math.max(s.hitstop, 0.06);
  emit(s, { type: 'hurt', x: h.x, y: h.y, dmg });
  if (h.hp <= 0) {
    s.phase = 'defeat';
    s.phaseT = 0;
    emit(s, { type: 'defeat' });
  }
  return true;
}

export function heroDistance(s: RunState, x: number, y: number): number {
  return Math.hypot(s.hero.x - x, s.hero.y - y);
}

export function hitsHero(s: RunState, x: number, y: number, radius: number): boolean {
  return heroDistance(s, x, y) < radius + HERO_R;
}

export function addZone(s: RunState, zone: Partial<Zone> & Pick<Zone, 'kind' | 'x' | 'y'>): void {
  s.zones.push({
    r: 0,
    speed: 0,
    maxR: 0,
    t: 0,
    life: 1,
    dmg: 0,
    friendly: false,
    done: false,
    hit: [],
    ...zone,
  });
}

export function fireBolt(
  s: RunState,
  kind: Bolt['kind'],
  x: number,
  y: number,
  angle: number,
  speed: number,
  dmg: number,
): void {
  s.bolts.push({
    id: s.nextId++,
    kind,
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    r: kind === 'orb' ? 15 : 7,
    dmg,
    friendly: false,
    life: kind === 'orb' ? 4.2 : 2.2,
  });
  emit(s, { type: 'shoot', x, y });
}

export function turnToward(current: number, target: number, maxStep: number): number {
  let d = (target - current) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return current + clamp(d, -maxStep, maxStep);
}
