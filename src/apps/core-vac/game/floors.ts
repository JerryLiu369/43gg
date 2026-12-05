import type { EnemyKind } from './types.ts';

export interface FloorTheme {
  name: string;
  brief: string;
  /** Replacement colours for dirt on this floor, so every stratum reads differently. */
  dirt: readonly [string, string, string, string];
  /** Colour of the exposed top edge of dirt. */
  lip: string;
  /** Backdrop gradient behind carved-out space. */
  sky: readonly [string, string];
  /** Unlit brightness, 0..1. */
  ambient: number;
  enemies: ReadonlyArray<readonly [EnemyKind, number]>;
  /** Root note and tempo for the generative soundtrack. */
  root: number;
  bpm: number;
}

export const FLOORS: ReadonlyArray<FloorTheme> = [
  {
    name: '表层菌土',
    brief: '松软的泥层。水坑、沙脉和一窝软泥怪。',
    dirt: ['#8f5a3c', '#815035', '#9b6343', '#885639'],
    lip: '#c98f5a',
    sky: ['#1c2a4a', '#140f26'],
    ambient: 0.52,
    enemies: [['slime', 7], ['bat', 4]],
    root: 45,
    bpm: 96,
  },
  {
    name: '黑油矿脉',
    brief: '到处是原油和火药。一颗火星就能清场，也能清掉你。',
    dirt: ['#5f5470', '#554b66', '#685c7a', '#594f6b'],
    lip: '#9d8db3',
    sky: ['#2a1c38', '#120b1c'],
    ambient: 0.44,
    enemies: [['beetle', 6], ['shroom', 4], ['bat', 4], ['slime', 2]],
    root: 43,
    bpm: 104,
  },
  {
    name: '冰封暗河',
    brief: '雪层底下压着河水，还有几罐没人认领的液氮。',
    dirt: ['#54708f', '#4a6583', '#5e7b9b', '#4f6a89'],
    lip: '#cfe6ff',
    sky: ['#12324c', '#0a1428'],
    ambient: 0.56,
    enemies: [['wisp', 6], ['slime', 4], ['beetle', 4], ['bat', 2]],
    root: 50,
    bpm: 92,
  },
  {
    name: '酸沼菌林',
    brief: '强酸会替你开路，沼气会替你开席。',
    dirt: ['#4e6a41', '#455f39', '#587649', '#49643d'],
    lip: '#a6d66a',
    sky: ['#17352c', '#0b1613'],
    ambient: 0.42,
    enemies: [['toad', 7], ['shroom', 5], ['bat', 3], ['beetle', 3]],
    root: 41,
    bpm: 110,
  },
  {
    name: '熔岩腹地',
    brief: '很热。头顶的蓄水层是公司唯一的劳动保护。',
    dirt: ['#6a3a3a', '#5e3233', '#764241', '#643637'],
    lip: '#c8664a',
    sky: ['#3a1416', '#16080c'],
    ambient: 0.4,
    enemies: [['imp', 8], ['slug', 5], ['bat', 3], ['toad', 2]],
    root: 38,
    bpm: 118,
  },
  {
    name: '地核胃袋',
    brief: '地心大胃王醒了。它什么都吃——这正是问题所在。',
    dirt: ['#5a2f4a', '#502942', '#653652', '#552c46'],
    lip: '#d0679a',
    sky: ['#42101c', '#12040e'],
    ambient: 0.5,
    enemies: [],
    root: 36,
    bpm: 132,
  },
];

export const BOSS_FLOOR = FLOORS.length - 1;
