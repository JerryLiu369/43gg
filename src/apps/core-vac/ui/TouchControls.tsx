import React, { useEffect, useRef } from 'react';
import { Flame } from 'lucide-react';
import { DRAG_DEADZONE } from '../input.ts';
import type { PadState } from '../input.ts';
import type { Session } from '../session.ts';

const REACH = 46;

function Stick({ session }: { session: Session }) {
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const owner = useRef<number | null>(null);
  const origin = useRef({ x: 0, y: 0 });

  const place = (dx: number, dy: number) => {
    if (knob.current) knob.current.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const end = (e: React.PointerEvent) => {
    if (e.pointerId !== owner.current) return;
    owner.current = null;
    session.input.stick.x = session.input.stick.y = 0;
    place(0, 0);
    if (base.current) {
      base.current.style.left = '';
      base.current.style.top = '';
      base.current.dataset.on = '0';
    }
  };

  return (
    <div
      className="cv-stick-zone"
      data-testid="cv-stick"
      onPointerDown={(e) => {
        if (owner.current !== null) return;
        e.preventDefault();
        owner.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        const zone = e.currentTarget.getBoundingClientRect();
        origin.current = { x: e.clientX, y: e.clientY };
        if (base.current) {
          base.current.style.left = `${e.clientX - zone.left}px`;
          base.current.style.top = `${e.clientY - zone.top}px`;
          base.current.dataset.on = '1';
        }
      }}
      onPointerMove={(e) => {
        if (e.pointerId !== owner.current) return;
        let dx = e.clientX - origin.current.x;
        let dy = e.clientY - origin.current.y;
        const d = Math.hypot(dx, dy);
        if (d > REACH) {
          dx *= REACH / d;
          dy *= REACH / d;
        }
        session.input.stick.x = dx / REACH;
        session.input.stick.y = dy / REACH;
        place(dx, dy);
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div ref={base} className="cv-stick" data-on="0">
        <div ref={knob} className="cv-knob" />
        <span>移动 · 上推喷气</span>
      </div>
    </div>
  );
}

/** Hold to act; drag away from where the thumb landed to aim by hand, otherwise aim is assisted. */
function Pad({ pad, className, label, testid }: { pad: PadState; className: string; label: string; testid: string }) {
  const owner = useRef<number | null>(null);
  const origin = useRef({ x: 0, y: 0 });
  const needle = useRef<HTMLElement>(null);
  const end = (e: React.PointerEvent) => {
    if (e.pointerId !== owner.current) return;
    owner.current = null;
    pad.active = false;
    pad.dx = pad.dy = 0;
    (e.currentTarget as HTMLElement).dataset.on = '0';
    if (needle.current) needle.current.style.opacity = '0';
  };
  useEffect(
    () => () => {
      pad.active = false;
    },
    [pad],
  );
  return (
    <button
      type="button"
      className={`cv-pad ${className}`}
      data-testid={testid}
      onPointerDown={(e) => {
        if (owner.current !== null) return;
        e.preventDefault();
        owner.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        origin.current = { x: e.clientX, y: e.clientY };
        pad.active = true;
        pad.dx = pad.dy = 0;
        e.currentTarget.dataset.on = '1';
      }}
      onPointerMove={(e) => {
        if (e.pointerId !== owner.current) return;
        pad.dx = e.clientX - origin.current.x;
        pad.dy = e.clientY - origin.current.y;
        if (needle.current) {
          const dragged = Math.hypot(pad.dx, pad.dy) > DRAG_DEADZONE;
          needle.current.style.opacity = dragged ? '1' : '0';
          needle.current.style.transform = `rotate(${Math.atan2(pad.dy, pad.dx)}rad)`;
        }
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onContextMenu={(e) => e.preventDefault()}
    >
      <em ref={needle} aria-hidden />
      {label}
    </button>
  );
}

export function TouchControls({ session }: { session: Session }) {
  return (
    <div className="cv-touch">
      <Stick session={session} />
      <div className="cv-pads">
        <button
          type="button"
          className="cv-pad cv-pad-spark"
          data-testid="cv-spark"
          onPointerDown={(e) => {
            e.preventDefault();
            session.input.spark();
          }}
        >
          <Flame size={20} />火
        </button>
        <Pad pad={session.input.suckPad} className="cv-pad-suck" label="吸" testid="cv-suck" />
        <Pad pad={session.input.sprayPad} className="cv-pad-spray" label="喷" testid="cv-spray" />
      </div>
    </div>
  );
}
