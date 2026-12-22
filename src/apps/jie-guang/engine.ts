// 《借光》规则与模拟。不依赖 DOM，固定步长，同样的输入得到同样的结果。
//
// 幕布在 z=0，灯在 z=D，物件挂在两者之间的 z=d。物件的影子落在
//   影心 = 挂点 + g · (挂点 − 灯)，  g = d / (D − d)，  尺寸 ∝ 1 + g
// 所以影子总是躲着灯跑。离幕越远（d 越大）跑得越快，灯压近（D 变小）时向外炸开。
// 影子的速度会原样交给站在上面的小人，弹射、接人、甩飞都从这里来，没有专门的脚本。

export const STEP = 1 / 120;
export const VIEW_W = 1600;
export const VIEW_H = 950;

export const HERO_HW = 13;
export const HERO_H = 46;
export const GRAVITY = 1750;
export const RUN = 285;
export const JUMP = 620;
export const LIGHT_R = 450;
export const LIGHT_R_PRESSED = 310;
export const DARK_SECONDS = 1.15;
export const PRESSED_D = 0.68;

const LAUNCH_MIN = 250;
/** 以这个离幕距离为准，让影子匀速变大 */
const EVEN_D = 0.35;
const LIFT_CAP = 1150;
const SIDE_CAP = 900;
const COYOTE = 0.11;
const BUFFER = 0.12;
const LAMP_OMEGA = 24;
const LAMP_SPEED = 2300;

export type Rect = { x: number; y: number; w: number; h: number };
export type ShadeKind = 'plat' | 'thorn' | 'water' | 'moth';

/** 幕后的一件东西。x、y 是挂点，w、h 是灯在正常远近时影子的大小，平台的顶边在 y − h/2。 */
export type Shade = {
  kind: ShadeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  /** 离幕布的距离，0 表示贴在幕上不动 */
  d: number;
  art: string;
  /** 自己来回荡 */
  sway?: { x: number; y: number; period: number; phase?: number };
  /** 纸蛾的线长 */
  leash?: number;
};

export type Chase = {
  /** right 是从左边追来的剪刀，up 是从下面漫上来的墨 */
  dir: 'right' | 'up';
  start: number;
  speed: number;
  /** 影子也躲灯，灯放在它前面能把它推回去 */
  g: number;
  delay?: number;
  /** 离得太远时会跟上来，避免追逐失去压力 */
  slack?: number;
  /** 每过这么多秒再快一倍初速，夜场用 */
  ramp?: number;
};

export type Room = {
  id: string;
  name: string;
  act: number;
  w: number;
  h: number;
  spawn: [number, number];
  exit: [number, number];
  star: [number, number];
  walls: Rect[];
  shades: Shade[];
  moons?: { x: number; y: number; r: number }[];
  oils?: [number, number][];
  /** 灯油每秒烧掉多少光圈比例 */
  burn?: number;
  chase?: Chase;
  hint?: string;
  par: number;
  /** 长关里的灯座，点亮后从这里重来 */
  marks?: [number, number][];
};

export type Input = {
  left: boolean;
  right: boolean;
  down: boolean;
  jump: boolean;
  /** 灯的目标位置，取镜头内坐标 */
  aimX: number;
  aimY: number;
  press: boolean;
};

export type EventKind =
  | 'jump' | 'land' | 'launch' | 'catch' | 'die' | 'star' | 'exit'
  | 'press' | 'release' | 'splash' | 'leap' | 'oil' | 'mark';
export type GameEvent = { kind: EventKind; x: number; y: number; power: number };

export type Hero = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: 1 | -1;
  /** 脚下影子的序号；-1 在空中，-2 站在固定台面 */
  on: number;
  coyote: number;
  buffer: number;
  dropFrom: number;
  dropTime: number;
  jumpAge: number;
  jumpHeld: boolean;
  wet: boolean;
  dark: number;
  airTime: number;
  /** 离开影子那一刻带走的速度，随土狼时间一起失效 */
  liftX: number;
  liftY: number;
  launched: boolean;
};

