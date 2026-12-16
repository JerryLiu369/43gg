import { Feedback, gain } from './render/feedback.ts';
import {
  CLUSTER_RADIUS,
  FINAL_PHASE,
  PHASE_NAME,
  startRound,
  type GameEvent,
  type Round,
  type Kind,
  type State,
} from './engine.ts';
import { Stage } from './render/stage.ts';
import { rand } from './render/batch.ts';

type Point = { x: number; y: number };
export interface Seg {
  id: number;
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  w0: number;
  w1: number;
  kind: Kind;
  light: number;
  r: number;
  tip: boolean;
}
type Effect = { event: GameEvent; age: number; life: number; seed: number };
type Flower = Point & {
  vx: number;
  vy: number;
  life: number;
  age: number;
  size: number;
  angle: number;
  mode: 'rain' | 'fly' | 'chip' | 'ember' | 'storm';
  kind: Kind;
};
const tau = Math.PI * 2,
  clamp = (x: number) => Math.max(0, Math.min(1, x));
const fill = [0.13, 0.23, 0.5, 0.72, 0.9, 1];
const roots = [
  [-58, 11, 18, 17],
  [69, 7, 11, 16],
  [-38, 19, 19, 17],
  [45, 16, 20, 15],
  [4, 23, 15, 15],
];
const colors = { gold: '#ffdf92', silver: '#eef9ff', moon: '#98ffe0', red: '#ff8957' };
export const count = (n: number) =>
  n >= 1e8
    ? (n / 1e8).toFixed(2) + '亿'
    : n >= 10000
      ? (n / 10000).toFixed(1) + '万'
      : Math.floor(n).toLocaleString('en-US');
const life: Record<GameEvent['type'], number> = {
  strike: 0.09,
  hit: 0.12,
  break: 0,
  explode: 0.18,
  chain: 0.15,
  fall: 1.34,
  clear: 1.05,
  sprout: 0.28,
  rabbit: 0.29,
  time: 0.94,
  heart: 2.6,
  end: 0,
};

