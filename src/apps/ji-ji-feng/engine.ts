/**
 * 确定性对局模拟：判定、连击、彩头、架势、换段、叫好与三折流程。
 * 纯 TypeScript：不碰 DOM、计时器与音频；所有时间都是曲谱秒。
 */
import { createGen, nextBar } from './chart.ts';
import {
  ACTS,
  BOON_DEFS,
  BOON_IDS,
  DIFFICULTY_DEFS,
  KILL_DAMAGE,
  KILL_POISE,
  LANE_DAMAGE,
  LANE_POISE,
  ROLL_TICK,
  ROLL_TICK_DAMAGE,
} from './content.ts';
import { clamp, random } from './core.ts';
import type { BoonId, Checkpoint, Difficulty, GameEvent, Lane, Note, NoteKind, RunState } from './types.ts';

/** 固定步长：模拟与渲染解耦，测试按步推进 */
export const STEP = 1 / 120;
/** 曲谱始终提前排够这么多秒 */
export const LOOKAHEAD = 5.5;
/** 提前这么多秒敲下去算「抢板」，直接把这一板判漏 */
export const EARLY_LOCK = 0.3;
/** 杀气提前这么久亮出前摇 */
export const WINDUP = 0.62;
export const BANNER_TIME = 2.2;
export const BREAK_TIME = 2.0;

const LEAD_IN = 1.1;
const BURST_BEATS = 8;
const STAGGER_BEATS = 4;
const BEAT_AHEAD = 0.4;
const PRUNE_AT = 160;
const TRAINING_BPM = 92;

export function diff(s: RunState) {
  return DIFFICULTY_DEFS[s.difficulty];
}

export function boon(s: RunState, id: BoonId): number {
  return s.boons[id] ?? 0;
}

/** 当前生效的判定半窗（含「宽板」加成） */
export function windows(s: RunState): { perfect: number; good: number } {
  const d = diff(s);
  const k = 1 + 0.2 * boon(s, 'broad');
  return { perfect: d.perfect * k, good: d.good * k };
}

function emit(s: RunState, e: GameEvent): void {
  s.events.push(e);
}

function pushNote(s: RunState, t: number, lane: Lane, kind: NoteKind, dur = 0): Note {
  const n: Note = { id: s.nextId, t, lane, kind, dur, grade: null, done: false, holding: false, ticks: 0, cancelled: false, wound: false };
  s.nextId += 1;
  s.notes.push(n);
  return n;
}

function lastNoteT(s: RunState): number {
  const last = s.notes[s.notes.length - 1];
  return last ? last.t : s.time;
}

/** 作废 t 之后的鼓点并截断曲谱；返回被作废的 id */
function dropFrom(s: RunState, t: number): number[] {
  const ids: number[] = [];
  let end = s.notes.length;
  for (let i = s.cursor; i < s.notes.length; i += 1) {
    const n = s.notes[i];
    if (n.t < t) continue;
    if (!n.done && !n.cancelled) {
      n.cancelled = true;
      n.done = true;
      n.holding = false;
      ids.push(n.id);
    }
    if (end === s.notes.length) end = i;
  }
  s.notes.length = end;
  return ids;
}

function cancelKills(s: RunState, until: number): void {
  const ids: number[] = [];
  for (let i = s.cursor; i < s.notes.length; i += 1) {
    const n = s.notes[i];
    if (n.t > until) break;
    if (n.kind !== 'kill' || n.done || n.grade !== null) continue;
    n.cancelled = true;
    n.done = true;
    ids.push(n.id);
  }
  if (ids.length) emit(s, { type: 'cancel', ids });
}

