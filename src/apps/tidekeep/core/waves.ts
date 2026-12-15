import { CELL, GRAVITY } from './beach.ts';
import { createRng } from './rng.ts';

/** 一道浪：到达外海边界中线的时刻、浪高、持续宽度与斜入射角。 */
export interface Wave {
  t0: number;
  amp: number;
  tau: number;
  angle: number;
  /** 浪组里最大的一道，外海会提前显出深色浪脊 */
  big: boolean;
  /** 终局的疯狗浪 */
  rogue: boolean;
}

export interface WavePlan {
  /** 首浪时刻 */
  start: number;
  /** 平均间隔（秒） */
  interval: number;
  /** 起始浪高与收尾浪高（米） */
  ampFrom: number;
  ampTo: number;
  /** 每组的道数，组内最大浪放大倍数 */
  setSize: number;
  setBoost: number;
  /** 斜入射角范围（弧度） */
  angle: number;
  /** 角度偏向：正值偏右岸先到 */
  angleBias?: number;
  /** 终局疯狗浪：在第几秒、多高 */
  rogueAt?: number;
  rogueAmp?: number;
}

export function planWaves(plan: WavePlan, duration: number, seed: number): Wave[] {
  const rng = createRng(seed);
  const waves: Wave[] = [];
  let t = plan.start;
  let k = 0;
  const peakInSet = () => rng.int(Math.max(1, plan.setSize - 3), plan.setSize - 1);
  let peak = peakInSet();
  while (t < duration - 4) {
    const p = Math.min(1, t / duration);
    let amp = (plan.ampFrom + (plan.ampTo - plan.ampFrom) * p) * rng.range(0.72, 1.0);
    const big = k === peak;
    if (big) amp *= plan.setBoost;
    const angle = (plan.angleBias ?? 0) + rng.range(-plan.angle, plan.angle);
    const rogue = false;
    if (!(plan.rogueAt && Math.abs(t - plan.rogueAt) < plan.interval * 0.9)) {
      waves.push({ t0: t, amp, tau: rng.range(1.6, 2.3) * (big ? 1.2 : 1), angle, big, rogue });
    }
    k++;
    if (k >= plan.setSize) {
      k = 0;
      peak = peakInSet();
      t += plan.interval * rng.range(1.1, 1.5); // 组间的平静
    }
    t += plan.interval * rng.range(0.8, 1.2);
  }
  if (plan.rogueAt && plan.rogueAmp) {
    waves.push({
      t0: plan.rogueAt,
      amp: plan.rogueAmp,
      tau: 2.8,
      angle: (plan.angleBias ?? 0) * 0.5,
      big: true,
      rogue: true,
    });
  }
  waves.sort((a, b) => a.t0 - b.t0);
  return waves;
}

/** 外海边界上的浪速（按边界水深估算）。 */
export function seaCelerity(depth: number) {
  return Math.sqrt(GRAVITY * Math.max(0.05, depth));
}

/** sech²：孤立波剖面 */
function sech2(x: number) {
  if (x > 12 || x < -12) return 0;
  const c = Math.cosh(x);
  return 1 / (c * c);
}

/**
 * 外海水面抬升量。xm 为沿岸坐标（米，以中线为 0），lag 为离外海边界的距离（米），
 * c 为浪速。斜浪靠 x 方向的相位差体现。
 */
export function waveSurface(waves: readonly Wave[], t: number, xm: number, lag: number, c: number) {
  let eta = 0;
  for (let k = 0; k < waves.length; k++) {
    const w = waves[k];
    const local = t - w.t0 - xm * Math.sin(w.angle) / c - lag / c;
    if (local < -12 || local > 12) continue;
    const ph = local / w.tau;
    // 浪峰在前、浪后的回落槽在后
    eta += w.amp * (sech2(ph * 1.15) - 0.22 * sech2((ph - 1.5) * 0.7));
  }
  return eta;
}

/** 平时的细碎小浪，让海面不至于死平。 */
export function chop(t: number, xm: number) {
  return (
    0.006 * Math.sin(t * 2.1 + xm * 1.7) +
    0.004 * Math.sin(t * 3.3 - xm * 2.9 + 1.3) +
    0.003 * Math.sin(t * 1.3 + xm * 0.6 + 2.1)
  );
}

export { CELL };
