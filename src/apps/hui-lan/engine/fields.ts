// 波场与墨场：同一张 128×128 网格。
// 波场用二维波动方程（高度 h + 速度 v），自然产生传播、反射与干涉；
// 墨场是密度扩散场，波峰经过时被「洗」淡。渲染层直接读取数组。

import { GRID_N, WORLD } from './types.ts';

export class WaveField {
  readonly n = GRID_N;
  readonly cell = WORLD / GRID_N;
  h: Float32Array;
  v: Float32Array;
  private h2: Float32Array;
  private v2: Float32Array;
  mask: Uint8Array; // 1 = 荷叶 / 岩石等反射障碍（固定边界）

  constructor(obstacles: ReadonlyArray<{ x: number; y: number; r: number }> = []) {
    const n = this.n;
    this.h = new Float32Array(n * n);
    this.v = new Float32Array(n * n);
    this.h2 = new Float32Array(n * n);
    this.v2 = new Float32Array(n * n);
    this.mask = new Uint8Array(n * n);
    for (const o of obstacles) {
      const cx = o.x / this.cell;
      const cy = o.y / this.cell;
      const cr = o.r / this.cell;
      const x0 = Math.max(1, Math.floor(cx - cr - 1));
      const x1 = Math.min(n - 2, Math.ceil(cx + cr + 1));
      const y0 = Math.max(1, Math.floor(cy - cr - 1));
      const y1 = Math.min(n - 2, Math.ceil(cy + cr + 1));
      for (let iy = y0; iy <= y1; iy++) {
        for (let ix = x0; ix <= x1; ix++) {
          const dx = ix + 0.5 - cx;
          const dy = iy + 0.5 - cy;
          if (dx * dx + dy * dy <= cr * cr) this.mask[iy * n + ix] = 1;
        }
      }
    }
  }

  clear(): void {
    this.h.fill(0);
    this.v.fill(0);
  }

  /**
   * 推进 dt 秒；内部拆成 sub 个稳定子步。speedWorld 为世界单位/秒。
   * 每个子步用独立缓冲整体计算，避免原地更新混用新旧值造成数值爆炸。
   */
  advance(dt: number, speedWorld: number, dampRate: number, sub = 4): void {
    const n = this.n;
    const mask = this.mask;
    const sdt = dt / sub;
    const c = (speedWorld * sdt) / this.cell;
    const c2 = c * c;
    const damp = Math.exp(-dampRate * sdt);
    for (let s = 0; s < sub; s++) {
      const oldH = this.h;
      const oldV = this.v;
      const newH = this.h2;
      const newV = this.v2;
      for (let iy = 1; iy < n - 1; iy++) {
        const row = iy * n;
        for (let ix = 1; ix < n - 1; ix++) {
          const i = row + ix;
          if (mask[i]) {
            newH[i] = 0;
            newV[i] = 0;
            continue;
          }
          const lap = oldH[i - 1] + oldH[i + 1] + oldH[i - n] + oldH[i + n] - 4 * oldH[i];
          let nv = (oldV[i] + c2 * lap) * damp;
          if (nv > 120) nv = 120;
          else if (nv < -120) nv = -120;
          newV[i] = nv;
          let nh = oldH[i] + nv;
          if (nh > 160) nh = 160;
          else if (nh < -160) nh = -160;
          newH[i] = nh;
        }
      }
      // 交换缓冲：本步结果成为下一步输入，旧缓冲留作下一子步的输出
      this.h = newH;
      this.v = newV;
      this.h2 = oldH;
      this.v2 = oldV;
    }
  }

  /** 在世界坐标 (wx,wy) 注入一道高斯环波。 */
  addRing(wx: number, wy: number, r0: number, amp: number, width: number): void {
    const n = this.n;
    const cell = this.cell;
    const cx = wx / cell;
    const cy = wy / cell;
    const r0g = r0 / cell;
    const wg = Math.max(1.2, width / cell);
    const reach = Math.ceil(r0g + wg * 3);
    const x0 = Math.max(1, Math.floor(cx - reach));
    const x1 = Math.min(n - 2, Math.ceil(cx + reach));
    const y0 = Math.max(1, Math.floor(cy - reach));
    const y1 = Math.min(n - 2, Math.ceil(cy + reach));
    for (let iy = y0; iy <= y1; iy++) {
      for (let ix = x0; ix <= x1; ix++) {
        const i = iy * n + ix;
        if (this.mask[i]) continue;
        const dx = ix + 0.5 - cx;
        const dy = iy + 0.5 - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const d = dist - r0g;
        const g = Math.exp(-(d * d) / (2 * wg * wg));
        this.h[i] += amp * g;
      }
    }
  }

