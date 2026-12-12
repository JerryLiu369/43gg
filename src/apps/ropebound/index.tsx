import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { CircleHelp, Crosshair, Heart, Pause, RotateCcw, Volume2, VolumeX, X, Zap } from 'lucide-react';
import {
  STAGES,
  WORLD,
  newGame,
  stageProgress,
  startGame,
  step,
  type GameState,
  type Input,
} from './engine.ts';
import { load, record } from './storage.ts';
import './style.css';

type UiMode = 'menu' | 'play' | 'pause' | 'won' | 'lost' | 'help';

type Point = { x: number; y: number };

const COLORS = {
  ink: '#ecf4ff',
  muted: '#8ca4c7',
  cyan: '#7de4ff',
  gold: '#ffd477',
  coral: '#ff7f9f',
};

function drawScene(canvas: HTMLCanvasElement, state: GameState, time: number, reduced = false) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = canvas.clientWidth || 960;
  const height = canvas.clientHeight || 600;
  if (canvas.width !== Math.floor(width * ratio) || canvas.height !== Math.floor(height * ratio)) {
    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
  }
  ctx.setTransform(ratio * width / WORLD.width, 0, 0, ratio * height / WORLD.height, 0, 0);
  ctx.clearRect(0, 0, WORLD.width, WORLD.height);

  const spec = STAGES[state.stage];
  const hue = spec?.hue ?? 188;
  const background = ctx.createLinearGradient(0, 0, WORLD.width, WORLD.height);
  background.addColorStop(0, `hsl(${hue}, 48%, 10%)`);
  background.addColorStop(0.52, '#071329');
  background.addColorStop(1, `hsl(${(hue + 48) % 360}, 42%, 8%)`);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);

  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = `hsla(${hue}, 80%, 75%, .25)`;
  ctx.lineWidth = 1;
  for (let x = 24; x < WORLD.width; x += 48) {
    ctx.beginPath(); ctx.moveTo(x, 50); ctx.lineTo(x, WORLD.height); ctx.stroke();
  }
  for (let y = 58; y < WORLD.height; y += 48) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD.width, y); ctx.stroke();
  }
  ctx.restore();

  // Four quiet loom posts give the arena a physical frame.
  ctx.save();
  ctx.globalAlpha = 0.38;
  for (const p of [[56, 76], [904, 76], [56, 524], [904, 524]]) {
    ctx.fillStyle = '#122744';
    ctx.beginPath(); ctx.arc(p[0], p[1], 18, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `hsla(${hue}, 80%, 70%, .45)`;
    ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p[0], p[1], 12, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();

  if (state.loop && state.loop.length > 2) {
    ctx.save();
    ctx.shadowBlur = 28;
    ctx.shadowColor = COLORS.cyan;
    ctx.fillStyle = 'rgba(86, 211, 255, .11)';
    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = 3;
    ctx.beginPath();
    state.loop.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  if (state.trail.length > 1) {
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.shadowBlur = 18; ctx.shadowColor = COLORS.cyan;
    const gradient = ctx.createLinearGradient(state.trail[0].x, state.trail[0].y, state.player.x, state.player.y);
    gradient.addColorStop(0, 'rgba(125,228,255,.28)'); gradient.addColorStop(1, COLORS.cyan);
    ctx.strokeStyle = gradient; ctx.lineWidth = 5;
    ctx.beginPath();
    state.trail.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.lineTo(state.player.x, state.player.y); ctx.stroke();
    ctx.restore();
    const start = state.trail[0];
    ctx.save(); ctx.fillStyle = COLORS.gold; ctx.shadowBlur = 14; ctx.shadowColor = COLORS.gold;
    ctx.beginPath(); ctx.arc(start.x, start.y, 5 + Math.sin(time * 5) * 1.2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }

  for (const enemy of state.enemies) {
    if (!enemy.alive) continue;
    const wobble = reduced ? 0 : Math.sin(time * 5 + enemy.id) * 1.5;
    ctx.save();
    ctx.translate(enemy.x, enemy.y + wobble);
    ctx.globalAlpha = enemy.stunned > 0 ? .45 : 1;
    ctx.shadowBlur = 15; ctx.shadowColor = enemy.kind === 'mote' ? COLORS.gold : COLORS.coral;
    ctx.fillStyle = enemy.kind === 'mote' ? '#ffd477' : enemy.kind === 'core' ? '#fff0a5' : '#ff5b84';
    if (enemy.kind === 'brute' || enemy.kind === 'core') {
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-enemy.radius * .7, -enemy.radius * .7, enemy.radius * 1.4, enemy.radius * 1.4);
      ctx.rotate(-Math.PI / 4);
      ctx.strokeStyle = enemy.kind === 'core' ? '#fff0a5' : '#ffc4d3'; ctx.lineWidth = enemy.kind === 'core' ? 3 : 2;
      ctx.beginPath(); ctx.arc(0, 0, enemy.radius + (enemy.kind === 'core' ? 10 : 5), 0, Math.PI * 2); ctx.stroke();
      if (enemy.kind === 'core') {
        ctx.strokeStyle = '#ff9bba'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, enemy.radius + 16 + Math.sin(time * 3) * 3, -time, -time + Math.PI * 1.2); ctx.stroke();
      }
    } else {
      ctx.beginPath(); ctx.arc(0, 0, enemy.radius, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff2b4'; ctx.beginPath(); ctx.arc(-3, -3, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  const pulse = state.pulse > 0 ? (1 - state.pulse) * 90 : 0;
  if (pulse) {
    ctx.save(); ctx.globalAlpha = state.pulse; ctx.strokeStyle = COLORS.cyan; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(state.player.x, state.player.y, 28 + pulse, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }

  ctx.save();
  ctx.translate(state.player.x, state.player.y);
  const inv = state.player.invulnerable > 0 && Math.floor(state.player.invulnerable / 5) % 2 === 0;
  ctx.globalAlpha = inv ? .4 : 1;
  ctx.shadowBlur = 26; ctx.shadowColor = COLORS.cyan;
  ctx.fillStyle = '#e7fbff'; ctx.beginPath(); ctx.arc(0, 0, state.player.radius, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = COLORS.cyan; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 21 + Math.sin(time * 4) * 2, time * 1.5, time * 1.5 + Math.PI * 1.4); ctx.stroke();
  ctx.restore();

  if (state.phase === 'menu') {
    ctx.save(); ctx.globalAlpha = .55; ctx.fillStyle = '#020817'; ctx.fillRect(0, 0, WORLD.width, WORLD.height); ctx.restore();
  }
}

function useSound(muted: boolean) {
  const context = useRef<AudioContext | null>(null);
  return useCallback((pitch = 420, duration = 0.07) => {
    if (muted || typeof window === 'undefined') return;
    try {
      const Ctx = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      context.current ??= new Ctx();
      const osc = context.current.createOscillator();
      const gain = context.current.createGain();
      osc.type = 'sine'; osc.frequency.value = pitch;
      gain.gain.setValueAtTime(.0001, context.current.currentTime);
      gain.gain.exponentialRampToValueAtTime(.08, context.current.currentTime + .01);
      gain.gain.exponentialRampToValueAtTime(.0001, context.current.currentTime + duration);
      osc.connect(gain).connect(context.current.destination); osc.start(); osc.stop(context.current.currentTime + duration + .02);
    } catch { /* 浏览器拒绝音频时仍可完整游玩 */ }
  }, [muted]);
}

export default function Ropebound() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const runRef = useRef<GameState>(newGame(43));
  const inputRef = useRef<Input>({ dx: 0, dy: 0 });
  const pointerRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const frameRef = useRef<number | null>(null);
  const [mode, setMode] = useState<UiMode>('menu');
  const [hud, setHud] = useState(() => runRef.current);
  const [save, setSave] = useState(load);
  const [muted, setMuted] = useState(() => load().muted);
  const sound = useSound(muted);
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const start = (stage = 0) => {
    runRef.current = startGame(runRef.current, stage);
    inputRef.current = { dx: 0, dy: 0 };
    setMode('play');
    sound(520, .08);
  };
  const restart = () => start(runRef.current.stage);

  useEffect(() => {
    const canvas = canvasRef.current!;
    let raf = 0;
    let last = performance.now();
    let bank = 0;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const loop = (now: number) => {
      const dt = Math.min(.1, (now - last) / 1000); last = now;
      if (modeRef.current === 'play') {
        bank += dt * 60;
        while (bank >= 1) {
          bank -= 1;
          const current = runRef.current;
          const wasStage = current.stage;
          const wasCaught = current.totalCaught;
          const wasPhase = current.phase;
          step(current, inputRef.current);
          inputRef.current = { ...inputRef.current, close: false };
          if (current.totalCaught > wasCaught) sound(620 + current.totalCaught * 8, .05);
          if (current.stage !== wasStage) sound(860, .16);
          if (current.phase !== wasPhase && (current.phase === 'won' || current.phase === 'lost')) {
            setMode(current.phase);
            if (current.phase === 'won') setSave(record(save, current));
          }
        }
        setHud({ ...runRef.current, player: { ...runRef.current.player }, trail: runRef.current.trail.slice() });
      }
      drawScene(canvas, runRef.current, now / 1000, reduced);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const down = event.type === 'keydown';
      if (['ArrowUp', 'KeyW', 'ArrowDown', 'KeyS', 'ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD', 'Space', 'Escape'].includes(event.code)) event.preventDefault();
      if (event.code === 'Escape' && down && modeRef.current === 'play') { setMode('pause'); return; }
      if (event.code === 'Space' && down && !event.repeat && modeRef.current === 'play') { inputRef.current.close = true; return; }
      if (modeRef.current !== 'play') return;
      const next = { ...inputRef.current };
      if (event.code === 'ArrowUp' || event.code === 'KeyW') next.dy = down ? -1 : 0;
      if (event.code === 'ArrowDown' || event.code === 'KeyS') next.dy = down ? 1 : 0;
      if (event.code === 'ArrowLeft' || event.code === 'KeyA') next.dx = down ? -1 : 0;
      if (event.code === 'ArrowRight' || event.code === 'KeyD') next.dx = down ? 1 : 0;
      inputRef.current = next;
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKey); };
  }, [save, sound]);

  const pointerDirection = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * WORLD.width;
    const y = (event.clientY - rect.top) / rect.height * WORLD.height;
    const p = runRef.current.player;
    const dx = x - p.x; const dy = y - p.y; const length = Math.hypot(dx, dy) || 1;
    inputRef.current = { ...inputRef.current, dx: Math.max(-1, Math.min(1, dx / length)), dy: Math.max(-1, Math.min(1, dy / length)) };
  };
  const stopPointer = (event?: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event && pointerRef.current && event.pointerId !== pointerRef.current.id) return;
    pointerRef.current = null;
    inputRef.current = { ...inputRef.current, dx: 0, dy: 0 };
  };
  const holdDirection = (dx: number, dy: number) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    inputRef.current = { ...inputRef.current, dx, dy };
  };
  const releaseDirection = () => { inputRef.current = { ...inputRef.current, dx: 0, dy: 0 }; };
  const progress = stageProgress(hud);

  return <section className="rb-game">
    <div className="rb-shell">
      <header className="rb-header">
        <div><span className="rb-kicker">43GG / NIGHT LOOM</span><h1>绳界</h1><p>闭环即陷阱 · 反向围猎</p></div>
        <div className="rb-header-actions">
          <button type="button" className="rb-icon" aria-label={muted ? '开启音效' : '关闭音效'} onClick={() => { setMuted(!muted); setSave((old) => ({ ...old, muted: !muted })); }}>
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <button type="button" className="rb-icon" aria-label="玩法说明" onClick={() => setMode(mode === 'help' ? 'menu' : 'help')}><CircleHelp size={18} /></button>
        </div>
      </header>
      <div className="rb-stage-wrap">
        <canvas ref={canvasRef} className="rb-canvas" aria-label="绳界游戏画面"
          onPointerDown={(event) => { if (modeRef.current !== 'play') return; pointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY }; event.currentTarget.setPointerCapture(event.pointerId); pointerDirection(event); }}
          onPointerMove={(event) => { if (pointerRef.current?.id === event.pointerId) pointerDirection(event); }}
          onPointerUp={(event) => stopPointer(event)} onPointerCancel={(event) => stopPointer(event)} />
        <div className="rb-hud" aria-live="polite">
          <div><span>幕 {hud.stage + 1} / {STAGES.length}</span><strong>{STAGES[hud.stage]?.name}</strong></div>
          <div className="rb-progress"><span>捕获 {progress.caught} / {progress.quota}</span><i><b style={{ width: `${Math.min(100, progress.caught / progress.quota * 100)}%` }} /></i></div>
          <div className="rb-score"><span>回响</span><strong>{hud.score.toString().padStart(5, '0')}</strong></div>
          <div className="rb-lives" aria-label={`剩余 ${hud.lives} 条命`}>{[0, 1, 2].map((i) => <Heart key={i} size={17} fill={i < hud.lives ? COLORS.coral : 'transparent'} />)}</div>
        </div>
        {mode === 'play' && <div className="rb-message">{hud.message}</div>}
        {mode === 'play' && <div className="rb-touch-controls" aria-label="触控方向键">
          <button type="button" aria-label="向上" onPointerDown={holdDirection(0, -1)} onPointerUp={releaseDirection} onPointerCancel={releaseDirection}>▲</button>
          <button type="button" aria-label="向左" onPointerDown={holdDirection(-1, 0)} onPointerUp={releaseDirection} onPointerCancel={releaseDirection}>◀</button>
          <button type="button" aria-label="向右" onPointerDown={holdDirection(1, 0)} onPointerUp={releaseDirection} onPointerCancel={releaseDirection}>▶</button>
          <button type="button" aria-label="向下" onPointerDown={holdDirection(0, 1)} onPointerUp={releaseDirection} onPointerCancel={releaseDirection}>▼</button>
        </div>}
        {mode === 'play' && <button type="button" className="rb-close" aria-label="收束线圈" onClick={() => { inputRef.current.close = true; sound(740, .08); }}><Zap size={17} fill="currentColor" />收束</button>}
        {mode === 'play' && <button type="button" className="rb-pause" aria-label="暂停" onClick={() => setMode('pause')}><Pause size={17} /></button>}
        {(mode === 'menu' || mode === 'help' || mode === 'pause' || mode === 'won' || mode === 'lost') && <div className="rb-modal-layer">
          {mode === 'menu' && <div className="rb-card rb-menu-card"><span className="rb-card-mark">◌</span><h2>把线画回自己</h2><p>移动会留下光线。绕出一块足够大的区域，再回到金色起点，圈内的追光兽会被一笔缝住。</p><div className="rb-rule-row"><span><Crosshair size={17} />敌人会追你</span><span><Zap size={17} />闭环才得分</span></div><button type="button" className="rb-primary" onClick={() => start(save.unlocked)}>开始织网</button><small>方向键 / WASD · 空格收束 · 触屏拖动</small></div>}
          {mode === 'help' && <div className="rb-card"><button type="button" className="rb-card-close" aria-label="关闭说明" onClick={() => setMode('menu')}><X size={18} /></button><span className="rb-card-mark">✦</span><h2>织法手册</h2><p><b>1 · 走线</b>　方向键、WASD 或在画布上拖动。线迹会短暂缠住碰到它的追光兽。</p><p><b>2 · 闭环</b>　回到金色起点，或按“收束”，把线围出的区域变成陷阱。圈越大，回响越厚。</p><p><b>3 · 冒险</b>　空圈也会保留一次回响。被撞散会丢一条命，但每一幕都会重新排布。</p><button type="button" className="rb-primary" onClick={() => setMode('menu')}>知道了</button></div>}
          {mode === 'pause' && <div className="rb-card"><span className="rb-card-mark">Ⅱ</span><h2>线还在空中</h2><p>当前进度已冻结。把呼吸交给下一次闭环。</p><button type="button" className="rb-primary" onClick={() => setMode('play')}>继续织网</button><button type="button" className="rb-secondary" onClick={() => setMode('menu')}>回到起点</button></div>}
          {mode === 'won' && <div className="rb-card"><span className="rb-card-mark">✦</span><h2>织日完成</h2><p>你用 {hud.score} 点回响，把四座天井缝成一片白昼。</p><strong className="rb-final-score">{hud.score.toString().padStart(5, '0')}</strong><button type="button" className="rb-primary" onClick={() => start(0)}>再织一次</button></div>}
          {mode === 'lost' && <div className="rb-card"><span className="rb-card-mark">×</span><h2>光线断了</h2><p>最后一条命被追光兽撞散。短线更快，长线更贪。</p><button type="button" className="rb-primary" onClick={restart}><RotateCcw size={17} />重新织网</button></div>}
        </div>}
      </div>
      <footer className="rb-footer"><span><i />本地记录 · 最高回响 {save.best}</span><span>第 {hud.stage + 1} 幕　{STAGES[hud.stage]?.subtitle}</span></footer>
    </div>
  </section>;
}