export class Scene {
  private stage: Stage;
  private g: CanvasRenderingContext2D;
  private w = 1;
  private h = 1;
  private scale = 1;
  private ground = 1;
  private time = 0;
  private feedback = new Feedback();
  private effects: Effect[] = [];
  private flowers: Flower[] = [];
  private trail: (Point & { age: number })[] = [];
  private next?: Round;
  private shake = 0;
  private serial = 0;
  private beat = 0;
  private lastArrival = -1;
  private moon = { x: 0, y: 0, r: 0 };
  target = { x: 58, y: 86 };
  private canvas: HTMLCanvasElement;
  private timer: HTMLElement;
  private counter: HTMLElement;
  constructor(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement, timer: HTMLElement, counter: HTMLElement) {
    this.canvas = canvas;
    this.stage = new Stage(canvas);
    this.g = overlay.getContext('2d')!;
    this.timer = timer;
    this.counter = counter;
  }
  reset() {
    this.feedback = new Feedback();
    this.effects = [];
    this.flowers = [];
    this.trail = [];
    this.shake = 0;
    this.next = undefined;
  }
  dispose() {
    this.stage.dispose();
    this.reset();
  }
  private fit(r: Round) {
    const w = (this.w = this.canvas.clientWidth),
      h = (this.h = this.canvas.clientHeight);
    const dpr = Math.min(devicePixelRatio || 1, 2),
      el = this.g.canvas;
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
    }
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ground = h * 0.875;
    const top = Math.max(...r.clusters.map((c) => c.y)) + CLUSTER_RADIUS + 9;
    const side = Math.max(...r.clusters.map((c) => Math.abs(c.x))) + CLUSTER_RADIUS + 9;
    this.scale = Math.max(0.01, Math.min((this.ground - Math.max(h * 0.145, 76)) / top, (w * 0.466) / side));
    // 窄屏按冠幅取景，空出的高度留给月盘和连击。
    if (w < 700) this.ground = Math.min(this.ground, h * 0.595 + top * this.scale * 0.5);
  }
  world(p: Point) {
    return { x: (p.x - this.w / 2) / this.scale, y: (this.ground - p.y) / this.scale };
  }
  private screen(p: Point) {
    return { x: this.w / 2 + p.x * this.scale, y: this.ground - p.y * this.scale };
  }
  private burst(p: Point, n: number, mode: Flower['mode'], kind: Kind = 'gold') {
    const { x, y } = this.screen(p);
    for (let i = 0; i < n && this.flowers.length < 4800; i++) {
      const a = Math.random() * tau,
        v = (0.32 + Math.random() * 0.78) * Math.min(this.w, this.h);
      const storm = mode === 'storm',
        rain = mode === 'rain',
        ember = mode === 'ember',
        chip = mode === 'chip' || ember;
      this.flowers.push({
        mode,
        kind,
        x: rain ? Math.random() * this.w : x,
        y: rain ? -Math.random() * this.h * 0.48 : y,
        vx: Math.cos(a) * v * (storm ? 0.88 : rain ? 0.094 : ember ? 0.96 : 0.38),
        vy: storm ? -v * 1.22 : rain ? v * 0.82 : Math.sin(a) * v * (ember ? 0.96 : 0.36) - 52,
        age: 0,
        life: storm ? 2.36 : rain ? 2.4 : chip ? 0.22 + Math.random() * 0.22 : 0.49 + Math.random() * 0.32,
        size: ember ? 10 + Math.random() * 9 : (chip ? 4 : 7) + Math.random() * (chip ? 5 : 11),
        angle: a,
      });
    }
  }
  events(list: GameEvent[], s: State, r: Round) {
    const hold = this.feedback.push(list, this.scale);
    if (list.some((e) => e.type === 'strike' || e.type === 'clear')) {
      this.effects = this.effects.filter((f) => f.event.type !== 'clear' || f.age < 0.27);
    }
    let rings = this.effects.filter((f) => f.event.type === 'explode').length;
    const dense = list.length > 40;
    for (const e of list) {
      if (e.type === 'time') this.effects = this.effects.filter((f) => f.event.type !== 'time');
      if (life[e.type] && (e.type !== 'explode' || rings++ < 3))
        this.effects.push({ event: e, age: 0, life: life[e.type], seed: this.serial++ });
      switch (e.type) {
        case 'hit':
          this.burst(r.clusters[e.cluster], dense ? 3 : e.crit ? 15 : 7, 'chip', r.clusters[e.cluster].kind);
          break;
        case 'explode':
          this.burst(e, 16, 'ember', 'red');
          break;
        case 'break':
          this.burst(e, 20 + Math.floor(Math.random() * 21), 'fly', e.kind);
          this.shake = Math.max(2, this.shake);
          break;
        case 'fall':
          this.shake = 8;

          this.burst(r.branches[e.branch], 22, 'chip');
          break;
        case 'clear':
          this.burst({ x: 0, y: 0 }, 210, 'rain');
          break;
        case 'rabbit':
          this.beat = 0.24;
          break;
        case 'heart':
          this.next = startRound({ ...s, phase: Math.min(FINAL_PHASE, r.phase + 1) }, 371);
          // 结局用金桂盛放收束，只改演出的树，下一轮照常抽取花种。
          if (r.phase === FINAL_PHASE) for (const c of this.next.clusters) c.kind = 'gold';
          for (const c of r.clusters) this.burst(c, Math.ceil(840 / r.clusters.length), 'storm');
          this.shake = 8;
          break;
      }
    }
    return hold;
  }
  private particles(dt: number, slow: number) {
    let out = 0,
      arrived = false;
    for (const f of this.flowers) {
      f.age += (f.age === 0 ? Math.min(dt, 0.024) : dt) * (f.mode === 'storm' ? slow : 1);
      const t = f.age / f.life,
        fly = f.mode === 'fly';
      if (t >= 1) {
        if (fly) arrived = true;
        continue;
      }
      this.flowers[out++] = f;
      const a = f.age,
        storm = f.mode === 'storm';
      let x = f.x + f.vx * a,
        y = f.y + f.vy * a + (storm ? this.h * 0.56 : 310) * a * a;
      if (fly) {
        const q = clamp((t - 0.23) / 0.77) ** 2;
        x = x * (1 - q) + this.target.x * q;
        y = y * (1 - q) + this.target.y * q - Math.sin(q * Math.PI) * this.h * 0.17;
      }
      if (y > this.h + 25 || y < -25) continue;
      const size = f.size * (f.mode === 'ember' ? 1.3 - t : fly ? 1.36 - t * 0.47 : 1);
      this.stage.air.put(
        x,
        y,
        size,
        size * (0.65 + 0.34 * Math.cos(f.angle + 7 * a)),
        f.angle + 5 * a,
        8,
        1,
        0,
        f.kind === 'silver' ? 0.82 : f.kind === 'moon' ? 0.55 : 1,
        f.mode === 'ember' ? 0.35 + 0.6 * t : f.kind === 'red' ? 0.35 : 1,
        f.kind === 'silver' ? 1.3 : f.kind === 'moon' ? 1 : 0.84,
        fly ? 1 : clamp((1 - t) * 4),
      );
      if (fly && t > 0.68) this.stage.air.put(x, y, size * 2.6, size * 2.6, 0, 10, 1, 0, 1, 0.72, 0.29, 0.38);
    }
    this.flowers.length = out;
    if (arrived && this.time - this.lastArrival > 0.09) {
      this.lastArrival = this.time;
      this.counter.animate(
        [
          { transform: 'scale(1)' },
          { transform: 'scale(1.17)', color: '#fff6bd', offset: 0.28 },
          { transform: 'scale(1)' },
        ],
        { duration: 206 },
      );
    }
  }
  private geometry(r: Round, growth: number) {
    const k = this.scale;
    return r.branches.map((b) => {
      const a = this.screen({ x: b.x0, y: b.y0 }),
        z = this.screen(b);
      const c = r.clusters[b.cluster],
        trunk = b.parent < 0;
      const width = (2.4 + 6.25 * Math.sqrt(b.leaves.length)) * k;
      const v = clamp(growth * (r.phase < 2 ? 5 : 7) - b.depth);
      const dx = z.x - a.x,
        dy = z.y - a.y;
      const bow = trunk ? 38 * k : (b.id % 2 ? 1 : -1) * 0.105;
      const seg: Seg = {
        id: b.id,
        x0: a.x,
        y0: a.y,
        x1: a.x + dx * v,
        y1: a.y + dy * v,
        cx: a.x + (dx * 0.5 + (trunk ? bow : -dy * bow)) * v,
        cy: a.y + (dy * 0.47 + (trunk ? 0 : dx * bow)) * v,
        w0: width * (trunk ? 1.82 : 1.26) * v,
        w1: width * (trunk ? 1.17 : c ? 0.4 : 0.89) * v,
        kind: c?.kind ?? 'gold',
        tip: !!c,
        r: CLUSTER_RADIUS * k * v,
        light: 1,
      };
      return seg;
    });
  }
  private tree(r: Round, growth: number, collapse: number) {
    const segs = this.geometry(r, growth),
      stage = this.stage,
      angle = 0.83;
    const hits = new Map<number, { crit: boolean; u: number }>();
    for (const { event: e, age, life } of this.effects)
      if (e.type === 'hit') hits.set(e.cluster, { crit: e.crit, u: 1 - age / life });
    const root = segs[0];
    if (root.w0 > 0 && !r.branches[0].fallen && collapse < 1) {
      const k = Math.min(root.w0 / 34, this.w / 540, 1.95);
      roots.forEach(([x, y, b, w], i) =>
        stage.branches.add(
          {
            ...root,
            id: -1 - i,
            x0: root.x0 + Math.sign(x) * w * k * 0.63,
            y0: root.y0 - w * k * 0.86,
            cx: root.x0 + x * k * 0.29,
            cy: root.y0 + (b - w * 0.86) * k,
            x1: root.x0 + x * k,
            y1: root.y0 + y * k,
            w0: w * k * 1.29,
            w1: 0.15,
          },
          angle,
          1 - collapse,
        ),
      );
    }
    for (const b of r.branches) {
      const seg = segs[b.id];
      if (!seg.w0 || (b.fallen > 0 && !collapse) || collapse >= 1) continue;
      if (collapse > 0) {
        const dx = (rand(b.id * 8) - 0.5) * this.w * collapse,
          dy = -this.h * collapse * rand(b.id) * 0.54;
        seg.x0 += dx;
        seg.cx += dx;
        seg.x1 += dx;
        seg.y0 += dy;
        seg.cy += dy;
        seg.y1 += dy;
      }
      stage.branches.add(seg, angle, 1 - collapse);
    }
    for (const c of r.clusters) {
      const s = segs[c.branch],
        hit = hits.get(c.id);
      if (!s.w0 || (c.dead > 0 && !hit && !collapse) || collapse >= 1) continue;
      const u = hit?.u ?? 0;
      const pop = clamp(c.age / 0.185);
      s.r *= (1 - (1 - pop) ** 3 + Math.sin(pop * Math.PI) * 0.16) * (1 + u * (hit?.crit ? 0.39 : 0.15));
      s.light = 1 + u * 0.82;
      s.x1 += Math.sin(u * 15) * u * 5;
      s.y1 += Math.cos(u * 18) * u * 3;
      const health = c.dead > 0 ? 1 : clamp(c.hp / c.max);
      s.r *= 0.76 + 0.24 * health;
      stage.flora.cluster(s, this.time, (1 - collapse) * (c.dead > 0 && !collapse ? u : 1), 0, health);
      if (c.kind === 'moon' && s.r > 8) this.text('☾', s.x1, s.y1 - s.r, 22, '#c5ffe9');
    }
    // 断枝保留脱离瞬间的子树结构，绕断口转动，再整体下坠。
    if (r === this.next) return;
    for (const fx of this.effects) {
      const e = fx.event;
      if (e.type !== 'fall') continue;
      const root = r.branches[e.branch];
      if (!root) continue;
      const origin = this.screen({ x: root.x0, y: root.y0 }),
        side = root.x >= root.x0 ? 1 : -1;
      const a = fx.age,
        t = a / fx.life,
        ang = side * (a * 1.83 + 0.12);
      const cos = Math.cos(ang),
        sin = Math.sin(ang);
      function turn(x: number, y: number) {
        const dx = x - origin.x,
          dy = y - origin.y;
        return {
          x: origin.x + dx * cos - dy * sin + side * 126 * a,
          y: origin.y + dx * sin + dy * cos + 435 * a * a - 52 * a,
        };
      }
      const alpha = clamp((1 - t) * 2.4) * (1 - collapse);
      // grow 按前序写入，遇到同层或更浅的枝即离开这棵子树。
      for (let i = root.id; i < r.branches.length; i++) {
        const b = r.branches[i];
        if (i > root.id && b.depth <= root.depth) break;
        const s = segs[b.id],
          p = turn(s.x0, s.y0),
          q = turn(s.x1, s.y1),
          m = turn(s.cx, s.cy);
        const fallen = {
          ...s,
          x0: p.x,
          y0: p.y,
          x1: q.x,
          y1: q.y,
          cx: m.x,
          cy: m.y,
          r: CLUSTER_RADIUS * this.scale * 0.88,
        };
        stage.branches.add(fallen, angle, alpha);
        if (s.tip) stage.air.cluster(fallen, this.time, alpha, ang);
      }
    }
  }
  private text(str: string, x: number, y: number, size: number, color: string, alpha = 1, brush = false) {
    const g = this.g;
    g.save();
    g.globalAlpha = clamp(alpha);
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '600 ' + size + 'px ' + (brush ? 'STKaiti,KaiTi,' : '') + '"Songti SC","Noto Serif CJK SC",serif';
    g.shadowColor = '#040916';
    g.shadowBlur = 8;
    g.strokeStyle = '#0e172690';
    g.lineWidth = 3;
    g.strokeText(str, x, y);
    g.fillText(str, x, y);
    g.restore();
  }
  private arc(x: number, y: number, r: number, angle: number, t: number) {
    const g = this.g;
    g.save();
    g.translate(x, y);
    g.rotate(angle + t * 0.85);
    g.globalAlpha = 1 - t * t;
    g.shadowColor = '#bdefff';
    g.shadowBlur = 13;
    const metal = g.createLinearGradient(-r, 0, r, 0);
    metal.addColorStop(0, '#ffca72');
    metal.addColorStop(0.42, '#fff');
    metal.addColorStop(1, '#a2fbe6');
    g.fillStyle = metal;
    g.beginPath();
    g.moveTo(-r, 0);
    g.quadraticCurveTo(0, -r * 1.25, r, 0);
    g.quadraticCurveTo(0, -r * 0.94, -r, 0);
    g.fill();
    g.restore();
  }
  private axe(p: Point | null, reach: number, dt: number) {
    const g = this.g;
    this.trail = this.trail.filter((q) => (q.age += dt) < 0.16);
    if (!p) return;
    this.trail.push({ ...p, age: 0 });
    g.save();
    g.lineCap = 'round';
    g.shadowColor = '#8affd4';
    g.shadowBlur = 10;
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1],
        b = this.trail[i];
      g.strokeStyle = 'rgba(175,255,226,' + 0.46 * (1 - a.age / 0.16) + ')';
      g.lineWidth = 1 + 9 * (1 - a.age / 0.16);
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    }
    g.translate(p.x, p.y);
    const glow = g.createRadialGradient(0, 0, reach * 0.4, 0, 0, reach);
    glow.addColorStop(0, '#95fdd508');
    glow.addColorStop(1, '#acfadc36');
    g.fillStyle = glow;
    g.strokeStyle = '#acffdb';
    g.lineWidth = 1.7;
    g.beginPath();
    g.arc(0, 0, reach, 0, tau);
    g.fill();
    g.stroke();
    g.scale(1.18, 1.18);
    g.rotate(0.51 + Math.sin(this.time * 3) * 0.09);
    g.strokeStyle = '#f9dba0';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(0, -19);
    g.lineTo(0, 22);
    g.stroke();
    g.fillStyle = '#bbffdf';
    g.strokeStyle = '#ffedbb';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(-6, -17);
    g.quadraticCurveTo(6, -13, 15, -22);
    g.quadraticCurveTo(23, -10, 16, 1);
    g.quadraticCurveTo(7, -9, -6, -5);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }
  private effectsLayer(r: Round) {
    const g = this.g,
      w = this.w,
      h = this.h;
    const clearing = this.effects.some((f) => f.event.type === 'clear');
    let crits = 0;
    for (const { event: e, age, life, seed } of this.effects) {
      if (e.type === 'hit' && (!e.crit || clearing || this.feedback.drops.length > 2 || crits++ >= 2)) continue;
      const t = age / life,
        u = 1 - t;
      g.save();
      switch (e.type) {
        case 'strike': {
          const p = this.screen(e);
          this.arc(p.x, p.y, this.scale * e.radius, seed % 2 ? -0.6 : 2.34, t);
          break;
        }
        case 'hit':
          {
            const p = this.screen(r.clusters[e.cluster]);
            this.text('会心', p.x, p.y + 35 - 34 * t, 24, '#fff2aa', u);
          }
          break;
        case 'fall': {
          const b = r.branches[e.branch];
          if (!b) break;
          const p = this.screen({ x: b.x0, y: b.y0 });
          if (t < 0.25) this.arc(p.x, p.y, 64, -0.32, t * 4);
          break;
        }
        case 'clear':
          g.fillStyle = 'rgba(255,203,92,' + 0.39 * u ** 6 + ')';
          g.fillRect(0, 0, w, h);
          this.text(
            '一扫而空 ' + gain(e.value),
            w * 0.5,
            h * 0.44 - 46 * t,
            Math.min(68, w * 0.081),
            '#ffedae',
            u * 3,
            true,
          );
          break;
        case 'explode': {
          const p = this.screen(e),
            rad = e.radius * this.scale * (1 - u * u);
          if (rad < 1) break;
          g.translate(p.x, p.y);
          g.rotate(seed * 2.4 + t * 0.36);
          g.globalAlpha = Math.sqrt(u);
          // 三段干笔，从朱砂起笔到淡金收锋，保留圆心原色。
          for (let i = 0; i < 3; i++) {
            g.rotate(tau / 3);
            const ink = g.createLinearGradient(rad, 0, -0.5 * rad, 0.866 * rad);
            ink.addColorStop(0, '#ff522900');
            ink.addColorStop(0.16, '#ff5326');
            ink.addColorStop(0.52, '#ffc262');
            ink.addColorStop(1, '#ffdf8100');
            g.strokeStyle = ink;
            g.lineWidth = 0.7 + 1.8 * u;
            g.beginPath();
            g.arc(0, 0, rad, 0, 2.09);
            g.stroke();
          }
          break;
        }
        case 'rabbit':
        case 'chain': {
          const rabbit = e.type === 'rabbit',
            a = rabbit ? this.stage.rabbit : this.screen({ x: e.x0, y: e.y0 }),
            b = this.screen(rabbit ? r.clusters[e.cluster] : { x: e.x1, y: e.y1 });
          g.strokeStyle = g.shadowColor = rabbit ? '#9effd7' : '#ffe48b';
          g.shadowBlur = rabbit ? 9 : 0;
          g.globalAlpha = clamp(u * 2);
          g.lineWidth = 4;
          g.beginPath();
          g.moveTo(a.x, a.y);
          if (rabbit) g.quadraticCurveTo((a.x + b.x) / 2 - 80, b.y - 85, b.x, b.y);
          else
            for (let i = 1; i <= 10; i++)
              g.lineTo(
                a.x + ((b.x - a.x) * i) / 10 + (i < 10 ? (rand(i + seed) - 0.5) * 24 : 0),
                a.y + ((b.y - a.y) * i) / 10 + (i < 10 ? (rand(i * 7 + seed) - 0.5) * 24 : 0),
              );
          g.stroke();
          g.strokeStyle = 'white';
          g.lineWidth = 1.4;
          g.stroke();
          break;
        }
        case 'time':
          this.text(
            gain(e.seconds) + ' 秒',
            this.moon.x,
            this.moon.y + this.moon.r - 52 * t,
            23,
            '#affed3',
            u * 2,
          );
          break;
        case 'sprout': {
          const p = this.screen(r.clusters[e.cluster]);
          g.strokeStyle = '#ffe1a5';
          g.globalAlpha = 0.55 * u;
          g.beginPath();
          g.arc(p.x, p.y, this.scale * CLUSTER_RADIUS * (1 + t * 0.4), 0, tau);
          g.stroke();
          break;
        }
      }
      g.restore();
    }
    if (clearing || r.felled) return;
    const { drops, limb } = this.feedback;
    const pulse = (age: number) => 1 + 0.15 * Math.sin(Math.PI * clamp(age / 0.15));
    const placed: Point[] = [];
    for (const d of drops) {
      const p = this.screen(d.event),
        t = d.age / 0.74;
      const size = Math.min(w * 0.05, drops.length > 3 ? 26 : 42, 19 + Math.log10(d.value + 1) * 5);
      const x = Math.min(w - 72, Math.max(72, p.x));
      let y = Math.max(h * 0.133, p.y - 24 - 82 * t);
      const spacing = size * 1.42;
      while (placed.some((q) => Math.abs(q.x - x) < size * 5 && Math.abs(q.y - y) < spacing - 0.1)) y += spacing;
      placed.push({ x, y });
      this.text(gain(d.value), x, y, size * pulse(d.bump), colors[d.event.kind], 2 * (1 - t));
    }
    if (limb) {
      const t = limb.age / 0.94;
      const share = limb.value / Math.max(1, limb.value, r.earned);
      const size = Math.min(w * 0.064, 58, 23 + 5 * Math.log10(1 + limb.value) + 12 * Math.sqrt(share));
      this.text(
        '折枝 ' + gain(limb.value),
        w * 0.5,
        h * 0.71 - 44 * t,
        size * pulse(limb.bump),
        '#ffe39a',
        3 * (1 - t),
        true,
      );
    }
  }
  draw(s: State, r: Round, cursor: Point | null, radius: number, dt: number, shop = false) {
    const elapsed = r.felled ? 2.6 - r.outro : 0;
    const next = elapsed > 0.88 && this.next;
    const tree = next || r;
    this.fit(tree);
    const { g, w, h, stage } = this;
    if (!w || !h) return;
    const slow = r.felled && elapsed < 0.82 ? 0.28 : 1;
    if (elapsed > 0.72) this.effects = [];
    this.time += dt * slow;
    this.beat -= dt;
    const transition = clamp((elapsed - 0.39) / 1.17);
    const phase = r.phase + (Math.min(5, r.phase + 1) - r.phase) * transition;
    const level = fill[r.phase] * (1 - transition) + fill[Math.min(5, r.phase + 1)] * transition;
    const compact = w < 700;
    this.moon = {
      x: w * (compact ? 0.82 : 0.818) + w * 0.034 * Math.sin(phase * 1.4),
      y: h * (compact ? 0.21 : 0.249) - Math.sin(transition * Math.PI) * h * 0.08,
      r: Math.min(w * 0.092, h * 0.091),
    };
    const m = this.moon;
    this.timer.style.left = m.x + 'px';
    this.timer.style.top = m.y + 'px';
    const rect = this.canvas.getBoundingClientRect(),
      box = this.counter.getBoundingClientRect();
    this.target = { x: box.left + box.width * 0.5 - rect.left, y: box.top + box.height * 0.5 - rect.top };
    const aim = r.clusters.find((c) => c.dead <= 0);
    if (aim && !shop && !r.felled && !r.over) {
      const a = this.screen(aim);
      this.canvas.dataset.aimX = String(Math.round(rect.left + a.x));
      this.canvas.dataset.aimY = String(Math.round(rect.top + a.y));
    } else {
      delete this.canvas.dataset.aimX;
      delete this.canvas.dataset.aimY;
    }
    const shake = this.shake;
    if (shake > 0.05) {
      const tr =
        'translate(' + Math.cos(this.time * 139) * shake + 'px,' + Math.sin(this.time * 139) * shake + 'px)';
      this.canvas.style.transform = g.canvas.style.transform = tr;
      this.shake *= Math.exp(-13 * dt);
    } else if (this.canvas.style.transform) this.canvas.style.transform = g.canvas.style.transform = '';
    g.clearRect(0, 0, w, h);
    stage.aim(cursor ? cursor.x / w - 0.5 : 0, cursor ? cursor.y / h - 0.5 : 0);
    stage.heart.value = next ? clamp((elapsed - 0.88) / 1.4) : r.heart / r.heartMax;
    stage.begin(
      w,
      h,
      this.time,
      dt,
      this.ground,
      m,
      level,
      this.beat > 0 ? 1 : this.time * 3.8,
      s.lifetime,
      this.scale,
    );
    this.tree(tree, next ? clamp((elapsed - 0.88) / 1.54) : 1, next ? 0 : clamp(elapsed / 0.88));
    this.particles(dt, slow);
    stage.end();
    if (shop || r.over) return;
    if (!r.felled) {
      g.lineWidth = 2;
      g.strokeStyle = '#ffdf8d';
      g.shadowColor = '#edb94c';
      g.shadowBlur = 7;
      g.beginPath();
      g.arc(m.x, m.y, m.r + 7, -Math.PI / 2, -Math.PI / 2 + (tau * r.time) / r.total);
      g.stroke();
      g.shadowBlur = 0;
      if (r.time <= 3) {
        const d = g.createRadialGradient(
          w * 0.5,
          h * 0.48,
          h * (0.1 + 0.07 * r.time),
          w * 0.5,
          h * 0.48,
          Math.max(w, h) * 0.62,
        );
        d.addColorStop(0, '#31051000');
        d.addColorStop(1, 'rgba(70,7,13,' + (0.54 + 0.17 * Math.cos(r.time * tau * 1.8)) + ')');
        g.fillStyle = d;
        g.fillRect(0, 0, w, h);
      }
      this.axe(
        cursor ?? (!r.started ? { x: w * (compact ? 0.29 : 0.215), y: h * (compact ? 0.28 : 0.55) } : null),
        radius * this.scale,
        dt,
      );
    }
    this.effectsLayer(r);
    if (r.felled) {
      const x = w * (transition * 1.7 - 0.35);
      const beam = g.createLinearGradient(x - w * 0.3, 0, x + w * 0.3, 0);
      beam.addColorStop(0, '#ffdc8200');
      beam.addColorStop(0.5, '#fff0bba4');
      beam.addColorStop(1, '#ffdc8200');
      g.fillStyle = beam;
      g.fillRect(0, 0, w, h);
      const name = r.phase === 5 ? '望月已折' : PHASE_NAME[r.phase + 1];
      this.text(
        name,
        w * 0.5,
        h * 0.5 - elapsed * 12,
        Math.min(104, w * 0.16),
        '#fff2bf',
        Math.min((elapsed - 0.36) * 3, (2.6 - elapsed) * 2.4),
        true,
      );
    }
  }
  age(dt: number) {
    this.feedback.age(dt);
    this.effects = this.effects.filter((f) => (f.age += dt) < f.life);
  }
}
