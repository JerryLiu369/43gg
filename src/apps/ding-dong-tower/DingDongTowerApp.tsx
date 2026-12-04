import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Coins,
  Flame,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DingDongAudio } from './audio.ts';
import { botPick, botStep, createBotMemory, type BotMemory } from './bot.ts';
import {
  DAY_COUNT,
  DAY_EVENTS,
  DIFFICULTY_DEFS,
  DIFFICULTY_ORDER,
  PASSENGER_DEFS,
  PASSENGER_KINDS,
  TUTORIAL_DONE,
  TUTORIAL_STEPS,
  UPGRADE_DEFS,
  clockLabel,
} from './content.ts';
import {
  STEP,
  createRun,
  dispatch,
  dispatchAuto,
  makeCheckpoint,
  mostUrgentFloor,
  pickUpgrade,
  restoreRun,
  skipUpgrade,
  stepRun,
} from './engine.ts';
import { floorFromY } from './render/layout.ts';
import { Renderer } from './render/renderer.ts';
import {
  loadCheckpoint,
  loadMeta,
  saveCheckpoint,
  saveMeta,
  type DingDongMeta,
} from './storage.ts';
import {
  createTutorialProgress,
  tutorialFocusFloor,
  updateTutorial,
  type TutorialProgress,
} from './tutorial.ts';
import type { Checkpoint, DayStats, Difficulty, GameEvent, RunState, UpgradeId } from './types.ts';
import './dingdong.css';

type Screen = 'title' | 'tutorial' | 'run';
type Overlay = 'none' | 'pause' | 'summary' | 'gameover' | 'cleared' | 'help';

interface Session {
  state: RunState;
  screen: Screen;
  overlay: Overlay;
  /** 演示局与自动驾驶不碰存档 */
  scratch: boolean;
  autopilot: boolean;
  difficulty: Difficulty;
  bot: BotMemory | null;
  /** 本局已经弹过通关贺卡 */
  clearedShown: boolean;
  /** 本局已经记过战绩，避免通关后继续经营再停业时重复计数 */
  settled: boolean;
}

interface Banner {
  id: number;
  title: string;
  body: string;
  tone: 'day' | 'event' | 'cleared';
}

interface DragState {
  car: number;
  startY: number;
  moved: boolean;
  pointerId: number;
}

interface EndStats {
  day: number;
  tips: number;
  delivered: number;
  bestCombo: number;
  victory: boolean;
}

function newSeed(): number {
  return (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0;
}

function syncHud(
  hud: Record<string, HTMLElement | null>,
  cache: Record<string, string>,
  s: RunState,
  sess: Session,
): void {
  const text = (key: string, value: string) => {
    if (cache[key] === value) return;
    cache[key] = value;
    const el = hud[key];
    if (el) el.textContent = value;
  };
  const style = (key: string, prop: string, value: string) => {
    const k = `${key}:${prop}`;
    if (cache[k] === value) return;
    cache[k] = value;
    hud[key]?.style.setProperty(prop, value);
  };
  text('tips', String(s.tips));
  text('hearts', '♥'.repeat(Math.max(0, s.hearts)) + '♡'.repeat(Math.max(0, s.maxHearts - s.hearts)));
  text('comboText', s.combo > 1 ? `×${s.combo}` : '×2');
  style('combo', 'opacity', s.combo > 1 ? '1' : '0');
  text('day', s.tutorial ? '带教' : `第 ${s.day} 天`);
  text('clock', s.tutorial ? '不走时钟' : clockLabel(s.clock, s.dayLen));
  const progress = s.tutorial ? 0 : Math.min(1, s.clock / Math.max(1, s.dayLen));
  style('progress', 'width', `${Math.round(progress * 100)}%`);
  for (const car of s.cars) {
    text(`carLoad${car.id}`, `${car.load}/${s.capacity}`);
    style(`carFill${car.id}`, 'width', `${Math.round((car.load / Math.max(1, s.capacity)) * 100)}%`);
  }
  style('hudRoot', 'visibility', sess.screen === 'title' ? 'hidden' : 'visible');
}

const Modal: React.FC<{
  open: boolean;
  label: string;
  className?: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ open, label, className, onClose, children }) => {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={`ddt-dialog ${className ?? ''}`}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {children}
    </dialog>
  );
};