  /** 世界坐标处的波高与梯度（梯度单位：波高/世界单位）。 */
  sample(wx: number, wy: number): { h: number; gx: number; gy: number } {
    const n = this.n;
    const cell = this.cell;
    let gx = wx / cell - 0.5;
    let gy = wy / cell - 0.5;
    let ix = Math.floor(gx);
    let iy = Math.floor(gy);
    const fx = gx - ix;
    const fy = gy - iy;
    ix = Math.max(1, Math.min(n - 3, ix));
    iy = Math.max(1, Math.min(n - 3, iy));
    const i00 = iy * n + ix;
    const h00 = this.h[i00];
    const h10 = this.h[i00 + 1];
    const h01 = this.h[i00 + n];
    const h11 = this.h[i00 + n + 1];
    const hv = h00 * (1 - fx) * (1 - fy) + h10 * fx * (1 - fy) + h01 * (1 - fx) * fy + h11 * fx * fy;
    // 中心差分梯度（格），再换算到世界单位
    const ggx = (this.h[i00 + 1] - this.h[i00 - 1] + this.h[i00 + n + 1] - this.h[i00 + n - 1]) * 0.25;
    const ggy = (this.h[i00 + n] - this.h[i00 - n] + this.h[i00 + n + 1] - this.h[i00 - n + 1]) * 0.25;
    return { h: hv, gx: ggx / cell, gy: ggy / cell };
  }

  /** 某世界点附近是否有超过阈值的波峰（用于封眼 / 伤敌的离散判定）。 */
  crestAt(wx: number, wy: number, radius: number, threshold: number): boolean {
    const n = this.n;
    const cell = this.cell;
    const cx = wx / cell;
    const cy = wy / cell;
    const cr = radius / cell;
    const x0 = Math.max(1, Math.floor(cx - cr));
    const x1 = Math.min(n - 2, Math.ceil(cx + cr));
    const y0 = Math.max(1, Math.floor(cy - cr));
    const y1 = Math.min(n - 2, Math.ceil(cy + cr));
    for (let iy = y0; iy <= y1; iy++) {
      for (let ix = x0; ix <= x1; ix++) {
        const dx = ix + 0.5 - cx;
        const dy = iy + 0.5 - cy;
        if (dx * dx + dy * dy > cr * cr) continue;
        if (this.h[iy * n + ix] >= threshold) return true;
      }
    }
    return false;
  }
}

export interface InkEmitter {
  x: number;
  y: number;
  r: number;
  rate: number; // 每秒最大墨量
}

export class InkField {
  readonly n = GRID_N;
  readonly cell = WORLD / GRID_N;
  d: Float32Array;

  constructor() {
    this.d = new Float32Array(GRID_N * GRID_N);
  }

  clear(): void {
    this.d.fill(0);
  }

  step(
    dt: number,
    emitters: ReadonlyArray<InkEmitter>,
    wave: WaveField,
    diffuse: number,
    wash: number,
  ): void {
    const n = this.n;
    const d = this.d;
    const h = wave.h;
    const mask = wave.mask;
    const frame = dt * 60;

    // 1) 墨眼渗出（径向衰减）
    for (const e of emitters) {
      const cx = e.x / this.cell;
      const cy = e.y / this.cell;
      const cr = e.r / this.cell;
      const x0 = Math.max(0, Math.floor(cx - cr));
      const x1 = Math.min(n - 1, Math.ceil(cx + cr));
      const y0 = Math.max(0, Math.floor(cy - cr));
      const y1 = Math.min(n - 1, Math.ceil(cy + cr));
      for (let iy = y0; iy <= y1; iy++) {
        for (let ix = x0; ix <= x1; ix++) {
          const dx = (ix + 0.5 - cx) / cr;
          const dy = (iy + 0.5 - cy) / cr;
          const dist2 = dx * dx + dy * dy;
          if (dist2 > 1) continue;
          const i = iy * n + ix;
          const fall = 1 - dist2;
          d[i] = Math.min(1, d[i] + e.rate * dt * (0.35 + 0.65 * fall));
        }
      }
    }

    // 2) 扩散（显式五点格式，系数受限稳定）
    const k = Math.min(0.22, diffuse * frame * 0.16);
    const next = d; // 原地更新会有方向偏差；用临时缓冲
    const tmp = InkField.tmp ?? (InkField.tmp = new Float32Array(n * n));
    tmp.set(d);
    for (let iy = 1; iy < n - 1; iy++) {
      const row = iy * n;
      for (let ix = 1; ix < n - 1; ix++) {
        const i = row + ix;
        if (mask[i]) {
          tmp[i] = d[i] * 0.985; // 荷叶下墨略积
          continue;
        }
        const avg = (d[i - 1] + d[i + 1] + d[i - n] + d[i + n]) * 0.25;
        tmp[i] = d[i] + k * (avg - d[i]);
      }
    }
    d.set(tmp);

    // 3) 波峰洗墨
    if (wash > 0) {
      for (let i = 0; i < d.length; i++) {
        const wh = Math.abs(h[i]);
        if (wh > 2.5 && d[i] > 0.001) {
          d[i] *= Math.exp(-wash * wh * frame);
          if (d[i] < 0.002) d[i] = 0;
        }
      }
    }
  }

  private static tmp: Float32Array | null = null;

  sample(wx: number, wy: number): number {
    const n = this.n;
    const cell = this.cell;
    let gx = wx / cell - 0.5;
    let gy = wy / cell - 0.5;
    let ix = Math.floor(gx);
    let iy = Math.floor(gy);
    const fx = gx - ix;
    const fy = gy - iy;
    ix = Math.max(0, Math.min(n - 2, ix));
    iy = Math.max(0, Math.min(n - 2, iy));
    const i00 = iy * n + ix;
    return (
      this.d[i00] * (1 - fx) * (1 - fy) +
      this.d[i00 + 1] * fx * (1 - fy) +
      this.d[i00 + n] * (1 - fx) * fy +
      this.d[i00 + n + 1] * fx * fy
    );
  }
}
