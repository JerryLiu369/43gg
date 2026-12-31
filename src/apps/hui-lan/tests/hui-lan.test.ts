// 《回澜》规则层单元测试：固定种子，覆盖波场、封印、推灯、墨害、敌人、潮信、流程与存档。
// 运行：node --test src/apps/hui-lan/tests/hui-lan.test.ts

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  chooseBoon,
  createGame,
  enterEndless,
  getHud,
  loadWatch,
  startRun,
  stepGame,
  type GameState,
} from '../engine/sim.ts';
import { InkField, WaveField } from '../engine/fields.ts';
import { BOONS, endlessWatch, rollBoons } from '../engine/content.ts';
import { CONFIG, FIXED_DT } from '../engine/types.ts';
import {
  defaultMeta,
  loadMeta,
  normalizeMeta,
  readProgress,
  recordResult,
  saveMeta,
  STORAGE_KEY,
} from '../storage.ts';

const ZERO = { moveX: 0, moveY: 0, pulse: false, dash: false };

function running(seed = 4321): GameState {
  const g = createGame(seed);
  startRun(g, seed);
  return g;
}

function tick(g: GameState, frames: number, intent = ZERO): void {
  for (let i = 0; i < frames; i++) stepGame(g, FIXED_DT, intent);
}

function pulseOnce(g: GameState): void {
  stepGame(g, FIXED_DT, { moveX: 0, moveY: 0, pulse: true, dash: false });
}

// ---- 波场 -----------------------------------------------------------------

test('波场：注入后向外传播、抵达远边界且数值稳定', () => {
  const w = new WaveField([]);
  w.addRing(500, 500, 24, 30, 15);
  const initial = w.h.reduce((a, b) => a + Math.abs(b), 0);
  assert.ok(initial > 0);

  for (let i = 0; i < 24; i++) w.advance(FIXED_DT, CONFIG.pulseSpeed, CONFIG.waveDampRate);
  let maxAbs = 0;
  for (const v of w.h) maxAbs = Math.max(maxAbs, Math.abs(v));
  assert.ok(maxAbs > 1, '波应当传播并保持能量');

  let reached = false;
  for (let i = 0; i < 80; i++) {
    w.advance(FIXED_DT, CONFIG.pulseSpeed, CONFIG.waveDampRate);
    if (Math.abs(w.sample(905, 500).h) > 0.4) reached = true;
  }
  assert.ok(reached, '波应当抵达池塘边缘');

  for (let i = 0; i < 240; i++) w.advance(FIXED_DT, CONFIG.pulseSpeed, CONFIG.waveDampRate);
  for (const v of w.h) {
    assert.ok(Number.isFinite(v));
    assert.ok(Math.abs(v) <= 260, '波高不得爆炸');
  }
});

test('波场：障碍格固定为零并反射，不产生越界', () => {
  const w = new WaveField([{ x: 500, y: 500, r: 60 }]);
  w.addRing(500, 380, 20, 30, 14);
  for (let i = 0; i < 120; i++) w.advance(FIXED_DT, CONFIG.pulseSpeed, CONFIG.waveDampRate);
  // 障碍内部始终为零
  const cx = Math.floor(500 / w.cell);
  const cy = Math.floor(500 / w.cell);
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      assert.equal(w.h[(cy + dy) * w.n + (cx + dx)], 0);
    }
  }
});

test('墨场：渗出、扩散并被强波洗淡', () => {
  const ink = new InkField();
  const wave = new WaveField([]);
  for (let i = 0; i < 260; i++) {
    ink.step(FIXED_DT, [{ x: 500, y: 500, r: 90, rate: 0.5 }], wave, CONFIG.inkDiffuse, 0);
  }
  assert.ok(ink.sample(500, 500) > 0.55, '墨眼中心应有浓墨');
  assert.ok(ink.sample(585, 500) > 0.04, '墨应向外扩散');
  const before = ink.sample(500, 500);
  // 在墨中心制造强波并洗墨
  wave.addRing(500, 500, 10, 120, 20);
  for (let i = 0; i < 30; i++) {
    wave.advance(FIXED_DT, CONFIG.pulseSpeed, CONFIG.waveDampRate);
    ink.step(FIXED_DT, [], wave, CONFIG.inkDiffuse, 0.02);
  }
  assert.ok(ink.sample(500, 500) < before, '波峰洗墨后浓度应下降');
});

