// 《回澜》确定性模拟核心：状态、固定步长推进、全部规则交互。
// 不碰 DOM / React / 音频；事件队列交给外层播放声音与特效。

import {
  BOONS,
  defaultMods,
  rollBoons,
  watchFor,
} from './content.ts';
import { InkField, WaveField } from './fields.ts';
import { Rng } from './rng.ts';
import { CONFIG, WORLD } from './types.ts';
import type {
  Enemy,
  EnemyKind,
  FloatText,
  GameEvent,
  HudSnapshot,
  Intent,
  Lantern,
  Mods,
  Particle,
  Phase,
  Ripple,
  RunResult,
  WatchDef,
} from './types.ts';

const PLAY_MIN = 36;
const PLAY_MAX = WORLD - 36;

export interface Banner {
  title: string;
  sub: string;
  t: number;
  dur: number;
}

export interface GameState {
  phase: Phase;
  seed: number;
  rng: Rng;
  level: WatchDef;
  watchIndex: number;
  endless: boolean;
  watchTime: number;
  time: number;
  fish: import('./types.ts').Fish;
  lanterns: Lantern[];
  anchors: import('./types.ts').Anchor[];
  vents: import('./types.ts').Vent[];
  chimes: import('./types.ts').Chime[];
  enemies: Enemy[];
  dewdrops: import('./types.ts').Dewdrop[];
  particles: Particle[];
  texts: FloatText[];
  ripples: Ripple[];
  obstacles: import('./types.ts').Obstacle[];
  wave: WaveField;
  ink: InkField;
  mods: Mods;
  score: number;
  scoreAtWatchStart: number;
  watchScore: number;
  kills: number;
  docked: number;
  pulses: number;
  shield: number;
  boons: import('./types.ts').BoonId[];
  boonChoices: import('./types.ts').BoonId[];
  banner: Banner | null;
  shake: number;
  events: GameEvent[];
  result: RunResult | null;
  spawnCursor: number;
  nextId: number;
  trailAcc: number;
  ambientT: number;
  ambientPulseT: number;
  bossRef: Enemy | null;
  bossDefeated: boolean;
  cleared: boolean;
  totalLanterns: number;
  flash: number; // 全屏暖色闪光（封印 / 胜利）
}

let idCounter = 1;
const nextId = (g: GameState) => g.nextId++;

function normX(v: number): number {
  return v * WORLD;
}

export function createGame(seed?: number): GameState {
  const s = seed ?? (Math.floor(Math.random() * 0xffffffff) >>> 0);
  const g: GameState = {
    phase: 'menu',
    seed: s,
    rng: new Rng(s),
    level: watchFor(0, false, s),
    watchIndex: 0,
    endless: false,
    watchTime: 0,
    time: 0,
    fish: makeFish(WORLD * 0.5, WORLD * 0.62),
    lanterns: [],
    anchors: [],
    vents: [],
    chimes: [],
    enemies: [],
    dewdrops: [],
    particles: [],
    texts: [],
    ripples: [],
    obstacles: [],
    wave: new WaveField([]),
    ink: new InkField(),
    mods: defaultMods(),
    score: 0,
    scoreAtWatchStart: 0,
    watchScore: 0,
    kills: 0,
    docked: 0,
    pulses: 0,
    shield: 0,
    boons: [],
    boonChoices: [],
    banner: null,
    shake: 0,
    events: [],
    result: null,
    spawnCursor: 0,
    nextId: idCounter,
    trailAcc: 0,
    ambientT: 0,
    ambientPulseT: 0,
    bossRef: null,
    bossDefeated: false,
    cleared: false,
    totalLanterns: 0,
    flash: 0,
  };
  loadWatch(g, 0, false);
  g.phase = 'menu';
  return g;
}

function makeFish(x: number, y: number): GameState['fish'] {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    hp: CONFIG.fishMaxHp,
    maxHp: CONFIG.fishMaxHp,
    energy: CONFIG.energyMax,
    maxEnergy: CONFIG.energyMax,
    pulseCd: 0,
    dashCd: 0,
    dashTime: 0,
    invuln: 0,
    tail: 0,
    hurtFlash: 0,
  };
}

/** 按关卡定义重建本更的所有实体；保留分数、潮信与构筑。 */
export function loadWatch(g: GameState, index: number, endless: boolean): void {
  const level = watchFor(index, endless, g.seed);
  g.level = level;
  g.watchIndex = index;
  g.endless = endless;
  g.watchTime = 0;
  g.spawnCursor = 0;
  g.cleared = false;
  g.bossDefeated = false;
  g.bossRef = null;
  g.watchScore = 0;
  g.scoreAtWatchStart = g.score;
  g.events = [];
  g.texts = [];
  g.dewdrops = [];
  g.particles = [];
  g.ripples = [];
  g.shake = 0;
  g.flash = 0;

  g.obstacles = level.obstacles.map((o, i) => ({
    x: normX(o.x),
    y: normX(o.y),
    r: o.r,
    kind: o.kind,
    rot: (i * 1.7) % (Math.PI * 2),
  }));
  g.wave = new WaveField(g.obstacles);
  g.ink = new InkField();

  g.anchors = level.anchors.map((a, i) => ({
    id: i,
    x: normX(a.x),
    y: normX(a.y),
    r: 30,
  }));
  g.lanterns = level.lanterns.map((l, i) => ({
    id: i,
    x: normX(l.x),
    y: normX(l.y),
    vx: 0,
    vy: 0,
    r: CONFIG.lanternRadius,
    light: CONFIG.lanternMaxLight,
    maxLight: CONFIG.lanternMaxLight + g.mods.lanternLightBonus,
    anchored: false,
    anchorId: -1,
    sunk: false,
    sinkT: 0,
    relightCd: 0,
    wobble: Math.random() * Math.PI * 2,
    pushFlash: 0,
  }));
  g.totalLanterns = g.lanterns.length;

  g.vents = level.vents.map((v, i) => ({
    id: i,
    x: normX(v.x),
    y: normX(v.y),
    r: v.r ?? CONFIG.ventRadius,
    seal: 0,
    hits: 0,
    sealed: false,
    hitCd: 0,
    emitAcc: 0,
    corePulse: Math.random() * Math.PI * 2,
  }));

  g.chimes = level.chimes.map((c, i) => ({
    id: i,
    x: normX(c.x),
    y: normX(c.y),
    r: CONFIG.chimeRadius,
    cd: 0,
    ring: 0,
  }));

  g.enemies = [];
  g.fish = makeFish(WORLD * 0.5, WORLD * 0.9);
  g.fish.maxEnergy = CONFIG.energyMax + g.mods.energyBonus;
  g.fish.energy = g.fish.maxEnergy;
  g.fish.hp = CONFIG.fishMaxHp;
  g.shield = g.mods.startShield;

  g.banner = {
    title: `${level.night} · ${level.name}`,
    sub: level.hint,
    t: 0,
    dur: 6.5,
  };
}