export function createRun(difficulty: Difficulty, seed: number, training = false): RunState {
  const d = DIFFICULTY_DEFS[difficulty];
  const s: RunState = {
    difficulty,
    seed: seed | 0,
    rng: seed | 0,
    training,
    time: 0,
    stage: 'banner',
    stageT: 0,
    act: 0,
    phase: 0,
    bpm: 0,
    barT: 0,
    barIndex: 0,
    beatT: 0,
    beatIndex: 0,
    chartT: 0,
    notes: [],
    cursor: 0,
    gen: createGen(),
    hero: { hp: d.heroHp, maxHp: d.heroHp, cheer: 0, burst: 0, combo: 0, bestCombo: 0, ward: 0, steadyUsed: false },
    boss: { kind: 'dummy', hp: 1, maxHp: 1, poise: 1, maxPoise: 1, stagger: 0, anger: 0, fury: 1 },
    held: [false, false, false, false],
    score: 0,
    perfects: 0,
    goods: 0,
    misses: 0,
    parries: 0,
    rolls: 0,
    strays: 0,
    boons: {},
    offers: [],
    phasePending: false,
    nextId: 1,
    events: [],
  };
  if (training) startTraining(s);
  else startAct(s, 0);
  return s;
}

function startTraining(s: RunState): void {
  s.training = true;
  s.stage = 'play';
  s.stageT = 0;
  s.act = 0;
  s.phase = 0;
  s.bpm = TRAINING_BPM;
  s.boss = { kind: 'dummy', hp: 9999, maxHp: 9999, poise: 60, maxPoise: 60, stagger: 0, anger: 0, fury: 1 };
  s.notes = [];
  s.cursor = 0;
  s.gen = createGen();
  s.barT = s.time + 1.4;
  s.chartT = s.barT;
  s.beatT = s.barT;
  s.beatIndex = 0;
  s.phasePending = false;
}

export function startAct(s: RunState, act: number): void {
  const def = ACTS[act];
  const d = diff(s);
  s.act = act;
  s.stage = 'banner';
  s.stageT = 0;
  s.phase = 0;
  s.bpm = Math.round(def.bpm[0] * d.tempo);
  const hp = Math.round(def.hp * d.bossHp);
  s.boss = { kind: def.boss, hp, maxHp: hp, poise: def.poise, maxPoise: def.poise, stagger: 0, anger: 0, fury: 1 };
  s.notes = [];
  s.cursor = 0;
  s.gen = createGen();
  s.held = [false, false, false, false];
  s.hero.ward = boon(s, 'guard') > 0 ? 1 : 0;
  s.hero.steadyUsed = false;
  s.hero.burst = 0;
  s.hero.combo = 0;
  s.barT = s.time + BANNER_TIME + LEAD_IN;
  s.chartT = s.barT;
  s.barIndex = 0;
  s.beatT = s.barT;
  s.beatIndex = 0;
  s.phasePending = false;
  emit(s, { type: 'banner', act });
}

function addBar(s: RunState): void {
  const d = diff(s);
  const beat = 60 / s.bpm;
  const slot = beat / 4;
  const calm = s.boss.stagger > 0 || s.hero.burst > 0;
  const killDue = !s.training && !calm && (s.boss.anger >= d.anger || s.gen.sinceKill >= d.killEvery);
  const res = nextBar(s.gen, {
    difficulty: s.difficulty,
    tier: s.training ? 1 : ACTS[s.act].tier[s.phase],
    training: s.training,
    forceKill: killDue,
    allowKill: !calm,
    rng: s,
  });
  if (killDue && res.killPlaced) s.boss.anger = 0;
  // 跨小节也要守住同道间隔：以上一张谱里各道最后一击的落点为准
  const lastT = [-99, -99, -99, -99];
  for (const n of s.notes) {
    const end = n.kind === 'roll' ? n.t + n.dur - slot : n.t;
    if (end > lastT[n.lane]) lastT[n.lane] = end;
  }
  for (const c of res.cells) {
    const t = s.barT + c.slot * slot;
    if (t - lastT[c.lane] < d.minGap * slot - 1e-9) continue;
    pushNote(s, t, c.lane, c.kind, c.len * slot);
    lastT[c.lane] = c.kind === 'roll' ? t + c.len * slot - slot : t;
  }
  s.barT += 16 * slot;
  s.barIndex += 1;
  s.chartT = s.barT;
}

function ensureChart(s: RunState): void {
  while (s.barT < s.time + LOOKAHEAD) addBar(s);
}

