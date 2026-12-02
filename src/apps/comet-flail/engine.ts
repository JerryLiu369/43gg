/** Deterministic run simulation. Pure TypeScript: no DOM, no timers, seeded RNG only. */
import { damageEnemy, gainEnergy, nearestEnemy, restHeal } from './combat.ts';
import { ARENA_R, BOON_DEFS, BOON_IDS, DIFFICULTY_DEFS, ENCOUNTERS, HERO_R } from './content.ts';
import { addZone, boon, clampToArena, damageHero, diff, emit, heroDistance, isBoss, isTargetable, pickSpawnPoint, random, setState, spawnEnemy } from './core.ts';
import { updateEnemies, updateHusks } from './enemies.ts';
import { clamp, damp } from './mathx.ts';
import { updateStar } from './star.ts';
import type { BoonId, Checkpoint, Difficulty, EnemyKind, InputFrame, RunState } from './types.ts';

export const STEP = 1 / 120;
const HERO_SPEED = 252;
const DASH_SPEED = 940;
const DASH_TIME = 0.17;
const BANNER_TIME = 1.7;
const CLEAR_TIME = 1.5;
const TRAINING_SPOTS: Array<[number, number]> = [[230, -40], [300, 90], [190, 170]];

export function emptyInput(): InputFrame {
  return { moveX: 0, moveY: 0, aimX: 200, aimY: 0, whirlHeld: false, whirlPress: false, dashPress: false, ultPress: false };
}

export function createRun(difficulty: Difficulty, seed: number, training = false): RunState {
  const def = DIFFICULTY_DEFS[difficulty];
  const s: RunState = {
    difficulty,
    seed: seed | 0,
    rng: seed | 0,
    training,
    time: 0,
    phase: 'banner',
    phaseT: 0,
    encounter: 0,
    queue: [],
    spawnT: 0,
    hero: {
      x: 0,
      y: 120,
      vx: 0,
      vy: 0,
      hp: def.heroHp,
      maxHp: def.heroHp,
      shield: 0,
      invuln: 0,
      dashT: 0,
      dashCd: 0,
      dashX: 1,
      dashY: 0,
      energy: 0,
      facing: 1,
      walk: 0,
      throwAnim: 0,
      catchAnim: 0,
      hurtAnim: 0,
    },
    star: {
      x: -70,
      y: 140,
      z: 12,
      vx: 0,
      vy: 0,
      mode: 'drag',
      t: 0,
      heat: 0,
      throwHeat: 0,
      perfect: false,
      theta: Math.PI,
      orbit: 70,
      spin: 1,
      pending: -1,
      catchTried: false,
      catchArmed: 0,
      slamFromX: 0,
      slamFromY: 0,
      slamX: 0,
      slamY: 0,
    },
    enemies: [],
    husks: [],
    bolts: [],
    zones: [],
    shards: [],
    motes: [],
    boons: {},
    offers: [],
    score: 0,
    kills: 0,
    combo: 0,
    comboT: 0,
    bestCombo: 0,
    perfects: 0,
    catches: 0,
    damageTaken: 0,
    hitstop: 0,
    buffered: { whirlPress: false, dashPress: false, ultPress: false },
    devoured: false,
    nextId: 1,
    events: [],
  };
  if (training) {
    s.phase = 'fight';
    for (const [x, y] of TRAINING_SPOTS) spawnEnemy(s, 'dummy', x, y, 0.4);
  } else {
    startEncounter(s, 0);
  }
  return s;
}

/** Interleaves the composition so every wave mixes its kinds, with heavy bodies arriving later */
function buildQueue(s: RunState, spawns: ReadonlyArray<[EnemyKind, number]>): EnemyKind[] {
  const keyed: Array<{ kind: EnemyKind; key: number }> = [];
  for (const [kind, count] of spawns) {
    for (let i = 0; i < count; i += 1) {
      let key = (i + 0.2 + random(s) * 0.7) / count;
      if (kind === 'brute') key = 0.35 + key * 0.6;
      else if (kind !== 'imp') key = 0.08 + key * 0.9;
      keyed.push({ kind, key });
    }
  }
  keyed.sort((a, b) => a.key - b.key);
  return keyed.map((k) => k.kind);
}

