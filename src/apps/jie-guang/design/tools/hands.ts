// 用法：node design/tools/hands.ts <场次前缀,逗号分隔> [每段秒数]
// 生手节奏（0.2～0.55 秒一个决定）能不能过，过了以后带手抖重放还剩几成。用来排难度。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { ROOMS } from '../../rooms.ts';
import { explore, steadiness } from '../../tests/explorer.ts';

if (!isMainThread) {
  const { jobs, next, seconds } = workerData as { jobs: [string, number][]; next: Int32Array; seconds: number };
  for (let i = Atomics.add(next, 0, 1); i < jobs.length; i = Atomics.add(next, 0, 1)) {
    const [id, mark] = jobs[i];
    const room = ROOMS.find(r => r.id === id)!;
    const end = performance.now() + seconds * 1000;
    let best = 0, time = 0, found = 0;
    for (let seed = 1; performance.now() < end; seed++) {
      const r = explore(room, { seed, slow: true, mark, seconds: (end - performance.now()) / 1000 });
      if (!r.won) break;
      found++;
      if (steadiness(room, r.moves, { mark, runs: 1, shake: 0 }) < 1) throw new Error(`${id} 回放对不上`);
      const s = steadiness(room, r.moves, { mark, runs: 60 });
      if (s >= best) { best = s; time = r.seconds!; }
    }
    parentPort!.postMessage({ i, text: `${id}${mark >= 0 ? ' 灯座' + (mark + 1) : ''} ${room.name}  解 ${found}  稳 ${Math.round(best * 100)}%  用时 ${time.toFixed(1)}` });
  }
} else {
  const [prefix = '', seconds = '4'] = process.argv.slice(2);
  const jobs = ROOMS.filter(r => prefix.split(',').some(p => r.id.startsWith(p)))
    .flatMap(r => [-1, ...(r.marks ?? []).map((_, i) => i)].map(m => [r.id, m]));
  const next = new Int32Array(new SharedArrayBuffer(4));
  const out: string[] = [];
  await Promise.all([0, 1, 2].map(() => new Promise<void>(done => {
    const w = new Worker(new URL(import.meta.url), { workerData: { jobs, next, seconds: Number(seconds) } });
    w.on('message', m => { out[m.i] = m.text; });
    w.on('exit', () => done());
  })));
  console.log(out.join('\n'));
}
