// 《折桂》规则核心：一轮月光里扫落桂花，花随斫随合；一轮内打穿桂心，月进一相。
// 纯数据与纯函数。世界坐标：树根 (0,0)，y 向上。

export type Kind = 'gold' | 'red' | 'silver' | 'moon';
export type NodeId =
  | 'edge' | 'wide' | 'swift' | 'crit' | 'critx' | 'chain'
  | 'rich' | 'combo' | 'silver' | 'night' | 'regrow' | 'moon'
  | 'limb' | 'red' | 'boom' | 'rabbit' | 'pestle' | 'store';

export interface Skill {
  name: string;
  base: number;
  growth: number;
  max: number;
  req: NodeId | null; // 前置节点至少一级才显现
  phase: number; // 到此月相才显现
  x: number; // 月宫图上的位置，单位为格，(0,0) 是起点
  y: number;
}

export const SKILLS: Record<NodeId, Skill> = {
  edge: { name: '锋刃', base: 12, growth: 3.11, max: 24, req: null, phase: 0, x: 0, y: 0 },
  wide: { name: '阔斧', base: 21, growth: 4.21, max: 10, req: 'edge', phase: 0, x: -1, y: 0 },
  swift: { name: '疾挥', base: 68, growth: 4.21, max: 10, req: 'edge', phase: 0, x: 0, y: -1 },
  crit: { name: '会心', base: 182, growth: 4.21, max: 8, req: 'swift', phase: 0, x: 0, y: -2 },
  critx: { name: '开山', base: 1370, growth: 5.7, max: 6, req: 'crit', phase: 1, x: -1, y: -2 },
  chain: { name: '月华', base: 395, growth: 4.21, max: 8, req: 'crit', phase: 1, x: 1, y: -2 },
  rich: { name: '花价', base: 15, growth: 3.23, max: 24, req: 'edge', phase: 0, x: 1, y: 0 },
  combo: { name: '连击', base: 137, growth: 4.71, max: 6, req: 'rich', phase: 0, x: 2, y: 0 },
  silver: { name: '银桂', base: 2435, growth: 4.71, max: 6, req: 'combo', phase: 2, x: 3, y: 0 },
  night: { name: '长夜', base: 46, growth: 4.96, max: 8, req: 'rich', phase: 0, x: 1, y: -1 },
  regrow: { name: '速合', base: 107, growth: 4.46, max: 8, req: 'night', phase: 0, x: 2, y: -1 },
  moon: { name: '月桂子', base: 1827, growth: 5.2, max: 5, req: 'regrow', phase: 2, x: 3, y: -1 },
  limb: { name: '折枝', base: 92, growth: 4.71, max: 8, req: 'wide', phase: 0, x: -2, y: 0 },
  red: { name: '丹桂', base: 335, growth: 4.71, max: 6, req: 'limb', phase: 1, x: -3, y: 0 },
  boom: { name: '爆燃', base: 1066, growth: 5.45, max: 5, req: 'red', phase: 2, x: -3, y: -1 },
  rabbit: { name: '玉兔', base: 228, growth: 12.4, max: 4, req: 'wide', phase: 0, x: -1, y: 1 },
  pestle: { name: '捣药', base: 487, growth: 4.46, max: 6, req: 'rabbit', phase: 1, x: -2, y: 1 },
  store: { name: '守月', base: 609, growth: 5.95, max: 5, req: 'rabbit', phase: 1, x: 0, y: 1 },
};

export const PHASE_NAME = ['朔', '眉月', '上弦', '盈凸', '十四', '望'];
export const FINAL_PHASE = 5;
export const TIPS = [8, 12, 17, 23, 30, 36]; // 每棵树的花簇数
export const CLUSTER_HP = [2, 4, 9.5, 26, 97, 260];
export const CLUSTER_VALUE = [1, 2, 3, 4, 5.5, 8];
export const HEART_CLEARS = [7.5, 11, 14, 20.5, 24, 24]; // 打穿桂心需要几树花
export const CLUSTER_RADIUS = 34;
export const MOON_SECONDS = 1; // 一颗月桂子续的月光
export const MOON_LIMIT = 10; // 一轮至多续这么多秒，轮次不能越打越长
const STRIKE_BEAT = 0.14; // 两道斧光之间的最短间隔

