import { CELL } from '../core/beach.ts';
import { getDay } from '../core/levels.ts';
import { BUCKET_CAP, DT, Session, type GameEvent, type Tool } from '../core/session.ts';
import { TideScene } from '../render/scene.ts';
import type { TideAudio } from '../audio/audio.ts';

export interface HudTower {
  kind: 'keep' | 'tower';
  hp: number;
  fallen: boolean;
  hurt: number;
}

export interface HudState {
  dayId: string;
  phase: Session['phase'];
  progress: number;
  bucket: number;
  bucketM: number;
  tool: Tool;
  towers: HudTower[];
  tutorialStep: number;
  tutorial: boolean;
  nextBig: number | null;
  result: Session['result'];
  speed: number;
  paused: boolean;
  /** 高亮提醒：最近一次塔受损的原因 */
  alert: { text: string; at: number; ttl: number; kind: 'hurt' | 'info' } | null;
  /** 渗水后的常驻提示（按潮汐时钟计时，暂停或掉帧都不会提前消失） */
  seepHint: boolean;
}

export interface ControllerOptions {
  skipTutorial?: boolean;
  /** 菜单背景：只看不玩 */
  demo?: boolean;
  paused?: boolean;
  audio?: TideAudio | null;
  onEvent?: (e: GameEvent) => void;
}

/** 把模拟、渲染、输入和声音接起来；React 只读 snapshot。 */
export class TideController {
  session: Session;
  scene: TideScene;
  tool: Tool = 'dig';
  speed = 1;
  paused = false;
  private canvas: HTMLCanvasElement;
  private container: HTMLElement;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private listeners = new Set<() => void>();
  private snap: HudState;
  private snapT = 0;
  private pointerId: number | null = null;
  private pointerTool: Tool = 'dig';
  /** 手指或鼠标此刻在沙滩上的位置；模拟步沿着它追过去 */
  private aim: { x: number; y: number } | null = null;
  private hover: { x: number; y: number } | null = null;
  private brushR = 3.2;
  private ro: ResizeObserver;
  private audio: TideAudio | null;
  private onEvent?: (e: GameEvent) => void;
  private alert: HudState['alert'] = null;
  private sprayT = 0;
  private disposed = false;
  private keyHandler: (e: KeyboardEvent) => void;
  readonly demo: boolean;
  /** 帧耗时过长时自动降低渲染分辨率 */
  private slowFrames = 0;
  private dprScale = 1;

  constructor(container: HTMLElement, canvas: HTMLCanvasElement, dayId: string, opts: ControllerOptions = {}) {
    this.container = container;
    this.canvas = canvas;
    this.audio = opts.audio ?? null;
    this.onEvent = opts.onEvent;
    this.demo = !!opts.demo;
    this.paused = !!opts.paused;
    const day = getDay(dayId)!;
    this.session = new Session(day, { skipTutorial: opts.skipTutorial, demo: opts.demo });
    this.scene = new TideScene(canvas, this.session);
    this.scene.menuView = this.demo;
    if (this.scene.software) this.dprScale = 0.5;
    this.snap = this.buildSnapshot();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    canvas.addEventListener('pointerleave', this.onLeave);
    canvas.addEventListener('contextmenu', this.onContext);
    this.keyHandler = e => this.onKey(e);
    window.addEventListener('keydown', this.keyHandler);
    this.audio?.setDay(day.time);
  }

