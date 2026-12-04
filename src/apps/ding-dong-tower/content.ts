/** 《叮咚大厦》的全部数值与文案：难度、乘客、升级、楼层主题、每日事件与带教步骤。 */

import type { DayEventId, Difficulty, PassengerKind, UpgradeId } from './types.ts';

export const DAY_COUNT = 7;
export const DAY_START_HOUR = 8;
export const DAY_HOURS = 12;

/** 轿厢基础参数 */
export const BASE_SPEED = 2.3;
export const BASE_ACCEL = 7;
export const BASE_CAPACITY = 4;
export const OPEN_TIME = 0.3;
export const CLOSE_TIME = 0.28;
export const BOARD_TIME = 0.2;
export const ALIGHT_TIME = 0.2;
export const COMBO_WINDOW = 3.6;
/** 连续送达的连击加成的上限 */
export const COMBO_CAP = 12;
/** 智能调度接手前的发呆时间 */
export const AUTO_DELAY = 0.45;

export interface DifficultyDef {
  id: Difficulty;
  name: string;
  blurb: string;
  cars: number;
  floors: number;
  maxCars: number;
  maxFloors: number;
  hearts: number;
  dayLen: number;
  /** 客流倍率 */
  rate: number;
  /** 耐心倍率 */
  patience: number;
  /** 小费倍率 */
  tip: number;
}

export const DIFFICULTY_ORDER: ReadonlyArray<Difficulty> = ['casual', 'standard', 'hard'];

export const DIFFICULTY_DEFS: Readonly<Record<Difficulty, DifficultyDef>> = {
  casual: {
    id: 'casual',
    name: '轻松',
    blurb: '客流慢、大家脾气好，六颗信誉心。适合第一次开门。',
    cars: 2,
    floors: 5,
    maxCars: 4,
    maxFloors: 10,
    hearts: 6,
    dayLen: 80,
    rate: 0.86,
    patience: 1.35,
    tip: 1,
  },
  standard: {
    id: 'standard',
    name: '标准',
    blurb: '早午晚三波高峰照常轰炸，五颗信誉心。',
    cars: 2,
    floors: 6,
    maxCars: 4,
    maxFloors: 12,
    hearts: 5,
    dayLen: 84,
    rate: 1,
    patience: 1,
    tip: 1,
  },
  hard: {
    id: 'hard',
    name: '硬核',
    blurb: '客流翻倍、耐心更短，四颗心，小费也更高。',
    cars: 2,
    floors: 7,
    maxCars: 4,
    maxFloors: 12,
    hearts: 4,
    dayLen: 88,
    rate: 1.25,
    patience: 0.88,
    tip: 1.15,
  },
};

export interface PassengerDef {
  kind: PassengerKind;
  name: string;
  blurb: string;
  /** 基础耐心（秒） */
  patience: number;
  /** 基础小费 */
  tip: number;
  slots: number;
  /** 气走时扣几点信誉 */
  heartLoss: number;
  /** 老板要独享一梯 */
  solo: boolean;
}

export const PASSENGER_KINDS: ReadonlyArray<PassengerKind> = ['worker', 'courier', 'boss', 'mover'];

export const PASSENGER_DEFS: Readonly<Record<PassengerKind, PassengerDef>> = {
  worker: {
    kind: 'worker',
    name: '上班族',
    blurb: '脾气最好，人也最多。',
    patience: 26,
    tip: 10,
    slots: 1,
    heartLoss: 1,
    solo: false,
  },
  courier: {
    kind: 'courier',
    name: '外卖员',
    blurb: '等不了几秒，但小费给得最痛快。',
    patience: 13,
    tip: 30,
    slots: 1,
    heartLoss: 1,
    solo: false,
  },
  boss: {
    kind: 'boss',
    name: '老板',
    blurb: '不拼梯：只上空轿厢。小费丰厚，气走了扣两颗心。',
    patience: 21,
    tip: 46,
    slots: 1,
    heartLoss: 2,
    solo: true,
  },
  mover: {
    kind: 'mover',
    name: '搬家工',
    blurb: '扛着纸箱占两个名额。',
    patience: 30,
    tip: 26,
    slots: 2,
    heartLoss: 1,
    solo: false,
  },
};

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  desc: string;
  max: number;
}

export const UPGRADE_IDS: ReadonlyArray<UpgradeId> = [
  'shaft',
  'speed',
  'capacity',
  'door',
  'patience',
  'tips',
  'chain',
  'auto',
  'rep',
];