export type World = {
  room: Room;
  t: number;
  /** 这一口气是从什么时候开始的 */
  began: number;
  hero: Hero;
  lamp: { x: number; y: number; vx: number; vy: number; D: number; near: number; press: boolean };
  camX: number;
  camY: number;
  /** 每件东西当前与上一步的影子：中心 x、顶边 y、宽、高 */
  cur: Float64Array;
  prev: Float64Array;
  moths: Float64Array;
  chaseAt: number;
  chaseLine: number;
  oilLeft: number;
  oilTaken: boolean[];
  star: boolean;
  /** 最近点亮的灯座，-1 是开场 */
  mark: number;
  status: 'play' | 'dead' | 'won';
  cause: '' | 'dark' | 'thorn' | 'fall' | 'chase';
  events: GameEvent[];
};

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const approach = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));

export const gainAt = (d: number, D: number) => d / (D - d);

/** 影子的几何投影。渲染、提示线和物理共用这一份公式。 */
export function project(s: Shade, px: number, py: number, lx: number, ly: number, D: number) {
  const g = gainAt(s.d, D);
  const scale = (1 + g) * (1 - s.d);
  const w = s.w * scale;
  const h = s.h * scale;
  return { x: px + g * (px - lx), y: py + g * (py - ly) - h / 2, w, h };
}

export function anchorOf(world: World, i: number): [number, number] {
  const s = world.room.shades[i];
  if (s.kind === 'moth') return [world.moths[i * 4], world.moths[i * 4 + 1]];
  if (s.sway) {
    const a = (world.t / s.sway.period + (s.sway.phase ?? 0)) * Math.PI * 2;
    return [s.x + Math.sin(a) * s.sway.x, s.y + Math.sin(a) * s.sway.y];
  }
  return [s.x, s.y];
}

export function lightRadius(world: World) {
  const open = (world.lamp.D - PRESSED_D) / (1 - PRESSED_D);
  return (LIGHT_R_PRESSED + (LIGHT_R - LIGHT_R_PRESSED) * clamp(open, 0, 1)) * world.oilLeft;
}

export function inLight(world: World, x: number, y: number) {
  if (Math.hypot(x - world.lamp.x, y - world.lamp.y) < lightRadius(world)) return true;
  return (world.room.moons ?? []).some(m => Math.hypot(x - m.x, y - m.y) < m.r);
}

function projectAll(world: World) {
  const { shades } = world.room;
  world.prev.set(world.cur);
  for (let i = 0; i < shades.length; i++) {
    const [px, py] = anchorOf(world, i);
    const r = project(shades[i], px, py, world.lamp.x, world.lamp.y, world.lamp.D);
    const at = i * 4;
    world.cur[at] = r.x;
    world.cur[at + 1] = r.y;
    world.cur[at + 2] = r.w;
    world.cur[at + 3] = r.h;
  }
}

export type Resume = { mark: number; t: number; star: boolean };

