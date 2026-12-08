import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { WIDTH, HEIGHT, STEP, STAGES, UPGRADES, createGame, startGame, step, release, capacity, chooseUpgrade, type Difficulty, type Game, type Phase, type UpgradeId, type Vec } from './engine.ts';
import { draw } from './render.ts';
import { PostAudio } from './audio.ts';
import { emptyRecords, readRecords, recordRun, writeRecords, type Records } from './storage.ts';
import './style.css';

type Hud = { phase: Phase; stage: number; hp: number; maxHp: number; orbit: number; capacity: number; heat: number; cooldown: number; pulse: number; score: number; caught: number; returned: number; biggest: number; tutorial: number; kills: number; holding: boolean; choices: UpgradeId[]; upgrades: Game['upgrades']; seconds: number };
function snapshot(g: Game): Hud {
  const p = g.player;
  return { phase: g.phase, stage: g.stage, hp: p.hp, maxHp: p.maxHp, orbit: p.orbit.length, capacity: capacity(g), heat: p.heat, cooldown: p.cooldown, pulse: p.pulseCooldown, score: g.score, caught: g.caught, returned: g.returned, biggest: g.biggest, tutorial: g.tutorial, kills: g.stageKills, holding: p.holding, choices: [...g.choices], upgrades: { ...g.upgrades }, seconds: Math.floor(g.time) };
}
const formatScore = (n: number) => n.toLocaleString('zh-CN');
const DIFFICULTIES: { id: Difficulty; label: string; hint: string }[] = [{ id: 'casual', label: '慢递', hint: '8 格护盾 · 轻松体验' }, { id: 'standard', label: '标快', hint: '6 格护盾 · 标准挑战' }, { id: 'express', label: '特急', hint: '4 格护盾 · 高压速递' }];
function loadRecords() { try { return readRecords(window.localStorage); } catch { return emptyRecords(); } }

