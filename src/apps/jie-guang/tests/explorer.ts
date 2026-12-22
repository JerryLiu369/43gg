// 自动玩家：只通过 Input 操作，像人一样每 0.1～0.2 秒做一次决定，灯受同样的惯性限制。
// 用来证明关卡走得通，也用来找「不动灯就能过」这类偷懒打法。
import { cloneWorld, createWorld, step, VIEW_H, VIEW_W, type Input, type Room, type World } from '../engine.ts';

/** [步数, 按键位, 灯 x, 灯 y]，按键位 1 左 2 右 4 下 8 跳 16 压灯 */
export type Move = [number, number, number, number];

export function toInput([, keys, aimX, aimY]: Move): Input {
  return {
    left: !!(keys & 1), right: !!(keys & 2), down: !!(keys & 4), jump: !!(keys & 8), press: !!(keys & 16), aimX, aimY,
  };
}

/** 开场时鼠标停的位置，浏览器试玩也从这里起手 */
export const REST = { x: 800, y: (Math.round(400 * 0.9) - 0.5) / 0.9 };
/** 1440×900 视口里能落在整数像素上的灯位 */
const snap = (x: number, y: number): [number, number] => [Math.round(x / 10) * 10, (Math.round(y * 0.9) - 0.5) / 0.9];

export function replay(room: Room, moves: Move[], mark = -1) {
  const world = createWorld(room, REST, mark < 0 ? undefined : { mark, t: 0, star: false });
  for (const move of moves) {
    const input = toInput(move);
    for (let i = 0; i < move[0] && world.status === 'play'; i++) step(world, input);
    world.events.length = 0;
  }
  return world;
}

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Node = { world: World; from: Node | null; move: Move | null; seen: number; steps: number; slot: number };

export type Options = {
  seed?: number;
  seconds?: number;
  /** 灯跟着小人走、从不主动使用：偷懒打法 */
  lazyLamp?: boolean;
  noPress?: boolean;
  star?: boolean;
  /** 从第几个灯座出发，走到下一个灯座或出口就算赢 */
  mark?: number;
  /** 像生手一样慢慢决定，每次 0.2～0.55 秒 */
  slow?: boolean;
  /** 接着某个局面往下走 */
  from?: World;
  /** 找到后继续优化时间 */
  polish?: boolean;
};

export function explore(room: Room, options: Options = {}) {
  const random = rng(options.seed ?? 1);
  const deadline = performance.now() + (options.seconds ?? 20) * 1000;
  const cells = new Map<string, Node>();
  const list: Node[] = [];
  let best: Node | null = null;
  let closest = Infinity;
  let tries = 0;
  const key = (w: World) => {
    const h = w.hero;
    return [
      Math.round(h.x / 45), Math.round(h.y / 45), Math.round((w.lamp.x - h.x) / 170), Math.round((w.lamp.y - h.y) / 170),
      w.lamp.press ? 1 : 0, w.star ? 1 : 0, h.vy < -500 ? 1 : 0, room.chase ? Math.round(w.t * 1.5) : 0,
      w.oilTaken.map(Number).join(''),
    ].join();
  };
  const add = (node: Node) => {
    const id = key(node.world);
    const old = cells.get(id);
    if (old && old.steps <= node.steps) return;
    // 换上新节点，不改旧的：旧节点可能已经是别人的来路
    node.slot = old ? old.slot : list.length;
    list[node.slot] = node;
    cells.set(id, node);
  };
  const mark = options.from?.mark ?? options.mark ?? -1;
  const goalMark = mark + 1 < (room.marks?.length ?? 0) ? mark + 1 : -1;
  const [goalX, goalY] = goalMark >= 0 ? room.marks![goalMark] : room.exit;
  add({ world: options.from ?? createWorld(room, REST, mark < 0 ? undefined : { mark, t: 0, star: false }), from: null, move: null, seen: 0, steps: 0, slot: 0 });

  while (performance.now() < deadline) {
    tries++;
    // 三选一取访问最少的，偶尔从最新的前沿出发
    let node = list[Math.floor(random() * list.length)];
    for (let i = 0; i < 3; i++) {
      const other = random() < 0.35 ? list[list.length - 1 - Math.floor(random() * Math.min(60, list.length))] : list[Math.floor(random() * list.length)];
      if (other.seen < node.seen) node = other;
    }
    node.seen++;
    let at = node;
    let aim: [number, number] = [at.world.lamp.x - at.world.camX, at.world.lamp.y - at.world.camY];
    let press = at.world.lamp.press;
    for (let depth = 0; depth < 7; depth++) {
      const world = cloneWorld(at.world);
      const h = world.hero;
      if (options.lazyLamp) {
        aim = [h.x - world.camX, h.y - 150 - world.camY];
        press = false;
      } else if (random() < 0.45) {
        const angle = random() * Math.PI * 2;
        const far = 60 + random() * 380;
        aim = [h.x - world.camX + Math.cos(angle) * far, h.y - world.camY + Math.sin(angle) * far];
        aim = snap(Math.min(VIEW_W - 10, Math.max(10, aim[0])), Math.min(VIEW_H - 10, Math.max(10, aim[1])));
      }
      if (!options.lazyLamp && !options.noPress && random() < 0.25) press = !press;
      const r = random();
      const goal = goalX > h.x ? 2 : 1;
      let keys = r < 0.5 ? goal : r < 0.72 ? 3 - goal : 0;
      if (random() < 0.45) keys |= 8;
      if (random() < 0.05) keys |= 4;
      if (press) keys |= 16;
      const move: Move = [options.slow ? 24 + 6 * Math.floor(random() * 8) : 10 + Math.floor(random() * 16), keys, aim[0], aim[1]];
      const input = toInput(move);
      let steps = 0;
      while (steps < move[0] && world.status === 'play') {
        step(world, input);
        steps++;
        if (options.lazyLamp) {
          input.aimX = world.hero.x - world.camX;
          input.aimY = world.hero.y - 150 - world.camY;
        }
      }
      if (world.status === 'dead') break;
      const next: Node = { world, from: at, move: [steps, move[1], move[2], move[3]], seen: 0, steps: at.steps + steps, slot: 0 };
      if (best && next.steps >= best.steps) break;
      closest = Math.min(closest, Math.hypot(world.hero.x - goalX, world.hero.y - goalY));
      if (world.status === 'won' || (goalMark >= 0 && world.mark === goalMark)) {
        if (!options.star || world.star) best = next;
        break;
      }
      add(next);
      at = next;
    }
    if (best && !options.polish) break;
  }
  const moves: Move[] = [];
  for (let n: Node | null = best; n?.move; n = n.from) moves.unshift(n.move);
  return { won: !!best, world: best?.world, seconds: best ? best.steps / 120 : null, moves, tries, cells: cells.size, closest: Math.round(closest) };
}

