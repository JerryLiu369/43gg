import { CELL, type Beach } from './beach.ts';

export type TowerKind = 'keep' | 'tower';

export interface TowerSpec {
  x: number;
  y: number;
  /** 半径（格） */
  r: number;
  /** 塔身高度（米） */
  height: number;
  kind: TowerKind;
}

export interface Tower extends TowerSpec {
  id: number;
  base: number;
  hp: number;
  fallen: boolean;
  /** 倾倒方向（单位向量）与幅度 */
  leanX: number;
  leanY: number;
  /** 倒塌后经过的秒数，用来播放坍落 */
  fallT: number;
  /** 最近一秒受到的损伤，给界面闪动用 */
  hurt: number;
  /** 各类损伤来源，用于提示玩家：0 浪打、1 掏空、2 泡软 */
  cause: [number, number, number];
}

export interface TowerEvent {
  type: 'crack' | 'fall';
  tower: Tower;
  cause: 'wave' | 'undercut' | 'soak';
}

function footprint(t: TowerSpec, beach: Beach, pad: number) {
  const cells: { i: number; d: number; dx: number; dy: number }[] = [];
  const R = t.r + pad;
  for (let y = Math.floor(t.y - R); y <= Math.ceil(t.y + R); y++) {
    for (let x = Math.floor(t.x - R); x <= Math.ceil(t.x + R); x++) {
      if (x < 0 || y < 0 || x >= beach.nx || y >= beach.ny) continue;
      const dx = x - t.x;
      const dy = y - t.y;
      const d = Math.hypot(dx, dy);
      if (d <= R) cells.push({ i: y * beach.nx + x, d, dx, dy });
    }
  }
  return cells;
}

/** 放下城堡：塔基压平、标记为实体，返回塔列表。 */
export function placeTowers(beach: Beach, specs: readonly TowerSpec[]): Tower[] {
  return specs.map((spec, id) => {
    const cells = footprint(spec, beach, 0.6).filter(c => c.d <= spec.r + 0.25);
    let base = 0;
    for (const c of cells) base += beach.b[c.i];
    base /= Math.max(1, cells.length);
    for (const c of cells) {
      beach.b[c.i] = base;
      beach.solid[c.i] = 1;
      beach.cap[c.i] = base + spec.height;
      beach.h[c.i] = 0;
    }
    // 塔脚一圈拍实的半湿沙
    for (const c of footprint(spec, beach, 1.8)) {
      if (beach.solid[c.i]) continue;
      const t = 1 - (c.d - spec.r) / 1.8;
      beach.b[c.i] = Math.max(beach.b[c.i], base - 0.004 + 0.01 * t);
      beach.c[c.i] = 1;
      beach.m[c.i] = Math.max(beach.m[c.i], 0.5);
    }
    return {
      ...spec,
      id,
      base,
      hp: 1,
      fallen: false,
      leanX: 0,
      leanY: 0,
      fallT: 0,
      hurt: 0,
      cause: [0, 0, 0],
    };
  });
}

/** 塔受损：浪直接拍打、塔脚被掏空、塔脚被泡透。 */
export function updateTowers(beach: Beach, towers: Tower[], dt: number, enabled: boolean): TowerEvent[] {
  const events: TowerEvent[] = [];
  const { b, m, ux, uy } = beach;
  const h = beach.h;
  for (const t of towers) {
    if (t.fallen) {
      t.fallT += dt;
      continue;
    }
    t.hurt = Math.max(0, t.hurt - dt * 1.5);
    if (!enabled) continue;
    const ring = footprint(t, beach, 1.7).filter(c => c.d > t.r + 0.25);
    let under = 0;
    let water = 0;
    let soak = 0;
    let vx = 0;
    let vy = 0;
    for (const c of ring) {
      const u = Math.max(0, t.base - 0.012 - b[c.i]);
      const hw = h[c.i];
      const sp2 = ux[c.i] * ux[c.i] + uy[c.i] * uy[c.i];
      const w = hw > 0.004 ? Math.min(0.06, hw) * (0.12 + Math.min(sp2, 2.2)) : 0;
      const s = m[c.i] > 0.95 ? 1 : 0;
      under += u;
      water += w;
      soak += s;
      const k = u * 5 + w * 9 + s * 0.05;
      vx += (c.dx / (c.d || 1)) * k;
      vy += (c.dy / (c.d || 1)) * k;
    }
    const n = Math.max(1, ring.length);
    under /= n;
    water /= n;
    soak /= n;
    const toughness = t.kind === 'keep' ? 0.62 : 1;
    const dU = 5.5 * under;
    const dW = 9 * water;
    const dS = 0.06 * soak * soak;
    const dmg = (dU + dW + dS) * toughness * dt;
    if (dmg > 0) {
      const before = t.hp;
      t.hp -= dmg;
      t.cause[0] += dW * dt;
      t.cause[1] += dU * dt;
      t.cause[2] += dS * dt;
      t.hurt = Math.min(1, t.hurt + dmg * 6);
      const len = Math.hypot(vx, vy);
      if (len > 1e-6) {
        // 塔朝损伤最重的一侧歪
        const a = 0.15;
        t.leanX = t.leanX * (1 - a) + (vx / len) * a;
        t.leanY = t.leanY * (1 - a) + (vy / len) * a;
      }
      const cause = dominant(t.cause);
      if (Math.floor(before * 3) !== Math.floor(t.hp * 3) && t.hp > 0) {
        events.push({ type: 'crack', tower: t, cause });
      }
      if (t.hp <= 0) {
        t.hp = 0;
        collapse(beach, t);
        events.push({ type: 'fall', tower: t, cause });
      }
    }
  }
  return events;
}

function dominant(c: [number, number, number]): TowerEvent['cause'] {
  if (c[0] >= c[1] && c[0] >= c[2]) return 'wave';
  return c[1] >= c[2] ? 'undercut' : 'soak';
}

/** 塔倒成一堆湿沙，压回高度场。 */
export function collapse(beach: Beach, t: Tower) {
  t.fallen = true;
  t.fallT = 0;
  const len = Math.hypot(t.leanX, t.leanY) || 1;
  const ox = (t.leanX / len) * t.r * 0.8;
  const oy = (t.leanY / len) * t.r * 0.8;
  const spread = t.r + 2.2;
  const volume = Math.PI * t.r * t.r * t.height * 0.6; // 以格为面积单位
  // 圆锥：体积 = π R² H / 3
  const peak = (3 * volume) / (Math.PI * spread * spread);
  for (const c of footprint(t, beach, 0.6)) beach.solid[c.i] = 0;
  const cx = t.x + ox;
  const cy = t.y + oy;
  for (let y = Math.floor(cy - spread); y <= Math.ceil(cy + spread); y++) {
    for (let x = Math.floor(cx - spread); x <= Math.ceil(cx + spread); x++) {
      if (x < 0 || y < 0 || x >= beach.nx || y >= beach.ny) continue;
      const i = y * beach.nx + x;
      if (beach.solid[i] || beach.rock[i]) continue;
      const d = Math.hypot(x - cx, y - cy);
      if (d > spread) continue;
      const add = peak * (1 - d / spread);
      beach.b[i] += add;
      beach.cap[i] = 0;
      beach.m[i] = Math.max(beach.m[i], 0.8);
      beach.c[i] = 0.25;
      beach.dist[i] = 1;
    }
  }
}

export function towerTopWorld(t: Tower) {
  return { x: t.x * CELL, y: t.base + t.height, z: t.y * CELL };
}
