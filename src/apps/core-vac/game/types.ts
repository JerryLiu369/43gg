export type Difficulty = 'rookie' | 'regular' | 'brutal';

export const DIFFICULTIES: Record<
  Difficulty,
  { name: string; blurb: string; enemyHp: number; damage: number; enemyCount: number; gold: number }
> = {
  rookie: { name: '实习期', blurb: '伤害减半，适合第一次下井', enemyHp: 0.75, damage: 0.55, enemyCount: 0.75, gold: 1 },
  regular: { name: '正式工', blurb: '标准的一天班', enemyHp: 1, damage: 1, enemyCount: 1, gold: 1 },
  brutal: { name: '末位淘汰', blurb: '怪更多更硬，奖金上浮三成', enemyHp: 1.35, damage: 1.45, enemyCount: 1.3, gold: 1.3 },
};

/** One tick of player intent. The engine never touches the DOM; views translate devices into this. */
export interface InputFrame {
  moveX: number;
  jet: boolean;
  aimX: number;
  aimY: number;
  suck: boolean;
  spray: boolean;
  spark: boolean;
  /** Tank to select, or -1. */
  slot: number;
  /** -1, 0 or 1: step through tanks. */
  cycle: number;
}

export function idleInput(): InputFrame {
  return { moveX: 0, jet: false, aimX: 1, aimY: 0, suck: false, spray: false, spark: false, slot: -1, cycle: 0 };
}

export interface Tank {
  mat: number;
  amount: number;
}

export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  onGround: boolean;
}

export interface Player extends Body {
  hp: number;
  fuel: number;
  aimX: number;
  aimY: number;
  facing: 1 | -1;
  /** Invulnerability ticks after a hit. */
  inv: number;
  burn: number;
  sparkCd: number;
  hurt: number;
  sucking: boolean;
  spraying: boolean;
  jetting: boolean;
  buried: boolean;
  swimming: boolean;
  walk: number;
}

export type EnemyKind = 'slime' | 'bat' | 'beetle' | 'shroom' | 'toad' | 'imp' | 'slug' | 'wisp' | 'dummy';

export type DamageSource = 'impact' | 'fire' | 'lava' | 'acid' | 'blast' | 'bury' | 'quench' | 'shatter' | 'spark';

export interface Enemy extends Body {
  id: number;
  kind: EnemyKind;
  hp: number;
  maxHp: number;
  oil: number;
  burn: number;
  wet: number;
  chill: number;
  frozen: number;
  powder: number;
  flash: number;
  facing: 1 | -1;
  t: number;
  cd: number;
  aggro: boolean;
  dead: boolean;
  /** Damage not yet shown as a floating number. */
  unshown: number;
  cause: DamageSource;
  /** Ticks of "about to attack" wind-up, drawn by the renderer. */
  windup: number;
}

export interface Pickup {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: 'gold' | 'can';
  value: number;
  age: number;
}

export interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

export interface Bomb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fuse: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RunStats {
  kills: number;
  combos: number;
  goldEarned: number;
  sucked: number;
  ticks: number;
}

export interface RunState {
  seed: number;
  difficulty: Difficulty;
  /** 0-based floor about to be played. */
  floor: number;
  hp: number;
  gold: number;
  upgrades: Record<string, number>;
  tanks: Tank[];
  active: number;
  stats: RunStats;
}

export type GameEvent =
  | { t: 'text'; x: number; y: number; s: string; c: string; big?: boolean }
  | { t: 'boom'; x: number; y: number; r: number }
  | { t: 'kill'; x: number; y: number; kind: EnemyKind }
  | { t: 'hit' }
  | { t: 'hurt'; amount: number }
  | { t: 'coin' }
  | { t: 'heal' }
  | { t: 'full' }
  | { t: 'spark' }
  | { t: 'jump' }
  | { t: 'bomb' }
  | { t: 'spit' }
  | { t: 'sizzle'; strength: number }
  | { t: 'shake'; k: number }
  | { t: 'discover'; id: string; x: number; y: number }
  | { t: 'exit' }
  | { t: 'power' }
  | { t: 'supply'; x: number; m: number }
  | { t: 'dead' }
  | { t: 'boss'; s: 'roar' | 'charge' | 'vomit' | 'inhale' | 'stun' | 'gutboom' | 'phase' | 'die' }
  | { t: 'victory' };

export type GameStatus = 'playing' | 'exiting' | 'cleared' | 'dying' | 'dead' | 'victory';
