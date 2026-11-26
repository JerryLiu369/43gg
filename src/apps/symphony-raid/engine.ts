import {
  ARENA_CENTER,
  ARENA_RADIUS,
  DIFFICULTY_DEFS,
  ENCOUNTER_DEFS,
  FIXED_DT,
  HERO_CLASS_ORDER,
  HERO_DEFS,
  LOOP_DURATION_SEC,
  MAX_ACTIVE_ECHOES,
  MAX_LOOP_TICKS,
  type OnboardingStep,
} from './content.ts';
import type {
  BossArchetypeId,
  BossState,
  EchoInputFrame,
  EncounterDef,
  HeroActor,
  HeroClassId,
  LivePlayerInput,
  MinionKind,
  Projectile,
  RaidDifficulty,
  RaidOutcome,
  RaidRunState,
  RaidSummarySnapshot,
  RecordedEcho,
} from './types.ts';

export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function angleDiff(a: number, b: number): number {
  return normalizeAngle(a - b);
}

function clampToArena(x: number, y: number, margin: number): { x: number; y: number } {
  const dx = x - ARENA_CENTER;
  const dy = y - ARENA_CENTER;
  const dist = Math.hypot(dx, dy);
  const maxR = Math.max(20, ARENA_RADIUS - margin);
  if (dist <= maxR || dist === 0) return { x, y };
  const s = maxR / dist;
  return {
    x: ARENA_CENTER + dx * s,
    y: ARENA_CENTER + dy * s,
  };
}

export function getEncounterDef(index: number, endlessEncore = 0): EncounterDef {
  const base =
    ENCOUNTER_DEFS[clamp(Math.floor(index), 0, ENCOUNTER_DEFS.length - 1)] ??
    ENCOUNTER_DEFS[0];
  if (endlessEncore <= 0) return base;
  const scale = 1 + endlessEncore * 0.28;
  return {
    ...base,
    name: `${base.name} · 返场 +${endlessEncore}`,
    bossMaxHp: Math.round(base.bossMaxHp * scale),
  };
}

export function pickNextRecommendedClass(echoes: ReadonlyArray<RecordedEcho>): HeroClassId {
  const used = new Set(echoes.map((e) => e.heroClass));
  for (const cls of HERO_CLASS_ORDER) {
    if (!used.has(cls)) return cls;
  }
  return HERO_CLASS_ORDER[echoes.length % HERO_CLASS_ORDER.length] ?? 'bastion';
}

function createHeroActor(
  uid: string,
  slotIndex: number,
  heroClass: HeroClassId,
  isEcho: boolean,
  hpMult: number,
): HeroActor {
  const def = HERO_DEFS[heroClass];
  const maxHp = Math.round(def.maxHp * hpMult);
  // Slight angular offset if multiple echoes share a class so they don't overlap identically
  const slotJitterX = (slotIndex - 1.5) * 14;
  const pos = clampToArena(def.spawnPos.x + slotJitterX, def.spawnPos.y, def.radius + 6);
  return {
    uid,
    slotIndex,
    heroClass,
    isEcho,
    x: pos.x,
    y: pos.y,
    vx: 0,
    vy: 0,
    aimX: 0,
    aimY: -1,
    radius: def.radius,
    hp: maxHp,
    maxHp,
    downed: false,
    revivedCount: 0,
    aegisSavedUsed: false,
    threat: heroClass === 'bastion' ? 120 : 25,
    attackTimer: 0.2,
    attackAnimTimer: 0,
    castAnimTimer: 0,
    skillCooldown: 0,
    skillActiveTimer: 0,
    dashTimer: 0,
    dashVx: 0,
    dashVy: 0,
    invulnTimer: 0.5,
    hitFlashTimer: 0,
    gaitPhase: 0,
    damageDealt: 0,
    healingDone: 0,
  };
}

function createBossState(
  encounter: EncounterDef,
  bossHpMult: number,
): BossState {
  const maxHp = Math.round(encounter.bossMaxHp * bossHpMult);
  return {
    archetype: encounter.id,
    x: ARENA_CENTER,
    y: 285,
    vx: 0,
    vy: 0,
    facingAngle: Math.PI / 2,
    targetUid: null,
    hp: maxHp,
    maxHp,
    trailHp: maxHp,
    radius: encounter.bossRadius,
    phase: 1,
    armorBrokenTimer: 0,
    sealsActive: false,
    sealsCompleted: false,
    sealSyncProgress: 0,
    seals: [
      {
        id: 'west',
        x: 268,
        y: 500,
        radius: 54,
        occupied: false,
        occupantClass: null,
      },
      {
        id: 'east',
        x: 732,
        y: 500,
        radius: 54,
        occupied: false,
        occupantClass: null,
      },
    ],
    soakMeteor: {
      active: false,
      x: ARENA_CENTER,
      y: 560,
      radius: 124,
      timer: 0,
      maxTimer: 1.8,
      totalDamage: 144,
      heroesInside: 0,
    },
    beam: {
      active: false,
      phase: 'telegraph',
      originX: ARENA_CENTER,
      originY: 285,
      angle: Math.PI / 2,
      angularSpeed: 0,
      beamCount: 1,
      width: 44,
      length: 760,
      timer: 0,
      maxTimer: 1.1,
      reflectedByUid: null,
    },
    laneWaves: [],
    meleeWindupTimer: 0,
    meleeSlashTimer: 0,
    meleeAngle: Math.PI / 2,
    castAnimTimer: 0,
    actionCooldown: 2.6,
    patternStep: 0,
    warmupTimer: 2.2,
    hitFlashTimer: 0,
    overchargeBuffTimer: 0,
  };
}

function populateLoopArena(run: RaidRunState): void {
  const diff = DIFFICULTY_DEFS[run.difficulty];
  const encounter = getEncounterDef(run.encounterIndex, run.endlessEncore);

  const heroes: HeroActor[] = [];
  for (let i = 0; i < run.echoes.length; i++) {
    const echo = run.echoes[i];
    heroes.push(
      createHeroActor(
        `echo_${i}_${echo.heroClass}`,
        i,
        echo.heroClass,
        true,
        diff.heroHpMult,
      ),
    );
  }
  heroes.push(
    createHeroActor(
      `live_${run.loopIndex}_${run.activeClass}`,
      run.echoes.length,
      run.activeClass,
      false,
      diff.heroHpMult,
    ),
  );

  run.tick = 0;
  run.currentRecording = [];
  run.heroes = heroes;
  run.boss = createBossState(encounter, diff.bossHpMult);
  run.minions = [];
  run.zones = [];
  run.projectiles = [];
  run.nextEntityId = 1;
  run.hitstopTimer = 0;
  run.cameraShake = 0;
  run.defeatBeatTimer = 0;
}

export function createRaidRun(
  encounterIndex = 0,
  difficulty: RaidDifficulty = 'standard',
  seed = 20261125,
  endlessEncore = 0,
  initialClass: HeroClassId = 'bastion',
): RaidRunState {
  const diff = DIFFICULTY_DEFS[difficulty];
  const run: RaidRunState = {
    seed: seed >>> 0,
    difficulty,
    encounterIndex: clamp(Math.floor(encounterIndex), 0, ENCOUNTER_DEFS.length - 1),
    endlessEncore: Math.max(0, Math.floor(endlessEncore)),
    outcome: 'playing',
    tick: 0,
    loopIndex: 0,
    loopBudget: diff.loopBudget,
    activeClass: initialClass,
    echoes: [],
    currentRecording: [],
    heroes: [],
    boss: createBossState(getEncounterDef(encounterIndex, endlessEncore), diff.bossHpMult),
    minions: [],
    zones: [],
    projectiles: [],
    nextEntityId: 1,
    hitstopTimer: 0,
    cameraShake: 0,
    rewindAnimTimer: 0,
    defeatBeatTimer: 0,
    score: 0,
    totalLoopsCommitted: 0,
    totalSealsBroken: 0,
    totalCausalRevives: 0,
    totalGateSplits: 0,
    totalReflectedBeams: 0,
    events: [],
    summary: null,
  };
  populateLoopArena(run);
  return run;
}

export function getLiveHero(run: RaidRunState): HeroActor | null {
  for (let i = run.heroes.length - 1; i >= 0; i--) {
    if (!run.heroes[i].isEcho) return run.heroes[i];
  }
  return run.heroes[0] ?? null;
}

export function switchPreLoopClass(run: RaidRunState, nextClass: HeroClassId): void {
  if (run.outcome !== 'playing') return;
  run.activeClass = nextClass;
  populateLoopArena(run);
}

