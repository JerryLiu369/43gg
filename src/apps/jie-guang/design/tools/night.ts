// 用法：node design/tools/night.ts [种子数] [每步试探数]，看夜场的塔能爬多高、死在哪
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { nightRoom } from '../../night.ts';
import { climb } from '../../tests/explorer.ts';

const [n = '9', tries = '120'] = process.argv.slice(2);
if (!isMainThread) {
  for (let seed = workerData; seed <= Number(n); seed += 3) {
    const r = climb(nightRoom(seed * 7919), { seed, tries: Number(tries), maxSeconds: Number(process.argv[4] ?? 60) });
    parentPort!.postMessage(`种子 ${seed}  ${r.height} 尺  ${r.seconds.toFixed(0)}s  ${r.cause}`);
  }
} else for (const k of [1, 2, 3]) new Worker(new URL(import.meta.url), { workerData: k, argv: process.argv.slice(2) }).on('message', m => console.log(m));
