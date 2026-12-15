import { Beach } from './beach.ts';
import type { TowerSpec } from './castle.ts';
import { valueNoise2 } from './rng.ts';
import type { WavePlan } from './waves.ts';

export const NX = 112;
export const NY = 100;

export type TimeOfDay = 'afternoon' | 'golden' | 'sunset' | 'dusk' | 'night';

export interface RockFeature {
  kind: 'rock';
  x: number;
  y: number;
  rx: number;
  ry: number;
  /** 高出沙面的高度 */
  h: number;
}

export interface StreamFeature {
  kind: 'stream';
  /** 由陆向海的折线（格） */
  path: [number, number][];
  width: number;
  depth: number;
  /** 注水量 m³/s */
  rate: number;
}

export interface PoolFeature {
  kind: 'pool';
  x: number;
  y: number;
  r: number;
  depth: number;
}

export type Feature = RockFeature | StreamFeature | PoolFeature;

export interface DayDef {
  id: string;
  num: number;
  title: string;
  /** 卡片副标题：一句话说这一天新出现了什么 */
  lesson: string;
  time: TimeOfDay;
  /** 涨潮持续秒数（到潮水回头为止） */
  duration: number;
  tideFrom: number;
  tideTo: number;
  seed: number;
  waves: WavePlan;
  castle: TowerSpec[];
  /** 城墙：连接哪两座塔 */
  walls: [number, number][];
  features: Feature[];
  tutorial?: boolean;
}

/** 自然海滩剖面：外海缓、冲流带稍陡、高处是干沙。 */
export function profile(y: number) {
  const yn = y / NY;
  return -0.3 + 0.62 * Math.pow(yn, 1.25);
}

/** 两侧礁岬的宽度（格），随 y 起伏，构成小海湾。 */
export function headlandWidth(y: number, side: 0 | 1, seed: number) {
  const n = valueNoise2(seed + side * 97);
  const base = 2.2 + 2.6 * n(y * 0.09, side * 5) + 1.4 * n(y * 0.31, 3 + side);
  // 海侧更宽一些，像伸进海里的岬角
  const sea = y < 30 ? (30 - y) * 0.08 : 0;
  return base + sea;
}

function tower(x: number, y: number, kind: 'keep' | 'tower' = 'tower'): TowerSpec {
  return kind === 'keep'
    ? { x, y, r: 3.8, height: 0.42, kind }
    : { x, y, r: 2.6, height: 0.28, kind };
}

