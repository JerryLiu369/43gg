// 一场戏的导演：收键鼠、推时钟、换关、记成绩。界面只订阅 View。
import { createWorld, step, STEP, type Input, type Resume, type Room, type World } from './engine.ts';
import { Sound } from './audio.ts';
import { ROOMS, TITLE_ROOM } from './rooms.ts';
import { nightRoom } from './night.ts';
import { Scene } from './render/scene.ts';
import { bindCapture } from '../../playtestWebGL.ts';
import { loadGhosts, loadSave, writeGhosts, writeSave, type Ghosts, type Save } from './storage.ts';

export type Mode = 'title' | 'play' | 'pause' | 'night' | 'nightEnd' | 'end';
export type View = {
  mode: Mode;
  index: number;
  room: Room;
  save: Save;
  star: boolean;
  /** 刚过一关的成绩 */
  done: { time: number; record: boolean; star: boolean } | null;
  actCard: number;
  climbed: number;
  falls: number;
};

const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];
const JUMP = ['Space', 'KeyW', 'ArrowUp'];
const DOWN = ['KeyS', 'ArrowDown'];
const PRESS = ['ShiftLeft', 'ShiftRight'];
const GHOST_EVERY = 6;

export class Session {
  readonly scene: Scene;
  readonly sound = new Sound();
  save: Save = loadSave();
  private ghosts: Ghosts = loadGhosts();
  private keys = new Set<string>();
  private mouse = { x: 790, y: 400, down: false };
  private world: World;
  private mode: Mode = 'title';
  private resume: Mode = 'play';
  private index = 0;
  private frame = 0;
  private last = 0;
  private bank = 0;
  private deadFor = 0;
  private wonFor = 0;
  private falls = 0;
  private startY = 0;
  private path: number[] = [];
  private ghost: number[] | null = null;
  private steps = 0;
  private done: View['done'] = null;
  private actCard = -1;
  private cardFor = 0;
  private climbed = 0;
  private off: (() => void)[] = [];
  private notify: (view: View) => void;

