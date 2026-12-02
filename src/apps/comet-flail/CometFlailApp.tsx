import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CloudLightning,
  Flame,
  Footprints,
  GraduationCap,
  House,
  Link2,
  Moon,
  Orbit,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Star,
  Sun,
  Swords,
  Undo2,
  Volume2,
  VolumeX,
  Waves,
  Weight,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { CometAudio, type MusicMood } from './audio.ts';
import { BOON_DEFS, DIFFICULTY_DEFS, DIFFICULTY_ORDER, ENCOUNTERS, ENEMY_DEFS, TUTORIAL_STEPS } from './content.ts';
import { isBoss } from './core.ts';
import { STEP, chooseBoon, createRun, makeCheckpoint, restoreRun, startEncounter, stepGame } from './engine.ts';
import { botInput, createBotMemory } from './bot.ts';
import { InputHub } from './input.ts';
import { Renderer } from './render/renderer.ts';
import { TUTORIAL_DONE, createDemoRun, createTutorialProgress, keepDemoAlive, tutorialDemoInput, updateTutorial } from './session.ts';
import { loadCheckpoint, loadMeta, saveCheckpoint, saveMeta, type CometMeta } from './storage.ts';
import type { BoonId, Checkpoint, Difficulty, GameEvent, RunState } from './types.ts';
import './cometflail.css';

type Screen = 'title' | 'tutorial' | 'run';
type Overlay = 'none' | 'pause' | 'handbook' | 'boon' | 'victory' | 'defeat';

const BOON_ICONS: Record<BoonId, typeof Orbit> = {
  twin: Orbit,
  long: Link2,
  heavy: Weight,
  tail: Flame,
  tide: Waves,
  binding: Zap,
  shard: Sparkles,
  return: Undo2,
  nova: Sun,
  stride: Footprints,
  aegis: Shield,
  moondew: Moon,
  mars: Star,
  thunder: CloudLightning,
};

interface RunSummary {
  victory: boolean;
  score: number;
  kills: number;
  bestCombo: number;
  perfects: number;
  catches: number;
  time: number;
  encounter: number;
  record: boolean;
}