export const DAYS: readonly DayDef[] = [
  {
    id: 'd1',
    num: 1,
    title: '午后',
    lesson: '挖湿沙，堆一道墙',
    time: 'afternoon',
    duration: 95,
    tideFrom: -0.17,
    tideTo: -0.07,
    seed: 11,
    waves: {
      start: 5,
      interval: 8.5,
      ampFrom: 0.07,
      ampTo: 0.12,
      setSize: 5,
      setBoost: 1.3,
      angle: 0.12,
      rogueAt: 80,
      rogueAmp: 0.22,
    },
    castle: [tower(56, 73, 'keep'), tower(47, 69), tower(65, 69)],
    walls: [
      [0, 1],
      [0, 2],
    ],
    features: [],
    tutorial: true,
  },
  {
    id: 'd2',
    num: 2,
    title: '黄昏前',
    lesson: '浪会绕过墙头，墙要包住城',
    time: 'golden',
    duration: 140,
    tideFrom: -0.13,
    tideTo: -0.01,
    seed: 23,
    waves: {
      start: 4,
      interval: 8.5,
      ampFrom: 0.08,
      ampTo: 0.13,
      setSize: 6,
      setBoost: 1.35,
      angle: 0.3,
      rogueAt: 126,
      rogueAmp: 0.18,
    },
    castle: [tower(56, 70, 'keep'), tower(45, 66), tower(67, 66), tower(56, 80)],
    walls: [
      [0, 1],
      [0, 2],
      [0, 3],
    ],
    features: [{ kind: 'pool', x: 30, y: 62, r: 5, depth: 0.03 }],
  },
  {
    id: 'd3',
    num: 3,
    title: '溪口',
    lesson: '溪水要入海，别挡它的路',
    time: 'sunset',
    duration: 150,
    tideFrom: -0.13,
    tideTo: 0.0,
    seed: 37,
    waves: {
      start: 4,
      interval: 8.5,
      ampFrom: 0.07,
      ampTo: 0.125,
      setSize: 6,
      setBoost: 1.35,
      angle: 0.25,
      angleBias: 0.12,
      rogueAt: 136,
      rogueAmp: 0.18,
    },
    castle: [tower(60, 71, 'keep'), tower(51, 67), tower(70, 67), tower(66, 80)],
    walls: [
      [0, 1],
      [0, 2],
      [0, 3],
    ],
    features: [
      {
        kind: 'stream',
        path: [
          [46, 99],
          [45, 88],
          [41, 77],
          [39, 66],
          [37, 54],
          [33, 42],
          [31, 28],
        ],
        width: 3.2,
        depth: 0.05,
        rate: 0.0016,
      },
    ],
  },
  {
    id: 'd4',
    num: 4,
    title: '礁石',
    lesson: '斜浪会钻礁缝，借礁石做墙',
    time: 'dusk',
    duration: 160,
    tideFrom: -0.11,
    tideTo: 0.04,
    seed: 41,
    waves: {
      start: 4,
      interval: 8.2,
      ampFrom: 0.08,
      ampTo: 0.12,
      setSize: 6,
      setBoost: 1.35,
      angle: 0.45,
      rogueAt: 146,
      rogueAmp: 0.175,
    },
    castle: [tower(56, 75, 'keep'), tower(44, 71), tower(68, 71), tower(50, 84), tower(62, 84)],
    walls: [
      [0, 1],
      [0, 2],
      [0, 3],
      [0, 4],
    ],
    features: [
      { kind: 'rock', x: 38, y: 56, rx: 6, ry: 3.5, h: 0.16 },
      { kind: 'rock', x: 57, y: 58, rx: 5, ry: 3, h: 0.14 },
      { kind: 'rock', x: 75, y: 55, rx: 6.5, ry: 3.6, h: 0.17 },
      { kind: 'rock', x: 66, y: 44, rx: 3, ry: 2.2, h: 0.1 },
    ],
  },
  {
    id: 'd5',
    num: 5,
    title: '大潮夜',
    lesson: '潮水从沙底渗上来，别挖，往高处堆',
    time: 'night',
    duration: 170,
    tideFrom: -0.06,
    tideTo: 0.155,
    seed: 53,
    waves: {
      start: 4,
      interval: 8.6,
      ampFrom: 0.05,
      ampTo: 0.085,
      setSize: 6,
      setBoost: 1.3,
      angle: 0.3,
      rogueAt: 158,
      rogueAmp: 0.13,
    },
    castle: [tower(56, 82, 'keep'), tower(45, 79), tower(67, 79), tower(56, 92)],
    walls: [
      [0, 1],
      [0, 2],
      [0, 3],
    ],
    features: [],
  },
];

export function getDay(id: string) {
  return DAYS.find(d => d.id === id) ?? null;
}

/** 生成一天的海滩：剖面 + 起伏 + 礁岬 + 当天特征 + 城墙。塔由 castle.ts 放置。 */
export function buildBeach(day: DayDef): Beach {
  const beach = new Beach(NX, NY);
  const noise = valueNoise2(day.seed);
  for (let y = 0; y < NY; y++) {
    const wl = headlandWidth(y, 0, day.seed);
    const wr = headlandWidth(y, 1, day.seed);
    for (let x = 0; x < NX; x++) {
      const i = y * NX + x;
      let z = profile(y);
      // 沿岸的缓慢起伏与滩角
      z += 0.012 * (noise(x * 0.05, y * 0.05) - 0.5);
      z += 0.006 * (noise(x * 0.14 + 30, y * 0.11) - 0.5);
      // 高处的风成小沙丘
      if (y > 84) z += 0.02 * Math.max(0, noise(x * 0.08 + 9, y * 0.12) - 0.4) * ((y - 84) / 16);
      beach.b[i] = z;
      beach.c[i] = 0.85;
      // 礁岬
      if (x < wl || x > NX - 1 - wr) {
        // 礁岬从海湾内缘向外缓缓抬高
        const into = x < wl ? wl - x : x - (NX - 1 - wr);
        beach.rock[i] = 1;
        beach.b[i] = Math.max(z, -0.12) + 0.05 + into * 0.04 + 0.07 * noise(x * 0.35, y * 0.35);
      }
    }
  }
  for (const f of day.features) applyFeature(beach, f);
  beach.b0.set(beach.b);
  beach.tide = day.tideFrom;
  return beach;
}

