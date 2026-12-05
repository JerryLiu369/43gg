import React, { useEffect, useRef, useState } from 'react';
import { Flame, Pause, Volume2, VolumeX } from 'lucide-react';
import { FLOORS } from '../game/floors.ts';
import { tankColor } from '../render/renderer.ts';
import type { Session, Snapshot } from '../session.ts';
import { M, MATERIALS } from '../sim/materials.ts';

/** Values that change every frame are written straight to the DOM, bypassing React. */
export function Hud({ session, snap, touch }: { session: Session; snap: Snapshot; touch: boolean }) {
  const [slots, setSlots] = useState(() => session.game.run.tanks.length);
  const hpFill = useRef<HTMLDivElement>(null);
  const hpText = useRef<HTMLSpanElement>(null);
  const gold = useRef<HTMLSpanElement>(null);
  const quota = useRef<HTMLSpanElement>(null);
  const bossBar = useRef<HTMLDivElement>(null);
  const bossFill = useRef<HTMLDivElement>(null);
  const tanks = useRef<Array<HTMLButtonElement | null>>([]);
  const spark = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cache = new Map<string, string>();
    const write = (key: string, value: string, apply: (v: string) => void) => {
      if (cache.get(key) === value) return;
      cache.set(key, value);
      apply(value);
    };
    return session.onFrame((g) => {
      const p = g.player;
      const hp = Math.max(0, Math.ceil(p.hp));
      write('hp', `${hp}/${g.stats.maxHp}`, (v) => {
        if (hpText.current) hpText.current.textContent = v;
        if (hpFill.current) {
          const f = hp / g.stats.maxHp;
          hpFill.current.style.width = `${f * 100}%`;
          hpFill.current.dataset.low = f < 0.3 ? '1' : '0';
        }
      });
      write('gold', String(Math.floor(g.run.gold)), (v) => {
        if (gold.current) gold.current.textContent = v;
      });
      const goal = g.script
        ? ''
        : g.boss
          ? ''
          : g.powered()
            ? '钻井已启动 · 进井下一层'
            : `清扫指标 ${g.cleared}/${g.quota}`;
      write('goal', goal, (v) => {
        if (quota.current) {
          quota.current.textContent = v;
          quota.current.dataset.done = g.powered() ? '1' : '0';
          quota.current.hidden = !v;
        }
      });
      const b = g.boss;
      write('boss', b && !b.dead ? (b.hp / b.maxHp).toFixed(3) : '', (v) => {
        if (bossBar.current) bossBar.current.hidden = !v;
        if (bossFill.current) bossFill.current.style.width = `${Number(v) * 100}%`;
      });
      if (g.run.tanks.length !== tanks.current.filter(Boolean).length) setSlots(g.run.tanks.length);
      g.run.tanks.forEach((t, i) => {
        const el = tanks.current[i];
        if (!el) return;
        const fill = Math.min(1, t.amount / g.stats.tankCap);
        const empty = t.amount <= 0;
        write(`t${i}`, `${t.mat}:${Math.round(fill * 100)}:${g.run.active === i}:${empty}`, () => {
          el.dataset.active = g.run.active === i ? '1' : '0';
          el.style.setProperty('--fill', `${fill * 100}%`);
          el.style.setProperty('--mat', tankColor(empty ? M.EMPTY : t.mat));
          const name = el.querySelector('b');
          const pct = el.querySelector('i');
          if (name) name.textContent = empty ? '空罐' : MATERIALS[t.mat]!.name;
          if (pct) pct.textContent = empty ? '' : `${Math.max(1, Math.round(fill * 100))}%`;
        });
      });
      write('spark', (p.sparkCd / g.stats.sparkCd).toFixed(2), (v) => spark.current?.style.setProperty('--cd', v));
    });
  }, [session]);

  const floor = snap.run?.floor ?? 0;
  const tutorial = snap.mode === 'tutorial';

  return (
    <>
      <div className="cv-hud-top">
        <div className="cv-vitals">
          <div className="cv-hp">
            <div ref={hpFill} className="cv-hp-fill" />
            <span ref={hpText} className="cv-hp-text" />
          </div>
          <div className="cv-gold">
            <span className="cv-coin" aria-hidden />
            <span ref={gold} data-testid="cv-gold" />
          </div>
        </div>
        <div className="cv-where">
          <div className="cv-floor">{tutorial ? '岗前培训' : `第 ${floor + 1}/${FLOORS.length} 层 · ${FLOORS[floor]!.name}`}</div>
          <span ref={quota} className="cv-quota" />
        </div>
        <div className="cv-tools">
          <button type="button" className="cv-icon" aria-label={snap.meta.sound ? '关闭音效' : '打开音效'} onClick={() => session.setOption('sound', !snap.meta.sound)}>
            {snap.meta.sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          <button type="button" className="cv-icon" aria-label="暂停" data-testid="cv-pause" onClick={() => session.pause()}>
            <Pause size={18} />
          </button>
        </div>
      </div>
      <div ref={bossBar} className="cv-boss" hidden>
        <span>地心大胃王</span>
        <div className="cv-boss-track">
          <div ref={bossFill} className="cv-boss-fill" />
        </div>
      </div>
      <div className="cv-belt">
        {Array.from({ length: slots }, (_, i) => (
          <button
            key={i}
            type="button"
            className="cv-tank"
            data-testid={`cv-tank-${i}`}
            ref={(el) => {
              tanks.current[i] = el;
            }}
            onPointerDown={(e) => {
              e.preventDefault();
              session.input.selectSlot(i);
            }}
          >
            <span className="cv-tank-liquid" aria-hidden />
            {!touch && <kbd>{i + 1}</kbd>}
            <b />
            <i />
          </button>
        ))}
        {!touch && (
          <div ref={spark} className="cv-spark" title="打火星（F / E）">
            <Flame size={18} />
            <kbd>F</kbd>
          </div>
        )}
      </div>
    </>
  );
}
