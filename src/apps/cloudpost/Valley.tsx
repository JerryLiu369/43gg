import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Cabin, Pier } from './Cabin';
import { Passenger } from './Passenger';
import { names, sides, weigh, weight, type Move, type Stop, type Side } from './engine';
import { Snowflake } from 'lucide-react';
import summer from './assets/summer.webp';
import autumn from './assets/autumn.webp';
import winter from './assets/winter.webp';

const backgrounds = [summer, autumn, winter];
const seasons = ['summer', 'autumn', 'winter'];
type Props = {
  season: number;
  stop: Stop;
  move: Move;
  hint: Move | null;
  riding: boolean;
  first: boolean;
  ready: boolean;
  last: boolean;
  select: (side: Side, i: number) => void;
};

function Weather({ season }: { season: number }) {
  return (
    <>
      {season < 2 && (
        <svg
          className="cp-birds"
          viewBox="0 0 140 60"
          fill="none"
          stroke="#30354f"
          strokeWidth="3"
          strokeLinecap="round"
        >
          {[
            [5, 27, 1],
            [50, 12, 0.72],
            [38, 50, 0.55],
            [86, 38, 0.87],
            [119, 12, 0.6],
          ].map(([x, y, s]) => (
            <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
              <path d="M0 0Q10-1 14 6Q18-2 28-4" style={{ animationDelay: -y * 0.1 + 's' }} />
            </g>
          ))}
        </svg>
      )}
      {Array.from({ length: season === 2 ? 65 : 17 }, (_, i) => (
        <i
          key={i}
          className="cp-mote"
          style={{
            left: ((i * 37.93) % 105) + '%',
            animationDelay: (-(i * 3.73) % 13) + 's',
            animationDuration: 7 + (i % 9) + 's',
            width: 3 + (i % 5),
          }}
        />
      ))}
    </>
  );
}

function Ropes({
  w,
  h,
  x,
  y,
  dx,
  dy,
  unit,
  going,
}: {
  w: number;
  h: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  unit: number;
  going: boolean;
}) {
  const dir = Math.sign(dx);
  const end = x + dx;
  const span = w;
  const d = `M${x - dir * span} ${y - span * 0.068} L${x} ${y} L${end} ${y + dy} L${end + dir * span} ${y + dy + span * 0.1}`;
  return (
    <svg aria-hidden className="cp-ropes" viewBox={`0 0 ${w} ${h}`} fill="none">
      {[-unit * 0.077, 0].map((offset, i) => (
        <g key={i} transform={`translate(0 ${offset})`}>
          <path d={d} stroke="#2a2938" strokeWidth={unit * (i ? 0.033 : 0.018)} />
          <path
            d={d}
            transform="translate(0 -1)"
            stroke={i ? '#7c8491' : '#495669'}
            strokeWidth={unit * (i ? 0.012 : 0.007)}
          />
          {i === 1 && (
            <path
              d={d}
              className={going ? 'cp-winch' : ''}
              stroke="#383342"
              strokeWidth={unit * 0.022}
              strokeDasharray={`2 ${unit * 0.042}`}
            />
          )}
        </g>
      ))}
    </svg>
  );
}

// 站台和车窗共用同一组乘客按钮，选座时沿抛物线跳入车厢。
function Rider({
  id,
  i,
  side,
  on,
  lit,
  board,
  riding,
  select,
  size,
  position,
}: {
  id: number;
  i: number;
  side: Side;
  on: boolean;
  lit: boolean;
  board: boolean;
  riding: boolean;
  select: Props['select'];
  size: number;
  position: number[];
}) {
  const node = useRef<HTMLButtonElement>(null);
  const prev = useRef({ position, size, on });
  useLayoutEffect(() => {
    const {
      position: [x, y],
      size: oldSize,
      on: old,
    } = prev.current;
    if (old !== on && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const dx = x - position[0],
        dy = y - position[1];
      node.current?.animate(
        [
          { transform: `translate(${dx}px,${dy}px) scale(${oldSize / size})` },
          {
            transform: `translate(${dx * 0.45}px,${dy * 0.45 - size * 0.8}px) rotate(${Math.sign(dx) * 13}deg)`,
          },
          { transform: 'scale(1.09,.9)', offset: 0.86 },
          { transform: 'none' },
        ],
        { duration: 320, easing: 'ease-in-out' },
      );
    }
    prev.current = { position, size, on };
  });
  const label = (side === 'top' ? '山顶' : '山脚') + names[id] + '，重' + weight(id);
  return (
    <button
      ref={node}
      type="button"
      aria-label={label}
      aria-pressed={on}
      data-testid={`rider-${side}-${i}`}
      className={`cp-rider ${on ? 'is-in' : ''} ${lit ? 'is-lit' : ''} ${board ? 'is-taught' : ''}`}
      style={
        {
          width: size,
          height: size,
          left: position[0] - size / 2,
          top: position[1] - size / 2,
        } as CSSProperties
      }
      disabled={riding}
      onClick={() => select(side, i)}
    >
      <span>
        <Passenger weight={id} />
        <b>{weight(id)}</b>
      </span>
    </button>
  );
}

