import { angleDiff, clamp } from '../src/apps/jian-feng/engine.ts';

export interface BotEnemy {
  id: number;
  kind: string;
  x: number;
  y: number;
  tension: number;
  hp: number;
  state: string;
  stoking: boolean;
  anchor: { x: number; y: number };
  wasCrossed: boolean;
  stagger: number;
}

export interface BotBlade {
  side: number;
  y: number;
  x: number;
  warn: number;
  active: boolean;
}

export interface BotView {
  world: { width: number; skyTop: number; skyBottom: number };
  time: number;
  player: {
    x: number;
    y: number;
    heading: number;
    tension: number;
    alive: boolean;
  };
  enemies: BotEnemy[];
  clashes: Array<{ enemyId: number }>;
  blades: BotBlade[];
}

export interface BotInput {
  steer: number;
  reel: number;
}

function nearestOnSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0.02, 0.98);
  return { x: ax + dx * t, y: ay + dy * t, t };
}

/**
 * 只读“陪练”策略：只依赖画面可见的坐标、线劲与交锋状态，
 * 通过真实输入接口驱动风筝，用来验证流程可通关与双端输入通路。
 */
export function decideBot(view: BotView): BotInput {
  const p = view.player;
  if (!p.alive) return { steer: 0, reel: 0 };
  const enemies = view.enemies.filter((e) => e.state !== 'dead');
  const W = view.world.width;
  const top = view.world.skyTop;
  const bottom = view.world.skyBottom;

  let dodgeDir = 0;
  for (const b of view.blades) {
    const bx = b.active ? b.x : b.side > 0 ? -40 : W + 40;
    const soon = b.active || b.warn < 0.45;
    if (Math.abs(b.y - p.y) < 86 && b.active && Math.abs(bx - p.x) < 340) {
      dodgeDir += p.y > b.y ? 1 : -1;
    } else if (!b.active && soon && Math.abs(b.y - p.y) < 70) {
      dodgeDir += p.y > b.y ? 1 : -1;
    }
  }
  if (dodgeDir !== 0) {
    const ty = clamp(p.y + dodgeDir * 260, top + 60, bottom - 40);
    const diff = angleDiff(p.heading, Math.atan2(ty - p.y, p.x + Math.cos(p.heading) * 160 - p.x));
    return { steer: clamp(diff * 2.6, -1, 1), reel: p.tension > 92 ? -1 : view.clashes.length ? 1 : 0 };
  }

  let target: BotEnemy | null = null;
  let bestScore = Infinity;
  for (const e of enemies) {
    const hot = e.stoking && e.tension >= 50;
    let s = Math.hypot(e.x - p.x, e.y - p.y);
    if (hot) s += 420;
    if (e.tension < 45) s -= 180;
    if (e.state === 'exhaust' || e.stagger > 0) s -= 220;
    if (e.wasCrossed) s -= 1400;
    if (e.hp <= 40) s -= 120;
    if (e.kind === 'windlord') s *= 0.85;
    if (s < bestScore) {
      bestScore = s;
      target = e;
    }
  }
  if (!target) {
    const tx = W * 0.5;
    const ty = (top + bottom) * 0.45;
    const diff = angleDiff(p.heading, Math.atan2(ty - p.y, tx - p.x));
    return { steer: clamp(diff * 2.4, -1, 1), reel: p.tension > 58 ? 0 : p.tension < 40 ? 1 : 0 };
  }

  const ex1 = target.anchor.x;
  const ey1 = target.anchor.y;
  const ex2 = target.x;
  const ey2 = target.y;
  const lx = ex2 - ex1;
  const ly = ey2 - ey1;
  const len = Math.hypot(lx, ly) || 1;
  const nx = -ly / len;
  const ny = lx / len;
  const crossing = view.clashes.some((c) => c.enemyId === target!.id);
  const hotTarget = target.stoking && target.tension >= 52 && !crossing;
  let tx: number;
  let ty: number;
  if (crossing) {
    tx = p.x + Math.cos(p.heading) * 200;
    ty = p.y + Math.sin(p.heading) * 200;
    if (p.x < 110 || p.x > W - 110 || p.y < top + 80 || p.y > bottom - 60) {
      tx = W * 0.5;
      ty = (top + bottom) * 0.48;
    }
  } else if (hotTarget) {
    const near = nearestOnSeg(p.x, p.y, ex1, ey1, ex2, ey2);
    const side = Math.sign((p.x - near.x) * nx + (p.y - near.y) * ny) || 1;
    tx = near.x + nx * side * 240 + Math.cos(view.time * 0.7) * 120;
    ty = near.y + ny * side * 240 + Math.sin(view.time * 0.9) * 80;
    tx = clamp(tx, 90, W - 90);
    ty = clamp(ty, top + 80, bottom - 50);
  } else {
    const near = nearestOnSeg(p.x, p.y, ex1, ey1, ex2, ey2);
    const t = clamp(near.t, 0.2, 0.8);
    const px = ex1 + lx * t;
    const py = ey1 + ly * t;
    const pd = Math.sign((p.x - px) * nx + (p.y - py) * ny) || 1;
    tx = clamp(px - nx * pd * 170, 76, W - 76);
    ty = clamp(py - ny * pd * 170, top + 62, bottom - 42);
  }
  const diff = angleDiff(p.heading, Math.atan2(ty - p.y, tx - p.x));
  const steer = clamp(diff * 2.8, -1, 1);

  let reel = 0;
  if (crossing) {
    if (p.tension > 95) reel = -1;
    else if (p.tension < 88) reel = 1;
  } else if (hotTarget) {
    if (p.tension < 40) reel = 1;
    else if (p.tension > 52) reel = -1;
  } else {
    if (p.tension > 68) reel = 0;
    else if (p.tension < 50) reel = 1;
    if (Math.abs(diff) < 0.9 && p.tension < 84) reel = 1;
    if (p.tension > 88) reel = 0;
  }
  return { steer, reel };
}