function buildSummary(
  run: RaidRunState,
  outcome: 'victory' | 'defeat',
  bestScore: number,
): RaidSummarySnapshot {
  const encounter = getEncounterDef(run.encounterIndex, run.endlessEncore);
  const loopsUsed = Math.min(run.loopBudget, run.totalLoopsCommitted + (outcome === 'victory' ? 1 : 0));
  const clearTimeSec = Number((run.tick * FIXED_DT).toFixed(1));
  const hpPct =
    outcome === 'victory'
      ? 0
      : Math.max(1, Math.round((Math.max(0, run.boss.hp) / run.boss.maxHp) * 100));

  const finalScore = Math.max(0, Math.round(run.score));
  return {
    outcome,
    encounterIndex: run.encounterIndex,
    encounterName: encounter.name,
    endlessEncore: run.endlessEncore,
    difficulty: run.difficulty,
    loopsUsed,
    loopBudget: run.loopBudget,
    clearTimeSec,
    bossHpRemainingPct: hpPct,
    score: finalScore,
    bestScore: Math.max(bestScore, finalScore),
    sealsBroken: run.totalSealsBroken,
    causalRevives: run.totalCausalRevives,
    gateAmplifications: run.totalGateSplits,
  };
}

export function commitCurrentLoopAndRewind(
  run: RaidRunState,
  bestScore = 0,
  nextClassOverride?: HeroClassId,
): RaidOutcome {
  if (run.outcome === 'victory' || run.outcome === 'defeat') return run.outcome;

  const recordedFrames = run.currentRecording.slice(0, MAX_LOOP_TICKS);
  const newEcho: RecordedEcho = {
    slotIndex: run.echoes.length,
    heroClass: run.activeClass,
    frames: recordedFrames,
    recordedUntilTick: recordedFrames.length,
  };

  run.totalLoopsCommitted += 1;

  // Check if player exhausted all loop budget without defeating the Boss
  if (run.totalLoopsCommitted >= run.loopBudget) {
    // Still push the echo so inspection is truthful, then finalize defeat
    if (run.echoes.length < MAX_ACTIVE_ECHOES) {
      run.echoes.push(newEcho);
    }
    run.outcome = 'defeat';
    run.summary = buildSummary(run, 'defeat', bestScore);
    run.events.push({
      type: 'raid_defeat',
      x: run.boss.x,
      y: run.boss.y,
    });
    return run.outcome;
  }

  // Keep up to MAX_ACTIVE_ECHOES (3 past echoes + 1 live hero = 4 full party)
  const sameClassIdx = run.echoes.findIndex((e) => e.heroClass === newEcho.heroClass);
  if (run.echoes.length < MAX_ACTIVE_ECHOES) {
    run.echoes.push(newEcho);
  } else if (sameClassIdx >= 0) {
    newEcho.slotIndex = sameClassIdx;
    run.echoes[sameClassIdx] = newEcho;
  } else {
    run.echoes.shift();
    run.echoes.push(newEcho);
    run.echoes.forEach((e, idx) => {
      e.slotIndex = idx;
    });
  }

  run.loopIndex += 1;
  run.activeClass = nextClassOverride ?? pickNextRecommendedClass(run.echoes);
  run.rewindAnimTimer = 0.55;
  run.events.push({
    type: 'loop_rewind',
    x: ARENA_CENTER,
    y: ARENA_CENTER,
    heroClass: run.activeClass,
  });
  populateLoopArena(run);
  return run.outcome;
}

export function undoLastEcho(run: RaidRunState): boolean {
  if (run.echoes.length === 0) return false;
  const popped = run.echoes.pop()!;
  run.totalLoopsCommitted = Math.max(0, run.totalLoopsCommitted - 1);
  run.loopIndex = Math.max(0, run.loopIndex - 1);
  run.activeClass = popped.heroClass;
  run.outcome = 'playing';
  run.summary = null;
  run.rewindAnimTimer = 0.4;
  populateLoopArena(run);
  return true;
}

export function advanceToNextEncounter(
  prevRun: RaidRunState,
  nextSeed = (prevRun.seed + 104729) >>> 0,
): RaidRunState {
  if (prevRun.encounterIndex + 1 < ENCOUNTER_DEFS.length) {
    return createRaidRun(
      prevRun.encounterIndex + 1,
      prevRun.difficulty,
      nextSeed,
      0,
      'bastion',
    );
  }
  return createRaidRun(
    ENCOUNTER_DEFS.length - 1,
    prevRun.difficulty,
    nextSeed,
    prevRun.endlessEncore + 1,
    'bastion',
  );
}

/**
 * Smart Auto-Guard AI for Echoes past their early-commit tick (`tick >= recordedUntilTick`).
 * Holds tactical formation, helps soak meteors or step on open seals, and fires at the Boss.
 */
function computeAutoGuardFrame(
  run: RaidRunState,
  hero: HeroActor,
): EchoInputFrame {
  const boss = run.boss;
  let targetX = hero.x;
  let targetY = hero.y;

  // Priority 1: If Soak Meteor is active and nearby, stack inside to help soak!
  if (boss.soakMeteor.active) {
    const dSoak = Math.hypot(boss.soakMeteor.x - hero.x, boss.soakMeteor.y - hero.y);
    if (dSoak < 320 && dSoak > 36) {
      targetX = boss.soakMeteor.x;
      targetY = boss.soakMeteor.y;
    }
  } else if (boss.sealsActive && !boss.sealsCompleted) {
    // Priority 2: If standing near an unoccupied seal, hold that seal!
    for (const seal of boss.seals) {
      const dSeal = Math.hypot(seal.x - hero.x, seal.y - hero.y);
      if (dSeal < 140 && (!seal.occupied || seal.occupantClass === hero.heroClass)) {
        targetX = seal.x;
        targetY = seal.y;
        break;
      }
    }
  } else {
    // Priority 3: Maintain ideal range for class
    const dBoss = Math.hypot(boss.x - hero.x, boss.y - hero.y);
    const idealDist = hero.heroClass === 'bastion' ? 105 : 230;
    if (Math.abs(dBoss - idealDist) > 35 && dBoss > 1) {
      const dir = dBoss > idealDist ? 1 : -1;
      targetX = hero.x + ((boss.x - hero.x) / dBoss) * 60 * dir;
      targetY = hero.y + ((boss.y - hero.y) / dBoss) * 60 * dir;
    }
  }

  let mx = 0;
  let my = 0;
  const moveDx = targetX - hero.x;
  const moveDy = targetY - hero.y;
  const moveDist = Math.hypot(moveDx, moveDy);
  if (moveDist > 8) {
    mx = moveDx / moveDist;
    my = moveDy / moveDist;
  }

  const aimDx = boss.x - hero.x;
  const aimDy = boss.y - hero.y;
  const aimLen = Math.hypot(aimDx, aimDy) || 1;

  const shouldUseSkill =
    hero.skillCooldown <= 0 &&
    !hero.downed &&
    (hero.heroClass === 'bastion'
      ? boss.beam.active || Math.hypot(boss.x - hero.x, boss.y - hero.y) < 165
      : hero.heroClass === 'cantor'
        ? run.heroes.some((h) => h.downed || h.hp < h.maxHp * 0.75)
        : true);

  return {
    mx,
    my,
    ax: aimDx / aimLen,
    ay: aimDy / aimLen,
    skill: shouldUseSkill,
  };
}

function getVulnerabilityMultiplierAt(
  run: RaidRunState,
  x: number,
  y: number,
  targetRadius: number,
): number {
  let mult = 1;
  for (const z of run.zones) {
    if (z.kind === 'vuln_trap') {
      if (Math.hypot(x - z.x, y - z.y) <= z.radius + targetRadius) {
        mult = Math.max(mult, 1.35);
      }
    }
  }
  return mult;
}

function isHeroInsideSanctum(run: RaidRunState, hero: HeroActor): boolean {
  for (const z of run.zones) {
    if (z.kind === 'sanctum_chorus') {
      if (Math.hypot(hero.x - z.x, hero.y - z.y) <= z.radius + hero.radius * 0.5) {
        return true;
      }
    }
  }
  return false;
}

