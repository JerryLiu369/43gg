import { BEDROCK, CELL, CELL_AREA, cohesion, equilibriumMoisture, type Beach } from './beach.ts';
import { placeTowers, updateTowers, type Tower, type TowerEvent } from './castle.ts';
import { buildBeach, buildWalls, NX, type DayDef } from './levels.ts';
import { chop, planWaves, seaCelerity, waveSurface, type Wave } from './waves.ts';

export type Tool = 'dig' | 'pile' | 'pat';
export type Phase = 'play' | 'ebb' | 'done';

export const DT = 1 / 60;
/** 桶容量（m³） */
export const BUCKET_CAP = 0.04;
export const DIG_RATE = 0.5;
export const PILE_RATE = 0.55;
export const PAT_RATE = 3.2;
/** 潮水回头后退潮演出的时长 */
export const EBB_TIME = 7;
/** 堆出来的沙最多保留的水分：桶里的水会沥掉 */
export const PILE_MOISTURE_CAP = 0.72;

export interface Bucket {
  vol: number;
  m: number;
}

export interface Brush {
  tool: Tool;
  active: boolean;
  x: number;
  y: number;
  px: number;
  py: number;
  /** 半径（格） */
  r: number;
}

export interface DayResult {
  survived: boolean;
  standing: number;
  total: number;
  stars: number;
}

export type GameEvent =
  | { type: 'warn'; wave: Wave }
  | { type: 'break'; wave: Wave; x: number }
  | { type: 'splash'; x: number; y: number; power: number }
  | { type: 'crack' | 'fall'; tower: Tower; cause: TowerEvent['cause'] }
  | { type: 'seep'; x: number; y: number }
  | { type: 'tutorial'; step: number }
  | { type: 'turn' }
  | { type: 'end'; result: DayResult }
  | { type: 'bucket'; state: 'full' | 'empty' };

/** 教学步骤：挖一桶、在城堡前堆墙、拍实 */
export const TUTORIAL_STEPS = 3;

export class Session {
  readonly day: DayDef;
  readonly beach: Beach;
  readonly towers: Tower[];
  readonly waves: Wave[];
  /** 实际流逝的模拟时间 */
  t = 0;
  /** 潮汐时钟（教学时冻结） */
  tt = 0;
  phase: Phase = 'play';
  ebbT = 0;
  bucket: Bucket = { vol: 0, m: 0.4 };
  brush: Brush = { tool: 'dig', active: false, x: 0, y: 0, px: 0, py: 0, r: 3.2 };
  events: GameEvent[] = [];
  tutorialStep: number;
  /** 教学第 2 步：堆在城堡前的沙量 */
  tutorialPiled = 0;
  tutorialPatted = 0;
  celerity = 1.4;
  result: DayResult | null = null;
  stats = { dug: 0, piled: 0, patted: 0, splashes: 0, seep: 0 };
  /** 第一次渗水时的潮汐时钟，-1 表示还没渗过 */
  seepAt = -1;
  private active: Wave[] = [];
  private warned = new Set<Wave>();
  private broke = new Set<Wave>();
  private seepSeen = false;
  private idleFade = 1;
  private tickCount = 0;
  readonly eta: (x: number, y: number) => number;

  /** 菜单背景：潮位不涨，浪照常来，塔不受损 */
  readonly demo: boolean;

  constructor(day: DayDef, opts: { skipTutorial?: boolean; demo?: boolean } = {}) {
    this.demo = !!opts.demo;
    this.day = day;
    this.beach = buildBeach(day);
    this.towers = placeTowers(this.beach, day.castle);
    buildWalls(this.beach, day.castle, day.walls);
    this.waves = planWaves(day.waves, day.duration, day.seed);
    this.tutorialStep = day.tutorial && !opts.skipTutorial ? 0 : TUTORIAL_STEPS;
    this.beach.tide = this.tideAt(0);
    this.eta = (x, y) => this.surface(x, y);
    this.updateCelerity();
    this.beach.fillSea(this.eta);
    const keepWalls = new Float32Array(this.beach.m);
    this.beach.settleMoisture();
    for (let i = 0; i < this.beach.n; i++) {
      if (this.beach.dist[i] >= 1 && keepWalls[i] > 0) this.beach.m[i] = keepWalls[i];
    }
    // 预热几秒，让水面平稳
    for (let k = 0; k < 90; k++) this.beach.tick(DT, this.eta);
  }

