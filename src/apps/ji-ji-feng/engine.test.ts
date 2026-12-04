import assert from 'node:assert/strict';
import test from 'node:test';
import { botActions, botWantsBurst, createBotMemory, type BotProfile } from './bot.ts';
import { SLOTS, barCells, createGen, injectKill, nextBar, parseBar } from './chart.ts';
import { ACTS, DIFFICULTY_DEFS, KILL_LANE, LANE_DAMAGE, PHRASES, TUTORIAL_STEPS } from './content.ts';
import {
  BANNER_TIME,
  EARLY_LOCK,
  STEP,
  chooseBoon,
  createRun,
  makeCheckpoint,
  pressLane,
  releaseLane,
  restoreRun,
  rollOffers,
  startAct,
  stepSong,
  triggerBurst,
  windows,
} from './engine.ts';
import {
  TUTORIAL_DONE,
  createDemoRun,
  createTutorialProgress,
  enterTutorialStep,
  keepDemoAlive,
  tutorialDemoActions,
  tutorialDemoBurst,
  updateTutorial,
} from './session.ts';
import { JJF_META_KEY, JJF_RUN_KEY, defaultMeta, loadCheckpoint, loadMeta, parseCheckpoint, parseMeta, saveCheckpoint, saveMeta } from './storage.ts';
import type { Difficulty, GameEvent, Lane, Note, RunState } from './types.ts';

const DIFFICULTIES: Difficulty[] = ['casual', 'standard', 'master'];

function stepFor(s: RunState, seconds: number, each?: (s: RunState) => void): GameEvent[] {
  const events: GameEvent[] = [];
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    each?.(s);
    stepSong(s, STEP);
    events.push(...s.events.splice(0));
  }
  return events;
}

function botRun(difficulty: Difficulty, seed: number, profile: BotProfile): RunState {
  const s = createRun(difficulty, seed);
  const memory = createBotMemory(profile, seed * 7 + 3);
  for (let guard = 0; guard < 900 / STEP && s.stage !== 'victory' && s.stage !== 'defeat'; guard += 1) {
    if (s.stage === 'boon') {
      chooseBoon(s, s.offers[0]);
      continue;
    }
    for (const a of botActions(s, memory)) {
      if (a.down) pressLane(s, a.lane, a.t);
      else releaseLane(s, a.lane, a.t);
    }
    if (botWantsBurst(s)) triggerBurst(s);
    stepSong(s, STEP);
    s.events.length = 0;
  }
  return s;
}

function freshNote(s: RunState, kind: Note['kind']): Note {
  const n = s.notes.find((x) => x.kind === kind && x.grade === null && !x.done && !x.cancelled);
  assert.ok(n, `找不到待打的 ${kind}`);
  return n;
}

/** 推进到第一道杀气被漏掉的那一刻 */
function untilKillMissed(s: RunState): GameEvent[] {
  for (let i = 0; i < 90 / STEP; i += 1) {
    stepSong(s, STEP);
    const events = s.events.splice(0);
    if (events.some((e) => e.type === 'miss' && e.kind === 'kill')) return events;
  }
  throw new Error('一直没有等到杀气');
}

function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

test('同一种子与同样的敲击必然复现同一局', () => {
  const play = () => {
    const s = createRun('standard', 4242);
    const memory = createBotMemory('ace');
    stepFor(s, 40, (state) => {
      for (const a of botActions(state, memory)) {
        if (a.down) pressLane(state, a.lane, a.t);
        else releaseLane(state, a.lane, a.t);
      }
    });
    return s;
  };
  assert.deepEqual(play(), play());
});

test('三档难度的旋钮都往更难的方向拧', () => {
  const [c, s, m] = DIFFICULTIES.map((d) => DIFFICULTY_DEFS[d]);
  for (const [easy, hard] of [[c, s], [s, m]]) {
    assert.ok(easy.tempo < hard.tempo);
    assert.ok(easy.perfect > hard.perfect);
    assert.ok(easy.good > hard.good);
    assert.ok(easy.approach > hard.approach);
    assert.ok(easy.heroHp > hard.heroHp);
    assert.ok(easy.killDamage < hard.killDamage);
    assert.ok(easy.killEvery >= hard.killEvery);
    assert.ok(easy.bossHp < hard.bossHp);
    assert.ok(easy.cheer > hard.cheer);
    assert.ok(easy.minGap >= hard.minGap);
    assert.ok(easy.anger > hard.anger);
    assert.ok(easy.maxTier <= hard.maxTier);
  }
});

