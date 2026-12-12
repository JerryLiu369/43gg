import { random } from './engine.ts';
import { cabin, sparkle, type Pen } from './sprites.ts';

// 天空、云层、山体向阳面与背光面、远近林线。
const palettes = [
  [
    '#6155bc',
    '#aa85e5',
    '#ffabb6',
    '#ffdaac',
    '#fff5cc',
    '#e88db9',
    '#ffbfba',
    '#ffddd0',
    '#f696a3',
    '#af83cb',
    '#765fb2',
    '#51478e',
    '#393471',
    '#201f4d',
  ],
  [
    '#ab477c',
    '#ee7383',
    '#ffaf70',
    '#ffe19c',
    '#fff8cf',
    '#ed7b73',
    '#ffa47a',
    '#ffe5a5',
    '#ff9663',
    '#c3677e',
    '#994c73',
    '#713b63',
    '#512b51',
    '#311f42',
  ],
  [
    '#101448',
    '#234593',
    '#4aa6bd',
    '#e494ce',
    '#ffffe6',
    '#696bc0',
    '#a1a1ea',
    '#befaff',
    '#7cceef',
    '#735bb1',
    '#444389',
    '#323374',
    '#202257',
    '#15183c',
  ],
];
const tau = Math.PI * 2;
function dot(c: Pen, x: number, y: number, r: number, ink: string) {
  c.fillStyle = ink;
  for (let j = -r; j <= r; j++) {
    const w = Math.round(Math.sqrt(r * r - j * j));
    c.fillRect(Math.round(x) - w, Math.round(y) + j, w * 2 + 1, 1);
  }
}

function texture(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d')!;
}

function cloud(c: Pen, x: number, y: number, size: number, p: string[], roll: () => number) {
  const blobs = Array.from({ length: 12 }, (_, i) => ({
    x: x + Math.round((i - 6) * size * 0.4),
    r: Math.ceil(size * (0.16 + roll() * 0.75) * Math.sin(0.23 * (i + 1))),
  }));
  for (let layer = 0; layer < 3; layer++) {
    for (const b of blobs) {
      const top = Math.floor(y + size * layer * 0.19);
      const r = b.r;
      c.fillStyle = p[7 - layer];
      for (let j = 0; j <= r; j++) {
        if (top - j > y) continue;
        const w = Math.round(Math.sqrt(r * r - j * j));
        c.fillRect(b.x - w, top - j, w * 2 + 1, 1);
      }
    }
  }
  for (let j = 0; j < 12; j++) {
    c.fillStyle = p[(j % 2) + 5];
    c.fillRect(
      x + Math.round((roll() - 0.62) * size * 6),
      y + Math.floor(roll() * 8),
      Math.ceil(roll() * size * 2),
      1,
    );
  }
}

// 多尺度脊线噪声令每一列岩面有连续的明暗，近峰用深紫凿出背光面。
function ridge(
  c: Pen,
  base: number,
  peak: number,
  half: number,
  height: number,
  p: string[],
  side: number,
  seed: number,
) {
  const roll = random(seed);
  const values = Array.from({ length: 1024 }, roll);
  function noise(v: number) {
    const k = Math.floor(v);
    return values[k & 1023] * (1 - v + k) + values[(k + 1) & 1023] * (v - k);
  }
  const rough = (x: number) =>
    (noise(x / 18) - 0.5) * 12 + (noise(x / 6) - 0.5) * 5 + (noise(x / 2) - 0.5) * 3;
  for (let i = -half; i <= half; i++) {
    const x = peak + i;
    const d = Math.abs(i / half);
    const top = Math.round(base - height * (1 - d ** 0.85) + rough(i));
    const light = i * side < 0;
    const width = noise(i / 9);
    const snowEnd = height * (0.45 + width * 0.24 + noise(i / 3) * 0.12);
    for (let y = top; y <= base + 9; y++) {
      const dy = y - base + height;
      const u = i * side - dy * 0.24 + rough(y * 0.7) * 0.6;
      const b = light ? -u : u;
      const edge = noise((b + dy * 0.19) / 11) * 0.72 + noise((b + dy * 0.44) / 3) * 0.28;
      const sun = u < 0 && edge * 0.38 * dy < -u;
      const rock = dy > snowEnd || edge < 0.25 + (dy / height) * 0.16;
      let ink = sun ? (rock ? 9 : edge > 0.57 ? 7 : 8) : rock ? 11 : edge > 0.58 ? 9 : 10;
      if (dy < height * 0.08) ink = sun ? 7 : 9;
      c.fillStyle = p[ink];
      c.fillRect(x, y, 1, 1);
    }
  }
}