export function startRun(g: GameState, seed?: number): void {
  if (seed !== undefined) {
    g.seed = seed >>> 0;
    g.rng = new Rng(g.seed);
  }
  g.endless = false;
  g.watchIndex = 0;
  g.score = 0;
  g.kills = 0;
  g.docked = 0;
  g.pulses = 0;
  g.boons = [];
  g.boonChoices = [];
  g.mods = defaultMods();
  g.result = null;
  loadWatch(g, 0, false);
  g.phase = 'playing';
}

export function restartWatch(g: GameState): void {
  g.score = g.scoreAtWatchStart;
  loadWatch(g, g.watchIndex, g.endless);
  g.phase = 'playing';
}

export function chooseBoon(g: GameState, id: import('./types.ts').BoonId): void {
  const def = BOONS.find((b) => b.id === id);
  if (!def || !g.boonChoices.includes(id)) return;
  def.apply(g.mods);
  g.boons.push(id);
  g.boonChoices = [];
  g.events.push({ type: 'boon' });
  const nextIndex = g.watchIndex + 1;
  loadWatch(g, nextIndex, g.endless);
  g.phase = 'playing';
}

export function enterEndless(g: GameState): void {
  g.endless = true;
  g.watchIndex = 4; // watchFor(5, endless) -> endless round 0
  g.scoreAtWatchStart = g.score;
  loadWatch(g, 5, true);
  g.phase = 'playing';
}

// ---- 小工具 ---------------------------------------------------------------

function addText(g: GameState, x: number, y: number, text: string, color: string, size = 20): void {
  g.texts.push({ x, y, vy: -42, life: 1.1, maxLife: 1.1, text, color, size });
  if (g.texts.length > 24) g.texts.shift();
}

function burst(
  g: GameState,
  x: number,
  y: number,
  color: string,
  count: number,
  speed: number,
  kind: Particle['kind'] = 'dot',
): void {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.3 + Math.random() * 0.9);
    g.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.5 + Math.random() * 0.5,
      maxLife: 1,
      size: 2 + Math.random() * 4,
      color,
      kind,
      drag: 3.2,
    });
  }
  if (g.particles.length > 460) g.particles.splice(0, g.particles.length - 460);
}

function spawnRipple(
  g: GameState,
  x: number,
  y: number,
  tone: Ripple['tone'],
  power = 1,
  vr = 560,
  maxLife = 1.15,
  width = 3.2,
): void {
  g.ripples.push({ x, y, r: 20, vr, life: maxLife, maxLife, width, tone, power, hit: new Set() });
  if (g.ripples.length > 48) g.ripples.shift();
}

/**
 * 力环经过实体时施加一次径向向外冲量。波场本身的梯度力会往复抵消，
 * 而玩家需要的是「波前把东西向外推一下」的确定手感，所以定向推挤由力环负责。
 * invMass 越大（越轻）被推得越远；鱼由操控速度主导，给较小值。
 */
function applyRingImpulse(
  g: GameState,
  body: { x: number; y: number; vx: number; vy: number },
  bodyId: number,
  invMass: number,
): void {
  for (const rp of g.ripples) {
    if (rp.hit.has(bodyId)) continue;
    const dx = body.x - rp.x;
    const dy = body.y - rp.y;
    const d = Math.hypot(dx, dy) || 0.001;
    // 环半径扫过实体所在距离的窗口（每帧环前进约 9 单位，窗口足够宽）
    if (rp.r >= d - 14 && rp.r <= d + 48) {
      rp.hit.add(bodyId);
      const lifeK = Math.max(0, Math.min(1, (rp.life / rp.maxLife) * 1.7));
      const fall = Math.max(0.22, Math.min(1.12, 1.28 - d / 780));
      const dv = CONFIG.ringImpulse * rp.power * fall * lifeK * invMass;
      body.vx += (dx / d) * dv;
      body.vy += (dy / d) * dv;
    }
  }
}

function addInkCircle(g: GameState, cx: number, cy: number, radius: number, amount: number): void {
  const n = g.ink.n;
  const cell = g.ink.cell;
  const ccx = cx / cell;
  const ccy = cy / cell;
  const cr = radius / cell;
  const x0 = Math.max(0, Math.floor(ccx - cr));
  const x1 = Math.min(n - 1, Math.ceil(ccx + cr));
  const y0 = Math.max(0, Math.floor(ccy - cr));
  const y1 = Math.min(n - 1, Math.ceil(ccy + cr));
  for (let iy = y0; iy <= y1; iy++) {
    for (let ix = x0; ix <= x1; ix++) {
      const dx = (ix + 0.5 - ccx) / cr;
      const dy = (iy + 0.5 - ccy) / cr;
      const d2 = dx * dx + dy * dy;
      if (d2 > 1) continue;
      const i = iy * n + ix;
      g.ink.d[i] = Math.min(1, g.ink.d[i] + amount * (1 - d2 * 0.6));
    }
  }
}

function resolveObstacles(g: GameState, x: number, y: number, r: number): { x: number; y: number } {
  let px = x;
  let py = y;
  for (const o of g.obstacles) {
    const dx = px - o.x;
    const dy = py - o.y;
    const minD = r + o.r * 0.9;
    const d2 = dx * dx + dy * dy;
    if (d2 < minD * minD && d2 > 0.0001) {
      const d = Math.sqrt(d2);
      px = o.x + (dx / d) * minD;
      py = o.y + (dy / d) * minD;
    }
  }
  px = Math.max(PLAY_MIN + r * 0.4, Math.min(PLAY_MAX - r * 0.4, px));
  py = Math.max(PLAY_MIN + r * 0.4, Math.min(PLAY_MAX - r * 0.4, py));
  return { x: px, y: py };
}

