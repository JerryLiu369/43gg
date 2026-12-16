// 固定种子按定稿数值模拟。每轮另计九秒选技能，不包含倒树与顿帧。
import * as E from '../engine.ts';
export function run(speed: number) {
  if (!Number.isFinite(speed) || speed <= 0) throw new RangeError('速度必须为正');
  const s = E.createState();
  const per: number[] = [0, 0, 0, 0, 0, 0];
  let seconds = 0,
    broke = 0;
  let cur = { x: 0, y: 300 };
  const early: string[] = [];
  while (!s.finished && s.rounds < 130) {
    const ph = s.phase;
    const r = E.startRound(s, 1000 + s.rounds);
    const k = E.stats(s);
    let target: E.Cluster | null = null,
      think = 0;
    while (!r.over) {
      think -= 0.05;
      if (think <= 0 || !target || target.dead > 0) {
        think = 0.3;
        let best = -1e9;
        for (const c of r.clusters)
          if (c.dead <= 0) {
            let n = 0;
            for (const o of r.clusters) if (o.dead <= 0 && Math.hypot(o.x - c.x, o.y - c.y) < k.radius) n++;
            const score = n * 120 - Math.hypot(c.x - cur.x, c.y - cur.y);
            if (score > best) {
              best = score;
              target = c;
            }
          }
      }
      if (target) {
        const dx = target.x - cur.x,
          dy = target.y - cur.y,
          d = Math.hypot(dx, dy) || 1,
          m = Math.min(d, speed * 0.05);
        cur.x += (dx / d) * m;
        cur.y += (dy / d) * m;
      }
      E.tick(s, r, 0.05, cur);
    }
    per[ph]++;
    seconds += r.clock + 9;
    if (s.rounds <= 3)
      early.push(`${Math.round(r.earned)}/${Math.round((r.felled ? 1 : 1 - r.heart / r.heartMax) * 100)}%`);
    let n = 0;
    for (;;) {
      const ids = (Object.keys(E.SKILLS) as E.NodeId[])
        .filter((id) => E.visible(s, id) && (s.lv[id] ?? 0) < E.SKILLS[id].max && E.costOf(s, id) <= s.petals)
        .sort((a, b) => E.costOf(s, a) - E.costOf(s, b));
      if (!ids.length) break;
      E.buy(s, ids[0]);
      n++;
    }
    if (!n) broke++;
  }
  const total = Object.values(s.lv).reduce((a, b) => a + (b ?? 0), 0);
  return { finished: s.finished, minutes: +(seconds / 60).toFixed(1), rounds: s.rounds, per, broke, total, early };
}
if (import.meta.main) for (const speed of [350, 550, 850]) console.log(speed, run(speed));