export const UPGRADE_DEFS: Readonly<Record<UpgradeId, UpgradeDef>> = {
  shaft: { id: 'shaft', name: '加装电梯', desc: '多一部电梯井（最多四部）。', max: 2 },
  speed: { id: 'speed', name: '高速曳引', desc: '电梯速度 +18%。', max: 4 },
  capacity: { id: 'capacity', name: '宽敞轿厢', desc: '每部电梯多载 1 人。', max: 3 },
  door: { id: 'door', name: '感应快门', desc: '开关门与上下客都快一截。', max: 3 },
  patience: { id: 'patience', name: '中央空调', desc: '所有乘客的耐心 +18%。', max: 3 },
  tips: { id: 'tips', name: '扫码打赏', desc: '全部小费 +25%。', max: 4 },
  chain: { id: 'chain', name: '顺路红包', desc: '同乘一梯的人越多，红包越厚。', max: 3 },
  auto: { id: 'auto', name: '智能调度', desc: '空闲的电梯会自己去接最着急的乘客。', max: 1 },
  rep: { id: 'rep', name: '危机公关', desc: '立刻补回 1 点信誉。', max: 99 },
};

export type DayPhase = 'morning' | 'noon' | 'evening' | 'overtime';

export interface SpawnBias {
  fromLobby: number;
  toLobby: number;
  weights: Readonly<Record<PassengerKind, number>>;
}

export const PHASE_BIAS: Readonly<Record<DayPhase, SpawnBias>> = {
  morning: {
    fromLobby: 0.78,
    toLobby: 0.05,
    weights: { worker: 0.74, courier: 0.14, boss: 0.04, mover: 0.08 },
  },
  noon: {
    fromLobby: 0.32,
    toLobby: 0.32,
    weights: { worker: 0.7, courier: 0.16, boss: 0.06, mover: 0.08 },
  },
  evening: {
    fromLobby: 0.05,
    toLobby: 0.78,
    weights: { worker: 0.74, courier: 0.1, boss: 0.08, mover: 0.08 },
  },
  overtime: {
    fromLobby: 0.3,
    toLobby: 0.45,
    weights: { worker: 0.6, courier: 0.22, boss: 0.1, mover: 0.08 },
  },
};

export function phaseAt(u: number): DayPhase {
  if (u < 0.34) return 'morning';
  if (u < 0.6) return 'noon';
  if (u < 0.86) return 'evening';
  return 'overtime';
}

/** 第一天的客流只有上班族和外卖员，先让新手爽到第一波正反馈 */
export function kindWeights(day: number, phase: DayPhase): Readonly<Record<PassengerKind, number>> {
  if (day > 1) return PHASE_BIAS[phase].weights;
  const w = PHASE_BIAS[phase].weights;
  return { worker: w.worker + w.boss + w.mover, courier: w.courier, boss: 0, mover: 0 };
}

const PEAKS: ReadonlyArray<{ c: number; w: number; a: number }> = [
  { c: 0.17, w: 0.11, a: 1.25 },
  { c: 0.47, w: 0.07, a: 0.55 },
  { c: 0.74, w: 0.12, a: 1.35 },
];

function rawShape(u: number): number {
  let v = 0.42;
  for (const p of PEAKS) {
    const x = (u - p.c) / p.w;
    v += p.a * Math.exp(-x * x);
  }
  return v;
}

const SHAPE_SAMPLES = 400;
const SHAPE_AREA = (() => {
  let sum = 0;
  for (let i = 0; i < SHAPE_SAMPLES; i += 1) sum += rawShape((i + 0.5) / SHAPE_SAMPLES);
  return sum / SHAPE_SAMPLES;
})();

/** 当天客流曲线：早高峰、午休、晚高峰三座山，平均值恒为 1 */
export function dayShape(u: number): number {
  if (u <= 0) return rawShape(0) / SHAPE_AREA;
  if (u >= 1) return rawShape(1) / SHAPE_AREA;
  return rawShape(u) / SHAPE_AREA;
}

/** 第 day 天平均每分钟来多少位乘客 */
export function passengersPerMinute(day: number): number {
  return 15 + 5 * day;
}

/** 每天的营业时长（秒）：越往后越忙，但有上限 */
export function dayLength(difficulty: Difficulty, day: number): number {
  const base = DIFFICULTY_DEFS[difficulty].dayLen;
  return base + Math.min(20, 4 * (day - 1));
}

export function floorsForDay(difficulty: Difficulty, day: number): number {
  const def = DIFFICULTY_DEFS[difficulty];
  return Math.min(def.maxFloors, def.floors + (day - 1));
}

export interface DayEventWave {
  count: number;
  from: 'lobby' | 'random' | 'top';
  to: 'lobby' | 'random' | 'top';
  kind: PassengerKind;
  spread: number;
}

export interface DayEventDef {
  id: DayEventId;
  name: string;
  blurb: string;
  waves: ReadonlyArray<DayEventWave>;
}

