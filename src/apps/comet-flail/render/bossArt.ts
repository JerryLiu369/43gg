/** The two guardians, posed joint by joint from their attack state. */
import { TAU, clamp, easeIn, easeOut, hash, lerp } from '../mathx.ts';
import type { Enemy } from '../types.ts';
import { blob, drawGlow, joint, limb, oval, paint, poly, type Ctx, type Glow, type Rim } from './draw.ts';

interface BossPose {
  wind: number;
  act: number;
  follow: number;
  moving: number;
}

function bossPose(e: Enemy): BossPose {
  const p = e.dur > 0 ? clamp(e.t / e.dur, 0, 1) : 0;
  return {
    wind: e.state === 'windup' || (e.state === 'roar' && p < 0.35) ? easeOut(Math.min(1, e.state === 'roar' ? p * 3 : p * 1.5)) : 0,
    act: e.state === 'act' ? easeOut(Math.min(1, e.t * 7)) : 0,
    follow: e.state === 'recover' ? 1 - easeIn(p) : 0,
    moving: clamp(Math.hypot(e.vx, e.vy) / 110, 0, 1),
  };
}

function drawLion(ctx: Ctx, e: Enemy, rim: Rim | null, glows: Glow[], ox: number, oy: number, f: number, time: number): void {
  const pose = bossPose(e);
  const charging = e.attack === 'charge';
  const stomping = e.attack === 'stomp';
  const roaring = e.state === 'roar';
  const stunned = e.state === 'stunned';
  const dying = e.state === 'dying' ? clamp(e.t / e.dur, 0, 1) : 0;
  const gallop = charging && e.state === 'act';
  const step = gallop ? e.t * 21 : e.walk * 0.55;
  const run = gallop ? 1.6 : pose.moving;
  const rear = stomping ? pose.wind : 0;
  const slam = stomping ? pose.act : 0;
  const crouch = charging ? pose.wind : 0;
  const bob = Math.abs(Math.sin(step)) * 5 * run;
  const bodyY = -58 - bob + crouch * 15 + slam * 14 + pose.follow * 7 + (stunned ? 22 : 0) + dying * 36;
  const tilt = -rear * 0.46 + slam * 0.16 + crouch * 0.15 + (stunned ? 0.12 : 0) + (gallop ? Math.sin(step) * 0.07 : 0);
  const fy = Math.sin(e.face);

  const leg = (hipX: number, front: boolean, near: boolean) => {
    const ph = step + (front ? 0 : Math.PI * (gallop ? 0.75 : 1)) + (near || gallop ? 0 : Math.PI * 0.6);
    let px = hipX + Math.sin(ph) * 20 * run + (front ? 5 : -4);
    let py = -Math.max(0, Math.cos(ph)) * 17 * run - (near ? 0 : 9);
    if (front && rear > 0) {
      px += rear * 16;
      py -= rear * 58 + Math.sin(time * 16 + (near ? 0 : 2)) * 5 * rear;
    }
    if (crouch > 0 && front && near) {
      // Pawing the ground before the charge
      px += Math.sin(e.t * 17) * 11;
      py -= Math.max(0, Math.sin(e.t * 17)) * 12;
    }
    if (stunned) px += front ? 16 : -14;
    const hipY = bodyY + 14 + (front ? Math.sin(tilt) * 40 : -Math.sin(tilt) * 40);
    const [kx, ky] = joint(hipX, hipY, px, py - 9, 27, 27, front ? 1 : -1);
    limb(ctx, rim, hipX, hipY, kx, ky, 17, 11, near ? '#7f958e' : '#56696a');
    limb(ctx, rim, kx, ky, px, py - 9, 11, 10, near ? '#8aa198' : '#5f7273');
    paint(ctx, rim, () => blob(ctx, [px - 15, py - 10, px, py - 18, px + 18, py - 9, px + 17, py + 1, px - 13, py + 1]), near ? '#9db3a8' : '#6b807d');
    ctx.strokeStyle = '#2f4143';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 3; i += 1) {
      ctx.moveTo(px + i * 6, py - 7);
      ctx.lineTo(px + 2 + i * 6, py + 1);
    }
    ctx.stroke();
  };

  if (dying > 0) ctx.translate((hash(Math.floor(time * 40)) - 0.5) * 8 * (1 - dying), 0);
  ctx.globalAlpha = 1 - Math.max(0, dying - 0.72) * 3.4;
  // Flame-curl tail
  for (let i = 5; i >= 0; i -= 1) {
    const a = i * 0.55;
    const x = -56 - Math.sin(a) * 25 + Math.sin(time * 3 + i) * 2;
    const y = bodyY - i * 11 + tilt * -30;
    paint(ctx, rim, () => oval(ctx, x, y, 15 - i * 1.4, 13 - i), i % 2 ? '#5d7470' : '#77908a');
  }
  leg(-34, false, false);
  leg(30, true, false);
  ctx.save();
  ctx.translate(0, bodyY);
  ctx.rotate(tilt);
  paint(ctx, rim, () => blob(ctx, [-62, -8, -49, -37, -8, -34, 22, -48, 54, -30, 57, 8, 28, 30, -27, 24, -60, 22]), '#8aa198');
  paint(ctx, null, () => blob(ctx, [-45, 8, -5, 18, 36, 10, 24, 28, -24, 23]), '#65807a');
  // Carved cloud scrolls
  ctx.strokeStyle = '#41595a';
  ctx.lineWidth = 2.2;
  for (const [cx, cy, r] of [[-38, -8, 13], [-12, -14, 9], [14, 2, 11]] as const) {
    ctx.beginPath();
    for (let i = 0; i <= 26; i += 1) {
      const a = i * 0.34;
      const rr = r * (1 - i / 33);
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.stroke();
  }
  // Armour cracks glow with the jade heart underneath
  const damage = 3 - e.armor;
  if (damage > 0) {
    ctx.strokeStyle = '#8dffd8';
    ctx.lineWidth = 2.2;
    const lines = [
      [-28, -32, -18, -16, -27, -2, -14, 12],
      [8, -40, 2, -22, 16, -10, 9, 8, 20, 22],
      [-52, 0, -40, 2, -34, 16, -42, 22],
    ];
    for (let i = 0; i < damage; i += 1) {
      const l = lines[i];
      ctx.beginPath();
      ctx.moveTo(l[0], l[1]);
      for (let k = 2; k < l.length; k += 2) ctx.lineTo(l[k], l[k + 1]);
      ctx.stroke();
      glows.push({ x: ox + l[2] * f, y: oy + bodyY + l[3], r: 22, color: 'jade', a: 0.65 });
    }
  }
  ctx.restore();

  // Head
  const headDrop = crouch * 25 + (stunned ? 30 : 0) + pose.follow * 8 + dying * 30;
  const headUp = (roaring ? Math.max(pose.wind, e.t > 0.4 ? 1 : 0) * 17 : 0) + rear * 46;
  const hx = 49 + (gallop ? 13 : 0) + (charging && e.state === 'act' ? 6 : 0) - (roaring ? 5 : 0);
  const hy = bodyY - 28 + headDrop - headUp + fy * 6 - slam * 4;
  const gape = roaring ? 18 : gallop ? 11 : rear * 14 + 3 + Math.sin(time * 2) * 1.5;
  // Mane of stone curls
  for (let i = 0; i < 13; i += 1) {
    const a = Math.PI * 0.42 + (i / 12) * Math.PI * 1.42;
    const x = hx - 4 + Math.cos(a) * 34;
    const y = hy + 2 + Math.sin(a) * 32;
    paint(ctx, rim, () => oval(ctx, x, y, 12.5, 12), i % 2 ? '#566d6b' : '#6d8681');
    ctx.strokeStyle = '#324648';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x, y, 6.5, a, a + 4.2);
    ctx.stroke();
  }
  paint(ctx, rim, () => blob(ctx, [hx - 27, hy - 17, hx - 8, hy - 31, hx + 18, hy - 25, hx + 31, hy - 7, hx + 24, hy + 9, hx - 20, hy + 12]), '#a3bbae');
  // Lower jaw
  paint(ctx, rim, () => blob(ctx, [hx - 13, hy + 10 + gape * 0.5, hx + 12, hy + 11 + gape, hx + 28, hy + 13 + gape, hx + 20, hy + 26 + gape, hx - 6, hy + 24 + gape * 0.8]), '#809990');
  paint(ctx, null, () => blob(ctx, [hx - 9, hy + 9, hx + 26, hy + 8, hx + 25, hy + 14 + gape, hx - 6, hy + 14 + gape * 0.6]), '#17292a');
  if (gape > 8) {
    glows.push({ x: ox + (hx + 12) * f, y: oy + hy + 14 + gape * 0.5, r: 18 + gape, color: 'jade', a: 0.75 });
  }
  ctx.fillStyle = '#f1ead2';
  for (let i = 0; i < 4; i += 1) {
    const x = hx + 1 + i * 7;
    poly(ctx, [x, hy + 8, x + 6, hy + 8, x + 3, hy + (i === 0 || i === 3 ? 19 : 14)]);
    ctx.fill();
    poly(ctx, [x + 2, hy + 14 + gape, x + 7, hy + 14 + gape, x + 4.5, hy + 8 + gape]);
    ctx.fill();
  }
  // Nose and brows
  paint(ctx, rim, () => blob(ctx, [hx + 16, hy - 10, hx + 34, hy - 8, hx + 35, hy + 5, hx + 18, hy + 7]), '#b9cfc0');
  paint(ctx, null, () => oval(ctx, hx + 29, hy - 1, 4, 3), '#2b3c3d');
  paint(ctx, rim, () => blob(ctx, [hx - 12, hy - 20, hx + 8, hy - 30, hx + 23, hy - 18, hx + 9, hy - 14, hx - 8, hy - 11]), '#647e79');
  paint(ctx, rim, () => blob(ctx, [hx - 22, hy - 27, hx - 20, hy - 46, hx - 6, hy - 32]), '#7d968e');
  if (stunned) {
    ctx.strokeStyle = '#12201f';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(hx - 1, hy - 13);
    ctx.lineTo(hx + 11, hy - 9);
    ctx.stroke();
  } else {
    paint(ctx, null, () => oval(ctx, hx + 5, hy - 11, 7, 6), '#f3efd6');
    paint(ctx, null, () => oval(ctx, hx + 7, hy - 11, 4, 4.4), crouch > 0.3 ? '#ff5a3c' : '#2fe0a4');
    glows.push({ x: ox + (hx + 7) * f, y: oy + hy - 11, r: 16 + crouch * 16, color: crouch > 0.3 ? 'red' : 'jade', a: 0.9 });
  }
  // Collar, ribbon and temple bell
  ctx.strokeStyle = '#b32d22';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(hx - 5, hy + 1, 31, 0.55, 2.45);
  ctx.stroke();
  const swing = Math.sin(time * 4 + e.walk * 0.4) * 5;
  const bx = hx - 4 + swing * 0.4;
  const by = hy + 35;
  paint(ctx, rim, () => blob(ctx, [bx - 10, by - 4, bx, by - 11, bx + 10, by - 4, bx + 9, by + 9, bx - 9, by + 9]), '#e0ac4a');
  paint(ctx, null, () => oval(ctx, bx, by + 6, 6, 2), '#4a2f10');
  ctx.strokeStyle = '#d8402c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(hx - 22, hy + 24);
  ctx.quadraticCurveTo(hx - 40 - run * 18, hy + 38, hx - 47 - run * 28 + swing, hy + 54 - run * 18);
  ctx.stroke();
  leg(-45, false, true);
  leg(20, true, true);
  ctx.globalAlpha = 1;
  if (stunned) {
    for (let i = 0; i < 4; i += 1) {
      const a = time * 4 + (i * TAU) / 4;
      glows.push({ x: ox + (hx + Math.cos(a) * 34) * f, y: oy + hy - 45 + Math.sin(a) * 11, r: 10, color: 'jade', a: 1 });
    }
  }
}