  start() {
    this.last = performance.now();
    const loop = (now: number) => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(loop);
      this.frame(now);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private resize() {
    const r = this.container.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, r.width < 700 ? 2 : 1.75) * this.dprScale;
    this.scene.resize(r.width, r.height, dpr);
    // 笔刷在屏幕上至少约 22 像素，手指也看得见
    const a = this.scene.project(56, 70, 0.1);
    const b = this.scene.project(66, 70, 0.1);
    const ppc = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y) / 10);
    const minPx = this.scene.portrait ? 24 : 18;
    this.brushR = Math.min(4.6, Math.max(3.0, minPx / ppc));
  }

  get brushRadius() {
    return this.brushR;
  }

  private frame(now: number) {
    const raw = (now - this.last) / 1000;
    const real = Math.min(0.1, raw);
    this.last = now;
    const s = this.session;
    // 连续掉帧就降分辨率，保住模拟的实时性
    if (raw > 0.045 && this.dprScale > 0.5 && !this.scene.software) {
      if (++this.slowFrames > 20) {
        this.slowFrames = 0;
        this.dprScale = Math.max(0.5, this.dprScale * 0.8);
        this.resize();
      }
    } else if (raw < 0.03) this.slowFrames = Math.max(0, this.slowFrames - 1);
    if (!this.paused) {
      this.acc += real * this.speed;
      const max = this.speed > 1 ? 12 : 8;
      const n = Math.min(max, Math.floor(this.acc / DT));
      this.acc = n === max ? 0 : this.acc - n * DT;
      // 一帧里补跑的几步把这帧拖过的路平分掉，掉帧时沙子也沿手指的轨迹落下，而不是全堆在终点
      const br = s.brush;
      const aim = this.pointerId !== null && br.active ? this.aim : null;
      const x0 = br.x;
      const y0 = br.y;
      for (let k = 1; k <= n; k++) {
        if (aim) s.setBrush(br.tool, x0 + ((aim.x - x0) * k) / n, y0 + ((aim.y - y0) * k) / n, true);
        s.tick();
      }
      this.handleEvents(s.drainEvents());
      // 挖与堆的沙粒
      if (s.brush.active && s.phase === 'play') {
        this.sprayT -= real;
        if (this.sprayT <= 0) {
          this.sprayT = 0.05;
          const tool = s.brush.tool;
          if (tool === 'dig' && s.bucket.vol < BUCKET_CAP) this.scene.sandSpray(s.brush.x, s.brush.y, s.bucket.m, 5, 1);
          else if (tool === 'pile' && s.bucket.vol > 0) this.scene.sandSpray(s.brush.x, s.brush.y, s.bucket.m, 3, 0.4);
        }
      }
    }
    this.audio?.update(s, this.paused ? 0 : real, this.pointerId !== null ? s.brush.tool : null);
    const b = s.brush;
    const show = this.hover ?? (b.active ? { x: b.x, y: b.y } : null);
    this.scene.setBrush(show?.x ?? 0, show?.y ?? 0, this.brushR, this.pointerId !== null ? b.tool : this.tool, b.active, !this.demo && !!show && s.phase === 'play');
    this.scene.setZone(this.tutorialZone());
    this.scene.render(this.paused ? 0 : real);
    this.snapT -= real;
    if (this.snapT <= 0) {
      this.snapT = 0.1;
      this.snap = this.buildSnapshot();
      for (const l of this.listeners) l();
    }
  }

  private tutorialZone(): [number, number, number, number] | null {
    const s = this.session;
    if (!s.tutorial) return null;
    const keep = s.towers.find(t => t.kind === 'keep')!;
    if (s.tutorialStep === 0) {
      // 水边那条湿沙带
      const b = s.beach;
      const x = Math.floor(b.nx / 2);
      let y = 0;
      while (y < b.ny - 1 && b.b[y * b.nx + x] < b.tide + 0.005) y++;
      return [keep.x - 16, y - 1, keep.x + 16, y + 8];
    }
    return [keep.x - 16, keep.y - 18, keep.x + 16, keep.y - 6];
  }

  private handleEvents(events: GameEvent[]) {
    for (const e of events) {
      this.onEvent?.(e);
      this.audio?.event(e);
      if (e.type === 'splash') {
        this.scene.splash(e.x, e.y, e.power);
      } else if (e.type === 'fall') {
        this.scene.dust(e.tower);
        this.scene.addShake(e.tower.kind === 'keep' ? 0.9 : 0.5);
        this.setAlert(e.tower.kind === 'keep' ? '主塔倒了' : causeText(e.cause, true));
      } else if (e.type === 'crack') {
        this.setAlert(causeText(e.cause, false));
      } else if (e.type === 'break' && e.wave.amp > 0.14) {
        this.scene.addShake(0.35);
      } else if (e.type === 'seep') {
        // 大潮夜的转折：沟底自己冒出水来
        this.scene.splash(e.x, e.y, 0.6);
        this.scene.addShake(0.2);
      } else if (e.type === 'turn') {
        this.setAlert('潮水回头了', 'info', 3000);
      }
    }
  }

  private setAlert(text: string, kind: 'hurt' | 'info' = 'hurt', ttl = 2600) {
    this.alert = { text, at: performance.now(), ttl, kind };
  }

  private buildSnapshot(): HudState {
    const s = this.session;
    return {
      dayId: s.day.id,
      phase: s.phase,
      progress: s.progress,
      bucket: s.bucket.vol / BUCKET_CAP,
      bucketM: s.bucket.m,
      tool: this.tool,
      towers: s.towers.map(t => ({ kind: t.kind, hp: t.hp, fallen: t.fallen, hurt: t.hurt })),
      tutorialStep: s.tutorialStep,
      tutorial: s.tutorial,
      nextBig: s.nextBigIn(),
      result: s.result,
      speed: this.speed,
      paused: this.paused,
      alert: this.alert && performance.now() - this.alert.at < this.alert.ttl ? this.alert : null,
      seepHint: s.seepAt >= 0 && s.phase === 'play' && s.tt - s.seepAt < 30,
    };
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  getSnapshot = () => this.snap;

  setTool(t: Tool) {
    this.tool = t;
    this.snap = { ...this.snap, tool: t };
    for (const l of this.listeners) l();
  }

  setSpeed(v: number) {
    this.speed = v;
    this.snap = { ...this.snap, speed: v };
    for (const l of this.listeners) l();
  }

  setPaused(p: boolean) {
    this.paused = p;
    if (p) this.release();
    this.snap = { ...this.snap, paused: p };
    for (const l of this.listeners) l();
  }

  skipTutorial() {
    this.session.skipTutorial();
  }

  // ———— 输入 ————
  private toGrid(e: PointerEvent) {
    return this.scene.pick(e.clientX, e.clientY, this.canvas.getBoundingClientRect());
  }

  private onDown = (e: PointerEvent) => {
    if (this.demo || this.paused || this.session.phase !== 'play') return;
    if (this.pointerId !== null) return;
    const g = this.toGrid(e);
    if (!g) return;
    e.preventDefault();
    this.audio?.unlock();
    this.pointerId = e.pointerId;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* 某些合成事件没有可捕获的指针 */
    }
    this.pointerTool = e.pointerType === 'mouse' && e.button === 2 ? 'pile' : this.tool;
    this.session.brush.r = this.brushR;
    this.session.setBrush(this.pointerTool, g.x, g.y, true);
    this.aim = g;
    if (e.pointerType === 'mouse') this.hover = g;
  };

  private onMove = (e: PointerEvent) => {
    if (this.demo) return;
    const g = this.toGrid(e);
    if (e.pointerType === 'mouse') this.hover = g;
    if (this.pointerId === e.pointerId && g) this.aim = g;
  };

  private onUp = (e: PointerEvent) => {
    if (this.pointerId !== e.pointerId) return;
    this.release();
  };

  private onLeave = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && this.pointerId === null) this.hover = null;
  };

  private release() {
    if (this.pointerId !== null) {
      try {
        this.canvas.releasePointerCapture(this.pointerId);
      } catch {
        /* 已释放 */
      }
    }
    this.pointerId = null;
    const b = this.session.brush;
    this.session.setBrush(b.tool, b.x, b.y, false);
    this.aim = null;
  }

  private onContext = (e: Event) => e.preventDefault();

  private onKey(e: KeyboardEvent) {
    if (this.demo || e.target instanceof HTMLInputElement) return;
    const k = e.key.toLowerCase();
    if (k === '1' || k === 'q') this.setTool('dig');
    else if (k === '2' || k === 'w') this.setTool('pile');
    else if (k === '3' || k === 'e') this.setTool('pat');
    else if (k === ' ') {
      e.preventDefault();
      this.setTool(this.tool === 'dig' ? 'pile' : 'dig');
    } else if (k === 'f') this.setSpeed(this.speed === 1 ? 2 : 1);
    else if (k === 'p' || k === 'escape') {
      if (this.session.phase === 'play') this.setPaused(!this.paused);
    }
  }

  /** 测试与界面：格点到屏幕 */
  gridToScreen(x: number, y: number) {
    const b = this.session.beach;
    return this.scene.project(x, y, b.sampleB(x, y));
  }

  /** 只读状态摘要：给试玩脚本找落点、核对玩家看得到的结果 */
  probe() {
    const s = this.session;
    const b = s.beach;
    const keep = s.towers.find(t => t.kind === 'keep')!;
    // 正中那一列的水线
    const cx = Math.round(keep.x);
    let shore = 0;
    while (shore < b.ny - 1 && b.b[shore * b.nx + cx] < s.tide + 0.005) shore++;
    // 城堡前方被玩家垫高的沙量与积水
    let piled = 0;
    let pooled = 0;
    for (let y = Math.floor(keep.y - 20); y < keep.y - 3; y++) {
      for (let x = Math.floor(keep.x - 18); x <= keep.x + 18; x++) {
        const i = y * b.nx + x;
        piled += Math.max(0, b.b[i] - b.b0[i]);
        pooled += b.h[i];
      }
    }
    return {
      day: s.day.id,
      phase: s.phase,
      tide: s.tide,
      tt: s.tt,
      tutorialStep: s.tutorialStep,
      bucket: s.bucket.vol / BUCKET_CAP,
      seep: s.stats.seep,
      piledFront: piled * CELL * CELL,
      pooledFront: pooled * CELL * CELL,
      towers: s.towers.map(t => ({ kind: t.kind, hp: t.hp, fallen: t.fallen, x: t.x, y: t.y, r: t.r })),
      grid: { keepX: keep.x, keepY: keep.y, keepR: keep.r, shore },
    };
  }

  /** 某格附近 3×3 的平均沙面、水深与原始沙面（米） */
  cellAt(x: number, y: number) {
    const b = this.session.beach;
    let sb = 0;
    let sh = 0;
    let s0 = 0;
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = Math.round(x) + dx;
        const cy = Math.round(y) + dy;
        if (cx < 0 || cy < 0 || cx >= b.nx || cy >= b.ny) continue;
        const i = cy * b.nx + cx;
        sb += b.b[i];
        sh += b.h[i];
        s0 += b.b0[i];
        n++;
      }
    }
    return { b: sb / n, h: sh / n, b0: s0 / n };
  }

  /** 格点在页面上的位置（CSS 像素） */
  clientPoint(x: number, y: number) {
    const rect = this.canvas.getBoundingClientRect();
    const p = this.gridToScreen(x, y);
    return { x: rect.left + p.x, y: rect.top + p.y };
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    const c = this.canvas;
    c.removeEventListener('pointerdown', this.onDown);
    c.removeEventListener('pointermove', this.onMove);
    c.removeEventListener('pointerup', this.onUp);
    c.removeEventListener('pointercancel', this.onUp);
    c.removeEventListener('pointerleave', this.onLeave);
    c.removeEventListener('contextmenu', this.onContext);
    window.removeEventListener('keydown', this.keyHandler);
    this.listeners.clear();
    this.scene.dispose();
  }
}

function causeText(cause: 'wave' | 'undercut' | 'soak', fell: boolean) {
  if (cause === 'wave') return fell ? '浪把塔拍倒了' : '浪在拍塔';
  if (cause === 'undercut') return fell ? '塔脚被掏空，塔倒了' : '塔脚的沙被冲走了';
  return fell ? '塔脚泡透，塔塌了' : '塔脚的沙泡软了';
}

export { CELL };
