// 《回澜》核心类型与数值常量。模拟层不依赖 React / DOM / Canvas。

export const WORLD = 1000; // 正方形池塘逻辑边长
export const GRID_N = 128; // 波场 / 墨场每边格数
export const FIXED_DT = 1 / 60;

export const CONFIG = {
  fishRadius: 15,
  fishMaxHp: 5,
  fishSpeed: 268,
  fishAccel: 1500,
  fishDrag: 7.5,
  dashSpeed: 620,
  dashTime: 0.18,
  dashInvuln: 0.32,
  dashCd: 1.05,
  dashCost: 16,

  energyMax: 100,
  energyRegen: 9.5,
  pulseCost: 22,
  pulseCd: 0.34,
  pulseAmp: 40,
  pulseRing: 22, // 初始环半径（世界单位）
  pulseWidth: 13, // 高斯宽度
  pulseSpeed: 560, // 波速（世界单位/秒）
  waveDampRate: 0.85, // 波速阻尼（每秒指数衰减率）
  ringImpulse: 215, // 力环经过时的基础速度冲量（质量倒数另乘）

  // 各类目标需要的波峰高度（距离越远波峰越低，从而要求近身操作）
  ventWaveThreshold: 8,
  tadWaveThreshold: 7,
  eelWaveThreshold: 9,
  toadWaveThreshold: 21,
  bossWaveThreshold: 11,

  lanternRadius: 19,
  lanternMass: 1.8,
  lanternDrag: 2.8,
  lanternMaxLight: 100,
  lanternInkDps: 15,
  lanternRecover: 7,
  lanternSinkGrace: 7,
  relightCost: 34,
  relightAmount: 58,

  ventRadius: 33,
  ventSealHits: 3, // 每眼需要的强波命中次数（波峰计数）
  ventHitCd: 0.32,
  ventEmit: 0.052, // 每秒墨量
  ventInkRadius: 92,

  chimeRadius: 20,
  chimeCd: 1.25,
  chimeAmp: 22,
  chimeTrigger: 7, // 触发所需波高

  tadpoleRadius: 14,
  toadRadius: 24,
  eelRadius: 15,
  bossRadius: 52,

  dewValue: 16,
  dewMagnet: 95,
  dewMagnetForce: 520,

  inkDiffuse: 0.16, // 每步扩散强度
  inkWash: 0.052, // 波高洗墨系数
  inkWaveThreshold: 5, // 洗墨判定的最低波高
  enemyWaveDamage: 1, // 每次强波命中伤害（蝌蚪 1 即散）
} as const;

/** 扩散涟漪环：既是玩家读到的干净波环，也在波前经过时对漂浮物施加一次向外冲量。 */
export interface Ripple {
  x: number;
  y: number;
  r: number;
  vr: number;
  life: number;
  maxLife: number;
  width: number;
  tone: 'wave' | 'chime' | 'boss' | 'seal';
  power: number; // 冲量强度倍率
  hit: Set<number>; // 已被该环推过的实体 id（鱼用 -1）
}

export type Phase =
  | 'menu'
  | 'playing'
  | 'paused'
  | 'boon'
  | 'watchclear'
  | 'victory'
  | 'gameover';

export type EnemyKind = 'tadpole' | 'toad' | 'eel' | 'boss';

export interface Vec {
  x: number;
  y: number;
}

export interface Fish {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  pulseCd: number;
  dashCd: number;
  dashTime: number;
  invuln: number;
  tail: number;
  hurtFlash: number;
}

export interface Lantern {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  light: number;
  maxLight: number;
  anchored: boolean;
  anchorId: number;
  sunk: boolean;
  sinkT: number; // 灯火归零后的沉没倒计时
  relightCd: number;
  wobble: number;
  pushFlash: number;
}

export interface Anchor {
  id: number;
  x: number;
  y: number;
  r: number;
}

export interface Vent {
  id: number;
  x: number;
  y: number;
  r: number;
  seal: number; // 0..1
  hits: number;
  sealed: boolean;
  hitCd: number;
  emitAcc: number;
  corePulse: number; // 视觉：核心搏动
}