// ---- 核心循环：封眼 --------------------------------------------------------

test('封眼：贴近墨眼连续三道强澜即可封印并进入潮信', () => {
  const g = running();
  assert.equal(g.vents.length, 1);
  const v = g.vents[0];

  for (let hit = 0; hit < 3; hit++) {
    g.fish.x = v.x;
    g.fish.y = v.y + 8;
    pulseOnce(g);
    // 越过每眼命中冷却
    tick(g, 40);
    if (g.phase === 'boon') break;
  }
  assert.ok(v.sealed, `墨眼应被封印，hits=${v.hits}`);
  assert.equal(v.hits, CONFIG.ventSealHits);
  assert.equal(g.phase, 'boon', '初更肃清后应进入潮信选择');
  assert.equal(g.boonChoices.length, 3);
});

// ---- 荷灯：波推与归台 ------------------------------------------------------

test('荷灯：波峰把灯沿传播方向推向莲台', () => {
  const g = running();
  const l = g.lanterns[0];
  const a = g.anchors[0];
  const d0 = Math.hypot(l.x - a.x, l.y - a.y);
  const dx = l.x - a.x;
  const dy = l.y - a.y;
  const dl = Math.hypot(dx, dy);
  // 鱼站在灯背离莲台的一侧，波从鱼向灯传播 -> 把灯推向莲台
  g.fish.x = l.x + (dx / dl) * 72;
  g.fish.y = l.y + (dy / dl) * 72;
  pulseOnce(g);
  tick(g, 26);
  const d1 = Math.hypot(l.x - a.x, l.y - a.y);
  assert.ok(d1 < d0 - 4, `灯应被推向莲台：${d0.toFixed(1)} -> ${d1.toFixed(1)}`);
});

test('荷灯：接触莲台即固定归台并得分', () => {
  const g = running();
  const l = g.lanterns[0];
  const a = g.anchors[0];
  l.x = a.x + 8;
  l.y = a.y + 8;
  tick(g, 3);
  assert.ok(l.anchored);
  assert.equal(g.docked, 1);
  assert.ok(g.score >= 250);
});

test('荷灯：墨汁侵蚀灯火，归零后沉没；波源贴近可复明', () => {
  const g = running();
  const l = g.lanterns[0];
  // 在灯周围铺满浓墨
  const cx = Math.floor(l.x / g.ink.cell);
  const cy = Math.floor(l.y / g.ink.cell);
  for (let dy = -7; dy <= 7; dy++) {
    for (let dx = -7; dx <= 7; dx++) {
      if (dx * dx + dy * dy <= 49) g.ink.d[(cy + dy) * g.ink.n + (cx + dx)] = 1;
    }
  }
  l.light = 80;
  tick(g, 60);
  assert.ok(l.light < 79, `灯火应被墨消耗，实际 ${l.light.toFixed(1)}`);

  // 沉没流程
  const g2 = running();
  const l2 = g2.lanterns[0];
  l2.light = 0;
  l2.sinkT = 6.99;
  tick(g2, 3);
  assert.ok(l2.sunk, '超过抢救窗口应沉没');

  // 复明
  const g3 = running();
  const l3 = g3.lanterns[0];
  l3.light = 0;
  l3.sinkT = 3;
  l3.relightCd = 0;
  g3.fish.x = l3.x;
  g3.fish.y = l3.y;
  pulseOnce(g3);
  assert.ok(l3.light > 0, '贴近熄灭的灯放波应复明');
  assert.equal(l3.sinkT, 0);
});

// ---- 敌人 -----------------------------------------------------------------