export function startEncounter(s: RunState, index: number): void {
  const enc = ENCOUNTERS[index];
  s.encounter = index;
  s.phase = 'banner';
  s.phaseT = 0;
  s.spawnT = 0;
  s.enemies = [];
  s.husks = [];
  s.bolts = [];
  s.zones = [];
  s.shards = [];
  s.motes = [];
  s.offers = [];
  s.devoured = false;
  s.combo = 0;
  s.comboT = 0;
  s.hero.shield = 0;
  s.hero.invuln = 1;
  s.queue = buildQueue(s, enc.spawns);
  if (enc.boss) {
    // The guardian arrives from the far side of the terrace.
    s.hero.x = 0;
    s.hero.y = 190;
    s.star.x = -70;
    s.star.y = 210;
    s.star.mode = 'drag';
    s.star.vx = 0;
    s.star.vy = 0;
    spawnEnemy(s, enc.boss, 0, -190, BANNER_TIME + 0.5);
  }
  emit(s, { type: 'banner', encounter: index });
}

export function rollOffers(s: RunState): BoonId[] {
  const pool = BOON_IDS.filter((id) => boon(s, id) < BOON_DEFS[id].max);
  const picked: BoonId[] = [];
  if (Object.keys(s.boons).length === 0) {
    // The very first choice always includes something that visibly changes the weapon.
    const showy: BoonId[] = ['twin', 'tail', 'shard', 'nova'];
    const first = showy[Math.floor(random(s) * showy.length)];
    picked.push(first);
    pool.splice(pool.indexOf(first), 1);
  }
  while (picked.length < 3 && pool.length) {
    picked.push(pool.splice(Math.floor(random(s) * pool.length), 1)[0]);
  }
  return picked;
}

export function chooseBoon(s: RunState, id: BoonId): boolean {
  if (s.phase !== 'boon' || !s.offers.includes(id)) return false;
  s.boons[id] = boon(s, id) + 1;
  startEncounter(s, s.encounter + 1);
  return true;
}

export function makeCheckpoint(s: RunState): Checkpoint {
  return {
    version: 1,
    difficulty: s.difficulty,
    seed: s.seed,
    rng: s.rng,
    encounter: s.encounter,
    hp: s.hero.hp,
    energy: s.hero.energy,
    boons: { ...s.boons },
    score: s.score,
    kills: s.kills,
    bestCombo: s.bestCombo,
    perfects: s.perfects,
    catches: s.catches,
    damageTaken: s.damageTaken,
    time: s.time,
  };
}

export function restoreRun(cp: Checkpoint): RunState {
  const s = createRun(cp.difficulty, cp.seed);
  s.events.length = 0;
  s.rng = cp.rng;
  s.boons = { ...cp.boons };
  s.hero.hp = clamp(cp.hp, 1, s.hero.maxHp);
  s.hero.energy = clamp(cp.energy, 0, 100);
  s.score = cp.score;
  s.kills = cp.kills;
  s.bestCombo = cp.bestCombo;
  s.perfects = cp.perfects;
  s.catches = cp.catches;
  s.damageTaken = cp.damageTaken;
  s.time = cp.time;
  startEncounter(s, clamp(Math.floor(cp.encounter), 0, ENCOUNTERS.length - 1));
  return s;
}