export function createWorld(room: Room, aim?: { x: number; y: number }, resume?: Resume): World {
  const n = room.shades.length * 4;
  const mark = resume?.mark ?? -1;
  const [x, y] = mark >= 0 ? room.marks![mark] : room.spawn;
  const chaseFrom = room.chase
    ? room.chase.start + (room.chase.dir === 'right' ? x - room.spawn[0] : y - room.spawn[1])
    : 0;
  const world: World = {
    room,
    t: resume?.t ?? 0,
    began: resume?.t ?? 0,
    hero: {
      x, y, vx: 0, vy: 0, face: room.exit[0] >= x ? 1 : -1, on: -1, coyote: 0, buffer: 0, dropFrom: -1, dropTime: 0,
      jumpAge: 9, jumpHeld: false, wet: false, dark: 0, airTime: 0, liftX: 0, liftY: 0, launched: false,
    },
    lamp: { x: 0, y: 0, vx: 0, vy: 0, D: 1, near: 0, press: false },
    camX: clamp(x - VIEW_W / 2, 0, room.w - VIEW_W),
    camY: clamp(y - VIEW_H * 0.6, 0, room.h - VIEW_H),
    cur: new Float64Array(n),
    prev: new Float64Array(n),
    moths: new Float64Array(n),
    chaseAt: chaseFrom,
    chaseLine: chaseFrom,
    oilLeft: 1,
    oilTaken: (room.oils ?? []).map(() => false),
    star: resume?.star ?? false,
    mark,
    status: 'play',
    cause: '',
    events: [],
  };
  world.lamp.x = clamp(aim ? aim.x + world.camX : x, 0, room.w);
  world.lamp.y = clamp(aim ? aim.y + world.camY : y - 160, 0, room.h);
  // 重新开幕时灯总在小人够得着的地方，免得一睁眼就在黑里
  const away = Math.hypot(world.lamp.x - x, world.lamp.y - y);
  if (away > LIGHT_R * 0.8) {
    world.lamp.x = x + (world.lamp.x - x) * LIGHT_R * 0.8 / away;
    world.lamp.y = y + (world.lamp.y - y) * LIGHT_R * 0.8 / away;
  }
  room.shades.forEach((s, i) => {
    world.moths[i * 4] = s.x;
    world.moths[i * 4 + 1] = s.y;
  });
  projectAll(world);
  world.prev.set(world.cur);
  return world;
}

export function cloneWorld(w: World): World {
  return {
    ...w,
    hero: { ...w.hero },
    lamp: { ...w.lamp },
    cur: w.cur.slice(),
    prev: w.prev.slice(),
    moths: w.moths.slice(),
    oilTaken: w.oilTaken.slice(),
    events: [],
  };
}

function moveLamp(world: World, input: Input) {
  const { lamp, room } = world;
  const tx = clamp(input.aimX + world.camX, 0, room.w);
  const ty = clamp(input.aimY + world.camY, 0, room.h);
  // 临界阻尼弹簧，手一甩灯就跟上，又有一点分量
  lamp.vx += (LAMP_OMEGA * LAMP_OMEGA * (tx - lamp.x) - 2 * LAMP_OMEGA * lamp.vx) * STEP;
  lamp.vy += (LAMP_OMEGA * LAMP_OMEGA * (ty - lamp.y) - 2 * LAMP_OMEGA * lamp.vy) * STEP;
  const speed = Math.hypot(lamp.vx, lamp.vy);
  if (speed > LAMP_SPEED) {
    lamp.vx *= LAMP_SPEED / speed;
    lamp.vy *= LAMP_SPEED / speed;
  }
  lamp.x += lamp.vx * STEP;
  lamp.y += lamp.vy * STEP;
  if (input.press !== lamp.press) {
    lamp.press = input.press;
    world.events.push({ kind: input.press ? 'press' : 'release', x: lamp.x, y: lamp.y, power: 1 });
  }
  // 灯按「影子匀速炸开」的节奏贴近，弹射力度才和灯到脚下的距离成正比。放回稍慢，不会抽空脚底
  lamp.near = approach(lamp.near, input.press ? 1 : 0, STEP / (input.press ? 0.105 : 0.18));
  const open = gainAt(EVEN_D, 1);
  lamp.D = EVEN_D + EVEN_D / (open + (gainAt(EVEN_D, PRESSED_D) - open) * lamp.near);
}

