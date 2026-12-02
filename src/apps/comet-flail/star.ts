/** The weapon: a fallen star on a chain. Trail, whirl, throw, recall, catch and star fall. */
import { damageEnemy, gainEnergy, nearestEnemy } from './combat.ts';
import { ARENA_R, CHAIN_LEN, STAR_R } from './content.ts';
import { addZone, boon, clampToArena, diff, emit, isBoss, isTargetable } from './core.ts';
import { TAU, clamp, damp, easeOut, lerp, segDistance, wrapAngle } from './mathx.ts';
import type { Enemy, InputFrame, RunState, Star } from './types.ts';

export const HEAT_WARM = 0.3;
export const HEAT_HOT = 0.65;
export const WHIRL_SPINUP = 1.35;
/** A whirl cannot be held forever: past this the star slips out on its own */
export const WHIRL_LIMIT = 4.4;
export const SLAM_TIME = 0.52;
const CATCH_GRACE = 0.11;
const MIN_HOLD_AFTER_CATCH = 0.2;

export function chainLength(s: RunState): number {
  return CHAIN_LEN * (1 + 0.2 * boon(s, 'long'));
}

export function starRadius(s: RunState): number {
  return STAR_R * (1 + 0.24 * boon(s, 'heavy'));
}

export function whirlOmega(heat: number): number {
  return 6.2 + 7.6 * Math.pow(heat, 0.8);
}

export function heatTier(heat: number): 0 | 1 | 2 | 3 {
  if (heat >= 1) return 3;
  if (heat >= HEAT_HOT) return 2;
  if (heat >= HEAT_WARM) return 1;
  return 0;
}

/** Centre angle of the golden release arc */
export function aimAngle(s: RunState, input: Pick<InputFrame, 'aimX' | 'aimY'>): number {
  const dx = input.aimX - s.hero.x;
  const dy = input.aimY - s.hero.y;
  if (dx * dx + dy * dy < 4) return s.hero.facing > 0 ? 0 : Math.PI;
  return Math.atan2(dy, dx);
}

export function inSweetArc(s: RunState, aim: number): boolean {
  const off = wrapAngle(s.star.theta - aim) * s.star.spin;
  const sweet = diff(s).sweet;
  // A few hundredths of a second of forgiveness once the star has just left the arc.
  const late = sweet + whirlOmega(s.star.heat) * 0.045;
  return off >= -sweet && off <= late;
}

function timeToSweet(s: RunState, aim: number): number {
  let delta = ((aim - s.star.theta) * s.star.spin) % TAU;
  if (delta < 0) delta += TAU;
  return Math.max(0, delta - diff(s).sweet) / whirlOmega(s.star.heat);
}

function refreshStrikes(s: RunState, remaining: number): void {
  for (const e of s.enemies) e.starCd = Math.min(e.starCd, remaining);
}

export function enterWhirl(s: RunState, heat: number): void {
  const st = s.star;
  const h = s.hero;
  const dx = st.x - h.x;
  const dy = st.y - h.y;
  const d = Math.hypot(dx, dy);
  const momentum = dx * (st.vy - h.vy) - dy * (st.vx - h.vx);
  if (Math.abs(momentum) > 600) st.spin = momentum > 0 ? 1 : -1;
  st.theta = d > 1 ? Math.atan2(dy, dx) : h.facing > 0 ? Math.PI : 0;
  st.orbit = clamp(d, 36, chainLength(s) * 0.8);
  st.mode = 'whirl';
  st.t = 0;
  st.heat = heat;
  st.pending = -1;
  st.perfect = false;
  emit(s, { type: 'whirl', x: h.x, y: h.y });
}