function collideVelocity(g: GameState, x: number, y: number, vx: number, vy: number, r: number): { vx: number; vy: number } {
  let nvx = vx;
  let nvy = vy;
  for (const o of g.obstacles) {
    const dx = x - o.x;
    const dy = y - o.y;
    const minD = r + o.r * 0.9;
    const d = Math.hypot(dx, dy);
    if (d < minD && d > 0.001) {
      const nx = dx / d;
      const ny = dy / d;
      const into = nvx * nx + nvy * ny;
      if (into < 0) {
        nvx -= into * nx * 1.4;
        nvy -= into * ny * 1.4;
      }
    }
  }
  return { vx: nvx, vy: nvy };
}

function nearestLanternTarget(g: GameState, x: number, y: number): Lantern | null {
  let best: Lantern | null = null;
  let bestD = Infinity;
  for (const l of g.lanterns) {
    if (l.sunk || l.anchored) continue;
    const d = (l.x - x) ** 2 + (l.y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = l;
    }
  }
  return best;
}

function spawnEnemy(g: GameState, kind: EnemyKind, nx: number, ny: number): void {
  const scale = g.endless ? 1 + Math.max(0, g.watchIndex - 5) * 0.07 : 1;
  const x = nx * WORLD;
  const y = ny * WORLD;
  const base: Enemy = {
    id: nextId(g),
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    r: CONFIG.tadpoleRadius,
    hp: 1,
    maxHp: 1,
    hitCd: 0,
    attackCd: g.rng.range(1.5, 3),
    stateT: 0,
    mode: 0,
    angle: 0,
    hurt: 0,
    eye: 0,
    chargeX: 0,
    chargeY: 0,
    spawnT: 0,
  };
  if (kind === 'tadpole') {
    base.r = CONFIG.tadpoleRadius;
    base.hp = base.maxHp = Math.round(1 * scale);
  } else if (kind === 'toad') {
    base.r = CONFIG.toadRadius;
    base.hp = base.maxHp = Math.round(4 * scale);
  } else if (kind === 'eel') {
    base.r = CONFIG.eelRadius;
    base.hp = base.maxHp = Math.round(2 * scale);
  } else {
    base.r = CONFIG.bossRadius;
    base.hp = base.maxHp = Math.round(12 * (g.endless ? 1 + Math.max(0, g.watchIndex - 9) * 0.15 : 1));
    base.attackCd = 3;
    g.bossRef = base;
  }
  g.enemies.push(base);
  burst(g, x, y, 'rgba(20,14,32,0.9)', 14, 120, 'ink');
}

function spawnDew(g: GameState, x: number, y: number, count: number): void {
  for (let i = 0; i < count; i++) {
    const a = g.rng.next() * Math.PI * 2;
    g.dewdrops.push({
      id: nextId(g),
      x,
      y,
      vx: Math.cos(a) * 70,
      vy: Math.sin(a) * 70,
      life: 16,
      value: CONFIG.dewValue,
    });
  }
}

// ---- 玩家动作 -------------------------------------------------------------

function doPulse(g: GameState): void {
  const f = g.fish;
  const cost = CONFIG.pulseCost * g.mods.pulseCostMul;
  if (f.pulseCd > 0 || f.energy < cost * 0.5) return;
  f.energy = Math.max(0, f.energy - cost);
  f.pulseCd = CONFIG.pulseCd * g.mods.pulseCdMul;
  const amp = CONFIG.pulseAmp * g.mods.pulseAmpMul;
  g.wave.addRing(f.x, f.y, CONFIG.pulseRing, amp, CONFIG.pulseWidth);
  if (g.mods.doublePulse) {
    g.wave.addRing(f.x, f.y, CONFIG.pulseRing + 30, amp * 0.66, CONFIG.pulseWidth * 1.25);
  }
  g.pulses++;
  g.events.push({ type: 'pulse', x: f.x, y: f.y });
  spawnRipple(g, f.x, f.y, 'wave', 1, 560, 1.05, 3.4);
  if (g.mods.doublePulse) spawnRipple(g, f.x, f.y, 'wave', 0.6, 470, 0.9, 2.2);
  burst(g, f.x, f.y, 'rgba(190,240,255,0.9)', 6, 80, 'dot');

  // 波源贴近熄灭的荷灯时，顺手复明
  for (const l of g.lanterns) {
    if (l.sunk || l.light > 0 || l.relightCd > 0) continue;
    if (Math.hypot(l.x - f.x, l.y - f.y) < 82) {
      l.light = Math.min(l.maxLight, CONFIG.relightAmount);
      l.sinkT = 0;
      l.relightCd = 1.2;
      f.energy = Math.max(0, f.energy - CONFIG.relightCost * 0.4);
      g.events.push({ type: 'relight', x: l.x, y: l.y });
      addText(g, l.x, l.y - 26, '复明', '#ffd98a', 22);
      burst(g, l.x, l.y, 'rgba(255,205,120,0.95)', 18, 130, 'glow');
    }
  }
}

function doDash(g: GameState, ix: number, iy: number): void {
  const f = g.fish;
  const cost = CONFIG.dashCost;
  if (f.dashCd > 0 || f.energy < cost * 0.5) return;
  f.energy = Math.max(0, f.energy - cost);
  f.dashCd = CONFIG.dashCd * g.mods.dashCdMul;
  f.dashTime = CONFIG.dashTime;
  f.invuln = Math.max(f.invuln, CONFIG.dashInvuln);
  let dx = ix;
  let dy = iy;
  if (dx === 0 && dy === 0) {
    dx = Math.cos(f.angle);
    dy = Math.sin(f.angle);
  }
  const len = Math.hypot(dx, dy) || 1;
  f.vx = (dx / len) * CONFIG.dashSpeed * g.mods.dashPowerMul;
  f.vy = (dy / len) * CONFIG.dashSpeed * g.mods.dashPowerMul;
  g.trailAcc = 0;
  g.events.push({ type: 'dash', x: f.x, y: f.y });
}

