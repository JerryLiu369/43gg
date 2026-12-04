/**
 * 曲谱生成：把锣鼓经乐句按难度稀疏化，再排成带时间的鼓点。
 * 纯函数：同样的种子、难度与调用顺序必然排出同一份谱。
 */
import { DIFFICULTY_DEFS, KILL_LANE, PHRASES, PHRASE_BY_ID, TRAINING_PHRASE_IDS, type DifficultyDef, type Phrase } from './content.ts';
import { random } from './core.ts';
import type { Difficulty, GenState, Lane, NoteKind } from './types.ts';

export const SLOTS = 16;

export interface Cell {
  slot: number;
  lane: Lane;
  kind: NoteKind;
  /** 长锤占几个十六分位 */
  len: number;
}

export interface BarContext {
  difficulty: Difficulty;
  tier: 1 | 2 | 3;
  training: boolean;
  /** 这一小节必须带一道杀气 */
  forceKill: boolean;
  /** 破防 / 急急风期间不再放杀气 */
  allowKill: boolean;
  rng: { rng: number };
}

export interface BarResult {
  cells: Cell[];
  name: string;
  killPlaced: boolean;
}

export function createGen(): GenState {
  return { phrase: -1, bar: 0, lastPhrase: -1, sinceKill: 0, cycle: 0, name: '' };
}

export function parseBar(bar: string): string[] {
  const tokens = bar.trim().split(/\s+/);
  if (tokens.length !== SLOTS) throw new Error(`一小节必须是 ${SLOTS} 个十六分位：${bar}`);
  return tokens;
}

function laneOf(digit: string): Lane {
  return (Number(digit) - 1) as Lane;
}

/** 把一小节记谱展开成鼓点，并按难度稀疏化 */
export function barCells(tokens: string[], thin: DifficultyDef['thin'], minGap: number, dense: boolean, rng: { rng: number }): Cell[] {
  const cells: Cell[] = [];
  const last = [-99, -99, -99, -99];
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];
    if (tok === '.' || tok === '=') {
      i += 1;
      continue;
    }
    if (tok === 'K') {
      if (i - last[KILL_LANE] >= minGap) {
        cells.push({ slot: i, lane: KILL_LANE, kind: 'kill', len: 0 });
        last[KILL_LANE] = i;
      }
      i += 1;
      continue;
    }
    const roll = /^R([1-4])$/.exec(tok);
    if (roll) {
      const lane = laneOf(roll[1]);
      let len = 1;
      let j = i + 1;
      while (j < tokens.length && tokens[j] === '=') {
        len += 1;
        j += 1;
      }
      if (thin === 'eighths' && len > 5) len = 5;
      if (i - last[lane] >= minGap) {
        if (len >= 2) {
          cells.push({ slot: i, lane, kind: 'roll', len });
          last[lane] = i + len - 1;
        } else {
          cells.push({ slot: i, lane, kind: 'tap', len: 0 });
          last[lane] = i;
        }
      }
      i = j;
      continue;
    }
    const taps = /^([1-4])([1-4])?$/.exec(tok);
    if (!taps) throw new Error(`无法识别的鼓点：${tok}`);
    const lanes: Lane[] = taps[2] && thin !== 'eighths' ? [laneOf(taps[1]), laneOf(taps[2])] : [laneOf(taps[1])];
    for (const lane of lanes) {
      if (thin === 'eighths' && i % 2 === 1) continue;
      if (thin === 'half' && dense && i % 2 === 1 && random(rng) < 0.5) continue;
      if (i - last[lane] < minGap) continue;
      cells.push({ slot: i, lane, kind: 'tap', len: 0 });
      last[lane] = i;
    }
    i += 1;
  }
  if (thin === 'none') decorate(cells, minGap, rng);
  return cells.sort((a, b) => a.slot - b.slot || a.lane - b.lane);
}

