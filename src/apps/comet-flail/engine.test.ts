import assert from 'node:assert/strict';
import test from 'node:test';
import { botInput, createBotMemory, type BotProfile } from './bot.ts';
import { damageEnemy } from './combat.ts';
import { BOON_DEFS, BOON_IDS, DIFFICULTY_DEFS, ENCOUNTERS, TUTORIAL_STEPS } from './content.ts';
import { spawnEnemy } from './core.ts';
import { STEP, chooseBoon, concurrentCap, createRun, emptyInput, makeCheckpoint, restoreRun, rollOffers, startEncounter, stepGame } from './engine.ts';
import { TUTORIAL_DONE, createTutorialProgress, tutorialDemoInput, updateTutorial } from './session.ts';
import { HEAT_HOT, WHIRL_LIMIT, aimAngle, inSweetArc } from './star.ts';
import { COMET_META_KEY, COMET_RUN_KEY, defaultMeta, loadCheckpoint, loadMeta, parseCheckpoint, parseMeta, saveCheckpoint, saveMeta } from './storage.ts';
import type { Difficulty, Enemy, GameEvent, InputFrame, RunState } from './types.ts';

const DIFFICULTIES: Difficulty[] = ['casual', 'standard', 'master'];

function frame(patch: Partial<InputFrame> = {}): InputFrame {
  return { ...emptyInput(), ...patch };
}

/** Steps the simulation and returns every event it emitted */
function run(s: RunState, seconds: number, input: (s: RunState) => InputFrame = () => frame()): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds / STEP); i += 1) {
    stepGame(s, input(s));
    events.push(...s.events.splice(0));
  }
  return events;
}

/** An open arena with nothing spawning, for isolated weapon checks */
function sandbox(difficulty: Difficulty = 'standard'): RunState {
  const s = createRun(difficulty, 7, true);
  s.enemies = [];
  s.events.length = 0;
  return s;
}

function readyEnemy(s: RunState, kind: Enemy['kind'], x: number, y: number): Enemy {
  const e = spawnEnemy(s, kind, x, y, 0);
  e.state = 'move';
  return e;
}

/** Whirls to full heat, then lets go as the star crosses the aim line */
function perfectThrow(s: RunState): GameEvent {
  const aim = { aimX: s.hero.x + 400, aimY: s.hero.y };
  run(s, 0.02, () => frame({ ...aim, whirlHeld: true, whirlPress: s.star.mode === 'drag' }));
  run(s, 1.5, () => frame({ ...aim, whirlHeld: true }));
  for (let i = 0; i < 600; i += 1) {
    const release = inSweetArc(s, aimAngle(s, aim));
    const events = run(s, STEP, () => frame({ ...aim, whirlHeld: !release }));
    const thrown = events.find((e) => e.type === 'throw');
    if (thrown) return thrown;
  }
  throw new Error('the star never left the hand');
}