function damageBoss(
  run: RaidRunState,
  rawDamage: number,
  sourceHero: HeroActor | null,
  isCrit = false,
): number {
  const boss = run.boss;
  if (boss.hp <= 0 || run.outcome !== 'playing') return 0;

  let mult = getVulnerabilityMultiplierAt(run, boss.x, boss.y, boss.radius);
  if (boss.armorBrokenTimer > 0) {
    mult *= 2.0;
  }
  const dealt = Math.max(1, Math.round(rawDamage * mult));
  boss.hp = Math.max(0, boss.hp - dealt);
  boss.hitFlashTimer = 0.06;

  if (sourceHero) {
    sourceHero.damageDealt += dealt;
    const threatMult = sourceHero.heroClass === 'bastion' ? 4.5 : 0.7;
    sourceHero.threat += dealt * threatMult;
  }

  run.score += Math.round(dealt * (isCrit ? 1.25 : 1.0));

  // Archon Phase 2 transition at 50% HP
  if (boss.archetype === 'archon' && boss.phase === 1 && boss.hp > 0 && boss.hp <= boss.maxHp * 0.5) {
    boss.phase = 2;
    boss.x = ARENA_CENTER;
    boss.y = ARENA_CENTER - 30;
    boss.sealsActive = true;
    boss.sealsCompleted = false;
    boss.sealSyncProgress = 0;
    boss.actionCooldown = 1.4;
    run.hitstopTimer = 0.08;
    run.cameraShake = Math.max(run.cameraShake, 0.9);
    run.events.push({
      type: 'boss_phase_break',
      x: boss.x,
      y: boss.y,
    });
  }

  return dealt;
}

function applyDamageToHero(
  run: RaidRunState,
  hero: HeroActor,
  rawDamage: number,
  fromX: number,
  fromY: number,
  bypassShield = false,
): number {
  if (hero.downed || hero.invulnTimer > 0 || run.outcome !== 'playing') return 0;

  let dmg = rawDamage;

  if (!bypassShield) {
    // Direct Bastion Aegis Shield
    if (hero.heroClass === 'bastion' && hero.skillActiveTimer > 0) {
      dmg *= 0.2;
    } else {
      // Protected behind an active Bastion Aegis Shield in ANY timeline!
      for (const ally of run.heroes) {
        if (
          ally.uid !== hero.uid &&
          !ally.downed &&
          ally.heroClass === 'bastion' &&
          ally.skillActiveTimer > 0
        ) {
          const dBastionFromSrc = Math.hypot(ally.x - fromX, ally.y - fromY);
          const dHeroFromSrc = Math.hypot(hero.x - fromX, hero.y - fromY);
          const dBetween = Math.hypot(hero.x - ally.x, hero.y - ally.y);
          if (dHeroFromSrc > dBastionFromSrc && dBetween < 210) {
            dmg *= 0.4;
            break;
          }
        }
      }
    }
  }

  const finalDmg = Math.max(1, Math.round(dmg));
  hero.hp -= finalDmg;
  hero.hitFlashTimer = 0.08;
  hero.invulnTimer = 0.28;

  if (!hero.isEcho) {
    run.cameraShake = Math.max(run.cameraShake, 0.38);
    run.events.push({
      type: 'player_hurt',
      x: hero.x,
      y: hero.y,
      value: finalDmg,
      heroClass: hero.heroClass,
    });
  }

  if (hero.hp <= 0) {
    const diff = DIFFICULTY_DEFS[run.difficulty];
    if (diff.freeAegisSave && !hero.aegisSavedUsed) {
      hero.aegisSavedUsed = true;
      hero.hp = Math.round(hero.maxHp * 0.4);
      hero.invulnTimer = 1.2;
      return finalDmg;
    }
    hero.hp = 0;
    hero.downed = true;
    hero.skillActiveTimer = 0;
    hero.threat *= 0.25;
    run.events.push({
      type: 'hero_downed',
      x: hero.x,
      y: hero.y,
      heroClass: hero.heroClass,
    });
  }

  return finalDmg;
}

function spawnProjectile(
  run: RaidRunState,
  proj: Omit<Projectile, 'id'>,
): Projectile {
  const created: Projectile = {
    ...proj,
    id: run.nextEntityId++,
  };
  run.projectiles.push(created);
  return created;
}

function spawnMinion(
  run: RaidRunState,
  kind: MinionKind,
  x: number,
  y: number,
  orbitAngle = 0,
): void {
  const diff = DIFFICULTY_DEFS[run.difficulty];
  const livingMinions = run.minions.filter((m) => m.koTimer <= 0).length;
  if (livingMinions >= diff.concurrentAttackerCap + 1) return;

  const pos = clampToArena(x, y, 26);
  const maxHp = kind === 'bulwark' ? 150 : kind === 'orbiter' ? 110 : 85;
  run.minions.push({
    id: run.nextEntityId++,
    kind,
    x: pos.x,
    y: pos.y,
    vx: 0,
    vy: 0,
    hp: Math.round(maxHp * diff.bossHpMult),
    maxHp: Math.round(maxHp * diff.bossHpMult),
    radius: kind === 'bulwark' ? 22 : 16,
    attackTimer: 1.4,
    windupTimer: 0,
    orbitAngle,
    hitFlashTimer: 0,
    koTimer: 0,
  });
}

function executeHeroSkill(run: RaidRunState, hero: HeroActor): void {
  const def = HERO_DEFS[hero.heroClass];
  hero.skillCooldown = def.skillCooldown;
  hero.castAnimTimer = 0.54;
  run.events.push({
    type: 'hero_skill',
    x: hero.x,
    y: hero.y,
    heroClass: hero.heroClass,
  });

  if (hero.heroClass === 'bastion') {
    hero.skillActiveTimer = def.skillDuration;
    hero.threat += 480;
    // Taunt shockwave pulse
    const dBoss = Math.hypot(run.boss.x - hero.x, run.boss.y - hero.y);
    if (dBoss <= 210 + run.boss.radius) {
      damageBoss(run, 34, hero, false);
    }
    return;
  }

  if (hero.heroClass === 'marksman') {
    hero.skillActiveTimer = def.skillDuration;
    hero.invulnTimer = Math.max(hero.invulnTimer, 0.34);
    const dashDirX = Math.abs(hero.vx) + Math.abs(hero.vy) > 10
      ? hero.vx / Math.hypot(hero.vx, hero.vy)
      : hero.aimX;
    const dashDirY = Math.abs(hero.vx) + Math.abs(hero.vy) > 10
      ? hero.vy / Math.hypot(hero.vx, hero.vy)
      : hero.aimY;
    hero.dashTimer = 0.2;
    hero.dashVx = dashDirX * 760;
    hero.dashVy = dashDirY * 760;

    const baseAngle = Math.atan2(run.boss.y - hero.y, run.boss.x - hero.x);
    for (let i = -2; i <= 2; i++) {
      const a = baseAngle + i * 0.14;
      spawnProjectile(run, {
        friendly: true,
        sourceUid: hero.uid,
        heroClass: 'marksman',
        kind: 'arrow',
        x: hero.x + Math.cos(a) * 18,
        y: hero.y + Math.sin(a) * 18,
        vx: Math.cos(a) * 720,
        vy: Math.sin(a) * 720,
        radius: 6,
        damage: 18,
        pierceLeft: 1,
        life: 1.1,
        color: def.color,
        isCrit: false,
        amplifiedGateIds: [],
      });
    }

    // Plant Vulnerability Trap near Boss or forward aim
    const trapPos = clampToArena(
      hero.x + Math.cos(baseAngle) * Math.min(240, Math.hypot(run.boss.x - hero.x, run.boss.y - hero.y)),
      hero.y + Math.sin(baseAngle) * Math.min(240, Math.hypot(run.boss.x - hero.x, run.boss.y - hero.y)),
      40,
    );
    run.zones.push({
      id: run.nextEntityId++,
      kind: 'vuln_trap',
      ownerUid: hero.uid,
      x: trapPos.x,
      y: trapPos.y,
      angle: 0,
      radius: 120,
      halfWidth: 120,
      timer: 5.0,
      maxTimer: 5.0,
    });
    return;
  }

  if (hero.heroClass === 'cantor') {
    hero.skillActiveTimer = def.skillDuration;
    // Anchor sanctuary slightly toward any downed or injured ally within reach!
    let cx = hero.x;
    let cy = hero.y;
    const downedAlly = run.heroes.find(
      (h) => h.uid !== hero.uid && h.downed && Math.hypot(h.x - hero.x, h.y - hero.y) <= 230,
    );
    if (downedAlly) {
      cx = (hero.x + downedAlly.x) * 0.5;
      cy = (hero.y + downedAlly.y) * 0.5;
    }
    const pos = clampToArena(cx, cy, 40);
    run.zones.push({
      id: run.nextEntityId++,
      kind: 'sanctum_chorus',
      ownerUid: hero.uid,
      x: pos.x,
      y: pos.y,
      angle: 0,
      radius: 168,
      halfWidth: 168,
      timer: def.skillDuration,
      maxTimer: def.skillDuration,
    });
    return;
  }

  if (hero.heroClass === 'arcanist') {
    hero.skillActiveTimer = def.skillDuration;
    const aimAngle = Math.atan2(hero.aimY, hero.aimX);
    const gatePos = clampToArena(
      hero.x + Math.cos(aimAngle) * 76,
      hero.y + Math.sin(aimAngle) * 76,
      36,
    );
    run.zones.push({
      id: run.nextEntityId++,
      kind: 'refraction_gate',
      ownerUid: hero.uid,
      x: gatePos.x,
      y: gatePos.y,
      angle: aimAngle,
      radius: 86,
      halfWidth: 86,
      timer: def.skillDuration,
      maxTimer: def.skillDuration,
    });
  }
}

