import { useState, useEffect, useRef } from 'react';
import {
  Undo2,
  RotateCcw,
  Lightbulb,
  Volume2,
  VolumeX,
  BookOpen,
  CircleHelp,
  X,
  ArrowRight,
  LockKeyhole,
} from 'lucide-react';
import { stitch, outcome, replay, solve } from './loom';
import { chapters, patterns } from './patterns';
import { key, decode, record } from './storage';
import { paint } from './tapestry';
import { Harp } from './sound';
import { Board } from './board';
import './style.css';

function load() {
  try {
    return decode(localStorage.getItem(key));
  } catch {
    return decode(null);
  }
}
const messages = [
  '点右下的红花，沿金丝落下第一针。',
  '两翼各有一根针。绣过红花就能离开。',
  '先后次序不同，送给对翼的路也不同。',
  '按住落点看换线，滑出松手可取消。',
  '落在紫色旋梭，两翼与它相连的丝全部换边。',
  '同一枚旋梭，第二次落针还会翻转。',
  '让旋梭替另一翼接上线。',
  '有时要把刚刚送出的丝收回来。',
  '蓝色双生花要两针同时停在上面才开。',
  '先留一根针等在蓝花上。',
  '旋梭翻线时，双生花上的针不会动。',
  '单针路过蓝花，花心仍是空的。',
  '带刺的红丝走过就断，不会送到对翼。',
  '按住刺丝尽头，看看哪里会断路。',
  '红花近在眼前，先看它脚下的刺。',
  '旋梭能搬动刺丝，走过才会断。',
  '双生花开过，就可以分开走了。',
  '一对旋梭，两次截然不同的翻线。',
  '看看左边的花，是否值得先去。',
  '先绣完红花，再让两针在蓝花上重逢。',
];
const pad = (n: number) => String(n).padStart(2, '0');
export default function Game() {
  const [save, set] = useState(load);
  const { level, path, records, mute } = save,
    p = patterns[level],
    chapter = Math.floor(level / 4);
  const [panel, show] = useState<'help' | 'book' | 'end' | null>(null);
  const [hint, setHint] = useState<number>();
  const [info, tell] = useState('');
  const [preview, peek] = useState<number>();
  const art = useRef<HTMLCanvasElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [harp] = useState(() => new Harp());
  useEffect(() => {
    paint(art.current!, 0, true);
    return () => harp.close();
  }, [harp]);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(save));
    } catch {
      /* 隐私模式可继续本局 */
    }
  }, [save]);
  useEffect(() => {
    if (panel) dialog.current?.showModal();
  }, [panel]);
  const history = replay(p, path),
    f = history[path.length],
    result = outcome(p, f);
  const last = path.length ? stitch(p, history[path.length - 1], path[path.length - 1]) : null;
  const total = p.flowers.length + (p.twin !== undefined ? 2 : 0);
  const sewn = total - f.buds.toString(2).replaceAll('0', '').length;
  const perfect = records.filter((r, i) => r.length === patterns[i].par).length;
  const final = level === patterns.length - 1;
  function resetNotice() {
    peek(undefined);
    setHint(undefined);
    tell('');
  }
  function start(i: number) {
    resetNotice();
    show(null);
    set({ ...save, level: i, path: [] });
  }
  function go(n: number) {
    if (result !== 'play') return;
    const s = stitch(p, f, n);
    resetNotice();
    if (!s) {
      tell('从银针出发，点金丝另一端的薄荷色虚线圈。');
      return;
    }
    set(record(save, [...path, n]));
    if (!mute) {
      harp.start();
      harp.sew(s, n);
    }
  }
  function undo() {
    if (!path.length) return;
    resetNotice();
    set({ ...save, path: path.slice(0, -1) });
    if (!mute) {
      harp.start();
      harp.play(-5, 0, 0.32);
    }
  }
  function suggest() {
    const route = solve(p, f);
    setHint(route?.[0]);
    if (route) tell('试试箭头所指的落点，最快还需 ' + route.length + ' 针。');
    else {
      let i = path.length - 1;
      while (i > 0 && !solve(p, history[i])) i--;
      tell('余针内无法完成。回针 ' + (path.length - i) + ' 次再试。');
    }
  }
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (panel || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      if (e.key.toLowerCase() === 'z') undo();
      if (e.key.toLowerCase() === 'h' && result === 'play') suggest();
    }
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  });
  function prompt() {
    if (preview !== undefined) {
      const s = stitch(p, f, preview);
      if (s)
        return (
          (s.snapped.length ? '刺丝将断。' : '') +
          (s.flipped.length ? '将换翼 ' + s.flipped.length + ' 根丝。' : '') +
          '滑出取消，松手落针。'
        );
    }
    if (info) return info;
    if (level === 0 && path.length) return '金丝已飞到左翼。点左下的红花。';
    if (p.finale && sewn < total - 2) return messages[level];
    if (p.finale && sewn === total - 2) return '蓝花醒了。让两针在翼尖重逢。';
    if (last?.wheel)
      return (
        '旋梭翻动了 ' +
        last.flipped.length +
        ' 根丝。' +
        (last.snapped.length ? '脚下的刺丝已断。' : '看看另一翼。')
      );
    if (last?.flower && path.at(-1)! % 8 === p.twin) return '双生花已开。两针现在可以分开。';
    if (p.twin !== undefined && f.buds & (1 << p.twin) && f.pins.some((n) => n % 8 === p.twin))
      return '一针在等。让另一针也停在蓝花上。';
    if (last?.snapped.length) return '刺丝已断。回针可以复原。';
    return messages[level];
  }
  return (
    <main className={'ml ml-season-' + chapter}>
      <canvas ref={art} className="ml-art" />
      <header>
        <button onClick={() => show('book')}>
          <BookOpen />
          绣谱
        </button>
        <div>
          <small>
            {chapters[chapter]} · 第 {pad(level + 1)} 幅
          </small>
          <h1>{p.name}</h1>
        </div>
        <aside>
          <button aria-label="规则" onClick={() => show('help')}>
            <CircleHelp />
          </button>
          <button
            aria-label={mute ? '打开声音' : '静音'}
            onClick={() => {
              if (!mute) harp.close();
              else {
                harp.start();
                harp.play(4);
              }
              set({ ...save, mute: !mute });
            }}
          >
            {mute ? <VolumeX /> : <Volume2 />}
          </button>
        </aside>
      </header>
      <div className="ml-status">
        <span>
          绣花　{sewn} / {total}
        </span>
        ✧<span>余针　{p.par + p.spare - f.steps}</span>
      </div>
      <div className="ml-stage">
        <Board {...{ p, f, last, hint, go, preview, peek }} skin={chapter} />
      </div>
      <footer aria-live="polite">
        {result === 'play' ? (
          <>
            <p>{prompt()}</p>
            <div>
              <button disabled={!path.length} onClick={undo}>
                <Undo2 />
                回针
              </button>
              <button onClick={() => start(level)}>
                <RotateCcw />
                重绣
              </button>
              <button onClick={suggest}>
                <Lightbulb />
                提示
              </button>
            </div>
          </>
        ) : result === 'win' ? (
          <>
            <p>
              {path.length === p.par ? '✦ 金绣 · 最短走法' : '绣成'}　{path.length} 针　
              {path.length > p.par ? '金绣需 ' + p.par + ' 针' : ''}
            </p>
            <div>
              <button onClick={() => start(level)}>
                <RotateCcw />
                再绣
              </button>
              <button className="ml-gold" onClick={() => (final ? show('end') : start(level + 1))}>
                {final ? '放飞' : '下一幅'}
                <ArrowRight />
              </button>
            </div>
          </>
        ) : (
          <>
            <p>{result === 'stuck' ? '两针都无路可走' : '余针用尽'}，回针可救。</p>
            <div>
              <button onClick={undo}>
                <Undo2 />
                回针
              </button>
              <button onClick={() => start(level)}>
                <RotateCcw />
                重绣
              </button>
            </div>
          </>
        )}
      </footer>
      {panel && (
        <dialog
          className="ml-dialog"
          ref={dialog}
          onCancel={() => show(null)}
          aria-label={panel === 'book' ? '绣谱' : panel === 'help' ? '规则' : '放飞'}
        >
          <button className="ml-close" onClick={() => show(null)} aria-label="关闭">
            <X />
          </button>
          {panel === 'book' ? (
            <>
              <h2>绣谱</h2>
              <p>
                绣成 {records.length} / {patterns.length}　 ·　 金绣 {perfect}
              </p>
              {chapters.map((title, j) => (
                <section key={j}>
                  <h3>{title}</h3>
                  <div className="ml-row">
                    {patterns.slice(j * 4, j * 4 + 4).map((pattern, k) => {
                      const i = j * 4 + k,
                        best = records[i],
                        locked = i > records.length;
                      return (
                        <button
                          key={i}
                          disabled={locked}
                          className={i === level ? 'ml-current' : ''}
                          onClick={() => start(i)}
                        >
                          {pattern.name}
                          <small>
                            {locked ? (
                              <LockKeyhole size={13} />
                            ) : best ? (
                              (best.length === pattern.par ? '✦ ' : '') + best.length + ' 针'
                            ) : (
                              pad(i + 1)
                            )}
                          </small>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
              <p>选中一幅会从头重绣，保留最佳纪录。</p>
            </>
          ) : panel === 'help' ? (
            <>
              <h2>针法</h2>
              <h3>移丝</h3>
              <p>
                点薄荷色虚线圈，银针沿金丝走一步。走过的丝会移到另一翼的镜像位置。绣遍所有花即可过关。
              </p>
              <p>
                按住预览，松手落针，滑出取消。针数有限，随时可以回针（Z）或提示（H）。用最少的针数获得金绣。
              </p>
              <h3>紫色旋梭</h3>
              <p>踏上旋梭，与该点及其镜像相连的丝全部换翼，每根只翻一次。</p>
              <h3>蓝色双生花</h3>
              <p>两针同时停在一对蓝花上，才能一起绣好。之后可自由离开。最后一幅须先绣完红花。</p>
              <h3>红色刺丝</h3>
              <p>走过即断。旋梭可以翻动尚未走过的刺丝。</p>
              <button className="ml-gold" onClick={() => show(null)}>
                继续绣
              </button>
            </>
          ) : (
            <Ending
              records={records}
              perfect={perfect}
              book={() => show('book')}
              again={() => start(0)}
            />
          )}
        </dialog>
      )}
    </main>
  );
}
function Ending({
  records,
  perfect,
  book,
  again,
}: {
  records: number[][];
  perfect: number;
  book: () => void;
  again: () => void;
}) {
  const art = useRef<HTMLCanvasElement>(null);
  useEffect(() => paint(art.current!, 4), []);
  return (
    <div className="ml-ending">
      <h2>双生绣 · 放飞</h2>
      <div className="ml-flight">
        <canvas ref={art} />
        {records.map((r, i) => (
          <i
            key={i}
            style={{
              left: ((i * 37) % 98) + '%',
              animationDelay: -i * 0.27 + 's',
              color: r.length === patterns[i].par ? '#ffca72' : '#bcfff4',
            }}
          >
            ✦
          </i>
        ))}
      </div>
      <p>
        按最佳纪录，共用 {records.reduce((s, r) => s + r.length, 0)} 针绣过四季。
        <br />
        金绣 {perfect} 幅，化作 {perfect} 粒金花粉。
      </p>
      <p>
        它带走了最后一根丝。
        <br />
        明年春天，第一朵花会开在你的窗沿。
      </p>
      <div className="ml-row">
        <button onClick={book}>绣谱</button>
        <button className="ml-gold" onClick={again}>
          再走四季
        </button>
      </div>
    </div>
  );
}