  get tutorial() {
    return this.tutorialStep < TUTORIAL_STEPS;
  }

  /** 潮位：缓起缓收的半个余弦，到 duration 时到顶回头。 */
  tideAt(tt: number) {
    const d = this.day;
    const p = Math.min(1, Math.max(0, tt / d.duration));
    return d.tideFrom + (d.tideTo - d.tideFrom) * (1 - Math.cos(Math.PI * p)) * 0.5;
  }

  get tide() {
    return this.beach.tide;
  }

  /** 0..1 涨潮进度 */
  get progress() {
    return Math.min(1, this.tt / this.day.duration);
  }

  private updateCelerity() {
    const depth = this.beach.tide - this.beach.b[Math.floor(NX / 2)];
    this.celerity = seaCelerity(depth);
  }

  private surface(x: number, y: number) {
    const xm = (x - NX / 2) * CELL;
    let eta = this.beach.tide + waveSurface(this.active, this.tt, xm, y * CELL, this.celerity) + chop(this.t, xm);
    if (this.idleFade > 0.001) {
      // 教学时潮汐冻结，留一点轻浪
      const ph = ((this.t + xm * 0.1 - y * CELL / this.celerity) % 6.5) / 6.5;
      const s = Math.sin(ph * Math.PI);
      eta += 0.03 * this.idleFade * s * s * s * s;
    }
    return eta;
  }

  /** 外海某处（世界坐标，z<0 为外海）的水面，供渲染远海使用 */
  farSurface(xm: number, dist: number) {
    let eta = waveSurface(this.waves, this.tt, xm, -dist, this.celerity) + chop(this.t, xm);
    if (this.idleFade > 0.001) {
      const ph = ((this.t + xm * 0.1 + dist / this.celerity) % 6.5) / 6.5;
      const s = Math.sin(ph * Math.PI);
      eta += 0.03 * this.idleFade * s * s * s * s;
    }
    return this.beach.tide + eta;
  }

  setBrush(tool: Tool, x: number, y: number, active: boolean) {
    const b = this.brush;
    if (!b.active || !active) {
      b.px = x;
      b.py = y;
    }
    b.tool = tool;
    b.x = x;
    b.y = y;
    b.active = active;
  }

  tick() {
    if (this.phase === 'done') return;
    this.tickCount++;
    const dt = DT;
    this.t += dt;
    const frozen = this.tutorial;
    if (!frozen && this.phase === 'play') {
      this.tt += dt;
      this.idleFade = Math.max(0, this.idleFade - dt / 3);
    }
    if (this.demo && this.tt > this.day.duration - 8) {
      // 背景演示：浪组循环
      this.tt = 2;
      this.warned.clear();
      this.broke.clear();
    }
    if (this.phase === 'play') {
      this.beach.tide = this.demo ? this.tideAt(this.day.duration * 0.25) : this.tideAt(this.tt);
    } else if (this.phase === 'ebb') {
      this.ebbT += dt;
      // 潮水回头：潮位迅速下落，让玩家看清守下来的城
      const p = Math.min(1, this.ebbT / EBB_TIME);
      this.beach.tide = this.day.tideTo - 0.07 * (p * p * (3 - 2 * p));
    }
    if (this.tickCount % 30 === 0) this.updateCelerity();

    // 只把即将影响海面的浪交给强迫函数
    this.active.length = 0;
    for (const w of this.waves) {
      if (this.phase !== 'play' && w.t0 > this.tt) continue;
      if (w.t0 > this.tt - 16 && w.t0 < this.tt + 12) this.active.push(w);
      if (w.big && !this.warned.has(w) && this.tt > w.t0 - 4.5 && this.phase === 'play') {
        this.warned.add(w);
        this.events.push({ type: 'warn', wave: w });
      }
      if (!this.broke.has(w) && this.tt > w.t0 + this.shoreTravel()) {
        this.broke.add(w);
        if (this.tt - w.t0 < 12) this.events.push({ type: 'break', wave: w, x: NX / 2 });
      }
    }

    this.applyBrush(dt);
    this.beach.tick(dt, this.eta);
    for (const s of this.beach.splashes) {
      this.stats.splashes++;
      this.events.push({ type: 'splash', x: s.x, y: s.y, power: s.power });
    }
    const tev = updateTowers(this.beach, this.towers, dt, this.phase === 'play' && !this.demo);
    for (const e of tev) this.events.push({ type: e.type, tower: e.tower, cause: e.cause });

    if (this.tickCount % 30 === 0) this.checkSeep();

    if (this.phase === 'play' && !this.demo && this.tt >= this.day.duration) {
      this.phase = 'ebb';
      this.events.push({ type: 'turn' });
    } else if (this.phase === 'ebb' && this.ebbT >= EBB_TIME) {
      this.phase = 'done';
      this.result = this.computeResult();
      this.events.push({ type: 'end', result: this.result });
    }
    if (this.keepFallen() && this.phase === 'play') {
      // 主塔倒了：这一天结束
      this.phase = 'ebb';
      this.ebbT = EBB_TIME * 0.4;
    }
  }

