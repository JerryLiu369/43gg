import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { CODEX_BY_ID } from '../game/codex.ts';
import { FLOORS } from '../game/floors.ts';
import { QUOTA_SHARE } from '../game/engine.ts';
import { TUTORIAL_STEPS } from '../game/tutorial.ts';
import type { Session } from '../session.ts';
import { Hud } from './Hud.tsx';
import { Codex, Help, PauseScreen, Report, ShopScreen, Title, Trained } from './Screens.tsx';
import type { Modal } from './Screens.tsx';
import { TouchControls } from './TouchControls.tsx';

export function Interface({ session, touch }: { session: Session; touch: boolean }) {
  const snap = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const [modal, setModal] = useState<Modal>(null);
  const { phase } = snap;
  const inGame = phase === 'playing' || phase === 'paused';

  useEffect(() => {
    if (phase === 'playing' || phase === 'loading') setModal(null);
  }, [phase]);

  useEffect(() => {
    if (!modal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      // Close the sheet without also unpausing underneath it.
      e.stopImmediatePropagation();
      setModal(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [modal]);

  const step = TUTORIAL_STEPS[snap.tutorialStep]!;

  return (
    <div className="cv-ui" data-phase={phase}>
      {inGame && <Hud session={session} snap={snap} touch={touch} />}
      {phase === 'playing' && touch && <TouchControls session={session} />}

      {phase === 'playing' && snap.mode === 'tutorial' && (
        <div className="cv-coach" data-testid="cv-coach" data-step={snap.tutorialStep}>
          <div>
            <span>
              培训 {snap.tutorialStep + 1}/{TUTORIAL_STEPS.length}
            </span>
            <b>{step.title}</b>
          </div>
          <p>{touch ? step.touch : step.desktop}</p>
          <button type="button" className="cv-link" data-testid="cv-skip" onClick={() => session.skipTutorial()}>
            跳过培训
          </button>
        </div>
      )}

      {phase === 'playing' && snap.banner && (
        <div className="cv-banner" key={snap.banner.key}>
          <span>第 {snap.banner.floor + 1} 层</span>
          <b>{FLOORS[snap.banner.floor]!.name}</b>
          <p>{FLOORS[snap.banner.floor]!.brief}</p>
          <em>{FLOORS[snap.banner.floor]!.enemies.length ? `清掉约 ${Math.round(QUOTA_SHARE * 100)}% 的害虫，钻井通电` : '战前体检已回满生命 · 打倒它就下班'}</em>
        </div>
      )}

      {phase === 'playing' && snap.toasts.length > 0 && (
        <div className="cv-toasts">
          {snap.toasts.map((t) => {
            const e = CODEX_BY_ID[t.id]!;
            return (
              <div key={t.key} className="cv-toast">
                <span>新图鉴 · +{e.reward} 金</span>
                <b>{e.name}</b>
                <p>{e.how}</p>
              </div>
            );
          })}
        </div>
      )}

      {phase === 'title' && <Title session={session} snap={snap} open={setModal} />}
      {phase === 'loading' && (
        <div className="cv-scrim cv-solid">
          <div className="cv-loading">
            <span>电梯下降中</span>
            <b>
              第 {snap.loadingFloor + 1} 层 · {FLOORS[snap.loadingFloor]!.name}
            </b>
            <i />
          </div>
        </div>
      )}
      {phase === 'paused' && <PauseScreen session={session} snap={snap} open={setModal} />}
      {phase === 'shop' && <ShopScreen session={session} snap={snap} />}
      {(phase === 'dead' || phase === 'victory') && <Report session={session} snap={snap} />}
      {phase === 'trained' && <Trained session={session} />}

      {modal === 'codex' && <Codex snap={snap} close={() => setModal(null)} />}
      {modal === 'help' && <Help touch={touch} close={() => setModal(null)} />}
    </div>
  );
}
