export const WIDTH = 720;
export const HEIGHT = 840;
export const STEP = 1 / 120;
export type Phase = 'ready' | 'playing' | 'upgrade' | 'won' | 'lost';
export type Difficulty = 'casual' | 'standard' | 'express';
export type UpgradeId = 'pocket' | 'magnet' | 'stamp' | 'carbon' | 'coolant' | 'insurance' | 'lightning' | 'nova';
export type Vec = { x: number; y: number };
export type Input = { x: number; y: number; target: Vec | null; holding: boolean; pulse: boolean };
export type Bullet = Vec & { id: number; vx: number; vy: number; friendly: boolean; power: number; target: number; life: number; heavy: boolean };
export type Enemy = Vec & { id: number; kind: 'drone' | 'fan' | 'boss'; hp: number; maxHp: number; radius: number; timer: number; age: number; homeX: number; hit: number; pattern: number };
export type Beam = { x: number; age: number; life: number; width: number };
export type Particle = Vec & { vx: number; vy: number; life: number; maxLife: number; color: string; size: number };
export type FloatText = Vec & { text: string; life: number; color: string; big: boolean };
export type GameEvent = 'catch' | 'send' | 'mega' | 'hit' | 'kill' | 'hurt' | 'clear' | 'pulse' | 'overheat';
export type Upgrade = { id: UpgradeId; name: string; caption: string; description: string; icon: string };
export const UPGRADES: Upgrade[] = [
  { id: 'pocket', name: '异次元邮袋', caption: '装得更多，退得更狠', description: '弹仓容量 +8。一次退回 12 发以上，触发批量退件加成。', icon: '▣' },
  { id: 'magnet', name: '远程签收', caption: '手伸长一点', description: '吸收半径 +24。更轻松地接住散落的弹幕。', icon: '◎' },
  { id: 'stamp', name: '加盖急件章', caption: '每一发都有分量', description: '退件基础伤害 +1，适用于所有捕获的弹药。', icon: '↗' },
  { id: 'carbon', name: '复写联', caption: '这封信，抄送一份', description: '每退回 3 发，额外生成 1 发追踪副本。可叠加。', icon: '⧉' },
  { id: 'coolant', name: '冷萃咖啡', caption: '冷静，别炸了', description: '吸收产生的热量降低 25%，释放后的散热速度提高。', icon: '◒' },
  { id: 'insurance', name: '全额运费险', caption: '人没事就好', description: '护盾上限 +1，并立即修复 3 格护盾。', icon: '+' },
  { id: 'lightning', name: '连带责任', caption: '收件人，以及相关人', description: '退件命中后，对附近另一名敌人造成 2 点连锁伤害。', icon: 'ϟ' },
  { id: 'nova', name: '当面退件', caption: '顺便把周围清一清', description: '批量退件时引爆冲击环，清除近身弹幕并伤害附近敌人。', icon: '✳' },
];
export const STAGES = [
  { name: '试营业', sender: '分拣无人机', subtitle: '第一天上班，先学会拒收。', count: 5, boss: false },
  { name: '催件主管', sender: '催件主管 · 多臂打字机', subtitle: '“我只说最后一次。”——它说了三百次。', count: 1, boss: true },
  { name: '垃圾邮件', sender: '群发中心', subtitle: '它们以为数量能解决一切。', count: 9, boss: false },
  { name: '无效申诉', sender: '申诉驳回机 · 双轨扫描器', subtitle: '红色扫描线不能签收，先躲开。', count: 1, boss: true },
  { name: '全网抄送', sender: '快件蜂群', subtitle: '这一次，让所有寄件人同时收到。', count: 12, boss: false },
  { name: '最终解释权', sender: '总局 · 无限公章', subtitle: '请把“最终解释权”也退回去。', count: 1, boss: true },
];
export type Game = {
  phase: Phase; difficulty: Difficulty; seed: number; nextId: number; time: number; stageTime: number; stage: number;
  player: Vec & { hp: number; maxHp: number; invulnerable: number; heat: number; cooldown: number; pulseCooldown: number; holding: boolean; orbit: number[]; tilt: number };
  bullets: Bullet[]; enemies: Enemy[]; beams: Beam[]; particles: Particle[]; texts: FloatText[]; events: GameEvent[];
  upgrades: Record<UpgradeId, number>; choices: UpgradeId[]; score: number; caught: number; returned: number; biggest: number; kills: number;
  stageKills: number; spawned: number; spawnTimer: number; shake: number; flash: number; combo: number; comboTime: number;
  tutorial: number; lastVolley: number; clearDelay: number;
};
export const EMPTY_INPUT: Input = { x: 0, y: 0, target: null, holding: false, pulse: false };
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
export const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
export function random(g: Game): number {
  g.seed = (Math.imul(g.seed, 1664525) + 1013904223) >>> 0;
  return g.seed / 4294967296;
}
export function capacity(g: Game) { return 18 + g.upgrades.pocket * 8; }
export function catchRadius(g: Game) { return 116 + g.upgrades.magnet * 24; }
export function createGame(seed = 4317, difficulty: Difficulty = 'standard'): Game {
  return {
    phase: 'ready', difficulty, seed: seed >>> 0, nextId: 1, time: 0, stageTime: 0, stage: 0,
    player: { x: WIDTH / 2, y: HEIGHT * 0.73, hp: difficulty === 'casual' ? 8 : difficulty === 'express' ? 4 : 6, maxHp: difficulty === 'casual' ? 8 : difficulty === 'express' ? 4 : 6, invulnerable: 0, heat: 0, cooldown: 0, pulseCooldown: 0, holding: false, orbit: [], tilt: 0 },
    bullets: [], enemies: [], beams: [], particles: [], texts: [], events: [],
    upgrades: { pocket: 0, magnet: 0, stamp: 0, carbon: 0, coolant: 0, insurance: 0, lightning: 0, nova: 0 }, choices: [],
    score: 0, caught: 0, returned: 0, biggest: 0, kills: 0, stageKills: 0, spawned: 0, spawnTimer: 0.7,
    shake: 0, flash: 0, combo: 0, comboTime: 0, tutorial: 0, lastVolley: 0, clearDelay: 0,
  };
}
export function startGame(g: Game) { if (g.phase === 'ready') g.phase = 'playing'; }
export function burst(g: Game, pos: Vec, color: string, count: number, force = 180) {
  for (let i = 0; i < count; i++) {
    const angle = random(g) * Math.PI * 2;
    const speed = force * (0.25 + random(g));
    const life = 0.25 + random(g) * 0.55;
    g.particles.push({ x: pos.x, y: pos.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life, maxLife: life, color, size: 2 + random(g) * 5 });
  }
  if (g.particles.length > 360) g.particles.splice(0, g.particles.length - 360);
}
function label(g: Game, pos: Vec, text: string, color = '#e2ff9c', big = false) {
  g.texts.push({ ...pos, text, color, big, life: big ? 1.7 : 0.9 });
}
function catchBullet(g: Game, b: Bullet) {
  if (g.player.orbit.length < capacity(g)) {
    g.player.orbit.push(b.heavy ? 1.7 : 1);
    g.caught++;
    g.score += 5;
    g.events.push('catch');
    if (g.tutorial === 0) g.tutorial = 1;
    if (g.player.orbit.length === 12) label(g, { x: g.player.x, y: g.player.y - 72 }, '批量退件就绪', '#e2ff9c');
  } else {
    g.player.heat = Math.min(1, g.player.heat + 0.017);
  }
  b.life = 0;
  burst(g, b, b.heavy ? '#ffbe76' : '#e2ff9c', 3, 70);
}
export function release(g: Game, overheated = false) {
  const p = g.player;
  p.holding = false;
  const count = p.orbit.length;
  if (!count) return;
  const targets = g.enemies.filter(e => e.hp > 0).sort((a, b) => distance(a, p) - distance(b, p));
  const copies = Math.floor(count / 3) * g.upgrades.carbon;
  const power = (3 + g.upgrades.stamp) * (count >= 12 ? 1.5 : 1) * (overheated ? 0.65 : 1);
  for (let i = 0; i < count + copies; i++) {
    const target = targets[i % Math.max(1, targets.length)];
    const direction = target ? Math.atan2(target.y - p.y, target.x - p.x) : -Math.PI / 2;
    const angle = direction + (i - (count + copies - 1) / 2) * 0.075;
    const origin = g.time * 3 + i * Math.PI * 2 / count;
    g.bullets.push({ id: g.nextId++, x: p.x + Math.cos(origin) * 30, y: p.y + Math.sin(origin) * 30, vx: Math.cos(angle) * 620, vy: Math.sin(angle) * 620, friendly: true, power: power * (p.orbit[i % count] ?? 1), target: target?.id ?? -1, life: 3.5, heavy: count >= 12 });
  }
  g.returned += count + copies;
  g.biggest = Math.max(g.biggest, count);
  g.lastVolley = count;
  g.shake = Math.max(g.shake, count >= 12 ? 9 : 4);
  g.flash = count >= 12 ? 0.24 : 0.06;
  g.events.push(count >= 12 ? 'mega' : 'send');
  label(g, { x: p.x, y: p.y - 70 }, overheated ? '过热退件！' : count >= 12 ? `拒 收 ×${count}` : `退回 ${count} 件`, count >= 12 ? '#e2ff9c' : '#f9f4df', count >= 12);
  if (count >= 12 && g.upgrades.nova) {
    const radius = 170 + 35 * g.upgrades.nova;
    for (const b of g.bullets) if (!b.friendly && distance(b, p) < radius) b.life = 0;
    for (const e of g.enemies) if (distance(e, p) < radius + e.radius) damageEnemy(g, e, 18 * g.upgrades.nova);
    burst(g, p, '#e2ff9c', 35, 380);
  }
  p.orbit = [];
  p.heat = Math.max(0, p.heat - 0.28);
  if (g.tutorial < 2) g.tutorial = 2;
}
function hurt(g: Game) {
  if (g.player.invulnerable > 0) return;
  g.player.hp--;
  g.player.invulnerable = 1.6;
  g.combo = 0;
  g.shake = 12;
  g.events.push('hurt');
  burst(g, g.player, '#ff796c', 20);
  label(g, { x: g.player.x, y: g.player.y - 45 }, '护盾 −1', '#ff9b89');
  if (g.player.hp <= 0) {
    g.phase = 'lost';
    g.player.holding = false;
    burst(g, g.player, '#ff796c', 70, 320);
  }
}
function damageEnemy(g: Game, e: Enemy, damage: number) {
  if (e.hp <= 0) return;
  e.hp -= damage;
  e.hit = 0.1;
  if (e.hp > 0) { g.events.push('hit'); return; }
  g.kills++;
  g.stageKills++;
  g.combo++;
  g.comboTime = 4;
  g.score += (e.kind === 'boss' ? 1800 : 120) * Math.min(5, g.combo);
  g.shake = e.kind === 'boss' ? 18 : 5;
  g.events.push('kill');
  burst(g, e, '#ffbe76', e.kind === 'boss' ? 90 : 24, e.kind === 'boss' ? 380 : 220);
  burst(g, e, '#f9f4df', 14, 130);
  label(g, e, e.kind === 'boss' ? '已退回寄件人' : g.combo > 1 ? `${g.combo} 连退` : '拒收成功', '#e2ff9c', e.kind === 'boss');
}
function spawnEnemy(g: Game) {
  const boss = STAGES[g.stage].boss;
  const index = g.spawned;
  const hpScale = g.difficulty === 'casual' ? 0.8 : g.difficulty === 'express' ? 1.2 : 1;
  const hp = (boss ? 145 + Math.floor(g.stage / 2) * 105 : 12 + g.stage * 2) * hpScale;
  const x = boss ? WIDTH / 2 : [WIDTH / 2, 160, 560, 260, 470][index % 5];
  g.enemies.push({ id: g.nextId++, x, y: boss ? 155 : 115 + (index % 2) * 80, homeX: x, kind: boss ? 'boss' : index % 3 === 2 ? 'fan' : 'drone', hp, maxHp: hp, radius: boss ? 66 : 27, timer: index === 0 ? 0.7 : 1.2, age: 0, hit: 0, pattern: 0 });
  g.spawned++;
}
function shoot(g: Game, e: Enemy) {
  const aim = Math.atan2(g.player.y - e.y, g.player.x - e.x);
  const speed = (g.difficulty === 'casual' ? 140 : g.difficulty === 'express' ? 210 : 170) + g.stage * 10;
  const boss = e.kind === 'boss';
  const furious = e.hp < e.maxHp * 0.45;
  const n = boss ? (furious ? 22 : 16) : e.kind === 'fan' ? 9 : 5;
  const ring = boss && e.pattern % 3 === 1;
  for (let i = 0; i < n; i++) {
    const angle = ring ? i * Math.PI * 2 / n + e.age * 0.25 : aim + (i - (n - 1) / 2) * (boss ? 0.105 : 0.13);
    g.bullets.push({ id: g.nextId++, x: e.x + Math.cos(angle) * (e.radius + 8), y: e.y + Math.sin(angle) * (e.radius + 8), vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, friendly: false, power: 1, target: -1, life: 10, heavy: boss && i % 5 === 0 });
  }
  e.pattern++;
  if (boss && g.stage >= 3 && e.pattern % (furious ? 2 : 3) === 0) {
    g.beams.push({ x: g.player.x, age: 0, life: 1.8, width: 38 });
    if (g.stage === 5) g.beams.push({ x: clamp(WIDTH - g.player.x, 60, WIDTH - 60), age: 0, life: 1.8, width: 38 });
  }
  e.timer = boss ? (furious ? 0.86 : 1.3) : 2.0 - g.stage * 0.13;
}
export function chooseUpgrade(g: Game, id: UpgradeId): boolean {
  if (g.phase !== 'upgrade' || !g.choices.includes(id)) return false;
  g.upgrades[id]++;
  if (id === 'insurance') { g.player.maxHp++; g.player.hp = Math.min(g.player.maxHp, g.player.hp + 3); }
  g.stage++;
  g.stageTime = 0;
  g.stageKills = 0;
  g.spawned = 0;
  g.spawnTimer = 1;
  g.clearDelay = 0;
  g.player.x = WIDTH / 2;
  g.player.y = HEIGHT * 0.73;
  g.player.holding = false;
  g.player.heat = 0;
  g.player.cooldown = 0;
  g.player.pulseCooldown = 0;
  g.player.invulnerable = 1.5;
  g.player.orbit = [];
  g.bullets = [];
  g.beams = [];
  g.texts = [];
  g.choices = [];
  g.phase = 'playing';
  return true;
}
function finishStage(g: Game) {
  g.bullets = [];
  g.beams = [];
  g.player.orbit = [];
  g.player.holding = false;
  g.player.hp = Math.min(g.player.maxHp, g.player.hp + 1);
  g.events.push('clear');
  g.score += 500;
  if (g.stage === STAGES.length - 1) { g.phase = 'won'; return; }
  const pool = UPGRADES.filter(u => g.upgrades[u.id] < 3).map(u => u.id);
  g.choices = [];
  while (g.choices.length < 3 && pool.length) {
    g.choices.push(pool.splice(Math.floor(random(g) * pool.length), 1)[0]);
  }
  g.phase = 'upgrade';
}
export function step(g: Game, input: Input, dt = STEP) {
  if (g.phase !== 'playing') return;
  dt = clamp(dt, 0, 1 / 30);
  const p = g.player;
  g.time += dt;
  g.stageTime += dt;
  p.invulnerable = Math.max(0, p.invulnerable - dt);
  p.cooldown = Math.max(0, p.cooldown - dt);
  p.pulseCooldown = Math.max(0, p.pulseCooldown - dt);
  g.shake = Math.max(0, g.shake - dt * 24);
  g.flash = Math.max(0, g.flash - dt);
  g.comboTime -= dt;
  if (g.comboTime <= 0) g.combo = 0;
  const wantsHold = input.holding && p.cooldown <= 0;
  if (p.holding && !wantsHold) release(g);
  p.holding = wantsHold;
  const dx = input.target ? input.target.x - p.x : input.x;
  const dy = input.target ? input.target.y - p.y : input.y;
  const length = Math.hypot(dx, dy);
  const movement = input.target ? Math.min(length, 430 * dt) : Math.min(1, length) * 350 * dt;
  if (length > 0.001) { p.x += dx / length * movement; p.y += dy / length * movement; }
  p.tilt += ((length > 1 ? dx / length : 0) * 0.25 - p.tilt) * dt * 12;
  p.x = clamp(p.x, 28, WIDTH - 28);
  p.y = clamp(p.y, 65, HEIGHT - 35);
  if (input.pulse && p.pulseCooldown <= 0) {
    p.pulseCooldown = 6;
    p.invulnerable = Math.max(p.invulnerable, 0.8);
    for (const b of g.bullets) if (!b.friendly && b.life > 0 && distance(p, b) < 210) catchBullet(g, b);
    burst(g, p, '#9ff0e5', 44, 340);
    label(g, { x: p.x, y: p.y - 50 }, '紧急签收', '#9ff0e5');
    g.events.push('pulse');
    g.shake = 4;
  }
  p.heat = clamp(p.heat + (p.holding ? (p.orbit.length ? 0.215 : 0.045) * Math.pow(0.75, g.upgrades.coolant) : -(0.42 + g.upgrades.coolant * 0.12)) * dt, 0, 1);
  if (p.heat >= 1) {
    release(g, true);
    p.cooldown = 1.35;
    p.heat = 1;
    g.events.push('overheat');
  }
  const worldDt = dt * (p.holding ? 0.68 : 1);
  g.spawnTimer -= worldDt;
  if (g.spawned < STAGES[g.stage].count && g.spawnTimer <= 0 && g.enemies.length < 4) {
    spawnEnemy(g);
    g.spawnTimer = g.stage === 0 ? 3 : 1.7;
  }
  for (const e of g.enemies) {
    e.age += worldDt;
    e.hit = Math.max(0, e.hit - dt);
    e.x = e.homeX + Math.sin(e.age * (e.kind === 'boss' ? 0.7 : 1.3)) * (e.kind === 'boss' ? 135 : 48);
    e.y += Math.sin(e.age * 2) * worldDt * 7;
    e.timer -= worldDt;
    if (e.timer <= 0 && e.hp > 0) shoot(g, e);
    if (e.hp > 0 && distance(e, p) < e.radius + 14) hurt(g);
  }
  for (const beam of g.beams) {
    beam.age += worldDt;
    beam.life -= worldDt;
    if (beam.age >= 1.25 && Math.abs(p.x - beam.x) < beam.width / 2 + 10) hurt(g);
  }
  g.beams = g.beams.filter(b => b.life > 0);
  for (const b of g.bullets) {
    if (b.life <= 0) continue;
    const bulletDt = b.friendly ? dt : worldDt;
    b.life -= bulletDt;
    if (b.friendly) {
      let target = g.enemies.find(e => e.id === b.target && e.hp > 0);
      if (!target) { target = g.enemies.filter(e => e.hp > 0).sort((a, c) => distance(a, b) - distance(c, b))[0]; b.target = target?.id ?? -1; }
      if (target) {
        const desired = Math.atan2(target.y - b.y, target.x - b.x);
        const current = Math.atan2(b.vy, b.vx);
        const delta = Math.atan2(Math.sin(desired - current), Math.cos(desired - current));
        const angle = current + clamp(delta, -7 * dt, 7 * dt);
        b.vx = Math.cos(angle) * 620;
        b.vy = Math.sin(angle) * 620;
      }
    } else if (p.holding) {
      const d = distance(b, p);
      if (d < catchRadius(g)) {
        if (d < catchRadius(g) * 0.72) { catchBullet(g, b); continue; }
        b.vx += (p.x - b.x) / Math.max(1, d) * dt * 1350;
        b.vy += (p.y - b.y) / Math.max(1, d) * dt * 1350;
      }
    }
    b.x += b.vx * bulletDt;
    b.y += b.vy * bulletDt;
    if (b.friendly) {
      for (const e of g.enemies) {
        if (e.hp > 0 && distance(e, b) < e.radius + 9) {
          damageEnemy(g, e, b.power);
          if (g.upgrades.lightning) {
            const other = g.enemies.find(o => o.id !== e.id && o.hp > 0 && distance(e, o) < 250);
            if (other) {
              damageEnemy(g, other, g.upgrades.lightning * 2);
              for (let i = 0; i < 8; i++) g.particles.push({ x: e.x + (other.x - e.x) * i / 8, y: e.y + (other.y - e.y) * i / 8, vx: 0, vy: 0, life: 0.2, maxLife: 0.2, size: 5, color: '#9ff0e5' });
            }
          }
          burst(g, b, '#e2ff9c', 3, 70);
          b.life = 0;
          break;
        }
      }
    } else if (distance(b, p) < 18) { b.life = 0; hurt(g); }
  }
  g.bullets = g.bullets.filter(b => b.life > 0 && b.x > -100 && b.x < WIDTH + 100 && b.y > -100 && b.y < HEIGHT + 100);
  g.enemies = g.enemies.filter(e => e.hp > 0);
  for (const part of g.particles) { part.x += part.vx * dt; part.y += part.vy * dt; part.vx *= 1 - dt * 3; part.vy *= 1 - dt * 3; part.life -= dt; }
  g.particles = g.particles.filter(part => part.life > 0);
  for (const text of g.texts) { text.y -= dt * 28; text.life -= dt; }
  g.texts = g.texts.filter(text => text.life > 0);
  if (g.phase === 'playing' && g.stageKills >= STAGES[g.stage].count && !g.enemies.length) {
    g.clearDelay += dt;
    if (g.clearDelay >= 1.25) finishStage(g);
  }
}