test('墨蚪：一道强澜即可震散并掉落月露', () => {
  const g = running();
  tick(g, 440); // 等到第 7 秒首只墨蚪
  const tad = g.enemies.find((e) => e.kind === 'tadpole');
  assert.ok(tad, '应已生成墨蚪');
  g.fish.x = tad.x + 26;
  g.fish.y = tad.y;
  pulseOnce(g);
  tick(g, 14);
  assert.ok(g.kills >= 1, '墨蚪应被波震散');
  assert.ok(g.score > 0, '震散墨影应得分（月露会被鱼即时吸附）');
});

test('墨蟾披甲：普通波峰不造成伤害，强澜才破甲', () => {
  const g = running();
  // 直接放入一只墨蟾
  g.enemies.push({
    id: 999,
    kind: 'toad',
    x: 500,
    y: 500,
    vx: 0,
    vy: 0,
    r: CONFIG.toadRadius,
    hp: 4,
    maxHp: 4,
    hitCd: 0,
    attackCd: 99,
    stateT: 0,
    mode: 0,
    angle: 0,
    hurt: 0,
    eye: 0,
    chargeX: 0,
    chargeY: 0,
    spawnT: 0,
  });
  const toad = g.enemies[g.enemies.length - 1];
  // 弱波（低振幅）：波高低于破甲阈值
  g.wave.addRing(toad.x, toad.y, 20, 6, 14);
  tick(g, 6);
  assert.equal(toad.hp, 4, '弱波不应破墨蟾甲');
  // 强波
  g.fish.x = toad.x;
  g.fish.y = toad.y + 10;
  g.wave.addRing(toad.x, toad.y + 10, 20, 40, 14);
  tick(g, 8);
  assert.ok(toad.hp < 4, `强澜应伤墨蟾，hp=${toad.hp}`);
});

// ---- 潮信 -----------------------------------------------------------------

test('潮信：三选一不重复，选择后带入下一更；全部潮信可安全应用', () => {
  const g = running();
  const choices = rollBoons(g.rng, [], 3);
  assert.equal(new Set(choices).size, 3);
  g.boonChoices = choices;
  g.phase = 'boon';
  chooseBoon(g, choices[0]);
  assert.ok(g.boons.includes(choices[0]));
  assert.equal(g.phase, 'playing');
  assert.equal(g.watchIndex, 1);

  for (const b of BOONS) {
    const gg = running(7);
    assert.doesNotThrow(() => b.apply(gg.mods));
  }
  const g2 = running(9);
  const before = g2.mods.energyBonus;
  BOONS.find((b) => b.id === 'high_tide')!.apply(g2.mods);
  assert.ok(g2.mods.energyBonus > before);
});

// ---- 流程：胜负与无尽 ------------------------------------------------------

test('流程：五更墨兽溃散即胜利；鱼亡或灯尽即失败', () => {
  const g = running();
  loadWatch(g, 4, false);
  assert.equal(g.level.boss, true);
  g.bossDefeated = true;
  tick(g, 1);
  assert.equal(g.phase, 'victory');
  assert.equal(g.result?.won, true);
  assert.equal(g.result?.watch, 5);

  const g2 = running();
  g2.fish.hp = 0;
  tick(g2, 1);
  assert.equal(g2.phase, 'gameover');
  assert.equal(g2.result?.won, false);

  const g3 = running();
  for (const l of g3.lanterns) l.sunk = true;
  tick(g3, 1);
  assert.equal(g3.phase, 'gameover');
  assert.match(g3.result?.reason ?? '', /荷灯/);

  // 无尽夜第一次失败时，结算夜数应从 1 起算
  const g4 = running();
  enterEndless(g4);
  g4.fish.hp = 0;
  tick(g4, 1);
  assert.equal(g4.phase, 'gameover');
  assert.equal(g4.result?.endless, true);
  assert.equal(g4.result?.watch, 1);
});

