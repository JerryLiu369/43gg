import React, { useEffect, useRef, useState } from 'react';
import './core-vac.css';
import { BOSS_FLOOR } from './game/floors.ts';
import { createRun } from './game/run.ts';
import { Session } from './session.ts';
import { Interface } from './ui/Interface.tsx';

function wantsTouch(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
}

export default function CoreVacApp() {
  const stageRef = useRef<HTMLDivElement>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [failed, setFailed] = useState(false);
  const [touch, setTouch] = useState(wantsTouch);

  useEffect(() => {
    let made: Session;
    try {
      made = new Session(stageRef.current!, wantsTouch());
    } catch (err) {
      console.error(err);
      setFailed(true);
      return;
    }
    setSession(made);

    // `?autostart=1` (or `=tutorial`) drops straight into play, for automated checks.
    const params = new URLSearchParams(window.location.search);
    const auto = params.get('autostart');
    if (auto === 'tutorial') made.startTutorial();
    else if (auto === '1') {
      const floor = Number(params.get('floor'));
      if (import.meta.env.DEV && Number.isInteger(floor) && floor >= 1 && floor <= BOSS_FLOOR + 1) {
        const run = createRun(Number(params.get('seed')) || 7, made.getSnapshot().meta.difficulty);
        run.floor = floor - 1;
        made.loadFloor(run);
      } else if (made.getSnapshot().saved) made.resumeRun(); // A shared link must never wipe a shift.
      else made.newRun(Number(params.get('seed')) || undefined);
    }
    if (import.meta.env.DEV) (window as unknown as { __coreVac?: Session }).__coreVac = made;

    return () => {
      if (import.meta.env.DEV) delete (window as unknown as { __coreVac?: Session }).__coreVac;
      made.dispose();
      setSession(null);
    };
  }, []);

  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === 'touch') setTouch(true);
      else if (e.pointerType === 'mouse') setTouch(false);
    };
    window.addEventListener('pointerdown', onPointer, true);
    return () => window.removeEventListener('pointerdown', onPointer, true);
  }, []);

  useEffect(() => {
    session?.setTouch(touch);
  }, [session, touch]);

  return (
    <div className="cv-root" data-touch={touch ? '1' : '0'}>
      <div ref={stageRef} className="cv-stage" />
      {failed ? (
        <div className="cv-scrim">
          <div className="cv-panel cv-narrow">
            <h2 className="cv-h">打不开下井电梯</h2>
            <p className="cv-text">这款游戏需要 WebGL2。请换用较新的浏览器，或在浏览器设置里开启硬件加速后刷新。</p>
          </div>
        </div>
      ) : (
        session && <Interface session={session} touch={touch} />
      )}
    </div>
  );
}