function advanceCursor(s: RunState): void {
  while (s.cursor < s.notes.length && s.notes[s.cursor].done) s.cursor += 1;
  if (s.cursor > PRUNE_AT) {
    s.notes.splice(0, s.cursor - 8);
    s.cursor = 8;
  }
}

function emitBeats(s: RunState): void {
  const beat = 60 / s.bpm;
  if (s.beatT < s.time - 0.5) {
    const k = Math.ceil((s.time - s.beatT) / beat);
    s.beatT += k * beat;
    s.beatIndex += k;
  }
  while (s.beatT < s.time + BEAT_AHEAD) {
    const beatInBar = s.beatIndex % 4;
    emit(s, { type: 'beat', t: s.beatT, strong: beatInBar % 2 === 0, bar: Math.floor(s.beatIndex / 4), beatInBar, bpm: s.bpm });
    s.beatIndex += 1;
    s.beatT += beat;
  }
}

function windups(s: RunState): void {
  for (let i = s.cursor; i < s.notes.length; i += 1) {
    const n = s.notes[i];
    if (n.t - WINDUP > s.time) break;
    if (n.kind !== 'kill' || n.wound || n.done) continue;
    n.wound = true;
    emit(s, { type: 'windup', id: n.id, t: n.t });
  }
}

function addCheer(s: RunState, v: number): void {
  const h = s.hero;
  if (h.burst > 0) return;
  const before = h.cheer;
  h.cheer = Math.min(100, h.cheer + v);
  if (before < 100 && h.cheer >= 100) emit(s, { type: 'cheerFull' });
}

function heal(s: RunState, v: number): void {
  const h = s.hero;
  if (h.hp <= 0) return;
  const before = h.hp;
  h.hp = Math.min(h.maxHp, h.hp + v);
  if (h.hp > before) emit(s, { type: 'heal', amount: h.hp - before });
}

function breakPoise(s: RunState): void {
  const beat = 60 / s.bpm;
  s.boss.stagger = STAGGER_BEATS * beat * (1 + 0.5 * boon(s, 'gong'));
  emit(s, { type: 'poiseBreak' });
  cancelKills(s, s.time + s.boss.stagger);
}

function damageBoss(s: RunState, dmg: number): void {
  if (s.training) return;
  const b = s.boss;
  b.hp = Math.max(0, b.hp - dmg);
  if (b.hp <= 0) return;
  if (s.phase < 2 && b.hp <= b.maxHp * (1 - (s.phase + 1) / 3)) requestPhase(s);
}

/** 血线压到下一段：留一个过门，换更急的板式 */
function requestPhase(s: RunState): void {
  if (s.phase >= 2 || s.phasePending) return;
  s.phasePending = true;
  const d = diff(s);
  const beat = 60 / s.bpm;
  const t0 = Math.max(s.time + d.approach + 0.3, lastNoteT(s) + 0.25);
  const ids = dropFrom(s, t0);
  if (ids.length) emit(s, { type: 'cancel', ids });
  pushNote(s, t0, 2, 'tap');
  pushNote(s, t0, 3, 'tap');
  pushNote(s, t0 + beat, 1, 'tap');
  s.phase += 1;
  s.bpm = Math.round(ACTS[s.act].bpm[s.phase] * d.tempo);
  s.barT = t0 + 2 * beat;
  s.beatT = t0;
  s.beatIndex = 0;
  s.boss.poise = s.boss.maxPoise;
  s.boss.stagger = 0;
  s.boss.anger = 0;
  s.boss.fury = 1;
  s.gen = createGen();
  s.hero.steadyUsed = false;
  s.phasePending = false;
  emit(s, { type: 'phase', phase: s.phase, bpm: s.bpm });
}