function executeHeroBasicAttack(run: RaidRunState, hero: HeroActor): void {
  const def = HERO_DEFS[hero.heroClass];
  const boss = run.boss;

  // Choose nearest target (prioritize Bulwark totem if in range for ranged classes, else Boss)
  let targetX = boss.x;
  let targetY = boss.y;
  let bestDist = Math.hypot(boss.x - hero.x, boss.y - hero.y) - boss.radius;

  for (const m of run.minions) {
    if (m.koTimer > 0) continue;
    const dm = Math.hypot(m.x - hero.x, m.y - hero.y) - m.radius;
    if (dm < bestDist && dm <= def.attackRange) {
      bestDist = dm;
      targetX = m.x;
      targetY = m.y;
    }
  }

  if (bestDist > def.attackRange) return;

  const angle = Math.atan2(targetY - hero.y, targetX - hero.x);
  hero.attackAnimTimer =
    hero.heroClass === 'bastion'
      ? 0.42
      : hero.heroClass === 'marksman'
        ? 0.27
        : 0.36;

  if (hero.heroClass === 'bastion') {
    // Melee cleave + high Threat generation
    const dBoss = Math.hypot(boss.x - hero.x, boss.y - hero.y) - boss.radius;
    if (dBoss <= def.attackRange) {
      damageBoss(run, def.attackDamage, hero, false);
      hero.threat += 310;
    }
    for (const m of run.minions) {
      if (m.koTimer > 0) continue;
      if (Math.hypot(m.x - hero.x, m.y - hero.y) <= def.attackRange + m.radius) {
        m.hp -= def.attackDamage;
        m.hitFlashTimer = 0.06;
        if (m.hp <= 0) m.koTimer = 0.3;
      }
    }
    run.events.push({
      type: 'hero_attack',
      x: hero.x + Math.cos(angle) * 34,
      y: hero.y + Math.sin(angle) * 34,
      heroClass: 'bastion',
    });
    return;
  }

  if (hero.heroClass === 'marksman') {
    spawnProjectile(run, {
      friendly: true,
      sourceUid: hero.uid,
      heroClass: 'marksman',
      kind: 'arrow',
      x: hero.x + Math.cos(angle) * 18,
      y: hero.y + Math.sin(angle) * 18,
      vx: Math.cos(angle) * 700,
      vy: Math.sin(angle) * 700,
      radius: 5.5,
      damage: def.attackDamage,
      pierceLeft: 0,
      life: 1.0,
      color: def.color,
      isCrit: false,
      amplifiedGateIds: [],
    });
    return;
  }

  if (hero.heroClass === 'cantor') {
    spawnProjectile(run, {
      friendly: true,
      sourceUid: hero.uid,
      heroClass: 'cantor',
      kind: 'grace_bolt',
      x: hero.x + Math.cos(angle) * 18,
      y: hero.y + Math.sin(angle) * 18,
      vx: Math.cos(angle) * 580,
      vy: Math.sin(angle) * 580,
      radius: 6.5,
      damage: def.attackDamage,
      pierceLeft: 0,
      life: 1.1,
      color: def.color,
      isCrit: false,
      amplifiedGateIds: [],
    });

    // Passive heal to lowest-HP living damaged ally
    let injured: HeroActor | null = null;
    let lowestRatio = 0.999;
    for (const ally of run.heroes) {
      if (ally.downed) continue;
      if (Math.hypot(ally.x - hero.x, ally.y - hero.y) > 450) continue;
      const ratio = ally.hp / ally.maxHp;
      if (ratio < lowestRatio) {
        lowestRatio = ratio;
        injured = ally;
      }
    }
    if (injured) {
      const heal = Math.min(injured.maxHp - injured.hp, 18);
      injured.hp += heal;
      hero.healingDone += heal;
    }
    return;
  }

  if (hero.heroClass === 'arcanist') {
    const bonusExec = boss.armorBrokenTimer > 0 ? 1.4 : 1.0;
    spawnProjectile(run, {
      friendly: true,
      sourceUid: hero.uid,
      heroClass: 'arcanist',
      kind: 'star_orb',
      x: hero.x + Math.cos(angle) * 20,
      y: hero.y + Math.sin(angle) * 20,
      vx: Math.cos(angle) * 540,
      vy: Math.sin(angle) * 540,
      radius: 8.5,
      damage: Math.round(def.attackDamage * bonusExec),
      pierceLeft: 2,
      life: 1.25,
      color: def.color,
      isCrit: false,
      amplifiedGateIds: [],
    });
  }
}

function updateZones(run: RaidRunState, dt: number): void {
  for (let i = run.zones.length - 1; i >= 0; i--) {
    const z = run.zones[i];
    z.timer -= dt;
    if (z.kind === 'sanctum_chorus') {
      const owner = run.heroes.find((h) => h.uid === z.ownerUid) ?? null;
      for (const h of run.heroes) {
        const d = Math.hypot(h.x - z.x, h.y - z.y);
        if (d <= z.radius + h.radius * 0.5) {
          if (h.downed) {
            // CAUSAL REVIVAL: Rescues downed past Echo or player!
            h.downed = false;
            h.hp = Math.round(h.maxHp * 0.5);
            h.invulnTimer = 1.0;
            h.revivedCount += 1;
            h.threat += h.heroClass === 'bastion' ? 260 : 40;
            run.totalCausalRevives += 1;
            run.score += 280;
            run.events.push({
              type: 'causal_revive',
              x: h.x,
              y: h.y,
              heroClass: h.heroClass,
            });
          } else if (h.hp < h.maxHp) {
            const heal = Math.min(h.maxHp - h.hp, 42 * dt);
            h.hp += heal;
            if (owner) owner.healingDone += heal;
          }
        }
      }
    }
    if (z.timer <= 0) {
      run.zones.splice(i, 1);
    }
  }
}

function checkRefractionGatesForProjectile(run: RaidRunState, p: Projectile): void {
  if (!p.friendly) return;
  for (const z of run.zones) {
    if (z.kind !== 'refraction_gate') continue;
    if (p.amplifiedGateIds.includes(z.id)) continue;

    // Gate line segment perpendicular to z.angle
    const perpX = -Math.sin(z.angle);
    const perpY = Math.cos(z.angle);
    const relX = p.x - z.x;
    const relY = p.y - z.y;
    const alongNormal = Math.abs(relX * Math.cos(z.angle) + relY * Math.sin(z.angle));
    const alongGate = Math.abs(relX * perpX + relY * perpY);

    if (alongNormal <= 18 && alongGate <= z.halfWidth) {
      p.amplifiedGateIds.push(z.id);
      p.damage = Math.round(p.damage * 1.45);
      p.color = '#FDE047';

      const speed = Math.hypot(p.vx, p.vy) || 620;
      const baseAngle = Math.atan2(p.vy, p.vx);
      for (const spread of [-0.21, 0.21]) {
        const a = baseAngle + spread;
        spawnProjectile(run, {
          friendly: true,
          sourceUid: p.sourceUid,
          heroClass: p.heroClass,
          kind: p.kind,
          x: p.x,
          y: p.y,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          radius: p.radius,
          damage: p.damage,
          pierceLeft: p.pierceLeft,
          life: p.life,
          color: '#F472B6',
          isCrit: p.isCrit,
          amplifiedGateIds: [...p.amplifiedGateIds],
        });
      }
      run.totalGateSplits += 1;
      run.score += 35;
      run.events.push({
        type: 'gate_split',
        x: p.x,
        y: p.y,
      });
    }
  }
}