export function throwStar(s: RunState, aim: number, perfect: boolean): void {
  const st = s.star;
  const h = s.hero;
  const reach = chainLength(s) * 1.7;
  const tx = h.x + Math.cos(aim) * reach;
  const ty = h.y + Math.sin(aim) * reach;
  if (perfect) {
    // A clean release leaves exactly along the aim line.
    st.x = h.x + Math.cos(aim) * st.orbit;
    st.y = h.y + Math.sin(aim) * st.orbit;
  }
  const dir = Math.atan2(ty - st.y, tx - st.x);
  const speed = (900 + 820 * st.heat) * (perfect ? 1.18 : 1);
  st.throwHeat = st.heat;
  st.perfect = perfect;
  st.mode = 'flung';
  st.t = 0;
  st.pending = -1;
  st.vx = Math.cos(dir) * speed;
  st.vy = Math.sin(dir) * speed;
  h.throwAnim = 0.34;
  h.facing = Math.cos(aim) >= 0 ? 1 : -1;
  refreshStrikes(s, 0);
  if (perfect) {
    s.perfects += 1;
    s.hitstop = Math.max(s.hitstop, 0.04);
    if (boon(s, 'aegis') > 0) h.shield = 1;
  }
  emit(s, { type: 'throw', x: st.x, y: st.y, heat: st.throwHeat, perfect });
}

function startRecall(s: RunState, delay = 0): void {
  const st = s.star;
  st.mode = 'recall';
  st.t = -delay;
  st.catchTried = false;
  st.catchArmed = 0;
  st.vx *= 0.12;
  st.vy *= 0.12;
  refreshStrikes(s, 0.05);
}

function completeCatch(s: RunState): void {
  const st = s.star;
  const h = s.hero;
  const heat = Math.max(HEAT_HOT, st.throwHeat * 0.92);
  s.catches += 1;
  h.catchAnim = 0.28;
  enterWhirl(s, Math.min(1, heat));
  st.t = 0;
  st.orbit = 44;
  st.catchArmed = -1; // marks a hot catch so a quick tap does not immediately re-throw
  gainEnergy(s, 4);
  emit(s, { type: 'catch', x: h.x, y: h.y, good: true });
  const nova = boon(s, 'nova');
  if (nova > 0) {
    addZone(s, { kind: 'nova', x: h.x, y: h.y, maxR: 120 + 45 * nova, life: 0.38, friendly: true, dmg: 20 + 14 * nova });
    emit(s, { type: 'nova', x: h.x, y: h.y, r: 120 + 45 * nova });
  }
}

export function startSlam(s: RunState, input: InputFrame): void {
  const st = s.star;
  const h = s.hero;
  let dx = input.aimX - h.x;
  let dy = input.aimY - h.y;
  const d = Math.hypot(dx, dy);
  if (d > 430) {
    dx *= 430 / d;
    dy *= 430 / d;
  }
  const target = { x: h.x + dx, y: h.y + dy };
  clampToArena(target, 30);
  st.slamFromX = st.x;
  st.slamFromY = st.y;
  st.slamX = target.x;
  st.slamY = target.y;
  st.mode = 'slam';
  st.t = 0;
  st.heat = 1;
  h.energy = 0;
  h.invuln = Math.max(h.invuln, 0.95);
  h.throwAnim = SLAM_TIME + 0.1;
  emit(s, { type: 'slamStart', x: h.x, y: h.y });
}

function slamImpact(s: RunState): void {
  const st = s.star;
  const radius = 215 * (1 + 0.24 * boon(s, 'mars'));
  st.z = 0;
  s.hitstop = Math.max(s.hitstop, 0.14);
  emit(s, { type: 'slam', x: st.x, y: st.y, r: radius });
  addZone(s, { kind: 'nova', x: st.x, y: st.y, maxR: radius, life: 0.5, friendly: true, done: true });
  refreshStrikes(s, 0);
  for (const e of [...s.enemies]) {
    if (!isTargetable(e)) continue;
    const dx = e.x - st.x;
    const dy = e.y - st.y;
    const d = Math.hypot(dx, dy);
    if (d > radius + e.r) continue;
    const n = d || 1;
    const force = 1050 / Math.max(1, e.mass * 0.65);
    if (e.kind === 'shield') e.stage = 1;
    e.starCd = 0.5;
    damageEnemy(s, e, {
      dmg: 140 + 25 * boon(s, 'heavy'),
      kx: (dx / n) * force,
      ky: (dy / n) * force,
      star: true,
      heavy: true,
    });
  }
  for (let i = s.bolts.length - 1; i >= 0; i -= 1) {
    const b = s.bolts[i];
    if (!b.friendly && Math.hypot(b.x - st.x, b.y - st.y) < radius) s.bolts.splice(i, 1);
  }
}