function damageFish(g: GameState, amount: number, sx: number, sy: number): void {
  const f = g.fish;
  if (f.invuln > 0 || f.hp <= 0) return;
  if (g.shield > 0) {
    g.shield--;
    f.invuln = 1.0;
    g.shake = Math.max(g.shake, 7);
    g.events.push({ type: 'hurt', x: f.x, y: f.y });
    addText(g, f.x, f.y - 28, '护鳞抵挡', '#9fe8ff', 18);
    burst(g, f.x, f.y, 'rgba(160,230,255,0.9)', 16, 150, 'ring');
    return;
  }
  f.hp -= amount;
  f.invuln = 1.15;
  f.hurtFlash = 0.5;
  g.shake = Math.max(g.shake, 12);
  g.events.push({ type: 'hurt', x: f.x, y: f.y });
  addText(g, f.x, f.y - 28, `−${amount} 鳞`, '#ff8a8a', 22);
  burst(g, f.x, f.y, 'rgba(255,110,110,0.9)', 18, 170, 'spark');
  // 击退
  const dx = f.x - sx;
  const dy = f.y - sy;
  const d = Math.hypot(dx, dy) || 1;
  f.vx += (dx / d) * 260;
  f.vy += (dy / d) * 260;
  if (f.hp <= 0) {
    f.hp = 0;
    burst(g, f.x, f.y, 'rgba(220,245,255,0.95)', 40, 260, 'glow');
  }
}

function killEnemy(g: GameState, e: Enemy): void {
  e.hp = 0;
  g.kills++;
  g.score += e.kind === 'boss' ? 2000 : e.kind === 'toad' ? 180 : e.kind === 'eel' ? 120 : 60;
  const color =
    e.kind === 'boss' ? 'rgba(150,90,220,0.95)' : e.kind === 'toad' ? 'rgba(120,80,170,0.9)' : 'rgba(60,40,90,0.9)';
  burst(g, e.x, e.y, color, e.kind === 'boss' ? 90 : 22, e.kind === 'boss' ? 320 : 180, 'ink');
  burst(g, e.x, e.y, 'rgba(190,240,255,0.8)', 12, 140, 'spark');
  spawnDew(g, e.x, e.y, e.kind === 'boss' ? 8 : e.kind === 'toad' ? 3 : e.kind === 'eel' ? 2 : 1);
  g.events.push({ type: 'kill', x: e.x, y: e.y });
  if (e.kind === 'boss') {
    g.shake = 22;
    g.flash = 0.8;
    addText(g, e.x, e.y - 70, '墨兽溃散！', '#e6d6ff', 40);
  }
}

// ---- 主步进 ---------------------------------------------------------------

