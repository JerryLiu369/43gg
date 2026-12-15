import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import './tidekeep.css';
import { TideAudio } from './audio/audio.ts';
import { DAYS } from './core/levels.ts';
import type { DayResult, GameEvent, Tool } from './core/session.ts';
import { isUnlocked, loadSave, recordResult, writeSave, type KeyValueStore, type SaveData } from './core/storage.ts';
import { DAY_INTRO, DAY_NAMES, TIME_LABEL, TIME_SWATCH, formatTime, resultLine, tutorialText } from './ui/copy.ts';
import { TideController, type HudState } from './ui/controller.ts';
import { FastIcon, PauseIcon, SoundIcon, Star, ToolIcon, TowerIcon, WaveIcon } from './ui/icons.tsx';

type Screen = 'menu' | 'intro' | 'play';

function store(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function firstOpenDay(save: SaveData) {
  for (let i = 0; i < DAYS.length; i++) {
    if (!save.days[DAYS[i].id]?.done && isUnlocked(save, i)) return DAYS[i].id;
  }
  return DAYS[DAYS.length - 1].id;
}

const TOOLS: { id: Tool; label: string; key: string }[] = [
  { id: 'dig', label: '挖', key: '1' },
  { id: 'pile', label: '堆', key: '2' },
  { id: 'pat', label: '拍', key: '3' },
];

export default function Tidekeep() {
  const [save, setSave] = useState<SaveData>(() => loadSave(store()));
  const [screen, setScreen] = useState<Screen>('menu');
  const [dayId, setDayId] = useState(() => firstOpenDay(loadSave(store())));
  const [run, setRun] = useState(0);
  const [ctrl, setCtrl] = useState<TideController | null>(null);
  const [failed, setFailed] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const canvasHost = useRef<HTMLDivElement>(null);
  const audio = useMemo(() => new TideAudio(), []);
  const saveRef = useRef(save);
  saveRef.current = save;
  const touch = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches, []);

  useEffect(() => {
    audio.setMuted(save.muted);
  }, [audio, save.muted]);

  useEffect(() => () => audio.dispose(), [audio]);

  const onEvent = useCallback((e: GameEvent) => {
    if (e.type === 'end') {
      const next = recordResult(saveRef.current, dayIdRef.current, e.result);
      setSave(next);
      writeSave(store(), next);
    }
  }, []);
  const dayIdRef = useRef(dayId);
  dayIdRef.current = dayId;

  // 每次换天或重开都建一块新画布，旧的 WebGL 上下文随控制器一起释放
  useEffect(() => {
    const host = canvasHost.current;
    if (!host || !wrap.current) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'tk-canvas';
    host.appendChild(canvas);
    let c: TideController;
    try {
      const day = DAYS.find(d => d.id === dayId)!;
      const playing = screen !== 'menu';
      c = new TideController(wrap.current, canvas, dayId, {
        demo: !playing,
        skipTutorial: !playing || day.num !== 1 || saveRef.current.tutorialSeen,
        audio,
        onEvent: playing ? onEvent : undefined,
        paused: screen === 'intro',
      });
    } catch {
      setFailed(true);
      canvas.remove();
      return;
    }
    c.start();
    setCtrl(c);
    // 只读摘要，不暴露控制器本身
    (window as unknown as { __tidekeep?: unknown }).__tidekeep = Object.freeze({
      probe: () => c.probe(),
      point: (x: number, y: number) => c.clientPoint(x, y),
      cell: (x: number, y: number) => c.cellAt(x, y),
    });
    return () => {
      c.dispose();
      canvas.remove();
      setCtrl(null);
      delete (window as unknown as { __tidekeep?: unknown }).__tidekeep;
    };
    // screen 从 intro 到 play 不重建场景
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayId, run, screen === 'menu']);

  const startDay = (id: string) => {
    audio.unlock();
    audio.click();
    setDayId(id);
    setScreen('intro');
    setRun(r => r + 1);
  };

  const beginPlay = () => {
    audio.unlock();
    audio.click();
    ctrl?.setPaused(false);
    setScreen('play');
  };

  const toMenu = () => {
    audio.click();
    setScreen('menu');
    setRun(r => r + 1);
  };

  const retry = () => {
    audio.click();
    setScreen('intro');
    setRun(r => r + 1);
  };

  const toggleMute = () => {
    audio.unlock();
    const next = { ...save, muted: !save.muted };
    setSave(next);
    writeSave(store(), next);
  };

  return (
    <div ref={wrap} className={`tk-root ${touch ? 'tk-touch' : ''}`} data-screen={screen} data-day={dayId}>
      <div ref={canvasHost} className="tk-canvas-host" />
      {failed && (
        <div className="tk-fallback">
          <p>这台设备没能启动 WebGL，沙滩画不出来。</p>
          <p>换一个浏览器或打开硬件加速后再试。</p>
        </div>
      )}
      {!failed && screen === 'menu' && <Menu save={save} dayId={dayId} onPick={setDayId} onStart={startDay} muted={save.muted} onMute={toggleMute} />}
      {!failed && screen === 'intro' && <Intro dayId={dayId} onBegin={beginPlay} onBack={toMenu} />}
      {!failed && screen === 'play' && ctrl && (
        <Hud
          ctrl={ctrl}
          touch={touch}
          muted={save.muted}
          onMute={toggleMute}
          onMenu={toMenu}
          onRetry={retry}
          onNext={() => {
            const i = DAYS.findIndex(d => d.id === dayId);
            if (i >= 0 && i < DAYS.length - 1) startDay(DAYS[i + 1].id);
            else toMenu();
          }}
          hasNext={DAYS.findIndex(d => d.id === dayId) < DAYS.length - 1}
          audio={audio}
        />
      )}
    </div>
  );
}