const DingDongTowerApp: React.FC = () => {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const hud = useRef<Record<string, HTMLElement | null>>({});
  const hudCache = useRef<Record<string, string>>({});
  const audioRef = useRef<DingDongAudio | null>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const tutorialRef = useRef<TutorialProgress>(createTutorialProgress());
  const tutorialStepRef = useRef(0);
  const carCountRef = useRef(2);
  const dragRef = useRef<DragState | null>(null);
  const pickRef = useRef({ selected: -1, dragCar: -1, dragFloor: -1, hover: -1 });
  const accRef = useRef(0);
  const bannerId = useRef(0);

  const [meta, setMeta] = useState<DingDongMeta>(() => loadMeta());
  const metaRef = useRef(meta);
  const [checkpoint, setCheckpoint] = useState<Checkpoint | null>(() => loadCheckpoint());
  const [screen, setScreen] = useState<Screen>('title');
  const [overlay, setOverlay] = useState<Overlay>('none');
  const [under, setUnder] = useState<Overlay>('none');
  const [difficulty, setDifficulty] = useState<Difficulty>(meta.preferredDifficulty);
  const [muted, setMuted] = useState(meta.muted);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [offers, setOffers] = useState<UpgradeId[]>([]);
  const [dayStats, setDayStats] = useState<DayStats | null>(null);
  const [endStats, setEndStats] = useState<EndStats | null>(null);
  const [tutorialStep, setTutorialStep] = useState(0);
  const [carCount, setCarCount] = useState(2);
  const [touch, setTouch] = useState(false);

  const hudRef = (key: string) => (el: HTMLElement | null) => {
    hud.current[key] = el;
  };

  const updateMeta = useCallback((patch: Partial<DingDongMeta>) => {
    const next = { ...metaRef.current, ...patch };
    metaRef.current = next;
    saveMeta(next);
    setMeta(next);
  }, []);

  const storeCheckpoint = useCallback((cp: Checkpoint | null) => {
    saveCheckpoint(cp);
    setCheckpoint(cp);
  }, []);

  const showOverlay = useCallback((next: Overlay) => {
    const sess = sessionRef.current;
    if (sess) sess.overlay = next;
    dragRef.current = null;
    pickRef.current.dragCar = -1;
    pickRef.current.dragFloor = -1;
    setOverlay(next);
  }, []);

  const showBanner = useCallback((title: string, body: string, tone: Banner['tone']) => {
    bannerId.current += 1;
    setBanner({ id: bannerId.current, title, body, tone });
  }, []);

  const bootSession = useCallback((next: Session) => {
    sessionRef.current = next;
    accRef.current = 0;
    dragRef.current = null;
    pickRef.current = { selected: -1, dragCar: -1, dragFloor: -1, hover: -1 };
    carCountRef.current = next.state.cars.length;
    setCarCount(next.state.cars.length);
    rendererRef.current?.reset();
    setScreen(next.screen);
    setOverlay('none');
    setUnder('none');
    setOffers([]);
    setDayStats(null);
    setEndStats(null);
    setBanner(null);
  }, []);

  const startDemo = useCallback(() => {
    audioRef.current?.stopMusic();
    bootSession({
      state: createRun('standard', newSeed()),
      screen: 'title',
      overlay: 'none',
      scratch: true,
      autopilot: true,
      difficulty: 'standard',
      bot: createBotMemory('ace', newSeed()),
      clearedShown: true,
      settled: true,
    });
  }, [bootSession]);

  const startRun = useCallback(
    (level: Difficulty, resume: Checkpoint | null, autopilot = false) => {
      audioRef.current?.unlock();
      audioRef.current?.startMusic();
      const state = resume ? restoreRun(resume) : createRun(level, newSeed());
      bootSession({
        state,
        screen: 'run',
        overlay: 'none',
        scratch: autopilot,
        autopilot,
        difficulty: level,
        bot: autopilot ? createBotMemory('ace', newSeed()) : null,
        clearedShown: state.cleared,
        settled: false,
      });
      if (!autopilot) storeCheckpoint(makeCheckpoint(state));
      showBanner(`第 ${state.day} 天`, resume ? '接着营业' : '开门营业', 'day');
    },
    [bootSession, showBanner, storeCheckpoint],
  );

  const startTutorial = useCallback(() => {
    audioRef.current?.unlock();
    audioRef.current?.startMusic();
    tutorialRef.current = createTutorialProgress();
    tutorialStepRef.current = 0;
    setTutorialStep(0);
    bootSession({
      state: createRun('standard', newSeed(), true),
      screen: 'tutorial',
      overlay: 'none',
      scratch: false,
      autopilot: false,
      difficulty: 'standard',
      bot: null,
      clearedShown: true,
      settled: true,
    });
  }, [bootSession]);

  const finalizeRun = useCallback(
    (s: RunState, victory: boolean, sess: Session) => {
      if (sess.scratch || sess.settled) return;
      sess.settled = true;
      const m = metaRef.current;
      updateMeta({
        runs: m.runs + 1,
        victories: m.victories + (victory ? 1 : 0),
        bestTips: Math.max(m.bestTips, s.tips),
        bestDay: Math.max(m.bestDay, victory ? DAY_COUNT : s.day),
        bestCombo: Math.max(m.bestCombo, s.bestCombo),
        totalDelivered: m.totalDelivered + s.totals.delivered,
      });
      storeCheckpoint(null);
    },
    [storeCheckpoint, updateMeta],
  );

  const handleEvents = useCallback(
    (events: ReadonlyArray<GameEvent>, s: RunState, sess: Session) => {
      if (events.length === 0) return;
      rendererRef.current?.handleEvents(events, s);
      // 标题页的演示局只出画面，不出声
      if (sess.screen !== 'title') audioRef.current?.play(events);
      for (const e of events) {
        if (e.type === 'banner') {
          if (e.kind === 'day') showBanner(`第 ${e.day} 天`, '开门营业', 'day');
          else if (e.kind === 'event') {
            const def = DAY_EVENTS.find((d) => d.id === e.eventId);
            if (def) showBanner(def.name, def.blurb, 'event');
          } else {
            showBanner('撑过了一整周', '这栋楼被你管得服服帖帖', 'cleared');
          }
        } else if (e.type === 'dayEnd' && sess.screen === 'run') {
          setDayStats({ ...s.dayStats });
          setOffers([...s.offers]);
          showOverlay('summary');
        } else if (e.type === 'gameover' && sess.screen === 'run') {
          setEndStats({
            day: s.day,
            tips: s.tips,
            delivered: s.totals.delivered,
            bestCombo: s.bestCombo,
            victory: s.cleared,
          });
          finalizeRun(s, s.cleared, sess);
          showOverlay('gameover');
        }
      }
      if (s.cleared && sess.screen === 'run' && !sess.clearedShown) {
        sess.clearedShown = true;
        showOverlay('cleared');
      }
    },
    [finalizeRun, showBanner, showOverlay],
  );

  /* ---------- 挂载：画布、音频与帧循环 ---------- */

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const renderer = new Renderer(stage);
    rendererRef.current = renderer;
    const audio = new DingDongAudio();
    audio.setMuted(metaRef.current.muted);
    audioRef.current = audio;
    setTouch(window.matchMedia?.('(pointer: coarse)').matches ?? false);

    const params = new URLSearchParams(window.location.search);
    if (params.get('autoplay') === '1') startRun('standard', null, true);
    else if (params.get('autostart') === '1') startRun('standard', null, false);
    else startDemo();

    let raf = 0;
    let last = performance.now();
    let time = 0;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const real = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      time += real;
      renderer.govern(real);
      renderer.update(real);

      const sess = sessionRef.current;
      if (sess) {
        const s = sess.state;
        const live = sess.overlay === 'none' && (s.phase === 'day' || s.phase === 'tutorial');
        if (live) {
          accRef.current += real;
          let steps = 0;
          while (accRef.current >= STEP && steps < 8) {
            if (sess.bot) botStep(s, sess.bot);
            if (sess.screen === 'tutorial') updateTutorial(s, tutorialRef.current);
            stepRun(s, STEP);
            accRef.current -= STEP;
            steps += 1;
            if (s.events.length > 0) {
              handleEvents(s.events.splice(0, s.events.length), s, sess);
              if (sess.overlay !== 'none') break;
            }
            if (s.phase !== 'day' && s.phase !== 'tutorial') break;
          }
          if (steps >= 8) accRef.current = 0;
          if (sess.screen === 'tutorial' && tutorialRef.current.step !== tutorialStepRef.current) {
            tutorialStepRef.current = tutorialRef.current.step;
            setTutorialStep(tutorialRef.current.step);
            if (tutorialRef.current.step >= TUTORIAL_DONE && !metaRef.current.tutorialCompleted) {
              updateMeta({ tutorialCompleted: true });
            }
          }
        } else if (sess.screen === 'title' && s.phase === 'summary') {
          const id = botPick(s);
          if (id) pickUpgrade(s, id);
          else skipUpgrade(s);
        } else if (sess.screen === 'title' && s.phase === 'gameover') {
          startDemo();
        }

        if (s.cars.length !== carCountRef.current) {
          carCountRef.current = s.cars.length;
          setCarCount(s.cars.length);
        }
        if (sess.screen === 'run') audio.setMood(s.clock / Math.max(1, s.dayLen));
        else if (sess.screen === 'title') audio.setMood(0.2);
        else audio.setMood(0.1);

        syncHud(hud.current, hudCache.current, s, sess);
        renderer.draw(s, {
          time,
          selectedCar: pickRef.current.selected,
          dragCar: pickRef.current.dragCar,
          dragFloor: pickRef.current.dragFloor,
          hoverFloor: pickRef.current.hover,
          focusFloor: sess.screen === 'tutorial' ? tutorialFocusFloor(tutorialRef.current) : -1,
          reserveBottom: sess.screen === 'tutorial' && renderer.L.portrait ? 140 : 0,
        });
      }
      audio.tick();
    };
    raf = requestAnimationFrame(frame);

    const onResize = () => {
      const s = sessionRef.current?.state;
      renderer.resize(s?.floors ?? 6, s?.cars.length ?? 2);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(stage);
    const onVisibility = () => {
      if (document.hidden) audio.suspend();
      else audio.resume();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.dispose();
      audio.dispose();
      rendererRef.current = null;
      audioRef.current = null;
      sessionRef.current = null;
    };
    // 只挂载一次：会话全部走 ref，避免重建画布与音频
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- 输入 ---------- */

  const canvasPoint = (e: React.PointerEvent<HTMLDivElement>): { x: number; y: number } => {
    const rect = stageRef.current?.getBoundingClientRect();
    return { x: e.clientX - (rect?.left ?? 0), y: e.clientY - (rect?.top ?? 0) };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const sess = sessionRef.current;
    const renderer = rendererRef.current;
    if (!sess || !renderer || sess.overlay !== 'none' || sess.screen === 'title' || sess.autopilot) return;
    audioRef.current?.unlock();
    const { x, y } = canvasPoint(e);
    const car = renderer.carAt(x, y, sess.state);
    if (car >= 0) {
      pickRef.current.selected = car;
      dragRef.current = { car, startY: y, moved: false, pointerId: e.pointerId };
      pickRef.current.dragCar = car;
      pickRef.current.dragFloor = floorFromY(renderer.L, y);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    const floor = renderer.floorAt(x, y);
    if (floor >= 0) {
      const picked = dispatchAuto(sess.state, floor);
      if (picked >= 0) pickRef.current.selected = picked;
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const renderer = rendererRef.current;
    const sess = sessionRef.current;
    if (!renderer || !sess) return;
    const { x, y } = canvasPoint(e);
    const drag = dragRef.current;
    if (drag) {
      if (Math.abs(y - drag.startY) > 6) drag.moved = true;
      pickRef.current.dragFloor = floorFromY(renderer.L, y);
      return;
    }
    pickRef.current.hover = e.pointerType === 'mouse' ? renderer.floorAt(x, y) : -1;
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const sess = sessionRef.current;
    const renderer = rendererRef.current;
    const drag = dragRef.current;
    dragRef.current = null;
    pickRef.current.dragCar = -1;
    pickRef.current.dragFloor = -1;
    if (!drag || !sess || !renderer) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (!drag.moved) return;
    const { y } = canvasPoint(e);
    dispatch(sess.state, drag.car, floorFromY(renderer.L, y));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const sess = sessionRef.current;
      if (!sess || sess.screen === 'title') return;
      const s = sess.state;
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        if (sess.overlay === 'none' && (s.phase === 'day' || s.phase === 'tutorial')) showOverlay('pause');
        else if (sess.overlay === 'pause') showOverlay('none');
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        setMuted((prev) => {
          const next = !prev;
          audioRef.current?.setMuted(next);
          updateMeta({ muted: next });
          return next;
        });
        return;
      }
      if (sess.overlay !== 'none' || sess.autopilot) return;
      if (e.key >= '1' && e.key <= '4') {
        const idx = Number(e.key) - 1;
        if (idx < s.cars.length) pickRef.current.selected = idx;
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        pickRef.current.selected = (pickRef.current.selected + 1) % s.cars.length;
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'w' || e.key === 's') {
        e.preventDefault();
        if (pickRef.current.selected < 0) pickRef.current.selected = 0;
        const car = s.cars[pickRef.current.selected];
        if (!car) return;
        const from = car.target >= 0 ? car.target : Math.round(car.y);
        dispatch(s, car.id, from + (e.key === 'ArrowUp' || e.key === 'w' ? 1 : -1));
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const floor = mostUrgentFloor(s);
        if (floor < 0) return;
        const picked = dispatchAuto(s, floor);
        if (picked >= 0) pickRef.current.selected = picked;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showOverlay, updateMeta]);

  /* ---------- 动作 ---------- */

  const toggleMute = () => {
    audioRef.current?.unlock();
    const next = !muted;
    setMuted(next);
    audioRef.current?.setMuted(next);
    updateMeta({ muted: next });
  };

  const chooseUpgrade = (id: UpgradeId) => {
    const sess = sessionRef.current;
    if (!sess || !pickUpgrade(sess.state, id)) return;
    if (!sess.scratch) storeCheckpoint(makeCheckpoint(sess.state));
    showOverlay('none');
    setOffers([]);
  };

  const skipPick = () => {
    const sess = sessionRef.current;
    if (!sess || !skipUpgrade(sess.state)) return;
    if (!sess.scratch) storeCheckpoint(makeCheckpoint(sess.state));
    showOverlay('none');
    setOffers([]);
  };

  const closeHelp = () => showOverlay(under === 'help' ? 'none' : under);

  const openHelp = () => {
    setUnder(overlay === 'help' ? 'none' : overlay);
    showOverlay('help');
  };

  const tutorialDone = tutorialStep >= TUTORIAL_DONE;
  const activeDay = sessionRef.current?.state.day ?? 1;

  return (
    <div className="ddt-root" ref={rootRef}>
      <div
        className="ddt-stage"
        ref={stageRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => {
          pickRef.current.hover = -1;
        }}
      />

      <div className="ddt-hud" ref={hudRef('hudRoot')}>
        <div className="ddt-hud-left">
          <div className="ddt-chip ddt-chip-tips">
            <Coins className="ddt-icon" />
            <span ref={hudRef('tips')}>0</span>
          </div>
          <div className="ddt-chip ddt-chip-hearts" aria-label="信誉">
            <span ref={hudRef('hearts')}>♥♥♥♥♥</span>
          </div>
          <div className="ddt-chip ddt-chip-combo" ref={hudRef('combo')}>
            <Flame className="ddt-icon" />
            <span ref={hudRef('comboText')}>×2</span>
          </div>
        </div>

        <div className="ddt-hud-mid">
          <div className="ddt-clock">
            <span ref={hudRef('day')}>第 1 天</span>
            <span className="ddt-dot">·</span>
            <span ref={hudRef('clock')}>08:00</span>
          </div>
          <div className="ddt-progress">
            <div className="ddt-progress-fill" ref={hudRef('progress')} />
          </div>
        </div>

        <div className="ddt-hud-right">
          <button type="button" className="ddt-btn-icon" onClick={openHelp} aria-label="玩法速查">
            <HelpCircle className="ddt-icon" />
          </button>
          <button
            type="button"
            className="ddt-btn-icon"
            onClick={toggleMute}
            aria-label={muted ? '打开声音' : '静音'}
          >
            {muted ? <VolumeX className="ddt-icon" /> : <Volume2 className="ddt-icon" />}
          </button>
          <button
            type="button"
            className="ddt-btn-icon"
            onClick={() => showOverlay(overlay === 'pause' ? 'none' : 'pause')}
            aria-label={overlay === 'pause' ? '继续' : '暂停'}
          >
            {overlay === 'pause' ? <Play className="ddt-icon" /> : <Pause className="ddt-icon" />}
          </button>
        </div>
      </div>

      {banner && screen !== 'title' && (
        <div key={banner.id} className={`ddt-banner ddt-banner-${banner.tone}`} role="status">
          <strong>{banner.title}</strong>
          <span>{banner.body}</span>
        </div>
      )}

      {screen !== 'title' && (
        <div className="ddt-cars">
          {Array.from({ length: carCount }, (_, i) => (
            <button
              key={i}
              type="button"
              className="ddt-car-chip"
              onClick={() => {
                pickRef.current.selected = i;
              }}
              aria-label={`选择 ${i + 1} 号电梯`}
            >
              <span className="ddt-car-num">{i + 1}</span>
              <span className="ddt-car-fill" ref={hudRef(`carFill${i}`)} />
              <span className="ddt-car-load" ref={hudRef(`carLoad${i}`)}>
                0/4
              </span>
            </button>
          ))}
          <span className="ddt-cars-hint">
            {touch ? '拖电梯，或点楼层' : '拖电梯 · 点楼层 · 1–4 选梯 · ↑↓ 派梯 · 回车救急'}
          </span>
        </div>
      )}

      {screen === 'tutorial' && (
        <div className="ddt-tutorial">
          <div className="ddt-tutorial-head">
            <span className="ddt-step-badge">
              {tutorialDone ? '带教完成' : `带教 ${tutorialStep + 1} / ${TUTORIAL_STEPS.length}`}
            </span>
            <div className="ddt-step-dots">
              {TUTORIAL_STEPS.map((_, i) => (
                <span key={i} className={i < tutorialStep ? 'on' : i === tutorialStep ? 'now' : ''} />
              ))}
            </div>
            {!tutorialDone && (
              <button
                type="button"
                className="ddt-link"
                onClick={() => startRun(difficulty, null)}
              >
                跳过带教
              </button>
            )}
          </div>
          {tutorialDone ? (
            <>
              <h3>可以正式开门了</h3>
              <p>你已经会派梯、会看耐心、认得四种客人。真正的客流马上就来。</p>
              <div className="ddt-row">
                <button
                  type="button"
                  className="ddt-btn ddt-btn-primary"
                  onClick={() => startRun(difficulty, null)}
                >
                  开始营业
                </button>
                <button type="button" className="ddt-btn" onClick={startDemo}>
                  回标题
                </button>
              </div>
            </>
          ) : (
            <>
              <h3>{TUTORIAL_STEPS[tutorialStep].title}</h3>
              <p>{TUTORIAL_STEPS[tutorialStep].body}</p>
              <p className="ddt-hint">{TUTORIAL_STEPS[tutorialStep].hint}</p>
            </>
          )}
        </div>
      )}

      {screen === 'title' && (
        <div className="ddt-title">
          <div className="ddt-title-card">
            <p className="ddt-kicker">电梯调度肉鸽</p>
            <h1>叮咚大厦</h1>
            <p className="ddt-lede">
              一栋楼、几部电梯、七天营业。谁等急了，就先派哪部梯。撑过一周算通关，之后是无尽营业。
            </p>

            <div className="ddt-diff" role="radiogroup" aria-label="营业难度">
              {DIFFICULTY_ORDER.map((id) => {
                const def = DIFFICULTY_DEFS[id];
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={difficulty === id}
                    className={`ddt-diff-card ${difficulty === id ? 'on' : ''}`}
                    onClick={() => {
                      setDifficulty(id);
                      updateMeta({ preferredDifficulty: id });
                    }}
                  >
                    <strong>{def.name}</strong>
                    <span>{def.blurb}</span>
                    <em>
                      {def.cars} 部电梯起 · {def.hearts} 颗信誉心
                    </em>
                  </button>
                );
              })}
            </div>

            <div className="ddt-row ddt-row-wrap">
              <button
                type="button"
                className="ddt-btn ddt-btn-primary"
                onClick={() => startRun(difficulty, null)}
              >
                <Sparkles className="ddt-icon" />
                开始营业
              </button>
              {checkpoint && (
                <button
                  type="button"
                  className="ddt-btn"
                  onClick={() => startRun(checkpoint.difficulty, checkpoint)}
                >
                  继续第 {checkpoint.day} 天
                </button>
              )}
              <button type="button" className="ddt-btn" onClick={startTutorial}>
                新手带教
              </button>
              <button type="button" className="ddt-btn" onClick={openHelp}>
                玩法速查
              </button>
            </div>

            <p className="ddt-records">
              {meta.runs > 0
                ? `最高小费 ${meta.bestTips} · 最远第 ${meta.bestDay} 天 · 累计送达 ${meta.totalDelivered} 人`
                : '第一次开门？先走一遍四步带教，两分钟上手。'}
            </p>
          </div>
        </div>
      )}

      <Modal open={overlay === 'pause'} label="暂停" onClose={() => showOverlay('none')}>
        <h2>暂停营业</h2>
        <p className="ddt-sub">电梯停在半空，客人也不会多等一秒。</p>
        <div className="ddt-col">
          <button type="button" className="ddt-btn ddt-btn-primary" onClick={() => showOverlay('none')}>
            继续营业
          </button>
          <button type="button" className="ddt-btn" onClick={toggleMute}>
            {muted ? '打开声音' : '静音'}
          </button>
          <button type="button" className="ddt-btn" onClick={() => startRun(difficulty, null)}>
            <RotateCcw className="ddt-icon" />
            重新开张
          </button>
          <button type="button" className="ddt-btn" onClick={startDemo}>
            回标题
          </button>
        </div>
      </Modal>

      <Modal
        open={overlay === 'summary'}
        label="今日结算"
        className="ddt-dialog-wide"
        onClose={() => undefined}
      >
        <h2>第 {activeDay} 天收工</h2>
        {dayStats && (
          <div className="ddt-stats">
            <div>
              <span>送达</span>
              <strong>{dayStats.delivered}</strong>
            </div>
            <div>
              <span>气走</span>
              <strong>{dayStats.stormed}</strong>
            </div>
            <div>
              <span>小费</span>
              <strong>{dayStats.tips}</strong>
            </div>
            <div>
              <span>最高连击</span>
              <strong>×{dayStats.bestCombo}</strong>
            </div>
          </div>
        )}
        {dayStats && dayStats.stormed === 0 && dayStats.delivered > 0 && (
          <p className="ddt-perfect">完美一天：没人气走，奖金已入账，信誉补回一颗。</p>
        )}
        <h3>挑一项升级，明天照常开门</h3>
        <div className="ddt-offers">
          {offers.map((id) => (
            <button key={id} type="button" className="ddt-offer" onClick={() => chooseUpgrade(id)}>
              <strong>{UPGRADE_DEFS[id].name}</strong>
              <span>{UPGRADE_DEFS[id].desc}</span>
            </button>
          ))}
        </div>
        <button type="button" className="ddt-btn ddt-btn-ghost" onClick={skipPick}>
          什么都不加，直接开门
        </button>
      </Modal>

      <Modal open={overlay === 'cleared'} label="通关" onClose={() => showOverlay('none')}>
        <h2>
          <Trophy className="ddt-icon" /> 撑过了一整周
        </h2>
        <p className="ddt-sub">第七天收工，信誉还在。接下来的日子没有终点，客流只会更凶。</p>
        <div className="ddt-col">
          <button type="button" className="ddt-btn ddt-btn-primary" onClick={() => showOverlay('none')}>
            接着营业（无尽）
          </button>
          <button
            type="button"
            className="ddt-btn"
            onClick={() => {
              const sess = sessionRef.current;
              if (sess) finalizeRun(sess.state, true, sess);
              startDemo();
            }}
          >
            收工结算，回标题
          </button>
        </div>
      </Modal>

      <Modal open={overlay === 'gameover'} label="停业" onClose={() => undefined}>
        <h2>{endStats?.victory ? '通关后停业' : '信誉归零，停业'}</h2>
        {endStats && (
          <div className="ddt-stats">
            <div>
              <span>撑到</span>
              <strong>第 {endStats.day} 天</strong>
            </div>
            <div>
              <span>小费</span>
              <strong>{endStats.tips}</strong>
            </div>
            <div>
              <span>送达</span>
              <strong>{endStats.delivered}</strong>
            </div>
            <div>
              <span>最高连击</span>
              <strong>×{endStats.bestCombo}</strong>
            </div>
          </div>
        )}
        <div className="ddt-col">
          <button type="button" className="ddt-btn ddt-btn-primary" onClick={() => startRun(difficulty, null)}>
            再开一局
          </button>
          <button type="button" className="ddt-btn" onClick={startDemo}>
            回标题
          </button>
        </div>
      </Modal>

      <Modal open={overlay === 'help'} label="玩法速查" className="ddt-dialog-wide" onClose={closeHelp}>
        <h2>玩法速查</h2>
        <div className="ddt-help">
          <section>
            <h3>怎么派梯</h3>
            <ul>
              <li>按住电梯上下拖，拖到有人的楼层松手。</li>
              <li>或者直接点楼层：离得最近、载得下的那部电梯会自己去。</li>
              <li>键盘：1–4 选电梯，↑↓ 上下派一层，回车派去接最着急的客人。</li>
              <li>客人上了车就不用管，电梯会自己把他们送到。</li>
            </ul>
          </section>
          <section>
            <h3>四种客人</h3>
            <ul>
              {PASSENGER_KINDS.map((k) => (
                <li key={k}>
                  <strong>{PASSENGER_DEFS[k].name}</strong>：{PASSENGER_DEFS[k].blurb}
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h3>钱和信誉</h3>
            <ul>
              <li>送得越快小费越多；连续送达有连击加成，同乘一梯的人越多红包越厚。</li>
              <li>头顶的圈是耐心，圈空了客人气走，扣信誉心；归零就停业。</li>
              <li>一整天没人气走：额外奖金，还补回一颗信誉心。</li>
              <li>每天收工挑一项升级；撑过第七天算通关，之后是无尽营业。</li>
            </ul>
          </section>
        </div>
        <button type="button" className="ddt-btn ddt-btn-primary" onClick={closeHelp}>
          知道了
        </button>
      </Modal>
    </div>
  );
};

export default DingDongTowerApp;
