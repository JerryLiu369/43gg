// 五更手工池塘 + 潮信池 + 无尽夜种子生成。坐标均为归一化 0..1，半径为世界单位。

import { Rng } from './rng.ts';
import { WORLD } from './types.ts';
import type { BoonDef, BoonId, EnemyKind, Mods, WatchDef } from './types.ts';

export const WATCH_COUNT = 5;

const p = (nx: number, ny: number) => ({ x: nx * WORLD, y: ny * WORLD });

export function defaultMods(): Mods {
  return {
    pulseAmpMul: 1,
    pulseCostMul: 1,
    pulseCdMul: 1,
    waveSpeedMul: 1,
    waveDampMul: 1,
    energyBonus: 0,
    regenMul: 1,
    dashCdMul: 1,
    dashPowerMul: 1,
    chimeCdMul: 1,
    chimeAmpMul: 1,
    washMul: 1,
    lanternMassMul: 1,
    lanternLightBonus: 0,
    magnetMul: 1,
    dewValueBonus: 0,
    dashTrail: false,
    startShield: 0,
    doublePulse: false,
  };
}

export const BOONS: BoonDef[] = [
  {
    id: 'double_tide',
    name: '双生澜',
    icon: '༄',
    desc: '摆尾同时荡出大小双环，波峰更厚，更容易叠出强澜。',
    apply: (m) => {
      m.pulseAmpMul *= 1.26;
      m.doublePulse = true;
    },
  },
  {
    id: 'return_wave',
    name: '回澜势',
    icon: '↺',
    desc: '波速提升一成八，赶在墨汁扩散前把澜送到池眼。',
    apply: (m) => {
      m.waveSpeedMul *= 1.18;
    },
  },
  {
    id: 'scale_trail',
    name: '鳞光迹',
    icon: '✦',
    desc: '疾游时鳞光拖出连环小澜，冲撞一路墨影。',
    apply: (m) => {
      m.dashTrail = true;
    },
  },
  {
    id: 'resonance',
    name: '石磬共鸣',
    icon: '♪',
    desc: '石磬鸣响更快、波纹更强，连锁成澜。',
    apply: (m) => {
      m.chimeCdMul *= 0.55;
      m.chimeAmpMul *= 1.35;
    },
  },
  {
    id: 'lotus_heart',
    name: '莲心定',
    icon: '❀',
    desc: '荷灯更沉更稳，波推位移减小，灯火上限提高。',
    apply: (m) => {
      m.lanternMassMul *= 1.65;
      m.lanternLightBonus += 40;
    },
  },
  {
    id: 'high_tide',
    name: '潮涌脉',
    icon: '≈',
    desc: '潮力上限 +40，回复速度提升三成五。',
    apply: (m) => {
      m.energyBonus += 40;
      m.regenMul *= 1.35;
    },
  },
  {
    id: 'fish_leap',
    name: '鱼跃疾',
    icon: '➤',
    desc: '疾游冷却缩短，冲刺更猛，穿墨而过。',
    apply: (m) => {
      m.dashCdMul *= 0.55;
      m.dashPowerMul *= 1.22;
    },
  },
  {
    id: 'clear_tide',
    name: '清辉澜',
    icon: '☼',
    desc: '清波洗墨效果近乎翻倍，摆尾波幅略增。',
    apply: (m) => {
      m.washMul *= 1.85;
      m.pulseAmpMul *= 1.1;
    },
  },
  {
    id: 'dew_grace',
    name: '月露恩',
    icon: '◈',
    desc: '月露吸附范围大增，每滴额外凝结 10 分潮力。',
    apply: (m) => {
      m.magnetMul *= 1.85;
      m.dewValueBonus += 10;
    },
  },
  {
    id: 'guard_scale',
    name: '护鳞盾',
    icon: '◊',
    desc: '每更开始获得一层护鳞，可抵挡一次墨影重击。',
    apply: (m) => {
      m.startShield += 1;
    },
  },
  {
    id: 'long_wave',
    name: '余韵波',
    icon: '〜',
    desc: '波纹衰减减半，在池中回荡更久，干涉机会更多。',
    apply: (m) => {
      m.waveDampMul *= 0.5;
    },
  },
  {
    id: 'calm_pulse',
    name: '静澜诀',
    icon: '◦',
    desc: '摆尾耗力大减、间隔缩短，细水长流。',
    apply: (m) => {
      m.pulseCostMul *= 0.58;
      m.pulseCdMul *= 0.72;
    },
  },
];

