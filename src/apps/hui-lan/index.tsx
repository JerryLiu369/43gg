// 《回澜》入口组件：画布生命周期、固定步长循环、键鼠 / 触屏输入、HUD 与覆盖层装配。
// 规则全部在 engine/ 内，本文件只做 React 与渲染 / 音频的粘合。

import { useCallback, useEffect, useRef, useState } from 'react';
import { HuiLanAudio } from './audio.ts';
import {
  createGame,
  enterEndless,
  getDebug,
  getHud,
  loadWatch,
  restartWatch,
  startRun,
  stepAmbient,
  stepGame,
  chooseBoon as chooseBoonAction,
  type GameState,
} from './engine/sim.ts';
import { rollBoons } from './engine/content.ts';
import { FIXED_DT, type BoonId, type HudSnapshot, type Intent } from './engine/types.ts';
import { Renderer } from './render/draw.ts';
import { loadMeta, recordResult, saveMeta, type HuiLanMeta } from './storage.ts';
import { Banner, CompactInfo, SidePanel, TopBar, TouchDeck, Vitals, type Controls } from './ui/chrome.tsx';
import { BoonOverlay, EndOverlay, HowToModal, MenuOverlay, PauseOverlay } from './ui/overlays.tsx';
import './hui-lan.css';

const MOVE_KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

function readMoveVector(keys: Set<string>, joy: { x: number; y: number }): { x: number; y: number } {
  let x = joy.x;
  let y = joy.y;
  for (const code of keys) {
    const v = MOVE_KEYS[code];
    if (v) {
      x += v[0];
      y += v[1];
    }
  }
  const len = Math.hypot(x, y);
  if (len > 1) {
    x /= len;
    y /= len;
  }
  return { x, y };
}

