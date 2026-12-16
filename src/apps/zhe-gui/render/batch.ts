import * as T from 'three';
import type { Seg } from '../render.ts';

const tau = Math.PI * 2;

export function rand(n: number) {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

// 每个实例只写三个 vec4，落花、叶片和金屑共用一个材质。
export class Flowers extends T.InstancedBufferGeometry {
  private data = new T.InstancedInterleavedBuffer(new Float32Array(32768 * 12), 12).setUsage(T.DynamicDrawUsage);
  private cursor = 0;
  constructor() {
    super();
    this.setAttribute(
      'position',
      new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3),
    );
    this.setAttribute('uv', new T.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
    this.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [i, key] of ['box', 'params', 'tint'].entries())
      this.setAttribute(key, new T.InterleavedBufferAttribute(this.data, 4, i * 4));
  }
  put(
    x: number,
    y: number,
    w: number,
    h: number,
    angle: number,
    slot: number,
    light: number,
    wind: number,
    red = 1,
    green = 1,
    blue = 1,
    alpha = 1,
  ) {
    if (this.cursor >= this.data.array.length) return;
    const a = this.data.array;
    let i = this.cursor;
    a[i++] = x;
    a[i++] = y;
    a[i++] = w;
    a[i++] = h;
    a[i++] = angle;
    a[i++] = slot;
    a[i++] = light;
    a[i++] = wind;
    a[i++] = red;
    a[i++] = green;
    a[i++] = blue;
    a[i++] = alpha;
    this.cursor = i;
  }
  cluster(s: Seg, time: number, alpha = 1, turn = 0, health = 1) {
    const { x1: x, y1: y, r, light: l, kind, id } = s;
    if (r < 1) return;
    const silver = kind === 'silver',
      red = kind === 'red';
    const power = Math.min(1, l);
    const rustle = Math.sin(time * 1.5 + id) * 0.039;
    const seed = id * 137;
    // 各簇有固定的轮生分布，风只移动茎与叶尖，不改变开花位置。
    this.put(
      x,
      y,
      r * 3.5,
      r * 3.5,
      0,
      10,
      1,
      0,
      silver ? 0.62 : 1,
      red ? 0.32 : 0.76,
      silver ? 1 : 0.32,
      alpha * (0.22 * power * health),
    );
    this.put(x, y + r * 0.12, r * 2.63, r * 2.13, 0, 10, 1, 0, 0.015, 0.028, 0.047, alpha * 0.92);
    for (let i = 0; i < 3; i++) {
      const a = turn + id * 1.69 + (tau * (i + rand(seed + i) * 0.43)) / 3;
      const size = r * (1.12 + 0.49 * rand(seed - i));
      const d = r * (0.48 + rand(seed + i * 12) * 0.11);
      this.put(
        x + Math.cos(a) * d,
        y + Math.sin(a) * d * 0.84,
        size * (0.86 + 0.39 * rand(id * 21 - i)),
        size * (0.59 + 0.39 * rand(seed + i)),
        a + 1.57 + rustle,
        (id + i) % 4,
        l,
        size * 0.057,
        1,
        1,
        1,
        alpha,
      );
    }
    // 外圈几枝斜出，中间用大小不同的四瓣花错开花心。
    const slots = r / (0.76 + 0.24 * health) > 32 ? 12 : 8;
    const count = 2 + Math.round((slots - 2) * health);
    for (let i = 0; i < count; i++) {
      const a = turn + id * 1.27 + i * 2.39996 + rand(seed + i) * 0.74;
      const clump = i < 2;
      const d =
        r *
        (clump
          ? 0.31 + 0.11 * rand(i + seed)
          : Math.sqrt((slots - i) / slots) * (0.65 + 0.2 * rand(seed + i * 2)));
      const fx = x + Math.cos(a) * d * 1.095,
        fy = y + Math.sin(a) * d * (0.68 + 0.23 * rand(id + 61));
      const size = r * (clump ? 1.31 * (i === 1 ? 0.32 + 0.68 * health : 1) : 0.397 + 0.124 * rand(seed - i));
      this.put(
        fx,
        fy,
        size * (0.92 + 0.32 * rand(seed - i + 376)),
        size * (0.74 + 0.29 * rand(seed + i + 81)),
        a + rustle + rand(i * 29) * 1.6,
        clump ? 4 + ((id + i) % 4) : 8,
        l,
        size * 0.047,
        silver ? 0.82 : red ? 0.93 : kind === 'moon' ? 0.56 : 1,
        silver ? 1 : red ? 0.25 : 1,
        silver ? 1.24 : red ? 0.074 : kind === 'moon' ? 0.86 : 1,
        alpha,
      );
      const shimmer = Math.sin(time * 2.8 + seed + i * 9.1);
      if (i % 5 === 1 && shimmer > 0.85 && power > 0.54) {
        const width = (shimmer - 0.85) * Math.min(r * 2, 116);
        this.put(fx, fy, width, width * 1.25, 0.1, 9, 1, 0, 1, 0.98, 0.85, alpha);
      }
    }
  }
  flush() {
    this.instanceCount = this.cursor / 12;
    this.data.clearUpdateRanges();
    this.data.addUpdateRange(0, this.cursor);
    this.data.needsUpdate = true;
    this.cursor = 0;
  }
}

