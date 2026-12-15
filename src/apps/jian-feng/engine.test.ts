import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BOSS_PHASES,
  CAMPAIGN_ACTS,
  ENEMY_DEFS,
  KiteRun,
  PLAYER_CRUISE,
  UPGRADES,
  computeWorld,
  distanceToPolyline,
  segmentIntersection,
  type EnemyState,
  type GameEvent,
  type GameSnapshot,
  type InputState,
} from './engine.ts';
import { decideBot, type BotView } from '../../../playtests/jian-bot.ts';

const WORLD = computeWorld(1440, 856);
const IDLE: InputState = { steer: 0, reel: 0 };
const PULL: InputState = { steer: 0, reel: 1 };

function advance(run: KiteRun, seconds: number, input: InputState = IDLE, onEvent?: (ev: GameEvent) => void) {
  const steps = Math.max(1, Math.round(seconds * 60));
  for (let i = 0; i < steps; i += 1) {
    if (run.status !== 'playing') break;
    run.step(1 / 60, input);
    const events = run.drainEvents();
    if (onEvent) events.forEach(onEvent);
  }
}

function advanceCollect(run: KiteRun, seconds: number, input: InputState = IDLE): GameEvent[] {
  const out: GameEvent[] = [];
  advance(run, seconds, input, (ev) => out.push(ev));
  return out;
}

function firstActiveEnemy(run: KiteRun): EnemyState {
  const enemy = run.enemies.find((e) => e.alive && e.active);
  assert.ok(enemy, 'expected an active enemy');
  return enemy;
}

function botView(snap: GameSnapshot): BotView {
  return {
    world: {
      width: snap.world.width,
      skyTop: snap.world.skyTop,
      skyBottom: snap.world.skyBottom,
    },
    time: snap.time,
    player: {
      x: snap.player.x,
      y: snap.player.y,
      heading: snap.player.heading,
      tension: snap.player.tension,
      alive: snap.player.alive,
    },
    enemies: snap.enemies
      .filter((e) => e.alive && e.active)
      .map((e) => ({
        id: e.id,
        kind: e.kind,
        x: e.x,
        y: e.y,
        tension: e.tension,
        hp: e.hp,
        state: e.state,
        stoking: e.stoking,
        anchor: { x: e.anchor.x, y: e.anchor.y },
        wasCrossed: e.wasCrossed,
        stagger: e.stagger,
      })),
    clashes: snap.clashes.map((c) => ({ enemyId: c.enemyId })),
    blades: snap.blades.map((b) => ({
      side: b.side,
      y: b.y,
      x: b.x,
      warn: b.warn,
      active: b.active,
    })),
  };
}

function stageCrossing(run: KiteRun, enemy: EnemyState, options: { playerTension: number; enemyTension: number }) {
  const p = run.player;
  p.x = WORLD.width * 0.52;
  p.y = WORLD.skyTop + 180;
  p.heading = -Math.PI / 2;
  p.speed = 235;
  p.tension = options.playerTension;
  p.alive = true;
  p.invuln = 0;
  enemy.x = WORLD.width * 0.2;
  enemy.y = WORLD.skyTop + 300;
  enemy.heading = -Math.PI / 2;
  enemy.speed = 200;
  enemy.tension = options.enemyTension;
  enemy.active = true;
  enemy.alive = true;
}

test('world sizing adapts to landscape and portrait while keeping playable sky', () => {
  const landscape = computeWorld(1440, 856);
  assert.equal(landscape.landscape, true);
  assert.ok(landscape.width > landscape.height);
  assert.ok(landscape.skyBottom > landscape.skyTop + 300);

  const portrait = computeWorld(390, 800);
  assert.equal(portrait.landscape, false);
  assert.ok(portrait.height > portrait.width);
  assert.ok(portrait.skyBottom > portrait.skyTop + 600);
  assert.ok(portrait.anchorY > portrait.skyBottom);
});

test('segment intersection and lane distance math are stable', () => {
  const hit = segmentIntersection({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 });
  assert.ok(hit);
  assert.ok(Math.abs(hit.x - 5) < 1e-9 && Math.abs(hit.y - 5) < 1e-9);
  assert.equal(segmentIntersection({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 5 }, { x: 10, y: 5 }), null);
  assert.equal(segmentIntersection({ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 6, y: -1 }, { x: 6, y: 1 }), null);

  const poly = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
  ];
  assert.equal(distanceToPolyline({ x: 50, y: 12 }, poly), 12);
  assert.equal(distanceToPolyline({ x: 122, y: 0 }, poly), 22);
});