interface Session {
  state: RunState;
  screen: Screen;
  overlay: Overlay;
  /** Overlay to return to when the handbook closes */
  under: Overlay;
  /** Runs started through QA parameters or played by the autopilot never touch the save */
  scratch: boolean;
  autopilot: boolean;
  slow: number;
  difficulty: Difficulty;
}

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function newSeed(): number {
  return (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0;
}

function moodFor(sess: Session): MusicMood {
  const s = sess.state;
  if (sess.screen === 'title') return 'title';
  if (sess.screen === 'tutorial') return 'title';
  if (s.phase === 'victory') return 'victory';
  if (s.phase === 'defeat') return 'silent';
  if (s.devoured) return 'dark';
  if (ENCOUNTERS[s.encounter].boss) return 'boss';
  return 'battle';
}

const CometFlailApp: React.FC = () => {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const hud = useRef<Record<string, HTMLElement | null>>({});
  const audioRef = useRef<CometAudio | null>(null);
  const inputRef = useRef(new InputHub());
  const sessionRef = useRef<Session | null>(null);
  const tutorialRef = useRef(createTutorialProgress());
  const rendererRef = useRef<Renderer | null>(null);

  const [meta, setMeta] = useState<CometMeta>(() => loadMeta());
  const metaRef = useRef(meta);
  const [checkpoint, setCheckpoint] = useState<Checkpoint | null>(() => loadCheckpoint());
  const [screen, setScreen] = useState<Screen>('title');
  const [overlay, setOverlay] = useState<Overlay>('none');
  const [difficulty, setDifficulty] = useState<Difficulty>(meta.preferredDifficulty);
  const [banner, setBanner] = useState<number | null>(null);
  const [offers, setOffers] = useState<BoonId[]>([]);
  const [boons, setBoons] = useState<Partial<Record<BoonId, number>>>({});
  const [tutorialStep, setTutorialStep] = useState(0);
  const [demoing, setDemoing] = useState(false);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [touch, setTouch] = useState(false);

  const hudRef = (key: string) => (el: HTMLElement | null) => {
    hud.current[key] = el;
  };

  const updateMeta = useCallback((patch: Partial<CometMeta>) => {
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
    if (next !== 'none') inputRef.current.releaseAll();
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
      sess.slow = 0;
      inputRef.current.releaseAll();
      rendererRef.current?.reset();
      setBanner(null);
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
    const state = createRun(sessionRef.current?.difficulty ?? 'standard', newSeed(), true);
    state.hero.x = -40;
    state.hero.y = 20;
    state.star.x = -110;
    state.star.y = 40;
    mount(state, 'tutorial');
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
    showOverlay(sessionRef.current?.under ?? 'none');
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

  // The one and only engine/render loop for the lifetime of the component.
  useEffect(() => {
    const stage = stageRef.current!;
    const root = rootRef.current!;
    const renderer = new Renderer(stage);
    rendererRef.current = renderer;
    const audio = new CometAudio();
    audio.setMuted(metaRef.current.muted);
    audioRef.current = audio;
    const input = inputRef.current;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) renderer.shakeScale = 0.25;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches || stage.clientWidth < 700;
    input.usingTouch = coarse;
    setTouch(coarse);

    const sess: Session = {
      state: createDemoRun(newSeed()),
      screen: 'title',
      overlay: 'none',
      under: 'none',
      scratch: true,
      autopilot: true,
      slow: 0,
      difficulty: metaRef.current.preferredDifficulty,
    };
    sessionRef.current = sess;
    const bot = createBotMemory();

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const level = Number(params.get('stage'));
      const demo = params.get('demo') === '1';
      const state = createRun(sess.difficulty, Number(params.get('seed')) || newSeed());
      if (level >= 1 && level <= ENCOUNTERS.length) {
        if (level > 1) state.boons = { twin: 1, tail: 1, nova: 1 };
        state.events.length = 0;
        startEncounter(state, level - 1);
      }
      // QA: fast-forward the autopilot so a later moment can be inspected directly.
      const skip = Math.min(600, Number(params.get('skip')) || 0);
      if (skip > 0) {
        const pilot = createBotMemory();
        const until = params.get('until');
        for (let t = 0; t < skip && state.phase !== until; t += STEP) {
          if (state.phase === 'boon') chooseBoon(state, state.offers[0]);
          stepGame(state, botInput(state, pilot, STEP), STEP);
          state.events.length = 0;
        }
        state.events.push({ type: 'banner', encounter: state.encounter });
      }
      mount(state, 'run', { scratch: demo || level > 1 || skip > 0, autopilot: demo });
    }

    const resizer = new ResizeObserver(() => {
      renderer.resize();
      if (stage.clientWidth < 700 && !input.usingTouch) {
        input.usingTouch = true;
        setTouch(true);
      }
    });
    resizer.observe(stage);

    const finishRun = (s: RunState, victory: boolean) => {
      const before = metaRef.current;
      const record = !sess.scratch && s.score > before.bestScore && before.bestScore > 0;
      setSummary({ victory, score: s.score, kills: s.kills, bestCombo: s.bestCombo, perfects: s.perfects, catches: s.catches, time: s.time, encounter: s.encounter, record });
      if (!sess.scratch) {
        updateMeta({
          victories: before.victories + (victory ? 1 : 0),
          bestScore: Math.max(before.bestScore, s.score),
          bestCombo: Math.max(before.bestCombo, s.bestCombo),
          bestTime: victory && (!before.bestTime || s.time < before.bestTime) ? s.time : before.bestTime,
        });
        if (victory) storeCheckpoint(null);
      }
      showOverlay(victory ? 'victory' : 'defeat');
    };

    const handleEvents = (events: GameEvent[]) => {
      const s = sess.state;
      renderer.consume(s, events);
      if (sess.screen !== 'title') audio.play(events);
      for (const e of events) {
        if (e.type === 'banner' && sess.screen === 'run') {
          setBanner(e.encounter);
          if (!sess.scratch) {
            storeCheckpoint(makeCheckpoint(s));
            if (e.encounter + 1 > metaRef.current.furthest) updateMeta({ furthest: e.encounter + 1 });
          }
        }
        if (e.type === 'bossDown') sess.slow = 1.7;
      }
    };

    // The first encounter's banner was emitted before the loop existed.
    let raf = 0;
    let last = performance.now();
    let prevFrame = last;
    let acc = 0;

    const writeHud = () => {
      const s = sess.state;
      const h = s.hero;
      const el = hud.current;
      const set = (key: string, text: string) => {
        const node = el[key];
        if (node && node.textContent !== text) node.textContent = text;
      };
      const bar = (key: string, v: number) => {
        const node = el[key];
        if (node) node.style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`;
      };
      set('hp', `${Math.ceil(h.hp)} / ${h.maxHp}`);
      bar('hpFill', h.hp / h.maxHp);
      bar('hpTrail', h.hp / h.maxHp);
      bar('energyFill', h.energy / 100);
      const ready = h.energy >= 100 ? 'true' : 'false';
      for (const key of ['energy', 'ultTouch']) {
        const node = el[key];
        if (node && node.dataset.ready !== ready) node.dataset.ready = ready;
      }
      set('score', s.score.toLocaleString('zh-CN'));
      const left = s.queue.length + s.enemies.filter((e) => e.hp > 0).length;
      set('left', ENCOUNTERS[s.encounter].boss ? '' : left > 0 ? `余 ${left}` : '');
      const combo = el.combo;
      if (combo) {
        const show = s.combo >= 3 ? 'true' : 'false';
        if (combo.dataset.show !== show) combo.dataset.show = show;
        if (s.combo >= 3 && el.comboN && el.comboN.textContent !== String(s.combo)) {
          el.comboN.textContent = String(s.combo);
          el.comboN.animate?.([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 160, easing: 'ease-out' });
        }
      }
      const boss = s.enemies.find((e) => isBoss(e.kind));
      const wrap = el.boss;
      if (wrap) {
        wrap.hidden = !boss;
        if (boss) {
          set('bossName', ENEMY_DEFS[boss.kind].name);
          set('bossNote', boss.state === 'stunned' ? '破绽' : boss.kind === 'lion' && boss.armor > 0 ? `石甲 ${boss.armor} 层` : '');
          bar('bossFill', boss.hp / boss.maxHp);
        }
      }
      const nextBanner = s.phase === 'banner' || (s.phase === 'fight' && s.phaseT < 0.5);
      if (el.banner) el.banner.dataset.show = nextBanner ? 'true' : 'false';
      const cleared = el.cleared;
      if (cleared) cleared.dataset.show = s.phase === 'clear' && s.encounter < ENCOUNTERS.length - 1 ? 'true' : 'false';
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const real = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      if (input.pollPad()) togglePause();
      const frozen = sess.overlay === 'pause' || sess.overlay === 'handbook';
      if (!frozen && !document.hidden) renderer.govern((now - prevFrame) / 1000 > 0.5 ? 1 / 60 : real);
      prevFrame = now;
      let scale = 1;
      if (sess.slow > 0) {
        sess.slow -= real;
        scale = 0.32;
      }
      if (!frozen) {
        acc = Math.min(acc + real * scale, 0.12);
        const collected: GameEvent[] = [];
        while (acc >= STEP) {
          acc -= STEP;
          let s = sess.state;
          const tut = tutorialRef.current;
          const toWorld = (x: number, y: number) => renderer.screenToWorld(x, y);
          const frame =
            sess.screen === 'tutorial' && tut.demo
              ? tutorialDemoInput(s, tut, STEP)
              : sess.autopilot
                ? botInput(s, bot, STEP)
                : sess.overlay === 'none'
                  ? input.frame(s, toWorld)
                  : { ...input.frame(s, toWorld), whirlHeld: false, whirlPress: false, dashPress: false, ultPress: false };
          lastAim.x = frame.aimX;
          lastAim.y = frame.aimY;
          stepGame(s, frame, STEP);
          const events = s.events.splice(0);
          if (sess.screen === 'tutorial') {
            const before = tut.step;
            updateTutorial(tut, s, events, STEP);
            if (tut.step !== before) {
              setTutorialStep(tut.step);
              setDemoing(false);
              input.releaseAll();
              if (tut.step >= TUTORIAL_DONE) updateMeta({ tutorialCompleted: true });
              audio.play([{ type: 'cleared', encounter: 0 }]);
            }
          }
          collected.push(...events);
          if (sess.screen === 'title') {
            const next = keepDemoAlive(s, newSeed());
            if (next !== s) {
              sess.state = next;
              renderer.reset();
              s = next;
            }
          }
        }
        if (collected.length) handleEvents(collected);
      }

      const s = sess.state;
      if (sess.screen === 'run' && sess.overlay === 'none') {
        if (s.phase === 'boon' && s.phaseT > 0.15) {
          if (sess.autopilot) {
            chooseBoon(s, s.offers[0]);
            setBoons({ ...s.boons });
          } else {
            setOffers([...s.offers]);
            showOverlay('boon');
          }
        } else if (s.phase === 'victory' && s.phaseT > 2.6) finishRun(s, true);
        else if (s.phase === 'defeat' && s.phaseT > 1.4) finishRun(s, false);
      }
      renderer.render(s, { mode: sess.screen === 'title' ? 'title' : 'play', aimX: lastAim.x, aimY: lastAim.y }, real * (sess.slow > 0 ? 0.45 : 1), frozen);
      audio.setMood(moodFor(sess));
      audio.follow(s, sess.screen !== 'title' && !frozen && sess.overlay === 'none');
      writeHud();
    };
    const lastAim = { x: 200, y: 0 };
    raf = requestAnimationFrame(loop);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (sess.overlay === 'handbook') showOverlay(sess.under);
        else togglePause();
        e.preventDefault();
        return;
      }
      if (sess.screen === 'title' || sess.overlay !== 'none') return;
      const onControl = e.target instanceof HTMLElement && !!e.target.closest('button');
      if (onControl && (e.code === 'Space' || e.code === 'Enter')) return;
      audio.unlock();
      if (e.code === 'Space' || e.code === 'ShiftLeft') {
        if (!e.repeat) input.dash();
      } else if (e.code === 'KeyQ' || e.code === 'KeyE') {
        if (!e.repeat) input.ult();
      } else if (e.code === 'KeyJ') input.holdWhirl('key');
      else input.keys.add(e.code);
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      input.keys.delete(e.code);
      if (e.code === 'KeyJ') input.releaseWhirl('key');
    };
    const pointerPos = (e: PointerEvent) => {
      const r = stage.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      input.mouse = pointerPos(e);
    };
    const onPointerDown = (e: PointerEvent) => {
      audio.unlock();
      if (e.pointerType !== 'mouse') {
        if (!input.usingTouch) {
          input.usingTouch = true;
          setTouch(true);
        }
        return;
      }
      if (input.usingTouch && stage.clientWidth >= 700) {
        input.usingTouch = false;
        setTouch(false);
      }
      input.mouse = pointerPos(e);
      if (sess.screen === 'title' || sess.overlay !== 'none') return;
      rootRef.current?.focus({ preventScroll: true });
      if (e.button === 0) input.holdWhirl('mouse');
      else if (e.button === 2) input.dash();
      e.preventDefault();
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button === 0) input.releaseWhirl('mouse');
    };
    const onContext = (e: Event) => e.preventDefault();
    const onBlur = () => {
      input.releaseAll();
      if (sess.screen === 'run' && sess.overlay === 'none' && !sess.autopilot && (sess.state.phase === 'fight' || sess.state.phase === 'banner')) showOverlay('pause');
    };
    const onVisibility = () => {
      if (document.hidden) {
        onBlur();
        audio.suspend();
      } else audio.resume();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    stage.addEventListener('pointermove', onPointerMove);
    stage.addEventListener('pointerdown', onPointerDown);
    root.addEventListener('contextmenu', onContext);

    return () => {
      cancelAnimationFrame(raf);
      resizer.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      stage.removeEventListener('pointermove', onPointerMove);
      stage.removeEventListener('pointerdown', onPointerDown);
      root.removeEventListener('contextmenu', onContext);
      input.releaseAll();
      renderer.dispose();
      audio.dispose();
      rendererRef.current = null;
      audioRef.current = null;
      sessionRef.current = null;
    };
  }, [mount, showOverlay, storeCheckpoint, togglePause, updateMeta]);

  const inGame = screen !== 'title';
  const encounter = banner !== null ? ENCOUNTERS[banner] : null;
  const owned = (Object.keys(boons) as BoonId[]).filter((id) => boons[id]);
  const step = TUTORIAL_STEPS[Math.min(tutorialStep, TUTORIAL_STEPS.length - 1)];

  return (
    <div ref={rootRef} className="cf-root" tabIndex={-1} data-screen={screen} data-overlay={overlay} data-touch={touch}>
      <div ref={stageRef} className="cf-stage" />

      {screen === 'title' && overlay === 'none' && (
        <section className="cf-title" aria-label="曳星 标题">
          <div className="cf-title-inner">
            <h1 className="cf-logo">曳星</h1>
            <p className="cf-tagline">天狗食月之夜，用铁链抡起一颗坠星。</p>
            <div className="cf-segment" role="group" aria-label="难度">
              {DIFFICULTY_ORDER.map((id) => (
                <button key={id} type="button" aria-pressed={difficulty === id} onClick={() => chooseDifficulty(id)}>
                  {DIFFICULTY_DEFS[id].label}
                </button>
              ))}
            </div>
            <p className="cf-note">{DIFFICULTY_DEFS[difficulty].note}</p>
            <div className="cf-actions">
              {checkpoint && (
                <button type="button" className="cf-btn cf-primary" data-testid="cf-continue" onClick={resumeRun}>
                  <Play size={18} />
                  <span>
                    继续夜巡 · {ENCOUNTERS[checkpoint.encounter].title}（{DIFFICULTY_DEFS[checkpoint.difficulty].label}）
                  </span>
                </button>
              )}
              <button type="button" className={`cf-btn ${checkpoint ? '' : 'cf-primary'}`} data-testid="cf-start" onClick={begin}>
                <Swords size={18} />
                <span>{checkpoint ? '重新开局' : '开始夜巡'}</span>
              </button>
              <div className="cf-row">
                <button type="button" className="cf-btn cf-quiet" onClick={startTutorial}>
                  <GraduationCap size={16} />
                  <span>实战带教</span>
                </button>
                <button type="button" className="cf-btn cf-quiet" onClick={openHandbook}>
                  <BookOpen size={16} />
                  <span>手册</span>
                </button>
                <button type="button" className="cf-btn cf-quiet cf-icon" onClick={toggleMute} aria-label={meta.muted ? '开启声音' : '静音'} title={meta.muted ? '开启声音' : '静音'}>
                  {meta.muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
                </button>
              </div>
            </div>
            {meta.runs > 0 && (
              <p className="cf-record">
                最高 {meta.bestScore.toLocaleString('zh-CN')} 分
                {meta.victories > 0 ? ` · 通关 ${meta.victories} 次 · 最快 ${formatTime(meta.bestTime)}` : meta.furthest > 0 ? ` · 最远「${ENCOUNTERS[meta.furthest - 1].title}」` : ''}
              </p>
            )}
          </div>
        </section>
      )}

      <div className="cf-hud" hidden={!inGame}>
        <div className="cf-vitals">
          <div className="cf-bar cf-hp">
            <i ref={hudRef('hpTrail')} className="cf-trail" />
            <i ref={hudRef('hpFill')} />
            <span ref={hudRef('hp')} />
          </div>
          <div className="cf-bar cf-energy" ref={hudRef('energy')}>
            <i ref={hudRef('energyFill')} />
            <span>
              星坠<kbd>E</kbd>
            </span>
          </div>
          {screen === 'run' && owned.length > 0 && (
            <ul className="cf-owned" aria-label="已得星赋">
              {owned.map((id) => {
                const Icon = BOON_ICONS[id];
                const label = `${BOON_DEFS[id].name}${(boons[id] ?? 0) > 1 ? ` ${boons[id]} 层` : ''}：${BOON_DEFS[id].text}`;
                return (
                  <li key={id} tabIndex={0} aria-label={label} data-tip={label}>
                    <Icon size={15} />
                    {(boons[id] ?? 0) > 1 && <b>{boons[id]}</b>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {screen === 'run' && (
          <div className="cf-center">
            <div className="cf-wave">
              <span>{encounter ? `${encounter.place} · ${encounter.title}` : ''}</span>
              <span ref={hudRef('left')} className="cf-left" />
            </div>
            <div className="cf-boss" ref={hudRef('boss')} hidden>
              <div className="cf-boss-name">
                <span ref={hudRef('bossName')} />
                <em ref={hudRef('bossNote')} />
              </div>
              <div className="cf-bar cf-boss-bar">
                <i ref={hudRef('bossFill')} />
              </div>
            </div>
          </div>
        )}

        <div className="cf-corner">
          <button type="button" className="cf-chip" onClick={toggleMute} aria-label={meta.muted ? '开启声音' : '静音'} title={meta.muted ? '开启声音' : '静音'}>
            {meta.muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>
          <button type="button" className="cf-chip" data-testid="cf-pause" onClick={togglePause} aria-label="暂停" title="暂停（Esc）">
            <Pause size={17} />
          </button>
          {screen === 'run' && <span className="cf-score" ref={hudRef('score')} />}
        </div>

        <div className="cf-combo" ref={hudRef('combo')} data-show="false">
          <strong ref={hudRef('comboN')} />
          <span>连星</span>
        </div>
      </div>

      {screen === 'run' && encounter && (
        <>
          <div className="cf-banner" ref={hudRef('banner')} data-show="true" aria-live="polite">
            <small>{encounter.place}</small>
            <strong>{encounter.title}</strong>
          </div>
          <div className="cf-banner cf-cleared" ref={hudRef('cleared')} data-show="false">
            <strong>清场</strong>
          </div>
        </>
      )}

      {screen === 'tutorial' && overlay === 'none' && (
        <aside className="cf-guide" aria-label="实战带教">
          {tutorialStep < TUTORIAL_DONE ? (
            <>
              <div className="cf-guide-text" aria-live="polite">
                <strong>
                  <span className="cf-step">
                    {tutorialStep + 1}/{TUTORIAL_STEPS.length}
                  </span>
                  {step.title}
                </strong>
                <p>{touch ? step.touch : step.desktop}</p>
              </div>
              <div className="cf-guide-actions">
                <button
                  type="button"
                  className="cf-btn cf-quiet"
                  aria-pressed={demoing}
                  onClick={() => {
                    const t = tutorialRef.current;
                    t.demo = !t.demo;
                    t.demoT = 0;
                    t.bot = createBotMemory();
                    inputRef.current.releaseAll();
                    setDemoing(t.demo);
                    rootRef.current?.focus({ preventScroll: true });
                  }}
                >
                  <Play size={15} />
                  <span>{demoing ? '停止示范' : '示范'}</span>
                </button>
                <button type="button" className="cf-btn cf-quiet" data-testid="cf-skip" onClick={finishTutorial}>
                  <Wind size={15} />
                  <span>跳过</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="cf-guide-text">
                <strong>可以出阵了</strong>
                <p>另有两招：{touch ? '「踏步」闪开红色预警；蓄满后「星坠」砸向一片。' : '空格或右键踏步闪开红色预警；蓄满后按 E 星坠砸向指针处。'}</p>
              </div>
              <div className="cf-guide-actions">
                <button type="button" className="cf-btn cf-primary" onClick={finishTutorial}>
                  <Swords size={16} />
                  <span>开始夜巡</span>
                </button>
              </div>
            </>
          )}
        </aside>
      )}

      {touch && inGame && overlay === 'none' && <TouchControls input={inputRef.current} audio={audioRef} ultRef={hudRef('ultTouch')} />}

      {overlay === 'boon' && (
        <Dialog label="选择星赋">
          <h2>拾取一道星赋</h2>
          <div className="cf-boons">
            {offers.map((id) => {
              const Icon = BOON_ICONS[id];
              const have = boons[id] ?? 0;
              return (
                <button key={id} type="button" className="cf-boon" data-testid="cf-boon" onClick={() => pickBoon(id)}>
                  <span className="cf-boon-icon">
                    <Icon size={30} strokeWidth={1.6} />
                  </span>
                  <strong>{BOON_DEFS[id].name}</strong>
                  <span className="cf-boon-text">{BOON_DEFS[id].text}</span>
                  {have > 0 && <small>叠至 {have + 1} 层</small>}
                </button>
              );
            })}
          </div>
        </Dialog>
      )}

      {overlay === 'pause' && (
        <Dialog label="暂停">
          <h2>暂停</h2>
          <Controls touch={touch} />
          <div className="cf-actions cf-menu">
            <button type="button" className="cf-btn cf-primary" autoFocus onClick={togglePause}>
              <Play size={17} />
              <span>继续</span>
            </button>
            <button type="button" className="cf-btn" onClick={openHandbook}>
              <BookOpen size={16} />
              <span>手册</span>
            </button>
            <button type="button" className="cf-btn" onClick={startTutorial}>
              <GraduationCap size={16} />
              <span>实战带教</span>
            </button>
            <button type="button" className="cf-btn" onClick={toTitle}>
              <House size={16} />
              <span>回到标题</span>
            </button>
          </div>
        </Dialog>
      )}

      {overlay === 'handbook' && (
        <Dialog label="手册" onClose={closeHandbook}>
          <h2>夜巡手册</h2>
          <Controls touch={touch} />
          <h3>抡、掷、接</h3>
          <p>按住抡星，焰色由金到橙再到青白，威力与射程随之增长。星转进金色弧段时松手是「顺势」：伤害大增，青白焰的出手能击碎虎牌与石甲。</p>
          <p>飞出的星会自行收回，也可再按一下提前收链。星将到手的一瞬再按住是「接星」，带着热度直接开抡。</p>
          <h3>敌人</h3>
          <ul>
            <li>焚灯鬼挨一击就变成飞出去的炸弹，朝人堆里打。</li>
            <li>虎牌力士正面格挡，绕后、让回收的星从背后扫，或用青白焰顺势砸开。</li>
            <li>鸮首弓手的箭和天狗吐出的蚀珠都能用星弹回去。</li>
            <li>石狮冲撞撞上台边会晕眩；天狗连扑三次后会力竭。</li>
          </ul>
          <div className="cf-actions cf-menu">
            <button type="button" className="cf-btn cf-primary" autoFocus onClick={closeHandbook}>
              <X size={16} />
              <span>合上手册</span>
            </button>
          </div>
        </Dialog>
      )}

      {(overlay === 'victory' || overlay === 'defeat') && summary && (
        <Dialog label={summary.victory ? '胜利' : '落败'} tone={summary.victory ? 'dawn' : 'dusk'}>
          <h2 className="cf-end">{summary.victory ? '月出' : '星熄'}</h2>
          <p className="cf-end-line">{summary.victory ? '天狗吐出了月亮，山河重新亮起。' : `止步于「${ENCOUNTERS[summary.encounter].title}」。`}</p>
          <dl className="cf-stats">
            <div>
              <dt>得分{summary.record ? '（新纪录）' : ''}</dt>
              <dd>{summary.score.toLocaleString('zh-CN')}</dd>
            </div>
            <div>
              <dt>击破</dt>
              <dd>{summary.kills}</dd>
            </div>
            <div>
              <dt>最长连星</dt>
              <dd>{summary.bestCombo}</dd>
            </div>
            <div>
              <dt>顺势 / 接星</dt>
              <dd>
                {summary.perfects} / {summary.catches}
              </dd>
            </div>
            <div>
              <dt>用时</dt>
              <dd>{formatTime(summary.time)}</dd>
            </div>
          </dl>
          <div className="cf-actions cf-menu">
            {!summary.victory && checkpoint && (
              <button type="button" className="cf-btn cf-primary" autoFocus onClick={resumeRun}>
                <RotateCcw size={16} />
                <span>从本阵再战</span>
              </button>
            )}
            <button type="button" className={`cf-btn ${summary.victory || !checkpoint ? 'cf-primary' : ''}`} onClick={() => startRun(difficulty)}>
              <Swords size={16} />
              <span>重新开局</span>
            </button>
            <button type="button" className="cf-btn" onClick={toTitle}>
              <House size={16} />
              <span>回到标题</span>
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
};

const Dialog: React.FC<{ label: string; tone?: 'dawn' | 'dusk'; onClose?: () => void; children: React.ReactNode }> = ({ label, tone, onClose, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const node = ref.current;
    if (node && !node.contains(document.activeElement)) node.focus({ preventScroll: true });
    return () => previous?.focus?.({ preventScroll: true });
  }, []);
  const trap = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab' || !ref.current) return;
    const items = Array.from(ref.current.querySelectorAll<HTMLElement>('button'));
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) {
      last.focus();
      e.preventDefault();
    } else if (!e.shiftKey && document.activeElement === last) {
      first.focus();
      e.preventDefault();
    }
  };
  return (
    <div className="cf-veil" data-tone={tone} onPointerDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div ref={ref} className="cf-dialog" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} onKeyDown={trap}>
        {children}
      </div>
    </div>
  );
};

const Controls: React.FC<{ touch: boolean }> = ({ touch }) => {
  const rows: Array<[string, string]> = touch
    ? [
        ['走动', '左下摇杆'],
        ['抡星与掷星', '按住「抡星」，拖动定向，抬手掷出'],
        ['踏步', '「踏步」键'],
        ['星坠', '蓄满后点「星坠」'],
      ]
    : [
        ['走动', 'W A S D / 方向键'],
        ['抡星与掷星', '按住左键，松开掷向指针'],
        ['踏步', '空格 / 右键'],
        ['星坠', '蓄满后按 E 或 Q'],
      ];
  return (
    <dl className="cf-controls">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
};

const TouchControls: React.FC<{ input: InputHub; audio: React.RefObject<CometAudio | null>; ultRef: (el: HTMLElement | null) => void }> = ({ input, audio, ultRef }) => {
  const knob = useRef<HTMLElement>(null);
  const aimKnob = useRef<HTMLElement>(null);
  const stick = useRef<{ id: number; x: number; y: number } | null>(null);
  const whirl = useRef<{ id: number; x: number; y: number } | null>(null);

  useEffect(
    () => () => {
      input.stickX = 0;
      input.stickY = 0;
      input.releaseWhirl('touch');
    },
    [input],
  );

  const capture = (e: React.PointerEvent) => {
    e.preventDefault();
    audio.current?.unlock();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic events carry no live pointer to capture.
    }
  };
  const moveStick = (e: React.PointerEvent) => {
    const s = stick.current;
    if (!s || s.id !== e.pointerId) return;
    let dx = e.clientX - s.x;
    let dy = e.clientY - s.y;
    const d = Math.hypot(dx, dy);
    if (d > 46) {
      dx *= 46 / d;
      dy *= 46 / d;
    }
    input.stickX = d < 7 ? 0 : dx / 46;
    input.stickY = d < 7 ? 0 : dy / 46;
    if (knob.current) knob.current.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const endStick = (e: React.PointerEvent) => {
    if (stick.current?.id !== e.pointerId) return;
    stick.current = null;
    input.stickX = 0;
    input.stickY = 0;
    if (knob.current) knob.current.style.transform = '';
  };
  const moveWhirl = (e: React.PointerEvent) => {
    const s = whirl.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    const d = Math.hypot(dx, dy);
    if (d > 16) {
      input.touchAimX = dx / d;
      input.touchAimY = dy / d / 0.66;
      const n = Math.hypot(input.touchAimX, input.touchAimY);
      input.touchAimX /= n;
      input.touchAimY /= n;
    }
    const k = d > 34 ? 34 / d : 1;
    if (aimKnob.current) aimKnob.current.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  };
  const endWhirl = (e: React.PointerEvent) => {
    if (whirl.current?.id !== e.pointerId) return;
    whirl.current = null;
    input.releaseWhirl('touch');
    input.touchAimX = 0;
    input.touchAimY = 0;
    if (aimKnob.current) aimKnob.current.style.transform = '';
  };

  return (
    <div className="cf-touch">
      <div
        className="cf-stick"
        role="application"
        aria-label="移动摇杆"
        onPointerDown={(e) => {
          capture(e);
          const r = e.currentTarget.getBoundingClientRect();
          stick.current = { id: e.pointerId, x: r.left + r.width / 2, y: r.top + r.height / 2 };
          moveStick(e);
        }}
        onPointerMove={moveStick}
        onPointerUp={endStick}
        onPointerCancel={endStick}
      >
        <i ref={knob} />
      </div>
      <button
        type="button"
        className="cf-pad cf-pad-whirl"
        aria-label="抡星"
        onPointerDown={(e) => {
          capture(e);
          whirl.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          input.usingTouch = true;
          input.holdWhirl('touch');
        }}
        onPointerMove={moveWhirl}
        onPointerUp={endWhirl}
        onPointerCancel={endWhirl}
      >
        <i ref={aimKnob} />
        <span>抡星</span>
      </button>
      <button
        type="button"
        className="cf-pad cf-pad-dash"
        aria-label="踏步"
        onPointerDown={(e) => {
          capture(e);
          input.dash();
        }}
      >
        <Footprints size={20} />
        <span>踏步</span>
      </button>
      <button
        type="button"
        className="cf-pad cf-pad-ult"
        aria-label="星坠"
        ref={ultRef}
        onPointerDown={(e) => {
          capture(e);
          input.ult();
        }}
      >
        <Star size={20} />
        <span>星坠</span>
      </button>
    </div>
  );
};

export default CometFlailApp;
