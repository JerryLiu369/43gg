/** The two guardians of the campaign: the stone lion and the moon-eating hound. */
import { ARENA_R, ENEMY_DEFS, HERO_R } from './content.ts';
import { addZone, clampToArena, damageHero, diff, emit, fireBolt, heroDistance, hitsHero, pickSpawnPoint, random, setState, spawnEnemy, turnToward } from './core.ts';
import { clamp, damp, easeInOut, lerp } from './mathx.ts';
import type { BossAttack, Enemy, RunState } from './types.ts';

function brake(e: Enemy, dt: number): void {
  e.vx *= 1 - damp(11, dt);
  e.vy *= 1 - damp(11, dt);
}

function walk(e: Enemy, angle: number, speed: number, dt: number): void {
  e.vx += (Math.cos(angle) * speed - e.vx) * damp(5, dt);
  e.vy += (Math.sin(angle) * speed - e.vy) * damp(5, dt);
}

function begin(s: RunState, e: Enemy, attack: BossAttack, windup: number): void {
  setState(e, 'windup', windup * diff(s).telegraph);
  e.attack = attack;
  e.aimX = s.hero.x;
  e.aimY = s.hero.y;
}

function rest(s: RunState, e: Enemy, dur: number, cd: number): void {
  setState(e, 'recover', dur);
  e.attack = 'none';
  e.cd = cd * (0.8 + random(s) * 0.4);
}

function summon(s: RunState, kinds: Array<'imp' | 'lantern'>): void {
  const alive = s.enemies.length - 1;
  const room = Math.max(0, 7 - alive);
  for (const kind of kinds.slice(0, room)) {
    const p = pickSpawnPoint(s);
    spawnEnemy(s, kind, p.x, p.y, 0.9);
  }
}

function chargeStep(s: RunState, e: Enemy, speed: number, dmg: number): boolean {
  e.vx = Math.cos(e.face) * speed;
  e.vy = Math.sin(e.face) * speed;
  if (!e.hitHero && hitsHero(s, e.x, e.y, e.r * 0.85)) {
    e.hitHero = true;
    if (damageHero(s, dmg)) {
      s.hero.x += Math.cos(e.face + Math.PI / 2) * 40;
      s.hero.y += Math.sin(e.face + Math.PI / 2) * 40;
      clampToArena(s.hero, HERO_R);
    }
  }
  const nextD = Math.hypot(e.x + e.vx / 60, e.y + e.vy / 60);
  return nextD >= ARENA_R - e.r - 2 && Math.cos(e.face) * e.x + Math.sin(e.face) * e.y > 0;
}