export function pine(c: Pen, x: number, y: number, h: number, p: string[], snow = false) {
  c.fillStyle = p[13];
  c.fillRect(x - 1, y - h, 3, h);
  for (let i = 0; i < 7; i++) {
    const w = Math.ceil(h * (0.05 + i * 0.025));
    const top = y - h + Math.floor(i * h * 0.105);
    const deep = Math.ceil(h * (0.18 + i * 0.014));
    for (let j = 0; j < deep; j++) {
      const a = Math.ceil(w * (j / deep) ** 1.55);
      const off = Math.floor(Math.sin((j + i) * 13 + x) * h * 0.018);
      c.fillStyle = p[13];
      c.fillRect(x - a + off, top + j, a * 2 + 1, 1);
      c.fillStyle = p[12];
      c.fillRect(x + off, top + j, a, 1);
      if (snow && j < deep * 0.73) {
        c.fillStyle = p[10];
        c.fillRect(x - a + off, top + j, a * 2 + 1, 1);
        c.fillStyle = p[9];
        c.fillRect(x + off, top + j, a, 1);
        if (j > deep * 0.55) {
          c.fillStyle = p[7];
          c.fillRect(x + a - 1 + off, top + j, 2, 1);
        }
      }
    }
  }
}

function forest(w: number, h: number, z: number, p: string[]) {
  const c = texture(w, h);
  const roll = random(174 + z);
  const base = h * (0.71 + z * 0.065);
  for (let x = 0; x < w; x++) {
    const y = Math.round(
      base +
        Math.sin(((tau * x) / w) * 3 + z) * h * 0.05 +
        Math.cos((tau * x) / w) * h * 0.066 +
        roll() * 3,
    );
    c.fillStyle = p[11 + z];
    c.fillRect(x, y, 1, h);
    if (roll() < 0.38) {
      const length = Math.floor((0.02 + roll() * 0.05) * (z + 1) * h * 0.67);
      for (let j = 0; j < length; j++) {
        const a = Math.floor(j * 0.18 * (0.75 + Math.cos(j * 1.6) * 0.25));
        c.fillRect(x - a, y - length + j, 2 * a + 1, 1);
      }
    }
  }
  return c.canvas;
}

