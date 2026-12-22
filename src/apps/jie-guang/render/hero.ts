// 小影人：朱红皮影，关节用钉子连着。跑、跳、被弹飞、划水、散架都靠摆关节。
import { HERO_H, type World } from '../engine.ts';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const RED = '#e8381e';
const DEEP = '#8d1418';
const SKIN = '#ffe6bf';
const HAIR = '#2c0c16';
const GOLD = '#ffc94a';

export type Pose = { legA: number; legB: number; kneeA: number; kneeB: number; armA: number; armB: number; lean: number; squash: number };

export type HeroLook = {
  run: number;
  pose: Pose;
  ribbon: { x: number; y: number; px: number; py: number }[];
  squash: number;
  blink: number;
};

export function createLook(x: number, y: number): HeroLook {
  return {
    run: 0, squash: 0, blink: 2,
    pose: { legA: 0, legB: 0, kneeA: 0, kneeB: 0, armA: 0.4, armB: -0.4, lean: 0, squash: 0 },
    ribbon: Array.from({ length: 11 }, () => ({ x, y: y - HERO_H, px: x, py: y - HERO_H })),
  };
}

export function moveLook(look: HeroLook, world: World, dt: number) {
  const h = world.hero;
  const want: Pose = { legA: 0, legB: 0, kneeA: 0, kneeB: 0, armA: 0.35, armB: -0.3, lean: 0, squash: 0 };
  const grounded = h.on !== -1;
  if (h.wet && !grounded) {
    look.run += dt * 7;
    const s = Math.sin(look.run);
    Object.assign(want, { legA: 0.5 + s * 0.5, legB: 0.5 - s * 0.5, kneeA: 0.5, kneeB: 0.5, armA: 1.9 + s * 0.7, armB: 1.9 - s * 0.7, lean: h.vy < -60 ? 0.25 : 0.9 });
  } else if (grounded && Math.abs(h.vx) > 30) {
    look.run += dt * (5 + Math.abs(h.vx) / 23);
    const s = Math.sin(look.run), c = Math.cos(look.run);
    Object.assign(want, { legA: s * 0.95, legB: -s * 0.95, kneeA: Math.max(0, c) * 1.25, kneeB: Math.max(0, -c) * 1.25, armA: -s * 0.95, armB: s * 0.95, lean: 0.2 });
  } else if (grounded) {
    // 脚下影子晃得快时会蹲下稳住身子
    const shake = Math.min(1, (Math.abs(h.liftX) + Math.abs(h.liftY)) / 600);
    Object.assign(want, { legA: 0.12 + shake * 0.5, legB: -0.12 - shake * 0.35, kneeA: shake * 0.8, kneeB: shake * 0.8, armA: 0.35 + shake * 1.2, armB: -0.3 - shake * 1.2, lean: -h.liftX * h.face / 2600 });
  } else if (h.launched && h.vy < 0) {
    Object.assign(want, { legA: -0.25, legB: 0.1, kneeA: 0.2, kneeB: 0.4, armA: 2.75, armB: -2.9, lean: 0.06 });
  } else if (h.vy < 0) {
    Object.assign(want, { legA: 0.85, legB: -0.5, kneeA: 1.2, kneeB: 0.6, armA: 1.6, armB: -1.1, lean: 0.12 });
  } else {
    const fear = Math.min(1, h.vy / 900);
    look.run += dt * 16 * fear;
    Object.assign(want, { legA: 0.5, legB: -0.45, kneeA: 0.4, kneeB: 0.9, armA: 2.1 + Math.sin(look.run) * fear, armB: -2.1 + Math.sin(look.run + 1) * fear, lean: -0.05 });
  }
  const k = 1 - Math.exp(-dt * (grounded && Math.abs(h.vx) > 30 ? 34 : 17));
  for (const key of Object.keys(want) as (keyof Pose)[]) look.pose[key] += (want[key] - look.pose[key]) * k;
  look.squash += (0 - look.squash) * (1 - Math.exp(-dt * 13));
  look.blink -= dt;
  if (look.blink < -0.12) look.blink = 1.5 + Math.abs(Math.sin(world.t * 7)) * 3;

  const [first, ...rest] = look.ribbon;
  first.x = h.x - h.face * 7;
  first.y = h.y - HERO_H * 0.98;
  let prev = first;
  for (const p of rest) {
    const vx = (p.x - p.px) * 0.93, vy = (p.y - p.py) * 0.93;
    p.px = p.x; p.py = p.y;
    p.x += vx - h.face * 13 * dt + Math.sin(world.t * 5 + p.y * 0.05) * 0.12;
    p.y += vy + 260 * dt * dt;
    const dx = p.x - prev.x, dy = p.y - prev.y, d = Math.hypot(dx, dy) || 1;
    if (d > 6.2) { p.x = prev.x + dx / d * 6.2; p.y = prev.y + dy / d * 6.2; }
    prev = p;
  }
}

function limb(c: Ctx, x: number, y: number, a: number, bend: number, l1: number, l2: number, w: number, color: string, tip?: string) {
  const kx = x + Math.sin(a) * l1, ky = y + Math.cos(a) * l1;
  const ex = kx + Math.sin(a - bend) * l2, ey = ky + Math.cos(a - bend) * l2;
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = color; c.lineWidth = w;
  c.beginPath(); c.moveTo(x, y); c.lineTo(kx, ky); c.lineTo(ex, ey); c.stroke();
  if (tip) { c.fillStyle = tip; c.beginPath(); c.ellipse(ex + 1.6, ey, 4, 2.5, 0, 0, TAU); c.fill(); }
  c.fillStyle = GOLD; c.beginPath(); c.arc(kx, ky, 1, 0, TAU); c.fill();
}