function updateProjectiles(run: RaidRunState, dt: number): void {
  const boss = run.boss;

  for (let i = run.projectiles.length - 1; i >= 0; i--) {
    const p = run.projectiles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;

    if (
      p.life <= 0 ||
      Math.hypot(p.x - ARENA_CENTER, p.y - ARENA_CENTER) > ARENA_RADIUS + 45
    ) {
      run.projectiles.splice(i, 1);
      continue;
    }

    if (p.friendly) {
      checkRefractionGatesForProjectile(run, p);

      let consumed = false;
      // Check minions first
      for (const m of run.minions) {
        if (m.koTimer > 0) continue;
        if (Math.hypot(p.x - m.x, p.y - m.y) <= p.radius + m.radius) {
          const mult = getVulnerabilityMultiplierAt(run, m.x, m.y, m.radius);
          m.hp -= Math.round(p.damage * mult);
          m.hitFlashTimer = 0.06;
          if (m.hp <= 0) {
            m.koTimer = 0.32;
            run.score += 60;
          }
          if (p.pierceLeft > 0) {
            p.pierceLeft -= 1;
          } else {
            consumed = true;
          }
          break;
        }
      }

      if (!consumed && boss.hp > 0) {
        const dBoss = Math.hypot(p.x - boss.x, p.y - boss.y);
        if (dBoss <= p.radius + boss.radius) {
          const sourceHero = run.heroes.find((h) => h.uid === p.sourceUid) ?? null;
          let dmg = p.damage;
          let isCrit = p.isCrit;

          // Marksman Backstab Passive: hitting Boss's exposed rear arc -> 2.2x Crit!
          if (p.heroClass === 'marksman') {
            const hitFromAngle = Math.atan2(p.y - boss.y, p.x - boss.x);
            const diffFromFront = Math.abs(angleDiff(hitFromAngle, boss.facingAngle));
            if (diffFromFront > Math.PI * 0.54) {
              dmg = Math.round(dmg * 2.2);
              isCrit = true;
              run.events.push({
                type: 'backstab_crit',
                x: p.x,
                y: p.y,
                value: dmg,
              });
            }
          }

          damageBoss(run, dmg, sourceHero, isCrit);
          consumed = true;
        }
      }

      if (consumed) {
        run.projectiles.splice(i, 1);
      }
    } else {
      // Enemy projectile: check Bastion Aegis Shield reflection first!
      let reflected = false;
      for (const h of run.heroes) {
        if (h.downed) continue;
        if (h.heroClass === 'bastion' && h.skillActiveTimer > 0) {
          if (Math.hypot(p.x - h.x, p.y - h.y) <= h.radius + p.radius + 26) {
            const toBossAngle = Math.atan2(boss.y - h.y, boss.x - h.x);
            spawnProjectile(run, {
              friendly: true,
              sourceUid: h.uid,
              heroClass: 'bastion',
              kind: 'reflected_lance',
              x: p.x,
              y: p.y,
              vx: Math.cos(toBossAngle) * 780,
              vy: Math.sin(toBossAngle) * 780,
              radius: 8,
              damage: 52,
              pierceLeft: 2,
              life: 1.2,
              color: '#FBBF24',
              isCrit: true,
              amplifiedGateIds: [],
            });
            run.totalReflectedBeams += 1;
            run.score += 55;
            run.events.push({
              type: 'beam_reflect',
              x: p.x,
              y: p.y,
            });
            reflected = true;
            break;
          }
        }
      }

      if (reflected) {
        run.projectiles.splice(i, 1);
        continue;
      }

      // Otherwise hit heroes
      for (const h of run.heroes) {
        if (h.downed) continue;
        if (Math.hypot(p.x - h.x, p.y - h.y) <= h.radius + p.radius) {
          applyDamageToHero(run, h, p.damage, p.x - p.vx * 0.05, p.y - p.vy * 0.05);
          run.projectiles.splice(i, 1);
          break;
        }
      }
    }
  }
}

function updateMinions(run: RaidRunState, dt: number): void {
  const diff = DIFFICULTY_DEFS[run.difficulty];
  const boss = run.boss;
  let activeAttackers = 0;

  for (let i = run.minions.length - 1; i >= 0; i--) {
    const m = run.minions[i];
    if (m.hitFlashTimer > 0) m.hitFlashTimer = Math.max(0, m.hitFlashTimer - dt);
    if (m.koTimer > 0) {
      m.koTimer -= dt;
      if (m.koTimer <= 0) run.minions.splice(i, 1);
      continue;
    }

    const livingHeroes = run.heroes.filter((h) => !h.downed);
    if (livingHeroes.length === 0) continue;

    if (m.kind === 'swarmer') {
      // Policy 1: Flanking Chaser — hunts lowest-threat backline hero
      livingHeroes.sort((a, b) => a.threat - b.threat);
      const target = livingHeroes[0];
      const dx = target.x - m.x;
      const dy = target.y - m.y;
      const d = Math.hypot(dx, dy) || 1;
      const speed = 152;
      m.vx = (dx / d) * speed;
      m.vy = (dy / d) * speed;
      m.x += m.vx * dt;
      m.y += m.vy * dt;

      if (d <= m.radius + target.radius + 16 && activeAttackers < diff.concurrentAttackerCap) {
        activeAttackers += 1;
        if (m.windupTimer <= 0) {
          m.windupTimer = 0.42 * diff.telegraphMult;
        } else {
          m.windupTimer -= dt;
          if (m.windupTimer <= 0) {
            if (Math.hypot(target.x - m.x, target.y - m.y) <= m.radius + target.radius + 26) {
              applyDamageToHero(run, target, 24, m.x, m.y);
            }
            m.windupTimer = 0.85;
          }
        }
      }
    } else if (m.kind === 'orbiter') {
      // Policy 2: Orbital Ranged Turret — circles arena perimeter & shoots telegraphed shards
      m.orbitAngle += 0.85 * dt;
      const desiredX = ARENA_CENTER + Math.cos(m.orbitAngle) * 285;
      const desiredY = ARENA_CENTER + Math.sin(m.orbitAngle) * 285;
      m.x += (desiredX - m.x) * Math.min(1, dt * 4);
      m.y += (desiredY - m.y) * Math.min(1, dt * 4);

      m.attackTimer -= dt;
      if (m.attackTimer <= 0 && activeAttackers < diff.concurrentAttackerCap) {
        activeAttackers += 1;
        const target = livingHeroes[m.id % livingHeroes.length];
        const a = Math.atan2(target.y - m.y, target.x - m.x);
        spawnProjectile(run, {
          friendly: false,
          sourceUid: `minion_${m.id}`,
          heroClass: null,
          kind: 'enemy_shard',
          x: m.x,
          y: m.y,
          vx: Math.cos(a) * 320,
          vy: Math.sin(a) * 320,
          radius: 7,
          damage: 22,
          pierceLeft: 0,
          life: 2.2,
          color: '#FB7185',
          isCrit: false,
          amplifiedGateIds: [],
        });
        m.attackTimer = 2.3;
      }
    } else if (m.kind === 'bulwark') {
      // Policy 3: Stationary Shield Totem — heals/buffers Boss lightly until destroyed
      m.attackTimer -= dt;
      if (m.attackTimer <= 0 && boss.hp > 0 && boss.armorBrokenTimer <= 0) {
        boss.hp = Math.min(boss.maxHp, boss.hp + 16);
        m.attackTimer = 1.5;
      }
    }

    const clamped = clampToArena(m.x, m.y, m.radius + 4);
    m.x = clamped.x;
    m.y = clamped.y;
  }
}

function updateTwinSeals(run: RaidRunState, dt: number): void {
  const boss = run.boss;
  if (!boss.sealsActive || boss.sealsCompleted) return;

  for (const seal of boss.seals) {
    seal.occupied = false;
    seal.occupantClass = null;
    for (const h of run.heroes) {
      if (h.downed) continue;
      if (Math.hypot(h.x - seal.x, h.y - seal.y) <= seal.radius + h.radius * 0.45) {
        seal.occupied = true;
        seal.occupantClass = h.heroClass;
        break;
      }
    }
  }

  if (boss.seals[0].occupied && boss.seals[1].occupied) {
    boss.sealSyncProgress = Math.min(1, boss.sealSyncProgress + dt / 0.65);
    if (boss.sealSyncProgress >= 1) {
      boss.sealsCompleted = true;
      boss.sealsActive = false;
      boss.armorBrokenTimer = 6.2;
      boss.meleeWindupTimer = 0;
      boss.beam.active = false;
      damageBoss(run, 190, null, true);
      run.totalSealsBroken += 1;
      run.score += 360;
      run.hitstopTimer = 0.065;
      run.cameraShake = Math.max(run.cameraShake, 0.85);
      run.events.push({
        type: 'seal_shatter',
        x: boss.x,
        y: boss.y,
      });
    }
  } else {
    boss.sealSyncProgress = Math.max(0, boss.sealSyncProgress - dt * 0.5);
  }
}