export function stepGame(g: GameState, rawDt: number, intent: Intent): void {
  if (g.phase !== 'playing') return;
  const dt = Math.min(rawDt, 1 / 30);
  g.time += dt;
  g.watchTime += dt;
  if (g.banner) {
    g.banner.t += dt;
    if (g.banner.t > g.banner.dur) g.banner = null;
  }
  g.shake = Math.max(0, g.shake - dt * 26);
  g.flash = Math.max(0, g.flash - dt * 1.6);

  const f = g.fish;
  f.pulseCd = Math.max(0, f.pulseCd - dt);
  f.dashCd = Math.max(0, f.dashCd - dt);
  f.invuln = Math.max(0, f.invuln - dt);
  f.hurtFlash = Math.max(0, f.hurtFlash - dt);
  f.energy = Math.min(f.maxEnergy, f.energy + CONFIG.energyRegen * g.mods.regenMul * dt);

  // 输入方向（归一化）
  let mx = intent.moveX;
  let my = intent.moveY;
  const ml = Math.hypot(mx, my);
  if (ml > 1) {
    mx /= ml;
    my /= ml;
  }

  if (intent.dash) {
    doDash(g, mx, my);
    intent.dash = false;
  }
  if (intent.pulse) {
    doPulse(g);
    intent.pulse = false;
  }

  // 鱼的运动
  const dashing = f.dashTime > 0;
  if (dashing) {
    f.dashTime -= dt;
    f.tail += dt * 30;
    if (g.mods.dashTrail) {
      g.trailAcc += dt;
      if (g.trailAcc > 0.035) {
        g.trailAcc = 0;
        g.wave.addRing(f.x, f.y, 10, 13, 9);
        burst(g, f.x, f.y, 'rgba(180,240,255,0.8)', 3, 60, 'dot');
      }
    }
  } else {
    const k = 1 - Math.exp(-13 * dt);
    f.vx += (mx * CONFIG.fishSpeed - f.vx) * k;
    f.vy += (my * CONFIG.fishSpeed - f.vy) * k;
    if (ml > 0.1) f.angle = Math.atan2(my, mx);
    f.tail += dt * (6 + Math.hypot(f.vx, f.vy) * 0.03);
  }

  // 力环扫过鱼时给一点顺水推力（鱼的操控速度会很快盖过它）
  applyRingImpulse(g, f, -1, 0.28);
  if (g.level.current) {
    f.vx += g.level.current.x * g.level.current.force * dt * 2.2;
    f.vy += g.level.current.y * g.level.current.force * dt * 2.2;
  }
  f.x += f.vx * dt;
  f.y += f.vy * dt;
  const fc = collideVelocity(g, f.x, f.y, f.vx, f.vy, CONFIG.fishRadius);
  f.vx = fc.vx;
  f.vy = fc.vy;
  const fp = resolveObstacles(g, f.x, f.y, CONFIG.fishRadius);
  f.x = fp.x;
  f.y = fp.y;

  // 波场推进
  g.wave.advance(dt, CONFIG.pulseSpeed * g.mods.waveSpeedMul, CONFIG.waveDampRate * g.mods.waveDampMul);

  // 墨场
  const emitters = g.vents
    .filter((v) => !v.sealed)
    .map((v) => ({ x: v.x, y: v.y, r: v.r * 2.6, rate: CONFIG.ventEmit * g.level.inkRate }));
  g.ink.step(dt, emitters, g.wave, CONFIG.inkDiffuse, CONFIG.inkWash * g.mods.washMul);

  // 墨眼封印判定
  for (const v of g.vents) {
    v.corePulse += dt * 2.4;
    v.hitCd = Math.max(0, v.hitCd - dt);
    if (v.sealed) continue;
    if (v.hitCd <= 0 && g.wave.crestAt(v.x, v.y, v.r * 0.92, CONFIG.ventWaveThreshold)) {
      v.hits++;
      v.hitCd = CONFIG.ventHitCd;
      v.seal = v.hits / CONFIG.ventSealHits;
      g.score += 120;
      g.watchScore += 120;
      g.events.push({ type: 'seal', x: v.x, y: v.y });
      burst(g, v.x, v.y, 'rgba(150,230,255,0.9)', 16, 150, 'ring');
      addText(g, v.x, v.y - v.r - 12, `封印 ${v.hits}/${CONFIG.ventSealHits}`, '#bfeeff', 19);
      if (v.hits >= CONFIG.ventSealHits) {
        v.sealed = true;
        v.seal = 1;
        g.score += 400;
        g.watchScore += 400;
        spawnDew(g, v.x, v.y, 3);
        spawnRipple(g, v.x, v.y, 'seal', 0.7, 580, 1.3, 4.5);
        burst(g, v.x, v.y, 'rgba(190,250,255,1)', 40, 260, 'glow');
        g.flash = Math.max(g.flash, 0.35);
        addText(g, v.x, v.y - v.r - 14, '墨眼封！', '#e8fbff', 28);
        // 首领与墨眼相连：封眼重创墨兽
        if (g.level.boss && g.bossRef && g.bossRef.hp > 0) {
          const b = g.bossRef;
          b.hp -= 3;
          b.eye = 1;
          b.stateT = 0;
          b.attackCd = Math.max(b.attackCd, 2.2);
          g.shake = Math.max(g.shake, 14);
          addText(g, b.x, b.y - b.r - 24, '墨甲震裂 −3', '#e6d6ff', 26);
          burst(g, b.x, b.y, 'rgba(200,170,255,0.95)', 34, 240, 'spark');
          if (b.hp <= 0) {
            killEnemy(g, b);
            g.bossDefeated = true;
          }
        }
      }
    }
  }

  // 石磬共鸣
  for (const c of g.chimes) {
    c.cd = Math.max(0, c.cd - dt);
    c.ring = Math.max(0, c.ring - dt * 1.8);
    if (c.cd <= 0 && g.wave.crestAt(c.x, c.y, c.r * 1.2, CONFIG.chimeTrigger)) {
      c.cd = CONFIG.chimeCd * g.mods.chimeCdMul;
      c.ring = 1;
      const amp = CONFIG.chimeAmp * g.mods.chimeAmpMul;
      g.wave.addRing(c.x, c.y, c.r + 6, amp, 13);
      g.wave.addRing(c.x, c.y, c.r + 26, amp * 0.5, 16);
      spawnRipple(g, c.x, c.y, 'chime', 0.85, 580, 1.3, 3.6);
      // 磬声净墨
      addInkCircle(g, c.x, c.y, 90, 0.5);
      g.events.push({ type: 'chime', x: c.x, y: c.y });
      burst(g, c.x, c.y, 'rgba(220,245,255,0.95)', 12, 130, 'glow');
    }
  }

  // 荷灯
  for (const l of g.lanterns) {
    l.wobble += dt * 2.2;
    l.pushFlash = Math.max(0, l.pushFlash - dt * 3);
    l.relightCd = Math.max(0, l.relightCd - dt);
    if (l.sunk) continue;

    if (!l.anchored) {
      const mass = CONFIG.lanternMass * g.mods.lanternMassMul;
      applyRingImpulse(g, l, 10000 + l.id, 1 / mass);
      if (g.level.current) {
        l.vx += g.level.current.x * g.level.current.force * dt * 1.4;
        l.vy += g.level.current.y * g.level.current.force * dt * 1.4;
      }
      const dragK = Math.exp(-CONFIG.lanternDrag * dt);
      l.vx *= dragK;
      l.vy *= dragK;
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      const lc = collideVelocity(g, l.x, l.y, l.vx, l.vy, l.r);
      l.vx = lc.vx;
      l.vy = lc.vy;
      const lp = resolveObstacles(g, l.x, l.y, l.r);
      if (Math.abs(lp.x - l.x) + Math.abs(lp.y - l.y) > 0.5) l.pushFlash = 1;
      l.x = lp.x;
      l.y = lp.y;

      // 上莲台
      for (const a of g.anchors) {
        if (Math.hypot(l.x - a.x, l.y - a.y) < a.r * 0.85 + l.r * 0.4) {
          l.anchored = true;
          l.anchorId = a.id;
          l.vx = 0;
          l.vy = 0;
          l.x = a.x;
          l.y = a.y - 6;
          l.light = Math.max(l.light, 42);
          g.docked++;
          g.score += 250;
          g.watchScore += 250;
          g.events.push({ type: 'dock', x: l.x, y: l.y });
          addText(g, l.x, l.y - 34, '荷灯归台 +250', '#ffd98a', 21);
          burst(g, l.x, l.y, 'rgba(255,215,140,0.95)', 26, 170, 'glow');
          break;
        }
      }

      // 墨汁侵蚀：尚有灯火时才会缓慢恢复；一旦熄灭只能由玩家摆尾复明
      if (!l.anchored) {
        const inkD = g.ink.sample(l.x, l.y);
        if (l.light > 0) {
          if (inkD > 0.22) {
            l.light = Math.max(0, l.light - inkD * CONFIG.lanternInkDps * dt);
          } else {
            l.light = Math.min(l.maxLight, l.light + CONFIG.lanternRecover * dt);
          }
        }
        if (l.light <= 0) {
          l.sinkT += dt;
          if (l.sinkT > CONFIG.lanternSinkGrace) {
            l.sunk = true;
            addText(g, l.x, l.y - 20, '荷灯沉没…', '#8a7fa8', 22);
            burst(g, l.x, l.y, 'rgba(30,20,48,0.9)', 24, 150, 'ink');
          }
        } else {
          l.sinkT = Math.max(0, l.sinkT - dt * 2);
        }
      }
    } else {
      //  anchored 灯轻微摆动
      const a = g.anchors[l.anchorId];
      if (a) {
        // 归台后稳稳落在莲心
        l.x += (a.x - l.x) * Math.min(1, dt * 8);
        l.y += (a.y - 6 - l.y) * Math.min(1, dt * 8);
      }
      l.light = Math.min(l.maxLight, l.light + CONFIG.lanternRecover * 1.6 * dt);
    }
  }

  // 敌人生成
  while (g.spawnCursor < g.level.spawns.length && g.level.spawns[g.spawnCursor].t <= g.watchTime) {
    const s = g.level.spawns[g.spawnCursor];
    spawnEnemy(g, s.kind, s.x, s.y);
    g.spawnCursor++;
  }

  // 敌人 AI 与波伤
  updateEnemies(g, dt);

  // 月露
  for (let i = g.dewdrops.length - 1; i >= 0; i--) {
    const d = g.dewdrops[i];
    d.life -= dt;
    if (d.life <= 0) {
      g.dewdrops.splice(i, 1);
      continue;
    }
    const dx = f.x - d.x;
    const dy = f.y - d.y;
    const dist = Math.hypot(dx, dy);
    const magnetR = CONFIG.dewMagnet * g.mods.magnetMul;
    if (dist < magnetR && f.hp > 0) {
      const pull = CONFIG.dewMagnetForce * (1 - dist / magnetR + 0.3);
      d.vx += (dx / (dist || 1)) * pull * dt * 4;
      d.vy += (dy / (dist || 1)) * pull * dt * 4;
    }
    d.vx *= Math.exp(-2.4 * dt);
    d.vy *= Math.exp(-2.4 * dt);
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    if (dist < CONFIG.fishRadius + 12) {
      const gain = d.value + g.mods.dewValueBonus;
      f.energy = Math.min(f.maxEnergy, f.energy + gain);
      g.score += 15;
      g.events.push({ type: 'dew', x: d.x, y: d.y });
      burst(g, d.x, d.y, 'rgba(170,235,255,0.9)', 8, 90, 'glow');
      g.dewdrops.splice(i, 1);
    }
  }

  // 视觉涟漪环
  for (let i = g.ripples.length - 1; i >= 0; i--) {
    const rp = g.ripples[i];
    rp.life -= dt;
    rp.r += rp.vr * dt;
    if (rp.life <= 0) g.ripples.splice(i, 1);
  }

  // 粒子与浮字
  for (let i = g.particles.length - 1; i >= 0; i--) {
    const p = g.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      g.particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const dk = Math.exp(-p.drag * dt);
    p.vx *= dk;
    p.vy *= dk;
  }
  for (let i = g.texts.length - 1; i >= 0; i--) {
    const t = g.texts[i];
    t.life -= dt;
    t.y += t.vy * dt;
    t.vy *= Math.exp(-2 * dt);
    if (t.life <= 0) g.texts.splice(i, 1);
  }

  // 失败判定
  const lanternsLeft = g.lanterns.some((l) => !l.sunk);
  if (f.hp <= 0 || !lanternsLeft) {
    finishRun(g, false, f.hp <= 0 ? '银鱼力竭，沉入墨池' : '荷灯尽灭，墨色吞没池塘');
    return;
  }

  // 胜利判定：非首领关封尽墨眼；首领关墨兽亡
  const ventsDone = g.vents.every((v) => v.sealed);
  const bossDone = !g.level.boss || g.bossDefeated;
  if (!g.cleared && ((!g.level.boss && ventsDone) || (g.level.boss && g.bossDefeated))) {
    completeWatch(g);
  }
}

