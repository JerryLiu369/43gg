export type Mode = 'campaign' | 'endless';

export type RunStatus = 'playing' | 'cleared' | 'victory' | 'defeated';

export type EnemyKind = 'swallow' | 'crow' | 'falcon' | 'centipede' | 'windlord';

export type UpgradeId =
  | 'silk-heart'
  | 'quick-reel'
  | 'keen-edge'
  | 'wind-rider'
  | 'tail-edge'
  | 'insight'
  | 'red-thread'
  | 'twin-kite'
  | 'silk-patch'
  | 'silk-max';

export type EnemyAiState = 'hunt' | 'patrol' | 'evade' | 'diving' | 'exhaust' | 'stagger' | 'dead';

export type GameEvent =
  | { type: 'enemy-enter'; enemyId: number; kind: EnemyKind; x: number; y: number; name: string; boss: boolean }
  | { type: 'lane-enter'; x: number; y: number }
  | { type: 'overheat' }
  | { type: 'clash-start'; enemyId: number; x: number; y: number }
  | { type: 'clash-end'; enemyId: number }
  | { type: 'clash-break-win'; enemyId: number; x: number; y: number; enemyHp: number }
  | { type: 'clash-break-lose'; enemyId: number; x: number; y: number; enemyHp: number; shielded: boolean }
  | { type: 'enemy-cut'; enemyId: number; kind: EnemyKind; x: number; y: number; score: number; combo: number; hitX: number; hitY: number; heal: number }
  | { type: 'player-cut'; x: number; y: number; kitesLeft: number }
  | { type: 'respawn'; x: number; y: number }
  | { type: 'falcon-dive'; enemyId: number; x: number; y: number }
  | { type: 'falcon-exhaust'; enemyId: number; x: number; y: number }
  | { type: 'boss-phase'; phase: number; x: number; y: number }
  | { type: 'blade-warn'; side: number; y: number }
  | { type: 'blade-fire'; side: number; y: number }
  | { type: 'blade-hit'; x: number; y: number }
  | { type: 'vortex-start'; x: number; y: number }
  | { type: 'vortex-end' }
  | { type: 'act-clear' }
  | { type: 'victory'; bonus: number }
  | { type: 'defeat' };

export interface Vec2 {
  x: number;
  y: number;
}

export interface InputState {
  /** -1 左转 · +1 右转 */
  steer: number;
  /** -1 放线 · 0 松手 · +1 拉线 */
  reel: number;
}

export interface WorldSize {
  width: number;
  height: number;
  landscape: boolean;
  skyTop: number;
  skyBottom: number;
  anchorY: number;
}

export interface WindLane {
  points: Vec2[];
  width: number;
  flow: number;
  seed: number;
}

export interface PlayerState {
  x: number;
  y: number;
  heading: number;
  speed: number;
  tension: number;
  lineHp: number;
  maxLineHp: number;
  alive: boolean;
  respawnTimer: number;
  invuln: number;
  surge: number;
  inWind: boolean;
  anchor: Vec2;
}

export interface EnemyState {
  id: number;
  kind: EnemyKind;
  name: string;
  x: number;
  y: number;
  heading: number;
  speed: number;
  radius: number;
  tension: number;
  hp: number;
  maxHp: number;
  anchor: Vec2;
  active: boolean;
  alive: boolean;
  state: EnemyAiState;
  stoking: boolean;
  rhythmTimer: number;
  stokeDur: number;
  restDur: number;
  tensionCap: number;
  tensionUp: number;
  tensionDown: number;
  powerMul: number;
  cruise: number;
  normCruise: number;
  turn: number;
  baseScore: number;
  stagger: number;
  clash: number;
  wasCrossed: boolean;
  clashPoint: Vec2 | null;
  tailOnly: boolean;
  cutTimer: number;
  cutVx: number;
  cutVy: number;
  cutSpin: number;
  cutRot: number;
  flash: number;
  labelTimer: number;
  weak: boolean;
  speedMul: number;
  diveTimer: number;
  exhaustTimer: number;
  diveCooldown: number;
  phase: number;
  volleyTimer: number;
  bladeSide: number;
  vortexTimer: number;
  anchorFrac: number;
}

export interface BladeState {
  id: number;
  side: number;
  y: number;
  x: number;
  warn: number;
  warnMax: number;
  active: boolean;
}

export interface ClashView {
  enemyId: number;
  x: number;
  y: number;
  gauge: number;
  tailOnly: boolean;
  playerPower: number;
  enemyPower: number;
}

export interface TutorialState {
  laneEntered: boolean;
  pulledHigh: boolean;
  firstCut: boolean;
  warnedOverheat: boolean;
}

export interface GameSnapshot {
  world: WorldSize;
  mode: Mode;
  status: RunStatus;
  actIndex: number;
  wave: number;
  actTitle: string;
  actSubtitle: string;
  actRivals: string;
  palette: number;
  time: number;
  actTime: number;
  score: number;
  combo: number;
  comboTimer: number;
  kitesLeft: number;
  upgrades: UpgradeId[];
  lanes: WindLane[];
  player: PlayerState;
  tailTip: Vec2;
  enemies: EnemyState[];
  blades: BladeState[];
  vortex: { x: number; y: number; timer: number } | null;
  clashes: ClashView[];
  tutorial: TutorialState;
  showEnemyIntel: boolean;
  upgradeChoices: UpgradeId[];
  remainingEnemies: number;
  pendingEnemies: number;
}

export interface UpgradeInfo {
  id: UpgradeId;
  name: string;
  glyph: string;
  desc: string;
}

export const UPGRADES: Record<UpgradeId, UpgradeInfo> = {
  'silk-heart': { id: 'silk-heart', name: '余韧', glyph: '韧', desc: '最大线韧 +20，并立即补满。' },
  'quick-reel': { id: 'quick-reel', name: '急绷', glyph: '绷', desc: '聚劲更快 25%，过绷自损减少 25%。' },
  'keen-edge': { id: 'keen-edge', name: '快刃', glyph: '刃', desc: '交锋时线力 +10%，涨势 +15%。' },
  'wind-rider': { id: 'wind-rider', name: '借风', glyph: '风', desc: '风带加速 +30% → +45%，出带余风更久。' },
  'tail-edge': { id: 'tail-edge', name: '剪尾', glyph: '尾', desc: '鸢尾飘带化为刃线，扫过敌线也能较力。' },
  insight: { id: 'insight', name: '望气', glyph: '气', desc: '看清敌方线劲与换气；对低劲之敌线力 +30%。' },
  'red-thread': { id: 'red-thread', name: '余线', glyph: '丝', desc: '每断一鸢回 20 线韧，连断再回 15。' },
  'twin-kite': { id: 'twin-kite', name: '双鸢', glyph: '鸢', desc: '多备一只纸鸢。' },
  'silk-patch': { id: 'silk-patch', name: '补线', glyph: '补', desc: '回复 40 点线韧。' },
  'silk-max': { id: 'silk-max', name: '加股', glyph: '股', desc: '最大线韧 +20，并回复 20。' },
};

const MAIN_UPGRADE_POOL: UpgradeId[] = [
  'silk-heart',
  'quick-reel',
  'keen-edge',
  'wind-rider',
  'tail-edge',
  'insight',
  'red-thread',
  'twin-kite',
];

export interface EnemyKindDef {
  kind: EnemyKind;
  name: string;
  color: string;
  hp: number;
  cruise: number;
  turn: number;
  radius: number;
  stoke: number;
  rest: number;
  maxTension: number;
  tensionUp: number;
  tensionDown: number;
  powerMul: number;
  cutScore: number;
}

