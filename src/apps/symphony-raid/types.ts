export type RaidDifficulty = 'casual' | 'standard' | 'master';

export type HeroClassId = 'bastion' | 'marksman' | 'cantor' | 'arcanist';

export type BossArchetypeId = 'warden' | 'siren' | 'archon';

export type MinionKind = 'swarmer' | 'orbiter' | 'bulwark';

export type ScreenMode = 'title' | 'playing' | 'paused' | 'gameover';

export type RaidOutcome = 'playing' | 'loop_clear' | 'victory' | 'defeat';

export interface DifficultyDef {
  id: RaidDifficulty;
  name: string;
  badge: string;
  description: string;
  loopBudget: number;
  heroHpMult: number;
  bossHpMult: number;
  telegraphMult: number;
  concurrentAttackerCap: number;
  freeAegisSave: boolean;
}

export interface HeroClassDef {
  id: HeroClassId;
  name: string;
  title: string;
  instrumentLabel: string;
  roleTag: string;
  color: string;
  accentSoft: string;
  maxHp: number;
  moveSpeed: number;
  radius: number;
  attackInterval: number;
  attackRange: number;
  attackDamage: number;
  skillName: string;
  skillCooldown: number;
  skillDuration: number;
  skillDesc: string;
  passiveDesc: string;
  spawnPos: { x: number; y: number };
}

export interface EncounterDef {
  index: number;
  id: BossArchetypeId;
  chapterLabel: string;
  name: string;
  subtitle: string;
  description: string;
  bossMaxHp: number;
  bossRadius: number;
  bossMoveSpeed: number;
  primaryColor: string;
  secondaryColor: string;
  mechanicSummary: string[];
}

export interface EchoInputFrame {
  /** Quantized -1..1 movement X */
  mx: number;
  /** Quantized -1..1 movement Y */
  my: number;
  /** Normalized aim X */
  ax: number;
  /** Normalized aim Y */
  ay: number;
  /** Edge-triggered special skill press on this tick */
  skill: boolean;
}

export interface RecordedEcho {
  slotIndex: number;
  heroClass: HeroClassId;
  frames: EchoInputFrame[];
  /** Tick after which player committed early and Auto-Guard AI takes over */
  recordedUntilTick: number;
}

export interface HeroActor {
  uid: string;
  slotIndex: number;
  heroClass: HeroClassId;
  isEcho: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimX: number;
  aimY: number;
  radius: number;
  hp: number;
  maxHp: number;
  downed: boolean;
  revivedCount: number;
  aegisSavedUsed: boolean;
  threat: number;
  attackTimer: number;
  attackAnimTimer: number;
  castAnimTimer: number;
  skillCooldown: number;
  skillActiveTimer: number;
  dashTimer: number;
  dashVx: number;
  dashVy: number;
  invulnTimer: number;
  hitFlashTimer: number;
  gaitPhase: number;
  damageDealt: number;
  healingDone: number;
}

export interface TwinSealPad {
  id: 'west' | 'east';
  x: number;
  y: number;
  radius: number;
  occupied: boolean;
  occupantClass: HeroClassId | null;
}

export interface SoakMeteorState {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  timer: number;
  maxTimer: number;
  totalDamage: number;
  heroesInside: number;
}

export interface BeamHazardState {
  active: boolean;
  phase: 'telegraph' | 'firing';
  originX: number;
  originY: number;
  angle: number;
  angularSpeed: number;
  beamCount: number;
  width: number;
  length: number;
  timer: number;
  maxTimer: number;
  reflectedByUid: string | null;
}

export interface LaneWaveHazard {
  id: number;
  y: number;
  safeCenterX: number;
  safeHalfWidth: number;
  telegraphTimer: number;
  activeTimer: number;
  fired: boolean;
}

export interface FieldZone {
  id: number;
  kind: 'vuln_trap' | 'sanctum_chorus' | 'refraction_gate';
  ownerUid: string;
  x: number;
  y: number;
  /** For refraction gate: normal angle */
  angle: number;
  radius: number;
  halfWidth: number;
  timer: number;
  maxTimer: number;
}

