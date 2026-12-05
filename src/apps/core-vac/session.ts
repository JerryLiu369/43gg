/**
 * Owns everything with a lifetime: renderer, audio, input, the frame loop and the saves. React only
 * reads snapshots from it and calls its methods, so leaving the game is a single `dispose()`.
 */
import { AudioEngine } from './audio.ts';
import { ATTRACT_H, ATTRACT_W, createAttract } from './game/attract.ts';
import { CODEX_BY_ID } from './game/codex.ts';
import { Game } from './game/engine.ts';
import { FLOORS } from './game/floors.ts';
import { generateFloor } from './game/levelgen.ts';
import { centerX, centerY } from './game/physics.ts';
import { HEAL_PRICE } from './game/upgrades.ts';
import { buyHeal, buyUpgrade, cloneRun, createRun, openShop, reroll } from './game/run.ts';
import type { Shop } from './game/run.ts';
import { TUTORIAL_STEPS, createTutorial } from './game/tutorial.ts';
import type { Tutorial } from './game/tutorial.ts';
import { idleInput } from './game/types.ts';
import type { Difficulty, GameEvent, RunState } from './game/types.ts';
import type { UpgradeId } from './game/upgrades.ts';
import { InputController } from './input.ts';
import { Renderer } from './render/renderer.ts';
import { clearRun, loadMeta, loadRun, saveMeta, saveRun } from './storage.ts';
import type { Meta, SavedRun } from './storage.ts';

export type Phase = 'title' | 'loading' | 'playing' | 'paused' | 'shop' | 'dead' | 'victory' | 'trained';

export interface Toast {
  key: number;
  id: string;
}

export interface Snapshot {
  phase: Phase;
  mode: 'run' | 'tutorial';
  meta: Meta;
  saved: SavedRun | null;
  run: RunState | null;
  shop: Shop | null;
  banner: { key: number; floor: number } | null;
  toasts: Toast[];
  tutorialStep: number;
  newRecord: boolean;
  loadingFloor: number;
}

const STEP = 1 / 60;

export class Session {
  readonly renderer: Renderer;
  readonly audio = new AudioEngine();
  readonly input = new InputController();
  game: Game;
  private attract: { game: Game; step: () => void } | null;
  private tutorial: Tutorial | null = null;
  private discovered: Set<string>;
  private snapshot: Snapshot;
  private listeners = new Set<() => void>();
  private frameListeners = new Set<(g: Game) => void>();
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private raf = 0;
  private last = 0;
  private acc = 0;
  private time = 0;
  private key = 1;
  private disposed = false;
  private touch = false;
  private observer: ResizeObserver;
  private cleanups: Array<() => void> = [];