function thunderArc(s: RunState, from: Enemy): void {
  const level = boon(s, 'thunder');
  if (level <= 0) return;
  const seen = new Set<number>([from.id]);
  let x = from.x;
  let y = from.y;
  for (let i = 0; i < 1 + level * 2; i += 1) {
    const next = nearestEnemy(s, x, y, 250, seen);
    if (!next) break;
    seen.add(next.id);
    emit(s, { type: 'bolt', x, y, tx: next.x, ty: next.y });
    x = next.x;
    y = next.y;
    damageEnemy(s, next, { dmg: 24, kx: 0, ky: 0 });
  }
}

/** Resolves a strike by a star body (main or companion) against one enemy */
function strike(s: RunState, e: Enemy, sx: number, sy: number, vx: number, vy: number, scale: number): void {
  const st = s.star;
  const speed = Math.hypot(vx, vy);
  if (speed < 240) return;
  const flung = st.mode === 'flung';
  const heavy = flung && (st.perfect || st.throwHeat >= 0.99);

  let dmg = 7 + (Math.min(speed, 2200) - 240) * 0.025;
  if (st.mode === 'whirl') dmg *= 0.46 + st.heat * 0.14;
  else if (flung) dmg *= st.perfect ? 1.7 : 1.05;
  else if (st.mode === 'recall') dmg *= 0.75 * (1 + 0.8 * boon(s, 'return'));
  else dmg *= 0.7;
  dmg *= (1 + 0.24 * boon(s, 'heavy')) * scale;

  const dirX = vx / speed;
  const dirY = vy / speed;

  if (e.kind === 'shield' && e.stage === 0 && e.state !== 'stunned') {
    const toStar = Math.atan2(sy - e.y, sx - e.x);
    if (Math.abs(wrapAngle(toStar - e.face)) < 1.08) {
      if (heavy) {
        e.stage = 1;
        emit(s, { type: 'shieldBreak', x: e.x, y: e.y });
      } else {
        e.starCd = 0.34;
        e.kx += dirX * 110;
        e.ky += dirY * 110;
        emit(s, { type: 'block', x: e.x + Math.cos(toStar) * e.r, y: e.y + Math.sin(toStar) * e.r });
        if (flung) {
          startRecall(s);
        } else if (st.mode === 'whirl') {
          st.spin = st.spin > 0 ? -1 : 1;
          st.heat = Math.max(0, st.heat - 0.32);
          st.pending = -1;
        }
        return;
      }
    }
  }

  const away = Math.atan2(e.y - sy, e.x - sx);
  const force = (speed * 0.5 * (1 + 0.3 * boon(s, 'heavy')) * scale) / Math.max(1, e.mass * 0.8);
  let kx = (dirX * 0.75 + Math.cos(away) * 0.4) * force;
  let ky = (dirY * 0.75 + Math.sin(away) * 0.4) * force;
  if (st.mode === 'whirl') {
    // Whirl hits shove outward so the ring clears space.
    const out = Math.atan2(e.y - s.hero.y, e.x - s.hero.x);
    kx = (dirX * 0.35 + Math.cos(out) * 0.85) * force;
    ky = (dirY * 0.35 + Math.sin(out) * 0.85) * force;
  }
  const arcs = flung && st.perfect;
  damageEnemy(s, e, { dmg, kx, ky, star: true, heavy });
  if (arcs) {
    st.perfect = false;
    thunderArc(s, e);
    st.perfect = true;
  }
  if (flung) {
    const drag = isBoss(e.kind) ? 0.35 : e.mass > 2 ? 0.8 : 0.965;
    st.vx *= drag;
    st.vy *= drag;
    if (isBoss(e.kind)) startRecall(s);
  }
}

