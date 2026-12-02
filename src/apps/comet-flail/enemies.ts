/** Rank-and-file enemy behaviour plus body physics (knockback, bowling, husks). */
import { updateBoss } from './bosses.ts';
import { damageEnemy, explodeLantern } from './combat.ts';
import { ARENA_R, ENEMY_DEFS, HERO_R } from './content.ts';
import { addZone, clampToArena, damageHero, diff, emit, fireBolt, heroDistance, hitsHero, isBoss, isTargetable, random, setState, turnToward } from './core.ts';
import { TAU, damp } from './mathx.ts';
import type { Enemy, RunState } from './types.ts';

function attackerCount(s: RunState): number {
  let n = 0;
  for (const e of s.enemies) {
    if (!isBoss(e.kind) && (e.state === 'windup' || e.state === 'act')) n += 1;
  }
  return n;
}

function walkToward(e: Enemy, angle: number, speed: number, dt: number): void {
  e.vx += (Math.cos(angle) * speed - e.vx) * damp(7, dt);
  e.vy += (Math.sin(angle) * speed - e.vy) * damp(7, dt);
}

function brake(e: Enemy, dt: number): void {
  e.vx *= 1 - damp(12, dt);
  e.vy *= 1 - damp(12, dt);
}

function canAttack(s: RunState, e: Enemy): boolean {
  return e.cd <= 0 && s.hero.hp > 0 && s.phase === 'fight' && attackerCount(s) < diff(s).attackers;
}

function thinkImp(s: RunState, e: Enemy, dt: number): void {
  const h = s.hero;
  const d = heroDistance(s, e.x, e.y);
  const toHero = Math.atan2(h.y - e.y, h.x - e.x);
  const tele = diff(s).telegraph;
  if (e.state === 'move') {
    e.face = toHero;
    if (d < 76 && canAttack(s, e)) {
      setState(e, 'windup', 0.5 * tele);
    } else {
      // Waiting imps circle just outside striking range instead of stacking on the hero.
      const flank = (e.seed - 0.5) * (d > 140 ? 1.1 : 0.4);
      const hold = d < 92 && e.cd > 0;
      walkToward(e, hold ? toHero + Math.PI / 2 * (e.seed > 0.5 ? 1 : -1) : toHero + flank, ENEMY_DEFS.imp.speed * (hold ? 0.55 : 1), dt);
    }
  } else if (e.state === 'windup') {
    brake(e, dt);
    if (e.t < e.dur * 0.65) e.face = toHero;
    if (e.t >= e.dur) setState(e, 'act', 0.2);
  } else if (e.state === 'act') {
    e.vx = Math.cos(e.face) * 420;
    e.vy = Math.sin(e.face) * 420;
    if (!e.hitHero && hitsHero(s, e.x, e.y, e.r + 6)) {
      e.hitHero = true;
      damageHero(s, 9);
    }
    if (e.t >= e.dur) setState(e, 'recover', 0.65);
  } else if (e.state === 'recover') {
    brake(e, dt);
    if (e.t >= e.dur) {
      setState(e, 'move');
      e.cd = 0.8 + random(s) * 1.1;
    }
  }
}

function thinkLantern(s: RunState, e: Enemy, dt: number): void {
  const h = s.hero;
  const toHero = Math.atan2(h.y - e.y, h.x - e.x);
  if (e.state === 'move') {
    e.face = toHero;
    walkToward(e, toHero + Math.sin(e.walk * 0.7 + e.seed * 9) * 0.5, ENEMY_DEFS.lantern.speed, dt);
    if (heroDistance(s, e.x, e.y) < 74 && s.phase === 'fight') {
      setState(e, 'fuse', 0.85 * diff(s).telegraph);
      e.stage = 0;
    }
  } else if (e.state === 'fuse') {
    if (e.stage === 0) walkToward(e, toHero, 38, dt);
    else brake(e, dt);
    const flying = e.stage === 1 && Math.hypot(e.kx, e.ky) > 150;
    let contact = false;
    if (flying && e.t > 0.05) {
      contact = Math.hypot(e.x, e.y) > ARENA_R - e.r - 3
        || s.enemies.some((o) => o !== e && isTargetable(o) && Math.hypot(o.x - e.x, o.y - e.y) < o.r + e.r);
    }
    if (contact || e.t >= e.dur) explodeLantern(s, e);
  } else if (e.state === 'recover' && e.t >= e.dur) {
    setState(e, 'move');
  }
}