function updateHero(s: RunState, input: InputFrame, dt: number): void {
  const h = s.hero;
  h.invuln = Math.max(0, h.invuln - dt);
  h.dashCd = Math.max(0, h.dashCd - dt);
  h.throwAnim = Math.max(0, h.throwAnim - dt);
  h.catchAnim = Math.max(0, h.catchAnim - dt);
  h.hurtAnim = Math.max(0, h.hurtAnim - dt);

  let mx = input.moveX;
  let my = input.moveY;
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }

  if (input.dashPress && h.dashCd <= 0) {
    const aimX = input.aimX - h.x;
    const aimY = input.aimY - h.y;
    const aimLen = Math.hypot(aimX, aimY) || 1;
    h.dashX = len > 0.15 ? mx / (Math.hypot(mx, my) || 1) : aimX / aimLen;
    h.dashY = len > 0.15 ? my / (Math.hypot(mx, my) || 1) : aimY / aimLen;
    h.dashT = DASH_TIME;
    h.dashCd = boon(s, 'stride') ? 0.68 : 1.05;
    h.invuln = Math.max(h.invuln, 0.3);
    emit(s, { type: 'dash', x: h.x, y: h.y });
  }

  if (h.dashT > 0) {
    h.dashT -= dt;
    h.vx = h.dashX * DASH_SPEED;
    h.vy = h.dashY * DASH_SPEED;
    if (h.dashT <= 0) {
      h.vx *= 0.2;
      h.vy *= 0.2;
      if (boon(s, 'stride')) {
        addZone(s, { kind: 'nova', x: h.x, y: h.y, maxR: 105, life: 0.3, friendly: true, dmg: 18 });
        emit(s, { type: 'nova', x: h.x, y: h.y, r: 105 });
      }
    }
  } else {
    const slow = s.star.mode === 'whirl' ? 0.68 : s.star.mode === 'slam' ? 0.25 : 1;
    const k = damp(15, dt);
    h.vx += (mx * HERO_SPEED * slow - h.vx) * k;
    h.vy += (my * HERO_SPEED * slow - h.vy) * k;
  }
  h.x += h.vx * dt;
  h.y += h.vy * dt;
  clampToArena(h, HERO_R);
  h.walk += Math.hypot(h.vx, h.vy) * dt * 0.062;
  if (h.throwAnim <= 0) {
    const dx = input.aimX - h.x;
    if (Math.abs(dx) > 14) h.facing = dx > 0 ? 1 : -1;
  }
}