function updateLion(s: RunState, e: Enemy, dt: number): void {
  const h = s.hero;
  const toHero = Math.atan2(h.y - e.y, h.x - e.x);
  const d = heroDistance(s, e.x, e.y);
  const enraged = e.hp < e.maxHp * 0.45;
  const haste = enraged ? 0.82 : 1;

  switch (e.state) {
    case 'move':
      e.face = turnToward(e.face, toHero, 2.6 * dt);
      walk(e, toHero, d > 130 ? ENEMY_DEFS.lion.speed * (enraged ? 1.3 : 1) : 0, dt);
      if (e.cd <= 0 && s.phase === 'fight') {
        e.count += 1;
        if (e.count % 4 === 0) {
          setState(e, 'roar', 1.2);
          e.attack = 'summon';
          emit(s, { type: 'roar', x: e.x, y: e.y, kind: e.kind, stage: 1 });
        } else if (d > 230 || e.count % 4 === 1) begin(s, e, 'charge', 1.0 * haste);
        else begin(s, e, 'stomp', 0.85 * haste);
      }
      break;
    case 'windup':
      brake(e, dt);
      if (e.attack === 'charge') {
        if (e.dur - e.t > 0.34) {
          e.aimX = h.x;
          e.aimY = h.y;
        }
        e.face = turnToward(e.face, Math.atan2(e.aimY - e.y, e.aimX - e.x), 7 * dt);
      }
      if (e.t >= e.dur) {
        if (e.attack === 'charge') {
          e.face = Math.atan2(e.aimY - e.y, e.aimX - e.x);
          setState(e, 'act', 1.35);
        } else {
          setState(e, 'act', enraged ? 0.55 : 0.2);
          stompRing(s, e);
          e.stage = enraged ? 1 : 0;
        }
      }
      break;
    case 'act':
      if (e.attack === 'charge') {
        const wall = chargeStep(s, e, enraged ? 800 : 700, 22);
        if (wall) {
          setState(e, 'stunned', 2.7);
          e.attack = 'none';
          e.cd = 1.2;
          e.vx = 0;
          e.vy = 0;
          s.hitstop = Math.max(s.hitstop, 0.1);
          emit(s, { type: 'wall', x: e.x + Math.cos(e.face) * e.r, y: e.y + Math.sin(e.face) * e.r, power: 1400 });
          emit(s, { type: 'stun', x: e.x, y: e.y });
        } else if (e.t >= e.dur) rest(s, e, 0.8, 1.3);
      } else {
        brake(e, dt);
        if (e.stage === 1 && e.t >= 0.42) {
          e.stage = 0;
          stompRing(s, e);
        }
        if (e.t >= e.dur) rest(s, e, 0.95, 1.4);
      }
      break;
    case 'roar':
      brake(e, dt);
      if (e.attack === 'summon' && e.t > 0.6) {
        e.attack = 'none';
        summon(s, enraged ? ['imp', 'imp', 'lantern', 'lantern'] : ['imp', 'imp', 'lantern']);
      }
      if (e.t >= e.dur) rest(s, e, 0.4, 1);
      break;
    case 'stunned':
      brake(e, dt);
      if (e.t >= e.dur) {
        setState(e, 'move');
        e.cd = 0.9;
      }
      break;
    case 'recover':
      brake(e, dt);
      if (e.t >= e.dur) setState(e, 'move');
      break;
    default:
      setState(e, 'move');
  }
}

function stompRing(s: RunState, e: Enemy): void {
  emit(s, { type: 'stomp', x: e.x, y: e.y, r: 120 });
  addZone(s, { kind: 'ring', x: e.x, y: e.y, r: e.r * 0.6, speed: 400, maxR: 450, life: 2, dmg: 15 });
}

function houndStageFor(e: Enemy): number {
  if (e.hp > e.maxHp * 0.66) return 1;
  if (e.hp > e.maxHp * 0.33) return 2;
  return 3;
}

const HOUND_CYCLE: Record<number, BossAttack[]> = {
  1: ['pounce', 'bite', 'bite', 'pounce'],
  2: ['spit', 'pounce', 'bite', 'summon', 'spit', 'pounce'],
  3: ['rush', 'spit', 'pounce', 'rush', 'summon', 'pounce'],
};