function botRun(difficulty: Difficulty, seed: number, profile: BotProfile) {
  const s = createRun(difficulty, seed);
  const memory = createBotMemory(profile);
  let wall = 0;
  while (s.phase !== 'victory' && s.phase !== 'defeat' && wall < 900) {
    if (s.phase === 'boon') chooseBoon(s, s.offers[0]);
    stepGame(s, botInput(s, memory, STEP));
    s.events.length = 0;
    wall += STEP;
  }
  return s;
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

test('same seed and inputs replay to an identical state', () => {
  const play = () => {
    const s = createRun('standard', 4242);
    const memory = createBotMemory();
    run(s, 40, (state) => botInput(state, memory, STEP));
    return s;
  };
  assert.deepEqual(play(), play());
});

test('difficulty knobs all move in the harder direction', () => {
  const [c, s, m] = DIFFICULTIES.map((d) => DIFFICULTY_DEFS[d]);
  for (const [easy, hard] of [[c, s], [s, m]]) {
    assert.ok(easy.heroHp > hard.heroHp);
    assert.ok(easy.damageTaken < hard.damageTaken);
    assert.ok(easy.enemyHp < hard.enemyHp);
    assert.ok(easy.telegraph > hard.telegraph);
    assert.ok(easy.concurrent < hard.concurrent);
    assert.ok(easy.attackers < hard.attackers);
    assert.ok(easy.sweet > hard.sweet);
    assert.ok(easy.catchWindow > hard.catchWindow);
    assert.ok(easy.releaseBuffer > hard.releaseBuffer);
  }
});

test('the opening wave is a warm-up on every difficulty', () => {
  for (const d of DIFFICULTIES) {
    const s = createRun(d, 3);
    assert.ok(concurrentCap(s) <= 5);
    assert.ok(ENCOUNTERS[0].spawns.every(([kind]) => kind === 'imp'));
    let peak = 0;
    for (let i = 0; i < 20 / STEP; i += 1) {
      s.hero.invuln = 1;
      stepGame(s, frame());
      peak = Math.max(peak, s.enemies.length);
    }
    assert.ok(peak > 0 && peak <= 5, `${d} peak ${peak}`);
  }
});

test('holding spins the star up through every heat tier', () => {
  const s = sandbox();
  const events = run(s, 1.6, () => frame({ whirlHeld: true, whirlPress: s.star.mode === 'drag' }));
  assert.equal(s.star.mode, 'whirl');
  assert.equal(s.star.heat, 1);
  assert.deepEqual(events.flatMap((e) => (e.type === 'tier' ? [e.tier] : [])), [1, 2, 3]);
});

test('releasing in the golden arc is a perfect throw along the aim line', () => {
  const s = sandbox();
  const thrown = perfectThrow(s);
  assert.equal(thrown.type === 'throw' && thrown.perfect, true);
  assert.ok(Math.abs(Math.atan2(s.star.vy, s.star.vx)) < 0.05);
  assert.equal(s.perfects, 1);
});

test('an endless whirl slips out of the hand without counting as perfect', () => {
  const s = sandbox();
  const events = run(s, WHIRL_LIMIT + 0.1, () => frame({ whirlHeld: true, whirlPress: s.star.mode === 'drag' }));
  const thrown = events.find((e) => e.type === 'throw');
  assert.ok(thrown && thrown.type === 'throw' && !thrown.perfect);
});

test('pressing again as the star arrives catches it hot', () => {
  const s = sandbox();
  perfectThrow(s);
  let pressed = false;
  const events = run(s, 2, (state) => {
    const st = state.star;
    const near = st.mode === 'recall' && st.t > 0.05 && Math.hypot(st.x - state.hero.x, st.y - state.hero.y) < 130;
    if (near && !pressed) {
      pressed = true;
      return frame({ whirlHeld: true, whirlPress: true });
    }
    return frame({ whirlHeld: pressed });
  });
  assert.ok(events.some((e) => e.type === 'catch' && e.good));
  assert.equal(s.catches, 1);
  assert.equal(s.star.mode, 'whirl');
  assert.ok(s.star.heat >= HEAT_HOT);
});

test('a tiger shield turns aside a weak hit but breaks under a heavy one', () => {
  for (const heavy of [false, true]) {
    const s = sandbox();
    const e = readyEnemy(s, 'shield', 200, s.hero.y);
    e.face = Math.PI;
    Object.assign(s.star, { mode: 'flung', t: 0.1, x: 200 - e.r - 10, y: s.hero.y, vx: 1200, vy: 0, perfect: heavy, throwHeat: 0.5 });
    const events = run(s, STEP);
    assert.equal(events.some((ev) => ev.type === 'shieldBreak'), heavy);
    assert.equal(events.some((ev) => ev.type === 'block'), !heavy);
    assert.equal(e.hp < e.maxHp, heavy);
  }
});

test('three heavy blows crack the stone lion and stun it', () => {
  const s = sandbox();
  const lion = readyEnemy(s, 'lion', 200, 0);
  const armor = lion.armor;
  assert.equal(armor, 3);
  for (let i = 0; i < armor; i += 1) {
    lion.crackCd = 0;
    damageEnemy(s, lion, { dmg: 10, kx: 0, ky: 0, star: true, heavy: true });
  }
  assert.equal(lion.armor, 0);
  assert.equal(lion.state, 'stunned');
});

test('star fall spends the whole gauge and clears the impact area', () => {
  const s = sandbox();
  const imps = [0, 1, 2].map((i) => readyEnemy(s, 'imp', 260 + i * 30, s.hero.y));
  s.hero.energy = 100;
  const events = run(s, 1, (state) => frame({ aimX: 290, aimY: state.hero.y, ultPress: state.star.mode === 'drag' && state.hero.energy >= 100 }));
  assert.ok(events.some((e) => e.type === 'slam'));
  assert.ok(imps.every((e) => e.hp <= 0));
});

test('boon offers are distinct, respect level caps and open with a visible change', () => {
  const s = createRun('standard', 11);
  const first = rollOffers(s);
  assert.equal(new Set(first).size, 3);
  assert.ok(['twin', 'tail', 'shard', 'nova'].includes(first[0]));
  for (const id of BOON_IDS) s.boons[id] = BOON_DEFS[id].max;
  s.boons.thunder = 0;
  assert.deepEqual(rollOffers(s), ['thunder']);
});

test('a checkpoint restores the wave, boons and tallies', () => {
  const s = createRun('master', 99);
  s.boons = { heavy: 2, twin: 1 };
  Object.assign(s, { score: 1234, kills: 56, bestCombo: 12, perfects: 7, catches: 3, damageTaken: 20, time: 88 });
  s.hero.hp = 41;
  s.hero.energy = 60;
  startEncounter(s, 4);
  const store = memoryStore();
  saveCheckpoint(makeCheckpoint(s), store);
  const cp = loadCheckpoint(store);
  assert.ok(cp);
  const back = restoreRun(cp);
  assert.deepEqual(makeCheckpoint(back), { ...cp, rng: back.rng });
  assert.equal(back.encounter, 4);
  assert.equal(back.phase, 'banner');
  saveCheckpoint(null, store);
  assert.equal(store.data.has(COMET_RUN_KEY), false);
});

test('corrupt or hostile saves fall back safely', () => {
  for (const raw of ['', '{', 'null', '[1]', '{"version":9}', '{"version":1,"preferredDifficulty":"toString"}']) {
    assert.deepEqual(parseMeta(raw), defaultMeta(), raw);
    assert.equal(parseCheckpoint(raw), null, raw);
  }
  assert.equal(parseCheckpoint('{"version":1,"difficulty":"standard","encounter":99,"hp":10}'), null);
  assert.equal(parseCheckpoint('{"version":1,"difficulty":"standard","encounter":1,"hp":-3}'), null);
  const cp = parseCheckpoint('{"version":1,"difficulty":"standard","encounter":1,"hp":10,"boons":{"heavy":40,"bogus":2}}');
  assert.deepEqual(cp?.boons, { heavy: BOON_DEFS.heavy.max });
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
  const store = memoryStore();
  saveMeta({ ...defaultMeta(), bestScore: 900 }, store);
  assert.ok(store.data.has(COMET_META_KEY));
  assert.equal(loadMeta(store).bestScore, 900);
});

test('the demonstration can walk through every tutorial step', () => {
  const s = createRun('standard', 5, true);
  const t = createTutorialProgress();
  for (let i = 0; i < 90 / STEP && t.step < TUTORIAL_DONE; i += 1) {
    stepGame(s, tutorialDemoInput(s, t, STEP));
    updateTutorial(t, s, s.events.splice(0), STEP);
  }
  assert.equal(TUTORIAL_STEPS.length, TUTORIAL_DONE);
  assert.equal(t.step, TUTORIAL_DONE);
  assert.equal(s.hero.hp, s.hero.maxHp);
});

test('merely holding the whirl does not clear the throwing lesson', () => {
  const s = createRun('standard', 5, true);
  const t = createTutorialProgress();
  t.step = 2;
  for (let i = 0; i < 12 / STEP; i += 1) {
    stepGame(s, frame({ whirlHeld: true, whirlPress: s.star.mode === 'drag', aimX: 300, aimY: 0 }));
    updateTutorial(t, s, s.events.splice(0), STEP);
  }
  assert.equal(t.step, 2);
});

test('a skilled pilot clears the night on every difficulty within a few minutes', () => {
  for (const d of DIFFICULTIES) {
    const results = [1, 2, 3].map((seed) => botRun(d, seed, 'ace'));
    const wins = results.filter((s) => s.phase === 'victory');
    assert.ok(wins.length >= 2, `${d}: ${wins.length}/3 wins`);
    for (const s of wins) assert.ok(s.time > 180 && s.time < 480, `${d}: ${s.time.toFixed(0)}s`);
  }
});

test('an ordinary pilot wins on casual and gets further there than on master', () => {
  const reach = (d: Difficulty) => [1, 2, 3, 4].map((seed) => botRun(d, seed, 'casual'));
  const casual = reach('casual');
  const master = reach('master');
  const wins = (list: RunState[]) => list.filter((s) => s.phase === 'victory').length;
  assert.ok(wins(casual) >= 3, `casual ${wins(casual)}/4`);
  assert.ok(wins(master) <= wins(casual));
  const hpLeft = (list: RunState[]) => list.reduce((sum, s) => sum + s.damageTaken / s.hero.maxHp, 0);
  assert.ok(hpLeft(master) > hpLeft(casual));
});
