import { backdrop } from './alpine.ts';
import { clamp, random, surface, type Run } from './engine.ts';
import { drawStar, starSprite, penguin, sparkle, type Pen } from './sprites.ts';

const mod = (x: number, n: number) => ((x % n) + n) % n;
function snow(c: Pen, w: number, h: number, top: (x: number) => number, shift: number) {
  const colors = ['#fff9ee', '#e0f5ff', '#c3e4ff', '#9bc9fc', '#87afed', '#788fe0'];
  const roll = random(22);
  for (let x = 0; x < w; x++) {
    const y = Math.round(top(x));
    const phase = x + shift;
    const wave = Math.sin(phase * 0.1) + Math.cos(phase * 0.24) * 0.6;
    const lines = [
      0,
      4 + wave,
      9 + wave * 1.6,
      15 + wave * 2 + roll() * 2,
      26 + wave * 3,
      36 + wave * 4,
    ];
    for (let i = 0; i < colors.length; i++) {
      c.fillStyle = colors[i];
      const from = y + Math.round(lines[i]);
      const bottom = i < 5 ? y + Math.round(lines[i + 1]) : h;
      c.fillRect(x, from, 1, Math.max(0, bottom - from));
    }
  }
  for (let i = 0; i < w * 0.64; i++) {
    const x = Math.floor(mod(roll() * w - shift, w));
    const y = Math.floor(top(x) + 6 + roll() * h * 0.42);
    const n = 1 + Math.floor(roll() * 6);
    c.fillStyle = i % 4 ? '#ffffff46' : '#4d6ec645';
    c.fillRect(x, y, n, 1);
    if (i % 5 === 0) c.fillRect(x - 2, y + 1, n, 1);
  }
}

function rider(
  c: Pen,
  sprite: Pen,
  x: number,
  y: number,
  k: number,
  angle: number,
  t: number,
  low: boolean,
  flying: boolean,
) {
  sprite.clearRect(-30, -38, 48, 42);
  penguin(sprite, t, low, flying);
  c.save();
  c.translate(Math.round(x), Math.round(y));
  c.rotate(angle);
  c.scale(k, k);
  c.drawImage(sprite.canvas, -30, -38);
  c.restore();
}

function menu(c: Pen, sprite: Pen, star: HTMLCanvasElement, w: number, h: number, t: number) {
  const short = Math.min(w, h);
  const k = Math.min(h * 0.0062, w * 0.0078);
  const x = w * 0.515;
  const y = h * 0.597 + Math.sin(t * 2) * k * 1.3;
  const crest = (x: number) =>
    h * (0.704 + 0.09 * Math.sin((x / w - 0.34) * Math.PI) + 0.015 * Math.cos((x / w) * 14));
  snow(c, w, h, crest, 0);
  const roll = random(93);
  for (let i = 0; i < 85; i++) {
    const p = mod(roll() + t * 0.53, 1);
    const sx = Math.floor(x - k * (8 + p * 42));
    const sy = Math.floor(y + k * (roll() * 7 + 21 * p * p - 16 * p * roll()));
    const size = 1 + Math.floor(roll() * k * 2);
    c.fillStyle = i % 3 ? '#fffbee' : '#c4f3ff';
    c.fillRect(sx, sy, size, size);
  }
  for (let i = 0; i < 3; i++) {
    const sx = x + short * (0.113 + i * 0.074);
    const sy = h * 0.485 + short * (0.028 * i * i);
    drawStar(c, star, sx, sy, short * 0.00425, t);
    sparkle(c, sx + short * 0.024, sy - short * 0.024, 1 + Math.round(Math.cos(t * 4 + i)));
  }
  rider(c, sprite, x, y, k, -0.28 + Math.sin(t * 2) * 0.05, t, false, true);
}

function gate(c: Pen, x: number, y: number, finish: boolean) {
  c.fillStyle = '#2d2751';
  c.fillRect(x - 1, y - 33, 3, 33);
  c.fillRect(x - 1, y - 34, 18, 13);
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 3; j++) {
      c.fillStyle = (i + j) % 2 ? '#fffdee' : finish ? '#251f3a' : '#f53652';
      c.fillRect(x + i * 3, y - 32 + j * 3, 3, 3);
    }
}

