/** 渲染总控：单画布挂载、离屏底图缓存、角色动画状态机与特效调度。 */
import { DIFFICULTY_DEFS, boardName } from '../content.ts';
import { damp } from '../core.ts';
import type { GameEvent, Lane, RunState } from '../types.ts';
import { computeBossPose, drawDummy, drawPeng, drawSerpent, drawYaksha, type BossAnim } from './bosses.ts';
import { glow } from './draw.ts';
import { Fx } from './fx.ts';
import { computeHeroPose, drawHero, type HeroAnim } from './hero.ts';
import { LANE_COLORS, drawLanes } from './lanes.ts';
import { computeLayout, laneX, type Layout } from './layout.ts';
import { paintBackdrop, paintStage } from './stage.ts';

export interface RenderOptions {
  mode: 'title' | 'play';
  dt: number;
  frozen: boolean;
  touch: boolean;
}

function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.22);
  const g = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();
}

export class Renderer {
  private readonly host: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly backdrop: HTMLCanvasElement;
  private layout: Layout = computeLayout(960, 600);
  private dpr = 1;
  private scale = 1;
  private slow = 0.016;
  private time = 0;
  private beat = 0;
  private cheer = 0;
  private readonly laneHit = [0, 0, 0, 0];
  private readonly laneStray = [0, 0, 0, 0];
  private readonly visible = new Map<number, { lane: Lane; t: number }>();
  readonly fx = new Fx();
  readonly hero: HeroAnim = { move: 'idle', t: 0, dur: 0.3, pre: -1, preAmt: 0, time: 0, glow: 0, flash: 0, spin: 0 };
  readonly boss: BossAnim = { move: 'idle', t: 0, dur: 0.4, time: 0, flash: 0 };

  constructor(host: HTMLElement) {
    this.host = host;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'jjf-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(this.canvas);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('无法创建 2D 画布');
    this.ctx = ctx;
    this.backdrop = document.createElement('canvas');
    this.resize();
  }

  get L(): Layout {
    return this.layout;
  }

  resize(): void {
    const w = Math.max(320, this.host.clientWidth || 960);
    const h = Math.max(320, this.host.clientHeight || 600);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.layout = computeLayout(w, h);
    this.applySize();
  }

  private applySize(): void {
    const { w, h } = this.layout;
    const pw = Math.max(1, Math.round(w * this.dpr * this.scale));
    const ph = Math.max(1, Math.round(h * this.dpr * this.scale));
    this.canvas.width = pw;
    this.canvas.height = ph;
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.backdrop.width = pw;
    this.backdrop.height = ph;
    const g = this.backdrop.getContext('2d');
    if (!g) return;
    g.setTransform(this.dpr * this.scale, 0, 0, this.dpr * this.scale, 0, 0);
    paintBackdrop(g, this.layout);
  }

  /** 按帧耗时自动升降渲染分辨率：软件渲染环境也能保持可玩 */
  govern(real: number): void {
    if (real > 0.5) return;
    this.slow = this.slow * 0.9 + real * 0.1;
    if (this.slow > 0.03 && this.scale > 0.6) {
      this.scale = Math.max(0.6, this.scale - 0.1);
      this.slow = 0.016;
      this.applySize();
    } else if (this.slow < 0.0135 && this.scale < 1) {
      this.scale = Math.min(1, this.scale + 0.05);
      this.slow = 0.016;
      this.applySize();
    }
  }

  reset(): void {
    this.fx.reset();
    this.hero.move = 'idle';
    this.hero.t = 0;
    this.hero.flash = 0;
    this.hero.glow = 0;
    this.boss.move = 'idle';
    this.boss.t = 0;
    this.boss.flash = 0;
    for (let i = 0; i < 4; i += 1) {
      this.laneHit[i] = 0;
      this.laneStray[i] = 0;
    }
    this.visible.clear();
  }

  private stagePop(text: string, color: string, size: number): void {
    const L = this.layout;
    this.fx.pop(L.cx, L.stageH * 0.3, text, color, Math.max(18, L.stageH * 0.085), 0.9);
  }

