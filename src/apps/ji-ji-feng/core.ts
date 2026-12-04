/** 引擎共用的小工具：确定性随机数与缓动。 */

export const TAU = Math.PI * 2;

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** 与帧率无关的平滑系数 */
export function damp(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt);
}

/** mulberry32：同样的种子与调用顺序必然得到同样的序列 */
export function random(s: { rng: number }): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** 稳定的过程化噪声，用于不随时间变化的美术细节 */
export function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function easeOut(t: number): number {
  const u = 1 - clamp(t, 0, 1);
  return 1 - u * u * u;
}

export function easeIn(t: number): number {
  const u = clamp(t, 0, 1);
  return u * u * u;
}

export function easeInOut(t: number): number {
  const u = clamp(t, 0, 1);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

/** 0→1→0 的单峰曲线，peak 之前为蓄力，之后为收招 */
export function swell(t: number, peak: number): number {
  const u = clamp(t, 0, 1);
  if (u < peak) return easeInOut(u / peak);
  return 1 - easeInOut((u - peak) / (1 - peak));
}
