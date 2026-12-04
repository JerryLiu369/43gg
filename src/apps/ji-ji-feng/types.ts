/**
 * 《急急风》—— 戏曲锣鼓节奏对决。
 * 全部类型定义；引擎是纯 TypeScript，不依赖 DOM、计时器或音频。
 */

export type Difficulty = 'casual' | 'standard' | 'master';

/** 0 板 · 1 鼓 · 2 锣 · 3 钹 */
export type Lane = 0 | 1 | 2 | 3;

export type NoteKind = 'tap' | 'kill' | 'roll';

export type Grade = 'perfect' | 'good' | 'miss';

export type Stage = 'banner' | 'play' | 'break' | 'boon' | 'victory' | 'defeat';

export type BossKind = 'dummy' | 'yaksha' | 'serpent' | 'peng';

export type BoonId = 'heavy' | 'crisp' | 'gong' | 'cymbal' | 'steady' | 'tight' | 'broad' | 'guard' | 'cheer';

export interface Note {
  id: number;
  /** 击打时刻（曲谱秒） */
  t: number;
  lane: Lane;
  kind: NoteKind;
  /** 长锤的按住时长（秒），其余为 0 */
  dur: number;
  grade: Grade | null;
  /** 已结算（击中、漏过、取消或长锤结束） */
  done: boolean;
  /** 长锤正被按住 */
  holding: boolean;
  /** 长锤已结算的拍数 */
  ticks: number;
  /** 被破防 / 急急风 / 收场取消，不计漏板 */
  cancelled: boolean;
  /** 已发出杀气预警 */
  wound: boolean;
}

export interface GenState {
  /** 当前乐句在池中的下标，-1 表示需要新选 */
  phrase: number;
  /** 当前乐句内已排到第几小节 */
  bar: number;
  lastPhrase: number;
  /** 距上一句带杀气的乐句已过几小节 */
  sinceKill: number;
  /** 带教局固定轮播到第几句 */
  cycle: number;
  /** 当前乐句名（用于谱面标注） */
  name: string;
}

export interface HeroState {
  hp: number;
  maxHp: number;
  /** 彩头 0..100，满了可以叫好开急急风 */
  cheer: number;
  /** 急急风剩余秒数 */
  burst: number;
  combo: number;
  bestCombo: number;
  /** 护身靠：抵消一次杀气 */
  ward: number;
  /** 本段是否已用过「稳板」的不断连 */
  steadyUsed: boolean;
}

export interface BossState {
  kind: BossKind;
  hp: number;
  maxHp: number;
  /** 架势；打空即破防 */
  poise: number;
  maxPoise: number;
  /** 破防剩余秒数 */
  stagger: number;
  /** 怒气：漏板攒满就追加一道杀气 */
  anger: number;
  /** 最近一次杀气落空后的反扑倍率 */
  fury: number;
}

export interface RunState {
  difficulty: Difficulty;
  seed: number;
  rng: number;
  /** 带教木桩局：不掉血、不败、首领不死 */
  training: boolean;
  /** 曲谱时间（秒） */
  time: number;
  stage: Stage;
  stageT: number;
  act: number;
  /** 本折第几段（0..2），每段换板式 */
  phase: number;
  bpm: number;
  /** 下一小节的起始时刻 */
  barT: number;
  barIndex: number;
  /** 下一拍的时刻与序号（供伴奏调度） */
  beatT: number;
  beatIndex: number;
  /** 已排到曲谱的哪个时刻 */
  chartT: number;
  notes: Note[];
  /** 第一条未结算的音符下标 */
  cursor: number;
  gen: GenState;
  hero: HeroState;
  boss: BossState;
  held: [boolean, boolean, boolean, boolean];
  score: number;
  perfects: number;
  goods: number;
  misses: number;
  parries: number;
  rolls: number;
  strays: number;
  boons: Partial<Record<BoonId, number>>;
  offers: BoonId[];
  /** 已排好换段过门，等待执行 */
  phasePending: boolean;
  nextId: number;
  events: GameEvent[];
}

export type GameEvent =
  | { type: 'hit'; id: number; lane: Lane; kind: NoteKind; grade: 'perfect' | 'good'; dmg: number; combo: number; delta: number }
  | { type: 'miss'; id: number; lane: Lane; kind: NoteKind; reason: 'late' | 'early' }
  | { type: 'stray'; lane: Lane }
  | { type: 'hurt'; dmg: number; hp: number; warded: boolean }
  | { type: 'windup'; id: number; t: number }
  | { type: 'cancel'; ids: number[] }
  | { type: 'rollTick'; lane: Lane; dmg: number }
  | { type: 'rollEnd'; lane: Lane; complete: boolean }
  | { type: 'poiseBreak' }
  | { type: 'poiseRestore' }
  | { type: 'cheerFull' }
  | { type: 'burst' }
  | { type: 'burstEnd' }
  | { type: 'phase'; phase: number; bpm: number }
  | { type: 'banner'; act: number }
  | { type: 'bossDown'; act: number }
  | { type: 'heal'; amount: number }
  | { type: 'beat'; t: number; strong: boolean; bar: number; beatInBar: number; bpm: number }
  | { type: 'victory' }
  | { type: 'defeat' };

export interface Checkpoint {
  version: 1;
  difficulty: Difficulty;
  seed: number;
  rng: number;
  act: number;
  hp: number;
  maxHp: number;
  score: number;
  perfects: number;
  goods: number;
  misses: number;
  parries: number;
  rolls: number;
  bestCombo: number;
  boons: Partial<Record<BoonId, number>>;
  time: number;
}
