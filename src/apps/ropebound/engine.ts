export const WORLD = { width: 960, height: 600 } as const;
export const TICK_RATE = 60;
export type Phase = 'menu' | 'play' | 'won' | 'lost';
export type EnemyKind = 'mote' | 'brute' | 'core';
export type Input = { dx: number; dy: number; close?: boolean };
export type Point = { x: number; y: number };
export type Enemy = Point & {
  id: number;
  kind: EnemyKind;
  radius: number;
  speed: number;
  alive: boolean;
  stunned: number;
};

export type Stage = {
  name: string;
  subtitle: string;
  quota: number;
  enemyCount: number;
  speed: number;
  hue: number;
};

export const STAGES: Stage[] = [
  { name: '潮汐回廊', subtitle: '先画出一枚安全的月牙', quota: 3, enemyCount: 4, speed: 0.58, hue: 188 },
  { name: '倒影温室', subtitle: '让两只追光兽同时落入圈内', quota: 5, enemyCount: 6, speed: 0.72, hue: 274 },
  { name: '无声天井', subtitle: '闭环越大，回响越丰厚', quota: 7, enemyCount: 8, speed: 0.86, hue: 334 },
  { name: '终局·织日', subtitle: '守住最后一枚光核', quota: 1, enemyCount: 1, speed: 1.1, hue: 42 },
];

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const normalize = (x: number, y: number) => {
  const d = Math.hypot(x, y);
  return d > 0.001 ? { x: x / d, y: y / d } : { x: 0, y: 0 };
};

export type GameState = {
  phase: Phase;
  stage: number;
  player: Point & { radius: number; invulnerable: number };
  trail: Point[];
  loop: Point[] | null;
  enemies: Enemy[];
  caught: number;
  totalCaught: number;
  score: number;
  lives: number;
  combo: number;
  tick: number;
  pulse: number;
  lastCapture: number;
  message: string;
  seed: number;
};

