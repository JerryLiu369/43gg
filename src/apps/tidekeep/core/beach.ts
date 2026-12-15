/**
 * 海滩模拟：沙面高度场 + 浅水（虚拟管道）+ 悬沙输运 + 湿度 + 休止角坍塌。
 * 纯数据与数学，不依赖 DOM / three.js，单测直接驱动。
 *
 * 坐标：x 沿岸线（0..nx-1），y 由海向陆（0 为外海边界，ny-1 为最靠岸的干沙）。
 * 单位：米、秒。沙高 b、水深 h 都以米计。
 */

export const CELL = 0.08;
export const GRAVITY = 9.81;
const AREA = CELL * CELL;

/** 海侧吸收层的行数，外海的浪从这里注入。 */
export const SPONGE_ROWS = 6;
/** 最深可挖到的硬底。 */
export const BEDROCK = -0.42;

export interface SplashEvent {
  x: number;
  y: number;
  power: number;
}

export interface SeaForcing {
  /** 第 y 行、第 x 列的外海水面高度。 */
  (x: number, y: number): number;
}

/** 沙的黏聚度：半湿最黏，干沙与饱水沙都松散。 */
export function cohesion(m: number) {
  const d = (m - 0.56) / 0.42;
  const c = 1 - d * d;
  return c > 0 ? c : 0;
}

/** 休止角正切。湿度决定沙墙能有多陡，拍实再加一些，泡透的沙会塌成缓坡。 */
export function reposeTan(m: number, compaction: number) {
  const sat = m > 0.88 ? (m - 0.88) / 0.12 : 0;
  return 0.6 + 2.35 * cohesion(m) * (0.72 + 0.28 * compaction) - 0.3 * Math.min(1, sat);
}

/** 抗冲刷系数：越小越难被水带走。 */
export function erodibility(m: number, compaction: number) {
  return (0.35 + 1.4 * (1 - cohesion(m))) * (1 - 0.72 * compaction);
}

/** 高出地下水面 d 米时沙面的平衡湿度。 */
export function equilibriumMoisture(d: number) {
  if (d <= 0) return 1;
  if (d < 0.04) return 1 - 7.5 * d;
  const v = 0.7 - (d - 0.04) * 3.1;
  return v > 0.05 ? v : 0.05;
}

export class Beach {
  readonly nx: number;
  readonly ny: number;
  readonly n: number;
  /** 沙面高度 */
  b: Float32Array;
  /** 自然沙面（未被玩家或水改动时），用于画沙纹与贝壳 */
  b0: Float32Array;
  /** 水深 */
  h: Float32Array;
  /** 四向出流通量 m³/s：+x、-x、+y、-y */
  fxp: Float32Array;
  fxm: Float32Array;
  fyp: Float32Array;
  fym: Float32Array;
  ux: Float32Array;
  uy: Float32Array;
  /** 悬沙（换算为沙面高度） */
  s: Float32Array;
  /** 湿度 0 干 · 0.5 半湿 · 1 饱水 */
  m: Float32Array;
  /** 拍实程度 */
  c: Float32Array;
  /** 白沫 */
  foam: Float32Array;
  /** 被扰动程度（挖、堆、冲刷），用来抹去自然沙纹 */
  dist: Float32Array;
  /** 礁石：不可挖、不冲刷、不坍塌 */
  rock: Uint8Array;
  /** 塔基：水绕行、不冲刷，由城堡模块管理 */
  solid: Uint8Array;
  /** 塔身顶高（仅用于投影） */
  cap: Float32Array;

  /** 当前潮位（静水面高度） */
  tide = -0.1;
  /** 陆侧溪流注入点（可选） */
  springs: { x: number; y: number; rate: number }[] = [];

  private sTmp: Float32Array;
  private hTmp: Float32Array;
  private slumpTmp: Float32Array;
  private thrTmp: Float32Array;
  private foamTmp: Float32Array;
  private splashBins: Float32Array;
  private splashCooldown: Float32Array;
  private readonly binSize = 8;
  private readonly bx: number;
  private readonly by: number;

  /** 该 tick 内的撞墙浪花 */
  splashes: SplashEvent[] = [];
  /** 一个 tick 内被水带走的沙量（m³），给声音和反馈用 */
  erodedThisTick = 0;

