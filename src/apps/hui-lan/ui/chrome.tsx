// 《回澜》游戏内框架：顶栏、状态条、教学横幅、触屏控制台、桌面侧栏。
// 纯展示 + 控件回调，不直接接触模拟核心。

import { useRef, useState } from 'react';
import { HelpCircle, Pause, Volume2, VolumeX, Zap } from 'lucide-react';
import type { BoonId, HudSnapshot } from '../engine/types.ts';
import { BOONS } from '../engine/content.ts';

export interface Controls {
  setMove: (x: number, y: number) => void;
  pulse: () => void;
  dash: () => void;
}

// ---- 顶栏 -----------------------------------------------------------------

export function TopBar(props: {
  hud: HudSnapshot;
  onPause: () => void;
  onMute: () => void;
  onHelp: () => void;
}): React.ReactElement {
  const { hud } = props;
  const inGame = hud.phase === 'playing' || hud.phase === 'paused' || hud.phase === 'boon';
  return (
    <div className="hl-topbar">
      <div className="hl-brand">
        <span className="hl-brand-mark">澜</span>
        <span className="hl-brand-name">回澜</span>
        {inGame && (
          <span className="hl-brand-sub">
            {hud.night} · {hud.watchName}
            {hud.endless ? ' · 无尽' : ''}
          </span>
        )}
      </div>
      {inGame && (
        <div className="hl-objectives">
          <span className="hl-chip" data-testid="stat-vents" title="墨眼封印">
            <i className="hl-dot hl-dot-vent" />
            {hud.ventsSealed}/{hud.ventsTotal}
          </span>
          <span className="hl-chip" data-testid="stat-lanterns" title="荷灯存活">
            <i className="hl-dot hl-dot-lantern" />
            {hud.lanternsAlive}/{hud.lanternsTotal}
          </span>
          {hud.bossHp >= 0 && (
            <span className="hl-bossbar" data-testid="boss-bar" title="墨兽">
              <i style={{ width: `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%` }} />
            </span>
          )}
        </div>
      )}
      <div className="hl-topright">
        {inGame && (
          <span className="hl-score" data-testid="stat-score">
            {hud.score.toLocaleString('zh-CN')}
          </span>
        )}
        <button
          type="button"
          className="hl-iconbtn"
          onClick={props.onHelp}
          aria-label="玩法说明"
          data-testid="help-button"
        >
          <HelpCircle size={19} />
        </button>
        <button
          type="button"
          className="hl-iconbtn"
          onClick={props.onMute}
          aria-label={hud.muted ? '取消静音' : '静音'}
          data-testid="mute-button"
        >
          {hud.muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
        </button>
        {inGame && (
          <button
            type="button"
            className="hl-iconbtn"
            onClick={props.onPause}
            aria-label="暂停"
            data-testid="pause-button"
          >
            <Pause size={19} />
          </button>
        )}
      </div>
    </div>
  );
}

// ---- 池塘内状态（鳞 / 潮力 / 澜数） ---------------------------------------

export function Vitals(props: { hud: HudSnapshot }): React.ReactElement {
  const { hud } = props;
  const energyPct = Math.max(0, Math.min(100, (hud.energy / hud.maxEnergy) * 100));
  return (
    <div className="hl-vitals" data-testid="hud-vitals">
      <div className="hl-hearts" data-testid="hp-row" aria-label={`鳞甲 ${hud.hp}/${hud.maxHp}`}>
        {Array.from({ length: hud.maxHp }).map((_, i) => (
          <span key={i} className={i < hud.hp ? 'hl-heart on' : 'hl-heart'}>
            ◆
          </span>
        ))}
        {hud.shield > 0 && (
          <span className="hl-shield" title="护鳞盾">
            ◊{hud.shield}
          </span>
        )}
      </div>
      <div className="hl-energy" title="潮力">
        <i data-testid="energy-fill" style={{ width: `${energyPct}%` }} />
      </div>
      <div className="hl-vitals-row">
        <span className="hl-pulses" data-testid="stat-pulses">
          澜 {hud.pulses}
        </span>
        <span className={hud.dashCd <= 0.02 ? 'hl-dash ready' : 'hl-dash'} data-testid="dash-status">
          <Zap size={12} />
          {hud.dashCd <= 0.02 ? '疾游就绪' : '疾游蓄力'}
        </span>
      </div>
    </div>
  );
}

// ---- 更次横幅 -------------------------------------------------------------

export function Banner(props: { hud: HudSnapshot }): React.ReactElement | null {
  const { hud } = props;
  if (hud.phase !== 'playing' || !hud.bannerTitle) return null;
  const fadeStart = 5.2;
  const opacity = hud.bannerT < fadeStart ? 1 : Math.max(0, 1 - (hud.bannerT - fadeStart) / 1.3);
  return (
    <div className="hl-banner" style={{ opacity }} data-testid="watch-banner">
      <h2>{hud.bannerTitle}</h2>
      <p>{hud.bannerSub}</p>
    </div>
  );
}

// ---- 触屏控制台 -----------------------------------------------------------

export function TouchDeck(props: { controls: Controls }): React.ReactElement {
  const knobRef = useRef<HTMLDivElement | null>(null);
  const activePointer = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const updateFromEvent = (clientX: number, clientY: number, base: HTMLElement) => {
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const max = rect.width * 0.36;
    const len = Math.hypot(dx, dy);
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    setKnob({ x: dx, y: dy });
    props.controls.setMove(dx / max, dy / max);
  };

  return (
    <div className="hl-deck" data-testid="touch-deck">
      <div
        className="hl-joystick"
        data-testid="joystick"
        onPointerDown={(e) => {
          e.preventDefault();
          activePointer.current = e.pointerId;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          updateFromEvent(e.clientX, e.clientY, e.currentTarget);
        }}
        onPointerMove={(e) => {
          if (activePointer.current !== e.pointerId) return;
          updateFromEvent(e.clientX, e.clientY, e.currentTarget);
        }}
        onPointerUp={(e) => {
          if (activePointer.current !== e.pointerId) return;
          activePointer.current = null;
          setKnob({ x: 0, y: 0 });
          props.controls.setMove(0, 0);
        }}
        onPointerCancel={() => {
          activePointer.current = null;
          setKnob({ x: 0, y: 0 });
          props.controls.setMove(0, 0);
        }}
      >
        <div ref={knobRef} className="hl-joystick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
      <div className="hl-deck-actions">
        <button
          type="button"
          className="hl-btn hl-btn-dash"
          data-testid="dash-button"
          onPointerDown={(e) => {
            e.preventDefault();
            props.controls.dash();
          }}
        >
          疾游
        </button>
        <button
          type="button"
          className="hl-btn hl-btn-pulse"
          data-testid="pulse-button"
          onPointerDown={(e) => {
            e.preventDefault();
            props.controls.pulse();
          }}
        >
          摆尾
        </button>
      </div>
    </div>
  );
}

// ---- 手机端池塘下方信息条 -------------------------------------------------

export function CompactInfo(props: { hud: HudSnapshot }): React.ReactElement {
  const { hud } = props;
  let objective = `封住墨眼 ${hud.ventsSealed}/${hud.ventsTotal}，把荷灯推上莲台`;
  if (hud.bossHp >= 0) objective = '封住两角墨眼震裂墨甲；墨兽睁眼时把强澜送进它眼里';
  else if (hud.ventsSealed >= hud.ventsTotal) objective = '墨眼已封，守住荷灯到天明';
  const danger = hud.lanternsAlive < hud.lanternsTotal;
  return (
    <div className="hl-compact-info" data-testid="compact-info">
      <span className="hl-ci-obj">{objective}</span>
      {danger && <span className="hl-ci-warn">有荷灯将熄，贴近摆尾可复明</span>}
    </div>
  );
}

// ---- 桌面侧栏 -------------------------------------------------------------

export function SidePanel(props: {
  hud: HudSnapshot;
  ownedBoons: BoonId[];
  onHelp: () => void;
}): React.ReactElement {
  const { hud } = props;
  const inRun = hud.phase === 'playing' || hud.phase === 'paused' || hud.phase === 'boon';
  return (
    <aside className="hl-side" data-testid="side-panel">
      {!inRun ? (
        <div className="hl-side-block">
          <h3>如何守池</h3>
          <p>
            你是墨池里的一尾银鱼。<b>游到位置，摆尾成波</b>：波峰洗去墨汁、震散墨影、封住墨眼，也会推动荷灯。
          </p>
          <p>
            绕到荷灯<b>另一侧</b>放波，才能把它推上发光莲台。波在池岸与荷叶上<b>反射</b>，两波相遇会<b>干涉叠加</b>——贴墙放波，让回波与新波叠成强澜。
          </p>
          <p className="hl-side-keys">
            <span><kbd>W A S D</kbd> / 方向键 游动</span>
            <span><kbd>空格</kbd> / <kbd>J</kbd> 摆尾放澜</span>
            <span><kbd>Shift</kbd> / <kbd>K</kbd> 疾游</span>
            <span><kbd>P</kbd> 暂停 · <kbd>R</kbd> 重开本更</span>
          </p>
          <button type="button" className="hl-btn hl-btn-ghost" onClick={props.onHelp}>
            完整玩法与敌人图鉴
          </button>
        </div>
      ) : (
        <>
          <div className="hl-side-block">
            <h3>本更目标</h3>
            <ul className="hl-goals">
              <li className={hud.ventsSealed >= hud.ventsTotal ? 'done' : ''}>
                封住全部墨眼（{hud.ventsSealed}/{hud.ventsTotal}）
              </li>
              <li className={hud.lanternsAlive <= 0 ? 'bad' : hud.lanternsAnchored >= hud.lanternsTotal ? 'done' : ''}>
                荷灯存活 {hud.lanternsAlive}/{hud.lanternsTotal} · 归台 {hud.lanternsAnchored}
              </li>
              {hud.bossHp >= 0 && <li className="bad">墨兽睁眼时，把强澜送进它的眼</li>}
            </ul>
          </div>
          <div className="hl-side-block">
            <h3>潮信</h3>
            {props.ownedBoons.length === 0 ? (
              <p className="hl-muted">每守住一更，可在三则潮信中择一强化。</p>
            ) : (
              <BoonList ids={props.ownedBoons} />
            )}
          </div>
          <div className="hl-side-block hl-side-tip">
            <h3>澜诀</h3>
            <p>别在荷灯与墨眼之间乱放波——同一道波，救灯也可能把灯推进墨里。</p>
          </div>
        </>
      )}
    </aside>
  );
}

export function BoonList(props: { ids: BoonId[] }): React.ReactElement {
  if (props.ids.length === 0) return <p className="hl-muted">尚无潮信。</p>;
  return (
    <ul className="hl-boon-list">
      {props.ids.map((id) => {
        const b = BOONS.find((x) => x.id === id);
        if (!b) return null;
        return (
          <li key={id} title={b.desc}>
            <span className="hl-boon-icon">{b.icon}</span>
            <span>{b.name}</span>
          </li>
        );
      })}
    </ul>
  );
}