export interface Projectile {
  id: number;
  friendly: boolean;
  sourceUid: string;
  heroClass: HeroClassId | null;
  kind: 'arrow' | 'grace_bolt' | 'star_orb' | 'reflected_lance' | 'enemy_orb' | 'enemy_shard';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  pierceLeft: number;
  life: number;
  color: string;
  isCrit: boolean;
  amplifiedGateIds: number[];
}

export interface MinionActor {
  id: number;
  kind: MinionKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
  attackTimer: number;
  windupTimer: number;
  orbitAngle: number;
  hitFlashTimer: number;
  koTimer: number;
}

export interface BossState {
  archetype: BossArchetypeId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingAngle: number;
  targetUid: string | null;
  hp: number;
  maxHp: number;
  trailHp: number;
  radius: number;
  phase: 1 | 2;
  armorBrokenTimer: number;
  sealsActive: boolean;
  sealsCompleted: boolean;
  sealSyncProgress: number;
  seals: [TwinSealPad, TwinSealPad];
  soakMeteor: SoakMeteorState;
  beam: BeamHazardState;
  laneWaves: LaneWaveHazard[];
  meleeWindupTimer: number;
  meleeSlashTimer: number;
  meleeAngle: number;
  castAnimTimer: number;
  actionCooldown: number;
  patternStep: number;
  warmupTimer: number;
  hitFlashTimer: number;
  overchargeBuffTimer: number;
}

export interface SimEvent {
  type:
    | 'hero_attack'
    | 'hero_skill'
    | 'boss_melee_slash'
    | 'backstab_crit'
    | 'beam_reflect'
    | 'gate_split'
    | 'seal_shatter'
    | 'meteor_soaked'
    | 'causal_revive'
    | 'boss_phase_break'
    | 'player_hurt'
    | 'hero_downed'
    | 'loop_rewind'
    | 'boss_defeated'
    | 'raid_defeat';
  x: number;
  y: number;
  value?: number;
  heroClass?: HeroClassId;
}

export interface RaidSummarySnapshot {
  outcome: 'victory' | 'defeat';
  encounterIndex: number;
  encounterName: string;
  endlessEncore: number;
  difficulty: RaidDifficulty;
  loopsUsed: number;
  loopBudget: number;
  clearTimeSec: number;
  bossHpRemainingPct: number;
  score: number;
  bestScore: number;
  sealsBroken: number;
  causalRevives: number;
  gateAmplifications: number;
}

export interface RaidRunState {
  seed: number;
  difficulty: RaidDifficulty;
  encounterIndex: number;
  endlessEncore: number;
  outcome: RaidOutcome;
  tick: number;
  loopIndex: number;
  loopBudget: number;
  activeClass: HeroClassId;
  echoes: RecordedEcho[];
  currentRecording: EchoInputFrame[];
  heroes: HeroActor[];
  boss: BossState;
  minions: MinionActor[];
  zones: FieldZone[];
  projectiles: Projectile[];
  nextEntityId: number;
  hitstopTimer: number;
  cameraShake: number;
  rewindAnimTimer: number;
  defeatBeatTimer: number;
  score: number;
  totalLoopsCommitted: number;
  totalSealsBroken: number;
  totalCausalRevives: number;
  totalGateSplits: number;
  totalReflectedBeams: number;
  events: SimEvent[];
  summary: RaidSummarySnapshot | null;
}

export interface LivePlayerInput {
  moveX: number;
  moveY: number;
  aimX: number;
  aimY: number;
  hasExplicitAim: boolean;
  skillJustPressed: boolean;
}

export interface SymphonyMetaSave {
  version: 1;
  highestUnlockedEncounter: number;
  runsPlayed: number;
  victories: number;
  bestScore: number;
  bestEncore: number;
  preferredDifficulty: RaidDifficulty;
  tutorialCompleted: boolean;
  muted: boolean;
}
