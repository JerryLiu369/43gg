import type { TimeOfDay } from '../core/levels.ts';

export type RGB = [number, number, number];

export interface Palette {
  /** 光源仰角（度）与方位：x 负为左，z 负为海 */
  sunElev: number;
  sunAz: number;
  /** 天上圆盘的位置（可以低于照明方向，让太阳留在画面里） */
  discElev: number;
  discAz: number;
  sunColor: RGB;
  sunIntensity: number;
  zenith: RGB;
  horizon: RGB;
  /** 地面反光与天光环境 */
  ambient: RGB;
  bounce: RGB;
  deepWater: RGB;
  shallowWater: RGB;
  /** 太阳圆盘与光晕强度 */
  glow: number;
  /** 0 白天，1 夜光海 */
  night: number;
  cloud: RGB;
  cloudCover: number;
  /** 沙色整体调和 */
  sandTint: RGB;
  fog: number;
}

const hex = (h: string): RGB => {
  const v = parseInt(h.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
};

export const PALETTES: Record<TimeOfDay, Palette> = {
  afternoon: {
    sunElev: 31,
    sunAz: -38,
    discElev: 40,
    discAz: -38,
    sunColor: hex('#fff1dc'),
    sunIntensity: 1.08,
    zenith: hex('#3f86c9'),
    horizon: hex('#cfe3ec'),
    ambient: hex('#9fc2dd'),
    bounce: hex('#d9c39b'),
    deepWater: hex('#0d5866'),
    shallowWater: hex('#4fc1b8'),
    glow: 0.6,
    night: 0,
    cloud: hex('#ffffff'),
    cloudCover: 0.35,
    sandTint: hex('#eadfcf'),
    fog: 0.012,
  },
  golden: {
    sunElev: 10,
    sunAz: -26,
    discElev: 3.2,
    discAz: -26,
    sunColor: hex('#ffcf8a'),
    sunIntensity: 1.3,
    zenith: hex('#3d6aa8'),
    horizon: hex('#f7c98e'),
    ambient: hex('#8fa6c9'),
    bounce: hex('#e0b77d'),
    deepWater: hex('#114f63'),
    shallowWater: hex('#5bb5a8'),
    glow: 0.9,
    night: 0,
    cloud: hex('#fff0d8'),
    cloudCover: 0.42,
    sandTint: hex('#fff8ee'),
    fog: 0.013,
  },
  sunset: {
    sunElev: 7,
    sunAz: -14,
    discElev: 1.2,
    discAz: -12,
    sunColor: hex('#ff9a5a'),
    sunIntensity: 1.35,
    zenith: hex('#39507f'),
    horizon: hex('#f59a6a'),
    ambient: hex('#8b88b4'),
    bounce: hex('#d9905e'),
    deepWater: hex('#1a3f5c'),
    shallowWater: hex('#5b9e9e'),
    glow: 1.2,
    night: 0,
    cloud: hex('#ffb38a'),
    cloudCover: 0.5,
    sandTint: hex('#fff0e4'),
    fog: 0.015,
  },
  dusk: {
    sunElev: 6,
    sunAz: 12,
    discElev: -1.5,
    discAz: 10,
    sunColor: hex('#e86f7c'),
    sunIntensity: 0.95,
    zenith: hex('#1f2650'),
    horizon: hex('#d4707a'),
    ambient: hex('#6c6aa6'),
    bounce: hex('#a8667a'),
    deepWater: hex('#16284a'),
    shallowWater: hex('#4c7a92'),
    glow: 1.0,
    night: 0.15,
    cloud: hex('#e88aa0'),
    cloudCover: 0.45,
    sandTint: hex('#e8d2e6'),
    fog: 0.016,
  },
  night: {
    sunElev: 18,
    sunAz: 22,
    discElev: 2.6,
    discAz: 18,
    sunColor: hex('#9fb4ff'),
    sunIntensity: 0.55,
    zenith: hex('#050a1c'),
    horizon: hex('#18264a'),
    ambient: hex('#2c3a6a'),
    bounce: hex('#202842'),
    deepWater: hex('#03101e'),
    shallowWater: hex('#0f3448'),
    glow: 0.5,
    night: 1,
    cloud: hex('#3a4a78'),
    cloudCover: 0.3,
    sandTint: hex('#b8c4ec'),
    fog: 0.014,
  },
};

export function sunDirection(p: Palette, disc = false): [number, number, number] {
  const e = ((disc ? p.discElev : p.sunElev) * Math.PI) / 180;
  const a = ((disc ? p.discAz : p.sunAz) * Math.PI) / 180;
  // 方位 0 为正前方（海），负为左
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
}