function head(c: Ctx, blink: boolean, scared: number) {
  c.fillStyle = HAIR;
  c.beginPath(); c.arc(-1, -7, 9.6, 0, TAU); c.fill();
  c.beginPath(); c.arc(-5, -17, 5, 0, TAU); c.fill();
  // 侧脸，鼻尖翘起
  c.fillStyle = SKIN;
  c.beginPath(); c.moveTo(-1.5, -12); c.quadraticCurveTo(6, -14.5, 8, -8.5); c.lineTo(10.6, -5.6); c.lineTo(8, -4.4);
  c.quadraticCurveTo(7, 1, 0, 1.4); c.quadraticCurveTo(-4.4, -4, -1.5, -12); c.fill();
  c.strokeStyle = HAIR; c.lineWidth = 1.3; c.lineCap = 'round';
  c.beginPath();
  if (blink) { c.moveTo(3, -7); c.lineTo(6.6, -7); c.stroke(); }
  else { c.fillStyle = HAIR; c.ellipse(4.8, -7, 1.5 + scared * 0.4, 2.3 + scared * 0.8, 0, 0, TAU); c.fill(); }
  c.fillStyle = RED; c.globalAlpha *= 0.55; c.beginPath(); c.arc(2.6, -2.9, 1.9, 0, TAU); c.fill(); c.globalAlpha /= 0.55;
  c.fillStyle = GOLD; c.beginPath(); c.arc(-5, -12.6, 2, 0, TAU); c.fill();
}

function coat(c: Ctx) {
  c.fillStyle = RED;
  c.beginPath(); c.moveTo(-5.5, -36); c.lineTo(5.5, -36); c.quadraticCurveTo(7, -26, 12.5, -15); c.quadraticCurveTo(0, -11, -12.5, -15); c.quadraticCurveTo(-7, -26, -5.5, -36); c.fill();
  c.fillStyle = '#fff0b8';
  for (let i = -2; i <= 2; i++) { c.beginPath(); c.ellipse(i * 4.4, -17.6 + Math.abs(i) * 0.4, 1.15, 2.2, i * 0.2, 0, TAU); c.fill(); }
  c.beginPath(); c.moveTo(0, -32); c.quadraticCurveTo(4, -28, 0, -23); c.quadraticCurveTo(-4, -28, 0, -32); c.fill();
  c.strokeStyle = DEEP; c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(-6.3, -26); c.lineTo(6.3, -26); c.stroke();
}

export function drawHero(c: Ctx, look: HeroLook, world: World, alpha = 1) {
  const h = world.hero;
  const p = look.pose;
  c.save();
  c.globalAlpha = alpha;
  const ribbon = (width: number, color: string) => {
    c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath();
    look.ribbon.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)));
    c.stroke();
  };
  ribbon(7, 'rgba(255,244,214,.6)');
  ribbon(4.2, RED);
  ribbon(1.2, GOLD);
  const speed = Math.min(1, Math.abs(h.on === -1 ? h.vy : 0) / 1400);
  c.translate(h.x, h.y);
  const sq = look.squash;
  c.scale(h.face * (1 + sq * 0.3 - speed * 0.1), 1 - sq * 0.3 + speed * 0.12);
  // 灯从背后透过来，薄皮边上有一圈亮
  c.shadowColor = 'rgba(255,246,216,.95)';
  c.shadowBlur = 9;
  body(c, p, look.blink < 0, h.dark);
  c.shadowBlur = 0;
  c.restore();
}

function body(c: Ctx, p: Pose, blink: boolean, scared: number) {
  c.rotate(p.lean * 0.35);
  limb(c, -2, -33, p.armB, -0.5, 8, 8, 4.4, DEEP, SKIN);
  limb(c, -3, -15, p.legB, p.kneeB, 7.5, 7, 4.2, DEEP, HAIR);
  limb(c, 3, -15, p.legA, p.kneeA, 7.5, 7, 4.2, '#b5241b', HAIR);
  coat(c);
  c.save(); c.translate(1, -36); c.rotate(-p.lean * 0.18); head(c, blink, scared); c.restore();
  limb(c, 2, -33, p.armA, -0.5, 8, 8, 4.8, '#c92c1c', SKIN);
}

/** 散架：头、身子、四肢各自翻着落下 */
export function drawPieces(c: Ctx, x: number, y: number, vx: number, t: number) {
  const parts = [-2.2, -1.1, 0.2, 1.2, 2.1, 0];
  parts.forEach((k, i) => {
    c.save();
    c.globalAlpha = Math.max(0, 1 - t * 1.5);
    c.translate(x + (k * 95 + vx * 0.25) * t, y - 22 - (250 + i * 26) * t + 640 * t * t);
    c.rotate(k * t * 5);
    if (i === 5) { c.translate(0, 26); coat(c); } else if (i === 2) head(c, true, 0);
    else limb(c, 0, -6, 0, 0.6, 8, 8, 4.6, i % 2 ? RED : DEEP, SKIN);
    c.restore();
  });
}
