import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DIFFICULTY_DEFS,
  ENCOUNTER_DEFS,
  MAX_LOOP_TICKS,
} from './content.ts';
import {
  commitCurrentLoopAndRewind,
  createRaidRun,
  getLiveHero,
  stepRaidTick,
  undoLastEcho,
} from './engine.ts';
import {
  createInitialSymphonyMeta,
  loadSymphonyMeta,
  recordSymphonyOutcome,
  saveSymphonyMeta,
} from './storage.ts';
import type { LivePlayerInput } from './types.ts';

const IDLE_INPUT: LivePlayerInput = {
  moveX: 0,
  moveY: 0,
  aimX: 0,
  aimY: -1,
  hasExplicitAim: false,
  skillJustPressed: false,
};

function moveToward(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  skill = false,
): LivePlayerInput {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const d = Math.hypot(dx, dy);
  return {
    moveX: d > 6 ? dx / d : 0,
    moveY: d > 6 ? dy / d : 0,
    aimX: 0,
    aimY: -1,
    hasExplicitAim: false,
    skillJustPressed: skill,
  };
}

test('three difficulty tiers scale loop budget, HP, and concurrent attacker caps smoothly, and Stage 1 warmup is safe', () => {
  assert.ok(DIFFICULTY_DEFS.casual.loopBudget > DIFFICULTY_DEFS.standard.loopBudget);
  assert.ok(DIFFICULTY_DEFS.standard.loopBudget > DIFFICULTY_DEFS.master.loopBudget);
  assert.ok(DIFFICULTY_DEFS.casual.heroHpMult > DIFFICULTY_DEFS.standard.heroHpMult);
  assert.ok(DIFFICULTY_DEFS.master.bossHpMult > DIFFICULTY_DEFS.standard.bossHpMult);
  assert.ok(
    DIFFICULTY_DEFS.casual.concurrentAttackerCap <
      DIFFICULTY_DEFS.master.concurrentAttackerCap,
  );

  // Stage 1 opening 3.5 seconds (210 ticks) with zero input: hero takes zero damage & 0 minions spawn
  const run = createRaidRun(0, 'standard', 424242);
  const hero0 = getLiveHero(run)!;
  const initialHp = hero0.hp;
  for (let t = 0; t < 210; t++) {
    stepRaidTick(run, IDLE_INPUT);
  }
  assert.equal(getLiveHero(run)!.hp, initialHp, 'Player must survive opening warmup without input');
  assert.equal(run.minions.length, 0, 'Stage 1 warmup has zero distracting minions');
});

test('deterministic simulation produces identical state across replays with the same seed and recorded echo', () => {
  const runA = createRaidRun(0, 'standard', 998877, 0, 'bastion');
  const runB = createRaidRun(0, 'standard', 998877, 0, 'bastion');

  for (let t = 0; t < 260; t++) {
    const inp: LivePlayerInput = {
      moveX: t < 120 ? -0.6 : 0.2,
      moveY: t < 160 ? -0.8 : 0,
      aimX: 0,
      aimY: -1,
      hasExplicitAim: false,
      skillJustPressed: t === 140,
    };
    stepRaidTick(runA, inp);
    stepRaidTick(runB, inp);
  }

  assert.equal(runA.boss.hp, runB.boss.hp);
  assert.equal(getLiveHero(runA)!.x, getLiveHero(runB)!.x);
  assert.equal(getLiveHero(runA)!.y, getLiveHero(runB)!.y);
});

test('Twin Resonance Seals cannot be broken by 1 solo hero, but shatter Boss armor when Loop 1 + Loop 2 stand on West & East seals simultaneously', () => {
  const run = createRaidRun(0, 'standard', 123456, 0, 'bastion');
  const westSeal = { x: run.boss.seals[0].x, y: run.boss.seals[0].y };
  const eastSeal = { x: run.boss.seals[1].x, y: run.boss.seals[1].y };

  // Loop 1: Bastion walks onto West Seal and holds it until tick 320
  for (let t = 0; t < 320; t++) {
    const h = getLiveHero(run)!;
    stepRaidTick(run, moveToward(h.x, h.y, westSeal.x, westSeal.y, t === 200));
  }
  assert.equal(run.boss.sealsCompleted, false, 'Solo hero on West Seal alone cannot complete Twin Seals');
  assert.equal(run.totalSealsBroken, 0);

  // Commit Loop 1 and enter Loop 2 as Marksman
  commitCurrentLoopAndRewind(run, 0, 'marksman');
  assert.equal(run.echoes.length, 1);
  assert.equal(run.heroes.length, 2, 'Loop 2 spawns Loop 1 Echo alongside Loop 2 Marksman');

  // Loop 2: Marksman walks onto East Seal while Echo #0 replays walking onto West Seal!
  for (let t = 0; t < 300; t++) {
    const h = getLiveHero(run)!;
    stepRaidTick(run, moveToward(h.x, h.y, eastSeal.x, eastSeal.y));
    if (run.boss.sealsCompleted) break;
  }

  assert.equal(run.boss.sealsCompleted, true, 'Both seals occupied simultaneously across timelines shatters armor');
  assert.ok(run.boss.armorBrokenTimer > 0, 'Boss enters Armor-Broken vulnerability state');
  assert.equal(run.totalSealsBroken, 1);
});