function moveMoths(world: World) {
  const { shades } = world.room;
  const { lamp, moths } = world;
  for (let i = 0; i < shades.length; i++) {
    const s = shades[i];
    if (s.kind !== 'moth') continue;
    const at = i * 4;
    const carrying = world.hero.on === i;
    // 蛾子追灯，灯压近时更亮，追得更凶
    let dx = lamp.x - moths[at];
    let dy = lamp.y - moths[at + 1];
    const dist = Math.hypot(dx, dy) || 1;
    const max = (lamp.press ? 400 : 235) * (carrying ? 0.86 : 1) * Math.min(1, dist / 70);
    dx = dx / dist * max;
    dy = dy / dist * max;
    moths[at + 2] = approach(moths[at + 2], dx, 1100 * STEP);
    moths[at + 3] = approach(moths[at + 3], dy, 1100 * STEP);
    let nx = moths[at] + moths[at + 2] * STEP;
    let ny = moths[at + 1] + moths[at + 3] * STEP;
    const leash = s.leash ?? 260;
    const away = Math.hypot(nx - s.x, ny - s.y);
    if (away > leash) {
      nx = s.x + (nx - s.x) * leash / away;
      ny = s.y + (ny - s.y) * leash / away;
      moths[at + 2] = (nx - moths[at]) / STEP;
      moths[at + 3] = (ny - moths[at + 1]) / STEP;
    }
    moths[at] = nx;
    moths[at + 1] = ny;
  }
}

const isFloor = (s: Shade) => s.kind === 'plat' || s.kind === 'moth';

/** 小人所在的那团水，没有则为 -1 */
export function waterAt(world: World, x: number, y: number) {
  const { shades } = world.room;
  for (let i = 0; i < shades.length; i++) {
    if (shades[i].kind !== 'water') continue;
    const at = i * 4;
    const rx = world.cur[at + 2] / 2;
    const ry = world.cur[at + 3] / 2;
    const dx = (x - world.cur[at]) / rx;
    const dy = (y - (world.cur[at + 1] + ry)) / ry;
    if (dx * dx + dy * dy < 1) return i;
  }
  return -1;
}

function die(world: World, cause: World['cause']) {
  if (world.status !== 'play') return;
  world.status = 'dead';
  world.cause = cause;
  world.events.push({ kind: 'die', x: world.hero.x, y: world.hero.y - HERO_H / 2, power: 1 });
}

function leaveFloor(world: World, vx: number, vy: number) {
  const h = world.hero;
  h.on = -1;
  h.vx += vx;
  h.vy = vy;
  h.airTime = 0;
}