function updateHound(s: RunState, e: Enemy, dt: number): void {
  const h = s.hero;
  const toHero = Math.atan2(h.y - e.y, h.x - e.x);
  const d = heroDistance(s, e.x, e.y);
  const stage = houndStageFor(e);

  if (stage > e.stage && e.state !== 'leap' && s.phase === 'fight') {
    e.stage = stage;
    e.count = 0;
    e.attack = 'none';
    setState(e, 'roar', 1.9);
    s.bolts.length = 0;
    if (stage === 3) s.devoured = true;
    emit(s, { type: 'roar', x: e.x, y: e.y, kind: e.kind, stage });
    const push = Math.max(0, 330 - d);
    h.x += Math.cos(toHero) * push * 0.5;
    h.y += Math.sin(toHero) * push * 0.5;
    clampToArena(h, HERO_R);
    return;
  }

  switch (e.state) {
    case 'move': {
      e.face = turnToward(e.face, toHero, 5 * dt);
      const orbit = d > 330 ? 0 : d < 200 ? 2.2 : 1.35;
      walk(e, toHero + orbit * (e.seed > 0.5 ? 1 : -1), ENEMY_DEFS.hound.speed * (e.stage === 3 ? 1.35 : 1), dt);
      if (e.cd <= 0 && s.phase === 'fight') {
        const cycle = HOUND_CYCLE[e.stage] ?? HOUND_CYCLE[1];
        const next = cycle[e.count % cycle.length];
        e.count += 1;
        if (next === 'pounce') begin(s, e, 'pounce', 0.68);
        else if (next === 'bite') begin(s, e, 'bite', 0.62);
        else if (next === 'spit') begin(s, e, 'spit', 0.82);
        else if (next === 'rush') {
          begin(s, e, 'rush', 0.66);
          e.armor = 0;
        } else {
          setState(e, 'roar', 1);
          e.attack = 'summon';
          emit(s, { type: 'roar', x: e.x, y: e.y, kind: e.kind, stage: 0 });
        }
      }
      break;
    }
    case 'windup':
      brake(e, dt);
      if (e.dur - e.t > 0.22) {
        e.aimX = h.x;
        e.aimY = h.y;
      }
      e.face = turnToward(e.face, Math.atan2(e.aimY - e.y, e.aimX - e.x), 9 * dt);
      if (e.t >= e.dur) {
        e.face = Math.atan2(e.aimY - e.y, e.aimX - e.x);
        if (e.attack === 'pounce') {
          e.fromX = e.x;
          e.fromY = e.y;
          setState(e, 'leap', 0.66);
          e.vx = 0;
          e.vy = 0;
        } else if (e.attack === 'bite') setState(e, 'act', 0.27);
        else if (e.attack === 'rush') setState(e, 'act', 0.44);
        else {
          setState(e, 'act', 0.2);
          const count = e.stage === 3 ? 7 : 5;
          for (let i = 0; i < count; i += 1) {
            const a = e.face + (i - (count - 1) / 2) * 0.27;
            fireBolt(s, 'orb', e.x + Math.cos(a) * e.r, e.y + Math.sin(a) * e.r, a, 250 + (i % 2) * 30, 12);
          }
        }
      }
      break;
    case 'leap': {
      const p = clamp(e.t / e.dur, 0, 1);
      const target = { x: e.aimX, y: e.aimY };
      clampToArena(target, e.r);
      e.x = lerp(e.fromX, target.x, easeInOut(p));
      e.y = lerp(e.fromY, target.y, easeInOut(p));
      e.z = Math.sin(p * Math.PI) * 240;
      e.kx = 0;
      e.ky = 0;
      if (p >= 1) {
        e.z = 0;
        s.hitstop = Math.max(s.hitstop, 0.07);
        emit(s, { type: 'stomp', x: e.x, y: e.y, r: 150 });
        addZone(s, { kind: 'ring', x: e.x, y: e.y, r: 70, speed: 360, maxR: 330, life: 1.4, dmg: 12 });
        if (hitsHero(s, e.x, e.y, 128)) damageHero(s, 22);
        rest(s, e, e.stage === 3 ? 0.55 : 0.95, e.stage === 3 ? 0.55 : 1.05);
      }
      break;
    }
    case 'act':
      if (e.attack === 'bite') {
        const wall = chargeStep(s, e, 640, 19);
        if (wall || e.t >= e.dur) rest(s, e, 0.85, 1);
      } else if (e.attack === 'rush') {
        const wall = chargeStep(s, e, 920, 20);
        if (wall || e.t >= e.dur) {
          e.armor += 1;
          if (e.armor < 3) {
            begin(s, e, 'rush', 0.42);
          } else {
            // Out of breath after the third lunge: the moon glows through its belly.
            setState(e, 'stunned', 2.2);
            e.attack = 'none';
            e.cd = 0.8;
            emit(s, { type: 'stun', x: e.x, y: e.y });
          }
        }
      } else {
        brake(e, dt);
        if (e.t >= e.dur) rest(s, e, 0.9, 1.15);
      }
      break;
    case 'roar':
      brake(e, dt);
      if (e.attack === 'summon' && e.t > 0.5) {
        e.attack = 'none';
        summon(s, e.stage === 3 ? ['lantern', 'imp', 'lantern', 'imp'] : ['imp', 'imp', 'lantern']);
      }
      if (e.t >= e.dur) {
        setState(e, 'move');
        e.cd = 0.7;
      }
      break;
    case 'stunned':
      brake(e, dt);
      if (e.t >= e.dur) {
        setState(e, 'move');
        e.cd = 0.6;
      }
      break;
    case 'recover':
      brake(e, dt);
      if (e.t >= e.dur) setState(e, 'move');
      break;
    default:
      setState(e, 'move');
  }
}

export function updateBoss(s: RunState, e: Enemy, dt: number): void {
  if (e.kind === 'lion') updateLion(s, e, dt);
  else updateHound(s, e, dt);
}