test('无尽夜：种子生成确定、难度递增、每五轮墨兽回潮', () => {
  const a = endlessWatch(0, 999);
  const b = endlessWatch(0, 999);
  assert.deepEqual(a, b);
  const c = endlessWatch(1, 999);
  assert.notDeepEqual(a, c);
  assert.ok(a.vents.length >= 2 && a.lanterns.length >= 2);
  for (const v of [...a.vents, ...a.lanterns, ...a.anchors]) {
    assert.ok(v.x >= 0 && v.x <= 1 && v.y >= 0 && v.y <= 1);
  }
  assert.equal(endlessWatch(4, 999).boss, true);

  const g = running(999);
  enterEndless(g);
  assert.equal(g.endless, true);
  assert.equal(g.watchIndex, 5);
  assert.equal(g.level.index, 5);
});

// ---- 确定性 ---------------------------------------------------------------

test('确定性：同种子同输入的两次模拟结果一致', () => {
  function scripted(seed: number) {
    const g = createGame(seed);
    startRun(g, seed);
    const intent = { moveX: 0, moveY: 0, pulse: false, dash: false };
    for (let i = 0; i < 600; i++) {
      intent.moveX = i % 120 < 60 ? 1 : -1;
      intent.moveY = i % 90 < 45 ? 0.6 : -0.4;
      intent.pulse = i === 30 || i === 120 || i === 240;
      stepGame(g, FIXED_DT, intent);
    }
    return {
      x: g.fish.x,
      y: g.fish.y,
      score: g.score,
      pulses: g.pulses,
      hits: g.vents.map((v) => v.hits),
      enemies: g.enemies.map((e) => `${e.kind}:${e.x.toFixed(2)},${e.y.toFixed(2)},${e.hp}`),
      phase: g.phase,
    };
  }
  assert.deepEqual(scripted(777), scripted(777));
});

// ---- HUD 快照 --------------------------------------------------------------

test('HUD：快照字段与模拟状态一致', () => {
  const g = running();
  const h = getHud(g, false, false);
  assert.equal(h.phase, 'playing');
  assert.equal(h.ventsTotal, 1);
  assert.equal(h.lanternsTotal, 1);
  assert.equal(h.hp, CONFIG.fishMaxHp);
  assert.ok(h.energy > 0);
  assert.equal(h.bossHp, -1);
});

// ---- 存档 -----------------------------------------------------------------

test('存档：默认值、往返、损坏回退、战绩与大厅摘要', () => {
  const store = new Map<string, string>();
  const mem = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, v),
  };
  assert.equal(loadMeta(mem).bestScore, 0);
  const meta = { ...defaultMeta(), bestScore: 4200, muted: true };
  saveMeta(meta, mem);
  assert.equal(loadMeta(mem).bestScore, 4200);
  assert.equal(loadMeta(mem).muted, true);
  assert.ok(store.has(STORAGE_KEY));

  const corrupt = { getItem: () => '{坏 JSON', setItem: () => undefined };
  assert.equal(loadMeta(corrupt).bestScore, 0);
  assert.equal(normalizeMeta({ bestScore: 'x', runs: -3 }).bestScore, 0);
  assert.equal(normalizeMeta(null).runs, 0);

  const win = recordResult(defaultMeta(), {
    won: true, reason: '五更尽', endless: false, score: 5000, watch: 5, kills: 9, saved: 3, pulses: 40,
  });
  assert.equal(win.wins, 1);
  assert.equal(win.bestWatch, 5);
  assert.equal(win.bestScore, 5000);

  const loss = recordResult(defaultMeta(), {
    won: false, reason: '灯灭', endless: false, score: 120, watch: 3, kills: 2, saved: 0, pulses: 10,
  });
  assert.equal(loss.bestWatch, 3);

  const endless = recordResult(defaultMeta(), {
    won: false, reason: '无尽终', endless: true, score: 900, watch: 6, kills: 12, saved: 4, pulses: 60,
  });
  assert.equal(endless.endlessBest, 900);

  assert.equal(readProgress({ getItem: () => null }), null);
  const summary = readProgress({
    getItem: () => JSON.stringify({ ...defaultMeta(), runs: 1, bestScore: 3200, bestWatch: 2 }),
  });
  assert.ok(summary?.includes('3,200'));
  assert.ok(summary?.includes('第 2 更'));
});