export function backdrop(w: number, h: number, id: number) {
  const p = palettes[id];
  const sky = texture(w, h);
  const g = sky.createLinearGradient(0, 0, 0, h * 0.56);
  p.slice(0, 4).forEach((v, i) => g.addColorStop(i / 3, v));
  sky.fillStyle = g;
  sky.fillRect(0, 0, w, h);
  const roll = random(4875);
  if (id === 2) {
    for (let x = 0; x < w; x++) {
      const y = h * (0.16 + Math.sin(x * 0.024) * 0.06 + Math.cos(x * 0.05) * 0.014);
      const glow = sky.createLinearGradient(x, y - h * 0.18, x, y + 2);
      glow.addColorStop(0, '#52ffd600');
      glow.addColorStop(0.91, '#52ffd692');
      glow.addColorStop(1, '#52ffd600');
      sky.fillStyle = glow;
      sky.globalAlpha = 0.55 + roll() * 0.45;
      sky.fillRect(x, 0, 1, h);
    }
    sky.globalAlpha = 1;
  }
  const sx = Math.round(w * 0.745),
    sy = Math.round(h * 0.402);
  const radius = Math.round(Math.min(w * 0.088, h * 0.099));
  const halo = sky.createRadialGradient(sx, sy, radius * 0.8, sx, sy, radius * 2.6);
  halo.addColorStop(0, '#ffe49982');
  halo.addColorStop(1, '#ffdf9900');
  sky.fillStyle = halo;
  sky.fillRect(0, 0, w, h);
  dot(sky, sx, sy, radius, p[4]);
  if (id === 2) dot(sky, sx - radius * 0.32, sy - radius * 0.15, Math.round(radius * 0.83), '#477fae');
  for (let i = 0; i < 34; i++) {
    const x = Math.floor(roll() * w),
      y = Math.round(h * (0.3 + roll() * 0.28));
    if (Math.abs(x - sx) < radius * 1.7 && y < sy + radius * 0.38) continue;
    cloud(sky, x, y, Math.round((0.02 + roll() * 0.065) * h), p, roll);
  }
  const mw = Math.max(w, Math.floor(h * 1.9));
  const mountains = texture(mw, h);
  for (let i = -1; i <= 8; i++) {
    ridge(
      mountains,
      Math.round(h * 0.71),
      Math.round((mw * i) / 7),
      Math.round(mw * 0.2),
      Math.round(h * (0.19 + roll() * 0.13)),
      p,
      i < 4 ? -1 : 1,
      i + 5,
    );
  }
  for (const [f, height] of [
    [0.49, 0.22],
    [0.25, 0.27],
    [0.65, 0.24],
    [0.09, 0.355],
    [0.91, 0.32],
  ]) {
    const x = Math.round(w * f);
    for (const shift of [0, mw, -mw])
      ridge(
        mountains,
        Math.round(h * 0.69),
        x + shift,
        Math.round(h * 0.38),
        Math.round(h * height),
        p,
        f < 0.55 ? -1 : 1,
        x,
      );
  }
  const woods = [0, 1, 2].map((z) => forest(mw, h, z, p));
  const stars = Array.from({ length: id === 2 ? 135 : 42 }, () => [
    roll() * w,
    roll() * h * 0.35,
    roll() * 8,
  ]);
  function layer(c: Pen, img: HTMLCanvasElement, scroll: number) {
    const x = -Math.round(scroll % mw);
    c.drawImage(img, x, 0);
    c.drawImage(img, mw + x, 0);
  }
  return (c: Pen, t: number, scroll: number, menu: boolean) => {
    c.drawImage(sky.canvas, 0, 0);
    for (const [x, y, offset] of stars) {
      if (Math.sin(offset + t * 1.7) > 0.8) sparkle(c, x, y, 1);
      else {
        c.fillStyle = '#fff9d9b3';
        c.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
    }
    layer(c, mountains.canvas, scroll * 0.046);
    for (let i = 0; i < 3; i++) layer(c, woods[i], scroll * (0.1 + i * 0.1));
    // 缆车与近景树木各自独立滚动。
    const line = (x: number) =>
      Math.round(h * (w < h ? 0.305 : 0.182) + x * 0.51 + scroll * 0.14 * 0.51);
    c.fillStyle = p[13];
    for (let x = 0; x < w && line(x) < h * 0.68; x++) c.fillRect(x, line(x), 1, 1);
    const spacing = Math.max(80, Math.round(w * 0.22));
    for (
      let x = Math.round(((w * 0.114 + t * 3) % spacing) - scroll * 0.14);
      x < w && line(x) < h * 0.61;
      x += spacing
    ) {
      if (x >= -10) cabin(c, x, line(x));
    }
    if (menu) {
      pine(c, Math.floor(w * 0.03), Math.floor(h * 0.74), Math.floor(h * 0.28), p, true);
      pine(c, Math.floor(w * 0.088), Math.floor(h * 0.72), Math.floor(h * 0.19), p, true);
      pine(c, Math.floor(w * 0.96), Math.floor(h * 0.82), Math.floor(h * 0.35), p, true);
      pine(c, Math.floor(w * 0.9), Math.floor(h * 0.81), Math.floor(h * 0.24), p, true);
      pine(c, Math.floor(w * 0.855), Math.floor(h * 0.8), Math.floor(h * 0.17), p, true);
    }
  };
}