function updateBolts(s: RunState, dt: number): void {
  for (let i = s.bolts.length - 1; i >= 0; i -= 1) {
    const b = s.bolts[i];
    // A killing blow on a guardian clears the whole list mid-iteration.
    if (!b) continue;
    b.life -= dt;
    if (b.friendly) {
      const boss = s.enemies.find((e) => isBoss(e.kind) && isTargetable(e));
      const target = boss ?? nearestEnemy(s, b.x, b.y, 320);
      if (target) {
        const speed = Math.hypot(b.vx, b.vy);
        const a = Math.atan2(target.y - b.y, target.x - b.x);
        const k = damp(9, dt);
        b.vx += (Math.cos(a) * speed - b.vx) * k;
        b.vy += (Math.sin(a) * speed - b.vy) * k;
      }
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    let dead = b.life <= 0 || Math.hypot(b.x, b.y) > ARENA_R + 90;
    if (!dead && b.friendly) {
      for (const e of s.enemies) {
        if (!isTargetable(e) || Math.hypot(e.x - b.x, e.y - b.y) > e.r + b.r) continue;
        damageEnemy(s, e, { dmg: b.dmg, kx: b.vx * 0.35 / e.mass, ky: b.vy * 0.35 / e.mass, heavy: b.kind === 'orb' });
        // Two reflected moon orbs are enough to knock the hound off its feet.
        if (e.kind === 'hound' && b.kind === 'orb' && e.hp > 0 && e.state !== 'stunned' && e.state !== 'roar' && e.state !== 'leap') {
          e.orbHits += 1;
          if (e.orbHits >= 2) {
            e.orbHits = 0;
            setState(e, 'stunned', 2);
            e.attack = 'none';
            emit(s, { type: 'stun', x: e.x, y: e.y });
          }
        }
        dead = true;
        break;
      }
    } else if (!dead && Math.hypot(s.hero.x - b.x, s.hero.y - b.y) < HERO_R + b.r * 0.7) {
      if (s.hero.dashT <= 0) {
        damageHero(s, b.dmg);
        dead = true;
      }
    }
    if (dead && s.bolts[i] === b) s.bolts.splice(i, 1);
  }
}

function updateZones(s: RunState, dt: number): void {
  for (let i = s.zones.length - 1; i >= 0; i -= 1) {
    const z = s.zones[i];
    z.t += dt;
    if (z.kind === 'ring') {
      z.r += z.speed * dt;
      if (!z.done && s.hero.dashT <= 0 && Math.abs(heroDistance(s, z.x, z.y) - z.r) < HERO_R * 0.9) {
        if (damageHero(s, z.dmg)) z.done = true;
      }
      if (z.r >= z.maxR) s.zones.splice(i, 1);
      continue;
    }
    if (z.kind === 'nova') {
      z.r = z.maxR * Math.min(1, z.t / (z.life * 0.6));
      if (z.friendly && !z.done) {
        for (const e of s.enemies) {
          if (!isTargetable(e) || z.hit.includes(e.id)) continue;
          const dx = e.x - z.x;
          const dy = e.y - z.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d > z.r + e.r) continue;
          z.hit.push(e.id);
          damageEnemy(s, e, { dmg: z.dmg, kx: (dx / d) * 520 / e.mass, ky: (dy / d) * 520 / e.mass });
        }
      }
    } else if (z.kind === 'burn') {
      for (const e of s.enemies) {
        if (!isTargetable(e) || z.hit.includes(e.id)) continue;
        if (Math.hypot(e.x - z.x, e.y - z.y) > z.r + e.r * 0.7) continue;
        z.hit.push(e.id);
        damageEnemy(s, e, { dmg: z.dmg, kx: 0, ky: 0, quiet: true });
      }
    }
    if (z.t >= z.life) s.zones.splice(i, 1);
  }
}

