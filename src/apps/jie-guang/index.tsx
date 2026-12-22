import { useEffect, useRef, useState } from 'react';
import { ACTS, ROOMS } from './rooms.ts';
import { Session, type View } from './session.ts';
import './style.css';

const clock = (s: number) => s.toFixed(2);

export default function JieGuang() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const session = useRef<Session | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    const live = new Session(canvas.current!, setView);
    session.current = live;
    if (import.meta.env.DEV) (window as unknown as { __jieGuang?: Session }).__jieGuang = live;
    return () => {
      live.dispose();
      session.current = null;
      if (import.meta.env.DEV) delete (window as unknown as { __jieGuang?: Session }).__jieGuang;
    };
  }, []);

  const s = session.current;
  const save = view?.save;
  const playing = view && (view.mode === 'play' || view.mode === 'night' || view.mode === 'pause');
  const night = view?.room.id === 'night';

  return (
    <div className="jg" data-mode={view?.mode} data-dawn={view?.room.act === 5 || undefined}>
      <canvas ref={canvas} data-testid="jg-stage" />

      {playing && (
        <div className="jg-hud">
          <div className="jg-where">
            {night ? <><b data-testid="jg-climb">{view.climbed} 尺</b><span>最高 {Math.max(save!.night, view.climbed)}</span></> : <><b data-testid="jg-room">{view.room.id}</b><span>{view.room.name}</span></>}
            {!night && <i className={view.star || save!.stars[view.room.id] ? 'on' : ''} title="纸风车" />}
          </div>
          <div className="jg-tools">
            <button type="button" onClick={() => s?.toggleMute()} aria-pressed={save!.muted}>{save!.muted ? '开声' : '静音'}</button>
            <button type="button" onClick={() => (view.mode === 'pause' ? s?.unpause() : s?.pause())}>{view.mode === 'pause' ? '继续' : '暂停'}</button>
          </div>
        </div>
      )}
      {view?.mode === 'play' && view.room.hint && view.actCard < 0 && !view.done && <p className="jg-hint">{view.room.hint}</p>}
      {view?.mode === 'play' && view.actCard >= 0 && (
        <div className="jg-card" key={view.actCard}>
          <h2>{ACTS[view.actCard].name}</h2>
          <p>{ACTS[view.actCard].line}</p>
        </div>
      )}
      {view?.done && (
        <div className="jg-done">
          <b>{clock(view.done.time)}</b>
          {view.done.record && <span>新纪录</span>}
          {view.done.star && <span>拿到风车</span>}
        </div>
      )}

      {view?.mode === 'title' && !picking && (
        <div className="jg-title">
          <p>影子总是躲着光。挪挪鼠标看看。</p>
          <nav>
            <button type="button" className="main" data-testid="jg-start" onClick={() => s?.play(save!.finished ? 0 : Math.min(save!.reached, ROOMS.length - 1))}>
              {save!.reached && !save!.finished ? `接着演 ${ROOMS[Math.min(save!.reached, ROOMS.length - 1)].id}` : '开演'}
            </button>
            {save!.reached > 0 && <button type="button" onClick={() => setPicking(true)}>选场</button>}
            {save!.reached >= 6 && <button type="button" data-testid="jg-night" onClick={() => s?.playNight(Date.now() % 1e9)}>夜场</button>}
          </nav>
        </div>
      )}
      {view?.mode === 'title' && picking && (
        <div className="jg-pick">
          <header><h2>选场</h2><button type="button" onClick={() => setPicking(false)}>返回</button></header>
          {ACTS.map((act, a) => (
            <section key={act.name} data-act={a}>
              <h3>{act.name}</h3>
              <div>
                {ROOMS.map((room, i) => room.act === a && (
                  <button type="button" key={room.id} disabled={i > save!.reached} onClick={() => { setPicking(false); s?.play(i); }}>
                    <b>{room.name}</b>
                    <span>{save!.best[room.id] ? clock(save!.best[room.id]) : '\u2014'}</span>
                    <i className={save!.stars[room.id] ? 'on' : ''} />
                    {save!.best[room.id] <= room.par && <em>快手</em>}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {view?.mode === 'pause' && (
        <div className="jg-menu">
          <h2>中场</h2>
          <button type="button" className="main" onClick={() => s?.unpause()}>继续</button>
          <button type="button" onClick={() => { s?.unpause(); s?.restart(); }}>重来这一场</button>
          <button type="button" onClick={() => s?.toggleCalm()}>画面晃动：{save!.calm ? '关' : '开'}</button>
          <button type="button" onClick={() => { s?.unpause(); s?.toTitle(); }}>回到标题</button>
          <dl>
            <div><dt>A D</dt><dd>走</dd></div><div><dt>空格 W</dt><dd>跳</dd></div><div><dt>S+跳</dt><dd>穿下去</dd></div>
            <div><dt>鼠标</dt><dd>挪灯</dd></div><div><dt>左键</dt><dd>灯贴近幕布</dd></div><div><dt>R</dt><dd>重来</dd></div>
          </dl>
        </div>
      )}
      {view?.mode === 'end' && (
        <div className="jg-end" data-testid="jg-end">
          <h2>天亮了</h2>
          <p>太阳离得太远，影子不再躲它。灯可以放下了。</p>
          <p>散架 {save!.falls} 次，风车 {Object.keys(save!.stars).length} / {ROOMS.length}</p>
          <nav>
            <button type="button" className="main" onClick={() => s?.playNight(Date.now() % 1e9)}>去夜场</button>
            <button type="button" onClick={() => s?.toTitle()}>回到标题</button>
          </nav>
        </div>
      )}
      {view?.mode === 'nightEnd' && (
        <div className="jg-menu">
          <h2>{view.climbed} 尺</h2>
          <p>{view.climbed >= save!.night ? '今夜爬得最高的一次。' : `最高 ${save!.night} 尺。`}</p>
          <button type="button" className="main" onClick={() => s?.playNight(Date.now() % 1e9)}>再爬一夜</button>
          <button type="button" onClick={() => s?.toTitle()}>回到标题</button>
        </div>
      )}
    </div>
  );
}