  constructor(stage: HTMLElement, touch: boolean) {
    this.touch = touch;
    const meta = loadMeta();
    this.discovered = new Set(meta.discoveries);
    this.renderer = new Renderer(stage);
    this.renderer.setLevel(FLOORS[0]!);
    this.attract = createAttract();
    this.game = this.attract.game;
    this.snapshot = {
      phase: 'title',
      mode: 'run',
      meta,
      saved: loadRun(),
      run: null,
      shop: null,
      banner: null,
      toasts: [],
      tutorialStep: 0,
      newRecord: false,
      loadingFloor: 0,
    };
    this.audio.setSound(meta.sound);
    this.audio.setMusic(meta.music);
    this.input.attach(stage);
    this.input.onCommand = (c) => {
      if (c === 'pause') this.togglePause();
      else this.setOption('sound', !this.snapshot.meta.sound);
    };

    this.observer = new ResizeObserver(() => this.renderer.resize(this.touch));
    this.observer.observe(stage);
    this.renderer.resize(touch);

    // Taps inside the pause menu must not bring the music back.
    const unlock = () => this.audio.unlock(this.snapshot.phase !== 'paused');
    const hidden = () => {
      if (document.hidden) {
        if (this.snapshot.phase === 'playing') this.pause();
        this.audio.suspend();
      } else if (this.snapshot.phase !== 'paused') this.audio.resume();
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    document.addEventListener('visibilitychange', hidden);
    this.cleanups.push(() => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      document.removeEventListener('visibilitychange', hidden);
    });

    this.raf = requestAnimationFrame(this.frame);
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = (): Snapshot => this.snapshot;

  onFrame(fn: (g: Game) => void): () => void {
    this.frameListeners.add(fn);
    fn(this.game);
    return () => this.frameListeners.delete(fn);
  }

  private emit(patch: Partial<Snapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    this.input.capturing = this.snapshot.phase === 'playing';
    for (const l of this.listeners) l();
  }

  private later(ms: number, fn: () => void): void {
    const t = setTimeout(() => {
      this.timers.delete(t);
      if (!this.disposed) fn();
    }, ms);
    this.timers.add(t);
  }

  setTouch(touch: boolean): void {
    if (touch === this.touch) return;
    this.touch = touch;
    this.renderer.resize(touch);
  }

  private patchMeta(patch: Partial<Meta>): Meta {
    const meta = { ...this.snapshot.meta, ...patch };
    saveMeta(meta);
    this.emit({ meta });
    return meta;
  }

  setOption(key: 'sound' | 'music' | 'shake', value: boolean): void {
    this.patchMeta({ [key]: value });
    if (key === 'sound') this.audio.setSound(value);
    if (key === 'music') this.audio.setMusic(value);
    this.audio.ui();
  }

  setDifficulty(difficulty: Difficulty): void {
    this.patchMeta({ difficulty });
    this.audio.ui();
  }

  newRun(seed?: number): void {
    const meta = this.snapshot.meta;
    clearRun();
    const run = createRun(seed ?? (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0, meta.difficulty);
    this.patchMeta({ runs: meta.runs + 1 });
    this.loadFloor(run);
  }

  resumeRun(): void {
    const saved = loadRun();
    if (!saved) {
      this.emit({ saved: null });
      return;
    }
    if (saved.shop) {
      this.attract = null;
      this.stageBackdrop(saved.run);
      this.emit({ phase: 'shop', mode: 'run', run: saved.run, shop: saved.shop, toasts: [], banner: null });
    } else this.loadFloor(saved.run);
  }

  /** A quiet, dimmed view of the next floor behind the vending machine after a reload. */
  private stageBackdrop(run: RunState): void {
    const floor = Math.max(0, run.floor - 1);
    this.game = new Game(generateFloor(run.seed, floor, run.difficulty), cloneRun(run), this.discovered);
    // A finished floor: the scenery keeps moving, the simulation of play does not.
    this.game.status = 'cleared';
    this.renderer.setLevel(FLOORS[floor]!);
  }

  loadFloor(run: RunState): void {
    this.input.release();
    this.emit({ phase: 'loading', mode: 'run', loadingFloor: run.floor, toasts: [], banner: null, shop: null, newRecord: false });
    // Let the loading card paint before the (synchronous) level build.
    this.later(60, () => {
      saveRun({ run: cloneRun(run), shop: null });
      this.tutorial = null;
      this.attract = null;
      this.game = new Game(generateFloor(run.seed, run.floor, run.difficulty), run, this.discovered);
      const theme = FLOORS[run.floor]!;
      this.renderer.setLevel(theme);
      this.audio.setTheme(theme.root, theme.bpm);
      this.audio.resume();
      this.patchMeta({ bestFloor: Math.max(this.snapshot.meta.bestFloor, run.floor + 1) });
      const key = this.key++;
      this.acc = 0;
      this.emit({ phase: 'playing', run, banner: { key, floor: run.floor }, saved: loadRun() });
      this.later(4200, () => {
        if (this.snapshot.banner?.key === key) this.emit({ banner: null });
      });
    });
  }

  startTutorial(): void {
    this.input.release();
    const made = createTutorial(this.discovered);
    this.tutorial = made.tutorial;
    this.attract = null;
    this.game = made.game;
    this.renderer.setLevel(FLOORS[0]!);
    this.audio.setTheme(48, 92);
    this.audio.resume();
    this.acc = 0;
    this.emit({ phase: 'playing', mode: 'tutorial', run: made.game.run, tutorialStep: 0, toasts: [], banner: null, shop: null });
  }

  skipTutorial(): void {
    this.patchMeta({ tutorialDone: true });
    this.newRun();
  }

  toTitle(): void {
    this.input.release();
    this.tutorial = null;
    this.attract = createAttract();
    this.game = this.attract.game;
    this.renderer.setLevel(FLOORS[0]!);
    this.audio.stopMusic();
    this.audio.resume();
    this.emit({ phase: 'title', mode: 'run', saved: loadRun(), run: null, shop: null, toasts: [], banner: null });
  }

  pause(): void {
    if (this.snapshot.phase !== 'playing') return;
    this.input.release();
    this.audio.hush();
    this.audio.suspend();
    this.emit({ phase: 'paused' });
  }

  unpause(): void {
    if (this.snapshot.phase !== 'paused') return;
    this.input.release();
    this.audio.resume();
    this.acc = 0;
    this.emit({ phase: 'playing' });
  }

  togglePause(): void {
    if (this.snapshot.phase === 'playing') this.pause();
    else if (this.snapshot.phase === 'paused') this.unpause();
  }

  abandon(): void {
    clearRun();
    this.toTitle();
  }

  private commitShop(run: RunState, shop: Shop): void {
    saveRun({ run, shop });
    this.emit({ run: cloneRun(run), shop: { ...shop, offers: [...shop.offers] }, saved: loadRun() });
  }

  private shopAction(action: (run: RunState, shop: Shop) => boolean): void {
    const { run, shop, phase } = this.snapshot;
    if (phase !== 'shop' || !run || !shop) return;
    const nextRun = cloneRun(run);
    const nextShop = { ...shop, offers: [...shop.offers] };
    if (action(nextRun, nextShop)) {
      this.audio.handle({ t: 'coin' });
      this.commitShop(nextRun, nextShop);
    } else this.audio.handle({ t: 'full' });
  }

  buy(id: UpgradeId): void {
    this.shopAction((r, s) => buyUpgrade(r, s, id));
  }

  heal(): void {
    this.shopAction((r, s) => r.gold >= HEAL_PRICE && buyHeal(r, s));
  }

  reroll(): void {
    this.shopAction((r, s) => reroll(r, s));
  }

  descend(): void {
    const { run, phase } = this.snapshot;
    if (phase !== 'shop' || !run) return;
    this.loadFloor(cloneRun(run));
  }

  private handle(events: ReadonlyArray<GameEvent>): void {
    if (events.length === 0) return;
    this.renderer.consume(this.game, events);
    for (const e of events) {
      this.audio.handle(e);
      if (e.t === 'discover' && CODEX_BY_ID[e.id]) {
        const key = this.key++;
        this.patchMeta({ discoveries: [...this.discovered] });
        this.emit({ toasts: [...this.snapshot.toasts, { key, id: e.id }].slice(-2) });
        this.later(4600, () => this.emit({ toasts: this.snapshot.toasts.filter((t) => t.key !== key) }));
      }
    }
  }

  private finish(): void {
    const g = this.game;
    const run = g.run;
    const meta = this.snapshot.meta;
    this.input.release();
    this.audio.hush();
    if (this.tutorial) {
      this.audio.stopMusic();
      this.patchMeta({ tutorialDone: true });
      this.emit({ phase: 'trained', toasts: [] });
      return;
    }
    if (g.status === 'cleared') {
      run.floor += 1;
      const shop = openShop(run);
      saveRun({ run: cloneRun(run), shop });
      this.patchMeta({ bestFloor: Math.max(meta.bestFloor, run.floor + 1) });
      this.emit({ phase: 'shop', run: cloneRun(run), shop, saved: loadRun(), toasts: [], banner: null });
      return;
    }
    clearRun();
    this.audio.stopMusic();
    const won = g.status === 'victory';
    const newRecord = won && (meta.bestTicks === 0 || run.stats.ticks < meta.bestTicks);
    this.patchMeta({
      kills: meta.kills + run.stats.kills,
      wins: meta.wins + (won ? 1 : 0),
      bestTicks: newRecord ? run.stats.ticks : meta.bestTicks,
    });
    this.emit({ phase: won ? 'victory' : 'dead', run: cloneRun(run), saved: null, newRecord, toasts: [], banner: null });
  }

  private tickPlaying(): void {
    const g = this.game;
    const frame = this.input.frame(g, (x, y) => this.renderer.screenToWorld(x, y));
    g.step(frame);
    this.handle(g.events);
    this.renderer.tick(g);
    if (this.tutorial && this.tutorial.index !== this.snapshot.tutorialStep) {
      this.emit({ tutorialStep: Math.min(TUTORIAL_STEPS.length - 1, this.tutorial.index) });
    }
    if (g.status === 'cleared' || g.status === 'dead' || g.status === 'victory') this.finish();
  }

  private tickBackdrop(): void {
    if (this.attract) {
      this.attract.step();
      this.renderer.consume(this.game, this.game.events);
      this.game.events = [];
    } else {
      // The world keeps smouldering behind the report cards.
      const g = this.game;
      const p = g.player;
      g.world.step({ x0: p.x - 188, x1: p.x + 188, y0: p.y - 176, y1: p.y + 196 });
      g.world.stepParticles();
      g.world.blasts = [];
      g.world.clearReactions();
      g.step(idleInput());
    }
    this.renderer.tick(this.game);
  }

  private frame = (now: number): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : STEP;
    this.last = now;
    const phase = this.snapshot.phase;
    if (phase === 'loading') return;
    if (phase !== 'paused') {
      this.time += dt;
      this.acc += dt;
      let steps = 0;
      while (this.acc >= STEP && steps < 4) {
        this.acc -= STEP;
        steps++;
        if (this.snapshot.phase === 'playing') this.tickPlaying();
        else if (this.snapshot.phase !== 'loading') this.tickBackdrop();
      }
      if (steps === 4) this.acc = 0;
    }

    const live = this.snapshot.phase === 'playing';
    const g = this.game;
    const title = this.snapshot.phase === 'title';
    const marker = this.tutorial && live ? TUTORIAL_STEPS[this.tutorial.index]!.marker : null;
    this.renderer.draw(g, {
      time: this.time,
      shake: this.snapshot.meta.shake && live,
      cursor: live ? this.input.cursor() : null,
      touch: this.touch,
      marker,
      dim: live ? 1 : title ? 1.08 : 0.42,
      focus: title && this.attract ? { x: ATTRACT_W / 2 + Math.sin(this.time * 0.11) * 52, y: ATTRACT_H * 0.58 + Math.sin(this.time * 0.17) * 12 } : null,
      hud: live || this.snapshot.phase === 'paused',
    });

    if (live) {
      const p = g.player;
      const tank = g.run.tanks[g.run.active]!;
      let near = 0;
      for (const e of g.enemies) if (e.aggro && Math.hypot(centerX(e) - centerX(p), centerY(e) - centerY(p)) < 120) near++;
      this.audio.frame({
        sucking: p.sucking,
        spraying: p.spraying,
        jetting: p.jetting,
        mat: tank.mat,
        fill: tank.amount / g.stats.tankCap,
        heat: g.boss ? 1 : Math.min(1, near / 3),
      });
    } else this.audio.hush();
    for (const fn of this.frameListeners) fn(g);
  };

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    for (const c of this.cleanups) c();
    this.cleanups = [];
    this.observer.disconnect();
    this.input.onCommand = null;
    this.input.detach();
    this.audio.dispose();
    this.renderer.dispose();
    this.listeners.clear();
    this.frameListeners.clear();
  }
}