export interface Chime {
  id: number;
  x: number;
  y: number;
  r: number;
  cd: number;
  ring: number; // 鸣响动画 0..1
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  hitCd: number;
  attackCd: number;
  stateT: number;
  mode: number; // 鳗：0 游弋 1 瞄准 2 冲锋 3 喘息；兽：0 常态 1 冲锋预警 2 冲锋
  angle: number;
  hurt: number;
  eye: number; // 首领睁眼程度 0..1
  chargeX: number;
  chargeY: number;
  spawnT: number;
}

export interface Dewdrop {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  value: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'dot' | 'ring' | 'spark' | 'ink' | 'glow';
  drag: number;
}

export interface FloatText {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: string;
  size: number;
}

export interface Obstacle {
  x: number;
  y: number;
  r: number;
  kind: 'leaf' | 'rock';
  rot: number;
}

export interface SpawnDef {
  t: number;
  kind: EnemyKind;
  x: number; // 归一化 0..1
  y: number;
}

export interface WatchDef {
  index: number;
  name: string;
  night: string; // 更次名，如「初更」
  hint: string;
  vents: Array<{ x: number; y: number; r?: number }>; // 归一化坐标
  lanterns: Array<{ x: number; y: number }>;
  anchors: Array<{ x: number; y: number }>;
  chimes: Array<{ x: number; y: number }>;
  obstacles: Array<{ x: number; y: number; r: number; kind: 'leaf' | 'rock' }>;
  spawns: SpawnDef[];
  inkRate: number;
  current: { x: number; y: number; force: number } | null;
  boss: boolean;
}

export type BoonId =
  | 'double_tide'
  | 'return_wave'
  | 'scale_trail'
  | 'resonance'
  | 'lotus_heart'
  | 'high_tide'
  | 'fish_leap'
  | 'clear_tide'
  | 'dew_grace'
  | 'guard_scale'
  | 'long_wave'
  | 'calm_pulse';

export interface Mods {
  pulseAmpMul: number;
  pulseCostMul: number;
  pulseCdMul: number;
  waveSpeedMul: number;
  waveDampMul: number;
  energyBonus: number;
  regenMul: number;
  dashCdMul: number;
  dashPowerMul: number;
  chimeCdMul: number;
  chimeAmpMul: number;
  washMul: number;
  lanternMassMul: number;
  lanternLightBonus: number;
  magnetMul: number;
  dewValueBonus: number;
  dashTrail: boolean;
  startShield: number;
  doublePulse: boolean;
}

export interface BoonDef {
  id: BoonId;
  name: string;
  icon: string; // 单字 / 符号，供 DOM 与画布共用
  desc: string;
  apply: (mods: Mods) => void;
}

export interface GameEvent {
  type:
    | 'pulse'
    | 'dash'
    | 'seal'
    | 'hurt'
    | 'chime'
    | 'dock'
    | 'relight'
    | 'die'
    | 'kill'
    | 'dew'
    | 'boon'
    | 'win'
    | 'lose'
    | 'boss';
  x?: number;
  y?: number;
}

export interface RunResult {
  won: boolean;
  reason: string;
  score: number;
  watch: number;
  endless: boolean;
  kills: number;
  saved: number;
  pulses: number;
}

/** 传给 step 的瞬时操作意图（边沿触发由 sim 内部消费） */
export interface Intent {
  moveX: number; // -1..1
  moveY: number;
  pulse: boolean;
  dash: boolean;
}

export interface HudSnapshot {
  phase: Phase;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  dashCd: number; // 0..1 剩余比例
  pulseCd: number;
  watchIndex: number;
  watchName: string;
  night: string;
  endless: boolean;
  score: number;
  ventsTotal: number;
  ventsSealed: number;
  lanternsAlive: number;
  lanternsTotal: number;
  lanternsAnchored: number;
  kills: number;
  pulses: number;
  boonChoices: BoonId[];
  bannerTitle: string;
  bannerSub: string;
  bannerT: number;
  shield: number;
  bossHp: number; // -1 无首领
  bossMaxHp: number;
  result: RunResult | null;
  muted: boolean;
  hasSave: boolean;
}