function moveHero(world: World, input: Input) {
  const h = world.hero;
  const { cur, prev, room } = world;
  const { shades } = room;
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (dir) h.face = dir as 1 | -1;

  h.buffer = input.jump && !h.jumpHeld ? BUFFER : h.buffer - STEP;
  const released = !input.jump && h.jumpHeld;
  h.jumpHeld = input.jump;
  h.coyote -= STEP;
  h.dropTime -= STEP;
  h.jumpAge += STEP;

  let feetBefore = h.y;
  let carriedX = 0;

  // 1. 先让脚下的影子带着走
  if (h.on >= 0) {
    const at = h.on * 4;
    const u = (h.x - prev[at]) / prev[at + 2];
    const nx = cur[at] + u * cur[at + 2];
    const vx = clamp((nx - h.x) / STEP, -SIDE_CAP, SIDE_CAP);
    const vy = Math.max((cur[at + 1] - h.y) / STEP, -LIFT_CAP);
    const was = h.liftY;
    // 影子刚才在急升、现在慢下来：小人按惯性继续往上，这就是弹射
    const flung = was < -LAUNCH_MIN && vy > was + GRAVITY * STEP * 1.5;
    const yanked = vy > 900;
    if (flung || yanked) {
      h.coyote = COYOTE;
      leaveFloor(world, h.liftX, flung ? was : 0);
      h.launched = flung;
      if (flung) world.events.push({ kind: 'launch', x: h.x, y: h.y, power: -was / LIFT_CAP });
    } else {
      carriedX = nx - h.x;
      h.x = nx;
      h.y = cur[at + 1];
      feetBefore = h.y;
      h.liftX = vx;
      h.liftY = vy;
      h.coyote = COYOTE;
    }
  } else if (h.on === -2) {
    h.liftX = h.liftY = 0;
    h.coyote = COYOTE;
  }

  // 2. 水里
  const pool = waterAt(world, h.x, h.y - HERO_H * 0.5);
  if (pool >= 0) {
    const at = pool * 4;
    const flowX = (cur[at] - prev[at]) / STEP;
    const flowY = (cur[at + 1] + cur[at + 3] / 2 - prev[at + 1] - prev[at + 3] / 2) / STEP;
    if (!h.wet) world.events.push({ kind: 'splash', x: h.x, y: h.y - HERO_H / 2, power: clamp(Math.hypot(h.vx, h.vy) / 900, 0.2, 1) });
    h.wet = true;
    if (h.on !== -1) {
      if (input.jump) leaveFloor(world, h.liftX, -120);
    }
    if (h.on === -1) {
      const wantX = flowX + dir * 270;
      const wantY = flowY + (input.jump ? -330 : input.down ? 280 : 45);
      const pull = 1 - Math.exp(-9 * STEP);
      h.vx += (wantX - h.vx) * pull;
      h.vy += (wantY - h.vy) * pull;
    }
    h.coyote = 0;
    h.buffer = 0;
  } else if (h.wet) {
    h.wet = false;
    // 冲出水面：按住跳就像海豚一样跃起
    if (input.jump && h.vy < -120) {
      h.vy = Math.max(h.vy - 330, -1300);
      h.jumpAge = 9;
      world.events.push({ kind: 'leap', x: h.x, y: h.y - HERO_H / 2, power: clamp(-h.vy / 1000, 0.3, 1) });
    }
  }

  // 3. 左右
  if (pool < 0 || h.on !== -1) {
    if (h.on !== -1) {
      h.vx = approach(h.vx, dir * RUN, (Math.abs(h.vx) > RUN * 1.15 ? 1900 : 3400) * STEP);
    } else if (dir === 0) {
      h.vx = approach(h.vx, 0, (Math.abs(h.vx) > RUN ? 420 : 1250) * STEP);
    } else if (h.vx * dir > RUN) {
      h.vx = approach(h.vx, dir * RUN, 240 * STEP);
    } else {
      h.vx = approach(h.vx, dir * RUN, 2300 * STEP);
    }
  }

  // 4. 穿下和起跳
  if (h.on >= 0 && input.down && h.buffer > 0) {
    h.dropFrom = h.on;
    h.dropTime = 0.2;
    h.buffer = 0;
    h.coyote = 0;
    leaveFloor(world, h.liftX, Math.max(0, h.liftY) + 60);
  } else if (h.buffer > 0 && h.coyote > 0) {
    const lift = h.on >= 0 ? Math.min(0, h.liftY) : h.launched ? Math.min(0, h.vy) : 0;
    const side = h.on >= 0 ? h.liftX : 0;
    h.buffer = 0;
    h.coyote = 0;
    h.jumpAge = 0;
    leaveFloor(world, side, Math.max(lift - JUMP, -1480));
    h.launched = lift < -LAUNCH_MIN;
    world.events.push({ kind: 'jump', x: h.x, y: h.y, power: clamp(-h.vy / 1480, 0, 1) });
  }
  if (released && h.jumpAge < 0.3 && h.vy < -JUMP * 0.45) {
    h.vy = Math.min(h.vy + JUMP * 0.5, -JUMP * 0.35);
    h.jumpAge = 9;
  }

  // 5. 空中
  if (h.on === -1) {
    if (pool < 0) h.vy = Math.min(h.vy + GRAVITY * STEP, 1150);
    h.y += h.vy * STEP;
    h.airTime += STEP;
  }
  const beforeX = h.x - carriedX;
  h.x += h.vx * STEP;

  // 6. 固定台面和墙，四面都硬
  const wasOn = h.on;
  if (h.on === -2) h.on = -1;
  for (const r of room.walls) {
    const L = r.x - HERO_HW;
    const R = r.x + r.w + HERO_HW;
    if (h.x <= L || h.x >= R || h.y <= r.y - (wasOn === -2 ? 1 : 0) || h.y - HERO_H >= r.y + r.h) continue;
    if (feetBefore <= r.y + 6 && h.y >= r.y - 1 && h.vy >= (wasOn >= 0 ? -1e9 : 0)) {
      if (wasOn === -1) touchDown(world, h.vy, 0);
      h.y = r.y;
      h.vy = 0;
      h.on = -2;
      h.launched = false;
      continue;
    }
    if (h.y - HERO_H < r.y + r.h && feetBefore - HERO_H >= r.y + r.h - 12) {
      h.y = r.y + r.h + HERO_H;
      h.vy = Math.max(h.vy, 0);
      if (h.on >= 0) {
        h.dropFrom = h.on;
        h.dropTime = 0.15;
        h.on = -1;
      }
      continue;
    }
    if (beforeX <= L + 14 || h.x < r.x + r.w / 2) h.x = L;
    else h.x = R;
    h.vx = 0;
  }
  h.x = clamp(h.x, HERO_HW, room.w - HERO_HW);
  // 幕布有顶，飞得再高也不会离开画面
  if (h.y < HERO_H + 6) {
    h.y = HERO_H + 6;
    h.vy = Math.max(h.vy, 0);
    if (h.on >= 0) {
      h.dropFrom = h.on;
      h.dropTime = 0.15;
      h.on = -1;
    }
  }

  // 7. 影子只有顶边托人。按相对运动判断，所以影子扫上来也能接住人
  if (h.on >= 0) {
    const at = h.on * 4;
    if (Math.abs(h.x - cur[at]) > cur[at + 2] / 2 + HERO_HW * 0.7) {
      leaveFloor(world, h.liftX, clamp(h.liftY, -LIFT_CAP, 300));
    }
  }
  if (h.on === -1 && pool < 0) {
    let best = -1;
    let top = Infinity;
    for (let i = 0; i < shades.length; i++) {
      if (!isFloor(shades[i]) || (h.dropTime > 0 && h.dropFrom === i)) continue;
      const at = i * 4;
      if (Math.abs(h.x - cur[at]) > cur[at + 2] / 2 + HERO_HW * 0.7) continue;
      if (feetBefore <= prev[at + 1] + 5 && h.y >= cur[at + 1] && cur[at + 1] < top) {
        const rise = (cur[at + 1] - prev[at + 1]) / STEP;
        if (h.vy < rise - 1) continue;
        best = i;
        top = cur[at + 1];
      }
    }
    if (best >= 0) {
      const at = best * 4;
      const vx = clamp((cur[at] - prev[at]) / STEP, -SIDE_CAP, SIDE_CAP);
      const vy = Math.max((cur[at + 1] - prev[at + 1]) / STEP, -LIFT_CAP);
      touchDown(world, h.vy, vy);
      h.on = best;
      h.y = cur[at + 1];
      h.vx -= vx;
      h.vy = 0;
      h.liftX = vx;
      h.liftY = vy;
      h.launched = false;
    }
  } else if (h.on === -2) {
    h.liftX = h.liftY = 0;
  }
}