function random(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function spawnEnemies(stage: number, seed: number): Enemy[] {
  const spec = STAGES[stage];
  const rand = random(seed + stage * 9176);
  return Array.from({ length: spec.enemyCount }, (_, id) => {
    const angle = rand() * Math.PI * 2;
    const radius = 210 + rand() * 120;
    const x = WORLD.width / 2 + Math.cos(angle) * radius;
    const y = WORLD.height / 2 + Math.sin(angle) * Math.min(radius * 0.62, 190);
    const core = stage === 3;
    const brute = !core && stage >= 2 && id % 4 === 0;
    return {
      id,
      x: clamp(x, 48, WORLD.width - 48),
      y: clamp(y, 70, WORLD.height - 70),
      kind: core ? 'core' : brute ? 'brute' : 'mote',
      radius: core ? 24 : brute ? 16 : 11,
      speed: spec.speed * (core ? 0.72 : brute ? 0.66 : 1),
      alive: true,
      stunned: 0,
    };
  });
}

export function newGame(seed = 43): GameState {
  return {
    phase: 'menu',
    stage: 0,
    player: { x: WORLD.width / 2, y: WORLD.height / 2, radius: 12, invulnerable: 0 },
    trail: [],
    loop: null,
    enemies: [],
    caught: 0,
    totalCaught: 0,
    score: 0,
    lives: 3,
    combo: 0,
    tick: 0,
    pulse: 0,
    lastCapture: 0,
    message: '按方向键或拖动，画出一条回到起点的线',
    seed,
  };
}

export function startGame(state: GameState, stage = 0): GameState {
  const next = newGame(state.seed + stage * 41);
  next.phase = 'play';
  next.stage = clamp(stage, 0, STAGES.length - 1);
  next.enemies = spawnEnemies(next.stage, next.seed);
  next.player = { x: WORLD.width / 2, y: WORLD.height / 2, radius: 12, invulnerable: 60 };
  next.message = STAGES[next.stage].subtitle;
  return next;
}

function pointInPolygon(point: Point, polygon: Point[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    const intersects = ((a.y > point.y) !== (b.y > point.y)) &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

function polygonArea(polygon: Point[]) {
  let area = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) / 2;
}

function segmentDistance(point: Point, a: Point, b: Point) {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const wx = point.x - a.x;
  const wy = point.y - a.y;
  const len = vx * vx + vy * vy || 1;
  const t = clamp((wx * vx + wy * vy) / len, 0, 1);
  return Math.hypot(point.x - (a.x + t * vx), point.y - (a.y + t * vy));
}

function addTrailPoint(state: GameState) {
  const last = state.trail[state.trail.length - 1];
  if (!last || distance(last, state.player) > 7) state.trail.push({ ...state.player });
  if (state.trail.length > 280) state.trail.shift();
}

function closeLoop(state: GameState) {
  if (state.trail.length < 18) return false;
  const loop = [...state.trail, { ...state.player }];
  const area = polygonArea(loop);
  if (area < 1600) return false;
  const captured = state.enemies.filter((enemy) =>
    enemy.alive && pointInPolygon(enemy, loop) && (enemy.kind !== 'core' || area >= 12000),
  );
  const areaBonus = Math.min(500, Math.floor(area / 950));
  const count = captured.length;
  state.loop = loop;
  state.trail = [];
  state.lastCapture = 38;
  state.pulse = 1;
  state.combo = count ? state.combo + 1 : 0;
  state.caught += count;
  state.totalCaught += count;
  state.score += count * (100 + state.combo * 25) + areaBonus;
  for (const enemy of captured) {
    enemy.alive = false;
    enemy.stunned = 30;
  }
  if (count) {
    state.message = count > 1 ? `一圈收束，${count} 枚光尘同时落网` : '收束成功，光尘被缝进回响';
  } else {
    state.message = '空圈会留下回响，下一圈更快';
  }
  return true;
}

function respawnDefeated(state: GameState) {
  const stage = STAGES[state.stage];
  const alive = state.enemies.filter((e) => e.alive).length;
  if (state.caught >= stage.quota) {
    if (state.stage >= STAGES.length - 1) {
      state.phase = 'won';
      state.message = '织日完成，整座天井亮了起来';
      return;
    }
    state.stage += 1;
    state.caught = 0;
    state.enemies = spawnEnemies(state.stage, state.seed + state.tick);
    state.player = { ...state.player, x: WORLD.width / 2, y: WORLD.height / 2, invulnerable: 90 };
    state.trail = [];
    state.loop = null;
    state.message = `进入 ${STAGES[state.stage].name} · ${STAGES[state.stage].subtitle}`;
    return;
  }
  if (alive === 0) {
    const rand = random(state.seed + state.tick + state.caught);
    state.enemies.push({
      id: state.enemies.length + 1,
      x: rand() < 0.5 ? 60 : WORLD.width - 60,
      y: 90 + rand() * 360,
      kind: state.stage === 3 ? 'core' : state.stage >= 2 && rand() < 0.25 ? 'brute' : 'mote',
      radius: state.stage === 3 ? 24 : state.stage >= 2 && rand() < 0.25 ? 16 : 11,
      speed: state.stage === 3 ? stage.speed * 0.72 : stage.speed,
      alive: true,
      stunned: 0,
    });
  }
}

export function step(state: GameState, input: Input) {
  if (state.phase !== 'play') return;
  state.tick += 1;
  state.pulse *= 0.94;
  if (state.lastCapture > 0) state.lastCapture -= 1;
  if (state.player.invulnerable > 0) state.player.invulnerable -= 1;

  const dir = normalize(clamp(input.dx, -1, 1), clamp(input.dy, -1, 1));
  const speed = 3.55 + (state.stage >= 3 ? 0.35 : 0);
  state.player.x = clamp(state.player.x + dir.x * speed, 28, WORLD.width - 28);
  state.player.y = clamp(state.player.y + dir.y * speed, 52, WORLD.height - 28);
  if (Math.abs(dir.x) + Math.abs(dir.y) > 0) addTrailPoint(state);

  for (const enemy of state.enemies) {
    if (!enemy.alive) continue;
    if (enemy.stunned > 0) {
      enemy.stunned -= 1;
      continue;
    }
    const chase = normalize(state.player.x - enemy.x, state.player.y - enemy.y);
    const wobble = Math.sin((state.tick + enemy.id * 41) / 29) * 0.16;
    enemy.x += (chase.x - chase.y * wobble) * enemy.speed;
    enemy.y += (chase.y + chase.x * wobble) * enemy.speed;
    enemy.x = clamp(enemy.x, 24, WORLD.width - 24);
    enemy.y = clamp(enemy.y, 48, WORLD.height - 24);

    if (state.trail.length > 2) {
      for (let i = 1; i < state.trail.length; i += 3) {
        if (segmentDistance(enemy, state.trail[i - 1], state.trail[i]) < enemy.radius + 4) {
          enemy.stunned = 18;
          state.score += 4;
          break;
        }
      }
    }
    if (state.player.invulnerable <= 0 && distance(enemy, state.player) < enemy.radius + state.player.radius) {
      state.lives -= 1;
      state.player.invulnerable = 100;
      state.combo = 0;
      state.trail = [];
      state.loop = null;
      state.message = state.lives > 0 ? '被追光兽撞散了，重新找一条更短的线' : '光线断了，织者倒下';
      state.player.x = WORLD.width / 2;
      state.player.y = WORLD.height / 2;
      if (state.lives <= 0) state.phase = 'lost';
      break;
    }
  }

  const nearStart = state.trail.length > 18 && distance(state.player, state.trail[0]) < 26;
  if (input.close || nearStart) closeLoop(state);
  respawnDefeated(state);
}

export function stageProgress(state: GameState) {
  return { caught: state.caught, quota: STAGES[state.stage].quota };
}

export function readSave(raw: string | null) {
  try {
    const parsed = JSON.parse(raw ?? '{}');
    return {
      best: Number.isInteger(parsed.best) && parsed.best >= 0 ? parsed.best : 0,
      unlocked: Number.isInteger(parsed.unlocked) ? clamp(parsed.unlocked, 0, STAGES.length - 1) : 0,
      muted: parsed.muted === true,
    };
  } catch {
    return { best: 0, unlocked: 0, muted: false };
  }
}

export function writeResult(save: ReturnType<typeof readSave>, state: GameState) {
  if (state.phase !== 'won') return save;
  return {
    ...save,
    best: Math.max(save.best, state.score),
    unlocked: Math.min(STAGES.length - 1, Math.max(save.unlocked, state.stage)),
  };
}