function strikeAll(s: RunState): void {
  const st = s.star;
  const h = s.hero;
  const radius = starRadius(s);
  const relVx = st.vx;
  const relVy = st.vy;

  for (const e of s.enemies) {
    if (!isTargetable(e)) continue;
    if (e.starCd <= 0 && Math.hypot(e.x - st.x, e.y - st.y) < radius + e.r) {
      e.starCd = st.mode === 'whirl' ? 0.36 : 0.3;
      strike(s, e, st.x, st.y, relVx, relVy, 1);
    }
  }

  if (boon(s, 'twin') > 0) {
    const twin = twinPosition(s);
    if (twin) {
      for (const e of s.enemies) {
        if (!isTargetable(e) || e.twinCd > 0) continue;
        if (Math.hypot(e.x - twin.x, e.y - twin.y) >= radius * 0.72 + e.r) continue;
        e.twinCd = 0.34;
        const keep = st.mode;
        const speed = Math.max(700, Math.hypot(relVx, relVy));
        const a = Math.atan2(e.y - h.y, e.x - h.x);
        // The companion never recalls or reverses the main star.
        st.mode = 'drag';
        strike(s, e, twin.x, twin.y, Math.cos(a) * speed, Math.sin(a) * speed, 0.55);
        st.mode = keep;
      }
    }
  }

  const binding = boon(s, 'binding');
  if (binding > 0 && st.mode !== 'drag' && st.mode !== 'slam') {
    for (const e of s.enemies) {
      if (!isTargetable(e) || e.chainCd > 0) continue;
      if (segDistance(e.x, e.y, h.x, h.y, st.x, st.y) > e.r + 5) continue;
      e.chainCd = 0.45;
      if (!isBoss(e.kind)) {
        e.vx *= 0.2;
        e.vy *= 0.2;
        e.kx *= 0.6;
        e.ky *= 0.6;
      }
      damageEnemy(s, e, { dmg: 9 * binding, kx: 0, ky: 0 });
    }
  }
}

/** Position of the companion star granted by the 双子星 boon */
export function twinPosition(s: RunState): { x: number; y: number } | null {
  if (boon(s, 'twin') <= 0) return null;
  const st = s.star;
  const h = s.hero;
  if (st.mode === 'whirl') return { x: h.x * 2 - st.x, y: h.y * 2 - st.y };
  if (st.mode === 'flung' || st.mode === 'recall') {
    const a = s.time * 17;
    return { x: st.x + Math.cos(a) * 52, y: st.y + Math.sin(a) * 52 };
  }
  return null;
}

function deflectBolts(s: RunState): void {
  const st = s.star;
  const h = s.hero;
  const speed = Math.hypot(st.vx, st.vy);
  const binding = boon(s, 'binding') > 0 && st.mode !== 'drag';
  const twin = twinPosition(s);
  for (const b of s.bolts) {
    if (b.friendly) continue;
    const byStar = speed > 280 && Math.hypot(b.x - st.x, b.y - st.y) < starRadius(s) + b.r + 6;
    const byTwin = !!twin && Math.hypot(b.x - twin.x, b.y - twin.y) < starRadius(s) * 0.72 + b.r + 4;
    const byChain = binding && segDistance(b.x, b.y, h.x, h.y, st.x, st.y) < b.r + 5;
    if (!byStar && !byTwin && !byChain) continue;
    const boss = s.enemies.find((e) => isBoss(e.kind) && isTargetable(e));
    const target = boss ?? nearestEnemy(s, b.x, b.y, 700);
    const a = target ? Math.atan2(target.y - b.y, target.x - b.x) : Math.atan2(b.y - h.y, b.x - h.x);
    b.friendly = true;
    b.vx = Math.cos(a) * 780;
    b.vy = Math.sin(a) * 780;
    b.dmg = b.kind === 'orb' ? 62 : 40;
    b.life = 1.8;
    gainEnergy(s, 3);
    s.hitstop = Math.max(s.hitstop, 0.025);
    emit(s, { type: 'deflect', x: b.x, y: b.y });
  }
}

function pullWithTide(s: RunState, dt: number): void {
  if (boon(s, 'tide') <= 0 || s.star.mode !== 'whirl') return;
  const h = s.hero;
  const orbit = s.star.orbit;
  for (const e of s.enemies) {
    if (!isTargetable(e) || isBoss(e.kind)) continue;
    const dx = h.x - e.x;
    const dy = h.y - e.y;
    const d = Math.hypot(dx, dy);
    if (d < orbit + 6 || d > 360) continue;
    const pull = (150 / Math.sqrt(e.mass)) * s.star.heat;
    e.x += (dx / d) * pull * dt;
    e.y += (dy / d) * pull * dt;
  }
}