function touchDown(world: World, vy: number, floorVy: number) {
  const h = world.hero;
  const hit = vy - floorVy;
  if (h.airTime < 0.05 && hit < 200) return;
  // 掉了好一阵才被扫过来的影子接住，值得单独响一声
  const caught = h.airTime > 0.45 && vy > 420 && Math.abs(world.lamp.vx) + Math.abs(world.lamp.vy) > 350;
  world.events.push({ kind: caught ? 'catch' : 'land', x: h.x, y: h.y, power: clamp(hit / 1100, 0.05, 1) });
}

function moveChase(world: World) {
  const c = world.room.chase;
  if (!c) return;
  const h = world.hero;
  if (world.t - world.began > (c.delay ?? 1.2)) {
    const slack = c.slack ?? 900;
    const speed = c.speed * (1 + (c.ramp ? (world.t - world.began) / c.ramp : 0));
    if (c.dir === 'right') world.chaseAt = Math.max(world.chaseAt + speed * STEP, h.x - slack);
    else world.chaseAt = Math.min(world.chaseAt - speed * STEP, h.y + slack);
  }
  const lamp = c.dir === 'right' ? world.lamp.x : world.lamp.y;
  const g = c.g * (world.lamp.press ? 1.35 : 1);
  const line = world.chaseAt + g * clamp(world.chaseAt - lamp, -600, 600);
  world.chaseLine += (line - world.chaseLine) * (1 - Math.exp(-10 * STEP));
  if (c.dir === 'right' ? h.x - HERO_HW < world.chaseLine : h.y > world.chaseLine) die(world, 'chase');
}