test('Causal History Rewrite: Cantor Sanctum Chorus revives a downed Echo and restores them to active combat', () => {
  const run = createRaidRun(1, 'standard', 777111, 0, 'marksman');
  // Record a brief Loop 1 as Marksman holding position, then commit
  for (let t = 0; t < 90; t++) {
    stepRaidTick(run, IDLE_INPUT);
  }
  commitCurrentLoopAndRewind(run, 0, 'cantor');

  const echoMarksman = run.heroes.find((h) => h.isEcho)!;
  const liveCantor = getLiveHero(run)!;

  // Simulate Marksman Echo having been knocked down at current tick near Cantor
  echoMarksman.x = liveCantor.x + 35;
  echoMarksman.y = liveCantor.y - 20;
  echoMarksman.hp = 0;
  echoMarksman.downed = true;

  // Cantor casts Sanctum Chorus (skillJustPressed = true)
  stepRaidTick(run, { ...IDLE_INPUT, skillJustPressed: true });
  stepRaidTick(run, IDLE_INPUT);

  assert.equal(echoMarksman.downed, false, 'Downed past Echo is causally revived by Cantor Sanctum Chorus');
  assert.ok(echoMarksman.hp > 0);
  assert.equal(run.totalCausalRevives, 1);
});

test('Arcanist Refraction Gate splits friendly projectiles from other timelines into 3 amplified bolts', () => {
  const run = createRaidRun(0, 'standard', 555333, 0, 'marksman');
  for (let t = 0; t < 60; t++) {
    stepRaidTick(run, IDLE_INPUT);
  }
  commitCurrentLoopAndRewind(run, 0, 'arcanist');

  const echoMarksman = run.heroes.find((h) => h.isEcho)!;
  const liveArcanist = getLiveHero(run)!;
  // Position Arcanist right next to Marksman aiming toward Boss and deploy Refraction Gate
  liveArcanist.x = echoMarksman.x;
  liveArcanist.y = echoMarksman.y - 10;
  stepRaidTick(run, { ...IDLE_INPUT, skillJustPressed: true });

  assert.ok(
    run.zones.some((z) => z.kind === 'refraction_gate'),
    'Refraction Gate zone is active on the field',
  );

  for (let t = 0; t < 80; t++) {
    stepRaidTick(run, IDLE_INPUT);
  }

  assert.ok(
    run.totalGateSplits >= 1,
    'Projectiles passing through Arcanist Refraction Gate split into amplified tri-bolts',
  );
});

