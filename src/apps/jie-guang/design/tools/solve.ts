// 用法：node design/tools/solve.ts <关卡前缀,可用逗号分隔> [每项秒数]
// 每关并行找四种打法：最快、拿纸花、灯只跟着人走、从不压灯。
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { ROOMS } from '../../rooms.ts';
import { explore, type Options } from '../../tests/explorer.ts';

const MODES: [string, Options][] = [
  ['通关', { polish: true }], ['纸花', { star: true, seed: 2 }],
  ['灯不动', { lazyLamp: true, seed: 3 }], ['不压灯', { noPress: true, seed: 4 }],
];
if (!isMainThread) {
  const { jobs, next, seconds } = workerData as { jobs: [string, number][]; next: Int32Array; seconds: number };
  for (let i = Atomics.add(next, 0, 1); i < jobs.length; i = Atomics.add(next, 0, 1)) {
    const [id, mode] = jobs[i];
    const r = explore(ROOMS.find(room => room.id === id)!, { seconds, ...MODES[mode][1] });
    parentPort!.postMessage({ id, mode, text: r.seconds?.toFixed(1) ?? `✗${r.closest}` });
  }
} else {
  const [prefix = '', seconds = '5'] = process.argv.slice(2);
  const rooms = ROOMS.filter(r => prefix.split(',').some(p => r.id.startsWith(p)));
  const jobs = rooms.flatMap(r => MODES.map((_, m) => [r.id, m]));
  const next = new Int32Array(new SharedArrayBuffer(4));
  const out = new Map(rooms.map(r => [r.id, [] as string[]]));
  await Promise.all([0, 1, 2].map(() => new Promise<void>(done => {
    const w = new Worker(new URL(import.meta.url), { workerData: { jobs, next, seconds: Number(seconds) } });
    w.on('message', m => { out.get(m.id)![m.mode] = m.text; });
    w.on('exit', () => done());
  })));
  for (const r of rooms) console.log(r.id, r.name, MODES.map(([n], m) => `${n} ${out.get(r.id)![m]}`).join('  '));
}