function dropEmbers(s: RunState, fromX: number, fromY: number): void {
  const level = boon(s, 'tail');
  if (level <= 0) return;
  const st = s.star;
  if (Math.hypot(st.vx, st.vy) < 800) return;
  const last = s.zones.reduce<number>((acc, z, i) => (z.kind === 'burn' ? i : acc), -1);
  const prev = last >= 0 ? s.zones[last] : null;
  const px = prev && prev.t < 0.15 ? prev.x : fromX;
  const py = prev && prev.t < 0.15 ? prev.y : fromY;
  if (prev && prev.t < 0.15 && Math.hypot(st.x - px, st.y - py) < 42) return;
  addZone(s, { kind: 'burn', x: st.x, y: st.y, r: 25, life: 1.0 + 0.45 * level, friendly: true, dmg: 5 + 4 * level });
}

export function updateStar(s: RunState, input: InputFrame, dt: number): void {
  const st: Star = s.star;
  const h = s.hero;
  const L = chainLength(s);
  const prevX = st.x;
  const prevY = st.y;
  st.t += dt;

  if (input.ultPress && h.energy >= 100 && st.mode !== 'slam' && h.hp > 0) startSlam(s, input);

  switch (st.mode) {
    case 'drag': {
      if (st.catchArmed > 0) {
        st.catchArmed = Math.max(0, st.catchArmed - dt);
        if (input.whirlPress && !st.catchTried) {
          completeCatch(s);
          break;
        }
      }
      if (input.whirlPress || (input.whirlHeld && st.t > 0.09)) {
        st.catchArmed = 0;
        enterWhirl(s, 0);
        break;
      }
      st.heat = Math.max(0, st.heat - dt * 3);
      const friction = Math.exp(-1.7 * dt);
      st.vx *= friction;
      st.vy *= friction;
      let nx = st.x + st.vx * dt;
      let ny = st.y + st.vy * dt;
      const rest = L * 0.48;
      const dx = nx - h.x;
      const dy = ny - h.y;
      const d = Math.hypot(dx, dy);
      if (d > rest) {
        const keep = Math.max(rest, d - 900 * dt);
        nx = h.x + (dx / d) * keep;
        ny = h.y + (dy / d) * keep;
      }
      st.vx = (nx - st.x) / dt;
      st.vy = (ny - st.y) / dt;
      st.x = nx;
      st.y = ny;
      st.z += (12 - st.z) * damp(12, dt);
      break;
    }
    case 'whirl': {
      const before = heatTier(st.heat);
      st.heat = Math.min(1, st.heat + dt / WHIRL_SPINUP);
      const tier = heatTier(st.heat);
      if (tier > before) emit(s, { type: 'tier', tier, x: st.x, y: st.y });
      const omega = whirlOmega(st.heat);
      st.theta = wrapAngle(st.theta + st.spin * omega * dt);
      const orbitGoal = Math.max(66, L * 0.76 * Math.min(1, 0.45 + st.heat * 1.2));
      st.orbit += (orbitGoal - st.orbit) * damp(10, dt);
      st.x = h.x + Math.cos(st.theta) * st.orbit;
      st.y = h.y + Math.sin(st.theta) * st.orbit;
      st.vx = -Math.sin(st.theta) * omega * st.orbit * st.spin + h.vx;
      st.vy = Math.cos(st.theta) * omega * st.orbit * st.spin + h.vy;
      st.z += (26 - st.z) * damp(14, dt);

      const aim = aimAngle(s, input);
      const hot = st.heat >= HEAT_WARM;
      if (st.t >= WHIRL_LIMIT) {
        throwStar(s, aim, false);
      } else if (input.whirlHeld) {
        st.pending = -1;
        if (st.catchArmed === -1 && st.t > MIN_HOLD_AFTER_CATCH) st.catchArmed = 0;
      } else if (st.catchArmed === -1 && st.t < MIN_HOLD_AFTER_CATCH) {
        // Let a tapped catch spin for a beat before it can leave the hand again.
      } else if (hot && inSweetArc(s, aim)) {
        throwStar(s, aim, true);
      } else if (st.pending < 0) {
        if (hot && timeToSweet(s, aim) <= diff(s).releaseBuffer) st.pending = diff(s).releaseBuffer + 0.02;
        else throwStar(s, aim, false);
      } else {
        st.pending -= dt;
        if (st.pending <= 0) throwStar(s, aim, false);
      }
      break;
    }
    case 'flung': {
      const slow = Math.exp(-0.55 * dt);
      st.vx *= slow;
      st.vy *= slow;
      st.x += st.vx * dt;
      st.y += st.vy * dt;
      st.z += (24 - st.z) * damp(10, dt);
      const d = Math.hypot(st.x - h.x, st.y - h.y);
      const range = L * (1.5 + 0.85 * st.throwHeat + (st.perfect ? 0.25 : 0));
      const r = Math.hypot(st.x, st.y);
      if (r > ARENA_R + 6) {
        const nx = st.x / r;
        const ny = st.y / r;
        const dot = st.vx * nx + st.vy * ny;
        st.vx = (st.vx - 2 * dot * nx) * 0.72;
        st.vy = (st.vy - 2 * dot * ny) * 0.72;
        st.x = nx * (ARENA_R + 6);
        st.y = ny * (ARENA_R + 6);
        emit(s, { type: 'wall', x: st.x, y: st.y, power: Math.hypot(st.vx, st.vy) });
        refreshStrikes(s, 0.08);
      }
      if (d >= range || st.t > 0.56 || (input.whirlPress && st.t > 0.07)) startRecall(s);
      break;
    }
    case 'recall': {
      if (st.t < 0) {
        st.z += (10 - st.z) * damp(10, dt);
        break;
      }
      const dx = h.x - st.x;
      const dy = h.y - st.y;
      const d = Math.hypot(dx, dy) || 1;
      const want = Math.min(1650, 420 + st.t * 4800) * (1 + 0.18 * boon(s, 'return'));
      const k = damp(13, dt);
      st.vx += ((dx / d) * want - st.vx) * k;
      st.vy += ((dy / d) * want - st.vy) * k;
      st.x += st.vx * dt;
      st.y += st.vy * dt;
      st.z += (26 - st.z) * damp(10, dt);
      const speed = Math.hypot(st.vx, st.vy);
      const eta = Math.max(0, d - 30) / Math.max(speed, 1);
      if (input.whirlPress && !st.catchTried && st.t > 0.02) {
        st.catchTried = true;
        st.catchArmed = eta <= diff(s).catchWindow ? 1 : 0;
      }
      if (d < 32 || d <= speed * dt * 1.4 || st.t > 2) {
        if (st.catchArmed === 1) {
          completeCatch(s);
        } else {
          st.mode = 'drag';
          st.t = 0;
          st.heat = 0;
          st.catchArmed = st.catchTried ? 0 : CATCH_GRACE;
          st.vx *= 0.22;
          st.vy *= 0.22;
          h.catchAnim = 0.16;
          emit(s, { type: 'catch', x: h.x, y: h.y, good: false });
        }
      }
      break;
    }
    case 'slam': {
      const rise = 0.36;
      const move = easeOut(st.t / SLAM_TIME);
      st.x = lerp(st.slamFromX, st.slamX, move);
      st.y = lerp(st.slamFromY, st.slamY, move);
      if (st.t < rise) st.z = lerp(26, 310, easeOut(st.t / rise));
      else st.z = 310 * Math.max(0, 1 - Math.pow((st.t - rise) / (SLAM_TIME - rise), 2));
      st.vx = 0;
      st.vy = 0;
      if (st.t >= SLAM_TIME) {
        st.x = st.slamX;
        st.y = st.slamY;
        slamImpact(s);
        st.throwHeat = 0.7;
        startRecall(s, 0.16);
      }
      break;
    }
  }

  if (st.mode !== 'slam') {
    strikeAll(s);
    deflectBolts(s);
    pullWithTide(s, dt);
    dropEmbers(s, prevX, prevY);
  }
}