function updateSoakMeteor(run: RaidRunState, dt: number): void {
  const soak = run.boss.soakMeteor;
  if (!soak.active) return;

  const insideHeroes = run.heroes.filter(
    (h) => !h.downed && Math.hypot(h.x - soak.x, h.y - soak.y) <= soak.radius + h.radius * 0.4,
  );
  soak.heroesInside = insideHeroes.length;
  soak.timer -= dt;

  if (soak.timer <= 0) {
    soak.active = false;
    if (insideHeroes.length === 0) {
      // Unsoaked punishment wave
      for (const h of run.heroes) {
        applyDamageToHero(run, h, 96, soak.x, soak.y, true);
      }
      run.boss.overchargeBuffTimer = 4.5;
      run.cameraShake = Math.max(run.cameraShake, 0.9);
    } else {
      const sharedDmg = Math.round(soak.totalDamage / insideHeroes.length);
      for (const h of insideHeroes) {
        applyDamageToHero(run, h, sharedDmg, soak.x, soak.y, true);
        if (!h.downed && insideHeroes.length >= 2) {
          h.invulnTimer = Math.max(h.invulnTimer, 0.55);
          h.skillCooldown = Math.max(0, h.skillCooldown - 1.8);
        }
      }
      if (insideHeroes.length >= 2) {
        run.score += 240;
        run.events.push({
          type: 'meteor_soaked',
          x: soak.x,
          y: soak.y,
          value: insideHeroes.length,
        });
      }
    }
  }
}

function updateBossBeam(run: RaidRunState, dt: number): void {
  const boss = run.boss;
  const beam = boss.beam;
  if (!beam.active) return;

  beam.originX = boss.x;
  beam.originY = boss.y;
  beam.angle = normalizeAngle(beam.angle + beam.angularSpeed * dt);
  beam.timer -= dt;

  if (beam.phase === 'telegraph') {
    if (beam.timer <= 0) {
      beam.phase = 'firing';
      beam.timer = 1.65;
      beam.maxTimer = 1.65;
      run.cameraShake = Math.max(run.cameraShake, 0.45);
    }
    return;
  }

  // Firing phase: check each beam ray (1 ray for Warden, 4 cross rays for Archon P2)
  beam.reflectedByUid = null;
  const count = beam.beamCount;
  for (let b = 0; b < count; b++) {
    const rayAngle = beam.angle + (b * Math.PI * 2) / count;
    const cosA = Math.cos(rayAngle);
    const sinA = Math.sin(rayAngle);
    let effectiveLen = 760;

    // Check if an active Bastion Aegis Shield intercepts this ray first!
    let interceptHero: HeroActor | null = null;
    for (const h of run.heroes) {
      if (h.downed || h.heroClass !== 'bastion' || h.skillActiveTimer <= 0) continue;
      const rx = h.x - beam.originX;
      const ry = h.y - beam.originY;
      const proj = rx * cosA + ry * sinA;
      const perp = Math.abs(-rx * sinA + ry * cosA);
      if (proj > 20 && proj < effectiveLen && perp <= beam.width * 0.5 + h.radius + 18) {
        effectiveLen = proj;
        interceptHero = h;
      }
    }

    if (b === 0) {
      beam.length = effectiveLen;
    }

    if (interceptHero) {
      beam.reflectedByUid = interceptHero.uid;
      if (run.tick % 14 === 0) {
        const backAngle = Math.atan2(boss.y - interceptHero.y, boss.x - interceptHero.x);
        spawnProjectile(run, {
          friendly: true,
          sourceUid: interceptHero.uid,
          heroClass: 'bastion',
          kind: 'reflected_lance',
          x: interceptHero.x,
          y: interceptHero.y,
          vx: Math.cos(backAngle) * 800,
          vy: Math.sin(backAngle) * 800,
          radius: 9,
          damage: 64,
          pierceLeft: 3,
          life: 1.1,
          color: '#FDE047',
          isCrit: true,
          amplifiedGateIds: [],
        });
        run.totalReflectedBeams += 1;
        run.score += 65;
        run.events.push({
          type: 'beam_reflect',
          x: interceptHero.x,
          y: interceptHero.y,
        });
      }
    }

    // Hit unprotected heroes along ray up to effectiveLen
    if (run.tick % 12 === 0) {
      for (const h of run.heroes) {
        if (h.downed || h.uid === interceptHero?.uid) continue;
        const rx = h.x - beam.originX;
        const ry = h.y - beam.originY;
        const proj = rx * cosA + ry * sinA;
        const perp = Math.abs(-rx * sinA + ry * cosA);
        if (proj > 16 && proj < effectiveLen - 8 && perp <= beam.width * 0.5 + h.radius * 0.7) {
          applyDamageToHero(run, h, 30, beam.originX, beam.originY);
        }
      }
    }
  }

  if (beam.timer <= 0) {
    beam.active = false;
    beam.length = 760;
  }
}

function updateLaneWaves(run: RaidRunState, dt: number): void {
  const waves = run.boss.laneWaves;
  for (let i = waves.length - 1; i >= 0; i--) {
    const w = waves[i];
    if (!w.fired) {
      w.telegraphTimer -= dt;
      if (w.telegraphTimer <= 0) {
        w.fired = true;
        w.activeTimer = 0.35;
        for (const h of run.heroes) {
          if (h.downed) continue;
          const inBandY = Math.abs(h.y - w.y) <= 78;
          const inSafeCorridor = Math.abs(h.x - w.safeCenterX) <= w.safeHalfWidth;
          if (inBandY && !inSafeCorridor) {
            applyDamageToHero(run, h, 42, h.x, w.y - 80);
          }
        }
      }
    } else {
      w.activeTimer -= dt;
      if (w.activeTimer <= 0) waves.splice(i, 1);
    }
  }
}