function hitNote(s: RunState, n: Note, grade: 'perfect' | 'good', delta: number): void {
  const d = diff(s);
  const h = s.hero;
  const b = s.boss;
  n.grade = grade;
  h.combo += 1;
  if (h.combo > h.bestCombo) h.bestCombo = h.combo;
  const comboMult = 1 + Math.min(h.combo, 80) / 160;

  let dmg: number = n.kind === 'kill' ? KILL_DAMAGE : LANE_DAMAGE[n.lane];
  if (n.lane === 1) dmg *= 1 + 0.3 * boon(s, 'heavy');
  if (n.lane === 0) dmg *= 1 + 0.4 * boon(s, 'crisp');
  dmg *= grade === 'perfect' ? 1.6 : 1;
  dmg *= comboMult;
  if (b.stagger > 0) dmg *= 1.6;
  if (h.burst > 0) dmg *= 2 * (1 + 0.1 * boon(s, 'tight'));

  if (n.kind === 'roll') n.holding = true;
  else n.done = true;

  if (b.stagger <= 0 && b.poise > 0) {
    let poise: number = n.kind === 'kill' ? KILL_POISE : LANE_POISE[n.lane];
    if (n.lane === 2) poise *= 1 + boon(s, 'gong');
    b.poise = Math.max(0, b.poise - poise);
    if (b.poise <= 0) breakPoise(s);
  }

  if (grade === 'perfect') s.perfects += 1;
  else s.goods += 1;
  if (n.kind === 'kill') {
    s.parries += 1;
    b.anger = 0;
    b.fury = 1;
  }
  let cheer = n.kind === 'kill' ? 8 : grade === 'perfect' ? 2.5 : 1.2;
  if (n.lane === 0 && boon(s, 'crisp') > 0) cheer += 0.8;
  addCheer(s, cheer * d.cheer * (1 + 0.3 * boon(s, 'cheer')));
  if (n.kind === 'kill' && boon(s, 'cymbal') > 0) heal(s, 8 * boon(s, 'cymbal'));
  if (h.burst > 0) heal(s, 1.2);
  s.score += Math.round((n.kind === 'kill' ? 400 : grade === 'perfect' ? 150 : 100) * comboMult);

  emit(s, { type: 'hit', id: n.id, lane: n.lane, kind: n.kind, grade, dmg, combo: h.combo, delta });
  damageBoss(s, dmg);
}

function missNote(s: RunState, n: Note, reason: 'late' | 'early'): void {
  const h = s.hero;
  n.grade = 'miss';
  n.done = true;
  n.holding = false;
  s.misses += 1;
  if (reason === 'late' && boon(s, 'steady') > 0 && !h.steadyUsed && h.combo > 0) h.steadyUsed = true;
  else h.combo = 0;
  if (!s.training) s.boss.anger += 1;
  emit(s, { type: 'miss', id: n.id, lane: n.lane, kind: n.kind, reason });
  if (n.kind !== 'kill' || s.training) return;
  if (h.ward > 0) {
    h.ward -= 1;
    emit(s, { type: 'hurt', dmg: 0, hp: h.hp, warded: true });
    return;
  }
  const dmg = Math.round(diff(s).killDamage * s.boss.fury);
  h.hp = Math.max(0, h.hp - dmg);
  s.boss.fury = Math.min(1.6, s.boss.fury + 0.2);
  emit(s, { type: 'hurt', dmg, hp: h.hp, warded: false });
}

function rolls(s: RunState): void {
  for (let i = s.cursor; i < s.notes.length; i += 1) {
    const n = s.notes[i];
    if (n.t > s.time) break;
    if (!n.holding || n.done) continue;
    const end = n.t + n.dur;
    const due = Math.floor((Math.min(s.time, end) - n.t) / ROLL_TICK);
    while (n.ticks < due) {
      n.ticks += 1;
      let dmg = ROLL_TICK_DAMAGE * (1 + 0.3 * boon(s, 'heavy'));
      if (s.boss.stagger > 0) dmg *= 1.6;
      if (s.hero.burst > 0) dmg *= 2 * (1 + 0.1 * boon(s, 'tight'));
      s.score += 40;
      addCheer(s, 0.6 * diff(s).cheer);
      emit(s, { type: 'rollTick', lane: n.lane, dmg });
      damageBoss(s, dmg);
    }
    if (s.time >= end) {
      n.holding = false;
      n.done = true;
      s.rolls += 1;
      emit(s, { type: 'rollEnd', lane: n.lane, complete: true });
    }
  }
}