function thinkShield(s: RunState, e: Enemy, dt: number): void {
  const h = s.hero;
  const toHero = Math.atan2(h.y - e.y, h.x - e.x);
  const d = heroDistance(s, e.x, e.y);
  const tele = diff(s).telegraph;
  if (e.state === 'move') {
    // Slow turning is what makes flanking and return strikes work.
    e.face = turnToward(e.face, toHero, 2.1 * dt);
    if (d < 112 && canAttack(s, e)) setState(e, 'windup', 0.72 * tele);
    else walkToward(e, e.face, d > 62 ? ENEMY_DEFS.shield.speed : 0, dt);
  } else if (e.state === 'windup') {
    brake(e, dt);
    e.face = turnToward(e.face, toHero, 1.4 * dt);
    if (e.t >= e.dur) setState(e, 'act', 0.26);
  } else if (e.state === 'act') {
    e.vx = Math.cos(e.face) * 400;
    e.vy = Math.sin(e.face) * 400;
    if (!e.hitHero && hitsHero(s, e.x, e.y, e.r + 8)) {
      e.hitHero = true;
      damageHero(s, 14);
    }
    if (e.t >= e.dur) setState(e, 'recover', 1.05);
  } else if (e.state === 'recover') {
    brake(e, dt);
    if (e.t >= e.dur) {
      setState(e, 'move');
      e.cd = 1 + random(s);
    }
  }
}

function thinkArcher(s: RunState, e: Enemy, dt: number): void {
  const h = s.hero;
  const toHero = Math.atan2(h.y - e.y, h.x - e.x);
  const d = heroDistance(s, e.x, e.y);
  const tele = diff(s).telegraph;
  if (e.state === 'move') {
    e.face = toHero;
    const side = e.seed > 0.5 ? 1 : -1;
    if (d < 250) walkToward(e, toHero + Math.PI + side * 0.6, ENEMY_DEFS.archer.speed, dt);
    else if (d > 390) walkToward(e, toHero, ENEMY_DEFS.archer.speed, dt);
    else walkToward(e, toHero + side * Math.PI / 2, ENEMY_DEFS.archer.speed * 0.5, dt);
    if (d < 520 && canAttack(s, e)) {
      setState(e, 'windup', 1.05 * tele);
      e.aimX = h.x;
      e.aimY = h.y;
    }
  } else if (e.state === 'windup') {
    brake(e, dt);
    if (e.dur - e.t > 0.28) {
      e.aimX = h.x;
      e.aimY = h.y;
    }
    e.face = Math.atan2(e.aimY - e.y, e.aimX - e.x);
    if (e.t >= e.dur) {
      fireBolt(s, 'arrow', e.x + Math.cos(e.face) * 22, e.y + Math.sin(e.face) * 22, e.face, 500, 11);
      setState(e, 'recover', 0.9);
    }
  } else if (e.state === 'recover') {
    brake(e, dt);
    if (e.t >= e.dur) {
      setState(e, 'move');
      e.cd = 1.2 + random(s) * 1.4;
    }
  }
}