function updatePickups(s: RunState, dt: number): void {
  for (let i = s.shards.length - 1; i >= 0; i -= 1) {
    const p = s.shards[i];
    p.t += dt;
    const target = p.t > 0.14 ? nearestEnemy(s, p.x, p.y, 520) : null;
    if (target) {
      const a = Math.atan2(target.y - p.y, target.x - p.x);
      const k = damp(10, dt);
      p.vx += (Math.cos(a) * 620 - p.vx) * k;
      p.vy += (Math.sin(a) * 620 - p.vy) * k;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (target && Math.hypot(target.x - p.x, target.y - p.y) < target.r + 7) {
      damageEnemy(s, target, { dmg: 13, kx: p.vx * 0.12 / target.mass, ky: p.vy * 0.12 / target.mass, quiet: true });
      s.shards.splice(i, 1);
    } else if (p.t > 1.5) s.shards.splice(i, 1);
  }

  const h = s.hero;
  for (let i = s.motes.length - 1; i >= 0; i -= 1) {
    const m = s.motes[i];
    m.t += dt;
    const dx = h.x - m.x;
    const dy = h.y - m.y;
    const d = Math.hypot(dx, dy) || 1;
    const attract = m.kind === 'energy' ? m.t > 0.4 : d < 110 || s.phase === 'clear';
    if (attract) {
      const speed = Math.min(1100, 160 + m.t * 760);
      const k = damp(9, dt);
      m.vx += ((dx / d) * speed - m.vx) * k;
      m.vy += ((dy / d) * speed - m.vy) * k;
    } else {
      m.vx *= 1 - damp(5, dt);
      m.vy *= 1 - damp(5, dt);
    }
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    if (d < 26 && m.t > 0.2) {
      if (m.kind === 'energy') gainEnergy(s, m.value);
      else if (h.hp > 0) {
        h.hp = Math.min(h.maxHp, h.hp + m.value);
        emit(s, { type: 'heal', x: h.x, y: h.y });
      }
      s.motes.splice(i, 1);
    } else if (m.t > 9) s.motes.splice(i, 1);
  }
}

export function concurrentCap(s: RunState): number {
  const enc = ENCOUNTERS[s.encounter];
  const cap = Math.max(3, Math.round(diff(s).concurrent * enc.pace));
  // The opening wave is a warm-up on every difficulty.
  return s.encounter === 0 ? Math.min(cap, 5) : cap;
}

function updateFlow(s: RunState, dt: number): void {
  if (s.training) {
    if (s.enemies.length < TRAINING_SPOTS.length) {
      s.spawnT += dt;
      if (s.spawnT > 1.3) {
        s.spawnT = 0;
        const free = TRAINING_SPOTS.find(([x, y]) => !s.enemies.some((e) => Math.hypot(e.x - x, e.y - y) < 55));
        const spot = free ?? [pickSpawnPoint(s).x * 0.5, pickSpawnPoint(s).y * 0.5];
        spawnEnemy(s, 'dummy', spot[0], spot[1], 0.5);
      }
    }
    return;
  }

  if (s.phase === 'banner') {
    if (s.phaseT >= BANNER_TIME) {
      s.phase = 'fight';
      s.phaseT = 0;
    }
    return;
  }

  if (s.phase === 'fight') {
    if (s.queue.length) {
      const alive = s.enemies.length;
      s.spawnT -= dt;
      if (s.spawnT <= 0 && alive < concurrentCap(s)) {
        const p = pickSpawnPoint(s);
        spawnEnemy(s, s.queue.shift()!, p.x, p.y, 0.85);
        s.spawnT = s.encounter === 0 ? 0.7 : alive < 4 ? 0.16 : 0.42;
      }
    } else if (s.enemies.length === 0) {
      s.phase = 'clear';
      s.phaseT = 0;
      s.bolts.length = 0;
      s.zones = s.zones.filter((z) => z.friendly);
      emit(s, { type: 'cleared', encounter: s.encounter });
    }
    return;
  }

  if (s.phase === 'clear' && s.phaseT >= CLEAR_TIME) {
    s.phaseT = 0;
    if (s.encounter >= ENCOUNTERS.length - 1) {
      s.phase = 'victory';
      s.score += Math.round(s.hero.hp * 40);
      emit(s, { type: 'victory' });
    } else {
      restHeal(s);
      s.offers = rollOffers(s);
      s.phase = 'boon';
    }
  }
}

export function stepGame(s: RunState, rawInput: InputFrame, dt = STEP): void {
  if (s.phase === 'boon' || s.phase === 'victory' || s.phase === 'defeat') {
    s.phaseT += dt;
    if (s.phase === 'defeat') updateHusks(s, dt);
    return;
  }

  // Presses made during a hit freeze are kept and delivered on the first live step.
  const b = s.buffered;
  b.whirlPress ||= rawInput.whirlPress;
  b.dashPress ||= rawInput.dashPress;
  b.ultPress ||= rawInput.ultPress;
  if (s.hitstop > 0) {
    s.hitstop = Math.max(0, s.hitstop - dt);
    return;
  }
  const input: InputFrame = { ...rawInput, ...b };
  b.whirlPress = false;
  b.dashPress = false;
  b.ultPress = false;

  s.time += dt;
  s.phaseT += dt;
  if (s.comboT > 0) {
    s.comboT -= dt;
    if (s.comboT <= 0) s.combo = 0;
  }

  updateHero(s, input, dt);
  updateStar(s, input, dt);
  updateEnemies(s, dt);
  updateHusks(s, dt);
  updateBolts(s, dt);
  updateZones(s, dt);
  updatePickups(s, dt);
  if ((s.phase as RunState['phase']) !== 'defeat') updateFlow(s, dt);
}