function touchThings(world: World) {
  const h = world.hero;
  const { room, cur } = world;
  const mid = h.y - HERO_H / 2;
  for (let i = 0; i < room.shades.length; i++) {
    if (room.shades[i].kind !== 'thorn') continue;
    const at = i * 4;
    // 判定比画出来的刺小一圈，擦边算玩家赢
    const hw = cur[at + 2] / 2 - 9;
    const top = cur[at + 1] + 9;
    const bottom = cur[at + 1] + cur[at + 3] - 9;
    if (Math.abs(h.x - cur[at]) < hw + HERO_HW * 0.6 && h.y - 4 > top && h.y - HERO_H + 7 < bottom) die(world, 'thorn');
  }
  if (h.y > room.h + 90) die(world, 'fall');
  if (inLight(world, h.x, mid)) h.dark = Math.max(0, h.dark - STEP / 0.35);
  else {
    h.dark += STEP / DARK_SECONDS;
    if (h.dark >= 1) die(world, 'dark');
  }
  if (world.status !== 'play') return;
  if (!world.star && Math.hypot(h.x - room.star[0], mid - room.star[1]) < 42) {
    world.star = true;
    world.events.push({ kind: 'star', x: room.star[0], y: room.star[1], power: 1 });
  }
  room.oils?.forEach(([x, y], i) => {
    if (world.oilTaken[i] || Math.hypot(h.x - x, mid - y) > 46) return;
    world.oilTaken[i] = true;
    world.oilLeft = Math.min(1, world.oilLeft + 0.32);
    world.events.push({ kind: 'oil', x, y, power: 1 });
  });
  room.marks?.forEach(([x, y], i) => {
    if (i <= world.mark || Math.hypot(h.x - x, h.y - y) > 70 || h.on === -1) return;
    world.mark = i;
    world.oilLeft = 1;
    world.events.push({ kind: 'mark', x, y: y - 40, power: 1 });
  });
  if (Math.hypot(h.x - room.exit[0], mid - (room.exit[1] - 34)) < 44) {
    world.status = 'won';
    world.events.push({ kind: 'exit', x: room.exit[0], y: room.exit[1], power: 1 });
  }
}

export function step(world: World, input: Input) {
  if (world.status !== 'play') return;
  world.t += STEP;
  const { room, hero } = world;
  if (room.burn) world.oilLeft = Math.max(0.5, world.oilLeft - room.burn * STEP);
  moveLamp(world, input);
  moveMoths(world);
  projectAll(world);
  moveHero(world, input);
  moveChase(world);
  touchThings(world);
  const ease = 1 - Math.exp(-4.5 * STEP);
  world.camX += (clamp(hero.x - VIEW_W / 2 + hero.vx * 0.15, 0, room.w - VIEW_W) - world.camX) * ease;
  world.camY += (clamp(hero.y - VIEW_H * 0.58, 0, room.h - VIEW_H) - world.camY) * ease;
}
