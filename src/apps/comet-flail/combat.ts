/** Damage resolution: knockback, kills, boss armour and lantern detonation. */
import { addZone, boon, damageHero, diff, emit, hitsHero, isBoss, isTargetable, random, setState } from './core.ts';
import { TAU } from './mathx.ts';
import type { Enemy, RunState } from './types.ts';

export interface HitInfo {
  dmg: number;
  kx: number;
  ky: number;
  /** Struck directly by the star (as opposed to bowling, shards, explosions) */
  star?: boolean;
  /** A perfect or fully heated throw, or the star fall: cracks armour */
  heavy?: boolean;
  /** Secondary damage that should not feed combo or hitstop */
  quiet?: boolean;
}

const KILL_SCORE: Record<string, number> = {
  dummy: 10,
  imp: 100,
  lantern: 140,
  shield: 260,
  archer: 180,
  brute: 600,
  lion: 6000,
  hound: 12000,
};

export function gainEnergy(s: RunState, amount: number): void {
  s.hero.energy = Math.min(100, s.hero.energy + amount * (1 + 0.4 * boon(s, 'mars')));
}

export function damageEnemy(s: RunState, e: Enemy, hit: HitInfo): void {
  if (!isTargetable(e)) return;
  if (e.kind === 'hound' && e.state === 'roar') return;
  let dmg = hit.dmg;

  if (e.kind === 'lion') {
    if (e.armor > 0) {
      dmg *= 0.45;
      if (hit.heavy && e.crackCd <= 0) {
        e.armor -= 1;
        e.crackCd = 0.8;
        emit(s, { type: 'crack', x: e.x, y: e.y, left: e.armor });
        if (e.armor === 0) {
          setState(e, 'stunned', 2.8);
          e.attack = 'none';
          emit(s, { type: 'stun', x: e.x, y: e.y });
        }
      }
    }
  }
  if (isBoss(e.kind) && e.state === 'stunned') dmg *= 1.6;

  if (e.kind === 'lantern' && hit.star) {
    // A struck lantern is not killed: it becomes a live bomb flying where you sent it.
    if (e.state !== 'fuse' || e.stage === 0) {
      setState(e, 'fuse', 0.55);
      e.stage = 1;
      e.kx = hit.kx * 1.25;
      e.ky = hit.ky * 1.25;
      e.flash = 0.12;
      s.combo += 1;
      s.comboT = 3.2;
      emit(s, { type: 'hit', x: e.x, y: e.y, dmg, power: dmg, kind: e.kind, dx: hit.kx, dy: hit.ky });
    }
    return;
  }
  if (e.kind === 'lantern' && e.state === 'fuse') return;

  e.hp -= dmg;
  e.flash = 0.13;
  e.kx += hit.kx;
  e.ky += hit.ky;
  emit(s, { type: 'hit', x: e.x, y: e.y, dmg, power: dmg, kind: e.kind, dx: hit.kx, dy: hit.ky });

  if (!hit.quiet) {
    s.combo += 1;
    s.comboT = 3.2;
    s.bestCombo = Math.max(s.bestCombo, s.combo);
    gainEnergy(s, Math.min(2.4, dmg * 0.04));
    if (dmg >= 55) s.hitstop = Math.max(s.hitstop, 0.075);
    else if (dmg >= 26) s.hitstop = Math.max(s.hitstop, 0.038);
  }

  const knock = Math.hypot(hit.kx, hit.ky);
  if (!isBoss(e.kind) && (e.state === 'windup' || e.state === 'act')) {
    const interrupts = e.kind === 'brute' ? dmg >= 60 : knock > 200;
    if (interrupts) setState(e, 'recover', 0.55);
  }

  if (e.hp <= 0) killEnemy(s, e, hit);
}