  constructor(nx: number, ny: number) {
    this.nx = nx;
    this.ny = ny;
    const n = (this.n = nx * ny);
    this.b = new Float32Array(n);
    this.b0 = new Float32Array(n);
    this.h = new Float32Array(n);
    this.fxp = new Float32Array(n);
    this.fxm = new Float32Array(n);
    this.fyp = new Float32Array(n);
    this.fym = new Float32Array(n);
    this.ux = new Float32Array(n);
    this.uy = new Float32Array(n);
    this.s = new Float32Array(n);
    this.m = new Float32Array(n);
    this.c = new Float32Array(n);
    this.foam = new Float32Array(n);
    this.dist = new Float32Array(n);
    this.rock = new Uint8Array(n);
    this.solid = new Uint8Array(n);
    this.cap = new Float32Array(n);
    this.sTmp = new Float32Array(n);
    this.hTmp = new Float32Array(n);
    this.slumpTmp = new Float32Array(n);
    this.thrTmp = new Float32Array(n);
    this.foamTmp = new Float32Array(n);
    this.bx = Math.ceil(nx / this.binSize);
    this.by = Math.ceil(ny / this.binSize);
    this.splashBins = new Float32Array(this.bx * this.by);
    this.splashCooldown = new Float32Array(this.bx * this.by);
  }

  idx(x: number, y: number) {
    return y * this.nx + x;
  }

  /** 双线性取沙面高度（越界夹紧）。 */
  sampleB(x: number, y: number) {
    return this.bilinear(this.b, x, y);
  }