  /** 把引擎事件翻译成动作、特效与震屏 */
  consume(s: RunState, events: ReadonlyArray<GameEvent>): void {
    const L = this.layout;
    const u = L.unit;
    const hitX = L.bossX - 70 * u;
    const hitY = L.floorY - 150 * u;
    const heroX = L.heroX;
    for (const e of events) {
      switch (e.type) {
        case 'hit': {
          const h = this.hero;
          if (e.kind === 'roll') {
            h.move = 'flourish';
            h.dur = 0.24;
          } else {
            h.move = e.lane === 0 ? 'thrust' : e.lane === 1 ? 'cleave' : e.lane === 2 ? 'pose' : 'guard';
            h.dur = e.kind === 'kill' ? 0.44 : e.lane === 1 ? 0.36 : 0.3;
          }
          h.t = 0;
          this.laneHit[e.lane] = 1;
          this.boss.flash = 1;
          if (this.boss.move === 'idle' || this.boss.move === 'windup' || this.boss.move === 'recoil') {
            this.boss.move = 'recoil';
            this.boss.t = 0;
            this.boss.dur = 0.22;
          }
          const perfect = e.grade === 'perfect';
          this.fx.burst(hitX, hitY, perfect ? 14 : 8, LANE_COLORS[e.lane], 460 * u, 3.2 * u, 0.42);
          const px = laneX(L, e.lane, L.hitY);
          this.fx.pop(px, L.hitY - L.padH * 0.72, perfect ? '妙' : '好', perfect ? '#ffe08a' : '#f4e6c8', Math.max(16, L.padH * 0.3));
          if (e.kind === 'kill') {
            this.fx.ring(hitX, hitY, 190 * u, '#ff7a52', 7 * u, 0.38);
            this.fx.burst(heroX + 60 * u, L.floorY - 140 * u, 18, '#ffe08a', 520 * u, 3 * u, 0.4);
            this.fx.pop(px, L.hitY - L.padH * 1.15, '架！', '#ff7a52', Math.max(20, L.padH * 0.4), 0.75);
            this.fx.kick(13);
            this.fx.hitstop = 0.07;
          } else if (e.lane === 1) {
            this.fx.ring(hitX, hitY, 120 * u, '#ffb37a', 5 * u, 0.28);
            this.fx.kick(7);
            this.fx.hitstop = 0.04;
          } else if (e.lane === 2) {
            this.fx.ring(heroX, L.floorY - 8 * u, 150 * u, '#ffd76a', 5 * u, 0.34);
            this.fx.kick(5);
          } else this.fx.kick(perfect ? 3.5 : 2);
          break;
        }
        case 'miss': {
          const px = laneX(L, e.lane, L.hitY);
          this.fx.pop(px, L.hitY - L.padH * 0.72, '漏', '#b8a79a', Math.max(15, L.padH * 0.26));
          if (e.kind === 'kill') {
            this.boss.move = 'strike';
            this.boss.t = 0;
            this.boss.dur = 0.5;
          }
          break;
        }
        case 'stray': {
          this.laneStray[e.lane] = 1;
          this.fx.burst(laneX(L, e.lane, L.hitY), L.hitY, 4, LANE_COLORS[e.lane], 220 * u, 2 * u, 0.22);
          break;
        }
        case 'hurt': {
          this.hero.move = 'hurt';
          this.hero.t = 0;
          this.hero.dur = 0.46;
          this.hero.flash = 1;
          if (e.warded) {
            this.fx.ring(heroX, L.floorY - 130 * u, 150 * u, '#ffe08a', 6 * u, 0.4);
            this.fx.pop(heroX, L.floorY - 250 * u, '护身', '#ffe08a', Math.max(18, 30 * u), 0.8);
            this.fx.kick(8);
          } else {
            this.fx.flash = 0.55;
            this.fx.flashColor = '#ff2a1a';
            this.fx.burst(heroX + 20 * u, L.floorY - 140 * u, 20, '#ff5a3c', 520 * u, 3.4 * u, 0.5);
            this.fx.pop(heroX, L.floorY - 250 * u, `-${e.dmg}`, '#ff6a52', Math.max(20, 34 * u), 0.9);
            this.fx.kick(18);
            this.fx.hitstop = 0.09;
          }
          break;
        }
        case 'windup':
          if (this.boss.move === 'idle' || this.boss.move === 'recoil') {
            this.boss.move = 'windup';
            this.boss.t = 0;
            this.boss.dur = Math.max(0.12, e.t - s.time);
          }
          break;
        case 'rollTick':
          this.boss.flash = Math.max(this.boss.flash, 0.6);
          this.fx.burst(hitX, hitY, 5, LANE_COLORS[e.lane], 320 * u, 2.6 * u, 0.3);
          if (this.hero.move !== 'flourish') {
            this.hero.move = 'flourish';
            this.hero.t = 0;
          }
          this.hero.dur = 0.24;
          this.hero.t = 0;
          break;
        case 'rollEnd':
          if (this.hero.move === 'flourish') this.hero.move = 'idle';
          break;
        case 'poiseBreak':
          this.boss.move = 'stagger';
          this.boss.t = 0;
          this.boss.dur = 0.32;
          this.fx.ring(L.bossX, L.floorY - 120 * u, 230 * u, '#ffd76a', 9 * u, 0.5);
          this.fx.burst(L.bossX, L.floorY - 130 * u, 26, '#ffd76a', 620 * u, 3.6 * u, 0.55);
          this.stagePop('破防', '#ffd76a', 1);
          this.fx.kick(15);
          this.fx.hitstop = 0.09;
          break;
        case 'poiseRestore':
          if (this.boss.move === 'stagger') this.boss.move = 'idle';
          break;
        case 'cheerFull':
          this.fx.paper(L.cx, L.stageH * 0.98, 18, 380 * u);
          this.stagePop('叫好！', '#ffe08a', 0.8);
          break;
        case 'burst':
          this.boss.move = 'stagger';
          this.boss.t = 0;
          this.boss.dur = 0.3;
          this.fx.ring(L.cx, L.floorY - 120 * u, Math.max(L.w, L.h) * 0.5, '#ffe08a', 12 * u, 0.6);
          this.fx.paper(L.cx, L.stageH * 0.98, 70, 620 * u);
          this.stagePop('急急风', '#ffe08a', 1.25);
          this.fx.kick(12);
          this.fx.flash = 0.3;
          this.fx.flashColor = '#ffe9a8';
          break;
        case 'phase':
          this.boss.move = 'roar';
          this.boss.t = 0;
          this.boss.dur = 0.95;
          this.fx.ring(L.bossX, L.floorY - 140 * u, 260 * u, '#ff7a52', 9 * u, 0.55);
          this.stagePop(`换段 · ${boardName(e.bpm)}`, '#ff9a6a', 1);
          this.fx.kick(11);
          break;
        case 'banner':
          this.reset();
          break;
        case 'bossDown':
          this.boss.move = 'down';
          this.boss.t = 0;
          this.boss.dur = 1.1;
          this.hero.move = 'finale';
          this.hero.t = 0;
          this.hero.dur = 2.4;
          this.fx.paper(L.cx, L.stageH * 0.98, 90, 700 * u);
          this.fx.ring(L.bossX, L.floorY - 130 * u, 320 * u, '#ffe08a', 12 * u, 0.7);
          this.stagePop('满堂彩', '#ffe08a', 1.4);
          this.fx.kick(18);
          this.fx.flash = 0.35;
          this.fx.flashColor = '#fff3c4';
          break;
        case 'beat':
          this.beat = 1;
          break;
        case 'cancel':
          for (const id of e.ids) {
            const v = this.visible.get(id);
            if (!v) continue;
            const y = L.stageH + (1 - (v.t - s.time) / this.approachOf(s)) * (L.hitY - L.stageH);
            this.fx.burst(laneX(L, v.lane, y), y, 8, '#d8c9b8', 200 * u, 2.4 * u, 0.35, 120);
            this.visible.delete(id);
          }
          break;
        case 'heal':
          this.fx.burst(heroX, L.floorY - 150 * u, 6, '#8fe3b0', 200 * u, 2.4 * u, 0.5, -120);
          break;
        case 'defeat':
          this.hero.move = 'down';
          this.hero.t = 0;
          this.hero.dur = 1.2;
          break;
        default:
          break;
      }
    }
  }

