import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Drum, GraduationCap, Pause, Play, RotateCcw, Sparkles, Swords, Volume2, VolumeX } from 'lucide-react';
import { JiJiFengAudio } from './audio.ts';
import { botActions, botWantsBurst, createBotMemory } from './bot.ts';
import { ACTS, BOON_DEFS, BOSS_NAMES, DIFFICULTY_DEFS, DIFFICULTY_ORDER, LANE_KEYS, LANE_NAMES, TUTORIAL_STEPS, boardName } from './content.ts';
import { STEP, chooseBoon, createRun, makeCheckpoint, pressLane, releaseLane, restoreRun, startAct, stepSong, triggerBurst } from './engine.ts';
import { InputHub, KEY_LANES } from './input.ts';
import { padRect } from './render/lanes.ts';
import { Renderer } from './render/renderer.ts';
import {
  TUTORIAL_DONE,
  createDemoRun,
  createTutorialProgress,
  enterTutorialStep,
  keepDemoAlive,
  tutorialDemoActions,
  tutorialDemoBurst,
  updateTutorial,
} from './session.ts';
import { loadCheckpoint, loadMeta, saveCheckpoint, saveMeta, type JiJiFengMeta } from './storage.ts';
import type { BoonId, Checkpoint, Difficulty, GameEvent, Lane, RunState } from './types.ts';
import './jijifeng.css';

type Screen = 'title' | 'tutorial' | 'run';
type Overlay = 'none' | 'pause' | 'handbook' | 'boon' | 'victory' | 'defeat';

interface RunSummary {
  victory: boolean;
  score: number;
  bestCombo: number;
  perfects: number;
  goods: number;
  misses: number;
  parries: number;
  time: number;
  act: number;
  rank: string;
  record: boolean;
}