test('拉线聚起线劲，七成以后磨损线韧，绷满触发烧线', () => {
  const run = new KiteRun({ world: WORLD, mode: 'campaign' });
  advance(run, 1.0, PULL);
  assert.ok(run.player.tension > 40 && run.player.tension < 52, `tension ${run.player.tension}`);
  assert.equal(run.player.lineHp, 100);

  const events = advanceCollect(run, 1.35, PULL);
  assert.ok(run.player.tension >= 99.9, 'should reach full tension before first spawn');
  assert.ok(run.player.lineHp < 100, 'strain past 70% should wear line integrity');
  assert.ok(events.some((ev) => ev.type === 'overheat'), 'full tension should emit overheat');
  assert.equal(run.tutorial.pulledHigh, true);
  assert.equal(run.tutorial.warnedOverheat, true);

  const hpBefore = run.player.lineHp;
  advance(run, 1.0, IDLE);
  assert.ok(run.player.tension < 80, 'neutral should bleed tension quickly');
  assert.ok(run.player.lineHp <= hpBefore, 'released line should not recover by itself');

  advance(run, 0.5, { steer: 0, reel: -1 });
  assert.ok(run.player.tension < 50, '放线 should dump tension');
});

test('线韧耗尽会断鸢；还有备用纸鸢时重生并恢复线韧', () => {
  const run = new KiteRun({ world: WORLD, mode: 'campaign' });
  run.player.tension = 99;
  run.player.lineHp = 5;
  const events = advanceCollect(run, 0.4, PULL);
  assert.equal(run.player.alive, false);
  assert.equal(run.kitesLeft, 2);
  assert.ok(events.some((ev) => ev.type === 'player-cut'));
  assert.ok(run.player.respawnTimer > 0);

  advance(run, 1.4, IDLE);
  assert.equal(run.player.alive, true);
  assert.equal(run.player.lineHp, run.player.maxLineHp);
  assert.ok(run.player.invuln > 0);
});

test('线交叉时线劲更强的一方先断对方一股；断鸢计分并触发收折', () => {
  const run = new KiteRun({ world: WORLD, mode: 'campaign' });
  advance(run, 2.5, IDLE);
  const enemy = firstActiveEnemy(run);
  assert.equal(enemy.kind, 'swallow');
  assert.equal(enemy.maxHp, 40, 'tutorial swallow is tuned weak');
  stageCrossing(run, enemy, { playerTension: 90, enemyTension: 6 });
  enemy.stoking = false;
  enemy.rhythmTimer = 5;
  enemy.restDur = 5;
  enemy.tensionDown = 0;
  enemy.powerMul = 0.2;

  const events: GameEvent[] = [];
  for (let i = 0; i < 60 && enemy.alive; i += 1) {
    if (enemy.alive) {
      enemy.x = Math.max(enemy.x - 2, 120);
      enemy.y = Math.max(enemy.y - 2, WORLD.skyTop + 120);
    }
    run.step(1 / 60, PULL);
    events.push(...run.drainEvents());
  }
  const cut = events.find((ev) => ev.type === 'enemy-cut');
  assert.ok(cut, 'expected tutorial swallow to be cut');
  assert.equal(enemy.alive, false);
  assert.equal(run.score, 100);
  assert.equal(run.combo, 1);
  assert.equal(run.tutorial.firstCut, true);
  assert.ok(events.some((ev) => ev.type === 'clash-start'));

  advance(run, 1.2, IDLE);
  const second = firstActiveEnemy(run);
  assert.notEqual(second.id, enemy.id, 'second swallow should enter after the first cut');
  second.hp = 40;
  stageCrossing(run, second, { playerTension: 90, enemyTension: 4 });
  second.stoking = false;
  second.rhythmTimer = 5;
  second.restDur = 5;
  second.tensionDown = 0;
  second.powerMul = 0.15;
  for (let i = 0; i < 60 && second.alive; i += 1) {
    second.x = Math.max(second.x - 2, 120);
    second.y = Math.max(second.y - 2, WORLD.skyTop + 120);
    run.step(1 / 60, PULL);
    run.drainEvents();
  }
  assert.equal(second.alive, false);
  assert.equal(run.status, 'cleared');
  assert.equal(run.upgradeChoices.length, 3);
  assert.equal(run.combo, 2, 'back-to-back cuts should raise the combo');
});

