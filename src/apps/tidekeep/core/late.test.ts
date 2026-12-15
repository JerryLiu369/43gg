import assert from 'node:assert/strict';
import test from 'node:test';
import { getDay } from './levels.ts';
import { BUCKET_CAP, Session, type Tool } from './session.ts';
import { emptySave, isUnlocked, recordResult } from './storage.ts';

type Pt = [number, number];
type Job = { tool: Tool; path: Pt[]; until: 'full' | 'empty' | 'time'; time?: number; at?: number };

/**
 * 输入回放：笔刷以每秒 16 格沿折线来回拖，和手指拖动一样逐帧推进模拟。
 * 不碰模拟内部状态，只调用玩家能做的挖、堆、拍。
 */
function replay(dayId: string, jobs: Job[]) {
  const s = new Session(getDay(dayId)!, { skipTutorial: true });
  s.brush.r = 3.2;
  const cursor = new Map<string, { d: number; dir: number }>();
  let k = 0;
  let t = 0;
  const falls: string[] = [];
  let seeps = 0;
  while (s.phase !== 'done') {
    const job = jobs[k];
    // 带 at 的一步要等潮水时钟走到才开始：玩家歇一会儿再回来补墙
    if (job && (job.at ?? 0) <= s.tt) {
      const segs = job.path.slice(1).map((b, i) => {
        const a = job.path[i];
        return { a, b, len: Math.hypot(b[0] - a[0], b[1] - a[1]) };
      });
      const total = segs.reduce((x, g) => x + g.len, 0) || 1;
      const key = JSON.stringify(job.path);
      const c = cursor.get(key) ?? { d: 0, dir: 1 };
      cursor.set(key, c);
      c.d += (c.dir * 16) / 60;
      if (c.d > total) (c.d = total), (c.dir = -1);
      if (c.d < 0) (c.d = 0), (c.dir = 1);
      let r = c.d;
      let p = job.path[0];
      for (const g of segs) {
        if (r <= g.len) {
          const q = r / (g.len || 1);
          p = [g.a[0] + (g.b[0] - g.a[0]) * q, g.a[1] + (g.b[1] - g.a[1]) * q];
          break;
        }
        r -= g.len;
      }
      s.setBrush(job.tool, p[0], p[1], true);
      t += 1 / 60;
      const finished =
        (job.until === 'full' && s.bucket.vol >= BUCKET_CAP - 1e-6) ||
        (job.until === 'empty' && s.bucket.vol <= 1e-7) ||
        (job.until === 'time' && t >= (job.time ?? 1)) ||
        t > 20;
      if (finished) {
        s.setBrush(job.tool, p[0], p[1], false);
        k++;
        t = 0;
      }
    }
    s.tick();
    for (const e of s.drainEvents()) {
      if (e.type === 'fall') falls.push(`${e.tower.kind}:${e.cause}`);
      if (e.type === 'seep') seeps++;
    }
  }
  return { result: s.result!, falls, seeps };
}

const haul = (src: Pt[], dst: Pt[], n: number): Job[] =>
  Array.from({ length: n }, () => [
    { tool: 'dig', path: src, until: 'full' } as Job,
    { tool: 'pile', path: dst, until: 'empty' } as Job,
  ]).flat();

const ring = (x: number, y: number, r: number): Pt[] =>
  Array.from({ length: 13 }, (_, k) => [x + Math.cos((k / 12) * Math.PI * 2) * r, y - Math.sin((k / 12) * Math.PI * 2) * r]);

test('第五天可以开放：前四天守住就解锁', () => {
  let save = emptySave();
  for (const id of ['d1', 'd2', 'd3', 'd4']) {
    assert.equal(isUnlocked(save, 4), false);
    save = recordResult(save, id, { survived: true, standing: 1, total: 4, stars: 1 });
  }
  assert.equal(isUnlocked(save, 4), true);
});

test('大潮夜的老套路：像前几天那样就近挖沟、堆马蹄墙，沟里渗水，守不全', () => {
  const d = getDay('d5')!;
  const [keep] = d.castle;
  const horse: Pt[] = [
    [keep.x - 18, keep.y - 2],
    [keep.x - 16, keep.y - 10],
    [keep.x - 6, keep.y - 14],
    [keep.x + 6, keep.y - 14],
    [keep.x + 16, keep.y - 10],
    [keep.x + 18, keep.y - 2],
  ];
  // 沟就挖在墙外四格
  const moat = horse.map(([x, y]): Pt => [x + Math.sign(x - keep.x) * 4, y - 4]);
  const batch = (n: number, at: number): Job[] => {
    const jobs = haul(moat, horse, n);
    jobs[0] = { ...jobs[0], at };
    return [...jobs, { tool: 'pat', path: horse, until: 'time', time: 3 }];
  };
  const { result, seeps } = replay('d5', [...batch(6, 0), ...batch(5, 45), ...batch(4, 90)]);
  assert.ok(seeps > 0, '城边的沟应该渗水');
  assert.ok(result.stars < 3, `老套路拿到了 ${result.stars} 星`);
});

test('大潮夜的新做法：趁潮低去远处取湿沙，筑堤并给塔脚培土，整座城守得住', () => {
  const d = getDay('d5')!;
  const far: Pt[] = [
    [38, 60],
    [74, 60],
  ];
  const dike: Pt[] = [
    [36, 80],
    [40, 72],
    [56, 70],
    [72, 72],
    [76, 80],
  ];
  const collars = d.castle.map(t => ring(t.x, t.y, t.r + 2.4));
  const plan = [
    ...haul(far, dike, 8),
    ...collars.flatMap(c => haul(far, c, 1)),
    ...haul(far, dike, 4),
    ...collars.flatMap(c => haul([[38, 66], [74, 66]], c, 1)),
  ];
  const { result, falls, seeps } = replay('d5', plan);
  assert.deepEqual(falls, []);
  assert.equal(result.stars, 3);
  // 只在远处取沙，城边没有挖出会渗水的坑
  assert.equal(seeps, 0);
});

test('大潮夜在城边挖沟：沟底渗出水来', () => {
  const d = getDay('d5')!;
  const [keep] = d.castle;
  const ditch: Pt[] = [
    [keep.x - 3, keep.y - keep.r - 6],
    [keep.x + 3, keep.y - keep.r - 6],
  ];
  const dump: Pt[] = [
    [keep.x - 14, keep.y - keep.r - 12],
    [keep.x + 14, keep.y - keep.r - 12],
  ];
  const s = new Session(d, { skipTutorial: true });
  s.brush.r = 3.2;
  let seep = false;
  // 只挖开头半分钟：潮还低，也照样渗
  for (let k = 0; k < 60 * 30 && !seep; k++) {
    const full = s.bucket.vol >= BUCKET_CAP - 1e-6;
    const [a, b] = full ? dump : ditch;
    const q = (Math.sin(k / 20) + 1) / 2;
    if (full || s.bucket.vol > 0 && s.brush.tool === 'pile') {
      s.setBrush('pile', a[0] + (b[0] - a[0]) * q, a[1], true);
    } else s.setBrush('dig', a[0] + (b[0] - a[0]) * q, a[1], true);
    s.tick();
    seep = s.drainEvents().some(e => e.type === 'seep');
  }
  assert.ok(seep, '沟挖到潮位以下就该渗水');
});