interface Session {
  state: RunState;
  screen: Screen;
  overlay: Overlay;
  /** 手册关闭后要回到的浮层 */
  under: Overlay;
  /** 自动化参数或自动驾驶开的局不碰存档 */
  scratch: boolean;
  autopilot: boolean;
  difficulty: Difficulty;
}

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function newSeed(): number {
  return (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0;
}

function rankOf(victory: boolean, perfects: number, goods: number, misses: number): string {
  if (!victory) return '冷场';
  const total = perfects + goods + misses;
  const acc = total > 0 ? (perfects + goods) / total : 0;
  if (acc >= 0.95) return '满堂彩';
  if (acc >= 0.85) return '喝彩';
  return '平平';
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
      className={`jjf-dialog ${className ?? ''}`}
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

const JiJiFengApp: React.FC = () => {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const hud = useRef<Record<string, HTMLElement | null>>({});
  const audioRef = useRef<JiJiFengAudio | null>(null);
  const inputRef = useRef(new InputHub());
  const sessionRef = useRef<Session | null>(null);
  const tutorialRef = useRef(createTutorialProgress());
  const rendererRef = useRef<Renderer | null>(null);
  const clockRef = useRef({ base: 0, start: performance.now() });

  const [meta, setMeta] = useState<JiJiFengMeta>(() => loadMeta());
  const metaRef = useRef(meta);
  const [checkpoint, setCheckpoint] = useState<Checkpoint | null>(() => loadCheckpoint());
  const [screen, setScreen] = useState<Screen>('title');
  const [overlay, setOverlay] = useState<Overlay>('none');
  const [difficulty, setDifficulty] = useState<Difficulty>(meta.preferredDifficulty);
  const [bannerAct, setBannerAct] = useState<number | null>(null);
  const [offers, setOffers] = useState<BoonId[]>([]);
  const [boons, setBoons] = useState<Partial<Record<BoonId, number>>>({});
  const [tutorialStep, setTutorialStep] = useState(0);
  const [demoing, setDemoing] = useState(false);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [touch, setTouch] = useState(false);
  const touchRef = useRef(false);

  const hudRef = (key: string) => (el: HTMLElement | null) => {
    hud.current[key] = el;
  };

  const updateMeta = useCallback((patch: Partial<JiJiFengMeta>) => {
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
    if (next !== 'none') inputRef.current.clear();
    setOverlay(next);
  }, []);

  const showScreen = useCallback((next: Screen) => {
    const sess = sessionRef.current;
    if (sess) sess.screen = next;
    setScreen(next);
  }, []);

  const mount = useCallback(
    (state: RunState, next: Screen, opts: { scratch?: boolean; autopilot?: boolean } = {}) => {
      const sess = sessionRef.current;
      if (!sess) return;
      sess.state = state;
      sess.scratch = opts.scratch ?? false;
      sess.autopilot = opts.autopilot ?? false;
      clockRef.current = { base: state.time, start: performance.now() };
      inputRef.current.clear();
      rendererRef.current?.reset();
      setBannerAct(null);
      setSummary(null);
      setBoons({ ...state.boons });
      showScreen(next);
      showOverlay('none');
      rootRef.current?.focus({ preventScroll: true });
    },
    [showOverlay, showScreen],
  );

  const startRun = useCallback(
    (diffId: Difficulty) => {
      audioRef.current?.unlock();
      storeCheckpoint(null);
      updateMeta({ preferredDifficulty: diffId, runs: metaRef.current.runs + 1 });
      mount(createRun(diffId, newSeed()), 'run');
    },
    [mount, storeCheckpoint, updateMeta],
  );

  const startTutorial = useCallback(() => {
    audioRef.current?.unlock();
    tutorialRef.current = createTutorialProgress();
    setTutorialStep(0);
    setDemoing(false);
    const diffId = sessionRef.current?.difficulty ?? 'standard';
    mount(createRun(diffId, newSeed(), true), 'tutorial');
  }, [mount]);

  const resumeRun = useCallback(() => {
    const cp = loadCheckpoint();
    if (!cp) return;
    audioRef.current?.unlock();
    setDifficulty(cp.difficulty);
    if (sessionRef.current) sessionRef.current.difficulty = cp.difficulty;
    mount(restoreRun(cp), 'run');
  }, [mount]);

  const toTitle = useCallback(() => {
    mount(createDemoRun(newSeed()), 'title', { scratch: true, autopilot: true });
  }, [mount]);

  const begin = useCallback(() => {
    if (!metaRef.current.tutorialCompleted) startTutorial();
    else startRun(sessionRef.current?.difficulty ?? 'standard');
  }, [startRun, startTutorial]);

  const finishTutorial = useCallback(() => {
    updateMeta({ tutorialCompleted: true });
    startRun(sessionRef.current?.difficulty ?? 'standard');
  }, [startRun, updateMeta]);

  const pickBoon = useCallback(
    (id: BoonId) => {
      const sess = sessionRef.current;
      if (!sess || !chooseBoon(sess.state, id)) return;
      setBoons({ ...sess.state.boons });
      clockRef.current = { base: sess.state.time, start: performance.now() };
      showOverlay('none');
      rootRef.current?.focus({ preventScroll: true });
    },
    [showOverlay],
  );

  const togglePause = useCallback(() => {
    const sess = sessionRef.current;
    if (!sess || sess.screen === 'title') return;
    if (sess.overlay === 'none') showOverlay('pause');
    else if (sess.overlay === 'pause') {
      showOverlay('none');
      audioRef.current?.resume();
      clockRef.current = { base: sess.state.time, start: performance.now() };
      rootRef.current?.focus({ preventScroll: true });
    }
  }, [showOverlay]);

  const openHandbook = useCallback(() => {
    const sess = sessionRef.current;
    if (!sess) return;
    sess.under = sess.overlay;
    showOverlay('handbook');
  }, [showOverlay]);

  const closeHandbook = useCallback(() => {
    const sess = sessionRef.current;
    const under = sess?.under ?? 'none';
    showOverlay(under);
    if (under === 'none' && sess) clockRef.current = { base: sess.state.time, start: performance.now() };
  }, [showOverlay]);

  const toggleMute = useCallback(() => {
    const muted = !metaRef.current.muted;
    audioRef.current?.unlock();
    audioRef.current?.setMuted(muted);
    updateMeta({ muted });
  }, [updateMeta]);

  const chooseDifficulty = useCallback(
    (id: Difficulty) => {
      setDifficulty(id);
      if (sessionRef.current) sessionRef.current.difficulty = id;
      updateMeta({ preferredDifficulty: id });
    },
    [updateMeta],
  );

  const nudgeOffset = useCallback(
    (delta: number) => {
      updateMeta({ offsetMs: Math.max(-150, Math.min(250, metaRef.current.offsetMs + delta)) });
    },
    [updateMeta],
  );

  const toggleDemo = useCallback(() => {
    const t = tutorialRef.current;
    t.demo = !t.demo;
    t.demoT = 0;
    setDemoing(t.demo);
    inputRef.current.clear();
  }, []);

  const wantBurst = useCallback(() => {
    audioRef.current?.unlock();
    inputRef.current.wantBurst();
    rootRef.current?.focus({ preventScroll: true });
  }, []);

  // 引擎与渲染的唯一循环：整个组件生命周期只挂一次
  useEffect(() => {
    const stage = stageRef.current!;
    const root = rootRef.current!;
    const renderer = new Renderer(stage);
    rendererRef.current = renderer;
    const audio = new JiJiFengAudio();
    audio.setMuted(metaRef.current.muted);
    audioRef.current = audio;
    const input = inputRef.current;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) renderer.fx.shakeScale = 0.25;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches || stage.clientWidth < 700;
    touchRef.current = coarse;
    setTouch(coarse);

    const syncPads = () => {
      const L = renderer.L;
      for (let i = 0; i < 4; i += 1) {
        const r = padRect(L, i);
        root.style.setProperty(`--pad-x-${i}`, `${r.x}px`);
        root.style.setProperty('--pad-y', `${r.y}px`);
        root.style.setProperty('--pad-w', `${r.w}px`);
        root.style.setProperty('--pad-h', `${r.h}px`);
      }
    };
    syncPads();

    const sess: Session = {
      state: createDemoRun(newSeed()),
      screen: 'title',
      overlay: 'none',
      under: 'none',
      scratch: true,
      autopilot: true,
      difficulty: metaRef.current.preferredDifficulty,
    };
    sessionRef.current = sess;
    let bot = createBotMemory('ace');
    const songNow = () => clockRef.current.base + (performance.now() - clockRef.current.start) / 1000;
    const syncClock = (t: number) => {
      clockRef.current = { base: t, start: performance.now() };
    };
    const pressTime = () => songNow() - audio.latency() - metaRef.current.offsetMs / 1000;

    const params = new URLSearchParams(window.location.search);
    const diffParam = params.get('diff');
    if (diffParam && Object.hasOwn(DIFFICULTY_DEFS, diffParam)) {
      sess.difficulty = diffParam as Difficulty;
      setDifficulty(sess.difficulty);
    }
    if (params.get('autostart') === '1') {
      const act = Math.max(1, Math.min(ACTS.length, Number(params.get('act')) || 1));
      const demo = params.get('demo') === '1';
      const state = createRun(sess.difficulty, Number(params.get('seed')) || newSeed());
      if (act > 1) {
        state.boons = { heavy: 1, crisp: 1, cheer: 1 };
        state.events.length = 0;
        startAct(state, act - 1);
      }
      // 验收用：让自动驾驶先把局打到指定时刻，截图直接落在目标场面
      const skip = Math.min(600, Number(params.get('skip')) || 0);
      const until = params.get('until');
      if (skip > 0) {
        const pilot = createBotMemory('ace');
        for (let t = 0; t < skip; t += STEP) {
          if (until && state.stage === until) break;
          if (state.stage === 'boon') chooseBoon(state, state.offers[0]);
          for (const a of botActions(state, pilot)) {
            if (a.down) pressLane(state, a.lane, a.t);
            else releaseLane(state, a.lane, a.t);
          }
          if (botWantsBurst(state)) triggerBurst(state);
          stepSong(state, STEP);
          state.events.length = 0;
          if (state.stage === 'victory' || state.stage === 'defeat') break;
        }
        state.events.push({ type: 'banner', act: state.act });
      }
      mount(state, 'run', { scratch: demo || act > 1 || skip > 0, autopilot: demo });
    } else if (params.get('tutorial') === '1') {
      startTutorial();
    }

    const resizer = new ResizeObserver(() => {
      renderer.resize();
      syncPads();
      if (stage.clientWidth < 700 && !touchRef.current) {
        touchRef.current = true;
        setTouch(true);
      }
    });
    resizer.observe(stage);

    const finishRun = (s: RunState, victory: boolean) => {
      const before = metaRef.current;
      const record = !sess.scratch && s.score > before.bestScore && before.bestScore > 0;
      setSummary({
        victory,
        score: s.score,
        bestCombo: s.hero.bestCombo,
        perfects: s.perfects,
        goods: s.goods,
        misses: s.misses,
        parries: s.parries,
        time: s.time,
        act: s.act,
        rank: rankOf(victory, s.perfects, s.goods, s.misses),
        record,
      });
      if (!sess.scratch) {
        updateMeta({
          victories: before.victories + (victory ? 1 : 0),
          bestScore: Math.max(before.bestScore, s.score),
          bestCombo: Math.max(before.bestCombo, s.hero.bestCombo),
          bestTime: victory && (!before.bestTime || s.time < before.bestTime) ? s.time : before.bestTime,
        });
        if (victory) storeCheckpoint(null);
      }
      showOverlay(victory ? 'victory' : 'defeat');
    };

    const handleEvents = (events: GameEvent[]) => {
      const s = sess.state;
      renderer.consume(s, events);
      if (sess.screen !== 'title') audio.play(events, s.time, s.act);
      for (const e of events) {
        if (e.type === 'banner' && sess.screen === 'run') {
          setBannerAct(e.act);
          if (!sess.scratch) {
            storeCheckpoint(makeCheckpoint(s));
            if (e.act + 1 > metaRef.current.furthest) updateMeta({ furthest: e.act + 1 });
          }
        }
      }
    };

    let raf = 0;
    let last = performance.now();
    let prevFrame = last;

    const writeHud = () => {
      const s = sess.state;
      const el = hud.current;
      const set = (key: string, text: string) => {
        const node = el[key];
        if (node && node.textContent !== text) node.textContent = text;
      };
      const bar = (key: string, v: number) => {
        const node = el[key];
        if (node) node.style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`;
      };
      set('hp', `${Math.ceil(s.hero.hp)} / ${s.hero.maxHp}`);
      bar('hpFill', s.hero.hp / s.hero.maxHp);
      bar('cheerFill', s.hero.burst > 0 ? s.hero.burst / (s.hero.burst + 0.001) : s.hero.cheer / 100);
      const ready = s.hero.cheer >= 100 && s.hero.burst <= 0 ? 'true' : 'false';
      if (el.cheer && el.cheer.dataset.ready !== ready) el.cheer.dataset.ready = ready;
      const bursting = s.hero.burst > 0 ? 'true' : 'false';
      if (el.cheer && el.cheer.dataset.burst !== bursting) el.cheer.dataset.burst = bursting;
      set('score', s.score.toLocaleString('zh-CN'));
      set('act', sess.screen === 'run' ? `${ACTS[s.act].place} · ${ACTS[s.act].title}` : '带教');
      set('board', sess.screen === 'run' ? `第 ${s.phase + 1} 段 · ${boardName(s.bpm)}` : '木桩');
      set('bossName', BOSS_NAMES[s.boss.kind]);
      set('bossNote', s.boss.stagger > 0 ? '破防' : s.hero.ward > 0 ? '护身' : '');
      bar('bossFill', s.boss.hp / s.boss.maxHp);
      bar('poiseFill', s.boss.stagger > 0 ? 1 : s.boss.poise / s.boss.maxPoise);
      if (el.poise) {
        const broken = s.boss.stagger > 0 ? 'true' : 'false';
        if (el.poise.dataset.broken !== broken) el.poise.dataset.broken = broken;
      }
      const combo = el.combo;
      if (combo) {
        const show = s.hero.combo >= 5 ? 'true' : 'false';
        if (combo.dataset.show !== show) combo.dataset.show = show;
        if (s.hero.combo >= 5 && el.comboN && el.comboN.textContent !== String(s.hero.combo)) {
          el.comboN.textContent = String(s.hero.combo);
          el.comboN.animate?.([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 150, easing: 'ease-out' });
        }
      }
      const nextBanner = sess.screen === 'run' && (s.stage === 'banner' || (s.stage === 'play' && s.stageT < 0.45));
      if (el.banner) el.banner.dataset.show = nextBanner ? 'true' : 'false';
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const real = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      // 带教进度每次重开都会换成新对象，这里必须每帧取当前的那一份
      const tut = tutorialRef.current;
      const frozen = sess.overlay !== 'none';
      if (!frozen && !document.hidden) {
        renderer.govern((now - prevFrame) / 1000);
        let s = sess.state;
        const { downs, ups, burst } = input.drain();
        for (const d of downs) pressLane(s, d.lane, d.t);
        for (const u of ups) releaseLane(s, u.lane, u.t);
        if (burst) triggerBurst(s);
        if (sess.screen === 'tutorial' && tut.demo) {
          for (const a of tutorialDemoActions(s, tut)) {
            if (a.down) {
              audio.strike(a.lane);
              pressLane(s, a.lane, a.t);
            } else releaseLane(s, a.lane, a.t);
          }
          if (tutorialDemoBurst(tut)) triggerBurst(s);
        } else if (sess.autopilot) {
          for (const a of botActions(s, bot)) {
            if (a.down) pressLane(s, a.lane, a.t);
            else releaseLane(s, a.lane, a.t);
          }
          if (botWantsBurst(s)) triggerBurst(s);
        }
        const target = songNow();
        const collected: GameEvent[] = [];
        // 选曲牌与结算阶段曲谱不再前进，只按真实时间推进阶段计时
        const idle = s.stage === 'boon' || s.stage === 'victory' || s.stage === 'defeat';
        const steps = idle ? Math.min(48, Math.max(1, Math.round(real / STEP))) : 0;
        let ran = 0;
        while (idle ? ran < steps : s.time + STEP <= target && ran < 48) {
          stepSong(s, STEP);
          ran += 1;
          const events = s.events.splice(0);
          if (sess.screen === 'tutorial') {
            const before = tut.step;
            updateTutorial(tut, s, events);
            if (tut.step !== before) {
              setTutorialStep(tut.step);
              setDemoing(false);
              input.clear();
              enterTutorialStep(tut, s);
              if (tut.step >= TUTORIAL_DONE) updateMeta({ tutorialCompleted: true });
            }
          }
          collected.push(...events);
          if (sess.screen === 'title') {
            const next = keepDemoAlive(s, newSeed());
            if (next !== s) {
              sess.state = next;
              renderer.reset();
              bot = createBotMemory('ace');
              s = next;
              syncClock(s.time);
              break;
            }
          }
        }
        // 曲谱没在走（选曲牌、结算、掉帧太狠）就把时钟对齐到引擎
        if (idle || s.time + 0.2 < target) syncClock(s.time);
        if (collected.length) handleEvents(collected);
      } else {
        syncClock(sess.state.time);
      }
      prevFrame = now;

      const s = sess.state;
      if (sess.screen === 'run' && sess.overlay === 'none') {
        if (s.stage === 'boon' && s.stageT > 0.15) {
          if (sess.autopilot) {
            chooseBoon(s, s.offers[0]);
            setBoons({ ...s.boons });
            syncClock(s.time);
          } else {
            setOffers([...s.offers]);
            showOverlay('boon');
          }
        } else if (s.stage === 'victory' && s.stageT > 2.4) finishRun(s, true);
        else if (s.stage === 'defeat' && s.stageT > 1.4) finishRun(s, false);
      }
      renderer.render(s, { mode: sess.screen === 'title' ? 'title' : 'play', dt: real, frozen, touch: touchRef.current });
      writeHud();
    };
    raf = requestAnimationFrame(loop);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (sess.overlay === 'handbook') closeHandbook();
        else togglePause();
        e.preventDefault();
        return;
      }
      if (sess.screen === 'title' || sess.overlay !== 'none') return;
      if (e.target instanceof HTMLElement && e.target.closest('button') && (e.code === 'Space' || e.code === 'Enter')) return;
      audio.unlock();
      if (e.code === 'Space') {
        if (!e.repeat) input.wantBurst();
        e.preventDefault();
        return;
      }
      const lane = KEY_LANES[e.code];
      if (lane !== undefined) {
        if (!e.repeat) {
          audio.strike(lane);
          input.press(lane, pressTime());
        }
        e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const lane = KEY_LANES[e.code];
      if (lane !== undefined) input.release(lane, pressTime());
    };
    const onBlur = () => {
      input.clear();
      const s = sess.state;
      if (sess.screen === 'run' && sess.overlay === 'none' && !sess.autopilot && (s.stage === 'play' || s.stage === 'banner')) showOverlay('pause');
    };
    const onVisibility = () => {
      if (document.hidden) {
        onBlur();
        audio.suspend();
      } else audio.resume();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      resizer.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      input.clear();
      renderer.dispose();
      audio.dispose();
      rendererRef.current = null;
      audioRef.current = null;
      sessionRef.current = null;
    };
  }, [closeHandbook, mount, showOverlay, startTutorial, storeCheckpoint, togglePause, updateMeta]);

  useEffect(() => {
    if (overlay === 'none') rootRef.current?.focus({ preventScroll: true });
  }, [overlay]);

  const inGame = screen !== 'title';
  const owned = (Object.keys(boons) as BoonId[]).filter((id) => boons[id]);
  const step = TUTORIAL_STEPS[Math.min(tutorialStep, TUTORIAL_STEPS.length - 1)];
  const tutorialDone = tutorialStep >= TUTORIAL_STEPS.length;
  const songNow = () => clockRef.current.base + (performance.now() - clockRef.current.start) / 1000;
  const padDown = (lane: Lane) => (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    audioRef.current?.unlock();
    e.currentTarget.setPointerCapture(e.pointerId);
    const latency = (audioRef.current?.latency() ?? 0) + metaRef.current.offsetMs / 1000;
    audioRef.current?.strike(lane);
    inputRef.current.press(lane, songNow() - latency);
    rootRef.current?.focus({ preventScroll: true });
  };
  const padUp = (lane: Lane) => () => {
    const latency = (audioRef.current?.latency() ?? 0) + metaRef.current.offsetMs / 1000;
    inputRef.current.release(lane, songNow() - latency);
  };

  return (
    <div ref={rootRef} className="jjf-root" tabIndex={-1} data-screen={screen} data-overlay={overlay} data-touch={touch}>
      <div ref={stageRef} className="jjf-stage" />

      {screen === 'title' && overlay === 'none' && (
        <section className="jjf-title" aria-label="急急风 标题">
          <div className="jjf-title-inner">
            <h1 className="jjf-logo">急急风</h1>
            <p className="jjf-tagline">戏班鼓师坐镇场面：四件家伙，一通锣鼓，台上武生替你出手。</p>
            <div className="jjf-segment" role="group" aria-label="难度">
              {DIFFICULTY_ORDER.map((id) => (
                <button key={id} type="button" aria-pressed={difficulty === id} onClick={() => chooseDifficulty(id)}>
                  {DIFFICULTY_DEFS[id].label}
                </button>
              ))}
            </div>
            <p className="jjf-note">{DIFFICULTY_DEFS[difficulty].note}</p>
            <div className="jjf-actions">
              {checkpoint && (
                <button type="button" className="jjf-btn jjf-primary" data-testid="jjf-continue" onClick={resumeRun}>
                  <Play size={18} />
                  <span>
                    继续唱 · {ACTS[checkpoint.act].place}「{ACTS[checkpoint.act].title}」（{DIFFICULTY_DEFS[checkpoint.difficulty].label}）
                  </span>
                </button>
              )}
              <button type="button" className={`jjf-btn ${checkpoint ? '' : 'jjf-primary'}`} data-testid="jjf-start" onClick={begin}>
                <Swords size={18} />
                <span>{checkpoint ? '重新开台' : '开台'}</span>
              </button>
              <div className="jjf-row">
                <button type="button" className="jjf-btn jjf-quiet" onClick={startTutorial}>
                  <GraduationCap size={16} />
                  <span>实战带教</span>
                </button>
                <button type="button" className="jjf-btn jjf-quiet" onClick={openHandbook}>
                  <BookOpen size={16} />
                  <span>锣鼓经手册</span>
                </button>
                <button
                  type="button"
                  className="jjf-btn jjf-quiet jjf-icon"
                  onClick={toggleMute}
                  aria-label={meta.muted ? '开启声音' : '静音'}
                  title={meta.muted ? '开启声音' : '静音'}
                >
                  {meta.muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
                </button>
              </div>
            </div>
            {meta.runs > 0 && (
              <p className="jjf-record">
                最高 {meta.bestScore.toLocaleString('zh-CN')} 分
                {meta.victories > 0
                  ? ` · 唱完 ${meta.victories} 次 · 最快 ${formatTime(meta.bestTime)}`
                  : meta.furthest > 0
                    ? ` · 最远唱到${ACTS[meta.furthest - 1].place}`
                    : ''}
              </p>
            )}
          </div>
        </section>
      )}

      <div className="jjf-hud" hidden={!inGame}>
        <div className="jjf-vitals">
          <div className="jjf-bar jjf-hp">
            <i ref={hudRef('hpFill')} />
            <span ref={hudRef('hp')} />
          </div>
          <button type="button" className="jjf-bar jjf-cheer" ref={hudRef('cheer')} onClick={wantBurst} data-testid="jjf-burst" aria-label="叫好：彩头满时开启急急风">
            <i ref={hudRef('cheerFill')} />
            <span>
              彩头<kbd>空格</kbd>
            </span>
          </button>
          {screen === 'run' && owned.length > 0 && (
            <ul className="jjf-owned" aria-label="已得曲牌">
              {owned.map((id) => {
                const label = `${BOON_DEFS[id].name}${(boons[id] ?? 0) > 1 ? ` ${boons[id]} 层` : ''}：${BOON_DEFS[id].text}`;
                return (
                  <li key={id} tabIndex={0} aria-label={label} data-tip={label}>
                    <Sparkles size={13} />
                    {(boons[id] ?? 0) > 1 && <b>{boons[id]}</b>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="jjf-center">
          <div className="jjf-act">
            <span ref={hudRef('act')} />
            <span ref={hudRef('board')} />
          </div>
          <div className="jjf-boss">
            <div className="jjf-boss-name">
              <span ref={hudRef('bossName')} />
              <em ref={hudRef('bossNote')} />
            </div>
            <div className="jjf-bar jjf-boss-bar">
              <i ref={hudRef('bossFill')} />
            </div>
            <div className="jjf-bar jjf-poise" ref={hudRef('poise')} data-broken="false">
              <i ref={hudRef('poiseFill')} />
            </div>
          </div>
        </div>

        <div className="jjf-corner">
          <button type="button" className="jjf-chip" onClick={toggleMute} aria-label={meta.muted ? '开启声音' : '静音'} title={meta.muted ? '开启声音' : '静音'}>
            {meta.muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>
          <button type="button" className="jjf-chip" data-testid="jjf-pause" onClick={togglePause} aria-label="暂停" title="暂停（Esc）">
            <Pause size={17} />
          </button>
          <span className="jjf-score" ref={hudRef('score')} />
        </div>

        <div className="jjf-combo" ref={hudRef('combo')} data-show="false">
          <strong ref={hudRef('comboN')} />
          <span>连击</span>
        </div>
      </div>

      {inGame && (
        <div className="jjf-pads" aria-label="四件家伙">
          {LANE_NAMES.map((name, i) => (
            <button
              key={name}
              type="button"
              className="jjf-pad"
              tabIndex={-1}
              data-testid={`jjf-pad-${i}`}
              style={{ left: `var(--pad-x-${i})` }}
              aria-label={`${name}（${LANE_KEYS[i]}）`}
              onPointerDown={padDown(i as Lane)}
              onPointerUp={padUp(i as Lane)}
              onPointerCancel={padUp(i as Lane)}
              onContextMenu={(e) => e.preventDefault()}
            />
          ))}
        </div>
      )}

      {screen === 'run' && bannerAct !== null && (
        <div className="jjf-banner" ref={hudRef('banner')} data-show="true" aria-live="polite">
          <small>{ACTS[bannerAct].place}</small>
          <strong>{ACTS[bannerAct].title}</strong>
          <span>{BOSS_NAMES[ACTS[bannerAct].boss]}</span>
        </div>
      )}

      {screen === 'tutorial' && overlay === 'none' && (
        <div className="jjf-tutorial" role="status">
          <div className="jjf-tut-body">
            <div className="jjf-tut-head">
              {tutorialDone
                ? '带教完成'
                : `带教 ${tutorialStep + 1} / ${TUTORIAL_STEPS.length} · ${step.title}`}
            </div>
            <p>{tutorialDone ? '四件家伙都认全了：板刺、鼓劈、锣震、钹架。正式开台吧。' : touch ? step.touch : step.desktop}</p>
          </div>
          <div className="jjf-tut-actions">
            {!tutorialDone && (
              <button type="button" className="jjf-btn jjf-quiet" data-testid="jjf-demo" onClick={toggleDemo}>
                <Drum size={15} />
                <span>{demoing ? '我来试试' : '看示范'}</span>
              </button>
            )}
            <button
              type="button"
              className={`jjf-btn ${tutorialDone ? 'jjf-primary' : 'jjf-quiet'}`}
              data-testid="jjf-skip-tutorial"
              onClick={finishTutorial}
            >
              <span>{tutorialDone ? '开台' : '跳过带教'}</span>
            </button>
          </div>
        </div>
      )}

      <Modal open={overlay === 'pause'} label="暂停" onClose={togglePause}>
        <h2>暂停</h2>
        <p className="jjf-dialog-note">锣鼓停了，台上也停了。</p>
        <div className="jjf-dialog-actions">
          <button type="button" className="jjf-btn jjf-primary" onClick={togglePause}>
            <Play size={16} />
            <span>接着打</span>
          </button>
          <button type="button" className="jjf-btn jjf-quiet" onClick={openHandbook}>
            <BookOpen size={16} />
            <span>锣鼓经手册</span>
          </button>
          <button type="button" className="jjf-btn jjf-quiet" onClick={toTitle}>
            <RotateCcw size={16} />
            <span>回标题</span>
          </button>
        </div>
        <div className="jjf-offset">
          <span>判定偏移</span>
          <button type="button" className="jjf-step" onClick={() => nudgeOffset(-10)} aria-label="判定偏移减 10 毫秒">
            −10
          </button>
          <b>{meta.offsetMs} 毫秒</b>
          <button type="button" className="jjf-step" onClick={() => nudgeOffset(10)} aria-label="判定偏移加 10 毫秒">
            +10
          </button>
          <small>用蓝牙耳机总觉得慢半拍就往上调</small>
        </div>
      </Modal>

      <Modal open={overlay === 'handbook'} label="锣鼓经手册" className="jjf-handbook" onClose={closeHandbook}>
        <h2>锣鼓经手册</h2>
        <section>
          <h3>你在做什么</h3>
          <p>你是戏班的鼓师。台上的武生听你的锣鼓出手：鼓点落到线上时敲对应的家伙，打中一板，武生就出一招；漏一板，连击就断。</p>
        </section>
        <section>
          <h3>四件家伙</h3>
          <ul>
            <li>
              <b>板（D）</b>：脆，出手最快，攒彩头最狠。
            </li>
            <li>
              <b>鼓（F）</b>：沉，劈得最重，最能削架势。
            </li>
            <li>
              <b>锣（J）</b>：亮，震一下削一大截架势。
            </li>
            <li>
              <b>钹（K）</b>：炸，架得住杀气。
            </li>
          </ul>
          <p>触屏直接点台口的四件家伙；长条是「长锤」，按住别松。</p>
        </section>
        <section>
          <h3>杀气与架势</h3>
          <p>红色的「杀」只会从钹道冲过来：敲中就是架住，敲漏了要掉气血。漏板还会攒首领的怒气，攒满就追加一道杀气。</p>
          <p>鼓和锣削首领的架势，打空即「破防」：破防期间伤害更高，窗口内的杀气直接化掉。</p>
        </section>
        <section>
          <h3>彩头与急急风</h3>
          <p>打得越准彩头涨得越快，满了按空格（或点彩头条）叫好：首领破防，台上换成一段急急风，伤害翻倍，每一板还回一点气血。</p>
        </section>
        <section>
          <h3>板式与曲牌</h3>
          <p>每折三段，一段比一段急：慢板、原板、快板、急板。唱完一折可以从三张曲牌里挑一张，改写自己的打法。</p>
        </section>
        <section>
          <h3>判定</h3>
          <p>「妙」是正板，伤害与彩头最高；「好」是合拍；抢板（敲得太早）直接算漏。空槌不罚，但也没有伤害。</p>
          <p>用蓝牙耳机时如果总被判慢，在暂停页把判定偏移往上调。</p>
        </section>
        <div className="jjf-dialog-actions">
          <button type="button" className="jjf-btn jjf-primary" onClick={closeHandbook}>
            <span>知道了</span>
          </button>
        </div>
      </Modal>

      <Modal open={overlay === 'boon'} label="挑一张曲牌" onClose={() => undefined}>
        <h2>挑一张曲牌</h2>
        <p className="jjf-dialog-note">下一折的锣鼓更急，先把家伙调顺手。</p>
        <div className="jjf-boons">
          {offers.map((id) => (
            <button key={id} type="button" className="jjf-boon" data-testid={`jjf-boon-${id}`} onClick={() => pickBoon(id)}>
              <strong>{BOON_DEFS[id].name}</strong>
              <span>{BOON_DEFS[id].text}</span>
            </button>
          ))}
        </div>
      </Modal>

      <Modal open={overlay === 'victory' || overlay === 'defeat'} label={overlay === 'victory' ? '满堂彩' : '冷场'} onClose={() => undefined}>
        {summary && (
          <>
            <h2>{summary.victory ? '满堂彩' : '冷场'}</h2>
            <p className="jjf-dialog-note">
              {summary.victory ? '三折唱罢，台下彩头如雨。' : `唱到${ACTS[summary.act].place}「${ACTS[summary.act].title}」，观众散了。`}
            </p>
            <dl className="jjf-stats">
              <div>
                <dt>评价</dt>
                <dd>{summary.rank}</dd>
              </div>
              <div>
                <dt>彩头</dt>
                <dd>{summary.score.toLocaleString('zh-CN')}</dd>
              </div>
              <div>
                <dt>最高连击</dt>
                <dd>{summary.bestCombo}</dd>
              </div>
              <div>
                <dt>正板 / 合拍 / 漏板</dt>
                <dd>
                  {summary.perfects} / {summary.goods} / {summary.misses}
                </dd>
              </div>
              <div>
                <dt>架住杀气</dt>
                <dd>{summary.parries}</dd>
              </div>
              <div>
                <dt>用时</dt>
                <dd>{formatTime(summary.time)}</dd>
              </div>
            </dl>
            {summary.record && <p className="jjf-new-record">新的最高彩头</p>}
            <div className="jjf-dialog-actions">
              <button type="button" className="jjf-btn jjf-primary" onClick={() => startRun(sessionRef.current?.difficulty ?? difficulty)}>
                <Swords size={16} />
                <span>{summary.victory ? '再唱一场' : '重整旗鼓'}</span>
              </button>
              {!summary.victory && checkpoint && (
                <button type="button" className="jjf-btn jjf-quiet" onClick={resumeRun}>
                  <Play size={16} />
                  <span>从本折重来</span>
                </button>
              )}
              <button type="button" className="jjf-btn jjf-quiet" onClick={toTitle}>
                <RotateCcw size={16} />
                <span>回标题</span>
              </button>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
};

export default JiJiFengApp;