export const ENEMY_DEFS: Record<EnemyKind, EnemyKindDef> = {
  swallow: {
    kind: 'swallow',
    name: '青燕',
    color: '#3E8E86',
    hp: 80,
    cruise: 205,
    turn: 2.15,
    radius: 22,
    stoke: 1.9,
    rest: 1.5,
    maxTension: 82,
    tensionUp: 50,
    tensionDown: 46,
    powerMul: 0.96,
    cutScore: 100,
  },
  crow: {
    kind: 'crow',
    name: '火鸦',
    color: '#C8452F',
    hp: 120,
    cruise: 238,
    turn: 2.65,
    radius: 22,
    stoke: 1.3,
    rest: 1.05,
    maxTension: 90,
    tensionUp: 70,
    tensionDown: 50,
    powerMul: 1.03,
    cutScore: 140,
  },
  falcon: {
    kind: 'falcon',
    name: '玄鹰',
    color: '#3D4C74',
    hp: 80,
    cruise: 232,
    turn: 2.35,
    radius: 24,
    stoke: 1.7,
    rest: 1.5,
    maxTension: 88,
    tensionUp: 58,
    tensionDown: 48,
    powerMul: 1.02,
    cutScore: 160,
  },
  centipede: {
    kind: 'centipede',
    name: '赤蜈',
    color: '#8E2F2F',
    hp: 160,
    cruise: 176,
    turn: 1.5,
    radius: 30,
    stoke: 2.6,
    rest: 2.15,
    maxTension: 94,
    tensionUp: 50,
    tensionDown: 48,
    powerMul: 1.16,
    cutScore: 200,
  },
  windlord: {
    kind: 'windlord',
    name: '风伯',
    color: '#6B5BA6',
    hp: 360,
    cruise: 202,
    turn: 1.95,
    radius: 58,
    stoke: 2.4,
    rest: 2.1,
    maxTension: 86,
    tensionUp: 54,
    tensionDown: 44,
    powerMul: 1.04,
    cutScore: 600,
  },
};

interface BossPhaseDef {
  cruise: number;
  turn: number;
  powerMul: number;
  stoke: number;
  rest: number;
  maxTension: number;
  tensionUp: number;
  volleyEvery: number | null;
  vortexEvery: number | null;
}

export const BOSS_PHASES: BossPhaseDef[] = [
  { cruise: 202, turn: 1.95, powerMul: 1.04, stoke: 2.4, rest: 2.1, maxTension: 86, tensionUp: 54, volleyEvery: null, vortexEvery: null },
  { cruise: 214, turn: 2.1, powerMul: 1.1, stoke: 2.25, rest: 1.65, maxTension: 92, tensionUp: 58, volleyEvery: 5.0, vortexEvery: null },
  { cruise: 224, turn: 2.25, powerMul: 1.16, stoke: 2.6, rest: 1.2, maxTension: 95, tensionUp: 62, volleyEvery: 3.9, vortexEvery: 9.5 },
];

export interface ActInfo {
  title: string;
  subtitle: string;
  epigraph: string;
  rivals: string;
  palette: number;
}

export const CAMPAIGN_ACTS: ActInfo[] = [
  {
    title: '第一折 · 试风',
    subtitle: '檐下试线，先问一问风',
    epigraph: '线在手，风在天。',
    rivals: '青燕',
    palette: 0,
  },
  {
    title: '第二折 · 争鸢',
    subtitle: '两线同天，各凭一口气',
    epigraph: '线亮的人，先说话。',
    rivals: '火鸦 · 青燕',
    palette: 1,
  },
  {
    title: '第三折 · 乱线',
    subtitle: '鹰俯长空，蜈蚣压线',
    epigraph: '别在它最亮的时候碰它的线。',
    rivals: '玄鹰 · 赤蜈',
    palette: 2,
  },
  {
    title: '第四折 · 风眼',
    subtitle: '云上掌风者，等你断它的线',
    epigraph: '风眼里，只剩一根线。',
    rivals: '风伯',
    palette: 3,
  },
];

export const ENDLESS_INFO: ActInfo = {
  title: '无尽风',
  subtitle: '风不停，线不止',
  epigraph: '与自己的最长一口气较劲。',
  rivals: '群鸢',
  palette: 2,
};

export interface LaneDef {
  pts: Array<[number, number]>;
  width: number;
  flow: number;
}

const LANE_SETS: LaneDef[][] = [
  [
    { pts: [[0.04, 0.56], [0.3, 0.38], [0.62, 0.46], [0.96, 0.26]], width: 96, flow: 1 },
    { pts: [[0.04, 0.2], [0.34, 0.32], [0.68, 0.16], [0.96, 0.36]], width: 86, flow: -1 },
  ],
  [
    { pts: [[0.02, 0.22], [0.3, 0.36], [0.62, 0.24], [0.98, 0.44]], width: 94, flow: 1 },
    { pts: [[0.02, 0.62], [0.35, 0.46], [0.66, 0.58], [0.98, 0.34]], width: 88, flow: -1 },
  ],
  [
    { pts: [[0.02, 0.3], [0.28, 0.18], [0.6, 0.36], [0.98, 0.22]], width: 90, flow: 1 },
    { pts: [[0.02, 0.52], [0.4, 0.66], [0.7, 0.42], [0.98, 0.56]], width: 92, flow: -1 },
  ],
  [
    { pts: [[0.02, 0.44], [0.3, 0.26], [0.64, 0.42], [0.98, 0.24]], width: 96, flow: 1 },
    { pts: [[0.02, 0.64], [0.34, 0.5], [0.68, 0.6], [0.98, 0.4]], width: 88, flow: -1 },
  ],
];

interface SpawnSpec {
  kind: EnemyKind;
  anchorFrac: number;
  hpOverride?: number;
  weak?: boolean;
  spawnAt?: number;
  afterPrevCut?: number;
}

const CAMPAIGN_SPAWNS: SpawnSpec[][] = [
  [
    { kind: 'swallow', anchorFrac: 0.82, hpOverride: 40, weak: true, spawnAt: 2.4 },
    { kind: 'swallow', anchorFrac: 0.82, afterPrevCut: 0.9 },
  ],
  [
    { kind: 'crow', anchorFrac: 0.84, spawnAt: 1.4 },
    { kind: 'swallow', anchorFrac: 0.16, spawnAt: 2.6 },
  ],
  [
    { kind: 'centipede', anchorFrac: 0.16, spawnAt: 1.5 },
    { kind: 'falcon', anchorFrac: 0.84, spawnAt: 2.8 },
  ],
  [{ kind: 'windlord', anchorFrac: 0.84, spawnAt: 1.8 }],
];

export const PLAYER_CRUISE = 236;
const PLAYER_TURN = 2.55;
const TENSION_UP = 46;
const TENSION_DOWN = 30;
const TENSION_DOWN_SLACK = 58;
const STRAIN_START = 70;
const STRAIN_DPS = 11;
const OVERHEAT_DPS = 15;
const GAUGE_RATE = 4.4;
const CLASH_PAUSE = 0.42;
const TAIL_EDGE_LEN = 118;
const BLADE_SPEED = 250;
const BLADE_RADIUS = 32;
const BLADE_WARN = 0.78;
const VORTEX_PULL = 46;

export const TAU = Math.PI * 2;