test('乐句库：每小节 16 个十六分位，长锤有长度，杀气只走钹道', () => {
  for (const p of PHRASES) {
    for (const bar of p.bars) {
      const tokens = parseBar(bar);
      assert.equal(tokens.length, SLOTS, p.id);
      tokens.forEach((tok, i) => {
        if (tok === 'K') return;
        if (tok === '.' || tok === '=') {
          assert.ok(tok !== '=' || i > 0, `${p.id} 的长锤不能从空拍开始`);
          return;
        }
        assert.match(tok, /^(R[1-4]|[1-4]{1,2})$/, `${p.id}: ${tok}`);
      });
      for (let i = 0; i < tokens.length; i += 1) {
        if (!tokens[i].startsWith('R')) continue;
        assert.ok(tokens[i + 1] === '=', `${p.id} 的长锤至少要有两拍`);
      }
      const cells = barCells(tokens, 'none', 1, true, { rng: 1 });
      assert.ok(cells.length > 0, `${p.id} 排不出鼓点`);
      for (const c of cells) {
        if (c.kind === 'kill') assert.equal(c.lane, KILL_LANE);
        if (c.kind === 'roll') assert.ok(c.len >= 2);
      }
    }
  }
});

test('补杀气只会落在空位上', () => {
  const cells = injectKill([{ slot: 8, lane: 0, kind: 'tap', len: 0 }], 2);
  const kill = cells.find((c) => c.kind === 'kill');
  assert.ok(kill);
  assert.notEqual(kill.slot, 8);
  assert.equal(kill.lane, KILL_LANE);
});

test('排出的谱面合法：有序、同道不挤、长锤不压别的鼓点、开场留足空当', () => {
  for (const difficulty of DIFFICULTIES) {
    const d = DIFFICULTY_DEFS[difficulty];
    for (let act = 0; act < ACTS.length; act += 1) {
      const s = createRun(difficulty, 31 + act);
      if (act > 0) startAct(s, act);
      s.events.length = 0;
      stepFor(s, 30);
      assert.ok(s.notes.length > 20, `${difficulty} 第 ${act + 1} 折鼓点太少`);
      assert.ok(s.notes[0].t >= BANNER_TIME + 1, '第一板不能贴着开场横幅');
      const last = [-99, -99, -99, -99];
      for (let i = 0; i < s.notes.length; i += 1) {
        const n = s.notes[i];
        if (i > 0) assert.ok(n.t >= s.notes[i - 1].t, '鼓点必须按时间递增');
        if (n.kind === 'kill') assert.equal(n.lane, KILL_LANE);
        if (n.kind === 'roll') assert.ok(n.dur > 0);
        const slot = 60 / s.bpm / 4;
        assert.ok(n.t - last[n.lane] >= d.minGap * slot - 1e-6, `${difficulty} 第 ${act + 1} 折同道太挤`);
        last[n.lane] = n.kind === 'roll' ? n.t + n.dur - slot : n.t;
      }
    }
  }
});