function thinkBrute(s: RunState, e: Enemy, dt: number): void {
  const h = s.hero;
  const toHero = Math.atan2(h.y - e.y, h.x - e.x);
  const d = heroDistance(s, e.x, e.y);
  const tele = diff(s).telegraph;
  if (e.state === 'move') {
    e.face = turnToward(e.face, toHero, 3 * dt);
    if (d < 135 && canAttack(s, e)) {
      setState(e, 'windup', 0.98 * tele);
      e.aimX = e.x + Math.cos(e.face) * 46;
      e.aimY = e.y + Math.sin(e.face) * 46;
    } else walkToward(e, toHero, d > 74 ? ENEMY_DEFS.brute.speed : 0, dt);
  } else if (e.state === 'windup') {
    brake(e, dt);
    if (e.t >= e.dur) {
      setState(e, 'act', 0.14);
      emit(s, { type: 'stomp', x: e.aimX, y: e.aimY, r: 138 });
      addZone(s, { kind: 'nova', x: e.aimX, y: e.aimY, maxR: 138, life: 0.45, done: true });
      if (hitsHero(s, e.aimX, e.aimY, 126)) damageHero(s, 22);
    }
  } else if (e.state === 'act') {
    brake(e, dt);
    if (e.t >= e.dur) setState(e, 'recover', 1.15);
  } else if (e.state === 'recover') {
    brake(e, dt);
    if (e.t >= e.dur) {
      setState(e, 'move');
      e.cd = 1 + random(s);
    }
  }
}

function think(s: RunState, e: Enemy, dt: number): void {
  switch (e.kind) {
    case 'imp':
      thinkImp(s, e, dt);
      break;
    case 'lantern':
      thinkLantern(s, e, dt);
      break;
    case 'shield':
      thinkShield(s, e, dt);
      break;
    case 'archer':
      thinkArcher(s, e, dt);
      break;
    case 'brute':
      thinkBrute(s, e, dt);
      break;
    case 'lion':
    case 'hound':
      updateBoss(s, e, dt);
      break;
    default:
      brake(e, dt);
  }
}

function bowl(s: RunState, e: Enemy, speed: number): void {
  for (const o of s.enemies) {
    if (o === e || !isTargetable(o) || o.bowlCd > 0) continue;
    const dx = o.x - e.x;
    const dy = o.y - e.y;
    if (dx * dx + dy * dy > (o.r + e.r) * (o.r + e.r)) continue;
    const share = Math.min(1.5, e.mass / o.mass);
    const dmg = speed * 0.03 * share;
    const push = 0.8 * Math.min(1.1, share);
    const kx = e.kx * push;
    const ky = e.ky * push;
    o.bowlCd = 0.35;
    e.bowlCd = 0.2;
    e.kx *= 0.62;
    e.ky *= 0.62;
    emit(s, { type: 'bowl', x: (o.x + e.x) / 2, y: (o.y + e.y) / 2 });
    damageEnemy(s, o, { dmg, kx, ky });
    if (e.hp > 0) damageEnemy(s, e, { dmg: dmg * 0.35, kx: 0, ky: 0, quiet: true });
    return;
  }
}

export function updateEnemies(s: RunState, dt: number): void {
  for (const e of s.enemies) {
    e.t += dt;
    e.cd -= dt;
    e.starCd -= dt;
    e.twinCd -= dt;
    e.chainCd -= dt;
    e.bowlCd -= dt;
    e.crackCd -= dt;
    e.flash = Math.max(0, e.flash - dt);

    if (e.state === 'spawn') {
      if (e.t >= e.dur) setState(e, 'move');
      continue;
    }
    if (e.hp <= 0 && e.state !== 'dying') continue;
    if (e.state === 'dying') continue;

    const knock = Math.hypot(e.kx, e.ky);
    if (knock < 130 || isBoss(e.kind) || e.state === 'fuse') think(s, e, dt);
    else {
      e.vx *= 1 - damp(10, dt);
      e.vy *= 1 - damp(10, dt);
    }
    if (e.hp <= 0) continue;

    e.x += (e.vx + e.kx) * dt;
    e.y += (e.vy + e.ky) * dt;
    const decay = Math.exp(-(e.kind === 'lantern' && e.state === 'fuse' ? 1.6 : 4.4) * dt);
    e.kx *= decay;
    e.ky *= decay;
    e.walk += Math.hypot(e.vx, e.vy) * dt * 0.09 + dt * 0.6;

    if (clampToArena(e, e.r) && knock > 430 && !isBoss(e.kind)) {
      const nx = e.x / (Math.hypot(e.x, e.y) || 1);
      const ny = e.y / (Math.hypot(e.x, e.y) || 1);
      const dot = e.kx * nx + e.ky * ny;
      e.kx = (e.kx - 2 * dot * nx) * 0.4;
      e.ky = (e.ky - 2 * dot * ny) * 0.4;
      emit(s, { type: 'wall', x: e.x + nx * e.r, y: e.y + ny * e.r, power: knock });
      damageEnemy(s, e, { dmg: knock * 0.022, kx: 0, ky: 0 });
    }
    if (knock > 320 && e.hp > 0 && e.bowlCd <= 0 && !isBoss(e.kind)) bowl(s, e, knock);
  }

  separate(s);

  for (let i = s.enemies.length - 1; i >= 0; i -= 1) {
    const e = s.enemies[i];
    if (e.hp <= 0 && e.state !== 'dying') s.enemies.splice(i, 1);
    else if (e.state === 'dying' && e.t >= e.dur) s.enemies.splice(i, 1);
  }
}

