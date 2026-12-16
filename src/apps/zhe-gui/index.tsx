import { useEffect, useRef, useState } from 'react';
import {
  away,
  buy,
  createState,
  startRound,
  tick,
  stats,
  PHASE_NAME,
  type Round,
  type State,
  type NodeId,
} from './engine.ts';
import { Scene, count } from './render.ts';
import { Sound } from './audio.ts';
import { load, save, clear } from './storage.ts';
import { Palace } from './shop.tsx';
import './style.css';

type Mode = 'play' | 'summary' | 'shop' | 'ending';
interface Action {
  next: () => void;
  buy: (id: NodeId) => void;
  reset: () => void;
  mute: () => void;
}
function snapshot(s: State, r: Round, mode: Mode, progress: number) {
  return {
    s: { ...s, lv: { ...s.lv } },
    mode,
    progress,
    remaining: r.time,
    started: r.started,
    felled: r.felled,
    heart: r.heart / r.heartMax,
    combo: r.clock - r.lastBreak < 1.2 ? r.combo : 0,
    max: r.maxCombo,
    earned: r.earned,
    month: r.phase,
  };
}
export default function ZheGui() {
  const canvas = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLCanvasElement>(null),
    timer = useRef<HTMLSpanElement>(null),
    counter = useRef<HTMLElement>(null);
  const actions = useRef<Action | null>(null);
  const [view, setView] = useState<ReturnType<typeof snapshot>>();
  const [muted, setMuted] = useState(false),
    [confirm, setConfirm] = useState(false),
    [income, setIncome] = useState(0);
  useEffect(() => {
    const el = canvas.current!,
      scene = new Scene(el, overlay.current!, timer.current!, counter.current!);
    const sound = new Sound();
    const stored = load(localStorage);
    let s = stored?.state ?? createState();
    let r = startRound(s, Date.now() | 0),
      k = stats(s);
    let mode: Mode = s.rounds ? 'shop' : 'play',
      summary = s.rounds ? 0.6 : 0,
      ending = false;
    type Point = { x: number; y: number };
    let pointer: Point | null = null,
      shortTouch: Point | null = null;
    let raf = 0,
      last = performance.now(),
      hold = 0,
      stepDebt = 0,
      beat = 0,
      hud = 0;
    let hidden = document.hidden ? Date.now() : 0,
      dirty = true;
    const sync = () => {
      setView(snapshot(s, r, mode, Math.min(1, summary / 0.6)));
      hud = 0;
    };
    const persist = () => {
      if (!hidden) save(localStorage, s);
    };
    const collect = (seconds: number) => {
      const gain = away(s, seconds);
      if (gain > 0) {
        setIncome(gain);
        persist();
      }
    };
    if (stored) collect(stored.awaySeconds);
    const start = () => {
      r = startRound(s, Date.now() | 0);
      k = stats(s);
      mode = 'play';
      scene.reset();
      pointer = shortTouch = null;
      hold = 0;
      stepDebt = 0;
      beat = 0;
      summary = 0;
      last = performance.now();
      dirty = true;
      setConfirm(false);
      setIncome(0);
      sync();
    };
    const next = () => {
      if (mode === 'ending') {
        mode = 'shop';
        sync();
        return;
      }
      if (mode !== 'shop') return;
      sound.unlock();
      sound.play({ type: 'next' });
      start();
    };
    const reset = () => {
      clear(localStorage);
      s = createState();
      ending = false;
      start();
      persist();
    };
    actions.current = {
      next,
      reset,
      buy(id) {
        if (mode === 'shop' && buy(s, id)) {
          sound.unlock();
          sound.play({ type: 'buy' });
          persist();
          sync();
        }
      },
      mute() {
        sound.mute(!sound.muted);
        setMuted(sound.muted);
      },
    };
    const frame = (now: number) => {
      if (canvas.current !== el) return;
      raf = requestAnimationFrame(frame);
      if (hidden) return;
      let dt = Math.min(0.5, Math.max(0, (now - last) / 1000));
      last = now;
      if (mode === 'shop' || mode === 'ending') {
        if (dirty) {
          scene.draw(s, r, null, k.radius, 0, true);
          dirty = false;
        }
        return;
      }
      if (mode === 'summary') {
        scene.age(dt);
        scene.draw(s, r, null, k.radius, dt, true);
        summary += dt;
        sync();
        if (summary >= 0.6) {
          mode = ending ? 'ending' : 'shop';
          dirty = true;
          sync();
        }
        return;
      }
      if (hold > 0) {
        const frozen = Math.min(dt, hold);
        hold -= frozen;
        dt -= frozen;
        if (dt <= 0) return;
      }
      // 固定小步处理低帧率下的多次落斧。顿帧结束后继续推进本轮。
      scene.age(dt);
      stepDebt += dt;
      const aim = pointer ?? shortTouch;
      const cursor = aim ? scene.world(aim) : null;
      const step = 1 / 60;
      let changed = false;
      while (stepDebt >= step && !r.over) {
        stepDebt -= step;
        const before = s.finished;
        const events = tick(s, r, step, pointer || shortTouch ? cursor : null);
        shortTouch = null;
        if (events.length) {
          changed = true;
          sound.batch(events);
          hold = scene.events(events, s, r);
          if (r.over) {
            ending = !before && s.finished;
            persist();
            break;
          }
          if (hold) break;
        }
      }
      if (r.started && !r.felled && r.time <= 3 && r.time > 0 && now >= beat) {
        sound.play({ type: 'beat' });
        beat = now + 540;
      }
      scene.draw(s, r, aim, k.radius, dt);
      if (r.over) {
        mode = 'summary';
        pointer = shortTouch = null;
        summary = 0;
        changed = true;
      }
      hud += dt;
      if (changed || (r.started && hud >= 0.05)) sync();
    };
    const move = (ev: PointerEvent) => {
      if (mode !== 'play' || (ev.pointerType === 'touch' && !ev.buttons && ev.type !== 'pointerdown')) return;
      const b = el.getBoundingClientRect();
      pointer = { x: ev.clientX - b.left, y: ev.clientY - b.top };
      // 短触可能在相邻两帧之间完成，保留最近的采样直到规则消费它。
      if (ev.pointerType === 'touch') shortTouch = pointer;
      if (navigator.userActivation?.hasBeenActive) sound.unlock();
      if (ev.type === 'pointerdown') {
        el.setPointerCapture(ev.pointerId);
        sound.unlock();
      }
    };
    const leave = (ev: PointerEvent) => {
      if (ev.type !== 'pointerup' || ev.pointerType !== 'mouse') pointer = null;
    };
    const key = (ev: KeyboardEvent) => {
      if (ev.code === 'Space') {
        ev.preventDefault();
        if (!ev.repeat) next();
      }
      if (ev.key === 'Escape') setConfirm(false);
    };
    const unlock = () => sound.unlock();
    const visibility = () => {
      if (document.hidden) {
        persist();
        hidden = Date.now();
        pointer = shortTouch = null;
        sound.pause();
      } else {
        if (hidden) collect((Date.now() - hidden) / 1000);
        hidden = 0;
        last = performance.now();
        sound.unlock();
        persist();
        sync();
      }
    };
    const resize = () => {
      dirty = true;
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(el);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerdown', move);
    for (const name of ['pointerleave', 'pointerup', 'pointercancel'] as const) el.addEventListener(name, leave);
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', persist);
    sync();
    scene.draw(s, r, null, k.radius, 0, mode === 'shop');
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      persist();
      scene.dispose();
      sound.dispose();
      actions.current = null;
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerdown', move);
      for (const name of ['pointerleave', 'pointerup', 'pointercancel'] as const)
        el.removeEventListener(name, leave);
      window.removeEventListener('keydown', key);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', persist);
    };
  }, []);
  useEffect(() => {
    if (income) {
      const id = setTimeout(() => setIncome(0), 5200);
      return () => clearTimeout(id);
    }
  }, [income]);
  useEffect(() => {
    if (confirm) {
      const id = setTimeout(() => setConfirm(false), 3700);
      return () => clearTimeout(id);
    }
  }, [confirm]);
  const play = view?.mode === 'play',
    combo = view?.combo ?? 0,
    percent = view ? 1 - view.heart : 0;
  const f = view ? 1 - (1 - view.progress) ** 3 : 0;
  return (
    <div className="zg" data-mode={view?.mode}>
      <canvas ref={canvas} className="zg-canvas" data-testid="zg-canvas" aria-label="移动玉斧，扫过桂花" />
      <canvas ref={overlay} className="zg-fx" aria-hidden />
      <div className="zg-score">
        <span>桂 花</span>
        <strong ref={counter} data-testid="zg-petals">
          {count(view?.s.petals ?? 0)}
        </strong>
      </div>
      <span className="zg-timer" data-testid="zg-timer" hidden={!play || view?.felled} ref={timer}>
        {view?.remaining.toFixed(1)} 秒
      </span>
      {view && (
        <>
          {play && (
            <>
              <div className="zg-heart" data-testid="zg-heart">
                <span>
                  {PHASE_NAME[view.month]}　·　桂心　{Math.ceil(view.heart * 100)}%
                </span>
                <i>
                  <b style={{ transform: 'scaleX(' + view.heart + ')' }} />
                </i>
              </div>
              {!view.started && !view.s.rounds && <div className="zg-hint">移动玉斧，扫过桂花</div>}
              {combo > 0 && !view.felled && (
                <div
                  key={combo}
                  className="zg-combo"
                  data-tier={combo >= 60 ? 3 : combo >= 30 ? 2 : combo >= 15 ? 1 : 0}
                >
                  连 {combo}
                </div>
              )}
            </>
          )}
          {view.mode !== 'play' && <div className="zg-shade" />}
          {(view.mode === 'summary' || view.mode === 'shop') && (
            <section className="zg-summary">
              <span>第 {view.s.rounds} 轮</span>
              <b>收成 +{count((view.started ? view.earned : view.s.last) * f)}</b>
              {view.started && <span>最高连击 {Math.round(view.max * f)}</span>}
              {view.earned > 0 || view.started ? (
                <span>{view.felled ? '折桂成功' : '桂心还剩 ' + (100 - Math.floor(percent * f * 100)) + '%'}</span>
              ) : (
                <span>
                  {PHASE_NAME[view.s.phase]} · 最佳 {Math.round(view.s.best * 100)}%
                </span>
              )}
            </section>
          )}
          {view.mode === 'shop' && (
            <Palace s={view.s} next={() => actions.current?.next()} buy={(id) => actions.current?.buy(id)} />
          )}
          {view.mode === 'ending' && (
            <div className="zg-end">
              <h1>折桂</h1>
              <p>历 {view.s.rounds} 轮，折下望月之树</p>
              <button onClick={() => actions.current?.next()}>继续守月</button>
            </div>
          )}
          {income > 0 && <p className="zg-income">玉兔守月　+{count(income)} 桂花</p>}
          <div className="zg-seals">
            <button aria-pressed={muted} onClick={() => actions.current?.mute()}>
              {muted ? '静' : '声'}
            </button>
            <button
              onClick={() => {
                if (confirm) actions.current?.reset();
                else setConfirm(true);
              }}
            >
              {confirm ? '确认重开' : '重开'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