test('判定：正板、合拍、抢板、漏板与空槌各归各位', () => {
  const s = createRun('standard', 11, true);
  stepFor(s, 2);
  const w = windows(s);

  const a = freshNote(s, 'tap');
  pressLane(s, a.lane, a.t + w.perfect * 0.5);
  assert.equal(a.grade, 'perfect');
  assert.equal(s.perfects, 1);
  assert.equal(s.hero.combo, 1);

  const b = freshNote(s, 'tap');
  pressLane(s, b.lane, b.t + w.perfect + (w.good - w.perfect) * 0.5);
  assert.equal(b.grade, 'good');
  assert.equal(s.goods, 1);
  assert.equal(s.hero.combo, 2);

  const c = freshNote(s, 'tap');
  pressLane(s, c.lane, c.t - (w.good + 0.05));
  assert.equal(c.grade, 'miss');
  assert.equal(s.hero.combo, 0, '抢板要断连击');
  assert.ok(EARLY_LOCK > w.good);

  const e = freshNote(s, 'tap');
  stepFor(s, e.t - s.time + w.good + 0.05);
  assert.equal(e.grade, 'miss');
  const misses = s.misses;
  pressLane(s, e.lane, s.time);
  assert.equal(s.misses, misses, '已经漏过的板再敲只能算空槌');

  const before = s.strays;
  const other = ([0, 1, 2, 3] as Lane[]).find((l) => !s.notes.some((n) => n.lane === l && !n.done && n.t - s.time < 2 && n.t - s.time > 0.4));
  if (other !== undefined) {
    pressLane(s, other, s.time);
    assert.equal(s.strays, before + 1);
  }
});

test('长锤：按住持续结算，提前松手就断', () => {
  const s = createRun('standard', 21, true);
  stepFor(s, 2);
  const roll = freshNote(s, 'roll');
  pressLane(s, roll.lane, roll.t);
  assert.equal(roll.holding, true);
  const events = stepFor(s, roll.t - s.time + roll.dur + 0.1);
  assert.ok(events.some((e) => e.type === 'rollTick'));
  assert.ok(events.some((e) => e.type === 'rollEnd' && e.complete));
  assert.equal(s.rolls, 1);

  stepFor(s, 9);
  const second = freshNote(s, 'roll');
  pressLane(s, second.lane, second.t);
  stepFor(s, second.t - s.time + 0.05);
  releaseLane(s, second.lane, s.time);
  assert.equal(second.done, true);
  assert.equal(second.holding, false);
  assert.equal(s.rolls, 1, '提前松手的长锤不算完成');
});

test('杀气漏接会掉气血，护身靠能抵一次', () => {
  const first = (boons: RunState['boons']) => {
    const s = createRun('standard', 5);
    s.boons = boons;
    startAct(s, 0);
    s.events.length = 0;
    const events = untilKillMissed(s);
    return { s, events };
  };
  const bare = first({});
  assert.equal(bare.s.hero.hp, bare.s.hero.maxHp - DIFFICULTY_DEFS.standard.killDamage);
  assert.ok(bare.events.some((e) => e.type === 'hurt' && !e.warded));
  const warded = first({ guard: 1 });
  assert.equal(warded.s.hero.hp, warded.s.hero.maxHp);
  assert.equal(warded.s.hero.ward, 0);
  assert.ok(warded.events.some((e) => e.type === 'hurt' && e.warded));
});

test('架势打空即破防：伤害更高，窗口内的杀气被化掉', () => {
  const s = createRun('standard', 8);
  s.events.length = 0;
  stepFor(s, BANNER_TIME + 1.5);
  const n = freshNote(s, 'tap');
  s.boss.poise = 1;
  const hp = s.boss.hp;
  pressLane(s, n.lane, n.t);
  assert.ok(s.boss.stagger > 0);
  assert.ok(s.events.some((e) => e.type === 'poiseBreak'));
  assert.ok(s.boss.hp < hp);
  const pendingKills = s.notes.filter((k) => k.kind === 'kill' && !k.done && k.t <= s.time + s.boss.stagger);
  assert.equal(pendingKills.length, 0);

  const next = freshNote(s, 'tap');
  assert.ok(s.boss.stagger > 0);
  s.events.length = 0;
  pressLane(s, next.lane, next.t);
  const hit = s.events.find((e) => e.type === 'hit');
  assert.ok(hit && hit.type === 'hit');
  const expected = LANE_DAMAGE[hit.lane] * 1.6 * (1 + Math.min(hit.combo, 80) / 160) * 1.6;
  assert.ok(Math.abs(hit.dmg - expected) < 1e-6, `${hit.dmg} vs ${expected}`);
});

