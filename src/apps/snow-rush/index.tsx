import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Flag,
  House,
  Pause,
  Play,
  RotateCcw,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BURST,
  HZ,
  TANK,
  courses,
  makeTrack,
  medals,
  newRun,
  step,
  surface,
  time,
  type Run,
} from './engine.ts';
import { load, persist, record } from './storage.ts';
import { scene } from './scene.ts';
import { soundtrack } from './audio.ts';
import './snow.css';

type Mode = 'home' | 'ready' | 'race' | 'pause' | 'help' | 'end';
type Action =
  'start' | 'back' | 'pause' | 'sound' | 'next' | 'prev' | 'help' | 'resume' | 'retry' | 'down' | 'up';
function IconButton({
  name,
  children,
  onClick,
}: {
  name: string;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button className="sr-icon" type="button" title={name} aria-label={name} onClick={onClick}>
      {children}
    </button>
  );
}
function view(r: Run) {
  const { x, vx, tick, stars, perfect, held, ground, power, rush, fuel, chain } = r;
  const { flag } = surface(r.track, x);
  const jump = ground && held && flag >= -vx * 0.2 && flag < 7;
  const hint = ground
    ? held
      ? jump
        ? '松手起跳！'
        : '按住蓄力'
      : '按住压坡'
    : held
      ? '俯冲中'
      : flag < -10 || r.vy > 0
        ? '按住俯冲'
        : '腾空中';
  return {
    x,
    vx,
    tick,
    stars,
    perfect,
    held,
    ground,
    power,
    rush,
    fuel,
    chain,
    hint,
    jump,
    goals: medals(r),
    finish: r.track.finish,
  };
}

