// 用法：node design/tools/routes.ts [每段秒数]
// 给每一场、每个灯座找一条能原样回放的走法，写进 tests/routes.json。改了关卡或手感后重跑。
import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { ROOMS } from '../../rooms.ts';
import { explore } from '../../tests/explorer.ts';

const jobs = ROOMS.flatMap(r => [-1, ...(r.marks ?? []).map((_, i) => i)].map(mark => ({ id: r.id, mark })));
if (!isMainThread) {
  const { next, seconds } = workerData as { next: Int32Array; seconds: number };
  for (let i = Atomics.add(next, 0, 1); i < jobs.length; i = Atomics.add(next, 0, 1)) {
    const { id, mark } = jobs[i];
    const room = ROOMS.find(x => x.id === id)!;
    // 从开场出发的要一口气走到出口，中途的灯座当作路标；从灯座出发的只走到下一站
    let r = explore(room, { slow: true, seed: 5, seconds, mark });
    let moves = [...r.moves];
    for (let seed = 6; mark < 0 && seed < 40 && r.won && r.world!.status !== 'won'; seed++) {
      const from = r.world!;
      from.events.length = 0;
      const more = explore(room, { slow: true, seed, seconds: seconds / 4, from });
      // 上一段收得太险，追兵已经贴身时接不下去，就整段重来
      r = more.won ? more : explore(room, { slow: true, seed, seconds, mark });
      moves = more.won ? [...moves, ...more.moves] : [...r.moves];
    }
    r.won &&= r.world!.status === 'won' || mark >= 0;
    parentPort!.postMessage({ i, moves: r.won ? moves : null });
  }
} else {
  const next = new Int32Array(new SharedArrayBuffer(4));
  const out: unknown[] = [];
  await Promise.all([0, 1, 2].map(() => new Promise<void>(done => {
    const w = new Worker(new URL(import.meta.url), { workerData: { next, seconds: Number(process.argv[2] ?? 12) } });
    w.on('message', m => { out[m.i] = { ...jobs[m.i], moves: m.moves }; if (!m.moves) console.log('没找到', jobs[m.i]); });
    w.on('exit', () => done());
  })));
  writeFileSync(new URL('../../tests/routes.json', import.meta.url), '[\n' + out.map(r => JSON.stringify(r)).join(',\n') + '\n]\n');
  console.log(out.length, '段');
}