test('彩头满了才能叫好：急急风期间伤害翻倍并回血，结束后不能再叫', () => {
  const s = createRun('standard', 15);
  s.events.length = 0;
  stepFor(s, BANNER_TIME + 1.5);
  assert.equal(triggerBurst(s), false);
  s.hero.cheer = 100;
  s.hero.hp = 40;
  assert.equal(triggerBurst(s), true);
  assert.equal(s.hero.cheer, 0);
  assert.ok(s.hero.burst > 0);
  assert.ok(s.boss.stagger > 0);
  assert.ok(s.events.some((e) => e.type === 'burst'));
  assert.equal(triggerBurst(s), false, '急急风期间不能叠加');

  const n = freshNote(s, 'tap');
  pressLane(s, n.lane, n.t);
  const hit = s.events.find((e) => e.type === 'hit');
  assert.ok(hit && hit.type === 'hit');
  const expected = LANE_DAMAGE[n.lane] * 1.6 * (1 + 1 / 160) * 1.6 * 2;
  assert.ok(Math.abs(hit.dmg - expected) < 1e-6, `${hit.dmg} vs ${expected}`);
  assert.ok(s.hero.hp > 40);

  const tail = stepFor(s, s.hero.burst + 0.2);
  assert.ok(tail.some((e) => e.type === 'burstEnd'));
  assert.equal(s.hero.burst, 0);
});

test('血线压到下一段：留过门、换更急的板式、架势回满', () => {
  const s = createRun('standard', 3);
  const memory = createBotMemory('ace');
  const startBpm = s.bpm;
  s.boss.hp = s.boss.maxHp * (2 / 3) + 4;
  s.boss.poise = 3;
  s.events.length = 0;
  let shifted = false;
  for (let i = 0; i < 20 / STEP && !shifted; i += 1) {
    for (const a of botActions(s, memory)) {
      if (a.down) pressLane(s, a.lane, a.t);
      else releaseLane(s, a.lane, a.t);
    }
    stepSong(s, STEP);
    const shift = s.events.find((e) => e.type === 'phase');
    if (shift && shift.type === 'phase') {
      shifted = true;
      assert.equal(shift.phase, 1);
      assert.equal(s.phase, 1);
      assert.equal(s.boss.poise, s.boss.maxPoise);
    }
    s.events.length = 0;
  }
  assert.ok(shifted, '血线压过三分之二就该换段');
  assert.ok(s.bpm > startBpm);
});

test('曲牌三选一互不相同，并且尊重层数上限', () => {
  const s = createRun('standard', 11);
  const offers = rollOffers(s);
  assert.equal(new Set(offers).size, 3);
  for (const id of Object.keys(s.boons)) s.boons[id as keyof typeof s.boons] = 99;
  s.boons = { heavy: 2, crisp: 2, gong: 1, cymbal: 2, steady: 1, tight: 1, broad: 2, guard: 1, cheer: 2 };
  assert.deepEqual(rollOffers(s), []);
});

test('存档往返一致，损坏或越界的数据安全回退', () => {
  const s = createRun('master', 99);
  s.boons = { heavy: 2, tight: 1 };
  s.hero.hp = 41;
  s.score = 1234;
  s.hero.bestCombo = 12;
  startAct(s, 2);
  const store = memoryStore();
  saveCheckpoint(makeCheckpoint(s), store);
  const cp = loadCheckpoint(store);
  assert.ok(cp);
  const back = restoreRun(cp);
  assert.deepEqual(makeCheckpoint(back), cp);
  assert.equal(back.act, 2);
  assert.equal(back.stage, 'banner');
  saveCheckpoint(null, store);
  assert.equal(store.data.has(JJF_RUN_KEY), false);

  for (const raw of ['', '{', 'null', '[1]', '{"version":9}', '{"version":1,"preferredDifficulty":"toString"}']) {
    assert.deepEqual(parseMeta(raw), defaultMeta(), raw);
    assert.equal(parseCheckpoint(raw), null, raw);
  }
  assert.equal(parseCheckpoint('{"version":1,"difficulty":"standard","act":99,"hp":10}'), null);
  assert.equal(parseCheckpoint('{"version":1,"difficulty":"standard","act":1,"hp":-3}'), null);
  const clamped = parseCheckpoint('{"version":1,"difficulty":"standard","act":1,"hp":10,"boons":{"heavy":40,"bogus":2}}');
  assert.deepEqual(clamped?.boons, { heavy: 2 });
  assert.equal(parseMeta('{"version":1,"offsetMs":9999}').offsetMs, 250);

  const broken = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('full');
    },
    removeItem: () => {},
  };
  assert.deepEqual(loadMeta(broken), defaultMeta());
  assert.doesNotThrow(() => saveMeta(defaultMeta(), broken));
  const fresh = memoryStore();
  saveMeta({ ...defaultMeta(), bestScore: 900 }, fresh);
  assert.equal(fresh.data.has(JJF_META_KEY), true);
  assert.equal(loadMeta(fresh).bestScore, 900);
});