function applyFeature(beach: Beach, f: Feature) {
  if (f.kind === 'rock') {
    const nz = valueNoise2(Math.floor(f.x * 13 + f.y * 7));
    for (let y = Math.floor(f.y - f.ry - 2); y <= f.y + f.ry + 2; y++) {
      for (let x = Math.floor(f.x - f.rx - 2); x <= f.x + f.rx + 2; x++) {
        if (x < 0 || y < 0 || x >= beach.nx || y >= beach.ny) continue;
        const dx = (x - f.x) / f.rx;
        const dy = (y - f.y) / f.ry;
        const wob = 0.82 + 0.36 * nz(x * 0.4, y * 0.4);
        const d = Math.hypot(dx, dy) / wob;
        if (d < 1) {
          const i = y * beach.nx + x;
          beach.rock[i] = 1;
          beach.b[i] = profile(y) + f.h * Math.sqrt(1 - d * d) * (0.8 + 0.3 * nz(x * 0.9, y * 0.9));
        }
      }
    }
  } else if (f.kind === 'pool') {
    for (let y = Math.floor(f.y - f.r - 1); y <= f.y + f.r + 1; y++) {
      for (let x = Math.floor(f.x - f.r - 1); x <= f.x + f.r + 1; x++) {
        const d = Math.hypot(x - f.x, y - f.y) / f.r;
        if (d < 1) beach.b[y * beach.nx + x] -= f.depth * (1 - d * d);
      }
    }
  } else {
    // 沿折线刻出溪道，溪床随坡下行
    const pts = f.path;
    for (let y = 0; y < beach.ny; y++) {
      for (let x = 0; x < beach.nx; x++) {
        let best = 1e9;
        for (let k = 0; k < pts.length - 1; k++) {
          best = Math.min(best, segDist(x, y, pts[k], pts[k + 1]));
        }
        const w = f.width;
        if (best < w + 1.5) {
          const i = y * beach.nx + x;
          if (beach.rock[i]) continue;
          const t = Math.max(0, 1 - best / (w + 1.5));
          beach.b[i] -= f.depth * Math.sin((t * Math.PI) / 2);
        }
      }
    }
    const [sx, sy] = pts[0];
    for (let k = -1; k <= 1; k++) beach.springs.push({ x: sx + k, y: Math.min(beach.ny - 2, sy - 1), rate: f.rate / 3 });
  }
}

function segDist(px: number, py: number, a: [number, number], b: [number, number]) {
  const vx = b[0] - a[0];
  const vy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * vx + (py - a[1]) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(px - a[0] - vx * t, py - a[1] - vy * t);
}

/** 城墙：塔与塔之间一道拍实的矮沙梁。 */
export function buildWalls(beach: Beach, castle: readonly TowerSpec[], walls: readonly [number, number][]) {
  for (const [a, b] of walls) {
    const A = castle[a];
    const B = castle[b];
    const pa: [number, number] = [A.x, A.y];
    const pb: [number, number] = [B.x, B.y];
    for (let y = Math.floor(Math.min(A.y, B.y) - 3); y <= Math.max(A.y, B.y) + 3; y++) {
      for (let x = Math.floor(Math.min(A.x, B.x) - 3); x <= Math.max(A.x, B.x) + 3; x++) {
        if (x < 0 || y < 0 || x >= beach.nx || y >= beach.ny) continue;
        const d = segDist(x, y, pa, pb);
        if (d < 2.2) {
          const i = y * beach.nx + x;
          const t = 1 - d / 2.2;
          if (beach.solid[i] || beach.rock[i]) continue;
          const top = beach.b0[i] + 0.065 * Math.min(1, t * 1.8);
          if (top > beach.b[i]) beach.b[i] = top;
          beach.c[i] = 1;
          beach.dist[i] = 1;
          beach.m[i] = 0.52;
        }
      }
    }
  }
}
