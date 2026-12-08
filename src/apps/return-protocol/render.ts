import { WIDTH, HEIGHT, capacity, catchRadius, STAGES, type Game, type Enemy } from './engine.ts';

const INK = '#142353';
const CREAM = '#fff3d6';
const LIME = '#dfff9a';
const CORAL = '#ff846d';
const MINT = '#91e7e0';
const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;
function line(c: Ctx, points: number[], color: string, width = 2) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.stroke();
}
function circle(c: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient, stroke?: string, width = 2) {
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = fill; c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
}
function rect(c: Ctx, x: number, y: number, w: number, h: number, radius: number, fill: string, stroke?: string, width = 2) {
  c.beginPath(); c.roundRect(x, y, w, h, radius); c.fillStyle = fill; c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
}
function text(c: Ctx, value: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center', bold = false) {
  c.font = `${bold ? 800 : 500} ${size}px ui-monospace, "PingFang SC", "Microsoft YaHei", monospace`;
  c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(value, x, y);
}
function envelope(c: Ctx, x: number, y: number, angle: number, size: number, color: string, friendly = false) {
  c.save(); c.translate(x, y); c.rotate(angle);
  if (friendly) {
    line(c, [-size * 2.5, 0, -size, 0], '#dfff9a88', size * 0.75);
    c.fillStyle = color; c.strokeStyle = INK; c.lineWidth = 1.8;
    c.beginPath(); c.moveTo(size, 0); c.lineTo(-size, -size * 0.6); c.lineTo(-size * 0.4, 0); c.lineTo(-size, size * 0.6); c.closePath(); c.fill(); c.stroke();
    line(c, [-size * 0.4, 0, size * 0.7, 0], '#173f50', 1.2);
  } else {
    rect(c, -size * 0.65, -size * 0.5, size * 1.3, size, 2, color, INK, 1.8);
    line(c, [-size * 0.6, -size * 0.42, 0, size * 0.04, size * 0.6, -size * 0.42], INK, 1.5);
  }
  c.restore();
}
function background(c: Ctx, time: number, stage: number) {
  const gradient = c.createLinearGradient(0, 0, WIDTH, HEIGHT);
  gradient.addColorStop(0, '#15368b'); gradient.addColorStop(0.5, '#142c78'); gradient.addColorStop(1, '#0b2057');
  c.fillStyle = gradient; c.fillRect(0, 0, WIDTH, HEIGHT);
  c.strokeStyle = '#779fd112'; c.lineWidth = 1;
  const shift = (time * 12) % 48;
  c.beginPath();
  for (let x = 24; x < WIDTH; x += 48) { c.moveTo(x, 0); c.lineTo(x, HEIGHT); }
  for (let y = shift; y < HEIGHT; y += 48) { c.moveTo(0, y); c.lineTo(WIDTH, y); }
  c.stroke();
  c.save(); c.translate(WIDTH / 2, 275); c.rotate(-0.3 + time * 0.008);
  c.strokeStyle = '#a9bfff12'; c.lineWidth = 1;
  for (const r of [155, 246, 338, 430]) { c.beginPath(); c.ellipse(0, 0, r, r * 0.7, 0, 0, TAU); c.stroke(); }
  c.setLineDash([4, 10]); c.beginPath(); c.arc(0, 0, 350, 0, TAU); c.stroke(); c.setLineDash([]); c.restore();
  for (let i = 0; i < 62; i++) {
    const x = (i * 157.79 + 38) % WIDTH;
    const y = (i * 113.37 + time * (7 + i % 5)) % HEIGHT;
    const alpha = 0.16 + (Math.sin(i + time * 0.8) + 1) * 0.14;
    c.fillStyle = `rgba(224,238,255,${alpha})`;
    c.fillRect(x, y, i % 7 === 0 ? 3 : 1.5, i % 7 === 0 ? 3 : 1.5);
    if (i % 13 === 0) { line(c, [x - 5, y, x + 7, y], '#c8e5ef44', 1); line(c, [x + 1, y - 6, x + 1, y + 6], '#c8e5ef44', 1); }
  }
  c.save(); c.translate(90, 260); c.rotate(-0.24);
  c.globalAlpha = 0.10; rect(c, -67, -46, 134, 92, 6, '#6f8cdd', '#c2d7ff');
  line(c, [-65, -44, 0, 0, 65, -44], '#c2d7ff', 2); c.restore();
  c.save(); c.translate(650, 630); c.rotate(0.4); c.globalAlpha = 0.12;
  rect(c, -55, -48, 110, 96, 2, '#a8b9f8', '#c2d7ff');
  for (let i = 0; i < 4; i++) line(c, [-30, -20 + i * 15, 30, -20 + i * 15], '#c2d7ff', 3);
  c.restore();
  text(c, `R.T.S. / SECTOR 0${stage + 1}`, 24, HEIGHT - 24, 12, '#7898cb', 'left');
  text(c, '所有来件，原路退回', WIDTH - 24, HEIGHT - 24, 12, '#7898cb', 'right');
  line(c, [16, 44, 16, 16, 44, 16], '#98bed566');
  line(c, [WIDTH - 44, 16, WIDTH - 16, 16, WIDTH - 16, 44], '#98bed566');
}
function drone(c: Ctx, e: Enemy, time: number) {
  c.save(); c.translate(e.x, e.y); c.rotate(Math.sin(e.age * 2) * 0.09);
  const fan = e.kind === 'fan';
  const bob = Math.sin(time * 16 + e.id) * 3;
  c.globalAlpha = 0.12; circle(c, 0, 12, 43, '#020a2d'); c.globalAlpha = 1;
  line(c, [-22, -8, -39, -16, -47, -8], MINT, 4);
  line(c, [22, -8, 39, -16, 47, -8], MINT, 4);
  for (const side of [-1, 1]) {
    rect(c, side * 42 - 8, -22, 16, 19, 4, '#6c91ac', INK, 3);
    c.fillStyle = MINT; c.fillRect(side * 42 - 14, -27 + bob, 28, 3);
    line(c, [side * 20, 17, side * 30, 30, side * 14, 38], '#f9bb81', 5);
    circle(c, side * 21, 17, 4, CREAM, INK);
  }
  rect(c, -29, -22, 58, 44, 8, e.hit > 0 ? '#ffffff' : fan ? '#9ce9db' : '#ffab81', INK, 3);
  rect(c, -24, -18, 48, 15, 4, fan ? '#c3fff1' : '#ffd7aa');
  line(c, [-26, -19, 0, 2, 26, -19], INK, 2.5);
  rect(c, -18, 6, 36, 13, 3, INK);
  circle(c, -8, 12, 3, LIME); circle(c, 8, 12, 3, LIME);
  rect(c, -8, 21, 16, 10, 2, '#446685', INK, 2);
  circle(c, 0, 28, 4 + Math.max(0, 0.4 - e.timer) * 8, e.timer < 0.4 ? CREAM : CORAL);
  if (e.hp < e.maxHp) { rect(c, -24, -35, 48, 4, 2, '#071638'); rect(c, -24, -35, 48 * e.hp / e.maxHp, 4, 2, LIME); }
  c.restore();
}
function boss(c: Ctx, e: Enemy, time: number, stage: number) {
  c.save(); c.translate(e.x, e.y);
  const final = stage === 5;
  const angry = e.hp < e.maxHp * 0.45;
  const color = final ? '#d9f29c' : stage === 3 ? '#a1e4e1' : '#ff9d7f';
  const pulse = 1 + Math.sin(time * 3) * 0.02;
  c.scale(pulse, pulse);
  c.globalAlpha = 0.14; circle(c, 0, 8, 104, '#020921'); c.globalAlpha = 1;
  c.save(); c.rotate(time * (angry ? -0.4 : 0.15));
  c.strokeStyle = '#b1d4f03d'; c.lineWidth = 1.5; c.setLineDash([12, 9]); c.beginPath(); c.arc(0, 0, 113, 0, TAU); c.stroke(); c.setLineDash([]);
  for (let i = 0; i < 8; i++) { c.rotate(TAU / 8); rect(c, 103, -4, 18, 8, 2, '#b0d3dc44'); } c.restore();
  for (const side of [-1, 1]) {
    for (let i = 0; i < (final ? 3 : 2); i++) {
      const lift = Math.sin(time * 2 + i * 2) * 9;
      const x = side * (104 + i * 12), y = -22 + i * 42 + lift;
      line(c, [side * 52, -20 + i * 24, side * 82, -37 + i * 45, x, y], INK, 16);
      line(c, [side * 52, -20 + i * 24, side * 82, -37 + i * 45, x, y], '#7991aa', 9);
      circle(c, side * 82, -37 + i * 45, 8, color, INK, 3);
      rect(c, x - 12, y - 14, 24, 34, 6, color, INK, 3);
      rect(c, x - 8, y + 7, 16, 20, 3, '#577894', INK, 3);
      rect(c, x - 5, y + 19, 10, 6, 1, e.timer < 0.3 ? CREAM : CORAL);
      line(c, [x - 7, y - 8, x + 7, y - 8], '#fff9d699', 2);
    }
  }
  if (final) {
    c.save(); c.rotate(-0.12); rect(c, -38, -107, 76, 26, 5, '#e8f9ba', INK, 3);
    rect(c, -15, -84, 30, 29, 5, '#8ab5a0', INK, 3); text(c, '总 局', 0, -93, 14, INK, 'center', true); c.restore();
  } else {
    rect(c, -40, -86, 80, 30, 3, CREAM, INK, 3);
    for (let i = 0; i < 3; i++) line(c, [-28, -79 + i * 7, 18 + i * 5, -79 + i * 7], '#75959f', 2);
  }
  rect(c, -66, -58, 132, 110, 17, '#526981', INK, 4);
  rect(c, -62, -60, 124, 101, 13, e.hit > 0 ? '#ffffff' : color, INK, 4);
  rect(c, -54, -52, 108, 14, 6, '#ffffff44');
  for (let i = 0; i < 4; i++) { line(c, [-58, -27 + i * 12, -45, -27 + i * 12], INK, 2); line(c, [45, -27 + i * 12, 58, -27 + i * 12], INK, 2); }
  rect(c, -38, -32, 76, 36, 8, INK);
  const eye = angry ? CORAL : LIME;
  if (angry) { line(c, [-28, -20, -12, -13], eye, 5); line(c, [12, -13, 28, -20], eye, 5); }
  else { rect(c, -26, -23, 12, 15, 3, eye); rect(c, 14, -23, 12, 15, 3, eye); }
  rect(c, -44, 15, 88, 19, 4, '#73859b', INK, 3);
  for (let i = 0; i < 7; i++) rect(c, -38 + i * 11, 19, 7, 8, 1, CREAM);
  rect(c, -32, 41, 64, 14, 4, INK);
  rect(c, -25, 48, 50, 27, 2, CREAM, INK, 2);
  text(c, final ? '驳回' : stage === 3 ? '无效' : '速回', 0, 62, 15, '#d65f51', 'center', true);
  for (const side of [-1, 1]) circle(c, side * 54, 29, 4, CREAM, INK, 2);
  c.restore();
}
function player(c: Ctx, g: Game, time: number, demo: boolean) {
  const p = g.player;
  const holding = demo || p.holding;
  const count = demo ? 14 : p.orbit.length;
  c.save(); c.translate(p.x, p.y);
  if (holding) {
    const r = catchRadius(g);
    const glow = c.createRadialGradient(0, 0, 30, 0, 0, r);
    glow.addColorStop(0, '#a5f7cf03'); glow.addColorStop(0.72, '#a5f7cf07'); glow.addColorStop(0.93, '#a5f7cf1f'); glow.addColorStop(1, '#a5f7cf00');
    circle(c, 0, 0, r, glow);
    c.save(); c.rotate(-time * 0.7); c.strokeStyle = p.heat > 0.75 ? CORAL : '#cfff9a66'; c.lineWidth = 1.8; c.setLineDash([12, 10]); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); c.restore();
    for (let i = 0; i < 5; i++) {
      c.save(); c.rotate(time * 1.5 + i * TAU / 5); c.strokeStyle = '#b0ffbd36'; c.lineWidth = 1.3;
      c.beginPath(); c.arc(0, 0, r * (0.4 + ((time * 0.6 + i * 0.2) % 0.6)), 0, 0.65); c.stroke(); c.restore();
    }
  }
  for (let i = 0; i < count; i++) {
    const r = 48 + Math.floor(i / 16) * 17;
    const a = time * 2.9 + i * TAU / Math.min(16, count) + Math.floor(i / 16) * 0.3;
    envelope(c, Math.cos(a) * r, Math.sin(a) * r, a + Math.PI / 2, 8, i % 5 === 0 ? '#ffc899' : LIME);
  }
  if (p.invulnerable > 0 && !demo) { c.strokeStyle = '#f9f4df99'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 36 + Math.sin(time * 25) * 3, 0, TAU); c.stroke(); }
  if (p.invulnerable > 0 && Math.floor(time * 16) % 2 === 0 && !demo) c.globalAlpha = 0.55;
  c.rotate(p.tilt);
  for (const side of [-1, 1]) {
    c.beginPath(); c.moveTo(side * 15, -17); c.lineTo(side * 35, 13); c.lineTo(side * 20, 21); c.closePath(); c.fillStyle = CORAL; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
    line(c, [side * 26, 16, side * 28, 26 + Math.sin(time * 20) * 5], '#a1fff0', 5);
  }
  c.save(); c.rotate(time * -1.6); c.scale(1.3, 0.62); c.strokeStyle = holding ? LIME : MINT; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 25, 0, TAU); c.stroke(); c.restore();
  circle(c, 0, 0, 23, '#07162e', '#c6f5dd', 3);
  const shine = c.createRadialGradient(-9, -10, 0, 0, 0, 25); shine.addColorStop(0, '#385d75'); shine.addColorStop(0.7, '#061425');
  circle(c, 0, 0, 18, shine);
  line(c, [-11, 1, -3, 8, 11, -7], LIME, 3);
  circle(c, -8, -12, 3, '#ecffdf');
  c.restore();
  if (count > 0 && !demo) {
    rect(c, p.x - 25, p.y + 78, 50, 24, 5, count >= 12 ? LIME : '#10224c', count >= 12 ? INK : '#7da9ac');
    text(c, `${count}/${capacity(g)}`, p.x, p.y + 90, 13, count >= 12 ? INK : CREAM, 'center', true);
  }
}
export function draw(c: Ctx, g: Game, clock: number, reducedMotion = false) {
  c.save();
  background(c, reducedMotion ? 0 : clock, g.stage);
  if (!reducedMotion && g.shake > 0) c.translate(Math.sin(clock * 131) * g.shake * 0.4, Math.cos(clock * 147) * g.shake * 0.4);
  const demo = g.phase === 'ready';
  if (demo) {
    const e: Enemy = { id: 0, x: WIDTH / 2 + Math.sin(clock * 0.6) * 45, y: 198 + Math.sin(clock) * 10, kind: 'boss', radius: 66, hp: 100, maxHp: 100, age: clock, timer: 1, hit: 0, homeX: 360, pattern: 0 };
    boss(c, e, clock, 5);
    for (let i = 0; i < 26; i++) {
      const travel = (clock * 0.11 + i / 26) % 1;
      const angle = Math.PI * 0.25 + (i % 9) / 9 * Math.PI * 0.5;
      const x = WIDTH / 2 + Math.cos(angle) * travel * 420;
      const y = 210 + Math.sin(angle) * travel * 410;
      envelope(c, x, y, angle - Math.PI / 2, 10, i % 4 === 0 ? '#ffbd83' : '#dfff9a');
    }
    text(c, '对方火力越猛，你的回信越重。', WIDTH / 2, 66, 20, '#d5e9ed');
  }
  for (const beam of g.beams) {
    const firing = beam.age >= 1.25;
    c.fillStyle = firing ? '#ff765cbc' : '#ff765c15'; c.fillRect(beam.x - beam.width / 2, 0, beam.width, HEIGHT);
    c.save(); c.setLineDash(firing ? [] : [12, 9]); line(c, [beam.x, 0, beam.x, HEIGHT], firing ? '#fff3d6' : '#ff998c', firing ? 6 : 2); c.restore();
    if (!firing) { rect(c, beam.x - 30, HEIGHT - 125, 60, 30, 3, CORAL); text(c, '避 让', beam.x, HEIGHT - 110, 14, INK, 'center', true); }
  }
  for (const e of g.enemies) { if (e.kind === 'boss') boss(c, e, clock, g.stage); else drone(c, e, clock); }
  for (const b of g.bullets) envelope(c, b.x, b.y, Math.atan2(b.vy, b.vx) + (b.friendly ? 0 : -Math.PI / 2), b.friendly ? b.heavy ? 14 : 11 : b.heavy ? 13 : 10, b.friendly ? LIME : b.heavy ? '#ffbd83' : '#c5ece3', b.friendly);
  player(c, g, clock, demo);
  for (const p of g.particles) {
    c.globalAlpha = Math.max(0, p.life / p.maxLife); c.fillStyle = p.color;
    c.save(); c.translate(p.x, p.y); c.rotate(p.life * 6); c.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6); c.restore();
  }
  c.globalAlpha = 1;
  for (const t of g.texts) {
    c.globalAlpha = Math.min(1, t.life * 3);
    c.save(); if (t.big) { c.translate(t.x, t.y); c.rotate(-0.08); rect(c, -120, -26, 240, 52, 4, '#0a1b49e8', t.color, 2); text(c, t.text, 0, 0, 26, t.color, 'center', true); }
    else text(c, t.text, t.x, t.y, 18, t.color, 'center', true);
    c.restore();
  }
  c.globalAlpha = 1;
  const b = g.enemies.find(e => e.kind === 'boss');
  if (b) {
    rect(c, 130, 22, WIDTH - 260, 10, 4, '#061333');
    rect(c, 130, 22, (WIDTH - 260) * Math.max(0, b.hp / b.maxHp), 10, 4, b.hp < b.maxHp * 0.45 ? CORAL : '#b4eacb');
    text(c, STAGES[g.stage].sender, WIDTH / 2, 48, 15, CREAM);
  }
  if (g.stageTime < 3.5 && g.phase === 'playing' && g.stage > 0) {
    c.globalAlpha = Math.min(1, g.stageTime * 2, (3.5 - g.stageTime) * 2);
    rect(c, 110, HEIGHT / 2 - 51, WIDTH - 220, 100, 5, '#0b1f56e8', '#a9cbbf', 1);
    text(c, `第 ${g.stage + 1} 封 / ${STAGES[g.stage].name}`, WIDTH / 2, HEIGHT / 2 - 12, 30, CREAM, 'center', true);
    text(c, STAGES[g.stage].subtitle, WIDTH / 2, HEIGHT / 2 + 23, 14, '#b9d7d8');
    c.globalAlpha = 1;
  }
  if (g.flash > 0 && !reducedMotion) { c.globalAlpha = g.flash * 0.3; c.fillStyle = LIME; c.fillRect(0, 0, WIDTH, HEIGHT); }
  c.restore();
}