function updateEnemies(g: GameState, dt: number): void {
  const f = g.fish;
  for (let i = g.enemies.length - 1; i >= 0; i--) {
    const e = g.enemies[i];
    e.hitCd = Math.max(0, e.hitCd - dt);
    e.attackCd -= dt;
    e.stateT += dt;
    e.hurt = Math.max(0, e.hurt - dt * 4);
    e.spawnT += dt;

    // 已被封眼等系统击杀的敌人，本帧直接移除，避免重复发奖
    if (e.hp <= 0) {
      if (e.kind === 'boss') g.bossDefeated = true;
      g.enemies.splice(i, 1);
      continue;
    }

    // 力环击退（越轻的墨影被推得越远；首领几乎不动）
    if (e.kind !== 'boss') {
      const knock = e.kind === 'toad' ? 0.3 : e.kind === 'eel' ? 0.72 : 1.25;
      applyRingImpulse(g, e, 20000 + e.id, knock);
    }

    // 波峰伤害（不同甲胄需要不同强度的澜）
    if (e.hitCd <= 0) {
      const threshold =
        e.kind === 'toad'
          ? CONFIG.toadWaveThreshold
          : e.kind === 'eel'
            ? CONFIG.eelWaveThreshold
            : e.kind === 'boss'
              ? CONFIG.bossWaveThreshold
              : CONFIG.tadWaveThreshold;
      const canHurtBoss = e.kind === 'boss' && e.eye > 0.55;
      const bossBlocked = e.kind === 'boss' && e.eye <= 0.55;
      if (g.wave.crestAt(e.x, e.y, e.r * 0.95, threshold) && (e.kind !== 'boss' || canHurtBoss)) {
        e.hp -= 1;
        e.hitCd = 0.42;
        e.hurt = 1;
        burst(g, e.x, e.y, 'rgba(200,240,255,0.9)', 8, 120, 'spark');
        if (e.hp <= 0) {
          killEnemy(g, e);
          if (e.kind === 'boss') g.bossDefeated = true;
        }
      } else if (bossBlocked && g.wave.crestAt(e.x, e.y, e.r, threshold)) {
        e.hitCd = 0.3;
        burst(g, e.x, e.y, 'rgba(180,170,220,0.7)', 5, 90, 'dot');
      }
    }

    if (e.hp <= 0) {
      g.enemies.splice(i, 1);
      continue;
    }

    // 目标：未固定的荷灯优先，否则鱼
    const lantern = nearestLanternTarget(g, e.x, e.y);
    let tx = f.x;
    let ty = f.y;
    let targetIsLantern = false;
    if (lantern) {
      tx = lantern.x;
      ty = lantern.y;
      targetIsLantern = true;
    }

    if (e.kind === 'tadpole') {
      const speed = 96 + Math.min(40, g.watchIndex * 6);
      steerToward(e, tx, ty, speed, dt, 3.2);
      e.angle = Math.atan2(e.vy, e.vx);
    } else if (e.kind === 'toad') {
      const speed = 50;
      steerToward(e, tx, ty, speed, dt, 2.2);
      e.angle = Math.atan2(e.vy, e.vx);
      if (e.attackCd <= 0) {
        e.attackCd = 3.4;
        addInkCircle(g, e.x, e.y, 130, 0.85);
        g.wave.addRing(e.x, e.y, 30, 10, 20);
        burst(g, e.x, e.y, 'rgba(40,24,66,0.95)', 26, 190, 'ink');
        addText(g, e.x, e.y - e.r - 10, '泼墨！', '#c9b3ff', 18);
      }
    } else if (e.kind === 'eel') {
      updateEel(g, e, f, tx, ty, dt);
    } else {
      updateBoss(g, e, f, dt);
    }

    // 洋流
    if (g.level.current && e.kind !== 'boss') {
      e.vx += g.level.current.x * g.level.current.force * 0.5 * dt;
      e.vy += g.level.current.y * g.level.current.force * 0.5 * dt;
    }

    // 积分与碰撞
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    if (e.kind !== 'boss') {
      const ec = collideVelocity(g, e.x, e.y, e.vx, e.vy, e.r);
      e.vx = ec.vx;
      e.vy = ec.vy;
      const ep = resolveObstacles(g, e.x, e.y, e.r);
      e.x = ep.x;
      e.y = ep.y;
    } else {
      e.x = Math.max(120, Math.min(WORLD - 120, e.x));
      e.y = Math.max(110, Math.min(WORLD - 150, e.y));
    }

    // 接触伤害
    if (f.hp > 0 && f.invuln <= 0 && Math.hypot(f.x - e.x, f.y - e.y) < CONFIG.fishRadius + e.r * 0.85) {
      damageFish(g, e.kind === 'boss' ? 2 : 1, e.x, e.y);
    }
    // 啃灯
    if (targetIsLantern && lantern && !lantern.sunk && Math.hypot(lantern.x - e.x, lantern.y - e.y) < lantern.r + e.r) {
      if (!lantern.anchored) {
        lantern.light = Math.max(0, lantern.light - (e.kind === 'boss' ? 40 : 22) * dt);
        // 敌人贴灯时略微减速
        e.vx *= Math.exp(-3 * dt);
        e.vy *= Math.exp(-3 * dt);
      }
    }
  }
}