export function boonById(id: BoonId): BoonDef {
  return BOONS.find((b) => b.id === id)!;
}

export function rollBoons(rng: Rng, owned: ReadonlyArray<BoonId>, count = 3): BoonId[] {
  const pool = BOONS.filter((b) => !owned.includes(b.id)).map((b) => b.id);
  const out: BoonId[] = [];
  while (out.length < count && pool.length) {
    const i = Math.floor(rng.next() * pool.length);
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}

// ---- 手工五更 -------------------------------------------------------------

export const WATCHES: WatchDef[] = [
  {
    index: 0,
    night: '初更',
    name: '墨池',
    hint: '绕到灯的另一侧放波，把灯推上莲台；贴近墨眼，三波封眼。',
    vents: [{ x: 0.84, y: 0.2 }],
    lanterns: [{ x: 0.44, y: 0.56 }],
    anchors: [{ x: 0.18, y: 0.74 }],
    chimes: [],
    obstacles: [
      { x: 0.64, y: 0.38, r: 46, kind: 'leaf' },
      { x: 0.3, y: 0.24, r: 38, kind: 'leaf' },
      { x: 0.82, y: 0.66, r: 34, kind: 'rock' },
    ],
    spawns: [
      { t: 7, kind: 'tadpole', x: 0.84, y: 0.28 },
      { t: 17, kind: 'tadpole', x: 0.8, y: 0.16 },
    ],
    inkRate: 0.72,
    current: null,
    boss: false,
  },
  {
    index: 1,
    night: '二更',
    name: '荷风',
    hint: '两座墨眼对角相望。波鸣石磬可激起强澜；先把两盏荷灯送上莲台，再逐一封眼。',
    vents: [
      { x: 0.15, y: 0.17 },
      { x: 0.86, y: 0.83 },
    ],
    lanterns: [
      { x: 0.37, y: 0.42 },
      { x: 0.64, y: 0.6 },
    ],
    anchors: [
      { x: 0.16, y: 0.64 },
      { x: 0.85, y: 0.38 },
    ],
    chimes: [{ x: 0.5, y: 0.27 }],
    obstacles: [
      { x: 0.5, y: 0.78, r: 44, kind: 'leaf' },
      { x: 0.27, y: 0.2, r: 36, kind: 'leaf' },
      { x: 0.75, y: 0.3, r: 34, kind: 'leaf' },
      { x: 0.32, y: 0.82, r: 30, kind: 'rock' },
    ],
    spawns: [
      { t: 5, kind: 'tadpole', x: 0.15, y: 0.24 },
      { t: 12, kind: 'tadpole', x: 0.86, y: 0.76 },
      { t: 21, kind: 'tadpole', x: 0.5, y: 0.5 },
      { t: 30, kind: 'tadpole', x: 0.2, y: 0.2 },
    ],
    inkRate: 0.9,
    current: null,
    boss: false,
  },
  {
    index: 2,
    night: '三更',
    name: '吞澜',
    hint: '墨蟾披甲，普通波只能推动它；借石磬共鸣或双波叠加的强澜破甲，优先封眼。',
    vents: [
      { x: 0.12, y: 0.5 },
      { x: 0.88, y: 0.5 },
    ],
    lanterns: [
      { x: 0.4, y: 0.36 },
      { x: 0.6, y: 0.64 },
    ],
    anchors: [
      { x: 0.5, y: 0.12 },
      { x: 0.5, y: 0.88 },
    ],
    chimes: [{ x: 0.5, y: 0.5 }],
    obstacles: [
      { x: 0.24, y: 0.72, r: 40, kind: 'leaf' },
      { x: 0.76, y: 0.28, r: 40, kind: 'leaf' },
      { x: 0.22, y: 0.26, r: 30, kind: 'rock' },
      { x: 0.78, y: 0.74, r: 30, kind: 'rock' },
    ],
    spawns: [
      { t: 4, kind: 'tadpole', x: 0.12, y: 0.44 },
      { t: 9, kind: 'tadpole', x: 0.88, y: 0.56 },
      { t: 14, kind: 'toad', x: 0.16, y: 0.5 },
      { t: 22, kind: 'tadpole', x: 0.5, y: 0.2 },
      { t: 28, kind: 'toad', x: 0.84, y: 0.5 },
      { t: 38, kind: 'tadpole', x: 0.3, y: 0.7 },
      { t: 40, kind: 'tadpole', x: 0.7, y: 0.3 },
    ],
    inkRate: 1.02,
    current: null,
    boss: false,
  },
  {
    index: 3,
    night: '四更',
    name: '回流',
    hint: '洋流会卷走荷灯；墨鳗瞄准后直线冲锋，看到光带就横移。三灯三眼，先稳灯。',
    vents: [
      { x: 0.14, y: 0.14 },
      { x: 0.86, y: 0.14 },
      { x: 0.5, y: 0.9 },
    ],
    lanterns: [
      { x: 0.3, y: 0.52 },
      { x: 0.7, y: 0.52 },
      { x: 0.5, y: 0.34 },
    ],
    anchors: [
      { x: 0.12, y: 0.86 },
      { x: 0.88, y: 0.86 },
      { x: 0.5, y: 0.1 },
    ],
    chimes: [
      { x: 0.5, y: 0.64 },
      { x: 0.3, y: 0.26 },
    ],
    obstacles: [
      { x: 0.5, y: 0.46, r: 34, kind: 'leaf' },
      { x: 0.22, y: 0.66, r: 38, kind: 'leaf' },
      { x: 0.78, y: 0.66, r: 38, kind: 'leaf' },
      { x: 0.36, y: 0.86, r: 28, kind: 'rock' },
      { x: 0.64, y: 0.86, r: 28, kind: 'rock' },
      { x: 0.5, y: 0.2, r: 26, kind: 'rock' },
    ],
    spawns: [
      { t: 4, kind: 'eel', x: 0.5, y: 0.9 },
      { t: 10, kind: 'tadpole', x: 0.14, y: 0.2 },
      { t: 12, kind: 'tadpole', x: 0.86, y: 0.2 },
      { t: 20, kind: 'eel', x: 0.2, y: 0.8 },
      { t: 26, kind: 'toad', x: 0.5, y: 0.86 },
      { t: 34, kind: 'eel', x: 0.8, y: 0.8 },
      { t: 40, kind: 'tadpole', x: 0.3, y: 0.5 },
      { t: 42, kind: 'tadpole', x: 0.7, y: 0.5 },
      { t: 50, kind: 'eel', x: 0.5, y: 0.9 },
      { t: 58, kind: 'toad', x: 0.14, y: 0.14 },
    ],
    inkRate: 1.14,
    current: { x: 1, y: 0.12, force: 24 },
    boss: false,
  },
  {
    index: 4,
    night: '五更',
    name: '墨兽',
    hint: '封住两角墨眼震裂墨甲、逼它睁眼；墨兽冲锋前有直线水光，游开后把强澜送进它睁开的眼。',
    vents: [
      { x: 0.14, y: 0.86 },
      { x: 0.86, y: 0.86 },
    ],
    lanterns: [
      { x: 0.37, y: 0.62 },
      { x: 0.63, y: 0.62 },
    ],
    anchors: [
      { x: 0.18, y: 0.62 },
      { x: 0.82, y: 0.62 },
    ],
    chimes: [
      { x: 0.16, y: 0.38 },
      { x: 0.84, y: 0.38 },
    ],
    obstacles: [
      { x: 0.3, y: 0.24, r: 34, kind: 'rock' },
      { x: 0.7, y: 0.24, r: 34, kind: 'rock' },
      { x: 0.5, y: 0.82, r: 30, kind: 'leaf' },
    ],
    spawns: [
      { t: 3, kind: 'boss', x: 0.5, y: 0.34 },
      { t: 12, kind: 'tadpole', x: 0.14, y: 0.8 },
      { t: 14, kind: 'tadpole', x: 0.86, y: 0.8 },
      { t: 30, kind: 'tadpole', x: 0.2, y: 0.86 },
      { t: 32, kind: 'tadpole', x: 0.8, y: 0.86 },
      { t: 48, kind: 'toad', x: 0.5, y: 0.86 },
      { t: 56, kind: 'tadpole', x: 0.14, y: 0.86 },
      { t: 58, kind: 'tadpole', x: 0.86, y: 0.86 },
    ],
    inkRate: 1.0,
    current: null,
    boss: true,
  },
];

// ---- 无尽夜 ---------------------------------------------------------------

const ENDLESS_LEAVES = [
  { x: 0.3, y: 0.3, r: 42 },
  { x: 0.7, y: 0.32, r: 38 },
  { x: 0.28, y: 0.68, r: 40 },
  { x: 0.72, y: 0.7, r: 44 },
  { x: 0.5, y: 0.5, r: 34 },
  { x: 0.5, y: 0.18, r: 30 },
  { x: 0.5, y: 0.84, r: 32 },
];

export function endlessWatch(round: number, seed: number): WatchDef {
  // round 从 0 开始（通关五更后的第一夜）
  const rng = new Rng((seed ^ Math.imul(round + 1, 2654435761)) >>> 0);
  const bossRound = round > 0 && round % 5 === 4;
  const ventCount = bossRound ? 2 : Math.min(4, 2 + Math.floor(round / 2));
  const lanternCount = Math.min(4, 2 + Math.floor(round / 3));
  const chimeCount = Math.min(3, 1 + Math.floor(round / 2));

  const vents: WatchDef['vents'] = [];
  const corners = [
    { x: 0.14, y: 0.16 },
    { x: 0.86, y: 0.16 },
    { x: 0.14, y: 0.84 },
    { x: 0.86, y: 0.84 },
    { x: 0.5, y: 0.12 },
    { x: 0.5, y: 0.88 },
  ];
  const shuffledCorners = [...corners].sort(() => rng.next() - 0.5);
  for (let i = 0; i < ventCount; i++) vents.push({ ...shuffledCorners[i] });

  const anchors: WatchDef['anchors'] = [];
  const anchorSpots = [
    { x: 0.5, y: 0.5 },
    { x: 0.18, y: 0.5 },
    { x: 0.82, y: 0.5 },
    { x: 0.5, y: 0.28 },
    { x: 0.5, y: 0.72 },
  ];
  for (let i = 0; i < lanternCount; i++) anchors.push({ ...anchorSpots[i % anchorSpots.length] });

  const lanterns: WatchDef['lanterns'] = [];
  for (let i = 0; i < lanternCount; i++) {
    const a = anchors[i];
    lanterns.push({
      x: Math.min(0.8, Math.max(0.2, a.x + rng.range(-0.16, 0.16))),
      y: Math.min(0.8, Math.max(0.2, a.y + rng.range(-0.16, 0.16))),
    });
  }

  const chimes: WatchDef['chimes'] = [];
  const chimeSpots = [
    { x: 0.5, y: 0.4 },
    { x: 0.32, y: 0.5 },
    { x: 0.68, y: 0.5 },
  ];
  for (let i = 0; i < chimeCount; i++) chimes.push({ ...chimeSpots[i] });

  const obstacles = ENDLESS_LEAVES.filter(() => rng.next() > 0.35)
    .slice(0, 4 + Math.floor(round / 2))
    .map((o) => ({ ...o, kind: (rng.next() > 0.35 ? 'leaf' : 'rock') as 'leaf' | 'rock' }));

  const spawns: WatchDef['spawns'] = [];
  if (bossRound) {
    spawns.push({ t: 3, kind: 'boss', x: 0.5, y: 0.32 });
  }
  const enemyKinds: EnemyKind[] = round >= 2 ? ['tadpole', 'eel', 'toad'] : ['tadpole', 'tadpole', 'toad'];
  const count = Math.min(16, 5 + round * 2);
  for (let i = 0; i < count; i++) {
    const t = 4 + i * rng.range(2.6, 4.2);
    const kind = bossRound && i < 2 ? 'tadpole' : rng.pick(enemyKinds);
    const corner = rng.pick(vents);
    spawns.push({
      t,
      kind,
      x: Math.min(0.95, Math.max(0.05, corner.x + rng.range(-0.05, 0.05))),
      y: Math.min(0.95, Math.max(0.05, corner.y + rng.range(-0.05, 0.05))),
    });
  }

  return {
    index: WATCH_COUNT + round,
    night: `无尽·${round + 1}`,
    name: bossRound ? '墨兽回潮' : '夜澜',
    hint: '无尽夜：墨潮一轮紧过一轮，守住所有荷灯，刷出更高分。',
    vents,
    lanterns,
    anchors,
    chimes,
    obstacles,
    spawns,
    inkRate: 1 + round * 0.08,
    current: round >= 3 && rng.next() > 0.5
      ? { x: rng.next() > 0.5 ? 1 : -1, y: rng.range(-0.2, 0.2), force: 18 + round * 2 }
      : null,
    boss: bossRound,
  };
}

export function watchFor(index: number, endless: boolean, seed: number): WatchDef {
  if (!endless) return WATCHES[Math.min(index, WATCH_COUNT - 1)];
  return endlessWatch(index - WATCH_COUNT, seed);
}

export { p as normToWorld };