export default function Valley({ season, stop, move, hint, riding, first, ready, last, select }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [{ w, h }, set] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const ob = new ResizeObserver(
      ([
        {
          contentRect: { width: w, height: h },
        },
      ]) => set({ w, h }),
    );
    ob.observe(ref.current!);
    return () => ob.disconnect();
  }, []);
  const tall = w < h * 1.08;
  const car = Math.min(w * (tall ? 0.391 : 0.188), h * (tall ? 0.255 : 0.29), 354);
  const unit = car / 260;
  const x = tall ? w - car * 0.6 : Math.max(w * 0.325, w * 0.5 - car * 0.835);
  const y = tall ? 0.37 * h - car * 0.98 : 0.158 * h;
  const dx = w - 2 * x,
    dy = h * (tall ? 0.29 : 0.243);
  const platform = x - car * 0.48;
  const angle = (Math.atan(dy / dx) * 180) / Math.PI;
  return (
    <div
      ref={ref}
      className={`cp-valley ${tall ? 'cp-tall' : ''} cp-${seasons[season]}`}
      style={{ backgroundImage: `url("${backgrounds[season]}")` }}
    >
      <Weather season={season} />
      {w > 0 && (
        <>
          <Ropes {...{ w, h, x, y, dx, dy, unit: car, going: riding }} />
          {sides.map((side) => {
            const top = side === 'top';
            const red = top === (stop.trip % 2 === 0);
            const cx = top ? x : x + dx;
            const cy = top ? y : y + dy;
            const floor = cy + unit * 255;
            const sign = top ? 1 : -1;
            const delta = [sign * dx, sign * dy];
            const queue = stop[side];
            const size = Math.min((platform - 8) / (queue.length + 0.07), car * 0.405);
            const mid = platform * 0.5;
            const snow = top ? stop.snow : 0;
            return (
              <div key={side} className={top ? 'cp-top' : 'cp-bottom'}>
                <div className="cp-station" style={{ top: floor }}>
                  <Pier
                    top={top}
                    width={platform}
                    unit={Math.min(car * 0.385, platform * 0.3)}
                    winter={season === 2}
                  />
                </div>
                <div
                  key={stop.trip}
                  className={'cp-car ' + (riding ? 'cp-moving' : '')}
                  style={
                    {
                      left: cx - car * 0.5,
                      top: cy + 74 * unit,
                      width: car,
                      '--dx': delta[0] + 'px',
                      '--dy': delta[1] + 'px',
                    } as CSSProperties
                  }
                >
                  <Cabin
                    red={red}
                    ready={ready}
                    load={weigh(stop, move, side)}
                    slope={angle * 0.72}
                    snow={snow}
                  />
                  {[0, 1].map((i) => (
                    <span className="cp-seat" key={i} style={{ left: (i ? 71.5 : 28.5) + '%' }} />
                  ))}
                  {riding &&
                    move[side].map((i, seat) => (
                      <div
                        key={i}
                        className="cp-rider is-in"
                        style={{
                          width: unit * 93,
                          height: unit * 93,
                          left: (seat === 0 ? 27.5 : 139.5) * unit,
                          top: 40.5 * unit,
                        }}
                      >
                        <span>
                          <Passenger weight={queue[i]} />
                          <b>{weight(queue[i])}</b>
                        </span>
                      </div>
                    ))}
                  {season === 2 && !riding && (top ? snow > 0 : !last) && (
                    <div className="cp-snowtag">
                      <Snowflake size="1.1em" />
                      {top ? '积雪' : '下趟'} +{top ? snow : 2 - move.bottom.length}
                    </div>
                  )}
                </div>
                {queue.map((id, i) => {
                  const seat = move[side].indexOf(i);
                  const on = seat >= 0;
                  if (riding && on) return null;
                  const px = (top ? mid : w - mid) + (i - (queue.length - 1) / 2) * size;
                  return (
                    <Rider
                      key={stop.trip + '-' + i}
                      {...{ id, i, side, on, riding, select }}
                      lit={!!hint && hint[side].includes(i) !== on}
                      board={first && !on && !riding}
                      size={on ? unit * 93 : size}
                      position={
                        on
                          ? [cx + (seat === 0 ? -56 : 56) * unit, cy + 161 * unit]
                          : [px, floor - size * 0.47]
                      }
                    />
                  );
                })}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