/** 宗师加花：锣钹重音前补一记脆板 */
function decorate(cells: Cell[], minGap: number, rng: { rng: number }): void {
  const taken = new Set<number>();
  for (const c of cells) {
    taken.add(c.slot);
    if (c.kind === 'roll') for (let k = 1; k < c.len; k += 1) taken.add(c.slot + k);
  }
  const extra: Cell[] = [];
  for (const c of cells) {
    if (c.kind !== 'tap' || c.lane < 2) continue;
    const slot = c.slot - 1;
    if (slot < 0 || taken.has(slot) || random(rng) > 0.35) continue;
    const clash = cells.some((o) => o.lane === 0 && Math.abs(o.slot - slot) < minGap);
    if (clash) continue;
    taken.add(slot);
    extra.push({ slot, lane: 0, kind: 'tap', len: 0 });
  }
  cells.push(...extra);
}

/** 在空位上补一道杀气；实在挤不下就放弃 */
export function injectKill(cells: Cell[], minGap: number): Cell[] {
  const taken = new Set<number>();
  for (const c of cells) {
    taken.add(c.slot);
    if (c.kind === 'roll') for (let k = 1; k < c.len; k += 1) taken.add(c.slot + k);
  }
  for (const slot of [8, 10, 12, 6, 4, 2, 0, 14]) {
    if (taken.has(slot)) continue;
    if (cells.some((c) => c.lane === KILL_LANE && Math.abs(c.slot - slot) < minGap)) continue;
    const added: Cell = { slot, lane: KILL_LANE, kind: 'kill', len: 0 };
    return [...cells, added].sort((a, b) => a.slot - b.slot || a.lane - b.lane);
  }
  return cells;
}

function pickPhrase(gen: GenState, ctx: BarContext, d: DifficultyDef): Phrase {
  const cap = Math.min(ctx.tier, d.maxTier) as 1 | 2 | 3;
  const same = PHRASES.filter((p) => p.tier === cap);
  const lower = PHRASES.filter((p) => p.tier < cap);
  let pool = same.length === 0 || (lower.length > 0 && random(ctx.rng) < 0.2) ? (lower.length > 0 ? lower : PHRASES) : same;
  const wantKill = ctx.allowKill && (ctx.forceKill || gen.sinceKill >= d.killEvery);
  const killPool = pool.filter((p) => p.kill);
  const plainPool = pool.filter((p) => !p.kill);
  if (wantKill && killPool.length > 0 && random(ctx.rng) < 0.8) pool = killPool;
  else if (!wantKill && plainPool.length > 0) pool = plainPool;
  const fresh = pool.filter((p) => PHRASES.indexOf(p) !== gen.lastPhrase);
  if (fresh.length > 0) pool = fresh;
  return pool[Math.floor(random(ctx.rng) * pool.length)];
}

/** 排下一小节，并推进乐句状态 */
export function nextBar(gen: GenState, ctx: BarContext): BarResult {
  const d = DIFFICULTY_DEFS[ctx.difficulty];
  let phrase: Phrase;
  if (ctx.training) {
    const id = TRAINING_PHRASE_IDS[gen.cycle % TRAINING_PHRASE_IDS.length];
    gen.cycle += 1;
    phrase = PHRASE_BY_ID.get(id) ?? PHRASES[0];
  } else if (gen.phrase < 0) {
    phrase = pickPhrase(gen, ctx, d);
    gen.phrase = PHRASES.indexOf(phrase);
    gen.bar = 0;
    gen.name = phrase.name;
  } else {
    phrase = PHRASES[gen.phrase];
  }
  const tokens = parseBar(phrase.bars[gen.bar]);
  gen.bar += 1;
  if (gen.bar >= phrase.bars.length) {
    gen.phrase = -1;
    gen.bar = 0;
  }
  gen.lastPhrase = PHRASES.indexOf(phrase);
  gen.sinceKill = phrase.kill ? 0 : gen.sinceKill + 1;
  let cells = barCells(tokens, d.thin, d.minGap, phrase.tier >= 3, ctx.rng);
  let killPlaced = cells.some((c) => c.kind === 'kill');
  if (ctx.forceKill && ctx.allowKill && !killPlaced) {
    cells = injectKill(cells, d.minGap);
    killPlaced = cells.some((c) => c.kind === 'kill');
  }
  return { cells, name: phrase.name, killPlaced };
}
