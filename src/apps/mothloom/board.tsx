import { useRef, useEffect } from 'react';
import { at, paint } from './tapestry';
import { edges, moves, stitch, outcome, type Pattern, type Frame, type Stitch } from './loom';

function Flower({ lit, twin }: { lit: boolean; twin: boolean }) {
  return (
    <g>
      {Array.from({ length: twin ? 5 : 8 }, (_, i) => (
        <path
          key={i}
          transform={'rotate(' + i * (twin ? 72 : 45) + ')'}
          d="M0 2 Q-19 -14 -5 -30 L0 -36 L5 -30 Q19 -14 0 2"
          fill={lit ? '#51ebbb' : twin ? '#399dff' : '#fc4475'}
          stroke={lit ? '#dcffbc' : '#ffdaa3'}
          strokeWidth="2.5"
        />
      ))}
      <circle r="13" fill={lit ? '#faffaf' : '#5a1634'} stroke="#ffc26b" strokeWidth="4" />
      {lit ? (
        <path d="M-7 0L-1 6 9-7" stroke="#22534b" strokeWidth="5" fill="none" />
      ) : twin ? (
        <path d="M0-10L8 0L0 10L-8 0Z" fill="white" />
      ) : (
        <circle r="5" fill="#ffde7a" />
      )}
    </g>
  );
}
function Wheel() {
  return (
    <g className="ml-rotate">
      {Array.from({ length: 4 }, (_, i) => (
        <path
          key={i}
          transform={'rotate(' + i * 90 + ')'}
          d="M0 0 Q-35 -5 -22 -34 Q-17 -21 5 -22 Q13 -14 0 0"
          stroke="#e4e4ff"
          strokeWidth="2.6"
          fill="#9471ff"
        />
      ))}
      <circle r="9" fill="#301752" stroke="#fffdd4" strokeWidth="4" />
    </g>
  );
}
const pin = (
  <g className="ml-pin">
    <path
      d="M0 1L-1 -51L14 -77L20 -43Z"
      fill="#fff3c2"
      stroke="#191933"
      strokeWidth="5"
      strokeLinejoin="round"
    />
    <path d="M0 1L9 -47L14 -71L16 -42Z" fill="#36d6c1" />
    <circle cx="14" cy="-63" r="14" fill="#d0fff7" stroke="#122235" strokeWidth="4" />
    <circle cx="14" cy="-63" r="7" fill="#248f98" />
    <path
      d="M14 -63 C40 -90 57 -34 32 -38 Q13 -45 37 -60"
      fill="none"
      stroke="#fffde7"
      strokeWidth="3"
    />
  </g>
);
export function Board({
  p,
  f,
  last,
  skin,
  hint,
  go,
  preview,
  peek,
}: {
  p: Pattern;
  f: Frame;
  last: Stitch | null;
  skin: number;
  hint: number | undefined;
  go: (n: number) => void;
  preview?: number;
  peek: (n?: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    paint(canvas.current!, skin);
  }, [skin]);
  const opts = outcome(p, f) === 'play' ? moves(f) : [];
  const ghost = preview === undefined ? null : stitch(p, f, preview);
  const release = useRef<number | null>(null);
  const pointer = useRef<number | null>(null);

  return (
    <div className={'ml-board' + (!f.buds ? ' ml-finished' : '')}>
      <canvas ref={canvas} />
      <svg className="ml-lines" viewBox="0 0 1100 680" preserveAspectRatio="none">
        {edges.map(([i, j], k) => {
          if (f.cut & (1 << k)) return null;
          const off = f.right & (1 << k) ? 8 : 0;
          const [x, y] = at(i + off),
            [u, v] = at(j + off);
          const thorn = /[rl]/.test(p.silk[k]);
          const active = last?.flipped.includes(k);
          const fading = ghost?.snapped.includes(k) || ghost?.flipped.includes(k);
          const d = 'M' + x + ' ' + y + 'L' + u + ' ' + v;
          return (
            <g key={k + '-' + off} opacity={fading ? 0.28 : 1} className={active ? 'ml-flip' : ''}>
              <path d={d} stroke="#170e2e" strokeWidth="16" />
              <path d={d} stroke={thorn ? '#ff5e45' : '#ffa718'} strokeWidth="10" />
              <path d={d} stroke="#fffac3" strokeWidth="4" strokeDasharray="11 3" />
              {thorn && (
                <path
                  transform={
                    'translate(' +
                    (x + u) / 2 +
                    ' ' +
                    (y + v) / 2 +
                    ') rotate(' +
                    (Math.atan2(v - y, u - x) * 180) / Math.PI +
                    ')'
                  }
                  d="M-19 1 L-9 -21 L0 0 L10 21 L19 -1Z"
                  fill="#fb6240"
                  stroke="#ffe7a8"
                  strokeWidth="3"
                />
              )}
            </g>
          );
        })}
        {ghost?.flipped.map((k) => {
          const off = ghost.next.right & (1 << k) ? 8 : 0;
          const [a, b] = edges[k].map((i) => at(i + off));
          return (
            <line
              key={k}
              x1={a[0]}
              y1={a[1]}
              x2={b[0]}
              y2={b[1]}
              stroke="#adfff9"
              strokeDasharray="14 6"
              strokeWidth="9"
            />
          );
        })}
        {last?.snapped.map((k) => {
          const [a, b] = edges[k].map((i) => at(i + (f.right & (1 << k) ? 8 : 0)));
          return (
            <g key={k} transform={'translate(' + (a[0] + b[0]) / 2 + ' ' + (a[1] + b[1]) / 2 + ')'}>
              <path
                className="ml-snap"
                d="M-16-16L16 16 M16-16L-16 16"
                stroke="#ff9164"
                strokeWidth="7"
              />
            </g>
          );
        })}
      </svg>
      {Array.from({ length: 16 }, (_, n) => {
        const [x, y] = at(n);
        const on = f.pins.includes(n),
          can = opts.includes(n) && !!f.buds,
          twin = p.twin === n % 8,
          flower = p.flowers.includes(n) || twin,
          wheel = p.wheels.includes(n);
        if (
          !on &&
          !flower &&
          !wheel &&
          !edges.some(
            (e, i) => e.includes(n % 8) && !(f.cut & (1 << i)) && !!(f.right & (1 << i)) === n >= 8,
          )
        )
          return null;
        const lit = !(f.buds & (1 << n));
        return (
          <button
            key={n}
            className={'ml-node' + (can ? ' ml-can' : '') + (hint === n ? ' ml-hint' : '')}
            data-n={n}
            aria-label={
              (n < 8 ? '左' : '右') +
              ((n % 8) + 1) +
              (on ? '驻针' : '') +
              (wheel ? '旋梭' : flower ? (lit ? '已绣' : twin ? '双生花' : '花') : '') +
              (can ? '可落针' : '')
            }
            tabIndex={can ? 0 : -1}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              if (e.button !== 0 || pointer.current !== null) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              pointer.current = e.pointerId;
              release.current = n;
              if (can) peek(n);
            }}
            onPointerCancel={(e) => {
              if (pointer.current === e.pointerId) {
                pointer.current = null;
                peek();
                release.current = null;
              }
            }}
            onPointerUp={(e) => {
              if (pointer.current !== e.pointerId) return;
              pointer.current = null;
              peek();
              const r = e.currentTarget.getBoundingClientRect();
              if (
                release.current === n &&
                e.clientX >= r.left &&
                e.clientX <= r.right &&
                e.clientY >= r.top &&
                e.clientY <= r.bottom
              )
                go(n);
              release.current = null;
            }}
            onClick={(e) => {
              if (!e.detail) go(n);
            }}
            style={{ left: x / 11 + '%', top: y / 6.8 + '%' }}
          >
            <svg viewBox="-54 -54 108 108">
              {can && (
                <circle
                  r={flower || wheel ? 46 : 34}
                  fill="#132435"
                  stroke="#9cfff2"
                  strokeWidth="6"
                  strokeDasharray="9 4"
                  className="ml-target"
                />
              )}
              <circle
                r={flower || wheel ? 37 : on ? 24 : 17}
                fill="#15142f"
                stroke={on ? '#aaffee' : '#ffc167'}
                strokeWidth="4"
              />
              {flower ? (
                <Flower lit={lit} twin={twin} />
              ) : wheel ? (
                <Wheel />
              ) : (
                <circle r={on ? 14 : 7} fill={on ? '#adffed' : '#ffcb74'} />
              )}
              {hint === n && (
                <path
                  className="ml-prompt"
                  fill="#fffbc2"
                  stroke="#47263d"
                  strokeWidth="4"
                  d="M-22 -85H22L0 -54Z"
                />
              )}
              {twin && p.finale && p.flowers.some((i) => f.buds & (1 << i)) && (
                <path
                  d="M-12-3V-11A12 12 0 0 1 12 -11V-3 M-16 -3H16V17H-16Z"
                  fill="#261f44"
                  stroke="#fff0be"
                  strokeWidth="4"
                />
              )}
              {last?.flower && flower && on && (
                <circle
                  key={f.steps}
                  className="ml-bloom"
                  r="38"
                  fill="none"
                  stroke="#ffe5a6"
                  strokeWidth="4"
                />
              )}
            </svg>
          </button>
        );
      })}
      {f.pins.map((n, i) => {
        const [x, y] = at(n);
        return (
          <svg
            key={i}
            className="ml-needle"
            viewBox="-54 -54 108 108"
            style={{ left: x / 11 + '%', top: y / 6.8 + '%' }}
          >
            <g transform={i ? 'scale(.93)' : 'scale(-.93 .93)'}>{pin}</g>
          </svg>
        );
      })}
    </div>
  );
}