export function clamp(value: number, lo: number, hi: number): number {
  return value < lo ? lo : value > hi ? hi : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function wrapAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

export function angleDiff(from: number, to: number): number {
  return wrapAngle(to - from);
}

export function turnToward(current: number, target: number, maxStep: number): number {
  const diff = angleDiff(current, target);
  if (Math.abs(diff) <= maxStep) return wrapAngle(target);
  return wrapAngle(current + Math.sign(diff) * maxStep);
}

function approach(current: number, target: number, maxStep: number): number {
  if (Math.abs(target - current) <= maxStep) return target;
  return current + Math.sign(target - current) * maxStep;
}

export function computeWorld(cssWidth: number, cssHeight: number): WorldSize {
  const safeW = Math.max(240, cssWidth);
  const safeH = Math.max(360, cssHeight);
  const aspect = safeW / safeH;
  if (aspect >= 1) {
    const height = 800;
    const width = height * aspect;
    return {
      width,
      height,
      landscape: true,
      skyTop: 135,
      skyBottom: height - 138,
      anchorY: height - 52,
    };
  }
  const width = 680;
  const height = width / aspect;
  return {
    width,
    height,
    landscape: false,
    skyTop: 235,
    skyBottom: Math.max(560, height - 330),
    anchorY: height - 62,
  };
}

export interface SegHit {
  x: number;
  y: number;
  t: number;
  u: number;
}

export function segmentIntersection(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): SegHit | null {
  const rX = a2.x - a1.x;
  const rY = a2.y - a1.y;
  const sX = b2.x - b1.x;
  const sY = b2.y - b1.y;
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-7) return null;
  const qpX = b1.x - a1.x;
  const qpY = b1.y - a1.y;
  const t = (qpX * sY - qpY * sX) / denom;
  const u = (qpX * rY - qpY * rX) / denom;
  if (t < 0.012 || t > 0.988 || u < 0.012 || u > 0.988) return null;
  return { x: a1.x + rX * t, y: a1.y + rY * t, t, u };
}

export function distanceToPolyline(point: Vec2, points: Vec2[]): number {
  let best = Infinity;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy || 1;
    const t = clamp(((point.x - a.x) * dx + (point.y - a.y) * dy) / lenSq, 0, 1);
    const px = a.x + dx * t;
    const py = a.y + dy * t;
    const d = Math.hypot(point.x - px, point.y - py);
    if (d < best) best = d;
  }
  return best;
}

export function kitePower(tension: number, speed: number, normCruise: number, mul = 1): number {
  const t = clamp(tension / 100, 0, 1);
  const s = clamp((speed - normCruise * 0.55) / normCruise, 0, 1);
  return clamp(0.14 + 0.58 * t + 0.26 * s, 0.05, 0.98) * mul;
}

function buildLanes(defs: LaneDef[], world: WorldSize): WindLane[] {
  const span = world.skyBottom - world.skyTop;
  return defs.map((def, index) => ({
    points: def.pts.map(([nx, ny]) => ({
      x: nx * world.width,
      y: world.skyTop + ny * span,
    })),
    width: def.width,
    flow: def.flow,
    seed: index * 1.37 + 0.5,
  }));
}

interface PendingSpawn {
  spec: SpawnSpec;
  waitForCut: boolean;
  timer: number;
  spawned: boolean;
  cutIndex: number;
}

export interface RunOptions {
  world: WorldSize;
  mode: Mode;
}

export class KiteRun {
  readonly world: WorldSize;
  readonly mode: Mode;
  status: RunStatus = 'playing';
  actIndex = 0;
  wave = 1;
  time = 0;
  actTime = 0;
  score = 0;
  combo = 0;
  comboTimer = 0;
  kitesLeft = 3;
  upgrades: UpgradeId[] = [];
  upgradeChoices: UpgradeId[] = [];
  player: PlayerState;
  enemies: EnemyState[] = [];
  lanes: WindLane[] = [];
  blades: BladeState[] = [];
  vortex: { active: boolean; timer: number; x: number; y: number } = {
    active: false,
    timer: 0,
    x: 0,
    y: 0,
  };
  clashPause = 0;
  tutorial: TutorialState = {
    laneEntered: false,
    pulledHigh: false,
    firstCut: false,
    warnedOverheat: false,
  };
  private events: GameEvent[] = [];
  private pending: PendingSpawn[] = [];
  private nextEnemyId = 1;
  private nextBladeId = 1;
  private actCutCount = 0;
  private wasInWind = false;
  private overheatLatch = false;
  private speedScale = 1;

  constructor(options: RunOptions) {
    this.world = options.world;
    this.mode = options.mode;
    this.player = this.createPlayer();
    this.setupAct();
  }

  private createPlayer(): PlayerState {
    const anchor = { x: this.world.width * 0.5, y: this.world.anchorY };
    return {
      x: anchor.x,
      y: Math.max(this.world.skyTop + 30, Math.min(anchor.y - 150, this.world.skyBottom - 20)),
      heading: -Math.PI / 2,
      speed: 210,
      tension: 0,
      lineHp: 100,
      maxLineHp: 100,
      alive: true,
      respawnTimer: 0,
      invuln: 0,
      surge: 0,
      inWind: false,
      anchor,
    };
  }

  has(id: UpgradeId): boolean {
    return this.upgrades.includes(id);
  }

  private bounds() {
    const w = this.world.width;
    return {
      left: 56,
      right: w - 56,
      top: this.world.skyTop,
      bottom: this.world.skyBottom,
    };
  }

  private actPalette(): number {
    if (this.mode === 'campaign') return this.actIndex;
    return this.wave === 1 ? 2 : (this.wave + 1) % 4;
  }

  getActInfo(): ActInfo {
    if (this.mode === 'campaign') {
      const base = CAMPAIGN_ACTS[this.actIndex] ?? CAMPAIGN_ACTS[0];
      return { ...base, palette: this.actIndex };
    }
    return {
      ...ENDLESS_INFO,
      title: `无尽风 · 第 ${this.wave} 阵`,
      palette: this.actPalette(),
    };
  }

  private endlessWaveSpecs(wave: number): SpawnSpec[] {
    const patterns: EnemyKind[][] = [
      ['swallow', 'crow'],
      ['crow', 'falcon'],
      ['centipede', 'swallow'],
      ['falcon', 'centipede'],
      ['crow', 'centipede', 'swallow'],
      ['falcon', 'crow', 'centipede'],
    ];
    const kinds = patterns[(wave - 1) % patterns.length];
    return kinds.map((kind, index) => {
      const def = ENEMY_DEFS[kind];
      const scale = 1 + 0.12 * (wave - 1);
      const hp = Math.max(40, Math.round((def.hp * scale) / 40) * 40);
      const anchorFrac = kinds.length === 1 ? 0.84 : index === 0 ? 0.84 : index === 1 ? 0.16 : 0.62;
      return {
        kind,
        hpOverride: hp,
        anchorFrac,
        spawnAt: 1.1 + index * 1.2,
      };
    });
  }