test('带教：示范能亲手走完全部步骤，木桩局不掉血', () => {
  const s = createRun('standard', 5, true);
  const t = createTutorialProgress();
  assert.equal(TUTORIAL_STEPS.length, TUTORIAL_DONE);
  for (let i = 0; i < 150 / STEP && t.step < TUTORIAL_DONE; i += 1) {
    t.demo = true;
    enterTutorialStep(t, s);
    for (const a of tutorialDemoActions(s, t)) {
      if (a.down) pressLane(s, a.lane, a.t);
      else releaseLane(s, a.lane, a.t);
    }
    if (tutorialDemoBurst(t)) triggerBurst(s);
    stepSong(s, STEP);
    updateTutorial(t, s, s.events.splice(0));
  }
  assert.equal(t.step, TUTORIAL_DONE);
  assert.equal(s.hero.hp, s.hero.maxHp);
});

test('带教：只乱按不会跳过「打板眼」这一步', () => {
  const s = createRun('standard', 5, true);
  const t = createTutorialProgress();
  t.step = 1;
  for (let i = 0; i < 6 / STEP; i += 1) {
    if (i % 90 === 0) pressLane(s, 0, s.time);
    stepSong(s, STEP);
    updateTutorial(t, s, s.events.splice(0));
  }
  assert.equal(t.step, 1);
});

test('标题演示局自己打得下去，而且不会输', () => {
  const s = createDemoRun(77);
  const memory = createBotMemory('ace');
  let seen = s.stage;
  for (let i = 0; i < 60 / STEP; i += 1) {
    for (const a of botActions(s, memory)) {
      if (a.down) pressLane(s, a.lane, a.t);
      else releaseLane(s, a.lane, a.t);
    }
    stepSong(s, STEP);
    s.events.length = 0;
    seen = s.stage;
    keepDemoAlive(s, 77);
  }
  assert.notEqual(seen, 'defeat');
  assert.equal(s.hero.hp, s.hero.maxHp);
});

test('高手在三档难度都能把三折唱完', () => {
  for (const d of DIFFICULTIES) {
    const results = [1, 2, 3].map((seed) => botRun(d, seed, 'ace'));
    const wins = results.filter((s) => s.stage === 'victory');
    assert.ok(wins.length >= 2, `${d}: ${wins.length}/3`);
    for (const s of wins) assert.ok(s.time > 120 && s.time < 480, `${d}: ${s.time.toFixed(0)}s`);
  }
});

test('普通玩家在轻松能唱完，在宗师明显更吃力', () => {
  const reach = (d: Difficulty) => [1, 2, 3, 4].map((seed) => botRun(d, seed, 'casual'));
  const casual = reach('casual');
  const master = reach('master');
  const wins = (list: RunState[]) => list.filter((s) => s.stage === 'victory').length;
  assert.ok(wins(casual) >= 3, `casual ${wins(casual)}/4`);
  assert.ok(wins(master) <= wins(casual));
  const lost = (list: RunState[]) => list.reduce((sum, s) => sum + (s.hero.maxHp - s.hero.hp) / s.hero.maxHp, 0);
  assert.ok(lost(master) > lost(casual));
});
