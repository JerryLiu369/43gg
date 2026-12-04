/**
 * 静态内容：四件家伙、三档难度、三折戏、曲牌、带教步骤与锣鼓经乐句库。
 * 乐句为本游戏参照传统锣鼓经「板眼」结构原创编排，不逐字照搬任何现成曲谱。
 */
import type { BoonId, BossKind, Difficulty, Lane } from './types.ts';

/** 0 板 · 1 鼓 · 2 锣 · 3 钹 */
export const LANE_COUNT = 4;
export const LANE_NAMES = ['板', '鼓', '锣', '钹'] as const;
export const LANE_MOVES = ['刺枪', '劈枪', '亮相', '架枪'] as const;
export const LANE_KEYS = ['D', 'F', 'J', 'K'] as const;
export const LANE_DAMAGE = [10, 16, 14, 12] as const;
export const LANE_POISE = [4, 12, 18, 6] as const;

/** 杀气只会从钹道上冲过来：钹就是「架」 */
export const KILL_LANE: Lane = 3;
export const KILL_DAMAGE = 30;
export const KILL_POISE = 26;
export const ROLL_TICK = 0.14;
export const ROLL_TICK_DAMAGE = 5;

export interface DifficultyDef {
  label: string;
  note: string;
  /** 板式速度倍率 */
  tempo: number;
  /** 正板（完美）判定半窗（秒） */
  perfect: number;
  /** 合拍（好）判定半窗（秒） */
  good: number;
  /** 鼓点在台上露面的时长（秒） */
  approach: number;
  heroHp: number;
  /** 一道杀气打实了掉多少气血 */
  killDamage: number;
  /** 隔几小节必来一句带杀气的乐句 */
  killEvery: number;
  bossHp: number;
  cheer: number;
  /** 稀疏化：eighths 只留八分位，half 砍掉一半十六分，none 原谱 */
  thin: 'eighths' | 'half' | 'none';
  /** 同一件家伙两击之间至少隔几拍（十六分位） */
  minGap: number;
  /** 漏几板就逼出一道杀气 */
  anger: number;
  maxTier: 1 | 2 | 3;
}

export const DIFFICULTY_DEFS: Record<Difficulty, DifficultyDef> = {
  casual: {
    label: '轻松',
    note: '板式更慢、鼓点更疏、判定更宽，漏板也不容易挨打',
    tempo: 0.88,
    perfect: 0.075,
    good: 0.15,
    approach: 1.9,
    heroHp: 140,
    killDamage: 16,
    killEvery: 5,
    bossHp: 0.6,
    cheer: 1.25,
    thin: 'eighths',
    minGap: 4,
    anger: 8,
    maxTier: 2,
  },
  standard: {
    label: '标准',
    note: '推荐的初次体验：原谱板眼，杀气按句来',
    tempo: 1,
    perfect: 0.055,
    good: 0.11,
    approach: 1.5,
    heroHp: 110,
    killDamage: 22,
    killEvery: 5,
    bossHp: 0.9,
    cheer: 1,
    thin: 'half',
    minGap: 2,
    anger: 6,
    maxTier: 3,
  },
  master: {
    label: '宗师',
    note: '板式更快、十六分不断、杀气更密，漏板立刻招来反扑',
    tempo: 1.08,
    perfect: 0.04,
    good: 0.085,
    approach: 1.2,
    heroHp: 80,
    killDamage: 30,
    killEvery: 3,
    bossHp: 1.2,
    cheer: 0.9,
    thin: 'none',
    minGap: 2,
    anger: 4,
    maxTier: 3,
  },
};

export const DIFFICULTY_ORDER: Difficulty[] = ['casual', 'standard', 'master'];

export interface ActDef {
  title: string;
  place: string;
  boss: BossKind;
  hp: number;
  poise: number;
  /** 三段的板式速度 */
  bpm: [number, number, number];
  /** 三段各自取哪一档乐句 */
  tier: [1 | 2 | 3, 1 | 2 | 3, 1 | 2 | 3];
}

export const ACTS: ActDef[] = [
  { title: '巡山', place: '第一折', boss: 'yaksha', hp: 8000, poise: 320, bpm: [88, 104, 120], tier: [1, 1, 2] },
  { title: '盘蛇', place: '第二折', boss: 'serpent', hp: 10500, poise: 400, bpm: [100, 120, 140], tier: [1, 2, 2] },
  { title: '鹏唳', place: '第三折', boss: 'peng', hp: 14000, poise: 500, bpm: [112, 134, 156], tier: [2, 2, 3] },
];

export const BOSS_NAMES: Record<BossKind, string> = {
  dummy: '练功木桩',
  yaksha: '巡山夜叉',
  serpent: '青鳞蟒',
  peng: '金翅鹏王',
};

/** 板式名：速度越快叫得越急 */
export function boardName(bpm: number): string {
  if (bpm < 96) return '慢板';
  if (bpm < 122) return '原板';
  if (bpm < 146) return '快板';
  return '急板';
}

export interface BoonDef {
  name: string;
  text: string;
  max: number;
}