export interface State {
  version: 2;
  petals: number;
  lifetime: number;
  phase: number;
  finished: boolean; // 望月之树已折
  lv: Partial<Record<NodeId, number>>;
  rounds: number;
  best: number; // 本月相对桂心的最好成绩 0..1
  last: number; // 上一轮收成，守月按它结算
}

export interface Branch {
  id: number;
  parent: number; // 主干为 -1
  x0: number;
  y0: number;
  x: number;
  y: number;
  depth: number;
  leaves: number[]; // 这根枝上所有花簇的下标
  cluster: number; // 枝梢挂的花簇下标，非枝梢为 -1
  fallen: number; // >0 表示刚折断，倒计时结束长回
}

export interface Cluster {
  id: number;
  branch: number;
  x: number;
  y: number;
  hp: number;
  max: number;
  kind: Kind;
  dead: number; // >0 表示已打落，倒计时
  age: number; // 长出后经过的秒数
  ready: number; // 玉斧下次能砍到它的时刻（按本轮 clock）
}

export interface Round {
  seed: number;
  phase: number;
  branches: Branch[];
  clusters: Cluster[];
  time: number; // 剩余月光
  total: number; // 本轮总月光（含月桂子续的）
  clock: number; // 已经过
  started: boolean;
  over: boolean;
  cooldown: number; // 下一道斧光的倒计时，只管演出节拍
  rabbits: number[]; // 各只玉兔下次出手的倒计时
  earned: number;
  combo: number;
  maxCombo: number;
  lastBreak: number;
  heart: number; // 桂心剩余
  heartMax: number;
  felled: boolean; // 桂心打穿
  outro: number; // 倒树演出剩余
}

export type GameEvent =
  | { type: 'strike'; x: number; y: number; radius: number }
  | { type: 'hit'; cluster: number; damage: number; crit: boolean }
  | { type: 'break'; cluster: number; x: number; y: number; kind: Kind; value: number; combo: number }
  | { type: 'explode'; x: number; y: number; radius: number }
  | { type: 'chain'; x0: number; y0: number; x1: number; y1: number }
  | { type: 'fall'; branch: number; value: number; size: number }
  | { type: 'clear'; value: number } // 一扫而空
  | { type: 'sprout'; cluster: number }
  | { type: 'rabbit'; index: number; cluster: number }
  | { type: 'time'; seconds: number }
  | { type: 'heart' } // 桂心打穿
  | { type: 'end' };

const lv = (s: State, id: NodeId) => s.lv[id] ?? 0;

export function stats(s: State) {
  return {
    damage: 1.52 ** lv(s, 'edge'),
    radius: 58 * (1 + 0.13 * lv(s, 'wide')),
    interval: 0.32 * 0.91 ** lv(s, 'swift'),
    critChance: 0.07 * lv(s, 'crit'),
    critPower: 3 + lv(s, 'critx'),
    chain: 0.08 * lv(s, 'chain'),
    value: 1.3 ** lv(s, 'rich'),
    comboCap: 15 + 15 * lv(s, 'combo'),
    duration: 14 + lv(s, 'night'),
    regrow: 2.8 * 0.9 ** lv(s, 'regrow'),
    silver: 0.045 * lv(s, 'silver'),
    moon: 0.016 * lv(s, 'moon'),
    red: 0.05 * lv(s, 'red'),
    boomRadius: 105 + 20 * lv(s, 'boom'),
    limb: 0.6 + 0.5 * lv(s, 'limb'),
    rabbits: lv(s, 'rabbit'),
    rabbitInterval: 1.5 * 0.86 ** lv(s, 'pestle'),
    rabbitPower: 1 + 0.25 * lv(s, 'pestle'),
    store: lv(s, 'store'),
  };
}
export type Stats = ReturnType<typeof stats>;

export const createState = (): State => ({ version: 2, petals: 0, lifetime: 0, phase: 0, finished: false, lv: {}, rounds: 0, best: 0, last: 0 });