  private setupAct(): void {
    let laneIndex = this.actIndex;
    let spawns: SpawnSpec[];
    let speedScale = 1;
    if (this.mode === 'campaign') {
      spawns = CAMPAIGN_SPAWNS[Math.min(this.actIndex, CAMPAIGN_SPAWNS.length - 1)];
    } else {
      laneIndex = (this.wave + 1) % LANE_SETS.length;
      spawns = this.endlessWaveSpecs(this.wave);
      speedScale = 1 + Math.min(0.2, 0.025 * (this.wave - 1));
    }
    this.speedScale = speedScale;
    this.lanes = buildLanes(LANE_SETS[laneIndex % LANE_SETS.length], this.world);
    this.enemies = [];
    this.blades = [];
    this.vortex = { active: false, timer: 0, x: 0, y: 0 };
    this.pending = spawns.map((spec) => ({
      spec,
      waitForCut: spec.afterPrevCut !== undefined,
      timer: spec.spawnAt ?? spec.afterPrevCut ?? 0,
      spawned: false,
      cutIndex: 0,
    }));
    this.actTime = 0;
    this.actCutCount = 0;
    this.wasInWind = false;
    this.overheatLatch = false;
    this.clashPause = 0;
    this.resetPlayerPosition();
  }

  private resetPlayerPosition(): void {
    const p = this.player;
    p.x = p.anchor.x;
    p.y = clamp(p.anchor.y - 150, this.world.skyTop + 30, this.world.skyBottom - 20);
    p.heading = -Math.PI / 2;
    p.speed = 210;
    p.tension = 0;
    p.surge = 0;
    p.inWind = false;
    p.alive = true;
    p.respawnTimer = 0;
    p.invuln = 0;
  }

  startNextAct(): void {
    if (this.mode !== 'campaign') return;
    this.actIndex += 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.player.lineHp = Math.min(this.player.maxLineHp, this.player.lineHp + 40);
    this.setupAct();
    this.status = 'playing';
  }

  startNextWave(): void {
    if (this.mode !== 'endless') return;
    this.wave += 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.player.lineHp = Math.min(this.player.maxLineHp, this.player.lineHp + 40);
    this.setupAct();
    this.status = 'playing';
  }

  applyUpgrade(id: UpgradeId): void {
    if (!UPGRADES[id]) return;
    this.upgrades.push(id);
    const p = this.player;
    if (id === 'silk-heart') {
      p.maxLineHp += 20;
      p.lineHp = p.maxLineHp;
    } else if (id === 'twin-kite') {
      this.kitesLeft = Math.min(6, this.kitesLeft + 1);
    } else if (id === 'silk-patch') {
      p.lineHp = Math.min(p.maxLineHp, p.lineHp + 40);
    } else if (id === 'silk-max') {
      p.maxLineHp += 20;
      p.lineHp = Math.min(p.maxLineHp, p.lineHp + 20);
    }
  }

  private computeUpgradeChoices(seed: number): UpgradeId[] {
    const owned = new Set(this.upgrades);
    const choices: UpgradeId[] = [];
    const total = MAIN_UPGRADE_POOL.length;
    for (let i = 0; i < total && choices.length < 3; i += 1) {
      const id = MAIN_UPGRADE_POOL[(seed + i) % total];
      if (!owned.has(id)) choices.push(id);
    }
    const fillers: UpgradeId[] = ['silk-patch', 'silk-max'];
    let fillIndex = 0;
    while (choices.length < 3) {
      choices.push(fillers[fillIndex % fillers.length]);
      fillIndex += 1;
    }
    return choices;
  }

  private addEvent(event: GameEvent): void {
    this.events.push(event);
  }

  drainEvents(): GameEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  private tailTip(): Vec2 {
    const p = this.player;
    return {
      x: p.x - Math.cos(p.heading) * TAIL_EDGE_LEN,
      y: p.y - Math.sin(p.heading) * TAIL_EDGE_LEN,
    };
  }

  private laneAt(point: Vec2): WindLane | null {
    for (const lane of this.lanes) {
      if (distanceToPolyline(point, lane.points) <= lane.width * 0.5) return lane;
    }
    return null;
  }

  private spawnEnemy(pending: PendingSpawn): void {
    pending.spawned = true;
    const spec = pending.spec;
    const def = ENEMY_DEFS[spec.kind];
    const W = this.world.width;
    const b = this.bounds();
    const anchorX = clamp(spec.anchorFrac * W, 72, W - 72);
    const anchorY = this.world.anchorY;
    const side = anchorX >= W * 0.5 ? -1 : 1;
    const speedScale = this.speedScale;
    const scoreScale = this.mode === 'endless' ? 1 + 0.1 * (this.wave - 1) : 1;
    const weak = spec.weak === true;
    const maxHp = spec.hpOverride ?? ENEMY_DEFS[spec.kind].hp;
    const cruise = def.cruise * speedScale * (weak ? 0.9 : 1);
    const boss = spec.kind === 'windlord';
    const enemy: EnemyState = {
      id: this.nextEnemyId++,
      kind: spec.kind,
      name: def.name,
      x: clamp(anchorX + side * 96, b.left + 26, b.right - 26),
      y: lerp(this.world.skyTop, this.world.skyBottom, 0.57),
      heading: anchorX >= W * 0.5 ? Math.PI + 0.25 : -0.25,
      speed: cruise * 0.9,
      radius: def.radius,
      tension: 16,
      hp: maxHp,
      maxHp,
      anchor: { x: anchorX, y: anchorY },
      active: true,
      alive: true,
      state: 'patrol',
      stoking: true,
      rhythmTimer: def.stoke * 0.72,
      stokeDur: def.stoke,
      restDur: def.rest,
      tensionCap: def.maxTension * (weak ? 0.85 : 1),
      tensionUp: def.tensionUp * (weak ? 0.85 : 1),
      tensionDown: def.tensionDown,
      powerMul: def.powerMul * (weak ? 0.72 : 1),
      cruise,
      normCruise: cruise,
      turn: def.turn * (weak ? 0.85 : 1),
      baseScore: boss ? def.cutScore : Math.round(def.cutScore * scoreScale),
      stagger: 0,
      clash: 0,
      wasCrossed: false,
      clashPoint: null,
      tailOnly: false,
      cutTimer: 0,
      cutVx: 0,
      cutVy: 0,
      cutSpin: 0,
      cutRot: 0,
      flash: 0,
      labelTimer: 2.8,
      weak,
      speedMul: speedScale,
      diveTimer: 0,
      exhaustTimer: 0,
      diveCooldown: spec.kind === 'falcon' ? 3.2 : 0,
      phase: 0,
      volleyTimer: 0,
      bladeSide: 1,
      vortexTimer: 0,
      anchorFrac: spec.anchorFrac,
    };
    if (boss) {
      const phase = BOSS_PHASES[0];
      enemy.stokeDur = phase.stoke;
      enemy.restDur = phase.rest;
      enemy.tensionCap = phase.maxTension;
      enemy.tensionUp = phase.tensionUp;
      enemy.powerMul = phase.powerMul;
      enemy.cruise = phase.cruise * speedScale;
      enemy.normCruise = enemy.cruise;
      enemy.turn = phase.turn;
      enemy.volleyTimer = 3.2;
      enemy.vortexTimer = 6.5;
    }
    this.enemies.push(enemy);
    this.addEvent({
      type: 'enemy-enter',
      enemyId: enemy.id,
      kind: enemy.kind,
      x: enemy.x,
      y: enemy.y,
      name: enemy.name,
      boss,
    });
  }

  step(dtRaw: number, input: InputState): void {
    const dt = clamp(dtRaw, 0, 0.05);
    if (dt <= 0) return;
    this.time += dt;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.clashPause > 0) this.clashPause = Math.max(0, this.clashPause - dt);

