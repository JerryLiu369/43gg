export type Difficulty = 'casual' | 'standard' | 'master';

export type EnemyKind =
  | 'dummy'
  | 'imp'
  | 'lantern'
  | 'shield'
  | 'archer'
  | 'brute'
  | 'lion'
  | 'hound';

export type EnemyState =
  | 'spawn'
  | 'move'
  | 'windup'
  | 'act'
  | 'recover'
  | 'fuse'
  | 'stunned'
  | 'leap'
  | 'roar'
  | 'dying';

export type BossAttack = 'none' | 'charge' | 'stomp' | 'pounce' | 'bite' | 'spit' | 'rush' | 'summon';

export type StarMode = 'drag' | 'whirl' | 'flung' | 'recall' | 'slam';

export type RunPhase = 'banner' | 'fight' | 'clear' | 'boon' | 'victory' | 'defeat';

export type BoonId =
  | 'twin'
  | 'long'
  | 'heavy'
  | 'tail'
  | 'tide'
  | 'binding'
  | 'shard'
  | 'return'
  | 'nova'
  | 'stride'
  | 'aegis'
  | 'moondew'
  | 'mars'
  | 'thunder';

export interface InputFrame {
  /** Movement intent, each axis in -1..1 */
  moveX: number;
  moveY: number;
  /** Aim point in world coordinates */
  aimX: number;
  aimY: number;
  whirlHeld: boolean;
  whirlPress: boolean;
  dashPress: boolean;
  ultPress: boolean;
}

export interface Hero {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  shield: number;
  invuln: number;
  dashT: number;
  dashCd: number;
  dashX: number;
  dashY: number;
  energy: number;
  facing: 1 | -1;
  walk: number;
  throwAnim: number;
  catchAnim: number;
  hurtAnim: number;
}

export interface Star {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  mode: StarMode;
  t: number;
  heat: number;
  throwHeat: number;
  perfect: boolean;
  theta: number;
  orbit: number;
  spin: 1 | -1;
  /** Time left before a buffered release is forced out; -1 when not pending */
  pending: number;
  /** Catch window bookkeeping for the current recall */
  catchTried: boolean;
  catchArmed: number;
  slamFromX: number;
  slamFromY: number;
  slamX: number;
  slamY: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  /** Knockback velocity, decays over time and lets the body bowl into others */
  kx: number;
  ky: number;
  hp: number;
  maxHp: number;
  r: number;
  mass: number;
  state: EnemyState;
  t: number;
  dur: number;
  face: number;
  aimX: number;
  aimY: number;
  fromX: number;
  fromY: number;
  cd: number;
  starCd: number;
  twinCd: number;
  chainCd: number;
  bowlCd: number;
  flash: number;
  walk: number;
  seed: number;
  attack: BossAttack;
  armor: number;
  crackCd: number;
  stage: number;
  count: number;
  hitHero: boolean;
  /** Reflected moon orbs absorbed since the last stagger */
  orbHits: number;
}

export interface Husk {
  kind: EnemyKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rot: number;
  spin: number;
  t: number;
  face: number;
  r: number;
  hit: number[];
}

export interface Bolt {
  id: number;
  kind: 'arrow' | 'orb';
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  friendly: boolean;
  life: number;
}

export interface Zone {
  kind: 'ring' | 'burn' | 'nova';
  x: number;
  y: number;
  r: number;
  speed: number;
  maxR: number;
  t: number;
  life: number;
  dmg: number;
  friendly: boolean;
  done: boolean;
  hit: number[];
}

export interface Shard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
}

export interface Mote {
  kind: 'energy' | 'heal';
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  value: number;
}

export type GameEvent =
  | { type: 'hit'; x: number; y: number; dmg: number; power: number; kind: EnemyKind; dx: number; dy: number }
  | { type: 'kill'; x: number; y: number; kind: EnemyKind; combo: number; dx: number; dy: number }
  | { type: 'bowl'; x: number; y: number }
  | { type: 'block'; x: number; y: number }
  | { type: 'throw'; x: number; y: number; heat: number; perfect: boolean }
  | { type: 'catch'; x: number; y: number; good: boolean }
  | { type: 'tier'; tier: number; x: number; y: number }
  | { type: 'whirl'; x: number; y: number }
  | { type: 'dash'; x: number; y: number }
  | { type: 'wall'; x: number; y: number; power: number }
  | { type: 'hurt'; x: number; y: number; dmg: number }
  | { type: 'shieldBreak'; x: number; y: number }
  | { type: 'slamStart'; x: number; y: number }
  | { type: 'slam'; x: number; y: number; r: number }
  | { type: 'explode'; x: number; y: number; r: number }
  | { type: 'spawn'; x: number; y: number; kind: EnemyKind }
  | { type: 'shoot'; x: number; y: number }
  | { type: 'deflect'; x: number; y: number }
  | { type: 'stomp'; x: number; y: number; r: number }
  | { type: 'crack'; x: number; y: number; left: number }
  | { type: 'stun'; x: number; y: number }
  | { type: 'roar'; x: number; y: number; kind: EnemyKind; stage: number }
  | { type: 'bolt'; x: number; y: number; tx: number; ty: number }
  | { type: 'nova'; x: number; y: number; r: number }
  | { type: 'heal'; x: number; y: number }
  | { type: 'bossDown'; x: number; y: number; kind: EnemyKind }
  | { type: 'banner'; encounter: number }
  | { type: 'cleared'; encounter: number }
  | { type: 'victory' }
  | { type: 'defeat' };

export interface RunState {
  difficulty: Difficulty;
  seed: number;
  rng: number;
  training: boolean;
  time: number;
  phase: RunPhase;
  phaseT: number;
  encounter: number;
  queue: EnemyKind[];
  spawnT: number;
  hero: Hero;
  star: Star;
  enemies: Enemy[];
  husks: Husk[];
  bolts: Bolt[];
  zones: Zone[];
  shards: Shard[];
  motes: Mote[];
  boons: Partial<Record<BoonId, number>>;
  offers: BoonId[];
  score: number;
  kills: number;
  combo: number;
  comboT: number;
  bestCombo: number;
  perfects: number;
  catches: number;
  damageTaken: number;
  hitstop: number;
  buffered: { whirlPress: boolean; dashPress: boolean; ultPress: boolean };
  /** Final boss has swallowed the moon: the arena goes dark */
  devoured: boolean;
  nextId: number;
  events: GameEvent[];
}

/** Everything needed to resume a run from the start of an encounter */
export interface Checkpoint {
  version: 1;
  difficulty: Difficulty;
  seed: number;
  rng: number;
  encounter: number;
  hp: number;
  energy: number;
  boons: Partial<Record<BoonId, number>>;
  score: number;
  kills: number;
  bestCombo: number;
  perfects: number;
  catches: number;
  damageTaken: number;
  time: number;
}