test('交锋落败扣 40 线韧；没有备用纸鸢时判负', () => {
  const run = new KiteRun({ world: WORLD, mode: 'campaign' });
  advance(run, 2.5, IDLE);
  const enemy = firstActiveEnemy(run);
  stageCrossing(run, enemy, { playerTension: 0, enemyTension: 96 });
  enemy.weak = false;
  enemy.stoking = true;
  enemy.rhythmTimer = 5;
  enemy.stokeDur = 5;
  enemy.tensionCap = 100;
  enemy.tensionUp = 0;
  enemy.powerMul = 1.5;
  enemy.cruise = 205;
  enemy.normCruise = 205;
  enemy.hp = 200;
  enemy.maxHp = 200;
  enemy.stagger = 0;
  enemy.state = 'hunt';

  const events: GameEvent[] = [];
  let lost = false;
  for (let i = 0; i < 80 && !lost; i += 1) {
    enemy.x = Math.max(enemy.x - 1, 120);
    enemy.y = Math.max(enemy.y - 1, WORLD.skyTop + 120);
    run.step(1 / 60, IDLE);
    const stepEvents = run.drainEvents();
    events.push(...stepEvents);
    if (stepEvents.some((ev) => ev.type === 'clash-break-lose' && ev.shielded === false)) lost = true;
  }
  assert.equal(run.player.lineHp, 60);
  assert.ok(lost);

  run.player.lineHp = 30;
  run.kitesLeft = 1;
  const finalEvents = advanceCollect(run, 1.2, IDLE);
  assert.equal(run.status, 'defeated');
  assert.equal(run.kitesLeft, 0);
  assert.ok(finalEvents.some((ev) => ev.type === 'defeat'));
});

test('风带提供航速与余风，并点亮新手引导', () => {
  const lanePoint = { x: 0, y: 0 };
  const lane = WORLD.width ? null : null;
  void lane;
  const runWind = new KiteRun({ world: WORLD, mode: 'campaign' });
  const mid = runWind.lanes[0].points[1];
  lanePoint.x = mid.x;
  lanePoint.y = mid.y;
  const runOpen = new KiteRun({ world: WORLD, mode: 'campaign' });
  runWind.player.speed = PLAYER_CRUISE;
  runOpen.player.speed = PLAYER_CRUISE;
  runOpen.player.heading = Math.PI;
  for (let i = 0; i < 20; i += 1) {
    runWind.player.x = lanePoint.x;
    runWind.player.y = lanePoint.y;
    runWind.player.tension = 0;
    runWind.step(1 / 60, IDLE);
    runOpen.step(1 / 60, IDLE);
  }
  assert.ok(runWind.player.inWind);
  assert.equal(runWind.tutorial.laneEntered, true);
  assert.ok(runWind.player.speed > 285, `wind speed ${runWind.player.speed}`);
  assert.ok(runOpen.player.speed <= PLAYER_CRUISE + 1, `open speed ${runOpen.player.speed}`);

  runWind.player.x = WORLD.width * 0.5;
  runWind.player.y = WORLD.skyBottom - 10;
  runWind.step(1 / 60, IDLE);
  assert.equal(runWind.player.inWind, false);
  assert.ok(runWind.player.surge > 0, '余风 should linger after leaving the lane');
});

test('线诀升级各自改变规则而非只改数值面板', () => {
  const run = new KiteRun({ world: WORLD, mode: 'campaign' });
  run.applyUpgrade('silk-heart');
  assert.equal(run.player.maxLineHp, 120);
  assert.equal(run.player.lineHp, 120);
  run.applyUpgrade('twin-kite');
  assert.equal(run.kitesLeft, 4);
  run.player.lineHp = 20;
  run.applyUpgrade('silk-patch');
  assert.equal(run.player.lineHp, 60);
  run.applyUpgrade('silk-max');
  assert.equal(run.player.maxLineHp, 140);
  assert.equal(run.player.lineHp, 80);

  const fast = new KiteRun({ world: WORLD, mode: 'campaign' });
  fast.applyUpgrade('quick-reel');
  advance(fast, 0.8, PULL);
  assert.ok(Math.abs(fast.player.tension - 46 * 1.25 * 0.8) < 3, `quick tension ${fast.player.tension}`);

  const rider = new KiteRun({ world: WORLD, mode: 'campaign' });
  rider.applyUpgrade('wind-rider');
  const pt = rider.lanes[0].points[1];
  rider.player.speed = PLAYER_CRUISE;
  for (let i = 0; i < 24; i += 1) {
    rider.player.x = pt.x;
    rider.player.y = pt.y;
    rider.player.tension = 0;
    rider.step(1 / 60, IDLE);
  }
  assert.ok(rider.player.speed > 320, `wind rider speed ${rider.player.speed}`);
  rider.player.x = WORLD.width * 0.5;
  rider.player.y = WORLD.skyBottom - 10;
  for (let i = 0; i < 20; i += 1) rider.step(1 / 60, { steer: 0, reel: -1 });
  rider.step(1 / 60, IDLE);
  assert.ok(rider.player.surge > 0.7, 'wind rider should keep surge longer');
});