  constructor(canvas: HTMLCanvasElement, notify: (view: View) => void) {
    this.scene = new Scene(canvas);
    this.notify = notify;
    this.sound.muted = this.save.muted;
    this.scene.calm = this.save.calm;
    this.world = createWorld(TITLE_ROOM);
    this.world.oilLeft = 1.7;
    const box = canvas.parentElement!;
    const fit = () => this.scene.resize(box.clientWidth, box.clientHeight, window.devicePixelRatio || 1);
    fit();
    this.scene.setRoom(TITLE_ROOM, this.world);
    const watch = new ResizeObserver(fit);
    watch.observe(box);
    this.off.push(() => watch.disconnect());
    const on = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void) => {
      window.addEventListener(type, fn, { passive: false });
      this.off.push(() => window.removeEventListener(type, fn));
    };
    on('keydown', e => this.keydown(e));
    on('keyup', e => this.keys.delete(e.code));
    on('blur', () => {
      this.keys.clear();
      this.mouse.down = false;
      if (this.mode === 'play' || this.mode === 'night') this.pause();
    });
    on('pointermove', e => this.point(e));
    on('pointerup', () => { this.mouse.down = false; });
    const down = (e: PointerEvent) => {
      this.point(e);
      if (e.button === 0) this.mouse.down = true;
    };
    canvas.addEventListener('pointerdown', down);
    const menu = (e: Event) => e.preventDefault();
    canvas.addEventListener('contextmenu', menu);
    this.off.push(() => { canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('contextmenu', menu); });
    if (import.meta.env.DEV) {
      this.off.push(bindCapture({
        domElement: canvas, getPixelRatio: () => this.scene.quality, setPixelRatio: q => this.scene.setQuality(q),
      }, () => this.paint(0)));
    }
    this.frame = requestAnimationFrame(t => this.tick(t));
    this.emit();
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.off.forEach(fn => fn());
    this.sound.dispose();
    this.scene.dispose();
  }

  /** 只读摘要，给浏览器试玩断言用 */
  peek() {
    const { hero, lamp, room, status, t, star, cause, chaseLine } = this.world;
    return { mode: this.mode, room: room.id, x: hero.x, y: hero.y, vy: hero.vy, on: hero.on, dark: hero.dark, lampX: lamp.x, lampY: lamp.y, status, t, star, cause, chaseLine, falls: this.falls, scale: this.scene.scale, ox: this.scene.ox, oy: this.scene.oy };
  }

  /** 截图脚本逐步推进用 */
  stepFor(input: Input) {
    step(this.world, input);
  }

  private point(e: PointerEvent) {
    const r = this.scene.canvas.getBoundingClientRect();
    const v = this.scene.toView(e.clientX - r.left, e.clientY - r.top);
    this.mouse.x = v.x;
    this.mouse.y = v.y;
  }

  private keydown(e: KeyboardEvent) {
    const playing = this.mode === 'play' || this.mode === 'night';
    if (playing && [...JUMP, ...DOWN, ...LEFT, ...RIGHT].includes(e.code)) e.preventDefault();
    if (e.repeat || e.ctrlKey || e.metaKey) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (playing) this.pause();
      else if (this.mode === 'pause') this.unpause();
      return;
    }
    if (e.code === 'KeyM') this.toggleMute();
    if (e.code === 'KeyR' && playing) this.restart();
    if (playing) {
      // 刚点过静音再按空格，不该又触发一次按钮
      if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
      this.keys.add(e.code);
    }
  }

  toggleMute() {
    this.save.muted = !this.save.muted;
    this.sound.setMuted(this.save.muted);
    this.store();
  }

  toggleCalm() {
    this.save.calm = !this.save.calm;
    this.scene.calm = this.save.calm;
    this.store();
  }

  private store() {
    writeSave(this.save);
    this.emit();
  }

  play(index: number) {
    this.sound.start();
    this.index = index;
    this.mode = 'play';
    this.falls = 0;
    const room = ROOMS[index];
    const opening = index === 0 || ROOMS[index - 1].act !== room.act;
    this.actCard = opening ? room.act : -1;
    this.cardFor = opening ? 3.2 : 0;
    this.begin(room);
  }

  playNight(seed: number) {
    this.sound.start();
    this.mode = 'night';
    this.falls = 0;
    this.actCard = -1;
    this.climbed = 0;
    this.begin(nightRoom(seed));
  }

  toTitle() {
    this.mode = 'title';
    this.keys.clear();
    this.begin(TITLE_ROOM);
  }

  private begin(room: Room, resume?: Resume) {
    this.world = createWorld(room, this.mode === 'title' ? undefined : this.mouse, resume);
    if (this.mode === 'title') this.world.oilLeft = 1.7;
    this.scene.setRoom(room, this.world);
    this.sound.setAct(room.act);
    this.ghost = this.mode === 'play' ? this.ghosts[room.id] ?? null : null;
    if (!resume) {
      this.path = [];
      this.steps = 0;
    }
    this.deadFor = this.wonFor = this.bank = 0;
    this.startY = room.spawn[1];
    this.emit();
  }

  restart() {
    this.begin(this.world.room);
  }

  pause() {
    this.resume = this.mode;
    this.mode = 'pause';
    this.sound.pause(true);
    this.emit();
  }

  unpause() {
    this.mode = this.resume;
    this.last = 0;
    this.keys.clear();
    this.sound.pause(false);
    this.emit();
  }

  private emit() {
    this.notify({
      mode: this.mode, index: this.index, room: this.world.room, save: { ...this.save }, star: this.world.star,
      done: this.done, actCard: this.actCard, climbed: this.climbed, falls: this.falls,
    });
  }

  private input(): Input {
    const has = (codes: string[]) => codes.some(code => this.keys.has(code));
    return {
      left: has(LEFT), right: has(RIGHT), down: has(DOWN), jump: has(JUMP),
      press: this.mouse.down || has(PRESS), aimX: this.mouse.x, aimY: this.mouse.y,
    };
  }

  private tick(now: number) {
    this.frame = requestAnimationFrame(t => this.tick(t));
    let dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    // 60 赫兹屏的时间戳会抖一两毫秒，吸附后每帧恰好两步，画面才匀
    if (Math.abs(dt - 1 / 60) < 0.0022) dt = 1 / 60;
    const world = this.world;
    if (this.mode !== 'pause') {
      const input = this.input();
      this.bank += dt;
      const events = [];
      while (this.bank >= STEP - 1e-9) {
        this.bank -= STEP;
        if (this.mode === 'title') this.driftTitle();
        else step(world, input);
        this.steps++;
        if (this.mode === 'play' && world.status === 'play' && this.steps % GHOST_EVERY === 0) this.path.push(Math.round(world.hero.x), Math.round(world.hero.y));
      }
      events.push(...world.events.splice(0));
      if (events.length) {
        this.sound.react(events);
        this.scene.react(events, world);
        if (events.some(e => e.kind === 'star')) this.emit();
        if (events.some(e => e.kind === 'die')) this.onDeath();
        if (events.some(e => e.kind === 'exit')) this.onWin();
      }
      this.sound.follow(world);
      if (this.cardFor > 0 && (this.cardFor -= dt) <= 0) {
        this.actCard = -1;
        this.emit();
      }
      if (world.status === 'dead') {
        this.deadFor += dt;
        if (this.mode === 'play' && this.deadFor > 0.52) this.begin(world.room, world.mark < 0 ? undefined : { mark: world.mark, t: world.t, star: world.star });
        else if (this.mode === 'night' && this.deadFor > 0.9) { this.mode = 'nightEnd'; this.emit(); }
      }
      if (world.status === 'won') {
        this.wonFor += dt;
        if (this.mode === 'play' && this.wonFor > 0.95) this.next();
        else if (this.mode === 'night' && this.wonFor > 1.2) { this.mode = 'nightEnd'; this.emit(); }
      }
      if (this.mode === 'night') {
        const feet = Math.max(0, Math.floor((this.startY - world.hero.y) / 33));
        if (feet > this.climbed) {
          this.climbed = feet;
          this.emit();
        }
      }
    }
    if (this.mode === 'title' && this.world.room !== TITLE_ROOM) return;
    this.paint(this.mode === 'pause' ? 0 : dt);
    this.adapt(dt);
  }

  private paint(dt: number) {
    const ghost = this.ghost && this.world.status === 'play' ? this.ghostAt() : null;
    this.scene.draw(this.world, dt, { deadFor: this.deadFor, wonFor: this.wonFor, dawn: this.world.room.act === 5 ? 1 : 0, ghost });
  }

  private pace = { frames: 0, sum: 0 };

  /** 连续一秒多跑不满 45 帧就降一档，不来回跳 */
  private adapt(dt: number) {
    const { pace } = this;
    pace.frames++;
    pace.sum += dt;
    if (pace.frames < 70) return;
    if (pace.sum / pace.frames > 1 / 45 && this.scene.quality > 0.5) this.scene.setQuality(Math.max(0.5, this.scene.quality - 0.2));
    pace.frames = pace.sum = 0;
  }

  private ghostAt() {
    const i = Math.floor(this.steps / GHOST_EVERY) * 2;
    const g = this.ghost!;
    return i + 1 < g.length ? { x: g[i], y: g[i + 1] } : null;
  }

  /** 标题页没有小人要救，只让灯跟着手走 */
  private driftTitle() {
    step(this.world, { left: false, right: false, down: false, jump: false, press: this.mouse.down, aimX: this.mouse.x, aimY: this.mouse.y });
    this.world.hero.dark = 0;
    this.world.status = 'play';
  }

  private onDeath() {
    this.falls++;
    if (this.mode === 'play') this.save.falls++;
    if (this.mode === 'night' && this.climbed > this.save.night) this.save.night = this.climbed;
    this.store();
  }

  private onWin() {
    const { room, t, star } = this.world;
    if (this.mode === 'night') {
      this.save.night = Math.max(this.save.night, this.climbed);
      this.store();
      return;
    }
    const old = this.save.best[room.id];
    const record = !old || t < old;
    if (record) {
      this.save.best[room.id] = Math.round(t * 100) / 100;
      this.ghosts[room.id] = this.path;
      writeGhosts(this.ghosts);
    }
    if (star) this.save.stars[room.id] = true;
    this.save.reached = Math.max(this.save.reached, Math.min(ROOMS.length - 1, this.index + 1));
    if (this.index === ROOMS.length - 1) this.save.finished = true;
    this.done = { time: t, record: !!old && record, star };
    this.store();
  }

  private next() {
    this.done = null;
    if (this.index + 1 < ROOMS.length) {
      this.play(this.index + 1);
      return;
    }
    this.mode = 'end';
    this.emit();
  }
}