  private approachOf(s: RunState): number {
    return DIFFICULTY_DEFS[s.difficulty].approach;
  }

  render(s: RunState, opts: RenderOptions): void {
    const L = this.layout;
    const ctx = this.ctx;
    const dt = opts.frozen ? 0 : opts.dt;
    this.time += dt;
    this.fx.update(dt);
    for (let i = 0; i < 4; i += 1) {
      this.laneHit[i] = Math.max(0, this.laneHit[i] - dt * 5.5);
      this.laneStray[i] = Math.max(0, this.laneStray[i] - dt * 4.5);
    }
    this.beat = Math.max(0, this.beat - dt * 4);
    const target = s.hero.burst > 0 ? 1 : s.hero.cheer / 100;
    this.cheer += (target - this.cheer) * damp(4, dt);
    const h = this.hero;
    const b = this.boss;
    h.time = this.time;
    b.time = this.time;
    h.flash = Math.max(0, h.flash - dt * 4);
    b.flash = Math.max(0, b.flash - dt * 5);
    h.glow += ((s.hero.burst > 0 ? 1 : 0) - h.glow) * damp(8, dt);
    const adv = this.fx.hitstop > 0 ? 0 : dt;
    h.t += adv;
    b.t += adv;
    if (h.move === 'flourish') h.spin += adv * 16;
    if (h.move !== 'idle' && h.move !== 'down' && h.move !== 'finale' && h.t >= h.dur) {
      h.move = 'idle';
      h.t = 0;
    }
    if (b.move !== 'idle' && b.move !== 'stagger' && b.move !== 'down' && b.t >= b.dur) {
      b.move = 'idle';
      b.t = 0;
    }

    // 预读下一板：提前把身子蓄起来
    let pre = -1;
    let preAmt = 0;
    for (let i = s.cursor; i < s.notes.length; i += 1) {
      const n = s.notes[i];
      if (n.done || n.cancelled || n.grade !== null) continue;
      const d = n.t - s.time;
      if (d > 0.45) break;
      if (d < -0.05) continue;
      pre = n.lane;
      preAmt = 1 - Math.max(0, d) / 0.45;
      break;
    }
    h.pre = pre;
    h.preAmt = preAmt;

    const k = this.dpr * this.scale;
    const shake = this.fx.shake;
    const ox = shake > 0.2 ? (Math.random() - 0.5) * shake * 1.6 : 0;
    const oy = shake > 0.2 ? (Math.random() - 0.5) * shake * 1.6 : 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#120a0a';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(k, 0, 0, k, ox * k, oy * k);
    ctx.drawImage(this.backdrop, 0, 0, L.w, L.h);
    paintStage(ctx, L, { time: this.time, cheer: this.cheer, beat: this.beat, burst: s.hero.burst > 0 });

    shadow(ctx, L.bossX, L.floorY, 100 * L.unit);
    shadow(ctx, L.heroX, L.floorY, 76 * L.unit);
    const bp = computeBossPose(b);
    if (s.boss.kind === 'yaksha') drawYaksha(ctx, L.bossX, L.floorY, L.unit, bp, this.time, b.flash);
    else if (s.boss.kind === 'serpent') drawSerpent(ctx, L.bossX, L.floorY, L.unit, bp, this.time, b.flash);
    else if (s.boss.kind === 'peng') drawPeng(ctx, L.bossX, L.floorY, L.unit, bp, this.time, b.flash);
    else drawDummy(ctx, L.bossX, L.floorY, L.unit, bp, this.time, b.flash);

    const hp = computeHeroPose(h);
    drawHero(ctx, L.heroX, L.floorY, L.unit, hp, this.time, h.glow);
    if (h.flash > 0.02) glow(ctx, L.heroX, L.floorY - 130 * L.unit, 150 * L.unit, 'rgba(255,90,60,1)', h.flash * 0.5);

    // 记下这一帧看得见的鼓点，取消时才知道往哪儿放散
    const approach = this.approachOf(s);
    this.visible.clear();
    for (let i = s.cursor; i < s.notes.length; i += 1) {
      const n = s.notes[i];
      if (n.t - s.time > approach) break;
      if (n.done || n.cancelled) continue;
      this.visible.set(n.id, { lane: n.lane, t: n.t });
    }

    this.fx.draw(ctx);
    drawLanes(ctx, L, s, {
      time: this.time,
      approach,
      hit: this.laneHit,
      stray: this.laneStray,
      held: s.held,
      burst: s.hero.burst > 0,
      showKeys: !opts.touch,
    });

    if (this.fx.flash > 0.01) {
      ctx.globalAlpha = Math.min(0.6, this.fx.flash);
      ctx.fillStyle = this.fx.flashColor;
      ctx.fillRect(-20, -20, L.w + 40, L.h + 40);
      ctx.globalAlpha = 1;
    }
  }

  dispose(): void {
    this.canvas.remove();
    this.backdrop.width = 1;
    this.backdrop.height = 1;
  }
}
