// 《回澜》覆盖层：主菜单、玩法手册、暂停、潮信选择、胜负结算。

import { BookOpen, Play, RotateCcw, Sparkles, Waves, X } from 'lucide-react';
import { BOONS } from '../engine/content.ts';
import type { BoonId, HudSnapshot } from '../engine/types.ts';
import type { HuiLanMeta } from '../storage.ts';

// ---- 玩法手册（根级全屏弹窗） ---------------------------------------------

export function HowToModal(props: { onClose: () => void }): React.ReactElement {
  return (
    <div className="hl-modal-backdrop" data-testid="howto-overlay" onClick={props.onClose}>
      <div className="hl-modal" role="dialog" aria-label="玩法说明" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="hl-modal-close" onClick={props.onClose} aria-label="关闭" data-testid="howto-close">
          <X size={20} />
        </button>
        <h2>回澜 · 澜诀</h2>
        <div className="hl-howto-grid">
          <section>
            <h3>目标</h3>
            <p>
              墨汁从池底的<b>墨眼</b>渗出，墨影要扑灭池中的<b>荷灯</b>。你是一尾银鱼：封住每一座墨眼（波峰命中三次），并至少保住一盏荷灯，就能守住这一更。五更之后，还有无尽夜。
            </p>
          </section>
          <section>
            <h3>一波三用，也有代价</h3>
            <p>
              摆尾放出的涟漪是真实的波：它能<b>洗去墨汁</b>、<b>震散墨影</b>、<b>封住墨眼</b>，也会<b>推动荷灯</b>。绕到荷灯的另一侧放波，才能把它推上发光的莲台；乱按波，反而会把灯推进墨里。
            </p>
          </section>
          <section>
            <h3>反射与干涉</h3>
            <p>
              波在池岸、荷叶与岩石上反射。两列波相遇时，波峰叠加成更强的澜，峰谷相抵则平息。贴着障碍放波，让回波与下一道波在墨眼处叠加——这是击穿墨甲的关键。石磬被波鸣响后会激起更强的共鸣波。
            </p>
          </section>
          <section>
            <h3>墨影图鉴</h3>
            <ul>
              <li><b>墨蚪</b>：成群游向荷灯，一道强澜即可震散。</li>
              <li><b>墨鳗</b>：瞄准后直线冲锋，看到红色虚线就横移躲开。</li>
              <li><b>墨蟾</b>：披甲，普通波峰只能推动它；用共鸣波或双波叠加的强澜破甲，它鼓腹时会泼墨。</li>
              <li><b>墨兽</b>：五更首领。封住它身边两座墨眼可震裂墨甲、逼它睁眼；只有睁眼时，强澜才能伤它。</li>
            </ul>
          </section>
          <section>
            <h3>操作</h3>
            <ul>
              <li>桌面：<kbd>W A S D</kbd> / 方向键游动，<kbd>空格</kbd> / <kbd>J</kbd> 摆尾，<kbd>Shift</kbd> / <kbd>K</kbd> 疾游，<kbd>P</kbd> 暂停，<kbd>R</kbd> 重开本更。点击水面也可摆尾。</li>
              <li>触屏：左下摇杆游动，右下「摆尾」「疾游」按钮；点按水面同样摆尾。</li>
              <li>疾游期间短暂无敌，鳞甲可抵挡伤害；月露回复潮力。</li>
            </ul>
          </section>
          <section>
            <h3>潮信</h3>
            <p>每守住一更，三选一获得一则潮信，改变波、灯、鱼与资源的运作方式。构筑不同，打法不同。</p>
          </section>
        </div>
        <button type="button" className="hl-btn hl-btn-primary hl-modal-ok" onClick={props.onClose}>
          知道了
        </button>
      </div>
    </div>
  );
}

// ---- 主菜单 ---------------------------------------------------------------

export function MenuOverlay(props: {
  meta: HuiLanMeta;
  onStart: () => void;
  onHowTo: () => void;
}): React.ReactElement {
  return (
    <div className="hl-overlay hl-menu" data-testid="menu-overlay">
      <div className="hl-menu-card">
        <div className="hl-menu-kicker">墨池夜澜 · 推波护灯</div>
        <h1 className="hl-title">
          <span>回</span>
          <span>澜</span>
        </h1>
        <p className="hl-menu-desc">
          一尾银鱼，满池墨色。<br />
          摆尾成波，把荷灯一盏盏送回莲台。
        </p>
        <div className="hl-menu-actions">
          <button type="button" className="hl-btn hl-btn-primary hl-btn-big" onClick={props.onStart} data-testid="start-button">
            <Play size={20} /> 开始守夜
          </button>
          <button type="button" className="hl-btn hl-btn-ghost" onClick={props.onHowTo} data-testid="howto-button">
            <BookOpen size={17} /> 玩法与图鉴
          </button>
        </div>
        <div className="hl-menu-meta">
          {props.meta.bestScore > 0 && <span>最佳 {props.meta.bestScore.toLocaleString('zh-CN')} 分</span>}
          {props.meta.bestWatch >= 5 ? (
            <span>已守到天明</span>
          ) : props.meta.bestWatch > 0 ? (
            <span>最远第 {props.meta.bestWatch} 更</span>
          ) : (
            <span>五更 + 无尽夜 · 桌面 / 触屏</span>
          )}
        </div>
      </div>
    </div>
  );
}