test('望气看破休整之敌，剪尾让飘带也能较力，快刃提升线力', () => {
  const setup = () => {
    const run = new KiteRun({ world: WORLD, mode: 'campaign' });
    advance(run, 2.5, IDLE);
    const enemy = firstActiveEnemy(run);
    stageCrossing(run, enemy, { playerTension: 80, enemyTension: 20 });
    enemy.stoking = false;
    enemy.rhythmTimer = 10;
    enemy.restDur = 10;
    enemy.tensionDown = 0;
    enemy.powerMul = 0.1;
    enemy.turn = 0;
    return { run, enemy };
  };
  const plain = setup();
  plain.run.step(1 / 60, IDLE);
  const plainSnap = plain.run.getSnapshot();
  assert.ok(plainSnap.clashes.length > 0);
  const plainPower = plainSnap.clashes[0].playerPower;

  const insight = setup();
  insight.run.applyUpgrade('insight');
  insight.run.step(1 / 60, IDLE);
  const insightSnap = insight.run.getSnapshot();
  assert.equal(insightSnap.showEnemyIntel, true);
  assert.ok(Math.abs(insightSnap.clashes[0].playerPower - plainPower * 1.3) < 0.02);

  const keen = setup();
  keen.run.applyUpgrade('keen-edge');
  keen.run.step(1 / 60, IDLE);
  const keenPower = keen.run.getSnapshot().clashes[0].playerPower;
  assert.ok(Math.abs(keenPower - plainPower * 1.1) < 0.02);

  const tail = new KiteRun({ world: WORLD, mode: 'campaign' });
  advance(tail, 2.5, IDLE);
  const enemy = firstActiveEnemy(tail);
  tail.player.x = 500;
  tail.player.y = 300;
  tail.player.heading = Math.PI;
  tail.player.tension = 80;
  tail.player.speed = 250;
  enemy.x = 520;
  enemy.y = 230;
  enemy.heading = 0;
  enemy.speed = 0;
  enemy.turn = 0;
  enemy.stoking = false;
  enemy.tensionCap = 10;
  enemy.tension = 10;
  enemy.tensionDown = 0;
  enemy.rhythmTimer = 10;
  enemy.restDur = 10;
  enemy.powerMul = 0.1;
  tail.step(1 / 60, IDLE);
  assert.equal(tail.getSnapshot().clashes.length, 0, 'tail should not cut before upgrade');
  tail.applyUpgrade('tail-edge');
  tail.player.x = 500;
  tail.player.y = 300;
  tail.player.heading = Math.PI;
  enemy.x = 520;
  enemy.y = 230;
  tail.step(1 / 60, IDLE);
  const snap = tail.getSnapshot();
  assert.equal(snap.clashes.length, 1);
  assert.equal(snap.clashes[0].tailOnly, true);
});

test('余线断鸢回韧：断鸢回复 20 点线韧', () => {
  const runCut = (withUpgrade: boolean) => {
    const run = new KiteRun({ world: WORLD, mode: 'campaign' });
    if (withUpgrade) run.applyUpgrade('red-thread');
    advance(run, 2.5, IDLE);
    const enemy = firstActiveEnemy(run);
    run.player.lineHp = 50;
    stageCrossing(run, enemy, { playerTension: 90, enemyTension: 4 });
    enemy.stoking = false;
    enemy.rhythmTimer = 5;
    enemy.restDur = 5;
    enemy.tensionDown = 0;
    enemy.powerMul = 0.15;
    let cutEvent: GameEvent | undefined;
    for (let i = 0; i < 60 && !cutEvent; i += 1) {
      enemy.x = Math.max(enemy.x - 2, 120);
      enemy.y = Math.max(enemy.y - 2, WORLD.skyTop + 120);
      run.step(1 / 60, PULL);
      cutEvent = run.drainEvents().find((ev) => ev.type === 'enemy-cut');
    }
    assert.ok(cutEvent && cutEvent.type === 'enemy-cut');
    return run;
  };
  const plain = runCut(false);
  const withRed = runCut(true);
  assert.equal(plain.combo, 1);
  assert.ok(Math.abs(withRed.player.lineHp - plain.player.lineHp - 20) < 1e-6, '余线应比未升级多回复 20');
});