function steerToward(e: Enemy, tx: number, ty: number, speed: number, dt: number, responsiveness: number): void {
  const dx = tx - e.x;
  const dy = ty - e.y;
  const d = Math.hypot(dx, dy) || 1;
  const k = 1 - Math.exp(-responsiveness * dt);
  e.vx += ((dx / d) * speed - e.vx) * k;
  e.vy += ((dy / d) * speed - e.vy) * k;
}

function updateEel(g: GameState, e: Enemy, f: import('./types.ts').Fish, tx: number, ty: number, dt: number): void {
  // mode：0 游弋 -> 1 瞄准（锁方向）-> 2 冲锋 -> 3 喘息；attackCd 充当各阶段计时
  if (e.mode === 0) {
    steerToward(e, tx, ty, 120, dt, 2.6);
    if (e.attackCd <= 0) {
      e.mode = 1;
      e.attackCd = 0.72;
      const dx = f.x - e.x;
      const dy = f.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      e.chargeX = dx / d;
      e.chargeY = dy / d;
    }
  } else if (e.mode === 1) {
    e.vx *= Math.exp(-8 * dt);
    e.vy *= Math.exp(-8 * dt);
    e.angle = Math.atan2(e.chargeY, e.chargeX);
    if (e.attackCd <= 0) {
      e.mode = 2;
      e.attackCd = 0.55;
    }
  } else if (e.mode === 2) {
    e.vx = e.chargeX * 430;
    e.vy = e.chargeY * 430;
    e.angle = Math.atan2(e.vy, e.vx);
    if (Math.random() < 0.5) burst(g, e.x, e.y, 'rgba(150,120,220,0.7)', 2, 60, 'ink');
    if (e.attackCd <= 0) {
      e.mode = 3;
      e.attackCd = 1.05;
    }
  } else {
    e.vx *= Math.exp(-4 * dt);
    e.vy *= Math.exp(-4 * dt);
    if (e.attackCd <= 0) {
      e.mode = 0;
      e.attackCd = 1.6 + Math.random() * 1.2;
    }
  }
}

function updateBoss(g: GameState, b: Enemy, f: import('./types.ts').Fish, dt: number): void {
  // 睁眼周期：闭 3.6s，睁 2.6s；封眼会强制睁眼（封眼逻辑里直接抬 eye）
  const cycle = b.stateT % 6.2;
  const targetEye = cycle > 3.6 ? 1 : 0;
  b.eye += (targetEye - b.eye) * Math.min(1, dt * 8);

  if (b.mode === 1) {
    // 冲锋预警：定在原地，朝锁定方向蓄力
    b.vx *= Math.exp(-10 * dt);
    b.vy *= Math.exp(-10 * dt);
    b.angle = Math.atan2(b.chargeY, b.chargeX);
    if (b.attackCd <= 0) {
      b.mode = 2;
      b.attackCd = 0.62;
      g.shake = Math.max(g.shake, 8);
    }
    return;
  }

  if (b.mode === 2) {
    // 冲锋
    b.vx = b.chargeX * 372;
    b.vy = b.chargeY * 372;
    b.angle = Math.atan2(b.chargeY, b.chargeX);
    if (Math.random() < 0.6) burst(g, b.x, b.y, 'rgba(120,80,180,0.8)', 3, 120, 'ink');
    if (b.attackCd <= 0) {
      b.mode = 0;
      b.attackCd = 3.4;
      g.wave.addRing(b.x, b.y, 40, 22, 22);
      spawnRipple(g, b.x, b.y, 'boss', 1.7, 640, 1.2, 5);
      g.shake = Math.max(g.shake, 14);
      burst(g, b.x, b.y, 'rgba(180,150,230,0.9)', 30, 220, 'ring');
    }
    return;
  }

  // 常态：缓慢游向池心偏上
  const homeX = WORLD * 0.5;
  const homeY = WORLD * 0.34;
  steerToward(b, homeX, homeY, 46, dt, 1.6);
  b.angle += dt * 0.4;

  if (b.attackCd <= 0) {
    const roll = g.rng.next();
    if (roll < 0.38) {
      const adds = g.enemies.filter((e) => e.kind === 'tadpole').length;
      if (adds < 5) {
        for (let k = 0; k < 2; k++) {
          spawnEnemy(g, 'tadpole', (b.x + (g.rng.next() - 0.5) * 120) / WORLD, (b.y + 60) / WORLD);
        }
        addText(g, b.x, b.y - b.r - 16, '墨影丛生', '#c9b3ff', 22);
      }
      b.attackCd = 4.2;
    } else if (roll < 0.7) {
      addInkCircle(g, b.x, b.y + 40, 260, 0.9);
      addInkCircle(g, b.x - 220, b.y + 180, 150, 0.8);
      addInkCircle(g, b.x + 220, b.y + 180, 150, 0.8);
      g.wave.addRing(b.x, b.y, 60, 26, 26);
      burst(g, b.x, b.y, 'rgba(50,30,80,0.95)', 50, 280, 'ink');
      g.shake = Math.max(g.shake, 10);
      addText(g, b.x, b.y - b.r - 16, '墨潮！', '#d9c6ff', 26);
      b.attackCd = 4.8;
    } else {
      const dx = f.x - b.x;
      const dy = f.y - b.y;
      const d = Math.hypot(dx, dy) || 1;
      b.chargeX = dx / d;
      b.chargeY = dy / d;
      b.mode = 1;
      b.attackCd = 0.85;
      addText(g, b.x, b.y - b.r - 16, '墨兽冲撞！', '#ffb0b0', 24);
    }
  }
}

