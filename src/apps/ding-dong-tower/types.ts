/**
 * 《叮咚大厦》—— 电梯调度肉鸽。
 * 全部类型定义；引擎是纯 TypeScript，不依赖 DOM、计时器与音频。
 */

export type Difficulty = 'casual' | 'standard' | 'hard';

export type PassengerKind = 'worker' | 'courier' | 'boss' | 'mover';

export type PassengerState = 'waiting' | 'boarding' | 'riding' | 'alighting' | 'done';

export type CarState = 'idle' | 'moving' | 'stopped';

export type StopStage = 'open' | 'serve' | 'close';

export type Phase = 'tutorial' | 'day' | 'summary' | 'gameover';

export type UpgradeId =
  | 'shaft'
  | 'speed'
  | 'capacity'
  | 'door'
  | 'patience'
  | 'tips'
  | 'chain'
  | 'auto'
  | 'rep';

export type DayEventId =
  | 'lobby-rush'
  | 'rooftop-party'
  | 'parcel-wave'
  | 'vip-visit'
  | 'moving-day';

export interface Passenger {
  id: number;
  kind: PassengerKind;
  /** 出发楼层（0 为大堂） */
  from: number;
  /** 目的楼层 */
  to: number;
  /** 占用的轿厢名额 */
  slots: number;
  /** 总耐心（秒） */
  patience: number;
  /** 已经等了多少秒（上车后不再增长） */
  waited: number;
  state: PassengerState;
  /** 所在轿厢编号；不在轿厢里时为 -1 */
  car: number;
  /** 上下客动作的进度（秒） */
  t: number;
  /** 外观种子：决定衣服、发型与肤色 */
  look: number;
}

export interface Car {
  id: number;
  /** 所在楼层（浮点，0 为大堂） */
  y: number;
  /** 速度（层/秒） */
  v: number;
  /** 下一个停靠楼层，-1 表示没有 */
  target: number;
  state: CarState;
  /** 轿厢门开合程度 0..1 */
  door: number;
  stage: StopStage;
  stageT: number;
  /** 轿厢里的乘客 id，按上车顺序 */
  riders: number[];
  /** 已占用名额 */
  load: number;
  /** 本趟最多同时载了几个人（顺路加成用） */
  peak: number;
  /** 空闲了多久（智能调度用） */
  idleT: number;
}

export interface DayStats {
  spawned: number;
  delivered: number;
  stormed: number;
  tips: number;
  bestCombo: number;
}

export interface Totals {
  delivered: number;
  stormed: number;
  tips: number;
  days: number;
}

export interface PendingSpawn {
  at: number;
  from: number;
  to: number;
  kind: PassengerKind;
}

export interface RunState {
  difficulty: Difficulty;
  seed: number;
  rng: number;
  /** 带教局：不掉信誉、不推进时钟、不自动刷人 */
  tutorial: boolean;
  /** 累计模拟秒数 */
  time: number;
  phase: Phase;
  /** 第几天（1 起） */
  day: number;
  /** 当天已经过了多少秒 */
  clock: number;
  dayLen: number;
  floors: number;
  capacity: number;
  cars: Car[];
  passengers: Passenger[];
  nextId: number;
  spawnAcc: number;
  /** 今天安排的事件在当天的第几秒触发，-1 表示没有 */
  eventAt: number;
  eventId: DayEventId | null;
  burst: PendingSpawn[];
  /** 营业时间已到、不再进客 */
  closing: boolean;
  upgrades: Partial<Record<UpgradeId, number>>;
  offers: UpgradeId[];
  tips: number;
  hearts: number;
  maxHearts: number;
  combo: number;
  comboT: number;
  bestCombo: number;
  dayStats: DayStats;
  totals: Totals;
  /** 是否已经撑过第七天 */
  cleared: boolean;
  events: GameEvent[];
}

export type GameEvent =
  | { type: 'spawn'; id: number; kind: PassengerKind; from: number; to: number }
  | { type: 'board'; id: number; car: number; floor: number }
  | { type: 'alight'; id: number; car: number; floor: number }
  | { type: 'deliver'; id: number; car: number; floor: number; tip: number; combo: number; riders: number }
  | { type: 'storm'; id: number; kind: PassengerKind; floor: number; hearts: number }
  | { type: 'depart'; car: number; from: number; to: number }
  | { type: 'arrive'; car: number; floor: number }
  | { type: 'doors'; car: number; floor: number; open: boolean }
  | { type: 'dispatch'; car: number; floor: number; auto: boolean }
  | { type: 'reject'; car: number; floor: number; reason: 'full' | 'same' | 'none' }
  | { type: 'banner'; kind: 'day' | 'event' | 'cleared'; day: number; eventId: DayEventId | null }
  | { type: 'comboBreak'; combo: number }
  | { type: 'perfect'; bonus: number; hearts: number }
  | { type: 'heal'; hearts: number }
  | { type: 'dayEnd'; day: number }
  | { type: 'upgrade'; id: UpgradeId }
  | { type: 'cleared' }
  | { type: 'gameover'; day: number; tips: number };

export interface Checkpoint {
  version: 1;
  difficulty: Difficulty;
  seed: number;
  rng: number;
  day: number;
  tips: number;
  hearts: number;
  maxHearts: number;
  bestCombo: number;
  cleared: boolean;
  upgrades: Partial<Record<UpgradeId, number>>;
  totals: Totals;
}
