// 单位为米、秒，纵轴向下。输入与影子回放都以同一物理帧计时。
export const HZ = 120;
export const courses = [
  { name: '松针山谷', seed: 807, hills: 14, target: 38, stars: 85 },
  { name: '落日峡湾', seed: 903, hills: 19, target: 53, stars: 114 },
  { name: '极光之巅', seed: 174, hills: 24, target: 58, stars: 138 },
];
export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

type Hill = { x: number; length: number; depth: number; low: number; flag: number };
type Star = { x: number; y: number };
export type Track = { hills: Hill[]; stars: Star[]; finish: number; id: number };

export function makeTrack(id: number): Track {
  const course = courses[id];
  const roll = random(course.seed);
  const hills: Hill[] = [];
  const stars: Star[] = [];
  let x = 0;
  for (let i = 0; i < course.hills; i++) {
    const length =
      i === 0 ? 62 : Math.round(58 + roll() * 16 + (id === 1 ? 13 : id === 2 ? ((i % 3) - 1) * 14 : 0));
    const depth = i === 0 ? 12 : length * (0.15 + roll() * 0.07);
    const low = i === 0 ? 0.54 : 0.48 + roll() * (0.09 + id * 0.035);
    hills.push({ x, length, depth, low, flag: x + length * (low + 0.22) });
    x += length;
  }
  const track = { id, hills, stars, finish: x };
  for (const h of hills) {
    // 谷底的入门星与山脊上的抛物线，给出起跳与俯冲的参照物。
    for (const f of [0.21, 0.3, 0.39]) {
      const sx = h.x + h.length * f;
      stars.push({ x: sx, y: surface(track, sx).y - 2 });
    }
    const high = 6 + id * 2 + roll() * 5;
    for (let j = -2; j <= 2; j++) {
      const sx = h.x + h.length + j * 4.6;
      if (sx <= x) stars.push({ x: sx, y: -high + 0.95 * j * j });
    }
  }
  return track;
}

export function surface(track: Track, x: number) {
  if (x < 0 || x >= track.finish) return { y: 0, slope: 0, phase: 0, flag: -Infinity };
  let lo = 0;
  let hi = track.hills.length;
  while (lo + 1 < hi) {
    const m = (lo + hi) >> 1;
    if (track.hills[m].x <= x) lo = m;
    else hi = m;
  }
  const h = track.hills[lo];
  const phase = (x - h.x) / h.length;
  const up = phase > h.low;
  const k = Math.PI / (h.length * (up ? 1 - h.low : h.low));
  const angle = (x - h.x - h.low * h.length) * k;
  return {
    y: h.depth * 0.5 * (1 + Math.cos(angle)),
    slope: -h.depth * 0.5 * k * Math.sin(angle),
    phase,
    flag: x - h.flag,
  };
}

export type EventKind = 'star' | 'rush' | 'jump' | 'perfect' | 'land' | 'bump' | 'finish';
export function newRun(track: Track) {
  return {
    track,
    x: 0,
    y: 0,
    vx: 13,
    vy: 0,
    tick: 0,
    ground: true,
    held: false,
    power: 0,
    stars: 0,
    cursor: 0,
    caught: new Set<number>(),
    rush: 0,
    fuel: 0,
    perfect: 0,
    chain: 0,
    jumps: 0,
    air: 0,
    inputs: [] as number[],
    events: [] as EventKind[],
    finished: false,
  };
}
export type Run = ReturnType<typeof newRun>;
const dt = 1 / HZ;
export const TANK = 8;
export const BURST = HZ * 4;
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function step(r: Run, held: boolean) {
  r.events.length = 0;
  if (r.finished) return;
  if (held !== r.held) r.inputs.push(r.tick);
  const hill = surface(r.track, r.x);
  const boost = r.rush > 0;
  if (boost) r.rush--;
  if (r.ground && r.held && !held && r.power > 0.15) {
    const lift = clamp(-hill.slope, -0.3, 0.65);
    r.vy = Math.min(hill.slope * r.vx - 7, -(6 + 10 * r.power + lift * 18));
    r.vx += Math.max(0, lift) * 3;
    r.ground = false;
    r.air = 0;
    r.power = 0;
    r.jumps++;
    r.events.push('jump');
  }
  r.held = held;
  if (r.ground) {
    const slope = clamp(hill.slope, -0.75, 0.75);
    // 压板时下坡能攒动量，但硬顶上坡会减速。
    r.vx += ((held ? 26 : 10) * slope + ((held ? 15 : 12) - r.vx) * 0.54) * dt;
    r.power = held ? Math.min(1, r.power + dt * (1.25 + slope)) : 0;
  } else {
    r.air++;
    r.vy += (held ? 85 : 25) * dt;
    r.vx -= 0.6 * dt;
  }
  if (boost) r.vx += Math.max(0, 39 - r.vx) * 3 * dt;
  r.vx = clamp(r.vx, 9, boost ? 42 : 34);
  r.x = Math.min(r.track.finish, r.x + r.vx * dt);
  const next = surface(r.track, r.x);
  r.y += r.vy * dt;
  if (!r.ground && r.y >= next.y) {
    r.ground = true;
    if (next.slope > 0.14 && r.air > HZ * 0.45) {
      r.chain++;
      r.perfect++;
      r.vx += 3 + Math.min(r.chain, 3);
      r.events.push('perfect');
    } else if (next.slope < -0.12) {
      r.vx *= boost ? 0.94 : 0.68;
      r.chain = 0;
      r.events.push('bump');
    } else {
      r.chain = 0;
      r.events.push('land');
    }
  }
  if (r.ground) {
    r.y = next.y;
    r.vy = next.slope * r.vx;
  }

  const stars = r.track.stars;
  while (r.cursor < stars.length && stars[r.cursor].x < r.x - 12) r.cursor++;
  for (let i = r.cursor; i < stars.length && stars[i].x < r.x + 12; i++) {
    if (r.caught.has(i)) continue;
    const s = stars[i];
    if (Math.hypot(r.x - s.x, r.y - 1.4 - s.y) > (boost ? 11 : 3.8)) continue;
    r.caught.add(i);
    r.stars++;
    r.events.push('star');
    if (!r.rush && ++r.fuel === TANK) {
      r.fuel = 0;
      r.rush = BURST;
      r.events.push('rush');
    }
  }
  r.tick++;
  if (r.x >= r.track.finish) {
    r.finished = true;
    r.events.push('finish');
  }
}

export function medals(r: Run) {
  const course = courses[r.track.id];
  return [r.finished, r.finished && r.stars >= course.stars, r.finished && r.tick <= course.target * HZ];
}
export const time = (tick: number) => (tick / HZ).toFixed(2);