export const costOf = (s: State, id: NodeId) => Math.round(SKILLS[id].base * SKILLS[id].growth ** lv(s, id));
export function visible(s: State, id: NodeId): boolean {
  const k = SKILLS[id];
  return lv(s, id) > 0 || (s.phase >= k.phase && (!k.req || lv(s, k.req) > 0));
}
export function buy(s: State, id: NodeId): boolean {
  const cost = costOf(s, id);
  if (!visible(s, id) || lv(s, id) >= SKILLS[id].max || s.petals < cost) return false;
  s.petals -= cost;
  s.lv[id] = lv(s, id) + 1;
  return true;
}

function random(r: Round): number {
  r.seed = (r.seed + 0x6d2b79f5) | 0;
  let t = r.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * 按月相生成一棵树：花簇先在穹顶里均匀铺开，再按方位二分归并成枝。
 * 同一月相永远是同一棵树，玩家能记住它。
 */
export function buildTree(phase: number): { branches: Branch[]; points: Array<{ x: number; y: number; branch: number }> } {
  const n = TIPS[phase];
  const rx = 215 + 34 * phase;
  const ry = 140 + 20 * phase;
  const cy = 285 + 22 * phase;
  const tips = Array.from({ length: n }, (_, i) => {
    const r = Math.sqrt((i + 0.6) / n);
    const a = i * 2.39996 + phase * 1.7;
    const y = Math.sin(a) * r;
    return { x: Math.cos(a) * r * rx, y: cy + (y < 0 ? y * 0.62 : y) * ry };
  });
  const branches: Branch[] = [{ id: 0, parent: -1, x0: 0, y0: 0, x: 0, y: 118 + 8 * phase, depth: 0, leaves: [], cluster: -1, fallen: 0 }];
  const points: Array<{ x: number; y: number; branch: number }> = [];
  const grow = (parent: Branch, group: typeof tips) => {
    const fx = parent.x;
    const fy = parent.y;
    const sorted = [...group].sort((a, b) => Math.atan2(a.x - fx, a.y - fy + 90) - Math.atan2(b.x - fx, b.y - fy + 90));
    const half = Math.ceil(sorted.length / 2);
    for (const part of [sorted.slice(0, half), sorted.slice(half)]) {
      if (!part.length) continue;
      const leaf = part.length === 1;
      const mx = part.reduce((v, p) => v + p.x, 0) / part.length;
      const my = part.reduce((v, p) => v + p.y, 0) / part.length;
      const b: Branch = {
        id: branches.length,
        parent: parent.id,
        x0: fx,
        y0: fy,
        x: leaf ? mx : fx + (mx - fx) * 0.56,
        y: leaf ? my : fy + (my - fy) * 0.5,
        depth: parent.depth + 1,
        leaves: [],
        cluster: -1,
        fallen: 0,
      };
      branches.push(b);
      if (leaf) {
        b.cluster = points.length;
        points.push({ x: mx, y: my, branch: b.id });
        for (let p: Branch | undefined = b; p; p = branches[p.parent]) p.leaves.push(b.cluster);
      } else grow(b, part);
    }
  };
  grow(branches[0], tips);
  return { branches, points };
}

function kindFor(r: Round, k: Stats): Kind {
  const roll = random(r);
  if (roll < k.moon) return 'moon';
  if (roll < k.moon + k.silver) return 'silver';
  if (roll < k.moon + k.silver + k.red) return 'red';
  return 'gold';
}

function bloom(r: Round, c: Cluster, k: Stats) {
  c.kind = kindFor(r, k);
  c.max = CLUSTER_HP[r.phase] * (c.kind === 'silver' ? 3 : 1);
  c.hp = c.max;
  c.dead = 0;
  c.age = 0;
}

export function startRound(s: State, seed: number): Round {
  const k = stats(s);
  const { branches, points } = buildTree(s.phase);
  const r: Round = {
    seed, phase: s.phase, branches, clusters: [], time: k.duration, total: k.duration, clock: 0,
    started: false, over: false, cooldown: 0,
    rabbits: Array.from({ length: k.rabbits }, (_, i) => k.rabbitInterval * (0.5 + i / 4)),
    earned: 0, combo: 0, maxCombo: 0, lastBreak: -9, heart: 0, heartMax: 0, felled: false, outro: 0,
  };
  r.clusters = points.map((p, id) => ({ id, branch: p.branch, x: p.x, y: p.y, hp: 0, max: 0, kind: 'gold' as Kind, dead: 0, age: 9, ready: 0 }));
  for (const c of r.clusters) {
    bloom(r, c, k);
    c.age = 9;
  }
  r.heartMax = r.heart = Math.round(points.length * CLUSTER_HP[s.phase] * HEART_CLEARS[s.phase]);
  return r;
}

function earn(s: State, r: Round, value: number) {
  r.earned += value;
  s.petals += value;
  s.lifetime += value;
}

function damage(s: State, r: Round, k: Stats, c: Cluster, amount: number, events: GameEvent[], queue: Cluster[]) {
  if (c.dead > 0) return;
  const crit = random(r) < k.critChance;
  const dealt = amount * (crit ? k.critPower : 1);
  c.hp -= dealt;
  events.push({ type: 'hit', cluster: c.id, damage: dealt, crit });
  if (c.hp <= 0) {
    c.hp = 0;
    c.dead = k.regrow;
    queue.push(c);
  }
}

/** 结算这一刻打落的花：连击、爆燃、月华，可能再引发新的打落。 */
function resolve(s: State, r: Round, k: Stats, events: GameEvent[], queue: Cluster[]) {
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i];
    r.combo = r.clock - r.lastBreak < 1.2 ? r.combo + 1 : 1;
    r.lastBreak = r.clock;
    r.maxCombo = Math.max(r.maxCombo, r.combo);
    const worth = c.kind === 'silver' ? 8 : c.kind === 'moon' ? 3 : c.kind === 'red' ? 2 : 1;
    const value = CLUSTER_VALUE[r.phase] * k.value * worth * (1 + 0.04 * Math.min(r.combo, k.comboCap));
    earn(s, r, value);
    r.heart -= c.max;
    events.push({ type: 'break', cluster: c.id, x: c.x, y: c.y, kind: c.kind, value, combo: r.combo });
    if (c.kind === 'moon' && r.total < k.duration + MOON_LIMIT) {
      r.time += MOON_SECONDS;
      r.total += MOON_SECONDS;
      events.push({ type: 'time', seconds: MOON_SECONDS });
    }
    if (c.kind === 'red') {
      events.push({ type: 'explode', x: c.x, y: c.y, radius: k.boomRadius });
      for (const o of r.clusters) {
        if (o.dead <= 0 && Math.hypot(o.x - c.x, o.y - c.y) < k.boomRadius) damage(s, r, k, o, k.damage * 3, events, queue);
      }
    }
    if (random(r) < k.chain) {
      let near: Cluster | undefined;
      let best = 260;
      for (const o of r.clusters) {
        const d = Math.hypot(o.x - c.x, o.y - c.y);
        if (o.dead <= 0 && d < best) {
          best = d;
          near = o;
        }
      }
      if (near) {
        events.push({ type: 'chain', x0: c.x, y0: c.y, x1: near.x, y1: near.y });
        damage(s, r, k, near, k.damage * 2, events, queue);
      }
    }
  }
  if (!queue.length) return;

  // 一整根枝的花都落了，枝就折。大枝优先，吞掉它上面的小枝。
  for (const b of r.branches) {
    if (b.fallen > 0 || b.leaves.length < 2 || !b.leaves.every((i) => r.clusters[i].dead > 0)) continue;
    if (!queue.some((c) => b.leaves.includes(c.id))) continue;
    if (b.parent >= 0 && r.branches[b.parent].fallen > 0) continue;
    const worth = b.leaves.length * CLUSTER_VALUE[r.phase] * k.value;
    const wait = k.regrow * 1.3;
    for (const i of b.leaves) r.clusters[i].dead = wait;
    for (const other of r.branches) {
      if (other.leaves.every((i) => b.leaves.includes(i))) other.fallen = wait;
    }
    r.heart -= b.leaves.length * CLUSTER_HP[r.phase] * 0.35;
    if (b.parent < 0) {
      const value = worth * k.limb * 3;
      earn(s, r, value);
      // 一扫而空：树立刻重开，给下一波连击
      for (const i of b.leaves) r.clusters[i].dead = 0.7;
      for (const other of r.branches) other.fallen = 0.7;
      events.push({ type: 'clear', value });
    } else {
      const value = worth * k.limb;
      earn(s, r, value);
      events.push({ type: 'fall', branch: b.id, value, size: b.leaves.length });
    }
  }

  if (r.heart <= 0 && !r.felled) {
    r.heart = 0;
    r.felled = true;
    r.outro = 2.6;
    events.push({ type: 'heart' });
  }
}

