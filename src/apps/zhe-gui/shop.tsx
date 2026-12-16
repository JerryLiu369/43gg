import { useState, type CSSProperties } from 'react';
import { SKILLS, stats, visible, costOf, type NodeId, type State, type Stats } from './engine.ts';
import { count } from './render.ts';

const num = (n: number) => (n < 100 ? n.toFixed(1) : count(n));
const pct = (n: number) => num(n * 100) + '%';
const sec = (n: number) => num(n) + ' 秒';
const info: Record<NodeId, [string, (k: Stats) => string]> = {
  edge: ['每斧伤害', (k) => num(k.damage)],
  wide: ['挥斧半径', (k) => num(k.radius)],
  swift: ['同簇再砍间隔', (k) => sec(k.interval)],
  crit: ['会心几率', (k) => pct(k.critChance)],
  critx: ['会心伤害', (k) => num(k.critPower) + ' 倍'],
  chain: ['打落时连锁邻花，造成双倍伤害', (k) => pct(k.chain)],
  rich: ['桂花售价', (k) => num(k.value) + ' 倍'],
  combo: ['连击加成上限', (k) => pct(0.04 * k.comboCap)],
  silver: ['银桂几率，三倍耐久、八倍花价', (k) => pct(k.silver)],
  night: ['每轮月光', (k) => sec(k.duration)],
  regrow: ['花簇重开间隔', (k) => sec(k.regrow)],
  moon: ['月桂子几率，每颗续时 1 秒，每轮至多 10 秒', (k) => pct(k.moon)],
  limb: ['折枝额外花价', (k) => pct(k.limb)],
  red: ['丹桂几率，爆燃波及邻花', (k) => pct(k.red)],
  boom: ['爆燃半径', (k) => num(k.boomRadius)],
  rabbit: ['代为扫花的玉兔', (k) => num(k.rabbits) + ' 只'],
  pestle: ['玉兔间隔与伤害', (k) => sec(k.rabbitInterval) + ' · ' + pct(k.rabbitPower)],
  store: ['离线每分钟按上轮收成入账，至多一小时', (k) => pct(0.08 * k.store)],
};
const ids = Object.keys(SKILLS) as NodeId[];
export function Palace({ s, buy, next }: { s: State; buy: (id: NodeId) => void; next: () => void }) {
  const [focus, setFocus] = useState<NodeId>('edge');
  const [burst, setBurst] = useState<{ id: NodeId; n: number }>();
  const nodes = ids.filter((id) => visible(s, id));
  const xx = nodes.map((id) => SKILLS[id].x),
    yy = nodes.map((id) => SKILLS[id].y);
  const x0 = Math.min(...xx),
    y0 = Math.min(...yy),
    cols = Math.max(...xx) - x0 + 1,
    rows = Math.max(...yy) - y0 + 1;
  const xy = (id: NodeId) => ({ x: SKILLS[id].x - x0 + 0.5, y: SKILLS[id].y - y0 + 0.5 });
  const [label, value] = info[focus];
  const level = s.lv[focus] ?? 0;
  const nextStats = stats({ ...s, lv: { ...s.lv, [focus]: level + 1 } });
  return (
    <section className="zg-palace" data-testid="zg-shop">
      <h2>月宫图</h2>
      <div className="zg-map" style={{ '--cols': cols, '--rows': rows } as CSSProperties}>
        <svg viewBox={'0 0 ' + cols * 100 + ' ' + rows * 100} preserveAspectRatio="none" aria-hidden>
          {nodes.map((id) => {
            const parent = SKILLS[id].req;
            if (!parent) return null;
            const a = xy(parent),
              b = xy(id);
            return <line key={id} x1={a.x * 100} y1={a.y * 100} x2={b.x * 100} y2={b.y * 100} />;
          })}
        </svg>
        {nodes.map((id) => {
          const k = SKILLS[id],
            lv = s.lv[id] ?? 0,
            price = costOf(s, id),
            max = lv >= k.max;
          return (
            <button
              key={id}
              style={{ gridColumn: k.x - x0 + 1, gridRow: k.y - y0 + 1 }}
              data-testid={'zg-skill-' + id}
              data-ready={!max && s.petals >= price}
              data-selected={focus === id}
              onMouseEnter={() => setFocus(id)}
              onFocus={() => setFocus(id)}
              onClick={() => {
                setFocus(id);
                if (!max && s.petals >= price) {
                  buy(id);
                  setBurst({ id, n: lv + 1 });
                }
              }}
            >
              <strong>{k.name}</strong>
              <small>
                {lv} / {k.max}
              </small>
              <span className={max ? undefined : 'zg-price'}>{max ? '已满' : count(price)}</span>
              {burst?.id === id && (
                <i key={burst.n} className="zg-sparks">
                  {Array.from({ length: 18 }, (_, i) => (
                    <i key={i} style={{ transform: 'rotate(' + 20 * i + 'deg)' }} />
                  ))}
                </i>
              )}
            </button>
          );
        })}
      </div>
      <p>
        <span>{label}</span>
        <b>
          {value(stats(s))}
          {level < SKILLS[focus].max ? ' → ' + value(nextStats) : ' · 已满'}
        </b>
      </p>
      <button className="zg-next" data-testid="zg-next" onClick={next}>
        再折一轮<small>（空格）</small>
      </button>
    </section>
  );
}