// 立枝和坠枝共用弯曲的中心线。
// 枝的侧边起伏与粗细系数只取决于编号和细分数。转动、坠落时复用同一截面。
function profile(id: number, steps: number) {
  const trunk = id === 0,
    seed = id * 3.74;
  return Array.from({ length: steps + 1 }, (_, j) => {
    const t = j / steps,
      u = 1 - t;
    const bow = trunk
      ? -0.32 * Math.sin(t * 7.32) + 0.017 * Math.sin(t * 16.5)
      : 0.066 * Math.sin(t * 8 + seed) + 0.018 * Math.sin(t * 19 + seed);
    const knot = (trunk ? 0.079 : 0.03) * Math.exp(-(((t - 0.43) * 15) ** 2));
    const radius = (side: number) => {
      const uneven = 0.026 * Math.sin(t * 18 + seed + side) + 0.025 * rand(seed + j + side);
      return (0.46 + uneven + knot + (trunk ? 0.14 * u ** 8 : 0)) * (1 - 0.67 * t ** 32);
    };
    return {
      t,
      bow: Math.sin(Math.PI * t) * bow,
      left: radius(-1),
      right: radius(1),
      cap: t ** 15 * 0.35 - (trunk ? 0 : u ** 15 * 0.3),
    };
  });
}
function onBranch(s: Seg, t: number, bow: number) {
  const trunk = s.id === 0,
    u = 1 - t;
  const dx = u * (s.cx - s.x0) + t * (s.x1 - s.cx);
  const dy = u * (s.cy - s.y0) + t * (s.y1 - s.cy);
  const inv = 1 / Math.max(0.1, Math.hypot(dx, dy));
  // 主干按水平截面放样，避免粗干在急弯内侧翻面。

  const nx = trunk ? 1 : -dy * inv,
    ny = trunk ? 0 : dx * inv;
  const width = s.w0 * u + s.w1 * t;
  const bend = (trunk ? Math.min(width, (s.y0 - s.y1) * 0.39) : width) * bow;
  const x = u * u * s.x0 + 2 * u * t * s.cx + t * t * s.x1 + nx * bend;
  const y = u * u * s.y0 + 2 * u * t * s.cy + t * t * s.y1 + ny * bend;
  return { x, y, nx, ny, width };
}

export class Branches extends T.BufferGeometry {
  private data = new T.InterleavedBuffer(new Float32Array(65536 * 9), 9).setUsage(T.DynamicDrawUsage);
  private profiles = new Map<number, ReturnType<typeof profile>>();
  private count = 0;
  private indices = 0;
  constructor() {
    super();
    this.setAttribute('position', new T.InterleavedBufferAttribute(this.data, 3, 0));
    this.setAttribute('uv', new T.InterleavedBufferAttribute(this.data, 2, 3));
    this.setAttribute('fiber', new T.InterleavedBufferAttribute(this.data, 4, 5));
    this.setIndex(new T.BufferAttribute(new Uint16Array(65536 * 3), 1).setUsage(T.DynamicDrawUsage));
  }

  add(s: Seg, moon: number, alpha = 1) {
    const trunk = s.id === 0;
    const steps = trunk ? 70 : s.w0 > 8 ? 35 : 15;
    if (this.count + 2 * (steps + 1) > 65536) return;
    const data = this.data.array,
      index = this.index!.array;
    const mx = Math.cos(moon),
      my = -Math.sin(moon);
    const seed = s.id * 3.74;
    let lastX = s.x0,
      lastY = s.y0;
    const key = s.id * 100 + steps;
    let sections = this.profiles.get(key);
    if (!sections) {
      sections = profile(s.id, steps);
      this.profiles.set(key, sections);
    }
    for (let j = 0; j <= steps; j++) {
      const part = sections[j],
        t = part.t;
      const { x, y, nx, ny, width } = onBranch(s, t, part.bow);
      const first = this.count;
      const facing =
        trunk && j
          ? ((lastY - y) * mx + (x - lastX) * my) / Math.max(0.01, Math.hypot(lastY - y, x - lastX))
          : nx * mx + ny * my;
      lastX = x;
      lastY = y;
      const cap = part.cap * width;
      for (let side = -1; side <= 1; side += 2) {
        const radius = width * (side < 0 ? part.left : part.right);
        let offset = this.count++ * 9;
        data[offset++] = x + side * nx * radius + ny * cap;
        data[offset++] = y + side * ny * radius - nx * cap;
        data[offset++] = 0;
        data[offset++] = side;
        data[offset++] = t;
        data[offset++] = width;
        data[offset++] = facing;
        data[offset++] = seed;
        data[offset++] = alpha;
      }
      if (!j) continue;
      index[this.indices++] = first - 2;
      index[this.indices++] = first - 1;
      index[this.indices++] = first;
      index[this.indices++] = first;
      index[this.indices++] = first - 1;
      index[this.indices++] = first + 1;
    }
  }

  flush() {
    const idx = this.index!;
    idx.clearUpdateRanges();
    idx.addUpdateRange(0, this.indices);
    idx.needsUpdate = true;
    this.data.clearUpdateRanges();
    this.data.addUpdateRange(0, this.count * 9);
    this.data.needsUpdate = true;
    this.setDrawRange(0, this.indices);
    this.indices = this.count = 0;
  }
}