    if (this.status === 'playing') {
      this.actTime += dt;
      this.updatePlayer(dt, input);
      if (this.status === 'playing') {
        this.updateSpawns(dt);
        this.updateEnemies(dt);
        this.updateBossAttacks(dt);
        this.updateBlades(dt);
        this.updateClashes(dt);
        this.updateVortex(dt);
        this.checkActProgress();
      }
    } else {
      this.player.tension = Math.max(0, this.player.tension - 20 * dt);
      this.updateCoast(dt);
    }
    this.updateDebris(dt);
  }

  private updatePlayer(dt: number, input: InputState): void {
    const p = this.player;
    if (!p.alive) {
      if (p.respawnTimer > 0) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) this.respawnPlayer();
      }
      return;
    }
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    const steer = clamp(input.steer, -1, 1);
    const reel = clamp(input.reel, -1, 1);
    const turnRate = PLAYER_TURN * (1 + 0.06 * (p.tension / 100));
    p.heading = wrapAngle(p.heading + steer * turnRate * dt);

    const up = TENSION_UP * (this.has('quick-reel') ? 1.25 : 1);
    if (reel > 0) p.tension += up * dt * reel;
    else if (reel < 0) p.tension += TENSION_DOWN_SLACK * dt * reel;
    else p.tension -= TENSION_DOWN * dt;
    p.tension = clamp(p.tension, 0, 100);

    if (p.tension > STRAIN_START) {
      const strainMul = this.has('quick-reel') ? 0.75 : 1;
      const strain = STRAIN_DPS * ((p.tension - STRAIN_START) / (100 - STRAIN_START)) * strainMul;
      const burn = p.tension >= 99.99 ? OVERHEAT_DPS * strainMul : 0;
      p.lineHp -= (strain + burn) * dt;
    }
    if (p.tension >= 100) {
      p.tension = 100;
      this.tutorial.warnedOverheat = true;
      if (!this.overheatLatch) {
        this.overheatLatch = true;
        this.addEvent({ type: 'overheat' });
      }
    } else if (p.tension < 92) {
      this.overheatLatch = false;
    }
    if (p.lineHp <= 0) {
      p.lineHp = 0;
      this.cutPlayer();
      return;
    }
    if (p.tension >= 60) this.tutorial.pulledHigh = true;

    const inWind = this.laneAt(p) !== null;
    const windMult = this.has('wind-rider') ? 1.45 : 1.3;
    if (inWind) {
      p.surge = Math.max(p.surge, this.has('wind-rider') ? 1.55 : 0.85);
      if (!this.wasInWind) {
        this.addEvent({ type: 'lane-enter', x: p.x, y: p.y });
        this.tutorial.laneEntered = true;
      }
    } else if (p.surge > 0) {
      p.surge = Math.max(0, p.surge - dt);
    }
    p.inWind = inWind;
    this.wasInWind = inWind;

    const windBoost = inWind || p.surge > 0 ? windMult : 1;
    const targetSpeed = PLAYER_CRUISE * (1 + 0.3 * (p.tension / 100)) * windBoost;
    p.speed = approach(p.speed, targetSpeed, (targetSpeed > p.speed ? 300 : 220) * dt);

    p.x += Math.cos(p.heading) * p.speed * dt;
    p.y += Math.sin(p.heading) * p.speed * dt;
    this.clampKiteToBounds(p, dt);
  }

  private clampKiteToBounds(kite: { x: number; y: number; heading: number }, dt?: number): void {
    const b = this.bounds();
    let hit = false;
    if (kite.x < b.left) {
      kite.x = b.left;
      hit = true;
    } else if (kite.x > b.right) {
      kite.x = b.right;
      hit = true;
    }
    if (kite.y < b.top) {
      kite.y = b.top;
      hit = true;
    } else if (kite.y > b.bottom) {
      kite.y = b.bottom;
      hit = true;
    }
    if (hit && dt !== undefined) {
      const cx = this.world.width * 0.5;
      const cy = (b.top + b.bottom) * 0.5;
      const toward = Math.atan2(cy - kite.y, cx - kite.x);
      kite.heading = turnToward(kite.heading, toward, 3.1 * dt);
    }
  }

  private respawnPlayer(): void {
    const p = this.player;
    p.alive = true;
    p.x = p.anchor.x;
    p.y = clamp(p.anchor.y - 150, this.world.skyTop + 30, this.world.skyBottom - 20);
    p.heading = -Math.PI / 2;
    p.speed = 220;
    p.tension = 0;
    p.surge = 0;
    p.inWind = false;
    p.lineHp = p.maxLineHp;
    p.invuln = 1.8;
    p.respawnTimer = 0;
    for (const e of this.enemies) {
      e.clash = 0;
      e.wasCrossed = false;
      e.stagger = Math.max(e.stagger, 0.4);
    }
    this.clashPause = 0.2;
    this.addEvent({ type: 'respawn', x: p.x, y: p.y });
  }

  private cutPlayer(): void {
    const p = this.player;
    if (!p.alive) return;
    p.alive = false;
    p.lineHp = 0;
    this.kitesLeft = Math.max(0, this.kitesLeft - 1);
    this.combo = 0;
    this.comboTimer = 0;
    for (const e of this.enemies) {
      e.clash = 0;
      e.wasCrossed = false;
    }
    this.addEvent({ type: 'player-cut', x: p.x, y: p.y, kitesLeft: this.kitesLeft });
    if (this.kitesLeft <= 0) {
      p.respawnTimer = 0;
      this.status = 'defeated';
      this.addEvent({ type: 'defeat' });
    } else {
      p.respawnTimer = 1.25;
    }
  }

  private updateSpawns(dt: number): void {
    for (const pending of this.pending) {
      if (pending.spawned) continue;
      if (pending.waitForCut) {
        if (this.actCutCount >= 1) {
          pending.timer -= dt;
          if (pending.timer <= 0) this.spawnEnemy(pending);
        }
      } else {
        if (this.actTime >= pending.timer) this.spawnEnemy(pending);
      }
    }
  }

  private playerLine(): { a: Vec2; b: Vec2 } {
    return { a: this.player.anchor, b: { x: this.player.x, y: this.player.y } };
  }

  private crossTarget(anchor: Vec2, kite: Vec2, from: Vec2, preferredAlong: number): Vec2 {
    const b = this.bounds();
    const lx = kite.x - anchor.x;
    const ly = kite.y - anchor.y;
    const len = Math.hypot(lx, ly) || 1;
    const nx = -ly / len;
    const ny = lx / len;
    const alongs = [preferredAlong, 0.42, 0.68, 0.26, 0.8];
    let fallback: Vec2 = { x: anchor.x + lx * preferredAlong, y: anchor.y + ly * preferredAlong };
    for (const along of alongs) {
      const px = anchor.x + lx * along;
      const py = anchor.y + ly * along;
      const side = Math.sign((from.x - px) * nx + (from.y - py) * ny) || 1;
      const tx = px - nx * side * 175;
      const ty = py - ny * side * 175;
      if (tx > b.left + 50 && tx < b.right - 50 && ty > b.top + 45 && ty < b.bottom - 25) {
        return { x: tx, y: ty };
      }
      fallback = {
        x: clamp(tx, b.left + 30, b.right - 30),
        y: clamp(ty, b.top + 30, b.bottom - 10),
      };
    }
    return fallback;
  }

  private evadeTarget(enemy: EnemyState, anchor: Vec2, kite: Vec2): Vec2 {
    const b = this.bounds();
    const lx = kite.x - anchor.x;
    const ly = kite.y - anchor.y;
    const len = Math.hypot(lx, ly) || 1;
    const nx = -ly / len;
    const ny = lx / len;
    const side = Math.sign((enemy.x - anchor.x) * nx + (enemy.y - anchor.y) * ny) || 1;
    const dx = enemy.x - kite.x;
    const dy = enemy.y - kite.y;
    const dl = Math.hypot(dx, dy) || 1;
    let tx = anchor.x + lx * 0.42 + nx * side * 250 + Math.cos(this.time * 0.85 + enemy.id * 1.7) * 70 + (dx / dl) * 85;
    let ty = anchor.y + ly * 0.42 + ny * side * 250 + Math.sin(this.time * 0.8 + enemy.id * 2.1) * 60 + (dy / dl) * 70;
    tx = clamp(tx, b.left + 70, b.right - 70);
    ty = clamp(ty, b.top + 80, b.bottom - 45);
    return { x: tx, y: ty };
  }

  private patrolTarget(enemy: EnemyState, anchor: Vec2, kite: Vec2): Vec2 {
    const b = this.bounds();
    const lx = kite.x - anchor.x;
    const ly = kite.y - anchor.y;
    const len = Math.hypot(lx, ly) || 1;
    const nx = -ly / len;
    const ny = lx / len;
    const side = Math.sign((enemy.x - anchor.x) * nx + (enemy.y - anchor.y) * ny) || 1;
    const wobble = Math.sin(this.time * 0.7 + enemy.id * 1.3);
    const wobble2 = Math.cos(this.time * 0.55 + enemy.id * 2.3);
    let tx = anchor.x + lx * 0.5 + nx * side * 185 + wobble * 150;
    let ty = anchor.y + ly * 0.5 + ny * side * 185 + wobble2 * 95;
    tx = clamp(tx, b.left + 70, b.right - 70);
    ty = clamp(ty, b.top + 80, b.bottom - 55);
    return { x: tx, y: ty };
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    const line = this.playerLine();
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.flash > 0) e.flash = Math.max(0, e.flash - dt);
      if (e.labelTimer > 0) e.labelTimer = Math.max(0, e.labelTimer - dt);
      if (e.stagger > 0) e.stagger = Math.max(0, e.stagger - dt);
      if (e.kind === 'windlord') this.updateBossPhase(e);

      const isFalcon = e.kind === 'falcon';
      let state: EnemyAiState = 'patrol';
      let speedMul = 0.88;
      let target: Vec2;

      if (isFalcon && e.diveTimer > 0) {
        e.diveTimer -= dt;
        e.tension = Math.min(96, e.tension + 55 * dt);
        state = 'diving';
        speedMul = 1.38;
        target = this.crossTarget(line.a, line.b, e, 0.78);
        if (e.diveTimer <= 0) {
          e.diveTimer = 0;
          e.exhaustTimer = 1.8;
          e.stoking = false;
          this.addEvent({ type: 'falcon-exhaust', enemyId: e.id, x: e.x, y: e.y });
        }
      } else if (isFalcon && e.exhaustTimer > 0) {
        e.exhaustTimer -= dt;
        e.tension = Math.max(0, e.tension - 85 * dt);
        state = 'exhaust';
        speedMul = 0.68;
        target = this.evadeTarget(e, line.a, line.b);
        if (e.exhaustTimer <= 0) {
          e.exhaustTimer = 0;
          e.stoking = true;
          e.rhythmTimer = e.stokeDur;
          e.diveCooldown = 6.4;
        }
      } else {
        e.rhythmTimer -= dt;
        if (e.stoking) {
          e.tension = Math.min(e.tensionCap, e.tension + e.tensionUp * dt);
          if (e.tension >= e.tensionCap - 0.001) {
            e.stoking = false;
            e.rhythmTimer = e.restDur;
          }
        } else {
          e.tension = Math.max(0, e.tension - e.tensionDown * dt);
          if (e.rhythmTimer <= 0) {
            e.stoking = true;
            e.rhythmTimer = e.stokeDur;
          }
        }
        if (isFalcon && e.diveCooldown > 0) e.diveCooldown = Math.max(0, e.diveCooldown - dt);
        if (
          isFalcon &&
          e.stoking &&
          e.tension >= 42 &&
          e.diveCooldown <= 0 &&
          p.alive &&
          p.invuln <= 0.3
        ) {
          e.diveTimer = 1.85;
          e.diveCooldown = 6.4;
          e.stoking = false;
          state = 'diving';
          speedMul = 1.38;
          target = this.crossTarget(line.a, line.b, e, 0.78);
          this.addEvent({ type: 'falcon-dive', enemyId: e.id, x: e.x, y: e.y });
        } else if (e.stagger > 0) {
          state = 'stagger';
          speedMul = 1.04;
          target = this.evadeTarget(e, line.a, line.b);
        } else if (
          p.alive &&
          e.stoking &&
          e.tension >= (e.weak ? 30 : e.kind === 'centipede' ? 58 : e.kind === 'windlord' ? 52 : 44) &&
          !(e.clash > 0.45 && e.tension < 72)
        ) {
          state = 'hunt';
          speedMul = 1.0;
          const along = 0.42 + ((e.id * 0.17) % 0.32);
          target = this.crossTarget(line.a, line.b, e, along);
        } else if ((e.clash > 0.45 && e.tension < 72) || e.tension < 40) {
          state = 'evade';
          speedMul = 1.12;
          target = this.evadeTarget(e, line.a, line.b);
        } else {
          state = 'patrol';
          speedMul = 0.9;
          target = this.patrolTarget(e, line.a, line.b);
        }
      }

      e.state = state;
      const desired = Math.atan2(target.y - e.y, target.x - e.x);
      e.heading = turnToward(e.heading, desired, e.turn * dt);
      const targetSpeed = e.cruise * (1 + 0.3 * (e.tension / 100)) * speedMul;
      e.speed = approach(e.speed, targetSpeed, 300 * dt);
      e.x += Math.cos(e.heading) * e.speed * dt;
      e.y += Math.sin(e.heading) * e.speed * dt;
      this.clampKiteToBounds(e, dt);
    }
  }

  private updateBossPhase(e: EnemyState): void {
    const newPhase = e.hp > 240 ? 0 : e.hp > 120 ? 1 : 2;
    if (newPhase === e.phase) return;
    e.phase = newPhase;
    const cfg = BOSS_PHASES[newPhase];
    e.stokeDur = cfg.stoke;
    e.restDur = cfg.rest;
    e.tensionCap = cfg.maxTension;
    e.tensionUp = cfg.tensionUp;
    e.powerMul = cfg.powerMul;
    e.cruise = cfg.cruise * e.speedMul;
    e.normCruise = e.cruise;
    e.turn = cfg.turn;
    e.stoking = false;
    e.rhythmTimer = 1.7;
    e.tension = Math.min(e.tension, 45);
    e.stagger = Math.max(e.stagger, 0.5);
    e.clash = 0;
    e.wasCrossed = false;
    e.volleyTimer = 2.6;
    e.vortexTimer = 4.2;
    this.blades = [];
    this.vortex.active = false;
    this.addEvent({ type: 'boss-phase', phase: newPhase, x: e.x, y: e.y });
  }

  private updateBossAttacks(dt: number): void {
    const boss = this.enemies.find((e) => e.kind === 'windlord' && e.alive);
    if (!boss) return;
    const cfg = BOSS_PHASES[boss.phase];
    const b = this.bounds();
    if (cfg.volleyEvery !== null) {
      boss.volleyTimer -= dt;
      if (boss.volleyTimer <= 0) {
        boss.volleyTimer = cfg.volleyEvery;
        boss.bladeSide = -boss.bladeSide;
        const count = boss.phase === 2 ? 2 : 1;
        for (let i = 0; i < count; i += 1) {
          const offset = i === 0 ? 0 : boss.bladeSide > 0 ? 150 : -150;
          const y = clamp(this.player.y + offset, b.top + 34, b.bottom - 24);
          const side = i === 0 ? boss.bladeSide : -boss.bladeSide;
          this.blades.push({
            id: this.nextBladeId++,
            side,
            y,
            x: side > 0 ? b.left - 40 : b.right + 40,
            warn: BLADE_WARN,
            warnMax: BLADE_WARN,
            active: false,
          });
          this.addEvent({ type: 'blade-warn', side, y });
        }
      }
    }
    if (cfg.vortexEvery !== null) {
      boss.vortexTimer -= dt;
      if (boss.vortexTimer <= 0 && !this.vortex.active) {
        boss.vortexTimer = cfg.vortexEvery;
        this.vortex.active = true;
        this.vortex.timer = 3.2;
        this.vortex.x = this.world.width * 0.5;
        this.vortex.y = lerp(this.world.skyTop, this.world.skyBottom, 0.36);
        this.addEvent({ type: 'vortex-start', x: this.vortex.x, y: this.vortex.y });
      }
    }
  }

  private updateBlades(dt: number): void {
    const p = this.player;
    const b = this.bounds();
    for (let i = this.blades.length - 1; i >= 0; i -= 1) {
      const blade = this.blades[i];
      if (!blade.active) {
        blade.warn -= dt;
        if (blade.warn <= 0) {
          blade.warn = 0;
          blade.active = true;
          blade.x = blade.side > 0 ? b.left - 40 : b.right + 40;
          this.addEvent({ type: 'blade-fire', side: blade.side, y: blade.y });
        }
        continue;
      }
      blade.x += blade.side * BLADE_SPEED * dt;
      if (blade.x < b.left - 90 || blade.x > b.right + 90) {
        this.blades.splice(i, 1);
        continue;
      }
      if (p.alive && p.invuln <= 0 && Math.hypot(p.x - blade.x, p.y - blade.y) < BLADE_RADIUS + 16) {
        p.lineHp -= 12;
        p.invuln = 0.85;
        p.tension = Math.min(100, p.tension + 16);
        p.x = clamp(p.x + blade.side * 58, b.left, b.right);
        this.blades.splice(i, 1);
        this.addEvent({ type: 'blade-hit', x: p.x, y: p.y });
        if (p.lineHp <= 0) {
          p.lineHp = 0;
          this.cutPlayer();
          return;
        }
      }
    }
  }

  private updateVortex(dt: number): void {
    if (!this.vortex.active) return;
    this.vortex.timer -= dt;
    const p = this.player;
    if (p.alive) {
      const dx = this.vortex.x - p.x;
      const dy = this.vortex.y - p.y;
      const len = Math.hypot(dx, dy);
      if (len > 2) {
        p.x += (dx / len) * VORTEX_PULL * dt;
        p.y += (dy / len) * VORTEX_PULL * dt;
        this.clampKiteToBounds(p);
      }
    }
    if (this.vortex.timer <= 0) {
      this.vortex.active = false;
      this.addEvent({ type: 'vortex-end' });
    }
  }

  private playerPower(e: EnemyState, tailOnly: boolean): number {
    const p = this.player;
    const base = kitePower(p.tension, p.speed, PLAYER_CRUISE, 1);
    let mul = 1;
    if (this.has('keen-edge')) mul *= 1.1;
    if (this.has('insight') && (e.tension < 38 || !e.stoking)) mul *= 1.3;
    if (tailOnly) mul *= 0.6;
    return base * mul;
  }

  private enemyPower(e: EnemyState): number {
    const base = kitePower(e.tension, e.speed, e.normCruise, 1);
    const diveMul = e.kind === 'falcon' && e.diveTimer > 0 ? 1.22 : 1;
    return base * e.powerMul * diveMul;
  }

  private updateClashes(dt: number): void {
    const p = this.player;
    if (!p.alive) {
      for (const e of this.enemies) {
        e.clash = approach(e.clash, 0, 2 * dt);
        if (e.wasCrossed) {
          e.wasCrossed = false;
          this.addEvent({ type: 'clash-end', enemyId: e.id });
        }
      }
      return;
    }
    const A = p.anchor;
    const K: Vec2 = { x: p.x, y: p.y };
    const tip = this.tailTip();
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (this.clashPause > 0) {
        e.clash = approach(e.clash, 0, 2 * dt);
        continue;
      }
      const EA = e.anchor;
      const EK: Vec2 = { x: e.x, y: e.y };
      let hit = segmentIntersection(A, K, EA, EK);
      let tailOnly = false;
      if (!hit && this.has('tail-edge')) {
        const th = segmentIntersection(K, tip, EA, EK);
        if (th) {
          hit = th;
          tailOnly = true;
        }
      }
      if (!hit) {
        e.clash = approach(e.clash, 0, 2.2 * dt);
        if (e.wasCrossed) {
          e.wasCrossed = false;
          this.addEvent({ type: 'clash-end', enemyId: e.id });
        }
        continue;
      }
      if (!e.wasCrossed) {
        e.wasCrossed = true;
        this.addEvent({ type: 'clash-start', enemyId: e.id, x: hit.x, y: hit.y });
      }
      e.clashPoint = { x: hit.x, y: hit.y };
      e.tailOnly = tailOnly;
      const pp = this.playerPower(e, tailOnly);
      const ep = this.enemyPower(e);
      const rate = GAUGE_RATE * (this.has('keen-edge') ? 1.15 : 1);
      e.clash = clamp(e.clash + (pp - ep) * rate * dt, -1, 1);
      if (e.clash >= 1) {
        this.resolveClash(e, 1, hit);
        if (this.status !== 'playing') return;
      } else if (e.clash <= -1) {
        this.resolveClash(e, -1, hit);
        if (this.status !== 'playing') return;
      }
    }
  }

  private resolveClash(e: EnemyState, dir: number, hit: Vec2): void {
    e.clash = 0;
    e.wasCrossed = false;
    e.clashPoint = null;
    this.clashPause = CLASH_PAUSE;
    if (dir > 0) {
      e.hp = Math.max(0, e.hp - 40);
      e.flash = 0.28;
      e.stagger = Math.max(e.stagger, 0.62);
      if (e.hp <= 0) {
        this.cutEnemy(e, hit);
      } else {
        this.score += 20;
        this.addEvent({
          type: 'clash-break-win',
          enemyId: e.id,
          x: hit.x,
          y: hit.y,
          enemyHp: e.hp,
        });
      }
      return;
    }
    const shielded = this.player.invuln > 0;
    if (shielded) {
      e.stagger = Math.max(e.stagger, 0.35);
      this.addEvent({
        type: 'clash-break-lose',
        enemyId: e.id,
        x: hit.x,
        y: hit.y,
        enemyHp: e.hp,
        shielded: true,
      });
      return;
    }
    this.player.lineHp -= 40;
    e.stagger = Math.max(e.stagger, 0.25);
    this.addEvent({
      type: 'clash-break-lose',
      enemyId: e.id,
      x: hit.x,
      y: hit.y,
      enemyHp: e.hp,
      shielded: false,
    });
    if (this.player.lineHp <= 0) {
      this.player.lineHp = 0;
      this.cutPlayer();
    }
  }

  private cutEnemy(e: EnemyState, hit: Vec2 | null): void {
    e.alive = false;
    e.hp = 0;
    e.state = 'dead';
    e.cutTimer = 2.4;
    e.cutRot = e.heading;
    const spinDir = e.id % 2 === 0 ? 1 : -1;
    e.cutVx = Math.cos(e.heading + spinDir * 0.8) * 165;
    e.cutVy = Math.sin(e.heading + spinDir * 0.8) * 165 - 70;
    e.cutSpin = spinDir * 3.1;
    e.clash = 0;
    e.wasCrossed = false;
    e.clashPoint = null;

    if (this.comboTimer > 0) this.combo = Math.min(this.combo + 1, 9);
    else this.combo = 1;
    this.comboTimer = 7;
    const gained = e.baseScore * this.combo;
    this.score += gained;
    this.actCutCount += 1;
    this.tutorial.firstCut = true;

    let heal = 0;
    if (this.has('red-thread')) {
      heal = 20 + (this.combo >= 2 ? 15 : 0);
      this.player.lineHp = Math.min(this.player.maxLineHp, this.player.lineHp + heal);
    }

    if (e.kind === 'windlord') {
      this.blades = [];
      if (this.vortex.active) {
        this.vortex.active = false;
        this.addEvent({ type: 'vortex-end' });
      }
    }

    this.addEvent({
      type: 'enemy-cut',
      enemyId: e.id,
      kind: e.kind,
      x: e.x,
      y: e.y,
      score: gained,
      combo: this.combo,
      hitX: hit?.x ?? e.x,
      hitY: hit?.y ?? e.y,
      heal,
    });
  }

  private updateDebris(dt: number): void {
    for (const e of this.enemies) {
      if (e.alive) continue;
      if (e.cutTimer > 0) {
        e.cutTimer -= dt;
        e.x += e.cutVx * dt;
        e.y += e.cutVy * dt;
        e.cutVy += 60 * dt;
        e.cutRot += e.cutSpin * dt;
        e.cutVx *= 1 - 0.35 * dt;
        e.cutVy *= 1 - 0.35 * dt;
      }
    }
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const e = this.enemies[i];
      if (!e.alive && e.cutTimer <= 0 && this.status === 'playing') {
        this.enemies.splice(i, 1);
      }
    }
  }

  private updateCoast(dt: number): void {
    const p = this.player;
    if (p.alive) {
      p.x += Math.cos(p.heading) * p.speed * dt;
      p.y += Math.sin(p.heading) * p.speed * dt;
      this.clampKiteToBounds(p);
    }
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.x += Math.cos(e.heading) * e.speed * dt;
      e.y += Math.sin(e.heading) * e.speed * dt;
      this.clampKiteToBounds(e);
      if (e.flash > 0) e.flash = Math.max(0, e.flash - dt);
    }
  }

  private checkActProgress(): void {
    if (this.status !== 'playing') return;
    const anyPending = this.pending.some((p) => !p.spawned);
    const anyAlive = this.enemies.some((e) => e.alive);
    if (anyPending || anyAlive) return;
    // 确保本折确实发生过战斗（防止空波次直接结算）
    if (this.actCutCount <= 0) return;
    this.addEvent({ type: 'act-clear' });
    if (this.mode === 'campaign' && this.actIndex >= CAMPAIGN_ACTS.length - 1) {
      const bonus = this.kitesLeft * 150;
      this.score += bonus;
      this.status = 'victory';
      this.addEvent({ type: 'victory', bonus });
      return;
    }
    this.status = 'cleared';
    const seed = this.mode === 'campaign' ? (this.actIndex + 1) * 3 : this.wave * 2 + 1;
    this.upgradeChoices = this.computeUpgradeChoices(seed);
  }

  getSnapshot(): GameSnapshot {
    const info = this.getActInfo();
    const p = this.player;
    const clashes: ClashView[] = [];
    for (const e of this.enemies) {
      if (e.alive && e.wasCrossed && e.clashPoint && e.active) {
        clashes.push({
          enemyId: e.id,
          x: e.clashPoint.x,
          y: e.clashPoint.y,
          gauge: e.clash,
          tailOnly: e.tailOnly,
          playerPower: this.playerPower(e, e.tailOnly),
          enemyPower: this.enemyPower(e),
        });
      }
    }
    return {
      world: this.world,
      mode: this.mode,
      status: this.status,
      actIndex: this.actIndex,
      wave: this.wave,
      actTitle: info.title,
      actSubtitle: info.subtitle,
      actRivals: info.rivals,
      palette: info.palette,
      time: this.time,
      actTime: this.actTime,
      score: this.score,
      combo: this.combo,
      comboTimer: this.comboTimer,
      kitesLeft: this.kitesLeft,
      upgrades: [...this.upgrades],
      lanes: this.lanes,
      player: { ...p, anchor: p.anchor },
      tailTip: this.tailTip(),
      enemies: this.enemies.map((e) => ({
        ...e,
        anchor: e.anchor,
        clashPoint: e.clashPoint ? { ...e.clashPoint } : null,
      })),
      blades: this.blades.map((bl) => ({ ...bl })),
      vortex: this.vortex.active ? { x: this.vortex.x, y: this.vortex.y, timer: this.vortex.timer } : null,
      clashes,
      tutorial: { ...this.tutorial },
      showEnemyIntel: this.has('insight'),
      upgradeChoices: [...this.upgradeChoices],
      remainingEnemies: this.enemies.filter((e) => e.alive && e.active).length,
      pendingEnemies: this.pending.filter((p2) => !p2.spawned).length,
    };
  }

  /** 供试玩脚本读取的只读摘要（不含修改入口） */
  getReadout(): Record<string, unknown> {
    const snap = this.getSnapshot();
    return {
      world: {
        width: snap.world.width,
        height: snap.world.height,
        skyTop: snap.world.skyTop,
        skyBottom: snap.world.skyBottom,
        anchorY: snap.world.anchorY,
      },
      time: snap.time,
      mode: snap.mode,
      status: snap.status,
      actIndex: snap.actIndex,
      actTitle: snap.actTitle,
      wave: snap.wave,
      score: snap.score,
      combo: snap.combo,
      kitesLeft: snap.kitesLeft,
      upgrades: snap.upgrades,
      tutorial: snap.tutorial,
      upgradeChoices: snap.upgradeChoices,
      remainingEnemies: snap.remainingEnemies,
      pendingEnemies: snap.pendingEnemies,
      vortex: snap.vortex,
      blades: snap.blades,
      player: {
        x: snap.player.x,
        y: snap.player.y,
        heading: snap.player.heading,
        speed: snap.player.speed,
        tension: snap.player.tension,
        lineHp: snap.player.lineHp,
        maxLineHp: snap.player.maxLineHp,
        alive: snap.player.alive,
        invuln: snap.player.invuln,
        inWind: snap.player.inWind,
        anchor: snap.player.anchor,
        tailTip: snap.tailTip,
      },
      enemies: snap.enemies
        .filter((e) => e.alive && e.active)
        .map((e) => ({
          id: e.id,
          kind: e.kind,
          x: e.x,
          y: e.y,
          heading: e.heading,
          tension: e.tension,
          hp: e.hp,
          maxHp: e.maxHp,
          state: e.state,
          stoking: e.stoking,
          anchor: e.anchor,
          clash: e.clash,
          wasCrossed: e.wasCrossed,
          phase: e.phase,
          stagger: e.stagger,
        })),
      clashes: snap.clashes,
    };
  }
}