export const DAY_EVENTS: ReadonlyArray<DayEventDef> = [
  {
    id: 'lobby-rush',
    name: '大堂排队',
    blurb: '一拨人同时涌进大堂。',
    waves: [{ count: 6, from: 'lobby', to: 'random', kind: 'worker', spread: 3 }],
  },
  {
    id: 'rooftop-party',
    name: '天台派对',
    blurb: '顶楼开派对，电梯要往最高层送人。',
    waves: [{ count: 5, from: 'random', to: 'top', kind: 'worker', spread: 3 }],
  },
  {
    id: 'parcel-wave',
    name: '快递高峰',
    blurb: '一串外卖员冲进楼里，个个火急火燎。',
    waves: [{ count: 4, from: 'random', to: 'random', kind: 'courier', spread: 3 }],
  },
  {
    id: 'vip-visit',
    name: '贵宾来访',
    blurb: '两位老板从大堂上楼，各自要独享一梯。',
    waves: [{ count: 2, from: 'lobby', to: 'top', kind: 'boss', spread: 2 }],
  },
  {
    id: 'moving-day',
    name: '搬家日',
    blurb: '搬家工扛着纸箱来了，每个占两个名额。',
    waves: [{ count: 3, from: 'random', to: 'random', kind: 'mover', spread: 4 }],
  },
];

export interface FloorTheme {
  id: string;
  name: string;
  wall: string;
  trim: string;
  accent: string;
}

export const FLOOR_THEMES: ReadonlyArray<FloorTheme> = [
  { id: 'lobby', name: '大堂', wall: '#f3d9b8', trim: '#c9853f', accent: '#e0563b' },
  { id: 'cafe', name: '咖啡厅', wall: '#f6e3c5', trim: '#9c6b43', accent: '#3f9c8f' },
  { id: 'office', name: '办公室', wall: '#dfe8ee', trim: '#6d8ba3', accent: '#3d6fb8' },
  { id: 'gym', name: '健身房', wall: '#e6e0f2', trim: '#7a63b8', accent: '#e8567f' },
  { id: 'flat', name: '公寓', wall: '#f7dfd6', trim: '#c9785f', accent: '#e9a23b' },
  { id: 'books', name: '书店', wall: '#e9e1cf', trim: '#7c6248', accent: '#b5443c' },
  { id: 'clinic', name: '诊所', wall: '#dff0ec', trim: '#4f9c8f', accent: '#e2574c' },
  { id: 'studio', name: '录音棚', wall: '#e3e0f0', trim: '#5b55a8', accent: '#f0a93a' },
  { id: 'gallery', name: '画廊', wall: '#f2f0ea', trim: '#8b8474', accent: '#d2452f' },
  { id: 'bar', name: '天台酒吧', wall: '#f4dccf', trim: '#b0596b', accent: '#2fb7a8' },
];

const MIDDLE_THEMES = FLOOR_THEMES.filter((t) => t.id !== 'lobby' && t.id !== 'bar');

/** 楼层主题：大堂固定在一楼，最高层是天台酒吧，中间轮换 */
export function floorTheme(floor: number, floors: number): FloorTheme {
  if (floor <= 0) return FLOOR_THEMES[0];
  if (floor >= floors - 1 && floors >= 3) return FLOOR_THEMES[FLOOR_THEMES.length - 1];
  return MIDDLE_THEMES[(floor - 1) % MIDDLE_THEMES.length];
}

export function floorLabel(floor: number): string {
  return `${floor + 1}F`;
}

/** 把当天进度换算成挂钟时刻，例如「09:30」 */
export function clockLabel(clock: number, dayLen: number): string {
  const u = Math.max(0, Math.min(1, clock / Math.max(1, dayLen)));
  const minutes = Math.floor((DAY_START_HOUR + DAY_HOURS * u) * 60 + 1e-6);
  const hh = Math.floor(minutes / 60);
  const mm = minutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export interface TutorialStep {
  title: string;
  body: string;
  hint: string;
}

export const TUTORIAL_STEPS: ReadonlyArray<TutorialStep> = [
  {
    title: '把电梯拖过去',
    body: '有客人站在 3 楼等电梯。按住左边的电梯井，上下拖到 3 楼松手。',
    hint: '也可以直接点一下楼层，让最近的空梯去接。',
  },
  {
    title: '送人不用你管',
    body: '客人上了车，电梯会自己把他们送到想去的楼层。小费越快越多。',
    hint: '车里的客人越多，顺路红包越厚。',
  },
  {
    title: '看头顶的圈',
    body: '头顶的圈是耐心。圈空了，客人会气走，扣一颗信誉心。',
    hint: '信誉归零就停业；一整天没人气走，会补回一颗心。',
  },
  {
    title: '四种客人',
    body: '外卖员最急但小费高；老板要独享一梯；搬家工占两个名额。',
    hint: '把这两位送到，今天就可以正式开门了。',
  },
];

export const TUTORIAL_DONE = TUTORIAL_STEPS.length;