test('澄明引擎完全确定：相同输入得到相同快照', () => {
  const runA = new KiteRun({ world: WORLD, mode: 'campaign' });
  const runB = new KiteRun({ world: WORLD, mode: 'campaign' });
  for (let i = 0; i < 240; i += 1) {
    const input = i < 120 ? { steer: Math.sin(i * 0.05), reel: i % 80 < 50 ? 1 : 0 } : decideBot(botView(runA.getSnapshot()));
    const inputB = i < 120 ? input : decideBot(botView(runB.getSnapshot()));
    runA.step(1 / 60, input);
    runB.step(1 / 60, inputB);
    runA.drainEvents();
    runB.drainEvents();
  }
  const readoutA = runA.getReadout();
  const readoutB = runB.getReadout();
  assert.deepEqual(readoutA, readoutB);
});

test('陪练策略凭真实规则打通四折：首领三阶段、玄鹰俯冲与风刃均可触发', () => {
  const run = new KiteRun({ world: WORLD, mode: 'campaign' });
  const seen = new Set<string>();
  const bossPhases = new Set<number>();
  let steps = 0;
  const maxSteps = 60 * 240;
  let guard = 0;
  while (run.status !== 'victory' && run.status !== 'defeated' && steps < maxSteps) {
    if (run.status === 'playing') {
      const input = decideBot(botView(run.getSnapshot()));
      run.step(1 / 60, input);
      steps += 1;
      for (const ev of run.drainEvents()) {
        seen.add(ev.type);
        if (ev.type === 'boss-phase') bossPhases.add(ev.phase);
      }
      const statusNow: string = run.status;
      if (statusNow === 'cleared') {
        assert.ok(run.upgradeChoices.length === 3, 'cleared act should offer three upgrades');
        run.applyUpgrade(run.upgradeChoices[0]);
        if (run.mode === 'campaign') run.startNextAct();
        else run.startNextWave();
        guard += 1;
        assert.ok(guard < 10);
      }
    }
  }
  assert.equal(run.status, 'victory', `bot ended with status=${run.status} at t=${(steps / 60).toFixed(1)}s`);
  assert.equal(run.actIndex, CAMPAIGN_ACTS.length - 1);
  assert.ok(run.kitesLeft >= 1, 'autopilot should keep at least one kite');
  assert.ok(run.score > 1500, `score ${run.score}`);
  assert.ok(bossPhases.has(1) && bossPhases.has(2), 'boss should reach phases 1 and 2');
  assert.ok(seen.has('falcon-dive') && seen.has('falcon-exhaust'));
  assert.ok(seen.has('blade-warn') && seen.has('blade-fire'));
  assert.ok(seen.has('enemy-cut') && seen.has('victory'));
  const boss = ENEMY_DEFS.windlord;
  assert.equal(boss.hp, 360);
  assert.equal(BOSS_PHASES.length, 3);
  assert.ok(Object.keys(UPGRADES).length >= 8);
});

test('无尽风逐阵推进并可连续选诀，最终必然可判负', () => {
  const run = new KiteRun({ world: WORLD, mode: 'endless' });
  let steps = 0;
  let wavesCleared = 0;
  while (run.wave < 3 && run.status !== 'defeated' && steps < 60 * 200) {
    if (run.status === 'playing') {
      run.step(1 / 60, decideBot(botView(run.getSnapshot())));
      steps += 1;
      run.drainEvents();
      const statusNow: string = run.status;
      if (statusNow === 'cleared') {
        wavesCleared += 1;
        run.applyUpgrade(run.upgradeChoices[0]);
        run.startNextWave();
      }
    }
  }
  assert.ok(wavesCleared >= 2, `cleared ${wavesCleared} endless waves`);
  assert.ok(run.wave >= 3);
  assert.ok(run.upgrades.length >= 2);
});