/** A mane lock or tail plume of black fire */
function flame(ctx: Ctx, x: number, y: number, angle: number, len: number, width: number, time: number, seed: number, fill: string, edge?: string): void {
  const w1 = Math.sin(time * 6.5 + seed * 5) * width * 0.65;
  const w2 = Math.sin(time * 8.3 + seed * 9) * width * 0.9;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const nx = -dy;
  const ny = dx;
  ctx.beginPath();
  ctx.moveTo(x + nx * width, y + ny * width);
  ctx.quadraticCurveTo(x + dx * len * 0.55 + nx * (width + w1), y + dy * len * 0.55 + ny * (width + w1), x + dx * len + nx * w2, y + dy * len + ny * w2);
  ctx.quadraticCurveTo(x + dx * len * 0.45 - nx * (width * 0.2 - w1), y + dy * len * 0.45 - ny * (width * 0.2 - w1), x - nx * width, y - ny * width);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }
}

function drawHound(ctx: Ctx, e: Enemy, rim: Rim | null, glows: Glow[], ox: number, oy: number, f: number, time: number): void {
  const pose = bossPose(e);
  const leap = e.state === 'leap' ? clamp(e.t / e.dur, 0, 1) : -1;
  const lunging = e.state === 'act' && (e.attack === 'bite' || e.attack === 'rush');
  const spitting = e.attack === 'spit';
  const crouch = e.state === 'windup' && !spitting ? pose.wind : 0;
  const stunned = e.state === 'stunned';
  const roaring = e.state === 'roar';
  const dying = e.state === 'dying' ? clamp(e.t / e.dur, 0, 1) : 0;
  const third = e.stage >= 3;
  const run = lunging ? 1.5 : pose.moving;
  const step = lunging ? e.t * 23 : e.walk * 0.5;
  const air = leap >= 0 ? Math.sin(leap * Math.PI) : 0;
  const pant = stunned ? Math.sin(time * 7) * 3 : 0;
  const bodyY = -66 - Math.abs(Math.sin(step)) * 6 * run + crouch * 22 + (stunned ? 32 + pant : 0) + pose.follow * 12;
  const tilt = leap >= 0 ? lerp(-0.5, 0.45, leap) : crouch * 0.2 - (roaring ? 0.26 : 0) + (stunned ? 0.07 : 0) - (spitting ? pose.wind * 0.18 : 0);
  const ink = '#171030';
  const ink2 = '#241a4a';
  const edge = third ? '#ff6a5c' : '#8d6cf0';

  if (dying > 0) ctx.translate((hash(Math.floor(time * 44)) - 0.5) * 16 * (1 - dying), -dying * 26);
  ctx.globalAlpha = 1 - clamp((dying - 0.55) * 2.4, 0, 1);

  // Tail of black fire
  for (let i = 0; i < 6; i += 1) {
    const a = Math.PI + 0.18 + i * 0.23 - run * 0.15 - crouch * 0.35 + (stunned ? -0.5 : 0);
    flame(ctx, -58, bodyY - 4, a, 74 - Math.abs(i - 2) * 9 + run * 18, 11, time, i * 0.37, i % 2 ? ink : ink2, i % 3 === 0 ? edge : undefined);
  }

  const leg = (hipX: number, front: boolean, near: boolean) => {
    const ph = step + (front ? 0 : Math.PI * (lunging ? 0.7 : 1)) + (near || lunging ? 0 : Math.PI * 0.55);
    let px = hipX + Math.sin(ph) * 24 * run + (front ? 9 : -6);
    let py = -Math.max(0, Math.cos(ph)) * 20 * run - (near ? 0 : 10);
    if (leap >= 0) {
      px = hipX + (front ? lerp(8, 48, leap) : lerp(-50, -4, leap));
      py = bodyY + 36 + (front ? lerp(2, 26, leap) : lerp(30, 8, leap)) - (near ? 0 : 9);
    }
    if (stunned) {
      px = hipX + (front ? 38 : -34);
      py = -3 - (near ? 0 : 9);
    }
    if (crouch > 0) px += (front ? 14 : -10) * crouch;
    const hipY = bodyY + 8 + (front ? Math.sin(tilt) * 40 : -Math.sin(tilt) * 40);
    const [kx, ky] = joint(hipX, hipY, px, py - 6, 33, 34, front ? 1 : -1);
    limb(ctx, rim, hipX, hipY, kx, ky, front ? 14 : 18, 8.5, near ? ink2 : '#120c26');
    limb(ctx, rim, kx, ky, px, py - 6, 8.5, 6, near ? '#2c2058' : '#150e2c');
    paint(ctx, rim, () => oval(ctx, px + 6, py - 4, 13, 7), near ? '#32246a' : '#191034');
    ctx.fillStyle = '#ffe9b0';
    for (let i = 0; i < 3; i += 1) {
      poly(ctx, [px + 10 + i * 4, py - 4 + i, px + 21 + i * 3, py - 1 + i * 1.5, px + 11 + i * 4, py + i]);
      ctx.fill();
    }
    flame(ctx, kx, ky, Math.PI + 0.45 - air * 0.5, 22 + run * 14, 5, time, hipX * 0.1, edge);
  };

  leg(-36, false, false);
  leg(34, true, false);
  ctx.save();
  ctx.translate(0, bodyY);
  ctx.rotate(tilt);
  // Hackles
  for (let i = 0; i < 9; i += 1) {
    const x = -48 + i * 11.5;
    flame(ctx, x, -21 - Math.sin((i / 8) * Math.PI) * 10, -Math.PI * 0.79 - run * 0.34, 27 + (i % 3) * 8 + (roaring ? 19 : 0), 8, time, i * 0.53, i % 2 ? ink : ink2, i % 2 ? edge : undefined);
  }
  paint(ctx, rim, () => blob(ctx, [-66, -6, -48, -29, -8, -24, 28, -43, 62, -22, 56, 16, 26, 27, -6, 12, -36, 12, -62, 20]), ink);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Ribs of violet light and the swallowed moon glowing in its belly
  ctx.strokeStyle = third ? 'rgba(255,120,100,0.75)' : 'rgba(150,120,255,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.moveTo(-3 + i * 12, -27 + i);
    ctx.quadraticCurveTo(-13 + i * 12, -3, -1 + i * 11, 14);
    ctx.stroke();
  }
  const belly = third ? 1 : e.stage === 2 ? 0.55 : 0.22;
  const mx = 12;
  const my = -2;
  paint(ctx, null, () => oval(ctx, mx, my, 8 + belly * 8, 8 + belly * 8), `rgba(244,240,214,${0.25 + belly * 0.7})`);
  if (belly > 0.5) {
    paint(ctx, null, () => oval(ctx, mx - 4, my - 3, 3.4, 3), 'rgba(170,168,190,0.7)');
    paint(ctx, null, () => oval(ctx, mx + 4, my + 5, 2.2, 2), 'rgba(170,168,190,0.7)');
  }
  glows.push({ x: ox + mx * f, y: oy + bodyY + my, r: 24 + belly * (stunned ? 70 : 40), color: 'moon', a: 0.35 + belly * 0.5 });
  ctx.restore();

  // Head
  const headRaise = (roaring ? 34 : 0) + (spitting && e.state === 'windup' ? pose.wind * 25 : 0) + (crouch && e.attack === 'bite' ? crouch * 6 : 0);
  const hx = 62 + (lunging ? 20 : 0) - (e.attack === 'bite' && e.state === 'windup' ? crouch * 19 : 0) + (leap >= 0 ? 6 : 0);
  const hy = bodyY - 32 - headRaise + (stunned ? 28 : 0) + crouch * 7 + (leap >= 0 ? lerp(-24, 28, leap) : 0) + Math.sin(e.face) * 7;
  let gape = 7 + Math.sin(time * 3) * 2;
  if (e.state === 'windup') gape = 7 + pose.wind * (e.attack === 'bite' || spitting ? 28 : 11);
  if (lunging) gape = Math.max(3, 34 - e.t * 90);
  if (roaring) gape = 32;
  if (spitting && e.state === 'act') gape = 36;
  if (stunned) gape = 13 + pant;
  const headTilt = (roaring ? -0.5 : 0) - (spitting ? pose.wind * 0.3 : 0) + (stunned ? 0.18 : 0);
  limb(ctx, rim, 40, bodyY - 18, hx - 10, hy + 6, 22, 17, ink);
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(headTilt);
  for (let i = 0; i < 8; i += 1) {
    const a = Math.PI * 0.72 + i * 0.21;
    flame(ctx, -10 + Math.cos(a) * 9, Math.sin(a) * 8, a + 0.12, 42 + (i % 3) * 10 + (roaring ? 20 : 0), 10, time, i * 0.71, i % 2 ? ink : ink2, i % 2 === 0 ? edge : undefined);
  }
  // Lower jaw
  ctx.save();
  ctx.translate(0, 6);
  ctx.rotate(gape / 62);
  paint(ctx, rim, () => blob(ctx, [-14, -2, 16, 2, 47, 3, 44, 12, 14, 17, -10, 13]), '#1c1338');
  ctx.fillStyle = '#fff1cc';
  for (let i = 0; i < 5; i += 1) {
    poly(ctx, [10 + i * 7.5, 4, 15 + i * 7.5, 4, 12.5 + i * 7.5, i === 3 ? -10 : -5]);
    ctx.fill();
  }
  ctx.restore();
  if (gape > 14) {
    paint(ctx, null, () => poly(ctx, [-6, 5, 48, 3, 40, 8 + gape * 0.75, -2, 14]), '#3a0c22');
    glows.push({ x: ox + (hx + 20) * f, y: oy + hy + 8 + gape * 0.25, r: 16 + gape, color: spitting ? 'violet' : third ? 'red' : 'moon', a: 0.85 });
  }
  // Skull and snout
  paint(ctx, rim, () => blob(ctx, [-24, -8, -10, -27, 14, -23, 28, -10, 53, -7, 56, 4, 30, 8, 6, 11, -18, 9]), ink);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  paint(ctx, null, () => oval(ctx, 52, -4, 5.5, 4.5), '#05030c');
  ctx.fillStyle = '#fff1cc';
  for (let i = 0; i < 5; i += 1) {
    poly(ctx, [14 + i * 7.5, 6, 19 + i * 7.5, 5.5, 17 + i * 7.5, i === 3 ? 20 : 13]);
    ctx.fill();
  }
  // Ears
  paint(ctx, rim, () => poly(ctx, [-16, -17, -30 - run * 8, -52 + run * 12, -2, -25]), ink2);
  paint(ctx, null, () => poly(ctx, [-14, -21, -23 - run * 6, -41 + run * 9, -7, -25]), '#6a2c58');
  paint(ctx, rim, () => poly(ctx, [-2, -22, -3 - run * 8, -53 + run * 13, 13, -22]), ink);
  // Gold crescent on the brow and slit eyes
  ctx.strokeStyle = '#ffd778';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(1, -20, 8, 0.35, Math.PI - 0.1);
  ctx.stroke();
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(27, -8);
  ctx.quadraticCurveTo(39, -5, 47, -9);
  ctx.moveTo(-17, -1);
  ctx.quadraticCurveTo(-7, 5, 3, 2);
  ctx.stroke();
  if (stunned) {
    ctx.strokeStyle = '#ffd778';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(9, -12);
    ctx.lineTo(23, -9);
    ctx.stroke();
  } else {
    paint(ctx, null, () => poly(ctx, [7, -14, 24, -12, 21, -6, 11, -8]), third ? '#ff5a48' : '#ffe27a');
    paint(ctx, null, () => oval(ctx, 17, -10, 1.3, 3.4), '#180a10');
  }
  ctx.restore();
  if (!stunned) glows.push({ x: ox + (hx + 16) * f, y: oy + hy - 10, r: 17 + pose.wind * 18, color: third ? 'red' : 'gold', a: 0.95 });
  leg(-48, false, true);
  leg(22, true, true);
  ctx.globalAlpha = 1;

  // Dying: the stolen moon tears free
  if (dying > 0.15) {
    const k = easeOut((dying - 0.15) / 0.85);
    const y = bodyY - k * 150;
    drawGlow(ctx, 10, y, 50 + k * 120, 'moon', k);
    paint(ctx, null, () => oval(ctx, 10, y, 10 + k * 28, 10 + k * 28), '#f6f2dc');
    paint(ctx, null, () => oval(ctx, 1, y - 8, 4 + k * 6, 4 + k * 5), '#c9c6d4');
    paint(ctx, null, () => oval(ctx, 20, y + 11, 2 + k * 5, 2 + k * 4), '#c9c6d4');
  }
}

export function drawBoss(ctx: Ctx, e: Enemy, rim: Rim | null, glows: Glow[], ox: number, oy: number, time: number): void {
  const f = Math.cos(e.face) >= 0 ? 1 : -1;
  const local = rim ? { color: rim.color, dx: rim.dx * f * 1.6, dy: rim.dy * 1.6 } : null;
  ctx.save();
  ctx.scale(f, 1);
  if (e.kind === 'lion') drawLion(ctx, e, local, glows, ox, oy, f, time);
  else drawHound(ctx, e, local, glows, ox, oy, f, time);
  ctx.restore();
}