function Menu(props: {
  save: SaveData;
  dayId: string;
  onPick: (id: string) => void;
  onStart: (id: string) => void;
  muted: boolean;
  onMute: () => void;
}) {
  const { save, dayId } = props;
  return (
    <div className="tk-menu">
      <header className="tk-title">
        <h1>守潮</h1>
        <p>挖一道沟，堆一道墙，守到潮水回头。</p>
      </header>
      <button type="button" className="tk-icon-btn tk-menu-mute" aria-label={props.muted ? '打开声音' : '关闭声音'} onClick={props.onMute}>
        <SoundIcon muted={props.muted} />
      </button>
      <ol className="tk-days" aria-label="选择一天">
        {DAYS.map((d, i) => {
          const open = isUnlocked(save, i);
          const rec = save.days[d.id];
          const [a, b] = TIME_SWATCH[d.time];
          return (
            <li key={d.id}>
              <button
                type="button"
                className={`tk-day ${d.id === dayId ? 'is-picked' : ''} ${open ? '' : 'is-locked'}`}
                disabled={!open}
                data-testid={`tk-day-${d.id}`}
                onClick={() => (d.id === dayId ? props.onStart(d.id) : props.onPick(d.id))}
              >
                <span className="tk-day-sky" style={{ background: `linear-gradient(180deg, ${a}, ${b})` }} />
                <span className="tk-day-num">{DAY_NAMES[i]}</span>
                <span className="tk-day-name">
                  {d.title}
                  <small>{TIME_LABEL[d.time]}</small>
                </span>
                <span className="tk-day-lesson">{open ? d.lesson : '守住前一天后开放'}</span>
                <span className="tk-day-stars" aria-label={`${rec?.stars ?? 0} 星`}>
                  {[0, 1, 2].map(k => (
                    <Star key={k} on={(rec?.stars ?? 0) > k} />
                  ))}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="tk-menu-go">
        <button type="button" className="tk-primary" data-testid="tk-start" onClick={() => props.onStart(dayId)}>
          开始{DAY_NAMES[DAYS.findIndex(d => d.id === dayId)]}
        </button>
      </div>
    </div>
  );
}

function Intro({ dayId, onBegin, onBack }: { dayId: string; onBegin: () => void; onBack: () => void }) {
  const i = DAYS.findIndex(d => d.id === dayId);
  const d = DAYS[i];
  const intro = DAY_INTRO[dayId];
  return (
    <div className="tk-intro is-brief" role="dialog" aria-label={`${DAY_NAMES[i]} ${d.title}`}>
      <div className="tk-card">
        <p className="tk-kicker">
          {DAY_NAMES[i]} · {TIME_LABEL[d.time]}
        </p>
        <h2>{d.title}</h2>
        <p className="tk-story">{intro.story}</p>
        <p className="tk-tip">{intro.tip}</p>
        <div className="tk-card-actions">
          <button type="button" className="tk-ghost" onClick={onBack}>
            回到沙滩
          </button>
          <button type="button" className="tk-primary" data-testid="tk-begin" onClick={onBegin}>
            开始守潮
          </button>
        </div>
      </div>
    </div>
  );
}

function Hud(props: {
  ctrl: TideController;
  touch: boolean;
  muted: boolean;
  onMute: () => void;
  onMenu: () => void;
  onRetry: () => void;
  onNext: () => void;
  hasNext: boolean;
  audio: TideAudio;
}) {
  const { ctrl } = props;
  const s = useSyncExternalStore(
    useCallback(fn => ctrl.subscribe(fn), [ctrl]),
    ctrl.getSnapshot,
  );
  const day = ctrl.session.day;
  const left = (1 - s.progress) * day.duration;
  return (
    <div className="tk-hud" data-phase={s.phase} data-tutorial={s.tutorial ? s.tutorialStep : -1}>
      <div className="tk-top">
        <div className="tk-tide" data-testid="tk-tide">
          <div className="tk-tide-head">
            <span className="tk-tide-day">
              {DAY_NAMES[day.num - 1]} · {day.title}
            </span>
            <span className="tk-tide-left">
              {s.tutorial ? '潮水等你准备好' : s.phase === 'play' ? `潮水回头 ${formatTime(left)}` : '潮水在退'}
            </span>
          </div>
          <div className="tk-tide-bar">
            <i style={{ width: `${s.progress * 100}%` }} />
            <WaveIcon />
          </div>
        </div>
        <div className="tk-towers" aria-label="城堡">
          {s.towers.map((t, k) => (
            <span key={k} className={`tk-tower ${t.fallen ? 'is-fallen' : ''} ${t.hurt > 0.15 ? 'is-hurt' : ''}`} data-testid={`tk-tower-${k}`} data-hp={t.hp.toFixed(2)}>
              <TowerIcon keep={t.kind === 'keep'} hp={t.hp} fallen={t.fallen} />
            </span>
          ))}
        </div>
        <div className="tk-buttons">
          <button type="button" className={`tk-icon-btn ${s.speed > 1 ? 'is-on' : ''}`} aria-label={s.speed > 1 ? '恢复正常速度' : '加快潮水'} onClick={() => ctrl.setSpeed(s.speed > 1 ? 1 : 2)} data-testid="tk-fast">
            <FastIcon on={s.speed > 1} />
          </button>
          <button type="button" className="tk-icon-btn" aria-label={props.muted ? '打开声音' : '关闭声音'} onClick={props.onMute}>
            <SoundIcon muted={props.muted} />
          </button>
          <button type="button" className="tk-icon-btn" aria-label={s.paused ? '继续' : '暂停'} onClick={() => ctrl.setPaused(!s.paused)} data-testid="tk-pause" disabled={s.phase !== 'play'}>
            <PauseIcon paused={s.paused} />
          </button>
        </div>
      </div>

      {s.nextBig !== null && s.nextBig < 6 && s.phase === 'play' && !s.tutorial && (
        <div className="tk-bigwave" role="status">
          <WaveIcon /> 大浪 <b>{Math.ceil(s.nextBig)}</b>
        </div>
      )}
      {s.seepHint && (
        <div className="tk-seep" role="status" data-testid="tk-seep">
          <b>沟底在冒水</b>
          <span>潮位已经高过沟底，越挖越湿。去远处取沙，往高处堆。</span>
        </div>
      )}
      {s.alert && (
        <div className={`tk-alert is-${s.alert.kind}`} key={s.alert.at} data-testid="tk-alert" data-kind={s.alert.kind}>
          {s.alert.text}
        </div>
      )}
      {s.tutorial && (
        <div className="tk-tutorial" data-testid="tk-tutorial">
          <span className="tk-tutorial-step">{s.tutorialStep + 1} / 3</span>
          <p>{tutorialText(s.tutorialStep, props.touch)}</p>
          <button type="button" className="tk-ghost tk-small" onClick={() => ctrl.skipTutorial()}>
            跳过
          </button>
        </div>
      )}

      <div className="tk-dock">
        <Bucket fill={s.bucket} moist={s.bucketM} />
        <div className="tk-tools" role="radiogroup" aria-label="工具">
          {TOOLS.map(t => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={s.tool === t.id}
              className={`tk-tool ${s.tool === t.id ? 'is-on' : ''} ${s.tutorial && ((s.tutorialStep === 1 && t.id === 'pile') || (s.tutorialStep === 2 && t.id === 'pat')) && s.tool !== t.id ? 'is-hint' : ''}`}
              data-testid={`tk-tool-${t.id}`}
              onClick={() => {
                props.audio.unlock();
                ctrl.setTool(t.id);
              }}
            >
              <ToolIcon tool={t.id} />
              <span>{t.label}</span>
              {!props.touch && <kbd>{t.key}</kbd>}
            </button>
          ))}
        </div>
        {!props.touch && <p className="tk-keys">左键用工具 · 右键堆沙 · 空格挖/堆切换 · F 快进</p>}
      </div>

      {s.paused && s.phase === 'play' && (
        <div className="tk-intro">
          <div className="tk-card">
            <p className="tk-kicker">暂停</p>
            <h2>潮水停住了</h2>
            <div className="tk-card-actions">
              <button type="button" className="tk-ghost" onClick={props.onMenu}>
                回到沙滩
              </button>
              <button type="button" className="tk-ghost" onClick={props.onRetry}>
                重来这一天
              </button>
              <button type="button" className="tk-primary" onClick={() => ctrl.setPaused(false)}>
                继续
              </button>
            </div>
          </div>
        </div>
      )}
      {s.result && <Result result={s.result} onMenu={props.onMenu} onRetry={props.onRetry} onNext={props.onNext} hasNext={props.hasNext} />}
    </div>
  );
}

function Bucket({ fill, moist }: { fill: number; moist: number }) {
  // 桶里的沙按湿度上色
  const t1 = Math.min(1, Math.max(0, (moist - 0.1) / 0.4));
  const t2 = Math.min(1, Math.max(0, (moist - 0.62) / 0.35));
  const mix = (a: number[], b: number[], t: number) => a.map((v, k) => v + (b[k] - v) * t);
  const c = mix(mix([233, 214, 172], [196, 165, 116], t1), [128, 101, 72], t2);
  const label = moist > 0.62 ? '湿沙' : moist > 0.3 ? '半湿' : '干沙';
  const y = 30 - 22 * fill;
  return (
    <div className="tk-bucket" data-testid="tk-bucket" data-fill={fill.toFixed(2)} aria-label={`桶里 ${Math.round(fill * 100)}% ${label}`}>
      <svg viewBox="0 0 40 36" aria-hidden="true">
        <defs>
          <clipPath id="tk-bucket-clip">
            <path d="M6 8 L34 8 L31 32 L9 32 Z" />
          </clipPath>
        </defs>
        <path d="M8 8 C8 -2, 32 -2, 32 8" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <rect x="0" y={y} width="40" height="40" fill={`rgb(${c.map(Math.round).join(',')})`} clipPath="url(#tk-bucket-clip)" />
        <path d="M6 8 L34 8 L31 32 L9 32 Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <span>{fill > 0.02 ? label : '空桶'}</span>
    </div>
  );
}

function Result(props: { result: DayResult; onMenu: () => void; onRetry: () => void; onNext: () => void; hasNext: boolean }) {
  const r = props.result;
  return (
    <div className="tk-intro tk-result" data-testid="tk-result" data-survived={r.survived ? '1' : '0'} data-stars={r.stars}>
      <div className="tk-card">
        <p className="tk-kicker">{r.survived ? '潮水回头了' : '潮水带走了主塔'}</p>
        <h2>{r.survived ? '守住了' : '城倒了'}</h2>
        <div className="tk-result-stars">
          {[0, 1, 2].map(k => (
            <Star key={k} on={r.stars > k} />
          ))}
        </div>
        <p className="tk-story">
          {r.standing} / {r.total} 座塔还立着。{resultLine(r.survived, r.stars)}
        </p>
        <div className="tk-card-actions">
          <button type="button" className="tk-ghost" onClick={props.onMenu}>
            回到沙滩
          </button>
          <button type="button" className={r.survived && props.hasNext ? 'tk-ghost' : 'tk-primary'} onClick={props.onRetry} data-testid="tk-retry">
            再守一次
          </button>
          {r.survived && props.hasNext && (
            <button type="button" className="tk-primary" onClick={props.onNext} data-testid="tk-next">
              下一天
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export type { HudState };