  private shoreTravel() {
    // 浪从外海边界走到当前水线大致所需时间
    const b = this.beach;
    const x = Math.floor(NX / 2);
    let y = 0;
    while (y < b.ny - 1 && b.b[y * b.nx + x] < b.tide) y++;
    return (y * CELL) / Math.max(0.4, this.celerity * 0.8);
  }

  keepFallen() {
    return this.towers.some(t => t.kind === 'keep' && t.fallen);
  }

  computeResult(): DayResult {
    const total = this.towers.length;
    const standing = this.towers.filter(t => !t.fallen).length;
    const survived = !this.keepFallen();
    let stars = 0;
    if (survived) {
      stars = 1;
      if (standing - 1 >= Math.ceil((total - 1) / 2)) stars = 2;
      if (standing === total) stars = 3;
    }
    return { survived, standing, total, stars };
  }

  private checkSeep() {
    if (this.seepSeen) return;
    const b = this.beach;
    for (const t of this.towers) {
      if (t.fallen) continue;
      const R = t.r + 6;
      for (let y = Math.floor(t.y - R); y <= t.y + R; y++) {
        for (let x = Math.floor(t.x - R); x <= t.x + R; x++) {
          if (x < 0 || y < 0 || x >= b.nx || y >= b.ny) continue;
          const i = y * b.nx + x;
          if (b.b0[i] > b.tide + 0.005 && b.b[i] < b.tide - 0.004 && b.h[i] > 0.003) {
            this.seepSeen = true;
            this.stats.seep++;
            this.seepAt = this.tt;
            this.events.push({ type: 'seep', x, y });
            return;
          }
        }
      }
    }
  }