/** 推进 dt 秒。cursor 为玉斧在世界坐标中的位置，离场时传 null。 */
export function tick(s: State, r: Round, dt: number, cursor: { x: number; y: number } | null): GameEvent[] {
  const events: GameEvent[] = [];
  if (r.over) return events;
  if (r.felled) {
    r.outro -= dt;
    if (r.outro <= 0) finish(s, r, events);
    return events;
  }
  const k = stats(s);
  const reach = k.radius + CLUSTER_RADIUS * 0.6;
  const under = cursor ? r.clusters.filter((c) => c.dead <= 0 && Math.hypot(c.x - cursor.x, c.y - cursor.y) < reach) : [];
  // 第一次碰到花才开始计时，不催人
  if (!r.started) {
    if (!under.length) return events;
    r.started = true;
  }
  r.clock += dt;
  r.time -= dt;
  r.cooldown -= dt;

  for (const b of r.branches) if (b.fallen > 0) b.fallen = Math.max(0, b.fallen - dt);
  for (const c of r.clusters) {
    c.age += dt;
    if (c.dead > 0) {
      c.dead -= dt;
      if (c.dead <= 0) {
        bloom(r, c, k);
        c.ready = r.clock + 0.15; // 让新花先露个脸
        events.push({ type: 'sprout', cluster: c.id });
      }
    }
  }

  const queue: Cluster[] = [];
  // 每簇花各自冷却：扫到就中，停住不动则按落斧间隔连砍。
  const due = under.filter((c) => c.ready <= r.clock);
  if (cursor && due.length) {
    if (r.cooldown <= 0) {
      r.cooldown = Math.min(k.interval, STRIKE_BEAT);
      events.push({ type: 'strike', x: cursor.x, y: cursor.y, radius: k.radius });
    }
    for (const c of due) {
      c.ready = r.clock + k.interval;
      damage(s, r, k, c, k.damage, events, queue);
    }
  }
  for (let i = 0; i < r.rabbits.length; i++) {
    r.rabbits[i] -= dt;
    if (r.rabbits[i] > 0) continue;
    const live = r.clusters.filter((c) => c.dead <= 0);
    if (!live.length) continue;
    r.rabbits[i] = k.rabbitInterval;
    const c = live[Math.floor(random(r) * live.length)];
    events.push({ type: 'rabbit', index: i, cluster: c.id });
    damage(s, r, k, c, k.damage * k.rabbitPower, events, queue);
  }
  resolve(s, r, k, events, queue);

  if (r.time <= 0 && !r.felled) {
    r.time = 0;
    finish(s, r, events);
  }
  return events;
}

function finish(s: State, r: Round, events: GameEvent[]) {
  r.over = true;
  s.rounds += 1;
  s.last = r.earned;
  if (r.felled) {
    s.best = 0;
    if (s.phase < FINAL_PHASE) s.phase += 1;
    else s.finished = true;
  } else s.best = Math.max(s.best, 1 - r.heart / r.heartMax);
  events.push({ type: 'end' });
}

/** 离开期间玉兔守月：按上一轮收成计，最多算一小时。 */
export function away(s: State, seconds: number): number {
  const minutes = Math.min(60, Math.max(0, seconds / 60));
  const gain = Math.floor(s.last * stats(s).store * 0.08 * minutes);
  s.petals += gain;
  s.lifetime += gain;
  return gain;
}
