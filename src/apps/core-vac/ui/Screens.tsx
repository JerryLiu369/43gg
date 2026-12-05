import React, { useState } from 'react';
import {
  Bomb,
  BookOpen,
  Boxes,
  Drill,
  Droplets,
  Flame,
  Fuel,
  Gauge,
  HardHat,
  Keyboard,
  Magnet,
  Music,
  PackagePlus,
  Rocket,
  ShieldCheck,
  Sparkles,
  Vibrate,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import { CODEX } from '../game/codex.ts';
import { BOSS_FLOOR, FLOORS } from '../game/floors.ts';
import { offerPrice } from '../game/run.ts';
import { DIFFICULTIES } from '../game/types.ts';
import type { Difficulty, RunState } from '../game/types.ts';
import { HEAL_AMOUNT, HEAL_PRICE, REROLL_PRICE, UPGRADE_BY_ID, deriveStats } from '../game/upgrades.ts';
import type { UpgradeId } from '../game/upgrades.ts';
import { tankColor } from '../render/renderer.ts';
import type { Session, Snapshot } from '../session.ts';
import { MATERIALS } from '../sim/materials.ts';

export type Modal = 'codex' | 'help' | null;

const ICONS: Record<UpgradeId, typeof Boxes> = {
  tank: Boxes,
  slot: PackagePlus,
  turbine: Wind,
  nozzle: Gauge,
  jet: Rocket,
  suit: HardHat,
  asbestos: Flame,
  rubber: ShieldCheck,
  drill: Drill,
  flint: Sparkles,
  accelerant: Fuel,
  blaster: Bomb,
  magnet: Magnet,
  filter: Droplets,
};

export function clock(ticks: number): string {
  const s = Math.floor(ticks / 60);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function Toggles({ session, snap }: { session: Session; snap: Snapshot }) {
  const { sound, music, shake } = snap.meta;
  return (
    <div className="cv-toggles">
      <button type="button" className="cv-chip" aria-pressed={sound} onClick={() => session.setOption('sound', !sound)}>
        {sound ? <Volume2 size={15} /> : <VolumeX size={15} />}音效
      </button>
      <button type="button" className="cv-chip" aria-pressed={music} onClick={() => session.setOption('music', !music)}>
        <Music size={15} />音乐
      </button>
      <button type="button" className="cv-chip" aria-pressed={shake} onClick={() => session.setOption('shake', !shake)}>
        <Vibrate size={15} />震屏
      </button>
    </div>
  );
}

export function Title({ session, snap, open }: { session: Session; snap: Snapshot; open: (m: Modal) => void }) {
  const [confirm, setConfirm] = useState(false);
  const meta = snap.meta;
  const saved = snap.saved;
  const fresh = !meta.tutorialDone && !saved;
  const start = () => {
    if (saved && !confirm) {
      setConfirm(true);
      return;
    }
    session.newRun();
  };
  return (
    <div className="cv-title">
      <div className="cv-title-head">
        <span className="cv-ribbon">深层清洁公司 · 外包招募中</span>
        <h1 className="cv-logo">地心吸尘员</h1>
        <p className="cv-tagline">整个地下都是活的沙、水、油、火。<br />你有一台背包：吸什么，就能喷什么。</p>
      </div>
      <div className="cv-menu">
        {saved && (
          <button type="button" className="cv-btn cv-primary" data-testid="cv-resume" onClick={() => session.resumeRun()}>
            继续上班
            <small>
              {saved.shop ? '售货机前' : `第 ${saved.run.floor + 1} 层 · ${FLOORS[saved.run.floor]!.name}`} · {DIFFICULTIES[saved.run.difficulty].name}
            </small>
          </button>
        )}
        {fresh && (
          <button type="button" className="cv-btn cv-primary" data-testid="cv-train" onClick={() => session.startTutorial()}>
            岗前培训
            <small>两分钟上手，推荐新员工</small>
          </button>
        )}
        <button type="button" className={`cv-btn ${!saved && !fresh ? 'cv-primary' : ''}`} data-testid="cv-new" onClick={start}>
          {confirm ? '确定放弃存档，重新下井' : '开始下井'}
          {!confirm && <small>六层地底，一条命，深处有东西很饿</small>}
        </button>
        <div className="cv-seg" role="radiogroup" aria-label="难度">
          {(Object.keys(DIFFICULTIES) as Difficulty[]).map((d) => (
            <button key={d} type="button" role="radio" aria-checked={meta.difficulty === d} onClick={() => session.setDifficulty(d)}>
              {DIFFICULTIES[d].name}
            </button>
          ))}
        </div>
        <p className="cv-note">{DIFFICULTIES[meta.difficulty].blurb}</p>
        <div className="cv-row">
          <button type="button" className="cv-chip" data-testid="cv-codex" onClick={() => open('codex')}>
            <BookOpen size={15} />图鉴 {meta.discoveries.length}/{CODEX.length}
          </button>
          <button type="button" className="cv-chip" onClick={() => open('help')}>
            <Keyboard size={15} />操作
          </button>
          {!fresh && (
            <button type="button" className="cv-chip" data-testid="cv-train" onClick={() => session.startTutorial()}>
              <HardHat size={15} />培训
            </button>
          )}
        </div>
        <Toggles session={session} snap={snap} />
        {meta.bestFloor > 0 && (
          <p className="cv-record">
            最深到过第 {meta.bestFloor} 层
            {meta.wins > 0 && ` · 通关 ${meta.wins} 次 · 最快 ${clock(meta.bestTicks)}`}
          </p>
        )}
      </div>
    </div>
  );
}

function TankRow({ run }: { run: RunState }) {
  const cap = deriveStats(run.upgrades).tankCap;
  return (
    <div className="cv-carry">
      {run.tanks.map((t, i) => (
        <span key={i} style={{ '--mat': tankColor(t.mat) } as React.CSSProperties}>
          <i />
          {t.amount > 0 ? `${MATERIALS[t.mat]!.name} ${Math.round((t.amount / cap) * 100)}%` : '空罐'}
        </span>
      ))}
    </div>
  );
}

export function ShopScreen({ session, snap }: { session: Session; snap: Snapshot }) {
  const run = snap.run!;
  const shop = snap.shop!;
  const stats = deriveStats(run.upgrades);
  const next = FLOORS[run.floor]!;
  return (
    <div className="cv-scrim">
      <div className="cv-panel cv-shop" data-testid="cv-shop">
        <header className="cv-shop-head">
          <div>
            <span className="cv-ribbon">第 {run.floor} 层清扫完毕</span>
            <h2 className="cv-h">员工自动售货机</h2>
          </div>
          <div className="cv-wallet">
            <div className="cv-gold">
              <span className="cv-coin" aria-hidden />
              {Math.floor(run.gold)}
            </div>
            <div className="cv-wallet-hp">
              生命 {run.hp}/{stats.maxHp}
            </div>
          </div>
        </header>
        <div className="cv-offers">
          {shop.offers.length === 0 && <p className="cv-text">这一批卖空了。</p>}
          {shop.offers.map((id) => {
            const u = UPGRADE_BY_ID[id];
            const level = run.upgrades[id] ?? 0;
            const price = offerPrice(run, id);
            const Icon = ICONS[id];
            return (
              <button key={id} type="button" className="cv-offer" data-testid={`cv-offer-${id}`} disabled={run.gold < price} onClick={() => session.buy(id)}>
                <span className="cv-offer-icon">
                  <Icon size={26} />
                </span>
                <span className="cv-offer-body">
                  <b>{u.name}</b>
                  <span>{u.desc}</span>
                  {u.max > 1 && (
                    <span className="cv-pips" aria-label={`已有 ${level} 级，上限 ${u.max} 级`}>
                      {Array.from({ length: u.max }, (_, i) => (
                        <i key={i} data-on={i < level ? '1' : '0'} />
                      ))}
                    </span>
                  )}
                </span>
                <span className="cv-price">
                  <span className="cv-coin" aria-hidden />
                  {price}
                </span>
              </button>
            );
          })}
        </div>
        <div className="cv-row">
          {run.floor === BOSS_FLOOR ? (
            <span className="cv-free">下一层进场前免费体检，生命回满</span>
          ) : (
            <button type="button" className="cv-chip" disabled={shop.healed || run.gold < HEAL_PRICE || run.hp >= stats.maxHp} onClick={() => session.heal()}>
              {shop.healed ? '罐头已吃完' : `能量罐头 +${HEAL_AMOUNT} 生命 · ${HEAL_PRICE} 金`}
            </button>
          )}
          <button type="button" className="cv-chip" disabled={run.gold < REROLL_PRICE} onClick={() => session.reroll()}>
            换一批 · {REROLL_PRICE} 金
          </button>
        </div>
        <div className="cv-next">
          <b>
            下一层：{next.name}
          </b>
          <span>{next.brief}</span>
          <TankRow run={run} />
        </div>
        <div className="cv-row">
          <button type="button" className="cv-btn cv-primary cv-wide" data-testid="cv-descend" onClick={() => session.descend()}>
            下井
          </button>
          <button type="button" className="cv-chip" onClick={() => session.toTitle()}>
            先下班（进度保留）
          </button>
        </div>
      </div>
    </div>
  );
}

export function Report({ session, snap }: { session: Session; snap: Snapshot }) {
  const run = snap.run!;
  const won = snap.phase === 'victory';
  const rows: Array<[string, string]> = [
    [won ? '清扫层数' : '倒在', won ? `${FLOORS.length} 层` : `第 ${run.floor + 1} 层 · ${FLOORS[run.floor]!.name}`],
    ['清除害虫', String(run.stats.kills)],
    ['花式处理', String(run.stats.combos)],
    ['吸入物质', `${run.stats.sucked.toLocaleString('zh-CN')} 粒`],
    ['总收入', `${Math.floor(run.stats.goldEarned)} 金`],
    ['工时', clock(run.stats.ticks)],
  ];
  return (
    <div className="cv-scrim">
      <div className={`cv-panel cv-narrow cv-report ${won ? 'cv-won' : ''}`} data-testid="cv-report">
        <span className="cv-ribbon">{DIFFICULTIES[run.difficulty].name}</span>
        <h2 className="cv-h">{won ? '清扫完成证明' : '工伤报告'}</h2>
        <p className="cv-text">
          {won ? '地心大胃王已被清理。公司决定给予您最高荣誉：明天继续上班。' : '公司对您的遭遇深表遗憾，并从工资里扣除了背包折旧费。'}
        </p>
        {snap.newRecord && <p className="cv-newrecord">新的最快通关纪录</p>}
        <dl className="cv-stats">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <div className="cv-row">
          <button type="button" className="cv-btn cv-primary cv-wide" data-testid="cv-again" onClick={() => session.newRun()}>
            {won ? '再扫一遍' : '重新入职'}
          </button>
          <button type="button" className="cv-chip" onClick={() => session.toTitle()}>
            回到大门
          </button>
        </div>
      </div>
    </div>
  );
}

export function Trained({ session }: { session: Session }) {
  return (
    <div className="cv-scrim">
      <div className="cv-panel cv-narrow" data-testid="cv-trained">
        <span className="cv-ribbon">培训结业</span>
        <h2 className="cv-h">你可以下井了</h2>
        <p className="cv-text">记住三件事：钻井要先清够害虫才通电；任何东西都能当武器；往下喷射能把自己顶起来。剩下的反应，图鉴等你亲手发现。</p>
        <div className="cv-row">
          <button type="button" className="cv-btn cv-primary cv-wide" data-testid="cv-start-after" onClick={() => session.newRun()}>
            第一天上班
          </button>
          <button type="button" className="cv-chip" onClick={() => session.toTitle()}>
            回到大门
          </button>
        </div>
      </div>
    </div>
  );
}

export function PauseScreen({ session, snap, open }: { session: Session; snap: Snapshot; open: (m: Modal) => void }) {
  const [confirm, setConfirm] = useState(false);
  const tutorial = snap.mode === 'tutorial';
  return (
    <div className="cv-scrim">
      <div className="cv-panel cv-narrow" data-testid="cv-paused">
        <h2 className="cv-h">工间休息</h2>
        <button type="button" className="cv-btn cv-primary" data-testid="cv-unpause" onClick={() => session.unpause()}>
          继续
        </button>
        <div className="cv-row">
          <button type="button" className="cv-chip" onClick={() => open('help')}>
            <Keyboard size={15} />操作
          </button>
          <button type="button" className="cv-chip" onClick={() => open('codex')}>
            <BookOpen size={15} />图鉴 {snap.meta.discoveries.length}/{CODEX.length}
          </button>
        </div>
        <Toggles session={session} snap={snap} />
        <button type="button" className="cv-btn" data-testid="cv-quit" onClick={() => session.toTitle()}>
          回到大门
          {!tutorial && <small>进度停在本层开头</small>}
        </button>
        {!tutorial && (
          <button type="button" className="cv-link" onClick={() => (confirm ? session.abandon() : setConfirm(true))}>
            {confirm ? '再点一次：删除本次下井进度' : '放弃本次下井'}
          </button>
        )}
      </div>
    </div>
  );
}

export function Codex({ snap, close }: { snap: Snapshot; close: () => void }) {
  const found = new Set(snap.meta.discoveries);
  return (
    <div className="cv-scrim cv-front">
      <div className="cv-panel cv-codex" data-testid="cv-codex-panel">
        <header className="cv-modal-head">
          <h2 className="cv-h">清洁图鉴</h2>
          <span className="cv-count">
            {found.size}/{CODEX.length}
          </span>
          <button type="button" className="cv-icon" aria-label="关闭" onClick={close}>
            <X size={18} />
          </button>
        </header>
        <div className="cv-codex-scroll">
          {(['reaction', 'trick'] as const).map((group) => (
            <section key={group}>
              <h3>{group === 'reaction' ? '物质反应' : '花式处理'}</h3>
              <div className="cv-codex-grid">
                {CODEX.filter((e) => e.group === group).map((e) => {
                  const known = found.has(e.id);
                  return (
                    <article key={e.id} data-known={known ? '1' : '0'}>
                      <b>{known ? e.name : '？？？'}</b>
                      <span>{e.how}</span>
                      <p>{known ? e.blurb : `亲手试出来可得 ${e.reward} 金`}</p>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Help({ close, touch }: { close: () => void; touch: boolean }) {
  const desktop: Array<[string, string]> = [
    ['A / D', '左右移动'],
    ['W / 空格', '跳跃，按住喷气'],
    ['鼠标', '瞄准'],
    ['按住右键', '吸：沙水油火都能装，泥土能直接挖开'],
    ['按住左键', '喷：把当前罐里的东西打出去'],
    ['F / E / 中键', '打火星'],
    ['Q / 滚轮 / 1-4', '切换储罐'],
    ['P / Esc', '暂停'],
    ['无鼠标', 'J 喷、K 吸，方向键定朝向'],
  ];
  const mobile: Array<[string, string]> = [
    ['左侧摇杆', '左右移动，上推喷气；推向哪边就能朝哪边挖'],
    ['按住「喷」', '自动瞄准最近的怪；按住后拖动可手动瞄准'],
    ['按住「吸」', '朝摇杆方向或附近的东西吸；也能拖动瞄准'],
    ['「火」', '打火星'],
    ['底部储罐', '点一下切换'],
  ];
  const tips = [
    '钻井要清够本层指标才通电，红灯变绿灯就能走。',
    '往下喷射能把自己顶起来，喷气燃料不够时很好用。',
    '敌人吐过来的东西、扔过来的炸弹都能吸走。',
    '泥墙后面的水、油、熔岩，挖开之前想一想。',
  ];
  return (
    <div className="cv-scrim cv-front">
      <div className="cv-panel cv-help">
        <header className="cv-modal-head">
          <h2 className="cv-h">操作与要领</h2>
          <button type="button" className="cv-icon" aria-label="关闭" onClick={close}>
            <X size={18} />
          </button>
        </header>
        <div className="cv-codex-scroll">
          <dl className="cv-keys">
            {(touch ? mobile : desktop).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <ul className="cv-tips">
            {tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