export function killEnemy(s: RunState, e: Enemy, hit: { kx: number; ky: number }): void {
  e.hp = 0;
  s.kills += 1;
  s.score += Math.round(KILL_SCORE[e.kind] * (1 + Math.min(s.combo, 60) / 30));
  emit(s, { type: 'kill', x: e.x, y: e.y, kind: e.kind, combo: s.combo, dx: hit.kx, dy: hit.ky });

  if (isBoss(e.kind)) {
    setState(e, 'dying', 3.1);
    e.z = 0;
    e.kx = 0;
    e.ky = 0;
    s.bolts.length = 0;
    s.queue.length = 0;
    s.hitstop = Math.max(s.hitstop, 0.2);
    s.devoured = false;
    for (const other of s.enemies) {
      if (other !== e && other.hp > 0) {
        other.hp = 0;
        pushHusk(s, other, (other.x - e.x) * 3, (other.y - e.y) * 3);
        emit(s, { type: 'kill', x: other.x, y: other.y, kind: other.kind, combo: s.combo, dx: 0, dy: 0 });
      }
    }
    emit(s, { type: 'bossDown', x: e.x, y: e.y, kind: e.kind });
    return;
  }

  pushHusk(s, e, hit.kx, hit.ky);
  if (s.training) return;

  for (let i = 0; i < 2; i += 1) {
    const a = random(s) * TAU;
    s.motes.push({ kind: 'energy', x: e.x, y: e.y, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, t: 0, value: 2.2 });
  }
  if ((e.kind === 'brute' || e.kind === 'shield') && random(s) < 0.5) {
    s.motes.push({ kind: 'heal', x: e.x, y: e.y, vx: 0, vy: -90, t: 0, value: 9 });
  }
  const shards = boon(s, 'shard');
  for (let i = 0; i < shards * 2; i += 1) {
    const a = random(s) * TAU;
    s.shards.push({ x: e.x, y: e.y, vx: Math.cos(a) * 340, vy: Math.sin(a) * 340, t: 0 });
  }
  const dew = boon(s, 'moondew');
  if (dew > 0 && s.kills % 10 === 0 && s.hero.hp < s.hero.maxHp) {
    s.hero.hp = Math.min(s.hero.maxHp, s.hero.hp + 7 * dew);
    emit(s, { type: 'heal', x: s.hero.x, y: s.hero.y });
  }
}

function pushHusk(s: RunState, e: Enemy, kx: number, ky: number): void {
  const knock = Math.hypot(kx, ky);
  s.husks.push({
    kind: e.kind,
    x: e.x,
    y: e.y,
    z: 4,
    vx: e.kx * 0.5 + kx * 0.85,
    vy: e.ky * 0.5 + ky * 0.85,
    vz: 180 + Math.min(260, knock * 0.3),
    rot: 0,
    spin: (random(s) - 0.5) * 6 + (kx >= 0 ? 7 : -7),
    t: 0,
    face: e.face,
    r: e.r,
    hit: [e.id],
  });
}

export function explodeLantern(s: RunState, e: Enemy): void {
  if (e.hp <= 0) return;
  const radius = 112;
  const launched = e.stage === 1;
  e.hp = 0;
  s.kills += 1;
  s.score += Math.round(KILL_SCORE.lantern * (1 + Math.min(s.combo, 60) / 30));
  emit(s, { type: 'explode', x: e.x, y: e.y, r: radius });
  emit(s, { type: 'kill', x: e.x, y: e.y, kind: 'lantern', combo: s.combo, dx: 0, dy: 0 });
  addZone(s, { kind: 'nova', x: e.x, y: e.y, maxR: radius, life: 0.4, friendly: true, done: true });
  s.hitstop = Math.max(s.hitstop, 0.05);
  // A lantern you launched is your weapon; one that lit itself next to you is not.
  if (!launched && hitsHero(s, e.x, e.y, radius * 0.85)) damageHero(s, 18);
  for (const other of s.enemies) {
    if (other === e || !isTargetable(other)) continue;
    const dx = other.x - e.x;
    const dy = other.y - e.y;
    const d = Math.hypot(dx, dy);
    if (d > radius + other.r) continue;
    const n = d || 1;
    const force = 720 / Math.max(1, other.mass * 0.7);
    damageEnemy(s, other, {
      dmg: launched ? 62 : 34,
      kx: (dx / n) * force,
      ky: (dy / n) * force,
      heavy: launched,
    });
  }
  if (!s.training && launched) gainEnergy(s, 3);
}

/** Heal between encounters, scaled by difficulty */
export function restHeal(s: RunState): void {
  const amount = Math.round(s.hero.maxHp * diff(s).heal);
  s.hero.hp = Math.min(s.hero.maxHp, s.hero.hp + amount);
}

export function nearestEnemy(s: RunState, x: number, y: number, maxD = Infinity, skip?: Set<number>): Enemy | null {
  let best: Enemy | null = null;
  let bestD = maxD;
  for (const e of s.enemies) {
    if (!isTargetable(e) || skip?.has(e.id)) continue;
    const d = Math.hypot(e.x - x, e.y - y) - e.r;
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}