// ---- 暂停 -----------------------------------------------------------------

export function PauseOverlay(props: {
  onResume: () => void;
  onRestart: () => void;
  onHowTo: () => void;
}): React.ReactElement {
  return (
    <div className="hl-overlay hl-pause" data-testid="pause-overlay">
      <div className="hl-dialog">
        <h2>夜澜暂歇</h2>
        <div className="hl-dialog-actions">
          <button type="button" className="hl-btn hl-btn-primary" onClick={props.onResume} data-testid="resume-button">
            <Play size={18} /> 继续
          </button>
          <button type="button" className="hl-btn" onClick={props.onRestart} data-testid="restart-button">
            <RotateCcw size={17} /> 重开本更
          </button>
          <button type="button" className="hl-btn hl-btn-ghost" onClick={props.onHowTo}>
            <BookOpen size={16} /> 玩法
          </button>
        </div>
        <p className="hl-dialog-hint">也可使用左上角返回按钮回到大厅，进度只保存在本机。</p>
      </div>
    </div>
  );
}

// ---- 潮信三选一 -----------------------------------------------------------

export function BoonOverlay(props: { hud: HudSnapshot; onChoose: (id: BoonId) => void }): React.ReactElement {
  return (
    <div className="hl-overlay hl-boon" data-testid="boon-overlay">
      <div className="hl-boon-head">
        <Sparkles size={20} />
        <h2>潮信降临</h2>
        <p>三择其一，带入下一夜</p>
      </div>
      <div className="hl-boon-cards">
        {props.hud.boonChoices.map((id) => {
          const b = BOONS.find((x) => x.id === id);
          if (!b) return null;
          return (
            <button
              type="button"
              key={id}
              className="hl-boon-card"
              data-testid={`boon-${id}`}
              onClick={() => props.onChoose(id)}
            >
              <span className="hl-boon-card-icon">{b.icon}</span>
              <span className="hl-boon-card-name">{b.name}</span>
              <span className="hl-boon-card-desc">{b.desc}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---- 结算（胜利 / 失败） --------------------------------------------------

export function EndOverlay(props: {
  hud: HudSnapshot;
  onRetryWatch: () => void;
  onNewRun: () => void;
  onEndless: () => void;
}): React.ReactElement | null {
  const r = props.hud.result;
  if (!r) return null;
  const won = r.won;
  return (
    <div className={`hl-overlay hl-end ${won ? 'is-win' : 'is-lose'}`} data-testid={won ? 'victory-panel' : 'gameover-panel'}>
      <div className="hl-dialog hl-end-dialog">
        <div className="hl-end-icon">{won ? <Waves size={34} /> : <Sparkles size={30} />}</div>
        <h2>{won ? '五更尽，墨池复明' : '墨色吞池'}</h2>
        <p className="hl-end-reason">{r.reason}</p>
        <div className="hl-end-stats">
          <div><b>{r.score.toLocaleString('zh-CN')}</b><span>总分</span></div>
          <div><b>{r.watch}</b><span>{r.endless ? '无尽夜数' : '到达更次'}</span></div>
          <div><b>{r.kills}</b><span>墨影溃散</span></div>
          <div><b>{r.saved}</b><span>荷灯归台</span></div>
        </div>
        <div className="hl-dialog-actions">
          {won && !r.endless && (
            <button type="button" className="hl-btn hl-btn-primary hl-btn-big" onClick={props.onEndless} data-testid="endless-button">
              <Waves size={19} /> 进入无尽夜
            </button>
          )}
          {!won && (
            <button type="button" className="hl-btn hl-btn-primary" onClick={props.onRetryWatch} data-testid="retry-watch-button">
              <RotateCcw size={18} /> 再战本更
            </button>
          )}
          <button type="button" className={won ? 'hl-btn' : 'hl-btn hl-btn-ghost'} onClick={props.onNewRun} data-testid="new-run-button">
            <Sparkles size={17} /> 新开一局
          </button>
        </div>
        {!won && <p className="hl-dialog-hint">失手后立刻换个位置再试：先稳灯，再封眼。</p>}
      </div>
    </div>
  );
}
