import type { BoonId, Difficulty, EnemyKind } from './types.ts';

export const ARENA_R = 540;
export const HERO_R = 15;
export const STAR_R = 17;
export const CHAIN_LEN = 172;

export interface DifficultyDef {
  label: string;
  note: string;
  heroHp: number;
  damageTaken: number;
  enemyHp: number;
  /** Multiplier on enemy wind-up durations; higher is more readable */
  telegraph: number;
  concurrent: number;
  attackers: number;
  /** Half-angle (radians) of the sweet release arc */
  sweet: number;
  /** Seconds a slightly early release is held until the star reaches the arc */
  releaseBuffer: number;
  /** Seconds before arrival in which pressing again catches the star hot */
  catchWindow: number;
  heal: number;
}

export const DIFFICULTY_DEFS: Record<Difficulty, DifficultyDef> = {
  casual: {
    label: '轻松',
    note: '敌人更慢，顺势与接星窗口更宽',
    heroHp: 140,
    damageTaken: 0.6,
    enemyHp: 0.8,
    telegraph: 1.3,
    concurrent: 9,
    attackers: 2,
    sweet: 0.8,
    releaseBuffer: 0.16,
    catchWindow: 0.34,
    heal: 0.45,
  },
  standard: {
    label: '标准',
    note: '推荐的初次体验',
    heroHp: 110,
    damageTaken: 1,
    enemyHp: 1,
    telegraph: 1,
    concurrent: 13,
    attackers: 3,
    sweet: 0.62,
    releaseBuffer: 0.1,
    catchWindow: 0.24,
    heal: 0.3,
  },
  master: {
    label: '宗师',
    note: '敌群更密，出手更快，容错更低',
    heroHp: 90,
    damageTaken: 1.3,
    enemyHp: 1.3,
    telegraph: 0.82,
    concurrent: 19,
    attackers: 5,
    sweet: 0.46,
    releaseBuffer: 0.07,
    catchWindow: 0.18,
    heal: 0.2,
  },
};

export const DIFFICULTY_ORDER: Difficulty[] = ['casual', 'standard', 'master'];

export interface EnemyDef {
  name: string;
  hp: number;
  r: number;
  mass: number;
  speed: number;
}

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  dummy: { name: '稻草傩偶', hp: 40, r: 18, mass: 1.2, speed: 0 },
  imp: { name: '傩面伥', hp: 38, r: 16, mass: 1, speed: 112 },
  lantern: { name: '焚灯鬼', hp: 14, r: 17, mass: 0.8, speed: 146 },
  shield: { name: '虎牌力士', hp: 110, r: 22, mass: 2.2, speed: 74 },
  archer: { name: '鸮首弓手', hp: 40, r: 16, mass: 0.9, speed: 96 },
  brute: { name: '撼山魈', hp: 300, r: 34, mass: 4.4, speed: 70 },
  lion: { name: '镇岳石狮', hp: 2700, r: 58, mass: 14, speed: 84 },
  hound: { name: '食月天狗', hp: 5400, r: 66, mass: 18, speed: 130 },
};

export interface Encounter {
  title: string;
  place: string;
  boss?: 'lion' | 'hound';
  /** Spawn composition; the engine interleaves these */
  spawns: Array<[EnemyKind, number]>;
  /** Cap multiplier over the difficulty's concurrent limit */
  pace: number;
}

export const ENCOUNTERS: Encounter[] = [
  { title: '山门初啮', place: '山门', spawns: [['imp', 14]], pace: 0.5 },
  { title: '灯火伥行', place: '山门', spawns: [['imp', 22], ['lantern', 9]], pace: 0.8 },
  { title: '虎牌开道', place: '山门', spawns: [['imp', 20], ['shield', 6], ['lantern', 7]], pace: 0.85 },
  { title: '镇岳石狮', place: '山门', boss: 'lion', spawns: [], pace: 1 },
  { title: '鸮鸣云阶', place: '云阶', spawns: [['imp', 24], ['archer', 10], ['lantern', 8], ['shield', 3]], pace: 0.95 },
  { title: '山魈撼台', place: '云阶', spawns: [['brute', 5], ['imp', 20], ['shield', 5], ['archer', 6]], pace: 1 },
  { title: '百傩夜奔', place: '云阶', spawns: [['imp', 54], ['lantern', 18], ['archer', 8], ['brute', 3], ['shield', 6]], pace: 1.35 },
  { title: '天狗食月', place: '月台', boss: 'hound', spawns: [], pace: 1 },
];

export interface BoonDef {
  name: string;
  text: string;
  max: number;
}

export const BOON_DEFS: Record<BoonId, BoonDef> = {
  twin: { name: '双子星', text: '链尾分出一颗伴星，在对侧同步绞杀', max: 1 },
  long: { name: '长缨', text: '锁链加长两成，抡得更广、掷得更远', max: 2 },
  heavy: { name: '千钧', text: '星体变大变沉，伤害与撞飞力道提升', max: 2 },
  tail: { name: '彗尾', text: '高速飞行的星在地上留下灼烧光痕', max: 2 },
  tide: { name: '引潮', text: '抡星时把周围的敌人缓缓卷向星轨', max: 1 },
  binding: { name: '缚星索', text: '锁链本身带电，扫过即伤并迟滞敌人', max: 2 },
  shard: { name: '星屑', text: '击杀迸出追击敌人的碎星', max: 2 },
  return: { name: '回澜', text: '收链途中的伤害大幅提高', max: 2 },
  nova: { name: '合掌生辉', text: '接星成功时绽出一圈震波', max: 2 },
  stride: { name: '踏罡步', text: '踏步更快恢复，落脚处震开敌人', max: 1 },
  aegis: { name: '护身星辉', text: '顺势出手凝出一层护盾，抵消一次伤害', max: 1 },
  moondew: { name: '饮月', text: '每击破十个敌人回复生命', max: 2 },
  mars: { name: '荧惑', text: '星坠范围扩大，蓄能更快', max: 2 },
  thunder: { name: '紫电', text: '顺势出手命中时，电弧跳向附近敌人', max: 2 },
};

export const BOON_IDS = Object.keys(BOON_DEFS) as BoonId[];

export interface TutorialStep {
  title: string;
  desktop: string;
  touch: string;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    title: '走动',
    desktop: '用 W A S D 走几步，链子上的坠星会跟着甩动。',
    touch: '拖动左下摇杆走几步，链子上的坠星会跟着甩动。',
  },
  {
    title: '抡星',
    desktop: '按住鼠标左键抡星，直到星焰由金转橙。',
    touch: '按住右下「抡星」键，直到星焰由金转橙。',
  },
  {
    title: '顺势出手',
    desktop: '指针对准稻草傩偶，等星转进金色弧段时松开左键。',
    touch: '按住「抡星」并拖向傩偶，星转进金色弧段时抬手。',
  },
  {
    title: '接星',
    desktop: '掷出后，趁星飞回手边的一瞬再按住左键，带着余温接着抡。',
    touch: '掷出后，趁星飞回手边的一瞬再按住「抡星」。',
  },
];
