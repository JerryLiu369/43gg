import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CAMPAIGN_ACTS,
  ENDLESS_INFO,
  KiteRun,
  UPGRADES,
  clamp,
  computeWorld,
  type GameSnapshot,
  type InputState,
  type Mode,
  type RunStatus,
  type UpgradeId,
} from './engine.ts';
import { SceneRenderer } from './render.ts';
import { JianFengAudio } from './audio.ts';
import {
  DEFAULT_META,
  getBrowserStorage,
  readMeta,
  writeMeta,
  type JianFengMeta,
} from './storage.ts';
import './style.css';

type Screen = 'title' | 'intro' | 'playing' | 'upgrade' | 'victory' | 'defeat';

interface HudData {
  score: number;
  combo: number;
  kitesLeft: number;
  actTitle: string;
  actSubtitle: string;
  actRivals: string;
  mode: Mode;
  actIndex: number;
  wave: number;
  remaining: number;
  tutorialStep: number;
  inWind: boolean;
  alive: boolean;
  status: RunStatus;
  upgrades: UpgradeId[];
  boss: { name: string; hp: number; maxHp: number; phase: number } | null;
}

declare global {
  interface Window {
    __JIAN_FENG__?: { getState: () => Record<string, unknown> };
  }
}

const HINT_COPY: Array<{ seal: string; title: string; desktop: string; touch: string }> = [
  {
    seal: '风',
    title: '迎风',
    desktop: '飞进金色风带，借一阵好风',
    touch: '拖动摇杆飞进金色风带，借一阵好风',
  },
  {
    seal: '劲',
    title: '聚劲',
    desktop: '按住 S / 空格 拉线聚劲，松开卸力，W 放线',
    touch: '摇杆下拉或按住右下「拉线」聚劲，上推放线',
  },
  {
    seal: '✕',
    title: '交叉',
    desktop: '飞到敌线另一侧，两线交叉成 ✕；线劲强、线快者先断其线',
    touch: '飞到敌线另一侧，两线交叉成 ✕；线劲强、线快者先断其线',
  },
  {
    seal: '韧',
    title: '留劲',
    desktop: '线劲过七成会磨损线韧，绷满会烧线；看准时机放线',
    touch: '线劲过七成会磨损线韧，绷满会烧线；看准时机上推放线',
  },
];

const KiteIcon: React.FC<{ dim?: boolean }> = ({ dim }) => (
  <svg viewBox="0 0 40 40" className={`jf-kite-icon${dim ? ' is-dim' : ''}`} aria-hidden="true">
    <path d="M20 4 L34 16 L20 29 L6 16 Z" />
    <path d="M20 4 L20 29 M6 16 L34 16" className="jf-kite-spar" />
    <path d="M20 29 C18 33 22 35 19 39" className="jf-kite-tail" />
  </svg>
);

const ControlsLegend: React.FC<{ touch: boolean }> = ({ touch }) =>
  touch ? (
    <div className="jf-keys">
      <span className="jf-key">
        <b>左摇杆</b> 左右转向 · 下拉聚劲 · 上推放线
      </span>
      <span className="jf-key">
        <b>右下圆钮</b> 按住拉线
      </span>
    </div>
  ) : (
    <div className="jf-keys">
      <span className="jf-key">
        <kbd>A</kbd>
        <kbd>D</kbd> / <kbd>←</kbd>
        <kbd>→</kbd> 转向
      </span>
      <span className="jf-key">
        <kbd>S</kbd> / <kbd>空格</kbd> / 按住鼠标 拉线
      </span>
      <span className="jf-key">
        <kbd>W</kbd> 放线
      </span>
      <span className="jf-key">
        <kbd>Esc</kbd> 暂停
      </span>
    </div>
  );

function splitActTitle(title: string): { prefix: string; main: string } {
  const parts = title.split(' · ');
  if (parts.length >= 2) return { prefix: parts[0], main: parts.slice(1).join(' · ') };
  return { prefix: '', main: title };
}

function hudFromSnapshot(snap: GameSnapshot, tutorialStep: number): HudData {
  const boss = snap.enemies.find((e) => e.kind === 'windlord' && e.alive && e.active);
  return {
    score: snap.score,
    combo: snap.combo,
    kitesLeft: snap.kitesLeft,
    actTitle: snap.actTitle,
    actSubtitle: snap.actSubtitle,
    actRivals: snap.actRivals,
    mode: snap.mode,
    actIndex: snap.actIndex,
    wave: snap.wave,
    remaining: snap.remainingEnemies + snap.pendingEnemies,
    tutorialStep,
    inWind: snap.player.inWind || snap.player.surge > 0,
    alive: snap.player.alive,
    status: snap.status,
    upgrades: snap.upgrades,
    boss: boss
      ? { name: boss.name, hp: boss.hp, maxHp: boss.maxHp, phase: boss.phase }
      : null,
  };
}