  bilinear(arr: Float32Array, x: number, y: number) {
    const { nx, ny } = this;
    if (x < 0) x = 0;
    if (y < 0) y = 0;
    if (x > nx - 1.001) x = nx - 1.001;
    if (y > ny - 1.001) y = ny - 1.001;
    const xi = x | 0;
    const yi = y | 0;
    const fx = x - xi;
    const fy = y - yi;
    const i = yi * nx + xi;
    const a = arr[i];
    const b = arr[i + 1];
    const c = arr[i + nx];
    const d = arr[i + nx + 1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }

  /** 让湿度与当前潮位一致（建关时用）。 */
  settleMoisture() {
    for (let i = 0; i < this.n; i++) {
      this.m[i] = this.h[i] > 0.002 ? 1 : equilibriumMoisture(this.b[i] - this.tide);
    }
  }

  /** 把海侧低于潮位的地方灌上水。 */
  fillSea(eta: SeaForcing) {
    const { nx, ny } = this;
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const i = y * nx + x;
        if (this.solid[i] || this.rock[i]) continue;
        const surf = y < SPONGE_ROWS ? eta(x, y) : this.tide;
        if (this.b[i] < surf && this.connectedToSea(x, y)) this.h[i] = surf - this.b[i];
      }
    }
  }

  private seaMask: Uint8Array | null = null;
  private connectedToSea(x: number, y: number) {
    if (!this.seaMask) {
      // 自海侧向内泛洪，只有与外海连通的低地才算海
      const mask = new Uint8Array(this.n);
      const stack: number[] = [];
      for (let xx = 0; xx < this.nx; xx++) {
        const i = xx;
        if (!this.rock[i] && this.b[i] < this.tide) {
          mask[i] = 1;
          stack.push(i);
        }
      }
      while (stack.length) {
        const i = stack.pop()!;
        const cx = i % this.nx;
        const cy = (i / this.nx) | 0;
        const nb = [
          cx > 0 ? i - 1 : -1,
          cx < this.nx - 1 ? i + 1 : -1,
          cy > 0 ? i - this.nx : -1,
          cy < this.ny - 1 ? i + this.nx : -1,
        ];
        for (const j of nb) {
          if (j < 0 || mask[j] || this.rock[j] || this.solid[j]) continue;
          if (this.b[j] < this.tide) {
            mask[j] = 1;
            stack.push(j);
          }
        }
      }
      this.seaMask = mask;
    }
    return this.seaMask[this.idx(x, y)] === 1;
  }

  /**
   * 一个逻辑 tick（1/60 秒），内部两次水体子步。
   * eta 给出外海吸收层的强迫水面。
   */
  /** 水体子步数：1 已足够稳定，单测可调高做对照 */
  substeps = 1;
  private parity = 0;

  tick(dt: number, eta: SeaForcing) {
    const sub = this.substeps;
    const sdt = dt / sub;
    for (let k = 0; k < sub; k++) {
      this.stepWater(sdt, eta);
    }
    this.erodeAndDeposit(dt);
    // 慢变量隔帧交替更新，省一半开销
    this.parity ^= 1;
    if (this.parity) {
      this.slump(dt * 2);
      this.collectSplashes(dt * 2);
    } else {
      this.groundwater(dt * 2);
      this.moisture(dt * 2);
    }
    this.advectFoam(dt);
  }

  private stepWater(dt: number, eta: SeaForcing) {
    const { nx, ny, b, h, fxp, fxm, fyp, fym, solid, rock, s, ux, uy } = this;
    const DAMP = 0.9993;
    const FRICTION = 0.028;

    // 1) 更新管道通量
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const i = y * nx + x;
        const hi = h[i];
        if (solid[i] || rock[i] || hi <= 1e-6) {
          fxp[i] = fxm[i] = fyp[i] = fym[i] = 0;
          continue;
        }
        const bi = b[i];
        const Hi = bi + hi;
        let out = 0;
        // +x
        if (x < nx - 1) {
          const j = i + 1;
          fxp[i] = solid[j] || rock[j] ? 0 : pipe(fxp[i], Hi, bi, b[j] + h[j], b[j], dt, DAMP, FRICTION);
        } else fxp[i] = 0;
        out += fxp[i];
        // -x
        if (x > 0) {
          const j = i - 1;
          fxm[i] = solid[j] || rock[j] ? 0 : pipe(fxm[i], Hi, bi, b[j] + h[j], b[j], dt, DAMP, FRICTION);
        } else fxm[i] = 0;
        out += fxm[i];
        // +y
        if (y < ny - 1) {
          const j = i + nx;
          fyp[i] = solid[j] || rock[j] ? 0 : pipe(fyp[i], Hi, bi, b[j] + h[j], b[j], dt, DAMP, FRICTION);
        } else fyp[i] = 0;
        out += fyp[i];
        // -y
        if (y > 0) {
          const j = i - nx;
          fym[i] = solid[j] || rock[j] ? 0 : pipe(fym[i], Hi, bi, b[j] + h[j], b[j], dt, DAMP, FRICTION);
        } else fym[i] = 0;
        out += fym[i];
        if (out > 0) {
          const K = (hi * AREA) / (out * dt);
          if (K < 1) {
            fxp[i] *= K;
            fxm[i] *= K;
            fyp[i] *= K;
            fym[i] *= K;
          }
        }
      }
    }

    // 2) 水深与悬沙按通量拉取（质量守恒）
    const hT = this.hTmp;
    const sT = this.sTmp;
    const inv = dt / AREA;
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const i = y * nx + x;
        if (solid[i] || rock[i]) {
          hT[i] = 0;
          sT[i] = 0;
          continue;
        }
        const hi = h[i];
        const out = fxp[i] + fxm[i] + fyp[i] + fym[i];
        let inflow = 0;
        let sIn = 0;
        if (x > 0) {
          const j = i - 1;
          const f = fxp[j];
          if (f > 0) {
            inflow += f;
            sIn += (s[j] * f * dt) / (h[j] * AREA);
          }
        }
        if (x < nx - 1) {
          const j = i + 1;
          const f = fxm[j];
          if (f > 0) {
            inflow += f;
            sIn += (s[j] * f * dt) / (h[j] * AREA);
          }
        }
        if (y > 0) {
          const j = i - nx;
          const f = fyp[j];
          if (f > 0) {
            inflow += f;
            sIn += (s[j] * f * dt) / (h[j] * AREA);
          }
        }
        if (y < ny - 1) {
          const j = i + nx;
          const f = fym[j];
          if (f > 0) {
            inflow += f;
            sIn += (s[j] * f * dt) / (h[j] * AREA);
          }
        }
        let hn = hi + (inflow - out) * inv;
        if (hn < 0) hn = 0;
        hT[i] = hn;
        const outFrac = hi > 1e-6 ? Math.min(1, (out * dt) / (hi * AREA)) : 0;
        sT[i] = s[i] * (1 - outFrac) + sIn;

        // 速度（m/s），由穿过单元的平均通量求得
        const havg = (hi + hn) * 0.5;
        if (havg > 0.0012) {
          const qx = ((x > 0 ? fxp[i - 1] : 0) - fxm[i] + fxp[i] - (x < nx - 1 ? fxm[i + 1] : 0)) * 0.5;
          const qy = ((y > 0 ? fyp[i - nx] : 0) - fym[i] + fyp[i] - (y < ny - 1 ? fym[i + nx] : 0)) * 0.5;
          let u = qx / (CELL * havg);
          let v = qy / (CELL * havg);
          const sp = Math.sqrt(u * u + v * v);
          if (sp > 3.5) {
            u *= 3.5 / sp;
            v *= 3.5 / sp;
          }
          ux[i] = u;
          uy[i] = v;
        } else {
          ux[i] = 0;
          uy[i] = 0;
        }
      }
    }
    this.h = hT;
    this.hTmp = h;
    this.s = sT;
    this.sTmp = s;

    // 3) 外海吸收层：按行强迫，削弱回流反射
    const H = this.h;
    for (let y = 0; y < SPONGE_ROWS; y++) {
      const w = y === 0 ? 1 : 0.22 * (1 - y / SPONGE_ROWS) ** 2;
      for (let x = 0; x < nx; x++) {
        const i = y * nx + x;
        if (rock[i] || solid[i]) continue;
        const target = eta(x, y);
        const cur = b[i] + H[i];
        let hn = H[i] + (target - cur) * w;
        if (hn < 0) hn = 0;
        H[i] = hn;
        if (y === 0) this.s[i] *= 0.9;
      }
    }

    // 4) 溪流注水
    for (const sp of this.springs) {
      const i = this.idx(sp.x, sp.y);
      H[i] += (sp.rate * dt) / AREA;
    }
  }

  private erodeAndDeposit(dt: number) {
    const { n, b, ux, uy, m, c, rock, solid, dist, b0 } = this;
    const h = this.h;
    const s = this.s;
    const Kc = 0.009;
    const Ke = 2.2;
    const Kd = 1.6;
    const U2C = 0.3 * 0.3;
    let eroded = 0;
    for (let i = 0; i < n; i++) {
      if (rock[i] || solid[i]) {
        s[i] = 0;
        continue;
      }
      const hi = h[i];
      if (hi > 0.0012) {
        const u2 = ux[i] * ux[i] + uy[i] * uy[i];
        const sat = hi / (hi + 0.012);
        const cap = u2 > U2C ? Kc * (u2 - U2C) * sat : 0;
        const si = s[i];
        if (si < cap) {
          // 天然沙面被浪打实，只有高出自然沙面的部分（玩家堆的、塌下来的）才容易被带走
          const natural = b[i] < b0[i] + 0.004 ? 0.12 : 1;
          let e = Ke * (cap - si) * erodibility(m[i], c[i]) * natural * dt;
          if (e > 0.004) e = 0.004;
          if (b[i] - e < BEDROCK) e = Math.max(0, b[i] - BEDROCK);
          b[i] -= e;
          s[i] = si + e;
          eroded += e;
          if (e > 1e-5) {
            c[i] *= 1 - 3 * dt;
            const d = Math.abs(b[i] - b0[i]);
            if (d > dist[i]) dist[i] = Math.min(1, d * 30);
          }
        } else {
          const d = Kd * (si - cap) * dt;
          b[i] += d;
          s[i] = si - d;
        }
      } else if (s[i] > 0) {
        b[i] += s[i];
        s[i] = 0;
      }
      // 没被动过的天然沙面会被浪慢慢抹回原样
      if (hi > 0.002 && dist[i] < 0.3) b[i] += (b0[i] - b[i]) * 0.2 * dt;
    }
    this.erodedThisTick = eroded * AREA;
  }

  private slump(dt: number) {
    const { nx, ny, b, m, c, rock, solid } = this;
    const h = this.h;
    const d = this.slumpTmp;
    const thr = this.thrTmp;
    d.fill(0);
    const n = this.n;
    for (let i = 0; i < n; i++) {
      let t = reposeTan(m[i], c[i]);
      if (h[i] > 0.01 && t > 0.42) t = 0.42;
      thr[i] = rock[i] || solid[i] ? 1e9 : CELL * t;
    }
    const rate = Math.min(0.25, 9 * dt);
    const kStraight = rate * 0.125;
    const kDiag = rate * 0.075;
    for (let y = 0; y < ny; y++) {
      const y0 = y > 0;
      const y1 = y < ny - 1;
      for (let x = 0; x < nx; x++) {
        const i = y * nx + x;
        const t = thr[i];
        if (t > 1e8) continue;
        const bi = b[i];
        const x0 = x > 0;
        const x1 = x < nx - 1;
        let j: number;
        let diff: number;
        if (x1) {
          j = i + 1;
          diff = bi - b[j] - t;
          if (diff > 0 && thr[j] < 1e8) { const mv = diff * kStraight; d[i] -= mv; d[j] += mv; }
        }
        if (x0) {
          j = i - 1;
          diff = bi - b[j] - t;
          if (diff > 0 && thr[j] < 1e8) { const mv = diff * kStraight; d[i] -= mv; d[j] += mv; }
        }
        if (y1) {
          j = i + nx;
          diff = bi - b[j] - t;
          if (diff > 0 && thr[j] < 1e8) { const mv = diff * kStraight; d[i] -= mv; d[j] += mv; }
          const td = t * Math.SQRT2;
          if (x1) {
            j = i + nx + 1;
            diff = bi - b[j] - td;
            if (diff > 0 && thr[j] < 1e8) { const mv = diff * kDiag; d[i] -= mv; d[j] += mv; }
          }
          if (x0) {
            j = i + nx - 1;
            diff = bi - b[j] - td;
            if (diff > 0 && thr[j] < 1e8) { const mv = diff * kDiag; d[i] -= mv; d[j] += mv; }
          }
        }
        if (y0) {
          j = i - nx;
          diff = bi - b[j] - t;
          if (diff > 0 && thr[j] < 1e8) { const mv = diff * kStraight; d[i] -= mv; d[j] += mv; }
          const td = t * Math.SQRT2;
          if (x1) {
            j = i - nx + 1;
            diff = bi - b[j] - td;
            if (diff > 0 && thr[j] < 1e8) { const mv = diff * kDiag; d[i] -= mv; d[j] += mv; }
          }
          if (x0) {
            j = i - nx - 1;
            diff = bi - b[j] - td;
            if (diff > 0 && thr[j] < 1e8) { const mv = diff * kDiag; d[i] -= mv; d[j] += mv; }
          }
        }
      }
    }
    const dst = this.dist;
    for (let i = 0; i < n; i++) {
      const di = d[i];
      if (di !== 0) {
        b[i] += di;
        if (di > 0.0004) {
          // 塌下来的沙比较松，带着上方的湿度（近似为偏湿）
          const mi = m[i] + di * 6;
          if (mi > m[i]) m[i] = mi > 1 ? 1 : mi;
          c[i] *= 0.96;
          if (dst[i] < 1) dst[i] = Math.min(1, dst[i] + di * 20);
        }
      }
    }
  }

  private groundwater(dt: number) {
    const { n, b, m, rock, solid } = this;
    const h = this.h;
    const wt = this.tide;
    for (let i = 0; i < n; i++) {
      if (rock[i] || solid[i]) continue;
      const bi = b[i];
      if (bi < wt) {
        // 低于地下水面的坑会慢慢渗满
        const surf = bi + h[i];
        if (surf < wt) h[i] += Math.min(wt - surf, 0.028 * dt);
      } else if (h[i] > 0) {
        // 高于地下水面时，水往沙里渗；干沙渗得快，饱水沙几乎不渗
        const inf = (0.0065 * (1 - 0.93 * m[i]) + 0.0003) * dt;
        h[i] = h[i] > inf ? h[i] - inf : 0;
      }
    }
  }

  private moisture(dt: number) {
    const { nx, ny, b, m, rock, solid } = this;
    const h = this.h;
    const wt = this.tide;
    const wetUp = Math.min(1, 3 * dt);
    const wick = Math.min(1, 0.55 * dt);
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const i = y * nx + x;
        if (rock[i] || solid[i]) continue;
        let mi = m[i];
        if (h[i] > 0.002) {
          mi += (1 - mi) * wetUp;
        } else {
          const eq = equilibriumMoisture(b[i] - wt);
          if (mi > eq) {
            const r = mi > 0.86 ? 0.3 : 0.011;
            mi = Math.max(eq, mi - r * dt);
          } else {
            mi += (eq - mi) * Math.min(1, 0.07 * dt);
          }
          // 紧挨积水的沙面被慢慢泡透：墙脚的积水会把墙泡塌
          const wet =
            (x > 0 && h[i - 1] > 0.006) ||
            (x < nx - 1 && h[i + 1] > 0.006) ||
            (y > 0 && h[i - nx] > 0.006) ||
            (y < ny - 1 && h[i + nx] > 0.006);
          if (wet && mi < 0.97) mi += (0.97 - mi) * wick;
        }
        m[i] = mi;
      }
    }
  }

  private advectFoam(dt: number) {
    const { nx, ny, ux, uy, foam } = this;
    const h = this.h;
    const out = this.foamTmp;
    const decay = Math.exp(-0.55 * dt);
    const k = dt / CELL;
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const i = y * nx + x;
        const hi = h[i];
        if (hi < 0.0015) {
          out[i] = foam[i] * 0.86;
          continue;
        }
        const u = ux[i];
        const v = uy[i];
        const f = this.bilinear(foam, x - u * k, y - v * k) * decay;
        const sp = Math.sqrt(u * u + v * v);
        // 快速的浅水与浪前沿起沫
        let gen = sp > 0.65 ? (sp - 0.65) * 2.6 : 0;
        // 冲上岸的水舌前沿：浅、快、朝陆地走
        if (hi < 0.035 && v > 0.15) gen += 1.4 * Math.min(1, v);
        else if (hi < 0.03 && sp > 0.25) gen += 0.5;
        let nf = f + gen * dt;
        if (nf > 1.4) nf = 1.4;
        out[i] = nf;
      }
    }
    this.foam = out;
    this.foamTmp = foam;
  }

  private collectSplashes(dt: number) {
    const { nx, ny, b, ux, uy, binSize, bx } = this;
    const h = this.h;
    const bins = this.splashBins;
    bins.fill(0);
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const i = y * nx + x;
        const hi = h[i];
        if (hi < 0.004) continue;
        const u = ux[i];
        const v = uy[i];
        const sp2 = u * u + v * v;
        if (sp2 < 0.49) continue;
        const sp = Math.sqrt(sp2);
        // 顺着流向看下一格是否是高出水面的墙
        const sx = Math.abs(u) > Math.abs(v) ? Math.sign(u) : 0;
        const sy = sx === 0 ? Math.sign(v) : 0;
        const j = (y + sy) * nx + (x + sx);
        const top = this.solid[j] ? this.cap[j] : b[j];
        const step = top - (b[i] + hi);
        if (step > 0.015) {
          const p = sp * sp * Math.min(0.06, hi) * 18;
          const bi = ((y / binSize) | 0) * bx + ((x / binSize) | 0);
          if (p > bins[bi]) bins[bi] = p;
        }
      }
    }
    this.splashes.length = 0;
    const cd = this.splashCooldown;
    for (let k = 0; k < bins.length; k++) {
      if (cd[k] > 0) cd[k] -= dt;
      if (bins[k] > 0.12 && cd[k] <= 0) {
        cd[k] = 0.35;
        const x = (k % bx) * binSize + binSize / 2;
        const y = ((k / bx) | 0) * binSize + binSize / 2;
        this.splashes.push({ x, y, power: Math.min(1.5, bins[k]) });
      }
    }
    void ny;
  }

  /** 海里的总水量（调试与单测） */
  waterVolume() {
    let v = 0;
    for (let i = 0; i < this.n; i++) v += this.h[i];
    return v * AREA;
  }

  sandVolume() {
    let v = 0;
    for (let i = 0; i < this.n; i++) v += this.b[i] + this.s[i];
    return v * AREA;
  }
}


function pipe(
  f: number,
  Hi: number,
  bi: number,
  Hj: number,
  bj: number,
  dt: number,
  damp: number,
  friction: number,
) {
  const hEdge = (Hi > Hj ? Hi : Hj) - (bi > bj ? bi : bj);
  if (hEdge <= 0) return 0;
  let nf = f * damp + dt * GRAVITY * hEdge * (Hi - Hj);
  if (nf <= 0) return 0;
  const u = nf / (CELL * (hEdge + 1e-4));
  nf /= 1 + (dt * friction * u) / (hEdge + 0.0025);
  return nf;
}

export const CELL_AREA = AREA;