/** 同一套走法，时机和落点都带上手抖，重放很多次看还剩多少能过。越低越难。 */
export function steadiness(room: Room, moves: Move[], options: { mark?: number; runs?: number; seed?: number; shake?: number } = {}) {
  const shake = options.shake ?? 1;
  const random = rng(options.seed ?? 9);
  const mark = options.mark ?? -1;
  const goalMark = mark + 1 < (room.marks?.length ?? 0) ? mark + 1 : -1;
  const runs = options.runs ?? 120;
  let won = 0;
  for (let i = 0; i < runs; i++) {
    const shaky = moves.map(([n, k, x, y]): Move => [Math.max(4, Math.round(n + (random() - 0.5) * 10 * shake)), k, x + (random() - 0.5) * 44 * shake, y + (random() - 0.5) * 44 * shake]);
    shaky.push([90, shaky[shaky.length - 1][1], shaky[shaky.length - 1][2], shaky[shaky.length - 1][3]]);
    const world = replay(room, shaky, mark);
    if (world.status === 'won' || (goalMark >= 0 && world.mark >= goalMark)) won++;
  }
  return won / runs;
}

/** 边走边看两三步的滚动规划，用来爬夜场这种没有尽头的塔 */
export function climb(room: Room, options: { seed: number; tries?: number; maxSeconds?: number }) {
  const random = rng(options.seed);
  let world = createWorld(room);
  const moves: Move[] = [];
  const limit = (options.maxSeconds ?? 120) * 120;
  let top = world.hero.y;
  let steps = 0;
  while (world.status === 'play' && steps < limit) {
    let best: { score: number; plan: Move[] } | null = null;
    for (let i = 0; i < (options.tries ?? 200); i++) {
      const w = cloneWorld(world);
      const plan: Move[] = [];
      let aim: [number, number] = [w.lamp.x - w.camX, w.lamp.y - w.camY];
      let press = false;
      let high = w.hero.y;
      for (let k = 0; k < 6 && w.status === 'play'; k++) {
        if (random() < 0.7) {
          const a = random() * Math.PI * 2, far = 60 + random() * 330;
          aim = [w.hero.x - w.camX + Math.cos(a) * far, w.hero.y - w.camY + Math.sin(a) * far];
        }
        press = random() < 0.35;
        const r = random();
        const move: Move = [22 + Math.floor(random() * 36), (r < 0.38 ? 1 : r < 0.76 ? 2 : 0) | (random() < 0.5 ? 8 : 0) | (press ? 16 : 0), Math.round(aim[0]), Math.round(aim[1])];
        const input = toInput(move);
        for (let s = 0; s < move[0] && w.status === 'play'; s++) step(w, input);
        plan.push(move);
        if (w.hero.on !== -1 || w.hero.wet) high = Math.min(high, w.hero.y);
      }
      const safe = w.hero.on !== -1 || w.hero.wet ? 0 : 160;
      const score = (w.status === 'dead' ? 5000 : 0) + high * 0.7 + w.hero.y * 0.3 + w.hero.dark * 420 + safe - w.oilLeft * 420;
      if (w.status === 'won') return { height: Math.round((room.spawn[1] - room.exit[1]) / 33), seconds: (steps + 240) / 120, cause: '到顶', moves: [...moves, ...plan] };
      if (!best || score < best.score) best = { score, plan };
    }
    for (const move of best!.plan.slice(0, 1)) {
      const input = toInput(move);
      for (let s = 0; s < move[0] && world.status === 'play'; s++) { step(world, input); steps++; }
      moves.push(move);
    }
    world.events.length = 0;
    top = Math.min(top, world.hero.y);
  }
  return { height: Math.round((room.spawn[1] - top) / 33), seconds: steps / 120, cause: world.cause || '时间到', moves };
}
