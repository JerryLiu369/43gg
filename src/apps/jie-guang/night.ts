// 夜场：按种子搭一座爬不完的塔。墨从下面漫上来，灯油一路烧，越高越挤。
import type { Rect, Room, Shade } from './engine.ts';

export const NIGHT_H = 36000;
const FOOT = 33;

function dice(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function nightRoom(seed: number): Room {
  const r = dice(seed);
  const base = NIGHT_H - 260;
  const shades: Shade[] = [];
  const walls: Rect[] = [{ x: 540, y: base, w: 520, h: 460 }];
  const oils: [number, number][] = [];
  const arts = ['stage', 'comb', 'clock', 'boat', 'bench', 'lantern', 'cloud', 'fish'];
  let side = r() < 0.5 ? -1 : 1;
  // 起手固定两块好踩的，先把手活动开
  shades.push({ kind: 'plat', art: 'stage', x: 800 + side * 300, y: base - 90, w: 220, h: 64, d: 0.3 });
  side = -side;
  let y = base - 290;
  let last = y;
  let floor = 0;
  let sinceOil = 0;
  while (y > 700) {
    const high = (base - y) / FOOT;
    const hard = Math.min(1, high / 320);
    const x = 800 + side * (150 + r() * 170);
    const pick = r();
    const width = 200 - hard * 45 + r() * 20;
    if (floor > 3 && pick < 0.15) {
      shades.push({ kind: 'moth', art: 'moth', x, y: y + 20, w: width * 0.86, h: width * 0.36, d: 0.22, leash: 230 });
    } else if (floor > 5 && pick < 0.29) {
      const size = 250 - hard * 40;
      shades.push({ kind: 'water', art: 'glass', x, y, w: size, h: size, d: 0.33 });
    } else {
      const art = arts[Math.floor(r() * arts.length)];
      const shade: Shade = { kind: 'plat', art, x, y, w: width, h: 58 + (art === 'clock' || art === 'lantern' ? 40 : 6), d: 0.28 + r() * 0.12 };
      if (hard > 0.25 && r() < 0.25) shade.sway = { x: 60 + r() * 70, y: 0, period: 3.4 + r() * 2, phase: r() };
      shades.push(shade);
    }
    if (floor > 2 && r() < 0.16 + hard * 0.32) {
      const size = 88 + r() * 34;
      shades.push({ kind: 'thorn', art: 'burr', x: 800 - side * (40 + r() * 250), y: y - 60 - r() * 60, w: size, h: size, d: 0.18 + r() * 0.2 });
    }
    // 每隔一阵有一块不会动的歇脚台
    if (floor % 7 === 6) walls.push({ x: 800 - side * 330 - 80, y: y - 60, w: 160, h: 38 });
    last = y;
    sinceOil++;
    if (sinceOil >= 3 && r() < 0.6) {
      oils.push([x + (r() - 0.5) * 420, y - 120]);
      sinceOil = 0;
    }
    y -= 185 + hard * 25 + r() * 35;
    side = r() < 0.8 ? -side : side;
    floor++;
  }
  // 塔顶接着最后一块影子走，免得登顶前断一截
  const top = last - 210;
  walls.push({ x: 620, y: top, w: 360, h: 40 });
  return {
    id: 'night', name: '夜场', act: 4, w: 1600, h: NIGHT_H, par: 0,
    spawn: [800, base], exit: [800, top], star: [-900, 0],
    walls, shades, oils, burn: 0.026,
    chase: { dir: 'up', start: base + 560, speed: 62, g: 0.26, delay: 4, slack: 840, ramp: 48 },
  };
}