export default function HuiLanApp(): React.ReactElement {
  const gameRef = useRef<GameState | null>(null);
  if (!gameRef.current) gameRef.current = createGame();
  const game = gameRef.current;

  const [meta, setMeta] = useState<HuiLanMeta>(() => loadMeta());
  const metaRef = useRef(meta);
  metaRef.current = meta;

  const [hud, setHud] = useState<HudSnapshot>(() =>
    getHud(game, meta.muted, meta.runs > 0),
  );
  const [howTo, setHowTo] = useState(false);
  const [compact, setCompact] = useState(false);
  const [pondSize, setPondSize] = useState(0);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const audioRef = useRef<HuiLanAudio | null>(null);
  const inputRef = useRef<Intent>({ moveX: 0, moveY: 0, pulse: false, dash: false });
  const keysRef = useRef<Set<string>>(new Set());
  const joyRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const sizeRef = useRef({ size: 0, dpr: 1 });
  const recordedResultRef = useRef<unknown>(null);

  const refreshHud = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    const muted = audioRef.current?.muted ?? metaRef.current.muted;
    setHud(getHud(g, muted, metaRef.current.runs > 0));
  }, []);

  // ---- 动作 ---------------------------------------------------------------

  const handleStart = useCallback(() => {
    const audio = audioRef.current;
    audio?.ensure();
    audio?.play('click');
    const g = gameRef.current!;
    startRun(g, (Math.random() * 0xffffffff) >>> 0);
    recordedResultRef.current = null;
    refreshHud();
  }, [refreshHud]);

  const handleRetry = useCallback(() => {
    const audio = audioRef.current;
    audio?.ensure();
    audio?.play('click');
    const g = gameRef.current!;
    restartWatch(g);
    recordedResultRef.current = null;
    refreshHud();
  }, [refreshHud]);

  const handleResume = useCallback(() => {
    const g = gameRef.current!;
    if (g.phase === 'paused') g.phase = 'playing';
    audioRef.current?.play('click');
    refreshHud();
  }, [refreshHud]);

  const handleTogglePause = useCallback(() => {
    const g = gameRef.current!;
    if (g.phase === 'playing') g.phase = 'paused';
    else if (g.phase === 'paused') g.phase = 'playing';
    audioRef.current?.play('click');
    refreshHud();
  }, [refreshHud]);

  const handleChooseBoon = useCallback(
    (id: BoonId) => {
      const g = gameRef.current!;
      chooseBoonAction(g, id);
      audioRef.current?.play('boon');
      refreshHud();
    },
    [refreshHud],
  );

  const handleEndless = useCallback(() => {
    const g = gameRef.current!;
    enterEndless(g);
    recordedResultRef.current = null;
    audioRef.current?.play('boon');
    refreshHud();
  }, [refreshHud]);

  const handleToggleMute = useCallback(() => {
    setMeta((prev) => {
      const next = { ...prev, muted: !prev.muted };
      saveMeta(next);
      audioRef.current?.setMuted(next.muted);
      return next;
    });
  }, []);

  const handleOpenHowTo = useCallback(() => {
    audioRef.current?.ensure();
    audioRef.current?.play('click');
    setHowTo(true);
    setMeta((prev) => {
      if (prev.seenHowTo) return prev;
      const next = { ...prev, seenHowTo: true };
      saveMeta(next);
      return next;
    });
  }, []);

  const handleCloseHowTo = useCallback(() => setHowTo(false), []);

  const controls: Controls = {
    setMove: (x, y) => {
      joyRef.current = { x, y };
    },
    pulse: () => {
      const g = gameRef.current;
      const audio = audioRef.current;
      audio?.ensure();
      if (g && g.phase === 'playing') inputRef.current.pulse = true;
    },
    dash: () => {
      const g = gameRef.current;
      const audio = audioRef.current;
      audio?.ensure();
      if (g && g.phase === 'playing') inputRef.current.dash = true;
    },
  };

  // 供键盘监听调用最新动作
  const actionsRef = useRef({
    start: handleStart,
    retry: handleRetry,
    resume: handleResume,
    togglePause: handleTogglePause,
    choose: handleChooseBoon,
    endless: handleEndless,
  });
  actionsRef.current = {
    start: handleStart,
    retry: handleRetry,
    resume: handleResume,
    togglePause: handleTogglePause,
    choose: handleChooseBoon,
    endless: handleEndless,
  };

  // ---- 主循环（只挂载一次） ----------------------------------------------

  useEffect(() => {
    const g = gameRef.current!;
    const renderer = new Renderer();
    rendererRef.current = renderer;
    const audio = new HuiLanAudio();
    audio.muted = metaRef.current.muted;
    audioRef.current = audio;

    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d', { alpha: false })!;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let hudTimer = 0;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const state = gameRef.current!;
      let dt = (now - last) / 1000;
      last = now;
      if (dt > 0.1) dt = 0.1;

      const move = readMoveVector(keysRef.current, joyRef.current);
      inputRef.current.moveX = move.x;
      inputRef.current.moveY = move.y;

      if (state.phase === 'playing') {
        acc += dt;
        let steps = 0;
        while (acc >= FIXED_DT && steps < 5) {
          stepGame(state, FIXED_DT, inputRef.current);
          acc -= FIXED_DT;
          steps++;
        }
        if (steps === 5) acc = 0;
        audio.drain(state.events);
      } else if (state.phase === 'menu') {
        stepAmbient(state, Math.min(dt, 1 / 30));
      } else {
        inputRef.current.pulse = false;
        inputRef.current.dash = false;
      }

      // 终局存档（结果对象只记录一次）
      if (
        (state.phase === 'gameover' || state.phase === 'victory') &&
        state.result &&
        recordedResultRef.current !== state.result
      ) {
        recordedResultRef.current = state.result;
        const result = state.result;
        setMeta((prev) => {
          const next = recordResult(prev, result);
          saveMeta(next);
          return next;
        });
      }

      const { size, dpr } = sizeRef.current;
      if (size > 0) {
        const target = Math.round(size * dpr);
        if (canvas.width !== target || canvas.height !== target) {
          canvas.width = target;
          canvas.height = target;
        }
        renderer.render(ctx, state, size, dpr, now / 1000);
      }

      hudTimer += dt;
      if (hudTimer >= 0.1) {
        hudTimer = 0;
        setHud(getHud(state, audio.muted, metaRef.current.runs > 0));
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      audio.dispose();
      rendererRef.current = null;
    };
  }, []);

  // ---- 尺寸观察 -----------------------------------------------------------

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const update = () => {
      const rect = wrap.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      setCompact(w < 860);
      const size = Math.max(200, Math.floor(Math.min(w, h)));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      sizeRef.current = { size, dpr };
      setPondSize(size);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  // ---- 键盘 ---------------------------------------------------------------

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const g = gameRef.current!;
      const code = e.code;
      if (MOVE_KEYS[code]) {
        keysRef.current.add(code);
        e.preventDefault();
        return;
      }
      if (code === 'Space' || code === 'KeyJ') {
        e.preventDefault();
        if (e.repeat) return;
        audioRef.current?.ensure();
        if (g.phase === 'menu') return actionsRef.current.start();
        if (g.phase === 'gameover') return actionsRef.current.retry();
        if (g.phase === 'victory') return actionsRef.current.endless();
        inputRef.current.pulse = true;
        return;
      }
      if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyK') {
        e.preventDefault();
        if (e.repeat) return;
        audioRef.current?.ensure();
        if (g.phase === 'playing') inputRef.current.dash = true;
        return;
      }
      if (code === 'KeyP' || code === 'Escape') {
        if (g.phase === 'playing' || g.phase === 'paused') actionsRef.current.togglePause();
        return;
      }
      if (code === 'KeyR') {
        if (g.phase === 'playing' || g.phase === 'paused' || g.phase === 'gameover') {
          actionsRef.current.retry();
        }
        return;
      }
      if (code === 'Enter') {
        if (g.phase === 'menu') actionsRef.current.start();
        else if (g.phase === 'gameover') actionsRef.current.retry();
        else if (g.phase === 'victory') actionsRef.current.endless();
        else if (g.phase === 'boon' && g.boonChoices[0]) actionsRef.current.choose(g.boonChoices[0]);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };
    const onBlur = () => keysRef.current.clear();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // ---- 开发环境只读调试钩子（试玩脚本 / 截图用） ---------------------------

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __HUI_LAN__?: unknown };
    w.__HUI_LAN__ = {
      state: () => getDebug(gameRef.current!),
      warp: (x: number, y: number) => {
        const f = gameRef.current!.fish;
        f.x = x;
        f.y = y;
        f.vx = 0;
        f.vy = 0;
      },
      pulse: () => {
        inputRef.current.pulse = true;
      },
      load: (i: number) => {
        const g = gameRef.current!;
        startRun(g, g.seed);
        loadWatch(g, i, false);
      },
      boon: () => {
        const g = gameRef.current!;
        g.boonChoices = rollBoons(g.rng, g.boons, 3);
        g.phase = 'boon';
      },
    };
    return () => {
      delete w.__HUI_LAN__;
    };
  }, []);

  const onCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    audioRef.current?.ensure();
    const g = gameRef.current;
    if (g && g.phase === 'playing') inputRef.current.pulse = true;
  };

  const inRun = hud.phase === 'playing' || hud.phase === 'paused' || hud.phase === 'boon';

  return (
    <div
      className={compact ? 'hui-lan-app is-compact' : 'hui-lan-app'}
      data-testid="hui-lan-ready"
      data-phase={hud.phase}
    >
      <TopBar hud={hud} onPause={handleTogglePause} onMute={handleToggleMute} onHelp={handleOpenHowTo} />
      <div className="hl-body">
        <div className="hl-pond-wrap" ref={wrapRef}>
          <div className="hl-pond" style={{ width: pondSize || undefined, height: pondSize || undefined }}>
            <canvas
              ref={canvasRef}
              className="hl-canvas"
              data-testid="hui-lan-canvas"
              onPointerDown={onCanvasPointerDown}
            />
            <Vitals hud={hud} />
            <Banner hud={hud} />
            {hud.phase === 'menu' && <MenuOverlay meta={meta} onStart={handleStart} onHowTo={handleOpenHowTo} />}
            {hud.phase === 'paused' && (
              <PauseOverlay onResume={handleResume} onRestart={handleRetry} onHowTo={handleOpenHowTo} />
            )}
            {hud.phase === 'boon' && <BoonOverlay hud={hud} onChoose={handleChooseBoon} />}
            {(hud.phase === 'victory' || hud.phase === 'gameover') && (
              <EndOverlay
                hud={hud}
                onRetryWatch={handleRetry}
                onNewRun={handleStart}
                onEndless={handleEndless}
              />
            )}
          </div>
        </div>
        {compact ? (
          inRun ? (
            <>
              <CompactInfo hud={hud} />
              <TouchDeck controls={controls} />
            </>
          ) : (
            <div className="hl-compact-hint">
              <span>桌面键盘体验最佳 · 手机可用摇杆与摆尾按钮</span>
            </div>
          )
        ) : (
          <SidePanel hud={hud} ownedBoons={game.boons} onHelp={handleOpenHowTo} />
        )}
      </div>
      {howTo && <HowToModal onClose={handleCloseHowTo} />}
    </div>
  );
}