function autoMiss(s: RunState): void {
  const good = windows(s).good;
  for (let i = s.cursor; i < s.notes.length; i += 1) {
    const n = s.notes[i];
    if (n.t + good >= s.time) break;
    if (n.done || n.grade !== null) continue;
    missNote(s, n, 'late');
  }
}

function timers(s: RunState, dt: number): void {
  const h = s.hero;
  if (h.burst > 0) {
    h.burst -= dt;
    if (h.burst <= 0) {
      h.burst = 0;
      emit(s, { type: 'burstEnd' });
    }
  }
  const b = s.boss;
  if (b.stagger > 0) {
    b.stagger -= dt;
    if (b.stagger <= 0) {
      b.stagger = 0;
      b.poise = b.maxPoise;
      emit(s, { type: 'poiseRestore' });
    }
  }
}

function bossDown(s: RunState): void {
  s.stage = 'break';
  s.stageT = 0;
  const ids = dropFrom(s, s.time);
  if (ids.length) emit(s, { type: 'cancel', ids });
  s.hero.burst = 0;
  s.boss.stagger = 0;
  s.score += Math.round(s.hero.hp * 6);
  emit(s, { type: 'bossDown', act: s.act });
}

/** 推进曲谱时间 dt 秒 */
export function stepSong(s: RunState, dt = STEP): void {
  if (s.stage === 'boon') {
    s.stageT += dt;
    if (s.offers.length === 0) startAct(s, s.act + 1);
    return;
  }
  if (s.stage === 'victory' || s.stage === 'defeat') {
    s.stageT += dt;
    return;
  }
  s.time += dt;
  s.stageT += dt;
  if (s.stage === 'banner') {
    ensureChart(s);
    if (s.stageT < BANNER_TIME) return;
    s.stage = 'play';
    s.stageT = 0;
  }
  if (s.stage === 'break') {
    if (s.stageT < BREAK_TIME) return;
    if (s.act >= ACTS.length - 1) {
      s.stage = 'victory';
      s.stageT = 0;
      s.score += Math.round(s.hero.hp * 12);
      emit(s, { type: 'victory' });
    } else {
      s.offers = rollOffers(s);
      s.stage = 'boon';
      s.stageT = 0;
    }
    return;
  }
  emitBeats(s);
  windups(s);
  rolls(s);
  autoMiss(s);
  timers(s, dt);
  ensureChart(s);
  if (!s.training) {
    if (s.boss.hp <= 0) bossDown(s);
    else if (s.hero.hp <= 0) {
      s.stage = 'defeat';
      s.stageT = 0;
      emit(s, { type: 'defeat' });
    }
  }
  advanceCursor(s);
}

/** 在曲谱时刻 t 敲响一道上的家伙 */
export function pressLane(s: RunState, lane: Lane, t: number): void {
  s.held[lane] = true;
  if (s.stage !== 'play') {
    emit(s, { type: 'stray', lane });
    return;
  }
  const w = windows(s);
  let cand: Note | null = null;
  for (let i = s.cursor; i < s.notes.length; i += 1) {
    const n = s.notes[i];
    if (n.t - t > EARLY_LOCK) break;
    if (n.lane !== lane || n.done || n.grade !== null || n.cancelled) continue;
    // 早已过窗的板此刻补判为漏，再往后找这一道上真正该敲的那一板
    if (t - n.t > w.good) {
      missNote(s, n, 'late');
      continue;
    }
    cand = n;
    break;
  }
  if (!cand) {
    s.strays += 1;
    emit(s, { type: 'stray', lane });
    return;
  }
  const delta = t - cand.t;
  if (delta < -w.good) {
    if (delta >= -EARLY_LOCK) missNote(s, cand, 'early');
    else {
      s.strays += 1;
      emit(s, { type: 'stray', lane });
    }
    return;
  }
  // 迟到超过合拍窗口：这一板算漏，不能因为曲谱还没推进到那一刻就白送
  if (delta > w.good) {
    missNote(s, cand, 'late');
    return;
  }
  hitNote(s, cand, Math.abs(delta) <= w.perfect ? 'perfect' : 'good', delta);
}