export default function ReturnProtocol() {
  const game = useRef<Game>(createGame());
  const canvas = useRef<HTMLCanvasElement>(null);
  const audio = useRef<PostAudio | null>(null);
  const paused = useRef(false);
  const keys = useRef(new Set<string>());
  const control = useRef({ target: null as Vec | null, canvasHold: false, padHold: false, pulse: false, released: false });
  const pointer = useRef<{ id: number; origin: Vec; player: Vec } | null>(null);
  const padPointer = useRef<number | null>(null);
  const persisted = useRef(false);
  const [records, setRecords] = useState<Records>(loadRecords);
  const recordsRef = useRef(records);
  const [hud, setHud] = useState(() => snapshot(game.current));
  const [isPaused, setIsPaused] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  const [sound, setSound] = useState(false);
  const [help, setHelp] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const motion = useRef(reduceMotion);

  function clearInput() {
    keys.current.clear();
    control.current = { target: null, canvasHold: false, padHold: false, pulse: false, released: false };
    pointer.current = null;
    padPointer.current = null;
  }
  function queueRelease() {
    if (!control.current.canvasHold && !control.current.padHold && !keys.current.has('j')) control.current.released = true;
  }
  function endPad(event: ReactPointerEvent<HTMLButtonElement>) {
    if (padPointer.current !== event.pointerId) return;
    padPointer.current = null;
    control.current.padHold = false;
    queueRelease();
  }
  function setPause(value: boolean) {
    clearInput();
    paused.current = value;
    setIsPaused(value);
  }
  function begin() {
    clearInput();
    const next = createGame(Date.now() >>> 0, difficulty);
    startGame(next);
    game.current = next;
    persisted.current = false;
    paused.current = false;
    setIsPaused(false);
    setHelp(false);
    setHud(snapshot(next));
    if (sound) { audio.current!.enabled = true; void audio.current!.unlock(); }
    canvas.current?.focus({ preventScroll: true });
  }
  function selectUpgrade(id: UpgradeId) {
    if (!chooseUpgrade(game.current, id)) return;
    clearInput();
    setHud(snapshot(game.current));
    canvas.current?.focus({ preventScroll: true });
  }
  function toggleSound() {
    const value = !sound;
    setSound(value);
    if (audio.current) { audio.current.enabled = value; if (value) void audio.current.unlock(); }
  }
  useEffect(() => {
    const surface = canvas.current;
    const ctx = surface?.getContext('2d', { alpha: false });
    if (!surface || !ctx) return;
    const soundEngine = new PostAudio();
    audio.current = soundEngine;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    surface.width = WIDTH * dpr;
    surface.height = HEIGHT * dpr;
    let frame = 0;
    let previous = 0;
    let accumulator = 0;
    let displayTimer = 0;
    let visualTime = 0;
    let disposed = false;
    const sync = () => setHud(snapshot(game.current));
    const blur = () => {
      clearInput();
      if (game.current.phase === 'playing') { paused.current = true; setIsPaused(true); }
    };
    const visibility = () => { if (document.hidden) blur(); };
    const keyDown = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('button, input, select, textarea')) return;
      const key = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'w', 'a', 's', 'd', 'j', 'escape', 'p'].includes(key)) e.preventDefault();
      if ((key === 'escape' || key === 'p') && !e.repeat && game.current.phase === 'playing') {
        clearInput(); setHelp(false); paused.current = !paused.current; setIsPaused(paused.current); return;
      }
      if (paused.current || game.current.phase !== 'playing') return;
      keys.current.add(key);
      if (key === ' ' && !e.repeat) control.current.pulse = true;
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(key)) control.current.target = null;
    };
    const keyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      keys.current.delete(key);
      if (key === 'j') queueRelease();
    };
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', visibility);
    if (new URLSearchParams(window.location.search).get('autostart') === '1') { startGame(game.current); sync(); }
    const animate = (now: number) => {
      if (disposed) return;
      const elapsed = previous ? Math.min(0.05, (now - previous) / 1000) : 0;
      previous = now;
      const g = game.current;
      const oldPhase = g.phase;
      if (!paused.current) visualTime += elapsed;
      if (!paused.current && g.phase === 'playing') {
        accumulator += elapsed;
        while (accumulator >= STEP) {
          const input = control.current;
          const k = keys.current;
          if (input.released && g.phase === 'playing') release(g);
          input.released = false;
          step(g, { x: Number(k.has('d') || k.has('arrowright')) - Number(k.has('a') || k.has('arrowleft')), y: Number(k.has('s') || k.has('arrowdown')) - Number(k.has('w') || k.has('arrowup')), target: input.target, holding: input.canvasHold || input.padHold || k.has('j'), pulse: input.pulse });
          input.pulse = false;
          accumulator -= STEP;
        }
      } else accumulator = 0;
      for (const event of new Set(g.events)) soundEngine.play(event, g.player.orbit.length);
      g.events.length = 0;
      soundEngine.tick(g.phase === 'playing' && !paused.current);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(ctx, g, visualTime, motion.current);
      displayTimer += elapsed;
      if (displayTimer >= 0.08 || oldPhase !== g.phase) { sync(); displayTimer = 0; }
      if ((g.phase === 'lost' || g.phase === 'won') && !persisted.current) {
        persisted.current = true;
        const next = recordRun(recordsRef.current, { score: g.score, biggest: g.biggest, returned: g.returned, won: g.phase === 'won' });
        recordsRef.current = next;
        setRecords(next);
        try { setSaveFailed(!writeRecords(window.localStorage, next)); } catch { setSaveFailed(true); }
      }
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', visibility);
      soundEngine.dispose();
      audio.current = null;
    };
  }, []);

  function position(event: ReactPointerEvent<HTMLCanvasElement>): Vec {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width * WIDTH, y: (event.clientY - box.top) / box.height * HEIGHT };
  }
  function pointerDown(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (hud.phase !== 'playing' || paused.current || pointer.current || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    const pos = position(event);
    pointer.current = { id: event.pointerId, origin: pos, player: { x: game.current.player.x, y: game.current.player.y } };
    control.current.canvasHold = padPointer.current === null;
    if (event.pointerType === 'mouse') control.current.target = pos;
  }
  function pointerMove(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (hud.phase !== 'playing' || paused.current) return;
    const pos = position(event);
    if (event.pointerType === 'mouse') control.current.target = pos;
    else if (pointer.current?.id === event.pointerId) {
      const p = pointer.current;
      control.current.target = { x: p.player.x + pos.x - p.origin.x, y: p.player.y + pos.y - p.origin.y };
    }
  }
  function pointerEnd(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (pointer.current?.id !== event.pointerId) return;
    control.current.canvasHold = false;
    pointer.current = null;
    queueRelease();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }
  const playing = hud.phase === 'playing';
  const ended = hud.phase === 'won' || hud.phase === 'lost';
  const hint = hud.cooldown > 0 ? '吸收器冷却中，先移动避开来件。' : hud.heat > 0.75 ? '快过热了！松手退件，让吸收器降温。' : hud.orbit >= 12 ? '现在松手！批量退件伤害 ×1.5。' : hud.tutorial === 0 ? '按住画面吸收来件；拖动或移动鼠标来走位。' : hud.tutorial === 1 ? '收到了！现在松手，把弹药退回寄件人。' : hud.stage >= 3 ? '红色扫描线不能吸收；看到预警就横向避让。' : '攒够 12 件再松手，打出批量退件。空格可紧急签收。';
  const activeUpgrades = UPGRADES.filter(u => hud.upgrades[u.id] > 0);

  return <div className="rp-root">
    <header className="rp-header">
      <div className="rp-brand"><span className="rp-logo" aria-hidden="true">↩</span><div><b>退件协议</b><small>星际邮政 · 拒收业务部</small></div></div>
      <div className="rp-tools">
        <button type="button" onClick={toggleSound} aria-pressed={sound} title="开关合成音效与背景节拍">声音 {sound ? '开' : '关'}</button>
        <button type="button" onClick={() => { const next = !reduceMotion; setReduceMotion(next); motion.current = next; }} aria-pressed={reduceMotion} title="减少背景运动、闪光和屏幕震动">{reduceMotion ? '静稳' : '动效'}</button>
        <button type="button" onClick={() => { if (playing) setPause(true); setHelp(true); }} aria-label="操作说明">?</button>
      </div>
    </header>
    <main className="rp-layout">
      <aside className="rp-editorial">
        <div className="rp-kicker"><span />反向弹幕 / 生存肉鸽</div>
        <h1>你没有枪。<br />你有<span>退件权。</span></h1>
        <p className="rp-lede">整个宇宙都在向你开火。<br />别躲所有子弹。<br /><strong>把它们寄回去。</strong></p>
        <div className="rp-manifesto"><span className="rp-loop-mark" aria-hidden="true">↶</span><div><b>RETURN<br />TO SENDER.</b><small>原路退回 · 运费到付</small></div></div>
        <div className="rp-route">
          <div className="rp-section-label">本次派送路线 <span>{String(hud.stage + 1).padStart(2, '0')} / 06</span></div>
          {STAGES.map((stage, i) => <div key={stage.name} className={`rp-stop ${i === hud.stage ? 'rp-current' : ''} ${i < hud.stage || hud.phase === 'won' ? 'rp-delivered' : ''}`}><span className="rp-stop-dot">{i < hud.stage || hud.phase === 'won' ? '✓' : String(i + 1).padStart(2, '0')}</span><span>{stage.name}</span>{stage.boss && <small>首领</small>}</div>)}
        </div>
        <p className="rp-footnote">没有付费弹药。没有外援。<br />只有对方自己写下的后果。</p>
      </aside>

      <section className="rp-station" aria-label="退件战场">
        <div className="rp-hud">
          <div className="rp-hull"><span className="rp-hud-label">护盾 <b>{hud.hp}/{hud.maxHp}</b></span><div className="rp-shields" aria-label={`护盾 ${hud.hp} / ${hud.maxHp}`}>{Array.from({ length: hud.maxHp }, (_, i) => <i key={i} className={i < hud.hp ? 'rp-filled' : ''} />)}</div></div>
          <div className="rp-score"><span className="rp-hud-label">退件积分</span><b>{String(hud.score).padStart(6, '0')}</b></div>
          <button className="rp-pause" type="button" disabled={!playing || help} onClick={() => setPause(!isPaused)} aria-label={isPaused ? '继续游戏' : '暂停游戏'}>{isPaused ? '▷' : 'Ⅱ'}</button>
        </div>
        <div className="rp-screen" data-phase={hud.phase} data-stage={hud.stage} data-caught={hud.caught} data-returned={hud.returned} data-hp={hud.hp}>
          <canvas ref={canvas} className="rp-canvas" tabIndex={0} aria-label="退件协议战场。鼠标移动走位，按住吸收，松手退件；键盘 WASD 或方向键移动，J 吸收，空格紧急签收，P 暂停。" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd} onLostPointerCapture={pointerEnd} onPointerLeave={event => { if (event.pointerType === 'mouse' && !pointer.current) control.current.target = null; }} onContextMenu={e => e.preventDefault()} />
          {hud.phase === 'ready' && <div className="rp-intro">
            <span className="rp-stamp">本 局 拒 收</span>
            <h2>退件协议<span>RETURN PROTOCOL</span></h2>
            <p>吸住弹幕。松手退件。<br />让寄件人承担全部后果。</p>
            <div className="rp-difficulties" aria-label="选择难度">{DIFFICULTIES.map(d => <button key={d.id} type="button" onClick={() => setDifficulty(d.id)} aria-pressed={difficulty === d.id}>{d.label}</button>)}</div>
            <small>{DIFFICULTIES.find(d => d.id === difficulty)?.hint}</small>
            <button className="rp-start" type="button" onClick={begin}>开始拒收 <span>↗</span></button>
            <div className="rp-intro-bottom">一局约 3–6 分钟 <span>键鼠 / 触屏</span></div>
          </div>}
          {playing && isPaused && !help && <div className="rp-overlay" role="dialog" aria-modal="true" aria-label="已暂停"><div className="rp-dialog"><span className="rp-kicker">业务暂挂</span><h2>宇宙，等一下。</h2><p>来件已经冻结。<br />切出页面时也会自动暂停。</p><button className="rp-start" type="button" onClick={() => { setPause(false); canvas.current?.focus(); }}>继续拒收 <span>↗</span></button><button className="rp-text-button" type="button" onClick={() => setHelp(true)}>查看操作说明</button></div></div>}
          {hud.phase === 'upgrade' && <div className="rp-overlay" role="dialog" aria-modal="true" aria-label="选择升级"><div className="rp-upgrade-panel"><span className="rp-kicker">第 {hud.stage + 1} 封 · 已退妥</span><h2>{STAGES[hud.stage].boss ? '领导已读，且破防。' : '这一批，原路退回。'}</h2><p>护盾已修复 1 格。选一项福利，继续上班。</p><div className="rp-upgrades">{hud.choices.map(id => { const u = UPGRADES.find(item => item.id === id)!; return <button key={id} type="button" onClick={() => selectUpgrade(id)}><span className="rp-upgrade-icon">{u.icon}</span><span><b>{u.name}{hud.upgrades[id] ? ` +${hud.upgrades[id] + 1}` : ''}</b><small>{u.caption}</small><p>{u.description}</p></span><span className="rp-pick-arrow">↗</span></button>; })}</div></div></div>}
          {ended && <div className="rp-overlay" role="dialog" aria-modal="true" aria-label="本局结算"><div className={`rp-dialog rp-result ${hud.phase === 'won' ? 'rp-won' : ''}`}><span className="rp-stamp">{hud.phase === 'won' ? '全 部 退 妥' : '暂 停 营 业'}</span><h2>{hud.phase === 'won' ? <>宇宙安静了。<br />是你退的。</> : <>这次没签收。<br />下次连本带利。</>}</h2><p>{hud.phase === 'won' ? '总局的最后一封信写着：“谢谢，不用回了。”' : `止步于第 ${hud.stage + 1} 封「${STAGES[hud.stage].name}」。没关系，下一班就到。`}</p><div className="rp-result-stats"><div><b>{formatScore(hud.score)}</b><span>本局积分</span></div><div><b>{hud.returned}</b><span>已退件数</span></div><div><b>{hud.biggest}</b><span>最大单次退件</span></div></div><button className="rp-start" type="button" onClick={begin}>再上一个班 <span>↗</span></button><small>{saveFailed ? '浏览器未允许保存，本次记录仅在当前页面保留。' : '战绩已保存在本机。'}</small></div></div>}
          {help && <div className="rp-overlay" role="dialog" aria-modal="true" aria-label="操作说明"><div className="rp-dialog rp-help"><span className="rp-kicker">拒收业务 · 速成培训</span><h2>别躲。先收着。</h2><ol><li><b>按住吸收</b><span>鼠标左键 / J / 手指按住战场。绿色虚线内的来件会进入轨道，同时让弹幕慢下来。</span></li><li><b>松手退回</b><span>自动追踪寄件人。攒到 12 件，整批伤害 ×1.5。别一直按住，过热会强制低伤害退件。</span></li><li><b>走位与急救</b><span>鼠标移动、WASD / 方向键，或单指拖动。空格 /「紧急签收」清理近身来件并短暂无敌，6 秒冷却。</span></li><li><b>红线不能签收</b><span>首领扫描线会提前预警，横向移开。每关修复护盾，再从三件福利中选一件。</span></li></ol><button className="rp-start" type="button" onClick={() => { setHelp(false); if (playing) { setPause(false); canvas.current?.focus(); } }}>明白，拒收去 <span>↗</span></button></div></div>}
        </div>
        <div className="rp-console">
          <div className="rp-charge"><div><span>{hud.cooldown > 0 ? '吸收器冷却' : hud.holding ? '正在签收' : '轨道弹仓'}</span><b className={hud.orbit >= 12 ? 'rp-ready-count' : ''}>{String(hud.orbit).padStart(2, '0')}<small> / {hud.capacity}</small></b></div><div className="rp-heat-track" role="progressbar" aria-label="吸收器温度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hud.heat * 100)}><i style={{ width: `${hud.heat * 100}%`, background: hud.heat > 0.75 ? '#ff846d' : '#b1e7cb' }} /></div></div>
          <button className={`rp-catch-button ${hud.holding ? 'rp-is-holding' : ''}`} type="button" disabled={!playing || isPaused} onPointerDown={e => { if (padPointer.current !== null || e.button !== 0) return; e.preventDefault(); padPointer.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); control.current.padHold = true; control.current.canvasHold = false; }} onPointerUp={endPad} onPointerCancel={endPad} onLostPointerCapture={endPad} onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); control.current.padHold = true; } }} onKeyUp={e => { if (e.key === ' ' || e.key === 'Enter') { control.current.padHold = false; queueRelease(); } }} onBlur={() => { if (padPointer.current === null) { control.current.padHold = false; queueRelease(); } }}>按住吸收 <span>松手退件</span></button>
          <button className="rp-pulse-button" type="button" disabled={!playing || isPaused || hud.pulse > 0} onClick={() => { control.current.pulse = true; canvas.current?.focus({ preventScroll: true }); }}><span>✳</span>{hud.pulse > 0 ? `${hud.pulse.toFixed(1)} 秒` : '紧急签收'}<small>空格 / 点按</small></button>
        </div>
        <div className="rp-hint" aria-live="polite"><span>↳</span>{playing ? hint : hud.phase === 'ready' ? '第一封来件，就是你的第一颗子弹。' : hud.phase === 'upgrade' ? '不是你变强了，是它们更后悔寄了。' : '你的每一次还击，都来自对方。'}</div>
      </section>

      <aside className="rp-ledger">
        <div className="rp-ticket"><div className="rp-section-label">业务回执 <span>↗</span></div><p className="rp-ticket-title">收件人<br /><b>所有寄件人</b></p><div className="rp-ticket-line"><span>寄递方式</span><b>原路退回</b></div><div className="rp-ticket-line"><span>运费承担</span><b>对方到付</b></div><div className="rp-ticket-line"><span>当前来件</span><b>{Math.min(hud.kills, STAGES[hud.stage].count)} / {STAGES[hud.stage].count}</b></div><div className="rp-ticket-divider" /><div className="rp-receipt-number"><span>本局退件 / 件</span><b>{String(hud.returned).padStart(3, '0')}</b></div><div className="rp-barcode" aria-hidden="true" /><small className="rp-ticket-foot">不接受“不接受退件”</small></div>
        <div className="rp-kit"><div className="rp-section-label">员工福利 <span>{activeUpgrades.length} 项</span></div>{activeUpgrades.length ? activeUpgrades.map(u => <div className="rp-kit-item" key={u.id}><span>{u.icon}</span><div><b>{u.name}</b><small>等级 {hud.upgrades[u.id]}</small></div></div>) : <p>每完成一封派送，<br />选择一项协议升级。</p>}</div>
        <div className="rp-record"><span>本机最佳退件积分</span><b>{formatScore(records.best)}</b><small>{records.runs ? `${records.runs} 次出勤 / ${records.wins} 次全退妥` : '你的第一张回执，等你填写。'}</small></div>
        <div className="rp-controls-note"><kbd>W A S D</kbd> / 鼠标走位<br /><kbd>J</kbd> / 按住鼠标吸收<br /><kbd>空格</kbd> 紧急签收 <kbd>P</kbd> 暂停</div>
      </aside>
    </main>
    <footer className="rp-footer"><span>星际邮政不对寄件人的后悔负责。</span><span>全部图形与声音由程序实时生成</span></footer>
  </div>;
}