function completeWatch(g: GameState): void {
  g.cleared = true;
  const alive = g.lanterns.filter((l) => !l.sunk).length;
  const anchored = g.lanterns.filter((l) => l.anchored).length;
  const bonus = 400 + alive * 180 + anchored * 120;
  g.score += bonus;
  g.watchScore += bonus;
  g.events.push({ type: 'win' });
  g.flash = 0.6;
  if (!g.endless && g.watchIndex >= 4) {
    g.result = {
      won: true,
      reason: '五更尽，墨池复明',
      score: g.score,
      watch: 5,
      endless: false,
      kills: g.kills,
      saved: g.docked,
      pulses: g.pulses,
    };
    g.phase = 'victory';
  } else {
    g.boonChoices = rollBoons(g.rng, g.boons, 3);
    g.phase = 'boon';
  }
}

function finishRun(g: GameState, won: boolean, reason: string): void {
  if (g.phase === 'gameover' || g.phase === 'victory') return;
  g.result = {
    won,
    reason,
    score: g.score,
    // 战役更次为 watchIndex+1；无尽夜从通关后的第 1 夜起算（watchIndex 5 -> 1）
    watch: g.endless ? g.watchIndex - 4 : g.watchIndex + 1,
    endless: g.endless,
    kills: g.kills,
    saved: g.docked,
    pulses: g.pulses,
  };
  g.phase = 'gameover';
  g.events.push({ type: 'lose' });
  g.shake = 16;
}

// ---- 菜单环境动画（不造成伤害） -------------------------------------------

export function stepAmbient(g: GameState, dt: number): void {
  g.ambientT += dt;
  g.time += dt;
  const f = g.fish;
  // 鱼沿缓圆游动
  const cx = WORLD * 0.5;
  const cy = WORLD * 0.58;
  const t = g.ambientT * 0.32;
  const tx = cx + Math.cos(t) * 210;
  const ty = cy + Math.sin(t * 1.3) * 120;
  f.x += (tx - f.x) * Math.min(1, dt * 1.6);
  f.y += (ty - f.y) * Math.min(1, dt * 1.6);
  f.angle = Math.atan2(ty - f.y, tx - f.x);
  f.tail += dt * 9;
  g.ambientPulseT += dt;
  if (g.ambientPulseT > 2.4) {
    g.ambientPulseT = 0;
    g.wave.addRing(f.x, f.y, CONFIG.pulseRing, 22, CONFIG.pulseWidth);
    burst(g, f.x, f.y, 'rgba(190,240,255,0.7)', 5, 70, 'ring');
  }
  g.wave.advance(dt, CONFIG.pulseSpeed * 0.8, CONFIG.waveDampRate);
  for (const l of g.lanterns) l.wobble += dt * 2;
  for (const c of g.chimes) c.ring = Math.max(0, c.ring - dt * 1.8);
  for (let i = g.particles.length - 1; i >= 0; i--) {
    const p = g.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.exp(-p.drag * dt);
    p.vy *= Math.exp(-p.drag * dt);
    if (p.life <= 0) g.particles.splice(i, 1);
  }
}

// ---- HUD 快照 -------------------------------------------------------------

export function getHud(g: GameState, muted: boolean, hasSave: boolean): HudSnapshot {
  const boss = g.bossRef && g.bossRef.hp > 0 ? g.bossRef : null;
  return {
    phase: g.phase,
    hp: Math.max(0, g.fish.hp),
    maxHp: g.fish.maxHp,
    energy: g.fish.energy,
    maxEnergy: g.fish.maxEnergy,
    dashCd: g.fish.dashCd / (CONFIG.dashCd * g.mods.dashCdMul),
    pulseCd: g.fish.pulseCd / (CONFIG.pulseCd * g.mods.pulseCdMul),
    watchIndex: g.watchIndex,
    watchName: g.level.name,
    night: g.level.night,
    endless: g.endless,
    score: g.score,
    ventsTotal: g.vents.length,
    ventsSealed: g.vents.filter((v) => v.sealed).length,
    lanternsAlive: g.lanterns.filter((l) => !l.sunk).length,
    lanternsTotal: g.lanterns.length,
    lanternsAnchored: g.lanterns.filter((l) => l.anchored).length,
    kills: g.kills,
    pulses: g.pulses,
    boonChoices: g.boonChoices,
    bannerTitle: g.banner?.title ?? '',
    bannerSub: g.banner?.sub ?? '',
    bannerT: g.banner?.t ?? 0,
    shield: g.shield,
    bossHp: boss ? Math.max(0, boss.hp) : -1,
    bossMaxHp: boss ? boss.maxHp : 0,
    result: g.result,
    muted,
    hasSave,
  };
}

/** 仅供开发环境试玩脚本读取的只读状态。 */
export function getDebug(g: GameState) {
  return {
    phase: g.phase,
    fish: { x: g.fish.x, y: g.fish.y, hp: g.fish.hp, energy: g.fish.energy },
    vents: g.vents.map((v) => ({ x: v.x, y: v.y, sealed: v.sealed, hits: v.hits, seal: v.seal })),
    lanterns: g.lanterns.map((l) => ({ x: l.x, y: l.y, anchored: l.anchored, sunk: l.sunk, light: l.light })),
    enemies: g.enemies.map((e) => ({ kind: e.kind, x: e.x, y: e.y, hp: e.hp, eye: e.eye })),
    score: g.score,
    pulses: g.pulses,
    watchIndex: g.watchIndex,
    boonChoices: g.boonChoices,
  };
}