function updateBoss(run: RaidRunState, dt: number, rng: () => number): void {
  const boss = run.boss;
  const diff = DIFFICULTY_DEFS[run.difficulty];
  const encounter = getEncounterDef(run.encounterIndex, run.endlessEncore);

  boss.trailHp += (boss.hp - boss.trailHp) * Math.min(1, dt * 4.5);
  if (boss.hitFlashTimer > 0) boss.hitFlashTimer = Math.max(0, boss.hitFlashTimer - dt);
  if (boss.overchargeBuffTimer > 0) boss.overchargeBuffTimer = Math.max(0, boss.overchargeBuffTimer - dt);
  if (boss.meleeSlashTimer > 0) boss.meleeSlashTimer = Math.max(0, boss.meleeSlashTimer - dt);
  if (boss.castAnimTimer > 0) boss.castAnimTimer = Math.max(0, boss.castAnimTimer - dt);

  updateTwinSeals(run, dt);
  updateSoakMeteor(run, dt);
  updateBossBeam(run, dt);
  updateLaneWaves(run, dt);

  if (boss.warmupTimer > 0) {
    boss.warmupTimer = Math.max(0, boss.warmupTimer - dt);
    return;
  }

  // Activate Twin Seals on schedule
  if (!boss.sealsActive && !boss.sealsCompleted && run.tick === 150) {
    boss.sealsActive = true;
  }

  // Stunned briefly at the start of Armor Break
  if (boss.armorBrokenTimer > 0) {
    const prev = boss.armorBrokenTimer;
    boss.armorBrokenTimer = Math.max(0, boss.armorBrokenTimer - dt);
    if (prev > 4.4) {
      // First 1.8s of Armor Break is full stun!
      return;
    }
  }

  // Select highest-threat living hero for Aggro & Facing!
  const living = run.heroes.filter((h) => !h.downed);
  if (living.length === 0) return;

  living.sort((a, b) => b.threat - a.threat);
  const aggroTarget = living[0];
  boss.targetUid = aggroTarget.uid;

  const desiredAngle = Math.atan2(aggroTarget.y - boss.y, aggroTarget.x - boss.x);
  const turnSpeed = boss.beam.active && boss.beam.phase === 'firing' ? 0.35 : 3.2;
  const dAngle = angleDiff(desiredAngle, boss.facingAngle);
  boss.facingAngle = normalizeAngle(
    boss.facingAngle + clamp(dAngle, -turnSpeed * dt, turnSpeed * dt),
  );

  // Melee cleave windup resolution
  if (boss.meleeWindupTimer > 0) {
    boss.meleeWindupTimer -= dt;
    if (boss.meleeWindupTimer <= 0) {
      boss.meleeSlashTimer = 0.44;
      for (const h of living) {
        const dist = Math.hypot(h.x - boss.x, h.y - boss.y);
        const aToH = Math.atan2(h.y - boss.y, h.x - boss.x);
        if (dist <= boss.radius + 115 && Math.abs(angleDiff(aToH, boss.meleeAngle)) <= 1.05) {
          applyDamageToHero(run, h, 38, boss.x, boss.y);
        }
      }
      run.events.push({
        type: 'boss_melee_slash',
        x: boss.x,
        y: boss.y,
        value: boss.meleeAngle,
      });
      run.cameraShake = Math.max(run.cameraShake, 0.35);
    }
    return;
  }

  // Movement policy per Boss Archetype
  const distToTarget = Math.hypot(aggroTarget.x - boss.x, aggroTarget.y - boss.y);
  if (!boss.beam.active) {
    if (boss.archetype === 'warden') {
      // Heavy juggernaut stalks aggro holder
      if (distToTarget > boss.radius + 78) {
        boss.vx = Math.cos(desiredAngle) * encounter.bossMoveSpeed;
        boss.vy = Math.sin(desiredAngle) * encounter.bossMoveSpeed;
        boss.x += boss.vx * dt;
        boss.y += boss.vy * dt;
      }
    } else if (boss.archetype === 'siren') {
      // Graceful kiter weaves laterally around center/nodes
      const weaveAngle = run.tick * 0.022;
      const anchorX = ARENA_CENTER + Math.cos(weaveAngle) * 155;
      const anchorY = 340 + Math.sin(weaveAngle * 2) * 85;
      boss.x += (anchorX - boss.x) * Math.min(1, dt * 1.9);
      boss.y += (anchorY - boss.y) * Math.min(1, dt * 1.9);
    } else if (boss.archetype === 'archon') {
      if (boss.phase === 1) {
        const swayX = ARENA_CENTER + Math.sin(run.tick * 0.025) * 140;
        boss.x += (swayX - boss.x) * Math.min(1, dt * 2.0);
        boss.y += (250 - boss.y) * Math.min(1, dt * 2.0);
      } else {
        boss.x += (ARENA_CENTER - boss.x) * Math.min(1, dt * 3.0);
        boss.y += (ARENA_CENTER - 20 - boss.y) * Math.min(1, dt * 3.0);
      }
    }
  }

  const clamped = clampToArena(boss.x, boss.y, boss.radius + 14);
  boss.x = clamped.x;
  boss.y = clamped.y;

  // Timed signature Raid Mechanics
  if (boss.archetype === 'warden' && run.tick === 580 && !boss.beam.active) {
    boss.beam = {
      active: true,
      phase: 'telegraph',
      originX: boss.x,
      originY: boss.y,
      angle: desiredAngle,
      angularSpeed: 0.12,
      beamCount: 1,
      width: 48,
      length: 760,
      timer: 1.15 * diff.telegraphMult,
      maxTimer: 1.15 * diff.telegraphMult,
      reflectedByUid: null,
    };
    return;
  }

  if (boss.archetype === 'siren' && run.tick === 410 && !boss.soakMeteor.active) {
    const soakAnchor = clampToArena(aggroTarget.x, aggroTarget.y, 130);
    boss.soakMeteor = {
      active: true,
      x: soakAnchor.x,
      y: soakAnchor.y,
      radius: 126,
      timer: 2.0 * diff.telegraphMult,
      maxTimer: 2.0 * diff.telegraphMult,
      totalDamage: 148,
      heroesInside: 0,
    };
  }

  if (boss.archetype === 'archon' && run.tick === 450 && !boss.soakMeteor.active) {
    boss.soakMeteor = {
      active: true,
      x: ARENA_CENTER,
      y: 620,
      radius: 132,
      timer: 2.0 * diff.telegraphMult,
      maxTimer: 2.0 * diff.telegraphMult,
      totalDamage: 164,
      heroesInside: 0,
    };
  }

  boss.actionCooldown -= dt;
  if (boss.actionCooldown > 0) return;

  const step = boss.patternStep++;
  if (boss.archetype === 'warden') {
    if (distToTarget <= boss.radius + 125 && step % 2 === 0) {
      boss.meleeAngle = desiredAngle;
      boss.meleeWindupTimer = 0.78 * diff.telegraphMult;
      boss.actionCooldown = 2.4;
    } else {
      boss.castAnimTimer = 0.62;
      // Fan of 5 bronze-gold orbs (great for Bastion shield reflection!)
      for (let k = -2; k <= 2; k++) {
        const a = desiredAngle + k * 0.24;
        spawnProjectile(run, {
          friendly: false,
          sourceUid: 'boss',
          heroClass: null,
          kind: 'enemy_orb',
          x: boss.x + Math.cos(a) * boss.radius,
          y: boss.y + Math.sin(a) * boss.radius,
          vx: Math.cos(a) * 290,
          vy: Math.sin(a) * 290,
          radius: 9,
          damage: 26,
          pierceLeft: 0,
          life: 2.8,
          color: '#F59E0B',
          isCrit: false,
          amplifiedGateIds: [],
        });
      }
      boss.actionCooldown = 2.6;
    }
  } else if (boss.archetype === 'siren') {
    boss.castAnimTimer = 0.65;
    if (step % 3 === 0) {
      spawnMinion(run, 'swarmer', boss.x - 95, boss.y + 45);
      spawnMinion(run, 'orbiter', ARENA_CENTER + 240, ARENA_CENTER, rng() * Math.PI * 2);
      boss.actionCooldown = 3.2;
    } else if (step % 3 === 1) {
      for (let k = 0; k < 8; k++) {
        const a = desiredAngle + (k * Math.PI * 2) / 8;
        spawnProjectile(run, {
          friendly: false,
          sourceUid: 'boss',
          heroClass: null,
          kind: 'enemy_shard',
          x: boss.x,
          y: boss.y,
          vx: Math.cos(a) * 275,
          vy: Math.sin(a) * 275,
          radius: 8,
          damage: 24,
          pierceLeft: 0,
          life: 3.0,
          color: '#38BDF8',
          isCrit: false,
          amplifiedGateIds: [],
        });
      }
      boss.actionCooldown = 2.4;
    } else {
      spawnMinion(run, 'bulwark', 235 + rng() * 530, 320);
      boss.actionCooldown = 2.8;
    }
  } else if (boss.archetype === 'archon') {
    boss.castAnimTimer = 0.68;
    if (boss.phase === 1) {
      if (step % 2 === 0) {
        const safeCorridors = [310, 500, 690];
        const safeX = safeCorridors[step % safeCorridors.length];
        boss.laneWaves.push({
          id: run.nextEntityId++,
          y: 540 + ((step % 3) - 1) * 120,
          safeCenterX: safeX,
          safeHalfWidth: 92,
          telegraphTimer: 1.25 * diff.telegraphMult,
          activeTimer: 0,
          fired: false,
        });
        boss.actionCooldown = 2.5;
      } else {
        spawnMinion(run, 'orbiter', ARENA_CENTER - 250, ARENA_CENTER, step * 1.4);
        for (let k = -3; k <= 3; k++) {
          const a = desiredAngle + k * 0.2;
          spawnProjectile(run, {
            friendly: false,
            sourceUid: 'boss',
            heroClass: null,
            kind: 'enemy_orb',
            x: boss.x,
            y: boss.y,
            vx: Math.cos(a) * 305,
            vy: Math.sin(a) * 305,
            radius: 8.5,
            damage: 26,
            pierceLeft: 0,
            life: 2.8,
            color: '#F43F5E',
            isCrit: false,
            amplifiedGateIds: [],
          });
        }
        boss.actionCooldown = 2.6;
      }
    } else {
      // Phase 2 Grand Crescendo: Rotating 4-way organ lasers + orb rings
      if (!boss.beam.active && step % 2 === 0) {
        boss.beam = {
          active: true,
          phase: 'telegraph',
          originX: boss.x,
          originY: boss.y,
          angle: Math.PI / 4,
          angularSpeed: 0.48,
          beamCount: 4,
          width: 36,
          length: 620,
          timer: 1.2 * diff.telegraphMult,
          maxTimer: 1.2 * diff.telegraphMult,
          reflectedByUid: null,
        };
        boss.actionCooldown = 3.4;
      } else {
        spawnMinion(run, 'swarmer', ARENA_CENTER + 210, ARENA_CENTER + 160);
        for (let k = 0; k < 10; k++) {
          const a = (k * Math.PI * 2) / 10 + step * 0.3;
          spawnProjectile(run, {
            friendly: false,
            sourceUid: 'boss',
            heroClass: null,
            kind: 'enemy_orb',
            x: boss.x,
            y: boss.y,
            vx: Math.cos(a) * 265,
            vy: Math.sin(a) * 265,
            radius: 8,
            damage: 25,
            pierceLeft: 0,
            life: 2.9,
            color: '#FBBF24',
            isCrit: false,
            amplifiedGateIds: [],
          });
        }
        boss.actionCooldown = 2.5;
      }
    }
  }
}