export default function JianFengApp() {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const barsRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<KiteRun | null>(null);
  const rendererRef = useRef<SceneRenderer | null>(null);
  const audioRef = useRef<JianFengAudio | null>(null);

  const [screen, setScreen] = useState<Screen>('title');
  const [paused, setPaused] = useState(false);
  const [meta, setMeta] = useState<JianFengMeta>(() => readMeta(getBrowserStorage()));
  const [isTouch, setIsTouch] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [hud, setHud] = useState<HudData | null>(null);
  const [padKnob, setPadKnob] = useState({ x: 0, y: 0, active: false });
  const [reelDown, setReelDown] = useState(false);

  const screenRef = useRef<Screen>('title');
  const pausedRef = useRef(false);
  const metaRef = useRef<JianFengMeta>(meta);
  const isTouchRef = useRef(false);
  const showHelpRef = useRef(false);
  const keysRef = useRef<Set<string>>(new Set());
  const padInputRef = useRef({ steer: 0, reel: 0 });
  const padPointerRef = useRef<{ id: number; cx: number; cy: number } | null>(null);
  const reelPointerRef = useRef<number | null>(null);
  const reelBtnRef = useRef(false);
  const mousePullRef = useRef(false);
  const endDelayRef = useRef<number | null>(null);
  const slowmoRef = useRef(0);
  const hitstopRef = useRef(0);
  const recordedRef = useRef(false);
  const hudSigRef = useRef('');
  const barsDataRef = useRef('');

  const changeScreen = useCallback((next: Screen) => {
    screenRef.current = next;
    setScreen(next);
  }, []);

  const persistMeta = useCallback((next: JianFengMeta) => {
    metaRef.current = next;
    setMeta(next);
    writeMeta(getBrowserStorage(), next);
  }, []);

  const ensureAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.unlock();
    audio.setMuted(metaRef.current.muted);
  }, []);

  const resetInputs = useCallback(() => {
    keysRef.current.clear();
    padInputRef.current = { steer: 0, reel: 0 };
    padPointerRef.current = null;
    reelPointerRef.current = null;
    reelBtnRef.current = false;
    mousePullRef.current = false;
    setPadKnob({ x: 0, y: 0, active: false });
    setReelDown(false);
  }, []);

  const recordRun = useCallback(
    (run: KiteRun, outcome: 'victory' | 'defeat' | 'quit') => {
      if (recordedRef.current) return;
      recordedRef.current = true;
      const cur = metaRef.current;
      const wavesCleared =
        run.mode === 'endless'
          ? Math.max(0, run.wave - 1 + (run.status === 'cleared' ? 1 : 0))
          : 0;
      persistMeta({
        ...cur,
        bestScore: Math.max(cur.bestScore, run.score),
        victories: cur.victories + (outcome === 'victory' ? 1 : 0),
        bestEndlessWave: Math.max(cur.bestEndlessWave, wavesCleared),
      });
    },
    [persistMeta],
  );

  const beginRun = useCallback(
    (mode: Mode) => {
      const wrapper = wrapperRef.current;
      const rect = wrapper?.getBoundingClientRect();
      const world = computeWorld(rect?.width ?? 1280, rect?.height ?? 800);
      const run = new KiteRun({ world, mode });
      engineRef.current = run;
      endDelayRef.current = null;
      slowmoRef.current = 0;
      hitstopRef.current = 0;
      recordedRef.current = false;
      hudSigRef.current = '';
      barsDataRef.current = '';
      resetInputs();
      rendererRef.current?.resetRunFx(true);
      audioRef.current?.unlock();
      audioRef.current?.setMuted(metaRef.current.muted);
      audioRef.current?.setPaused(false);
      audioRef.current?.setScene('title', 0);
      pausedRef.current = false;
      setPaused(false);
      setHud(null);
      changeScreen('intro');
    },
    [changeScreen, resetInputs],
  );

  const goTitle = useCallback(() => {
    engineRef.current = null;
    endDelayRef.current = null;
    resetInputs();
    rendererRef.current?.resetRunFx(true);
    audioRef.current?.setPaused(false);
    audioRef.current?.setScene('title', 0);
    pausedRef.current = false;
    setPaused(false);
    setHud(null);
    changeScreen('title');
  }, [changeScreen, resetInputs]);

  const togglePause = useCallback(() => {
    if (screenRef.current !== 'playing') return;
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPaused(next);
    audioRef.current?.setPaused(next);
    resetInputs();
  }, [resetInputs]);

  const handleStartCampaign = useCallback(() => {
    ensureAudio();
    audioRef.current?.sfx('ui');
    beginRun('campaign');
  }, [beginRun, ensureAudio]);

  const handleStartEndless = useCallback(() => {
    if (metaRef.current.victories <= 0) return;
    ensureAudio();
    audioRef.current?.sfx('ui');
    beginRun('endless');
  }, [beginRun, ensureAudio]);

  const handleOpenHelp = useCallback(() => {
    ensureAudio();
    audioRef.current?.sfx('ui');
    showHelpRef.current = true;
    setShowHelp(true);
  }, [ensureAudio]);

  const handleCloseHelp = useCallback(() => {
    audioRef.current?.sfx('ui');
    showHelpRef.current = false;
    setShowHelp(false);
  }, []);

  const handleToggleMute = useCallback(() => {
    ensureAudio();
    const next = { ...metaRef.current, muted: !metaRef.current.muted };
    persistMeta(next);
    audioRef.current?.setMuted(next.muted);
    if (!next.muted) audioRef.current?.sfx('ui');
  }, [ensureAudio, persistMeta]);

  const handleGo = useCallback(() => {
    const run = engineRef.current;
    if (!run) return;
    ensureAudio();
    audioRef.current?.sfx('start');
    resetInputs();
    slowmoRef.current = 0;
    hitstopRef.current = 0;
    endDelayRef.current = null;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const boss = run.mode === 'campaign' && run.actIndex === CAMPAIGN_ACTS.length - 1;
    audioRef.current?.setScene(boss ? 'boss' : 'play', run.getActInfo().palette);
    hudSigRef.current = '';
    changeScreen('playing');
  }, [changeScreen, ensureAudio, resetInputs]);

  const handlePickUpgrade = useCallback(
    (id: UpgradeId) => {
      const run = engineRef.current;
      if (!run) return;
      ensureAudio();
      audioRef.current?.sfx('upgrade');
      run.applyUpgrade(id);
      resetInputs();
      if (run.mode === 'campaign') {
        run.startNextAct();
        audioRef.current?.setScene('title', run.getActInfo().palette);
        changeScreen('intro');
      } else {
        run.startNextWave();
        rendererRef.current?.addBanner(
          run.getActInfo().title,
          '风又起了，握紧你的线',
          '#FFE9B0',
          1.6,
        );
        const boss = false;
        audioRef.current?.setScene(boss ? 'boss' : 'play', run.getActInfo().palette);
        changeScreen('playing');
      }
    },
    [changeScreen, ensureAudio, resetInputs],
  );

  const handleQuitToTitle = useCallback(() => {
    const run = engineRef.current;
    if (run && screenRef.current === 'playing') recordRun(run, 'quit');
    goTitle();
  }, [goTitle, recordRun]);

  const handlePauseRestart = useCallback(() => {
    const mode = engineRef.current?.mode ?? 'campaign';
    ensureAudio();
    audioRef.current?.sfx('ui');
    beginRun(mode);
  }, [beginRun, ensureAudio]);

  // 主循环、渲染器与输入监听
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    const renderer = new SceneRenderer(canvas);
    rendererRef.current = renderer;
    const audio = new JianFengAudio();
    audio.setMuted(metaRef.current.muted);
    audioRef.current = audio;

    const touch = (window.matchMedia?.('(pointer: coarse)').matches ?? false) || (navigator.maxTouchPoints ?? 0) > 0;
    isTouchRef.current = touch;
    setIsTouch(touch);

    const resize = () => {
      const rect = wrapper.getBoundingClientRect();
      renderer.resize(rect.width, rect.height, window.devicePixelRatio || 1);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrapper);

    const readInput = (): InputState => {
      const keys = keysRef.current;
      let keySteer = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) keySteer -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) keySteer += 1;
      let keyReel = 0;
      if (keys.has('KeyS') || keys.has('ArrowDown') || keys.has('Space')) keyReel += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) keyReel -= 1;
      const pad = padInputRef.current;
      const steer = clamp(keySteer + pad.steer, -1, 1);
      let reel = 0;
      if (pad.reel !== 0) reel = pad.reel;
      else if (reelBtnRef.current || mousePullRef.current) reel = 1;
      else reel = keyReel;
      return { steer, reel: clamp(reel, -1, 1) };
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (screenRef.current === 'playing') {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          if (!e.repeat) {
            e.preventDefault();
            togglePause();
          }
          return;
        }
        if (
          e.code === 'KeyA' ||
          e.code === 'ArrowLeft' ||
          e.code === 'KeyD' ||
          e.code === 'ArrowRight' ||
          e.code === 'KeyS' ||
          e.code === 'ArrowDown' ||
          e.code === 'KeyW' ||
          e.code === 'ArrowUp' ||
          e.code === 'Space'
        ) {
          e.preventDefault();
          keysRef.current.add(e.code);
        }
      } else if (e.code === 'Escape' && showHelpRef.current) {
        showHelpRef.current = false;
        setShowHelp(false);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    const onBlur = () => {
      keysRef.current.clear();
      mousePullRef.current = false;
    };
    const onWindowPointerUp = () => {
      mousePullRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerUp);

    const playAudioForEvents = (events: ReturnType<KiteRun['drainEvents']>) => {
      for (const ev of events) {
        switch (ev.type) {
          case 'lane-enter':
            audio.sfx('lane');
            break;
          case 'overheat':
            audio.sfx('overheat');
            break;
          case 'clash-start':
            audio.sfx('clash-start');
            break;
          case 'clash-break-win':
            audio.sfx('break-win');
            hitstopRef.current = Math.max(hitstopRef.current, 0.045);
            break;
          case 'clash-break-lose':
            audio.sfx('break-lose');
            break;
          case 'enemy-cut':
            audio.sfx('cut', ev.kind === 'windlord' ? 1 : 0);
            slowmoRef.current = Math.max(slowmoRef.current, ev.kind === 'windlord' ? 0.75 : 0.3);
            break;
          case 'player-cut':
            audio.sfx('hurt');
            slowmoRef.current = Math.max(slowmoRef.current, 0.35);
            break;
          case 'respawn':
            audio.sfx('respawn');
            break;
          case 'falcon-dive':
            audio.sfx('falcon-dive');
            break;
          case 'falcon-exhaust':
            audio.sfx('falcon-exhaust');
            break;
          case 'boss-phase':
            audio.sfx('boss-phase');
            slowmoRef.current = Math.max(slowmoRef.current, 0.3);
            break;
          case 'blade-warn':
            audio.sfx('blade-warn');
            break;
          case 'blade-fire':
            audio.sfx('blade-fire');
            break;
          case 'blade-hit':
            audio.sfx('break-lose');
            break;
          case 'vortex-start':
            audio.sfx('vortex');
            break;
          case 'enemy-enter':
            if (ev.kind === 'windlord') audio.sfx('boss-phase');
            break;
          default:
            break;
        }
      }
    };

    const finalizeEnd = (engine: KiteRun) => {
      endDelayRef.current = null;
      resetInputs();
      if (engine.status === 'cleared') {
        audio.setScene('title', engine.getActInfo().palette);
        changeScreen('upgrade');
      } else if (engine.status === 'victory') {
        recordRun(engine, 'victory');
        audio.sfx('victory');
        audio.setScene('title', 2);
        changeScreen('victory');
      } else if (engine.status === 'defeated') {
        recordRun(engine, 'defeat');
        audio.sfx('defeat');
        audio.setScene('title', 3);
        changeScreen('defeat');
      }
    };

    const updateBars = (snap: GameSnapshot) => {
      const bar = barsRef.current;
      if (!bar) return;
      const p = snap.player;
      const key = `${Math.round((p.tension / 100) * 400)}|${Math.round((p.lineHp / Math.max(1, p.maxLineHp)) * 400)}|${p.tension > 70 ? 1 : 0}|${p.tension >= 99.5 ? 1 : 0}|${p.inWind || p.surge > 0 ? 1 : 0}|${p.alive ? 1 : 0}`;
      if (key === barsDataRef.current) return;
      barsDataRef.current = key;
      bar.style.setProperty('--tn', (p.tension / 100).toFixed(3));
      bar.style.setProperty('--hp', (p.lineHp / Math.max(1, p.maxLineHp)).toFixed(3));
      bar.dataset.hot = p.tension > 70 ? '1' : '0';
      bar.dataset.over = p.tension >= 99.5 ? '1' : '0';
      bar.dataset.wind = p.inWind || p.surge > 0 ? '1' : '0';
      bar.dataset.dead = p.alive ? '0' : '1';
    };

    let raf = 0;
    let last = performance.now();
    let acc = 0;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const realDt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const engine = engineRef.current;
      const currentScreen = screenRef.current;

      if (engine && currentScreen === 'playing' && !pausedRef.current) {
        if (engine.status === 'playing') {
          let scale = 1;
          if (hitstopRef.current > 0) {
            hitstopRef.current = Math.max(0, hitstopRef.current - realDt);
            scale = 0;
          } else if (slowmoRef.current > 0) {
            slowmoRef.current = Math.max(0, slowmoRef.current - realDt);
            scale = 0.32;
          }
          acc += realDt * scale;
          const stepSize = 1 / 60;
          let steps = 0;
          while (acc >= stepSize && steps < 5) {
            acc -= stepSize;
            steps += 1;
            engine.step(stepSize, readInput());
            const events = engine.drainEvents();
            if (events.length > 0) {
              renderer.pushEvents(events, engine.getSnapshot());
              playAudioForEvents(events);
            }
            if (engine.status !== 'playing') {
              acc = 0;
              break;
            }
          }
          if (engine.status !== 'playing' && endDelayRef.current === null) {
            endDelayRef.current =
              engine.status === 'victory' ? 1.95 : engine.status === 'defeated' ? 1.5 : 1.2;
            slowmoRef.current = 0;
            hitstopRef.current = 0;
          }
        } else {
          acc += realDt;
          const stepSize = 1 / 60;
          let steps = 0;
          while (acc >= stepSize && steps < 4) {
            acc -= stepSize;
            steps += 1;
            engine.step(stepSize, { steer: 0, reel: 0 });
            const events = engine.drainEvents();
            if (events.length > 0) renderer.pushEvents(events, engine.getSnapshot());
          }
          if (endDelayRef.current !== null) {
            endDelayRef.current -= realDt;
            if (endDelayRef.current <= 0) finalizeEnd(engine);
          }
        }
      } else if (engine && currentScreen === 'playing' && pausedRef.current) {
        acc = 0;
      } else {
        acc = 0;
      }

      const snap = engine ? engine.getSnapshot() : null;
      renderer.draw(snap, now);
      audio.frame();

      if (snap && currentScreen === 'playing') {
        updateBars(snap);
        let tutorialStep = -1;
        if (
          engine &&
          engine.mode === 'campaign' &&
          engine.actIndex === 0 &&
          snap.status === 'playing'
        ) {
          if (!snap.tutorial.laneEntered) tutorialStep = 0;
          else if (!snap.tutorial.pulledHigh) tutorialStep = 1;
          else if (!snap.tutorial.firstCut) tutorialStep = 2;
          else if (!snap.tutorial.warnedOverheat) tutorialStep = 3;
        }
        const next = hudFromSnapshot(snap, tutorialStep);
        const sig = [
          next.score,
          next.combo,
          next.kitesLeft,
          next.actTitle,
          next.remaining,
          next.tutorialStep,
          next.inWind ? 1 : 0,
          next.alive ? 1 : 0,
          next.status,
          next.boss ? `${next.boss.hp}:${next.boss.phase}` : '',
          next.upgrades.join(','),
        ].join('|');
        if (sig !== hudSigRef.current) {
          hudSigRef.current = sig;
          setHud(next);
        }
      }
    };
    raf = requestAnimationFrame(frame);

    const readout = () => {
      const eng = engineRef.current;
      const base = eng ? eng.getReadout() : {};
      return {
        screen: screenRef.current,
        paused: pausedRef.current,
        isTouch: isTouchRef.current,
        helpOpen: showHelpRef.current,
        meta: metaRef.current,
        ...base,
      };
    };
    window.__JIAN_FENG__ = { getState: readout };
    const onResizeCheck = () => {
      const rect = wrapper.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) resize();
    };
    window.addEventListener('resize', onResizeCheck);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('resize', onResizeCheck);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerUp);
      delete window.__JIAN_FENG__;
      renderer.dispose();
      rendererRef.current = null;
      audio.dispose();
      audioRef.current = null;
      engineRef.current = null;
    };
  }, [changeScreen, recordRun, resetInputs, togglePause]);

  const updatePad = useCallback((clientX: number, clientY: number) => {
    const st = padPointerRef.current;
    if (!st) return;
    const maxR = 46;
    let dx = (clientX - st.cx) / maxR;
    let dy = (clientY - st.cy) / maxR;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    const dead = 0.16;
    const steer = Math.abs(dx) < dead ? 0 : Math.sign(dx) * Math.min(1, (Math.abs(dx) - dead) / (1 - dead));
    let reel = 0;
    if (dy > 0.2) reel = Math.min(1, (dy - 0.2) / 0.58);
    else if (dy < -0.2) reel = -Math.min(1, (-dy - 0.2) / 0.58);
    padInputRef.current = { steer, reel };
    setPadKnob({ x: dx * 36, y: dy * 36, active: true });
  }, []);

  const handlePadDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      ensureAudio();
      const rect = e.currentTarget.getBoundingClientRect();
      padPointerRef.current = {
        id: e.pointerId,
        cx: rect.left + rect.width / 2,
        cy: rect.top + rect.height / 2,
      };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // 忽略指针捕获失败
      }
      updatePad(e.clientX, e.clientY);
    },
    [ensureAudio, updatePad],
  );

  const handlePadMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (padPointerRef.current?.id !== e.pointerId) return;
      e.preventDefault();
      updatePad(e.clientX, e.clientY);
    },
    [updatePad],
  );

  const handlePadEnd = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (padPointerRef.current?.id !== e.pointerId) return;
    padPointerRef.current = null;
    padInputRef.current = { steer: 0, reel: 0 };
    setPadKnob({ x: 0, y: 0, active: false });
  }, []);

  const handleReelDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      ensureAudio();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // 忽略
      }
      reelPointerRef.current = e.pointerId;
      reelBtnRef.current = true;
      setReelDown(true);
    },
    [ensureAudio],
  );

  const handleReelEnd = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    if (reelPointerRef.current !== null && reelPointerRef.current !== e.pointerId) return;
    reelPointerRef.current = null;
    reelBtnRef.current = false;
    setReelDown(false);
  }, []);

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      if (screenRef.current !== 'playing' || pausedRef.current) return;
      ensureAudio();
      mousePullRef.current = true;
    },
    [ensureAudio],
  );

  const engine = engineRef.current;
  const panelSnap = screen !== 'playing' && screen !== 'title' && engine ? engine.getSnapshot() : null;
  const victoryMode = panelSnap?.mode ?? 'campaign';
  const isEndlessIntro = panelSnap?.mode === 'endless' && panelSnap.actIndex === 0 && panelSnap.wave === 1;

  const handleMenuBack = useCallback(() => {
    ensureAudio();
    audioRef.current?.sfx('ui');
    goTitle();
  }, [ensureAudio, goTitle]);

  const handleVictoryAgain = useCallback(() => {
    ensureAudio();
    audioRef.current?.sfx('ui');
    beginRun('campaign');
  }, [beginRun, ensureAudio]);

  const handleVictoryEndless = useCallback(() => {
    ensureAudio();
    audioRef.current?.sfx('ui');
    beginRun('endless');
  }, [beginRun, ensureAudio]);

  const handleDefeatRetry = useCallback(() => {
    ensureAudio();
    audioRef.current?.sfx('ui');
    beginRun(engineRef.current?.mode === 'endless' ? 'endless' : 'campaign');
  }, [beginRun, ensureAudio]);

  return (
    <div className="jf-root" data-testid="jian-feng-root" ref={wrapperRef}>
      <canvas
        ref={canvasRef}
        className="jf-canvas"
        data-testid="jf-canvas"
        onPointerDown={handleCanvasPointerDown}
      />

      {/* 标题 */}
      {screen === 'title' && (
        <div className="jf-title-screen">
          <div className="jf-title-panel">
            <div className="jf-eyebrow">
              <span className="jf-eyebrow-line" />
              风会 · 一线决
              <span className="jf-eyebrow-line" />
            </div>
            <div className="jf-logo-row">
              <h1 className="jf-logo">剪风</h1>
              <span className="jf-seal" aria-hidden="true">
                一线
              </span>
            </div>
            <p className="jf-tagline">线绷紧的时候，天就成了一柄刀。</p>
            <div className="jf-title-actions">
              <button
                type="button"
                className="jf-btn jf-btn-primary"
                data-testid="jf-start"
                onClick={handleStartCampaign}
              >
                赶风会
              </button>
              <button
                type="button"
                className="jf-btn jf-btn-secondary"
                data-testid="jf-endless"
                onClick={handleStartEndless}
                disabled={meta.victories <= 0}
                title={meta.victories <= 0 ? '在赶风会中收风后开启' : '风不止，线不断'}
              >
                无尽风
                {meta.victories <= 0 && <span className="jf-btn-note">胜后开启</span>}
              </button>
              <button
                type="button"
                className="jf-btn jf-btn-ghost"
                data-testid="jf-help"
                onClick={handleOpenHelp}
              >
                招式说明
              </button>
            </div>
            <div className="jf-title-meta">
              {meta.bestScore > 0 ? (
                <span>
                  最高彩头 <b>{meta.bestScore}</b>
                  {meta.victories > 0 ? ` · 已收风 ${meta.victories} 次` : ''}
                  {meta.bestEndlessWave > 0 ? ` · 无尽风第 ${meta.bestEndlessWave} 阵` : ''}
                </span>
              ) : (
                <span>四折赶风会 · 八道线诀 · 一局约五分钟</span>
              )}
            </div>
          </div>
          <button
            type="button"
            className="jf-icon-btn jf-title-sound"
            data-testid="jf-mute-title"
            onClick={handleToggleMute}
            aria-label={meta.muted ? '开启声音' : '静音'}
          >
            {meta.muted ? '静' : '声'}
          </button>
        </div>
      )}

      {/* 折前卡 */}
      {screen === 'intro' && panelSnap && (
        <div className="jf-overlay jf-overlay-intro">
          <div className="jf-intro-card">
            {(() => {
              const parts = splitActTitle(isEndlessIntro ? '无尽风' : panelSnap.actTitle);
              const epic = isEndlessIntro
                ? ENDLESS_INFO.epigraph
                : panelSnap.mode === 'campaign'
                  ? CAMPAIGN_ACTS[Math.min(panelSnap.actIndex, CAMPAIGN_ACTS.length - 1)].epigraph
                  : ENDLESS_INFO.epigraph;
              return (
                <>
                  <div className="jf-act-prefix">{parts.prefix || '风会'}</div>
                  <h2 className="jf-act-main">{parts.main}</h2>
                  <div className="jf-ornament" aria-hidden="true">
                    <span />
                    <i />
                    <span />
                  </div>
                  <p className="jf-act-epigraph">{epic}</p>
                  <p className="jf-act-sub">{panelSnap.actSubtitle}</p>
                  <div className="jf-act-rivals">
                    <span className="jf-rivals-label">对手</span>
                    <span>{panelSnap.actRivals}</span>
                  </div>
                  <button
                    type="button"
                    className="jf-btn jf-btn-primary jf-btn-wide"
                    data-testid="jf-act-go"
                    onClick={handleGo}
                  >
                    起鸢
                  </button>
                  <ControlsLegend touch={isTouch} />
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* 局内 HUD */}
      {screen === 'playing' && hud && (
        <div className="jf-hud" data-testid="jf-hud">
          <div className="jf-hud-row">
            <div className="jf-hud-left">
              <div className="jf-act-mini">{hud.actTitle}</div>
              <div className="jf-score-line">
                <span className="jf-score-label">彩头</span>
                <span className="jf-score" data-testid="jf-score">
                  {hud.score}
                </span>
                {hud.combo > 1 && <span className="jf-combo">连断 ×{hud.combo}</span>}
              </div>
            </div>
            <div className="jf-hud-right">
              <div className="jf-kites" data-testid="jf-kites" aria-label={`余鸢 ${hud.kitesLeft}`}>
                {Array.from({ length: hud.kitesLeft }).map((_, i) => (
                  <KiteIcon key={i} />
                ))}
              </div>
              <button
                type="button"
                className="jf-icon-btn"
                data-testid="jf-mute"
                onClick={handleToggleMute}
                aria-label={meta.muted ? '开启声音' : '静音'}
              >
                {meta.muted ? '静' : '声'}
              </button>
              <button
                type="button"
                className="jf-icon-btn"
                data-testid="jf-pause"
                onClick={togglePause}
                aria-label="暂停"
              >
                歇
              </button>
            </div>
          </div>
          <div className="jf-hud-center" ref={barsRef} data-testid="jf-meters">
            <div className="jf-meter jf-meter-tension">
              <span className="jf-meter-label">线劲</span>
              <div className="jf-meter-track">
                <div className="jf-meter-fill jf-tension-fill" />
                <i className="jf-meter-tick" />
                <i className="jf-meter-ticks" />
              </div>
            </div>
            <div className="jf-meter jf-meter-hp">
              <span className="jf-meter-label">线韧</span>
              <div className="jf-meter-track">
                <div className="jf-meter-fill jf-hp-fill" />
              </div>
            </div>
            {hud.boss && (
              <div className="jf-boss" data-testid="jf-boss-bar">
                <div className="jf-boss-head">
                  <span>风伯 · {['行风', '回风', '风眼'][Math.min(hud.boss.phase, 2)]}</span>
                  <span className="jf-boss-hp">{hud.boss.hp}</span>
                </div>
                <div className="jf-boss-track">
                  <div
                    className="jf-boss-fill"
                    style={{ width: `${Math.max(0, (hud.boss.hp / hud.boss.maxHp) * 100)}%` }}
                  />
                  <i style={{ left: '33.333%' }} />
                  <i style={{ left: '66.666%' }} />
                </div>
              </div>
            )}
          </div>
          {hud.tutorialStep >= 0 && hud.status === 'playing' && (
            <div className="jf-hint" data-testid="jf-hint">
              <span className="jf-hint-seal">{HINT_COPY[hud.tutorialStep].seal}</span>
              <span className="jf-hint-text">
                <b>{HINT_COPY[hud.tutorialStep].title}</b>
                {isTouch ? HINT_COPY[hud.tutorialStep].touch : HINT_COPY[hud.tutorialStep].desktop}
              </span>
            </div>
          )}
          {!isTouch && (
            <div className="jf-keyhint">A / D 转向 · S / 空格 / 按住鼠标 拉线 · W 放线 · Esc 歇风</div>
          )}
          {isTouch && !paused && (
            <>
              <div
                className="jf-pad"
                data-testid="steer-pad"
                onPointerDown={handlePadDown}
                onPointerMove={handlePadMove}
                onPointerUp={handlePadEnd}
                onPointerCancel={handlePadEnd}
                aria-label="转向与拉放摇杆"
              >
                <span className="jf-pad-mark jf-pad-top">放线</span>
                <span className="jf-pad-mark jf-pad-bottom">拉线</span>
                <span className="jf-pad-mark jf-pad-left">左</span>
                <span className="jf-pad-mark jf-pad-right">右</span>
                <span
                  className={`jf-pad-knob${padKnob.active ? ' is-active' : ''}`}
                  style={{ transform: `translate(${padKnob.x}px, ${padKnob.y}px)` }}
                />
              </div>
              <button
                type="button"
                className={`jf-reel-btn${reelDown ? ' is-down' : ''}`}
                data-testid="reel-button"
                onPointerDown={handleReelDown}
                onPointerUp={handleReelEnd}
                onPointerCancel={handleReelEnd}
                aria-label="按住拉线"
              >
                <span>拉线</span>
                <small>按住</small>
              </button>
            </>
          )}
        </div>
      )}

      {/* 选诀 */}
      {screen === 'upgrade' && panelSnap && (
        <div className="jf-overlay jf-overlay-upgrade">
          <div className="jf-upgrade-head">
            <div className="jf-eyebrow">
              <span className="jf-eyebrow-line" />
              {panelSnap.mode === 'endless' ? '歇风' : '收风'}
              <span className="jf-eyebrow-line" />
            </div>
            <h2 className="jf-upgrade-title">择一道线诀</h2>
            <p className="jf-upgrade-sub">风送你一手好线，只取一道。</p>
          </div>
          <div className="jf-cards" data-testid="jf-upgrade-cards">
            {panelSnap.upgradeChoices.map((id, index) => {
              const info = UPGRADES[id];
              return (
                <button
                  type="button"
                  key={`${id}-${index}`}
                  className="jf-card"
                  data-testid={`jf-upgrade-${index}`}
                  onClick={() => handlePickUpgrade(id)}
                >
                  <span className="jf-card-seal">{info.glyph}</span>
                  <span className="jf-card-body">
                    <span className="jf-card-name">{info.name}</span>
                    <span className="jf-card-desc">{info.desc}</span>
                  </span>
                  <span className="jf-card-foot">择此诀</span>
                </button>
              );
            })}
          </div>
          {panelSnap.upgrades.length > 0 && (
            <div className="jf-owned">
              <span>已有线诀</span>
              {panelSnap.upgrades.map((id, i) => (
                <span className="jf-owned-chip" key={`${id}-${i}`}>
                  {UPGRADES[id].name}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 胜利 */}
      {screen === 'victory' && panelSnap && (
        <div className="jf-overlay jf-overlay-result">
          <div className="jf-result-card">
            <div className="jf-eyebrow">
              <span className="jf-eyebrow-line" />
              四折收风
              <span className="jf-eyebrow-line" />
            </div>
            <h2 className="jf-result-title">风止，线收</h2>
            <p className="jf-result-epigraph">云上最高的那一层，只剩你的纸鸢还牵着线。</p>
            <div className="jf-stats">
              <div className="jf-stat">
                <span>彩头</span>
                <b data-testid="jf-victory-score">{panelSnap.score}</b>
              </div>
              <div className="jf-stat">
                <span>最高</span>
                <b>{meta.bestScore}</b>
              </div>
              <div className="jf-stat">
                <span>余鸢</span>
                <b>{panelSnap.kitesLeft}</b>
              </div>
            </div>
            <div className="jf-result-actions">
              <button
                type="button"
                className="jf-btn jf-btn-primary"
                data-testid="jf-victory-again"
                onClick={handleVictoryAgain}
              >
                再赴风会
              </button>
              <button
                type="button"
                className="jf-btn jf-btn-secondary"
                data-testid="jf-victory-endless"
                onClick={handleVictoryEndless}
              >
                无尽风
              </button>
              <button
                type="button"
                className="jf-btn jf-btn-ghost"
                data-testid="jf-victory-title"
                onClick={handleMenuBack}
              >
                回到标题
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 失败 */}
      {screen === 'defeat' && panelSnap && (
        <div className="jf-overlay jf-overlay-result">
          <div className="jf-result-card">
            <div className="jf-eyebrow">
              <span className="jf-eyebrow-line" />
              {panelSnap.mode === 'endless' ? '无尽风' : '风未止'}
              <span className="jf-eyebrow-line" />
            </div>
            <h2 className="jf-result-title">线断鸢落</h2>
            <p className="jf-result-epigraph">
              {panelSnap.mode === 'endless'
                ? `止于第 ${panelSnap.wave} 阵，风还在往远处吹。`
                : `止步${panelSnap.actTitle}，风还在吹。`}
            </p>
            <div className="jf-stats">
              <div className="jf-stat">
                <span>彩头</span>
                <b data-testid="jf-defeat-score">{panelSnap.score}</b>
              </div>
              <div className="jf-stat">
                <span>最高</span>
                <b>{meta.bestScore}</b>
              </div>
              <div className="jf-stat">
                <span>{panelSnap.mode === 'endless' ? '已过阵数' : '折数'}</span>
                <b>
                  {panelSnap.mode === 'endless'
                    ? Math.max(0, panelSnap.wave - 1)
                    : panelSnap.actIndex + 1}
                </b>
              </div>
            </div>
            <div className="jf-result-actions">
              <button
                type="button"
                className="jf-btn jf-btn-primary"
                data-testid="jf-defeat-retry"
                onClick={handleDefeatRetry}
              >
                再起一鸢
              </button>
              <button
                type="button"
                className="jf-btn jf-btn-ghost"
                data-testid="jf-defeat-title"
                onClick={handleMenuBack}
              >
                回到标题
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 暂停 */}
      {screen === 'playing' && paused && (
        <div className="jf-overlay jf-overlay-pause">
          <div className="jf-pause-card">
            <div className="jf-eyebrow">
              <span className="jf-eyebrow-line" />
              歇风
              <span className="jf-eyebrow-line" />
            </div>
            <h2 className="jf-pause-title">且收一收线</h2>
            {hud && (
              <p className="jf-pause-sub">
                {hud.actTitle} · 彩头 {hud.score} · 余鸢 {hud.kitesLeft}
              </p>
            )}
            <ControlsLegend touch={isTouch} />
            <div className="jf-pause-actions">
              <button
                type="button"
                className="jf-btn jf-btn-primary"
                data-testid="jf-resume"
                onClick={togglePause}
              >
                继续
              </button>
              <button
                type="button"
                className="jf-btn jf-btn-secondary"
                data-testid="jf-restart"
                onClick={handlePauseRestart}
              >
                重新起局
              </button>
              <button
                type="button"
                className="jf-btn jf-btn-ghost"
                data-testid="jf-to-title"
                onClick={handleQuitToTitle}
              >
                回到标题
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 招式说明 */}
      {showHelp && (
        <div className="jf-overlay jf-overlay-help" onClick={handleCloseHelp}>
          <div className="jf-help-card" onClick={(e) => e.stopPropagation()}>
            <div className="jf-help-head">
              <h2>招式说明</h2>
              <button
                type="button"
                className="jf-btn jf-btn-ghost jf-help-close"
                data-testid="jf-help-close"
                onClick={handleCloseHelp}
              >
                收起
              </button>
            </div>
            <div className="jf-help-section">
              <h3>放一只纸鸢</h3>
              <ControlsLegend touch={isTouch} />
              <p>金线连着你的手与鸢。移动时留下线，飞到对手线的另一侧，两线就会交叉成 ✕。</p>
            </div>
            <div className="jf-help-section">
              <h3>断线要诀</h3>
              <ol>
                <li>交叉处较力：<b>线劲越足、航速越快</b>，越先把对方的线磨断一股；线势输了会折自己的线韧。</li>
                <li>线劲超过七成会开始磨损线韧，绷满会烧线。松开、按 W / 摇杆上推可快速卸力。</li>
                <li>金色<b>风带</b>能加速并留下一段余风；顺风缠斗更占便宜。</li>
                <li>敌人蓄劲时线亮，换气与力竭时线暗——那时才是下刀的好时机。</li>
                <li>每折收风可选一道<b>线诀</b>；线断后还有备用纸鸢，三只全折才算落败。</li>
              </ol>
            </div>
            <div className="jf-help-section">
              <h3>鸢谱</h3>
              <ul className="jf-roster">
                <li>
                  <b>青燕</b>　性子平，线起线落都好读。
                </li>
                <li>
                  <b>火鸦</b>　聚劲快、线烫，别跟它的高潮硬碰。
                </li>
                <li>
                  <b>玄鹰</b>　会俯冲压线；俯冲完必有力竭，趁虚而入。
                </li>
                <li>
                  <b>赤蜈</b>　身重线沉，换气久，但硬碰很吃亏。
                </li>
                <li>
                  <b>风伯</b>　云上掌风者。三阶段：行风、回风（风刃）、风眼（旋风与风刃）。看准换气，别在它蓄满时硬缠。
                </li>
              </ul>
            </div>
            <div className="jf-help-section">
              <h3>线诀一览</h3>
              <div className="jf-help-upgrades">
                {(['silk-heart', 'quick-reel', 'keen-edge', 'wind-rider', 'tail-edge', 'insight', 'red-thread', 'twin-kite'] as UpgradeId[]).map(
                  (id) => (
                    <div key={id} className="jf-help-upgrade">
                      <span>{UPGRADES[id].glyph}</span>
                      <b>{UPGRADES[id].name}</b>
                      <em>{UPGRADES[id].desc}</em>
                    </div>
                  ),
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