export const BOON_DEFS: Record<BoonId, BoonDef> = {
  heavy: { name: '重槌', text: '鼓与长锤的伤害提高三成', max: 2 },
  crisp: { name: '脆板', text: '板的伤害提高四成，命中多攒彩头', max: 2 },
  gong: { name: '金锣', text: '锣削架势加倍，破防多撑一半', max: 1 },
  cymbal: { name: '双钹', text: '架住杀气时回复气血', max: 2 },
  steady: { name: '稳板', text: '每段第一次漏板不断连击', max: 1 },
  tight: { name: '紧板', text: '急急风多打四拍，伤害再高一成', max: 1 },
  broad: { name: '宽板', text: '判定窗口放宽两成', max: 2 },
  guard: { name: '护身靠', text: '每折开场自带一层护身，抵一次杀气', max: 1 },
  cheer: { name: '叫好', text: '彩头积累加快三成', max: 2 },
};

export const BOON_IDS = Object.keys(BOON_DEFS) as BoonId[];

export interface TutorialStep {
  title: string;
  desktop: string;
  touch: string;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    title: '试槌',
    desktop: '按 D、F、J、K 各敲一下，四件家伙都要响。',
    touch: '点一下台口的板、鼓、锣、钹，四件家伙都要响。',
  },
  {
    title: '打板眼',
    desktop: '鼓点落到线上时敲对应的键，合拍打中 4 个。长条是长锤，按住别松。',
    touch: '鼓点落到线上时点对应的家伙，合拍打中 4 个。长条是长锤，按住别松。',
  },
  {
    title: '架杀气',
    desktop: '红色杀气冲你来时，用 K（钹）架住它。',
    touch: '红色杀气冲你来时，点钹架住它。',
  },
  {
    title: '满堂彩',
    desktop: '彩头满了，按空格叫好，开一段急急风。',
    touch: '彩头满了，点「叫好」开一段急急风。',
  },
];

/**
 * 乐句库。每小节 16 个十六分位，空格分隔：
 * `.` 空拍 · `1` 板 · `2` 鼓 · `3` 锣 · `4` 钹 · 两位数字为双槌齐奏 ·
 * `K` 杀气（钹道）· `R1`..`R4` 长锤起手，后面的 `=` 是按住的长度。
 */
export interface Phrase {
  id: string;
  name: string;
  tier: 1 | 2 | 3;
  bars: string[];
  kill: boolean;
}

export const PHRASES: Phrase[] = [
  { id: 'qitou', name: '起头', tier: 1, kill: false, bars: ['2 . . . 1 . . . 3 . . . 4 . . .'] },
  { id: 'sijitou', name: '四击头', tier: 1, kill: false, bars: ['2 . 1 . 3 . . . 4 . 3 . 1 . . .'] },
  { id: 'chongtou', name: '冲头', tier: 1, kill: false, bars: ['1 . 2 . 1 . 2 . 3 . . . 4 . . .'] },
  { id: 'choutou', name: '抽头', tier: 1, kill: false, bars: ['2 . . 1 . . 2 . 3 . . . 4 . 1 .'] },
  { id: 'changchui', name: '长锤', tier: 1, kill: false, bars: ['R2 = = = = = = = 3 . . . 4 . . .'] },
  { id: 'jiaoban', name: '叫板', tier: 1, kill: true, bars: ['1 . 2 . 3 . . . K . . . 4 . 3 .'] },
  { id: 'shoutou', name: '收头', tier: 1, kill: false, bars: ['2 . 1 . 3 . 4 . 13 . . . . . . .'] },

  { id: 'jijifeng', name: '急急风', tier: 2, kill: false, bars: ['2 1 2 1 2 1 2 1 3 . 4 . 2 1 2 1'] },
  { id: 'gunxiuqiu', name: '滚绣球', tier: 2, kill: false, bars: ['R2 = = = 1 . 2 . R1 = = = 3 . 4 .'] },
  { id: 'dieban', name: '叠板', tier: 2, kill: false, bars: ['2 . 1 2 . 1 2 . 3 . 4 3 . 4 . .'] },
  { id: 'shuangjiaoban', name: '双叫板', tier: 2, kill: true, bars: ['K . . . 4 . 3 . K . . . 2 . 1 .'] },
  { id: 'guomen', name: '过门', tier: 2, kill: false, bars: ['2 2 . 1 1 . 3 3 . 4 4 . 13 . . .'] },
  { id: 'luanchui', name: '乱锤', tier: 2, kill: false, bars: ['1 2 3 4 1 2 3 4 2 . 3 . 14 . . .'] },

  { id: 'sibian', name: '撕边', tier: 3, kill: false, bars: ['R1 = = = = = = = R2 = = = = = = ='] },
  { id: 'santonggu', name: '三通鼓', tier: 3, kill: true, bars: ['2 2 2 . 2 2 2 . 13 . 4 . K . . .'] },
  { id: 'fenghuolun', name: '风火轮', tier: 3, kill: true, bars: ['2 1 3 1 4 1 3 1 2 1 3 1 4 . K .'] },
  { id: 'shousha', name: '收煞', tier: 3, kill: true, bars: ['K . K . 4 . 3 . 2 2 2 2 13 . . .'] },
];

/** 带教局固定轮播：保证杀气与长锤都会出现 */
export const TRAINING_PHRASE_IDS = ['qitou', 'jiaoban', 'changchui', 'sijitou'];

export const PHRASE_BY_ID: ReadonlyMap<string, Phrase> = new Map(PHRASES.map((p) => [p.id, p]));