test('Shared Meteor Soak divides lethal impact damage across stacked timelines and undoLastEcho restores state', () => {
  const soloRun = createRaidRun(1, 'master', 314159, 0, 'marksman');
  const soloHero = getLiveHero(soloRun)!;
  soloHero.invulnTimer = 0;
  soloRun.boss.soakMeteor = {
    active: true,
    x: soloHero.x,
    y: soloHero.y,
    radius: 125,
    timer: 0.01,
    maxTimer: 1.8,
    totalDamage: 150,
    heroesInside: 1,
  };
  const soloStartHp = soloHero.hp;
  stepRaidTick(soloRun, IDLE_INPUT);
  const soloLoss = soloStartHp - soloHero.hp;

  // Now test 3 timelines stacked inside the same meteor
  const teamRun = createRaidRun(1, 'master', 314159, 0, 'marksman');
  stepRaidTick(teamRun, IDLE_INPUT);
  commitCurrentLoopAndRewind(teamRun, 0, 'bastion');
  stepRaidTick(teamRun, IDLE_INPUT);
  commitCurrentLoopAndRewind(teamRun, 0, 'cantor');

  assert.equal(teamRun.heroes.length, 3);
  const soakX = 500;
  const soakY = 640;
  for (const h of teamRun.heroes) {
    h.x = soakX;
    h.y = soakY;
    h.invulnTimer = 0;
  }
  const cantorStartHp = getLiveHero(teamRun)!.hp;
  teamRun.boss.soakMeteor = {
    active: true,
    x: soakX,
    y: soakY,
    radius: 125,
    timer: 0.01,
    maxTimer: 1.8,
    totalDamage: 150,
    heroesInside: 3,
  };
  stepRaidTick(teamRun, IDLE_INPUT);
  const sharedLoss = cantorStartHp - getLiveHero(teamRun)!.hp;

  assert.ok(
    sharedLoss < soloLoss * 0.5,
    `3-hero shared meteor damage (${sharedLoss}) must be far lower than solo soak (${soloLoss})`,
  );

  // Test undoLastEcho
  const echoesBefore = teamRun.echoes.length;
  assert.equal(undoLastEcho(teamRun), true);
  assert.equal(teamRun.echoes.length, echoesBefore - 1);
  assert.equal(teamRun.outcome, 'playing');

  // Exhausting all loopBudget on full 16s loops triggers clean 'defeat' with frozen summary
  const budgetRun = createRaidRun(2, 'master', 101010, 0, 'bastion');
  while (budgetRun.outcome === 'playing') {
    for (let t = 0; t < MAX_LOOP_TICKS && budgetRun.outcome === 'playing'; t++) {
      stepRaidTick(budgetRun, IDLE_INPUT);
    }
  }
  assert.equal(budgetRun.outcome, 'defeat');
  assert.ok(budgetRun.summary);
  assert.equal(budgetRun.summary.outcome, 'defeat');
  assert.equal(ENCOUNTER_DEFS.length, 3);
});

test('storage persists Symphony Raid meta safely and recovers from corrupted JSON', () => {
  const map = new Map<string, string>();
  const mem = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };

  const fresh = loadSymphonyMeta(mem);
  assert.equal(fresh.preferredDifficulty, 'standard');
  assert.equal(fresh.highestUnlockedEncounter, 0);

  const updated = recordSymphonyOutcome(fresh, 0, true, 3480, 0, mem);
  assert.equal(updated.victories, 1);
  assert.equal(updated.highestUnlockedEncounter, 1);
  assert.equal(updated.bestScore, 3480);

  const reloaded = loadSymphonyMeta(mem);
  assert.equal(reloaded.highestUnlockedEncounter, 1);
  assert.equal(reloaded.bestScore, 3480);

  // Corrupted JSON falls back cleanly without throwing
  map.set('43gg.symphony_raid.meta.v1', '{broken-json');
  const recovered = loadSymphonyMeta(mem);
  assert.deepEqual(recovered, createInitialSymphonyMeta());

  saveSymphonyMeta({ ...recovered, tutorialCompleted: true }, mem);
  assert.equal(loadSymphonyMeta(mem).tutorialCompleted, true);
});

test('3-phase kinematic animation timers trigger on hero attacks, skills, and boss melee cleaves', () => {
  const run = createRaidRun(0, 'standard', 808080, 0, 'bastion');
  const hero = getLiveHero(run)!;

  // Move Bastion close to Boss and trigger skill + basic attack
  hero.x = run.boss.x;
  hero.y = run.boss.y + 85;
  hero.attackTimer = 0.01;
  stepRaidTick(run, { ...IDLE_INPUT, skillJustPressed: true });

  assert.ok(hero.castAnimTimer > 0.4, 'Skill press triggers hero 3D cast animation curve');
  assert.ok(hero.attackAnimTimer > 0.3, 'Melee strike triggers hero 3D weapon swing curve');

  // Force Boss melee windup completion -> triggers meleeSlashTimer & boss_melee_slash event
  run.boss.warmupTimer = 0;
  run.boss.meleeWindupTimer = 0.01;
  run.boss.meleeAngle = Math.PI / 2;
  run.events.length = 0;
  stepRaidTick(run, IDLE_INPUT);

  assert.ok(run.boss.meleeSlashTimer > 0.35, 'Boss windup transitions into 3D cleave follow-through');
  assert.ok(
    run.events.some((ev) => ev.type === 'boss_melee_slash'),
    'Boss cleave emits boss_melee_slash event for 3D shockwave arc',
  );
});