  private applyBrush(dt: number) {
    const br = this.brush;
    if (!br.active || this.phase !== 'play') return;
    const dx = br.x - br.px;
    const dy = br.y - br.py;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(dist / (br.r * 0.5)));
    const part = dt / steps;
    for (let k = 1; k <= steps; k++) {
      const x = br.px + (dx * k) / steps;
      const y = br.py + (dy * k) / steps;
      if (br.tool === 'dig') this.dig(x, y, br.r, part);
      else if (br.tool === 'pile') this.pile(x, y, br.r, part);
      else this.pat(x, y, br.r, part);
    }
    br.px = br.x;
    br.py = br.y;
  }

  private forBrush(cx: number, cy: number, r: number, fn: (i: number, w: number) => void) {
    const b = this.beach;
    const r2 = r * r;
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      if (y < 1 || y >= b.ny - 1) continue;
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        if (x < 1 || x >= b.nx - 1) continue;
        const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
        if (d2 >= r2) continue;
        const i = y * b.nx + x;
        if (b.rock[i] || b.solid[i]) continue;
        const q = 1 - d2 / r2;
        fn(i, q * q);
      }
    }
  }

  dig(cx: number, cy: number, r: number, dt: number) {
    const b = this.beach;
    const bucket = this.bucket;
    if (bucket.vol >= BUCKET_CAP - 1e-6) return 0;
    let total = 0;
    this.forBrush(cx, cy, r, (i, w) => {
      const room = (BUCKET_CAP - bucket.vol) / CELL_AREA;
      if (room <= 0) return;
      let take = DIG_RATE * w * dt;
      if (take > room) take = room;
      if (b.b[i] - take < BEDROCK) take = Math.max(0, b.b[i] - BEDROCK);
      if (take <= 0) return;
      const sub = Math.min(1, equilibriumMoisture(b.b[i] - take - b.tide) + 0.28);
      const mt = b.h[i] > 0.003 ? 1 : (b.m[i] + Math.max(b.m[i], sub)) * 0.5;
      b.b[i] -= take;
      const v = take * CELL_AREA;
      bucket.m = (bucket.m * bucket.vol + mt * v) / (bucket.vol + v);
      bucket.vol += v;
      total += v;
      if (sub > b.m[i]) b.m[i] += (sub - b.m[i]) * Math.min(1, take / 0.015);
      if (b.c[i] > 0.55) b.c[i] = 0.55;
      b.dist[i] = 1;
    });
    this.stats.dug += total;
    if (total > 0 && bucket.vol >= BUCKET_CAP - 1e-6) this.events.push({ type: 'bucket', state: 'full' });
    if (this.tutorialStep === 0 && bucket.vol >= BUCKET_CAP * 0.7) this.advanceTutorial();
    return total;
  }

  pile(cx: number, cy: number, r: number, dt: number) {
    const b = this.beach;
    const bucket = this.bucket;
    if (bucket.vol <= 1e-7) return 0;
    const mDrop = Math.min(bucket.m, PILE_MOISTURE_CAP);
    let total = 0;
    this.forBrush(cx, cy, r, (i, w) => {
      let add = PILE_RATE * w * dt;
      const left = bucket.vol / CELL_AREA;
      if (add > left) add = left;
      if (add <= 0) return;
      b.b[i] += add;
      const hw = b.h[i];
      b.h[i] = hw > add ? hw - add : 0;
      const k = add / (add + 0.01);
      b.m[i] += (mDrop - b.m[i]) * k;
      b.c[i] *= 1 - k;
      b.dist[i] = 1;
      const v = add * CELL_AREA;
      bucket.vol -= v;
      total += v;
    });
    if (bucket.vol < 1e-7) {
      bucket.vol = 0;
      if (total > 0) this.events.push({ type: 'bucket', state: 'empty' });
    }
    this.stats.piled += total;
    if (this.tutorialStep === 1 && this.inFrontOfCastle(cx, cy)) {
      this.tutorialPiled += total;
      if (this.tutorialPiled > BUCKET_CAP * 0.55) this.advanceTutorial();
    }
    return total;
  }

  pat(cx: number, cy: number, r: number, dt: number) {
    const b = this.beach;
    let total = 0;
    const nx = b.nx;
    this.forBrush(cx, cy, r, (i, w) => {
      const coh = cohesion(b.m[i]);
      const before = b.c[i];
      b.c[i] += (1 - b.c[i]) * Math.min(1, PAT_RATE * w * dt * (0.15 + 0.85 * coh));
      // 拍的同时把表面抹平一点
      const avg = (b.b[i - 1] + b.b[i + 1] + b.b[i - nx] + b.b[i + nx]) * 0.25;
      b.b[i] += (avg - b.b[i]) * Math.min(1, 0.3 * w * dt);
      total += (b.c[i] - before) * w;
    });
    this.stats.patted += total;
    if (this.tutorialStep === 2 && this.inFrontOfCastle(cx, cy)) {
      this.tutorialPatted += total;
      if (this.tutorialPatted > 6) this.advanceTutorial();
    }
    return total;
  }

  /** 教学用：城堡朝海一侧的区域 */
  inFrontOfCastle(x: number, y: number) {
    const keep = this.towers.find(t => t.kind === 'keep')!;
    return Math.abs(x - keep.x) < 18 && y < keep.y - 3 && y > keep.y - 20;
  }

  advanceTutorial() {
    if (!this.tutorial) return;
    this.tutorialStep++;
    this.events.push({ type: 'tutorial', step: this.tutorialStep });
  }

  skipTutorial() {
    while (this.tutorial) this.advanceTutorial();
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** 下一道浪组大浪的倒计时（秒），没有则为 null */
  nextBigIn() {
    for (const w of this.waves) {
      if (w.big && w.t0 + this.shoreTravel() > this.tt) return w.t0 + this.shoreTravel() - this.tt;
    }
    return null;
  }
}

export { CELL };