/** 在曲谱时刻 t 松开一道上的家伙（长锤提前松手就断） */
export function releaseLane(s: RunState, lane: Lane, t: number): void {
  s.held[lane] = false;
  if (s.stage !== 'play') return;
  for (let i = s.cursor; i < s.notes.length; i += 1) {
    const n = s.notes[i];
    if (n.t > t) break;
    if (n.lane !== lane || !n.holding || n.done) continue;
    if (t < n.t + n.dur - 0.12) {
      n.holding = false;
      n.done = true;
      emit(s, { type: 'rollEnd', lane, complete: false });
    }
    return;
  }
}

/** 彩头满了叫好：首领破防，台上换成一段急急风 */
export function triggerBurst(s: RunState): boolean {
  const h = s.hero;
  if (s.stage !== 'play' || h.cheer < 100 || h.burst > 0) return false;
  const d = diff(s);
  const beat = 60 / s.bpm;
  const beats = BURST_BEATS + 4 * boon(s, 'tight');
  h.cheer = 0;
  h.burst = d.approach + beats * beat;
  s.boss.stagger = Math.max(s.boss.stagger, h.burst);
  s.boss.anger = 0;
  const t0 = s.time + d.approach + 0.05;
  const ids = dropFrom(s, t0);
  if (ids.length) emit(s, { type: 'cancel', ids });
  const cycle: Lane[] = [1, 0, 2, 0, 3, 0, 1, 2];
  const steps = beats * 2;
  for (let i = 0; i < steps; i += 1) {
    const t = t0 + i * beat * 0.5;
    if (i === steps - 1) {
      pushNote(s, t, 0, 'tap');
      pushNote(s, t, 2, 'tap');
    } else pushNote(s, t, cycle[i % cycle.length], 'tap');
  }
  s.barT = t0 + beats * beat;
  s.beatT = t0;
  s.beatIndex = 0;
  s.gen = createGen();
  emit(s, { type: 'burst' });
  return true;
}

export function rollOffers(s: RunState): BoonId[] {
  const pool = BOON_IDS.filter((id) => boon(s, id) < BOON_DEFS[id].max);
  const picked: BoonId[] = [];
  while (picked.length < 3 && pool.length > 0) {
    picked.push(pool.splice(Math.floor(random(s) * pool.length), 1)[0]);
  }
  return picked;
}

export function chooseBoon(s: RunState, id: BoonId): boolean {
  if (s.stage !== 'boon' || !s.offers.includes(id)) return false;
  s.boons[id] = boon(s, id) + 1;
  s.hero.hp = Math.min(s.hero.maxHp, s.hero.hp + Math.round(s.hero.maxHp * 0.3));
  startAct(s, s.act + 1);
  return true;
}

export function makeCheckpoint(s: RunState): Checkpoint {
  return {
    version: 1,
    difficulty: s.difficulty,
    seed: s.seed,
    rng: s.rng,
    act: s.act,
    hp: s.hero.hp,
    maxHp: s.hero.maxHp,
    score: s.score,
    perfects: s.perfects,
    goods: s.goods,
    misses: s.misses,
    parries: s.parries,
    rolls: s.rolls,
    bestCombo: s.hero.bestCombo,
    boons: { ...s.boons },
    time: s.time,
  };
}

export function restoreRun(cp: Checkpoint): RunState {
  const s = createRun(cp.difficulty, cp.seed);
  s.rng = cp.rng;
  s.boons = { ...cp.boons };
  s.hero.maxHp = cp.maxHp;
  s.hero.hp = clamp(cp.hp, 1, cp.maxHp);
  s.hero.bestCombo = cp.bestCombo;
  s.score = cp.score;
  s.perfects = cp.perfects;
  s.goods = cp.goods;
  s.misses = cp.misses;
  s.parries = cp.parries;
  s.rolls = cp.rolls;
  s.time = cp.time;
  s.events.length = 0;
  startAct(s, clamp(Math.floor(cp.act), 0, ACTS.length - 1));
  return s;
}
