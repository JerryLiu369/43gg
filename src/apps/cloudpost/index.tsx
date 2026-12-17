import { useEffect, useRef, useState } from 'react';
import {
  BellRing,
  BookOpen,
  Check,
  ChevronRight,
  CircleHelp,
  Lightbulb,
  LockKeyhole,
  Map,
  MountainSnow,
  RotateCcw,
  Snowflake,
  Star,
  Trees,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AlpineSound } from './audio';
import { levels } from './levels';
import {
  departures,
  difference,
  done,
  empty,
  replay,
  ride,
  solve,
  toggle,
  weigh,
  weight,
  type Side,
  type Move,
} from './engine';
import { readBook, saveBook } from './storage';
import { Passenger } from './Passenger';
import Valley from './Valley';
import './style.css';

const seasons = ['夏日山谷', '秋山余晖', '冬夜极光'];
const icons = [Trees, MountainSnow, Snowflake];
const num = (n: number) => String(n + 1).padStart(2, '0');
type Overlay = 'map' | 'guide' | 'won' | null;
function resume() {
  const b = readBook();
  const path = replay(levels[b.index], b.history);
  if (!path || path.length > levels[b.index].targets.length) b.history = [];
  return b;
}

export default function Cloudpost() {
  const [book, update] = useState(resume);
  const { index, cleared, history, stamps, muted } = book;
  const level = levels[index],
    season = Math.floor(index / 6);
  const [move, setMove] = useState(empty);
  const [hint, setHint] = useState<Move | null>(null);
  const [overlay, show] = useState<Overlay>(null);
  const [riding, setRiding] = useState(false);
  const [notice, setNotice] = useState('');
  const assisted = book.assisted;
  const [audio] = useState(() => new AlpineSound());
  const timer = useRef<number>(0);
  const noteTimer = useRef<number>(0);
  const stops = replay(level, history)!;
  const stop = stops[history.length];
  const target = level.targets[stop.trip];
  const diff = difference(stop, move);
  const next = ride(level, stop, move);
  const ready = !!next && (next.trip < level.targets.length || done(level, next));
  const last = stop.trip === level.targets.length - 1;
  const stuck = !ready && (last ? !solve(level, stop) : departures(level, stop).next().done);
  const final = index === levels.length - 1;

  useEffect(() => {
    saveBook(
      overlay === 'won'
        ? { ...book, index: Math.min(index + 1, levels.length - 1), assisted: false, history: [] }
        : book,
    );
    audio.mute(book.muted);
    audio.season(Math.floor(book.index / 6));
  }, [book, audio, overlay, index]);
  useEffect(
    () => () => {
      audio.dispose();
      window.clearTimeout(timer.current);
      window.clearTimeout(noteTimer.current);
    },
    [audio],
  );

  function tell(text: string) {
    window.clearTimeout(noteTimer.current);
    setNotice(text);
    if (text) noteTimer.current = window.setTimeout(() => setNotice(''), 2800);
  }
  function reset() {
    setMove(empty());
    setHint(null);
    tell('');
  }
  function visit(i: number) {
    audio.play('click');
    reset();
    show(null);
    update({ ...book, index: i, assisted: false, history: [] });
  }
  function select(side: Side, i: number) {
    if (riding || overlay) return;
    const m = toggle(move, side, i);
    if (m === move) {
      tell('车厢已满，点车里的乘客下车');
      audio.play('error');
      return;
    }
    tell('');
    setMove(m);
    audio.play(m[side].includes(i) ? 'board' : 'off', weight(stop[side][i]));
    const trial = ride(level, stop, m);
    if (trial && (!last || done(level, trial))) audio.play('ready');
  }
  function undo() {
    audio.play('undo');
    reset();
    if (!move.top.length && !move.bottom.length) update({ ...book, history: history.slice(0, -1) });
  }
  function help() {
    audio.play('click');
    if (hint) {
      setHint(null);
      return;
    }
    const route = solve(level, stop);
    if (!route) {
      tell('剩下的班次排不下了，撤回上一趟试试');
      return;
    }
    update({ ...book, assisted: true });
    setHint(route[0]);
    tell('');
  }
  function launch() {
    if (riding || overlay) return;
    if (next && last && !done(level, next)) {
      audio.play('error');
      tell('还有动物留在站台，请调整座位或撤回');
      return;
    }
    if (!next) {
      audio.play('error');
      tell(
        stuck
          ? '本趟无法配重，撤回上一趟试试'
          : diff === target
            ? '至少要运一位乘客或砝码'
            : diff < target
              ? `山顶还差 ${target - diff}，加重山顶或减轻山脚`
              : `山顶多了 ${diff - target}，减轻山顶或加重山脚`,
      );
      return;
    }
    audio.play('go');
    setRiding(true);
    setHint(null);
    tell('');
    timer.current = window.setTimeout(() => {
      setRiding(false);
      if (done(level, next)) {
        audio.play(final ? 'final' : 'win');
        show('won');
        const earned = assisted || stamps.includes(index) ? stamps : [...stamps, index];
        update((b) => ({ ...b, cleared: Math.max(cleared, index + 1), stamps: earned }));
      } else {
        audio.play('arrive');
        setMove(empty());
        update((b) => ({ ...b, history: [...history, move] }));
      }
    }, 1600);
  }

  const agrees =
    hint &&
    (['top', 'bottom'] as const).every(
      (side) => hint[side].length === move[side].length && hint[side].every((i) => move[side].includes(i)),
    );
  const waiting = [...stop.top, ...stop.bottom].filter(Boolean).length;
  const boarding =
    stop.trip === 0
      ? level.tip
      : last
        ? `末班车，送走剩下的 ${waiting} 位乘客`
        : `第 ${stop.trip + 1} / ${level.targets.length} 趟 · 还有 ${waiting} 位乘客`;
  const guidance = riding
    ? '缆车行驶中…'
    : notice ||
      (stuck
        ? '这趟配不出，撤回上一趟试试'
        : hint && !agrees
          ? '按闪光箭头调整座位'
          : ready
            ? stop.snow === 2 && !move.top.length
              ? '靠积雪就能拉起小鸡，摇铃吧！'
              : '重量正好，摇铃发车！'
            : next && last
              ? '还有乘客会错过末班车'
              : index === 0
                ? move.top.length
                  ? '再点小鸡上车，山脚加重 1'
                  : move.bottom.length
                    ? '再点狐狸上车，山顶加重 3'
                    : level.tip
                : move.top.length || move.bottom.length
                  ? diff === target
                    ? '至少运一位乘客或砝码'
                    : `山顶${diff < target ? '还差' : '多了'} ${Math.abs(diff - target)}，点车内乘客可下车`
                  : boarding);
  const passengers = [...level.top, ...level.bottom].filter(Boolean);
  const delivered = levels
    .slice(0, cleared)
    .reduce((sum, l) => sum + [...l.top, ...l.bottom].filter(Boolean).length, 0);
  const canUndo = !!(history.length || move.top.length || move.bottom.length);

  return (
    <section className="cloudpost" aria-label="云顶缆车" onClickCapture={() => audio.unlock()}>
      <div inert={!!overlay} className="cp-scene">
        <Valley
          riding={riding || overlay === 'won'}
          {...{ season, stop, move, hint, select, ready, last }}
          first={index === 0}
        />
        <div className="cp-head">
          <button
            className="cp-ticket"
            disabled={riding}
            onClick={() => {
              audio.play('click');
              show('map');
            }}
            aria-label="选站"
          >
            <Map />
            <span>{num(index)}</span>
            <strong>{level.name}</strong>
            <ChevronRight />
          </button>
          <div className="cp-tools">
            <button
              disabled={riding}
              className={'cp-round ' + (hint ? 'cp-gold' : '')}
              aria-label="提示"
              title="提示"
              onClick={help}
            >
              <Lightbulb />
            </button>
            <button
              disabled={riding}
              className="cp-round"
              aria-label="玩法"
              title="玩法"
              onClick={() => {
                audio.play('click');
                show('guide');
              }}
            >
              <CircleHelp />
            </button>
            <button
              className="cp-round"
              aria-label={muted ? '开启声音' : '静音'}
              title={muted ? '开启声音' : '静音'}
              onClick={() => {
                audio.mute(!muted);
                if (muted) {
                  audio.unlock();
                  audio.play('click');
                }
                update({ ...book, muted: !muted });
              }}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
          </div>
        </div>
        <div className="cp-panel">
          <div className={'cp-tip ' + (ready ? 'cp-ok' : '')} role="status">
            {guidance}
          </div>
          <div className="cp-console">
            <div className="cp-actions">
              <button
                className="cp-round"
                aria-label="重新开始本站"
                title="重开本站"
                onClick={() => visit(index)}
                disabled={riding}
              >
                <RotateCcw />
              </button>
              <button
                className="cp-round"
                aria-label="撤回"
                title="撤回"
                disabled={riding || !canUndo}
                onClick={undo}
              >
                <Undo2 />
              </button>
            </div>
            <div className="cp-readout">
              <div className="cp-equation">
                <span>山顶</span>
                <b>{weigh(stop, move, 'top')}</b> − <span>山脚</span>
                <b>{weigh(stop, move, 'bottom')}</b> ={' '}
                <b data-testid="delta" className={ready ? 'cp-exact' : ''}>
                  {diff}
                </b>
              </div>
              <div className="cp-route" aria-label="每趟目标重量差">
                目标
                {level.targets.map((n, i) => (
                  <span key={i} aria-current={i === stop.trip} className={i < stop.trip ? 'cp-past' : ''}>
                    {i < stop.trip ? <Check size="1em" /> : n}
                  </span>
                ))}
              </div>
            </div>
            <button
              data-testid="launch"
              className={'cp-go ' + (ready ? 'cp-ready' : '')}
              disabled={riding}
              onClick={launch}
            >
              <BellRing />
              发车
            </button>
          </div>
        </div>
      </div>
      {overlay && (
        <div
          className={'cp-scrim cp-' + overlay}
          onClick={() => {
            if (overlay !== 'won') show(null);
          }}
        >
          <div className="cp-paper" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            {overlay !== 'won' && (
              <button className="cp-round cp-close" aria-label="关闭" onClick={() => show(null)}>
                <X />
              </button>
            )}
            {overlay === 'map' && (
              <>
                <h2>
                  <Map /> 乘车手册
                </h2>
                {seasons.map((s, j) => {
                  const Icon = icons[j];
                  return (
                    <div className="cp-chapter" key={s}>
                      <h3>
                        <Icon />
                        {s}
                      </h3>
                      <div>
                        {levels.slice(6 * j, 6 * j + 6).map((l, k) => {
                          const i = j * 6 + k;
                          return (
                            <button
                              key={i}
                              disabled={i > cleared}
                              aria-label={num(i) + l.name}
                              aria-current={i === index}
                              onClick={() => (i === index ? show(null) : visit(i))}
                            >
                              {i > cleared ? (
                                <LockKeyhole />
                              ) : stamps.includes(i) ? (
                                <Star fill="#ffb134" />
                              ) : i < cleared ? (
                                <Check />
                              ) : (
                                num(i)
                              )}
                              <small>{l.name}</small>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                <p>不使用灯泡提示通关，收集金星 · {stamps.length} / 18</p>
              </>
            )}
            {overlay === 'guide' && (
              <>
                <h2>
                  <BookOpen /> 站长守则
                </h2>
                <p>点乘客上车，再点下车。每车两座，一边可以空车。数字代表重量。每趟至少运一位乘客或砝码。</p>
                <p>
                  山顶车重减去山脚车重，等于本趟金色目标时就能发车。按从左到右的顺序跑完班次，送走所有动物。
                </p>
                <p>
                  <b>秋天 · 砝码</b>　重 2，占一座。到对岸后还能再搭车，最后留在哪边都行。
                </p>
                <p>
                  <b>冬天 · 积雪</b>　山脚车每空一座，上山就接到 1 份雪。只给下一趟山顶车加重，不占座。
                </p>
                <p>撤回会先清空选座，再退回上一趟。可随时重开本站。发车到站后自动保存进度。</p>
                <button className="cp-go cp-ready" onClick={() => show(null)}>
                  知道了
                </button>
              </>
            )}
            {overlay === 'won' && (
              <>
                <div className="cp-parade">
                  {passengers.map((id, i) => (
                    <Passenger key={i} weight={id} />
                  ))}
                </div>
                <small>
                  {num(index)}　{level.name}
                </small>
                <h2>
                  {final
                    ? '万家灯火，全员到家'
                    : index === 5
                      ? '秋风捎来了新行李'
                      : index === 11
                        ? '下一站，初雪'
                        : '全员到站！'}
                </h2>
                <div className="cp-receipt">
                  {final ? (
                    <>
                      <strong>全线通车 · {delivered} 位旅客</strong>
                      <div>
                        小鸡在山顶等了一会儿，
                        <br />
                        它想谢谢刚才送它上来的那场雪。
                      </div>
                    </>
                  ) : (
                    <>
                      {passengers.length} 位乘客 · {level.targets.length} 趟缆车
                    </>
                  )}
                </div>
                <p>
                  {stamps.includes(index) ? (
                    <>
                      <Star fill="#ffc43e" /> 已盖金星章
                    </>
                  ) : (
                    '再试一次，不用提示拿金星'
                  )}
                  　{stamps.length} / 18
                </p>
                <div className="cp-endbuttons">
                  <button className="cp-round" aria-label="重玩本站" onClick={() => visit(index)}>
                    <RotateCcw />
                  </button>
                  <button
                    className="cp-go cp-ready"
                    onClick={() => {
                      if (final) {
                        visit(index);
                        show('map');
                      } else visit(index + 1);
                    }}
                  >
                    {final ? '查看手册' : '下一站'}
                    <ChevronRight />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