function separate(s: RunState): void {
  const list = s.enemies;
  for (let i = 0; i < list.length; i += 1) {
    const a = list[i];
    if (!isTargetable(a)) continue;
    for (let j = i + 1; j < list.length; j += 1) {
      const b = list[j];
      if (!isTargetable(b)) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = (a.r + b.r) * 0.92;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2) || 0.01;
      const overlap = (min - d) * 0.5;
      const nx = d2 > 0 ? dx / d : Math.cos(a.seed * TAU);
      const ny = d2 > 0 ? dy / d : Math.sin(a.seed * TAU);
      const total = a.mass + b.mass;
      a.x -= nx * overlap * (b.mass / total);
      a.y -= ny * overlap * (b.mass / total);
      b.x += nx * overlap * (a.mass / total);
      b.y += ny * overlap * (a.mass / total);
    }
    // Bosses are solid: the hero is pushed off them rather than walking through.
    if (isBoss(a.kind)) {
      const h = s.hero;
      const dx = h.x - a.x;
      const dy = h.y - a.y;
      const min = a.r * 0.82 + HERO_R;
      const d = Math.hypot(dx, dy) || 1;
      if (d < min && h.dashT <= 0) {
        h.x = a.x + (dx / d) * min;
        h.y = a.y + (dy / d) * min;
        clampToArena(h, HERO_R);
      }
    }
  }
}

/** Defeated bodies keep flying and bowl into whoever is still standing */
export function updateHusks(s: RunState, dt: number): void {
  for (let i = s.husks.length - 1; i >= 0; i -= 1) {
    const k = s.husks[i];
    k.t += dt;
    k.x += k.vx * dt;
    k.y += k.vy * dt;
    k.z += k.vz * dt;
    k.vz -= 900 * dt;
    k.rot += k.spin * dt;
    if (k.z <= 0) {
      k.z = 0;
      k.vz = Math.abs(k.vz) > 120 ? -k.vz * 0.34 : 0;
      k.vx *= 1 - damp(7, dt);
      k.vy *= 1 - damp(7, dt);
      k.spin *= 1 - damp(9, dt);
    }
    clampToArena(k, k.r * 0.6);
    const speed = Math.hypot(k.vx, k.vy);
    if (speed > 340 && k.z < 60) {
      for (const o of s.enemies) {
        if (!isTargetable(o) || k.hit.includes(o.id)) continue;
        if (Math.hypot(o.x - k.x, o.y - k.y) > o.r + k.r) continue;
        k.hit.push(o.id);
        emit(s, { type: 'bowl', x: o.x, y: o.y });
        damageEnemy(s, o, { dmg: speed * 0.026, kx: k.vx * 0.55 / Math.max(1, o.mass * 0.6), ky: k.vy * 0.55 / Math.max(1, o.mass * 0.6) });
        k.vx *= 0.7;
        k.vy *= 0.7;
      }
    }
    if (k.t > 1.05) s.husks.splice(i, 1);
  }
}