export function stepRaidTick(
  run: RaidRunState,
  liveInput: LivePlayerInput,
  bestScore = 0,
): void {
  if (run.outcome !== 'playing') return;

  const dt = FIXED_DT;
  const rng = mulberry32((run.seed + run.tick * 7919) >>> 0);

  // Record & apply inputs for every hero in the arena
  for (let i = 0; i < run.heroes.length; i++) {
    const hero = run.heroes[i];
    const def = HERO_DEFS[hero.heroClass];

    let frame: EchoInputFrame;
    if (hero.isEcho) {
      const echo = run.echoes[hero.slotIndex];
      if (echo && run.tick < echo.recordedUntilTick && echo.frames[run.tick]) {
        frame = echo.frames[run.tick];
      } else {
        frame = computeAutoGuardFrame(run, hero);
      }
    } else {
      let mx = liveInput.moveX;
      let my = liveInput.moveY;
      const mLen = Math.hypot(mx, my);
      if (mLen > 1) {
        mx /= mLen;
        my /= mLen;
      }

      let ax = liveInput.aimX;
      let ay = liveInput.aimY;
      if (!liveInput.hasExplicitAim) {
        const dx = run.boss.x - hero.x;
        const dy = run.boss.y - hero.y;
        const dLen = Math.hypot(dx, dy) || 1;
        ax = dx / dLen;
        ay = dy / dLen;
      } else {
        const aLen = Math.hypot(ax, ay) || 1;
        ax /= aLen;
        ay /= aLen;
      }

      frame = {
        mx: Number(mx.toFixed(3)),
        my: Number(my.toFixed(3)),
        ax: Number(ax.toFixed(3)),
        ay: Number(ay.toFixed(3)),
        skill: Boolean(liveInput.skillJustPressed),
      };
      run.currentRecording.push(frame);
    }

    if (hero.invulnTimer > 0) hero.invulnTimer = Math.max(0, hero.invulnTimer - dt);
    if (hero.hitFlashTimer > 0) hero.hitFlashTimer = Math.max(0, hero.hitFlashTimer - dt);
    if (hero.attackAnimTimer > 0) hero.attackAnimTimer = Math.max(0, hero.attackAnimTimer - dt);
    if (hero.castAnimTimer > 0) hero.castAnimTimer = Math.max(0, hero.castAnimTimer - dt);
    if (hero.skillCooldown > 0) hero.skillCooldown = Math.max(0, hero.skillCooldown - dt);
    if (hero.skillActiveTimer > 0) hero.skillActiveTimer = Math.max(0, hero.skillActiveTimer - dt);
    hero.threat = Math.max(10, hero.threat * (1 - 0.06 * dt));

    hero.aimX = frame.ax;
    hero.aimY = frame.ay;

    const speedMult = hero.downed ? 0.55 : 1.0;
    if (hero.dashTimer > 0) {
      hero.dashTimer -= dt;
      hero.vx = hero.dashVx;
      hero.vy = hero.dashVy;
    } else {
      hero.vx = frame.mx * def.moveSpeed * speedMult;
      hero.vy = frame.my * def.moveSpeed * speedMult;
    }

    hero.x += hero.vx * dt;
    hero.y += hero.vy * dt;
    const clamped = clampToArena(hero.x, hero.y, def.radius + 6);
    hero.x = clamped.x;
    hero.y = clamped.y;

    const movedDist = Math.hypot(hero.vx, hero.vy) * dt;
    hero.gaitPhase = (hero.gaitPhase + movedDist * 0.085) % (Math.PI * 2);

    if (!hero.downed) {
      if (frame.skill && hero.skillCooldown <= 0) {
        executeHeroSkill(run, hero);
      }

      const inSanctum = isHeroInsideSanctum(run, hero);
      const atkRateMult = inSanctum ? 1.38 : 1.0;
      hero.attackTimer -= dt * atkRateMult;
      if (hero.attackTimer <= 0) {
        executeHeroBasicAttack(run, hero);
        hero.attackTimer = def.attackInterval;
      }
    }
  }

  updateZones(run, dt);
  updateProjectiles(run, dt);
  updateMinions(run, dt);
  updateBoss(run, dt, rng);

  run.tick += 1;

  // Check Victory!
  if (run.boss.hp <= 0) {
    run.boss.hp = 0;
    run.outcome = 'victory';
    const timeBonus = Math.round(Math.max(0, MAX_LOOP_TICKS - run.tick) * 1.5);
    const loopBonus = Math.max(0, run.loopBudget - (run.totalLoopsCommitted + 1)) * 450;
    run.score += 1000 + timeBonus + loopBonus;
    run.hitstopTimer = 0.09;
    run.cameraShake = 0.95;
    run.summary = buildSummary(run, 'victory', bestScore);
    run.events.push({
      type: 'boss_defeated',
      x: run.boss.x,
      y: run.boss.y,
      value: run.score,
    });
    return;
  }

  // Check end of 16-second Symphonic Measure -> Auto-commit & Rewind!
  if (run.tick >= MAX_LOOP_TICKS) {
    commitCurrentLoopAndRewind(run, bestScore);
  }
}

/**
 * Steps real-time visual timers (`hitstopTimer`, `rewindAnimTimer`, `cameraShake`)
 * and advances fixed 60Hz simulation ticks cleanly.
 */
export function advanceRealTimeSimulation(
  run: RaidRunState,
  rawDt: number,
  accumulatorRef: { current: number },
  liveInput: LivePlayerInput,
  bestScore = 0,
): void {
  const dt = Math.min(Math.max(0, rawDt), 0.12);

  if (run.cameraShake > 0) {
    run.cameraShake = Math.max(0, run.cameraShake - dt * 2.4);
  }
  if (run.rewindAnimTimer > 0) {
    run.rewindAnimTimer = Math.max(0, run.rewindAnimTimer - dt);
  }
  if (run.hitstopTimer > 0) {
    run.hitstopTimer = Math.max(0, run.hitstopTimer - dt);
    return;
  }

  if (run.outcome !== 'playing') return;

  accumulatorRef.current += dt;
  let pendingSkill = liveInput.skillJustPressed;
  let safetySteps = 0;

  while (accumulatorRef.current >= FIXED_DT && safetySteps < 8) {
    accumulatorRef.current -= FIXED_DT;
    stepRaidTick(
      run,
      {
        ...liveInput,
        skillJustPressed: pendingSkill,
      },
      bestScore,
    );
    pendingSkill = false;
    safetySteps += 1;
    if (run.outcome !== 'playing' || run.hitstopTimer > 0) break;
  }
}

/**
 * Pure autopilot input generator for the 4-step interactive onboarding「示范」button.
 */
export function computeOnboardingDemoInput(
  run: RaidRunState,
  step: Exclude<OnboardingStep, null>,
): LivePlayerInput {
  const hero = getLiveHero(run);
  if (!hero) {
    return { moveX: 0, moveY: 0, aimX: 0, aimY: -1, hasExplicitAim: false, skillJustPressed: false };
  }

  const boss = run.boss;
  let goalX = hero.x;
  let goalY = hero.y;
  let fireSkill = false;

  if (step === 1) {
    // Move Bastion onto West Seal (268, 500)
    goalX = boss.seals[0].x;
    goalY = boss.seals[0].y;
  } else if (step === 2) {
    goalX = boss.seals[0].x;
    goalY = boss.seals[0].y;
    fireSkill = hero.skillCooldown <= 0;
  } else if (step === 4) {
    // Move Marksman onto East Seal first if seals not completed, then behind Boss!
    if (!boss.sealsCompleted) {
      goalX = boss.seals[1].x;
      goalY = boss.seals[1].y;
    } else {
      const behindAngle = boss.facingAngle + Math.PI;
      goalX = boss.x + Math.cos(behindAngle) * 195;
      goalY = boss.y + Math.sin(behindAngle) * 195;
      fireSkill = hero.skillCooldown <= 0;
    }
  }

  const dx = goalX - hero.x;
  const dy = goalY - hero.y;
  const dist = Math.hypot(dx, dy);
  const mx = dist > 10 ? dx / dist : 0;
  const my = dist > 10 ? dy / dist : 0;

  const aimDx = boss.x - hero.x;
  const aimDy = boss.y - hero.y;
  const aimLen = Math.hypot(aimDx, aimDy) || 1;

  return {
    moveX: mx,
    moveY: my,
    aimX: aimDx / aimLen,
    aimY: aimDy / aimLen,
    hasExplicitAim: true,
    skillJustPressed: fireSkill,
  };
}

export function getRemainingLoopSec(run: RaidRunState): number {
  return Math.max(0, LOOP_DURATION_SEC - run.tick * FIXED_DT);
}