type Dust = { x: number; y: number; dx: number; dy: number; life: number; glow: boolean };
export function scene(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d', { alpha: false })!;
  const sprite = document.createElement('canvas').getContext('2d')!;
  sprite.canvas.width = 48;
  sprite.canvas.height = 42;
  sprite.translate(30, 38);
  const star = starSprite();
  let w = 0,
    h = 0,
    id = -1;
  let paint: ReturnType<typeof backdrop>;
  const roll = random(462);
  const flakes = Array.from({ length: 100 }, () => [roll(), roll(), roll()]);
  let dust: Dust[] = [];
  let zoom = 0;
  function resize(course: number) {
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    const scale = Math.max(
      1.5,
      Math.min(width / 230, height / 230, Math.max(width / 540, height / 360)),
    );
    const nx = Math.round(width / scale),
      ny = Math.round(height / scale);
    if (!nx || !ny || (nx === w && ny === h && course === id)) return;
    w = canvas.width = nx;
    h = canvas.height = ny;
    id = course;
    c.imageSmoothingEnabled = false;
    paint = backdrop(w, h, id);
  }
  function burst(r: Run, n: number, glow: boolean) {
    for (let i = 0; i < n; i++)
      dust.push({
        x: r.x + roll() * 2 - 1,
        y: r.y - (glow ? roll() * 4 : 0),
        dx: roll() * 12 - 6,
        dy: -roll() * 12,
        life: 0.25 + roll() * 0.34,
        glow,
      });
  }
  function render(t: number, dt: number, r: Run, ghost: Run | null, home: boolean, reduced: boolean) {
    resize(r.track.id);
    if (!paint) return;
    if (home) {
      paint(c, t, 0, true);
      menu(c, sprite, star, w, h, t);
    } else {
      // 提速时镜头拉远，给下一次起跳留出反应时间。
      const target = clamp((r.vx - 16) / 20, 0, 1);
      zoom += (target - zoom) * (1 - Math.exp(-dt * 2));
      const scale = Math.min(w / ((w < h ? 72 : 88) + zoom * 20), h / (54 + zoom * 9));
      const px = Math.round(w * (w < h ? 0.245 : 0.278));
      const scroll = r.x * scale - px;
      const base = h * 0.56;
      const top = (x: number) => base + surface(r.track, (x + scroll) / scale).y * scale;
      const py = base + r.y * scale;
      paint(c, t, r.x * Math.min(w / 110, h / 60), false);
      const size = Math.max(0.67, Math.min(w, h) / 320);
      for (const hill of r.track.hills) {
        const gx = Math.round(hill.x * scale - scroll);
        if (gx < -w || gx > w) continue;
        if (!hill.x) gate(c, gx - 38, Math.round(base), false);
        // 珊瑚色坡标标出建议松手的区间。
        const ax = Math.round(hill.flag * scale - scroll);
        const ay = Math.round(top(ax));
        c.fillStyle = '#302351';
        c.fillRect(ax - 1, ay - 16, 2, 16);
        for (let i = 0; i < 10; i++) {
          c.fillStyle = i < 8 ? '#fa3c56' : '#ffb347';
          c.fillRect(ax + 1 + i, ay - 16 + Math.floor(i * 0.4), 1, 9 - Math.floor(i * 0.8));
        }
      }
      const finish = Math.round(r.track.finish * scale - scroll);
      if (finish < w) gate(c, finish, Math.round(base), true);
      snow(c, w, h, top, Math.round(scroll));
      for (let i = r.cursor; i < r.track.stars.length; i++) {
        const s = r.track.stars[i],
          sx = s.x * scale - scroll,
          sy = base + s.y * scale;
        if (sx > w + 10) break;
        if (r.caught.has(i)) continue;
        drawStar(c, star, sx, sy, Math.max(0.79, scale * 0.185), t);
        if (Math.sin(i * 17 + t * 4) > 0.6) sparkle(c, sx + 4, sy - 5, 1);
      }
      if (ghost && Math.abs(ghost.x - r.x) > 2) {
        c.globalAlpha = 0.38;
        rider(
          c,
          sprite,
          ghost.x * scale - scroll,
          base + ghost.y * scale,
          size,
          Math.atan2(ghost.vy, ghost.vx) * 0.7,
          t,
          ghost.held,
          !ghost.ground,
        );
        c.globalAlpha = 1;
      }
      if (!reduced && dt > 0) {
        if (r.ground) burst(r, 2, false);
        if (r.rush) burst(r, 4, true);
        dust = dust.filter((s) => (s.life -= dt) > 0);
        for (const s of dust) {
          s.x += s.dx * dt;
          s.y += s.dy * dt;
          s.dy += 28 * dt;
          const x = Math.round(s.x * scale - scroll),
            y = Math.round(base + s.y * scale);
          if (s.glow) sparkle(c, x, y, Math.round(s.life * 3), '#fff569');
          else {
            c.fillStyle = '#fff';
            c.fillRect(x, y, 2, 2);
          }
        }
      }
      if (r.rush && !reduced) {
        c.fillStyle = '#fff29f95';
        for (let i = 0; i < 18; i++)
          c.fillRect(Math.floor(mod(i * 93 - t * 400, w)), Math.floor(mod(i * 137, h)), 10 + i, 1);
      }
      c.fillStyle = '#41317855';
      c.fillRect(px - 10, Math.round(top(px)), 20, 2);
      rider(
        c,
        sprite,
        px,
        py,
        size,
        r.ground ? Math.atan2(r.vy, r.vx) : clamp(r.vy * 0.015, -0.47, 0.52),
        t,
        r.held,
        !r.ground,
      );
    }
    if (reduced) return;
    for (const [a, b, k] of flakes) {
      const x = Math.floor(mod(a * w - t * 8 * k - (home ? 0 : r.x * 2 * k), w)),
        y = Math.floor(mod(b * h + t * (5 + k * 12), h));
      const s = k > 0.88 ? 2 : 1;
      c.fillStyle = k > 0.5 ? '#fffef0b5' : '#fffef061';
      c.fillRect(x, y, s, s);
    }
  }
  return {
    render,
    burst,
    reset() {
      dust = [];
      zoom = 0;
    },
  };
}