export default function SnowRush() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [save] = useState(load);
  const [id, setId] = useState(save.course);
  const [muted, setMuted] = useState(save.muted);
  const [mode, setMode] = useState<Mode>('home');
  const [hud, setHud] = useState(() => view(newRun(makeTrack(id))));
  const [message, setMessage] = useState('');
  const [best, setBest] = useState(false);
  const [lead, setLead] = useState<number | null>(null);
  const command = useRef<(action: Action) => void>(() => {});
  const act = (action: Action) => () => command.current(action);
  useEffect(() => {
    const el = canvas.current!;
    const draw = scene(el);
    const audio = soundtrack();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let state: Mode = 'home',
      run = newRun(makeTrack(save.course)),
      ghost: Run | null = null;
    let replay: number[] = [],
      pointer = false,
      key = false,
      frame = 0,
      last = 0,
      t = 0,
      bank = 0,
      until = 0;
    function enter(value: Mode) {
      state = value;
      setMode(value);
      pointer = key = false;
      bank = 0;
      if (value === 'ready' || value === 'race') el.focus({ preventScroll: true });
    }
    function prepare() {
      run = newRun(makeTrack(save.course));
      const previous = save.records[save.course];
      ghost = previous ? newRun(run.track) : null;
      replay = previous?.inputs ?? [];
      draw.reset();
      audio.reset();
      setHud(view(run));
      setMessage('');
      setLead(null);
      until = 0;
    }
    function announce(text: string, duration: number) {
      until = run.tick + duration * HZ;
      setMessage(text);
    }
    function handle(action: Action) {
      if (action === 'sound') {
        if (state === 'ready' || state === 'race') el.focus({ preventScroll: true });
        save.muted = !save.muted;
        if (!save.muted) audio.wake();
        audio.mute(save.muted);
        setMuted(save.muted);
        persist(save);
      } else if (action === 'next' || action === 'prev') {
        save.course = (save.course + (action === 'next' ? 1 : 2)) % courses.length;
        persist(save);
        setId(save.course);
        prepare();
        enter('home');
      } else if (action === 'back') {
        prepare();
        enter('home');
      } else if (action === 'help') enter('help');
      else if (action === 'pause' && (state === 'race' || state === 'ready')) enter('pause');
      else if (action === 'resume' && state === 'pause') enter(run.tick ? 'race' : 'ready');
      else if (action === 'start' || action === 'retry') {
        if (!save.muted) audio.wake();
        prepare();
        enter('ready');
      } else if (action === 'down' && (state === 'ready' || state === 'race')) {
        if (state === 'ready') enter('race');
        pointer = true;
      } else if (action === 'up') pointer = false;
    }
    command.current = handle;
    function controls(e: KeyboardEvent) {
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.code === 'Space' || e.code === 'ArrowDown') {
        if (e.type === 'keyup') {
          key = false;
          return;
        }
        if (e.target instanceof HTMLButtonElement && e.code === 'Space') return;
        e.preventDefault();
        if (e.repeat) return;
        if (state === 'home' || state === 'end') handle('start');
        if (state === 'ready') enter('race');
        if (state === 'race') key = true;
      }
      if (e.type === 'keyup' || e.repeat) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (state === 'help') handle('back');
        else handle(state === 'pause' ? 'resume' : 'pause');
      }
      if (e.code === 'KeyR' && state !== 'home' && state !== 'help') handle('retry');
      if (state === 'home' && (e.code === 'ArrowRight' || e.code === 'ArrowLeft'))
        handle(e.code === 'ArrowRight' ? 'next' : 'prev');
    }
    function blur() {
      if (state === 'race') enter('pause');
    }
    function hidden() {
      if (document.hidden) blur();
    }
    // 长按穿过终点时，拦住浏览器在抬手位置补发给结算按钮的合成点击。
    function touchStart(e: TouchEvent) {
      if (e.cancelable) e.preventDefault();
    }
    el.addEventListener('touchstart', touchStart, { passive: false });
    function update() {
      step(run, pointer || key);
      if (ghost) step(ghost, replay[ghost.inputs.length] === ghost.tick ? !ghost.held : ghost.held);
      if (until && run.tick >= until) {
        until = 0;
        setMessage('');
      }
      for (const e of run.events) {
        if (!save.muted) audio.event(e, run.stars);
        if (e === 'star') draw.burst(run, 5, true);
        if (e === 'rush') {
          draw.burst(run, 40, true);
          announce('星光冲刺！', 1.1);
        }
        if (e === 'perfect') {
          draw.burst(run, 26, true);
          announce(run.chain > 1 ? '完美落坡 × ' + run.chain : '完美落坡！', 0.88);
        }
        if (e === 'bump') {
          draw.burst(run, 14, false);
          announce('逆坡减速', 0.7);
        }
        if (e === 'finish') {
          setBest(record(save, run));
          persist(save);
          enter('end');
        }
      }
    }
    function loop(now: number) {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (state !== 'pause' && state !== 'end') t += dt;
      if (state === 'race') {
        bank += dt * HZ;
        while (bank >= 1 && !run.finished) {
          bank--;
          update();
        }
        if (!save.muted && !run.finished) audio.music(run.rush > 0, run.track.id);
        setHud(view(run));
        if (ghost) setLead(Math.round(run.x - ghost.x));
      }
      const home = state === 'home' || state === 'help';
      draw.render(
        reduced.matches && home ? 0 : t,
        state === 'race' ? dt : 0,
        run,
        ghost,
        home,
        reduced.matches,
      );
      frame = requestAnimationFrame(loop);
    }
    frame = requestAnimationFrame(loop);
    window.addEventListener('keydown', controls);
    window.addEventListener('keyup', controls);
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      el.removeEventListener('touchstart', touchStart);
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', controls);
      window.removeEventListener('keyup', controls);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', hidden);
      audio.close();
    };
  }, [save]);

  const course = courses[id],
    previous = save.records[id];
  const race = mode === 'race' || mode === 'ready';
  const modal = mode === 'pause' || mode === 'help' || mode === 'end';
  const sound = (
    <IconButton name={muted ? '开启声音' : '关闭声音'} onClick={act('sound')}>
      {muted ? <VolumeX /> : <Volume2 />}
    </IconButton>
  );
  return (
    <section className="snow-rush" data-mode={mode}>
      <canvas
        ref={canvas}
        aria-label="滑雪场，按住屏幕或空格压坡，松手跳跃"
        tabIndex={race ? 0 : -1}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0 || !race) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          command.current('down');
        }}
        onLostPointerCapture={(e) => {
          if (e.isPrimary) command.current('up');
        }}
        onPointerUp={(e) => {
          if (e.isPrimary) command.current('up');
        }}
        onPointerCancel={(e) => {
          if (e.isPrimary) command.current('pause');
        }}
      />
      {!modal && (
        <div className="sr-tools">
          {sound}
          {race ? (
            <IconButton name="暂停" onClick={act('pause')}>
              <Pause fill="currentColor" />
            </IconButton>
          ) : (
            <IconButton name="玩法说明" onClick={act('help')}>
              <CircleHelp />
            </IconButton>
          )}
        </div>
      )}
      {mode === 'home' && (
        <>
          <header className="sr-title">
            <h1 aria-label="飞跃雪线">
              {[...'飞跃雪线'].map((a, i) => (
                <span key={a} data-letter={a} style={{ rotate: [-6, 2, -3, 5][i] + 'deg' }}>
                  {a}
                </span>
              ))}
            </h1>
            <div>SNOW RUSH</div>
          </header>
          <div className="sr-choose">
            <IconButton name="上一条雪道" onClick={act('prev')}>
              <ChevronLeft />
            </IconButton>
            <div>
              <b>
                {'0' + (id + 1)}　{course.name}
              </b>
              <small>
                {previous
                  ? '最佳 ' + time(previous.best) + ' 秒　★ ' + previous.stars
                  : hud.finish + ' 米　·　目标 ' + course.target + ' 秒'}
              </small>
            </div>
            <IconButton name="下一条雪道" onClick={act('next')}>
              <ChevronRight />
            </IconButton>
          </div>
          <button className="sr-main sr-start" onClick={act('start')}>
            <Play fill="currentColor" />
            开始滑行
          </button>
          <p className="sr-note">
            按住<span className="sr-key">空格或</span>屏幕加速　·　松手起跳
          </p>
        </>
      )}
      {race && (
        <>
          <div className="sr-stats">
            <strong>
              {time(hud.tick)}
              <small> 秒</small>
            </strong>
            <span>
              <Star fill="#ffda43" />
              {hud.stars}
            </span>
            <div className="sr-meter">
              <i style={{ width: (hud.rush ? hud.rush / BURST : hud.fuel / TANK) * 100 + '%' }} />
            </div>
            <small>
              {hud.rush
                ? '冲刺 ' + (hud.rush / HZ).toFixed(1) + ' 秒'
                : hud.fuel + ' / ' + TANK + ' 冲刺'}
            </small>
          </div>
          <div className="sr-progress">
            <div>
              <span>
                {Math.floor(hud.x)} / {hud.finish} 米
              </span>
              <span>
                {lead !== null
                  ? (lead >= 0 ? '领先' : '落后') + '影子 ' + Math.abs(lead) + ' 米'
                  : course.name}
              </span>
            </div>
            <div className="sr-meter">
              <i style={{ width: (hud.x / hud.finish) * 100 + '%' }} />
            </div>
          </div>
          {message && <b className="sr-toast">{message}</b>}
          {mode === 'ready' && (
            <div className="sr-target">
              <Star fill="#ffda43" />
              {course.stars} 颗星　·　{course.target} 秒内冲线
            </div>
          )}
          <div className="sr-hint">
            <strong className={hud.jump ? 'sr-go' : ''}>
              {mode === 'ready' ? '按住出发' : hud.hint}
            </strong>
            <div className="sr-meter">
              <i style={{ width: hud.power * 100 + '%' }} />
            </div>
            <span>
              {mode === 'ready' || hud.x < 42
                ? '红旗处松手起跳　·　空中按住俯冲'
                : Math.round(hud.vx * 3.6) + ' 公里/时'}
            </span>
          </div>
        </>
      )}
      {modal && (
        <div className="sr-shade">
          <div
            className="sr-dialog"
            role="dialog"
            aria-label={mode === 'help' ? '玩法说明' : mode === 'end' ? '抵达终点' : '暂停'}
          >
            {mode === 'help' ? (
              <>
                <h2>滑雪手册</h2>
                <p>
                  <b>压坡</b>按住屏幕或空格键，下坡蓄力。
                </p>
                <p>
                  <b>起跳</b>沿上坡滑到红旗，松手飞向星星。
                </p>
                <p>
                  <b>俯冲</b>在空中按住，加速落向下坡。顺坡落地会提速，撞上逆坡会减速。
                </p>
                <p>
                  <b>冲刺</b>每攒满 8 颗星，自动加速吸星 4 秒。
                </p>
                <button autoFocus className="sr-main" onClick={act('back')}>
                  <X />
                  知道了
                </button>
              </>
            ) : mode === 'pause' ? (
              <>
                <h2>滑行暂停</h2>
                <p className="sr-center">
                  {course.name}　{time(hud.tick)} 秒
                </p>
                <button autoFocus className="sr-main" onClick={act('resume')}>
                  <Play />
                  继续滑行
                </button>
                <button onClick={act('retry')}>
                  <RotateCcw />
                  重新出发
                </button>
                <button onClick={act('back')}>
                  <House />
                  选择雪道
                </button>
              </>
            ) : (
              <>
                <h2>{best ? '个人新纪录！' : '抵达终点！'}</h2>
                <strong>{time(hud.tick)} 秒</strong>
                <div className="sr-goals">
                  {['完成雪道', course.stars + ' 颗星', course.target + ' 秒内'].map((goal, i) => (
                    <span key={goal}>
                      <Star fill={hud.goals[i] ? '#ffce35' : '#a79aba'} />
                      {goal}
                    </span>
                  ))}
                </div>
                <p className="sr-center">
                  摘星 {hud.stars}　完美落坡 {hud.perfect} 次
                </p>
                <button className="sr-main" onClick={act('retry')}>
                  <RotateCcw />
                  挑战最佳影子
                </button>
                <button onClick={act('next')}>
                  <Flag />
                  下一条雪道
                </button>
                <button onClick={act('back')}>
                  <House />
                  选择雪道
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
