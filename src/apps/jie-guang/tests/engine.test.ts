import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorld, gainAt, lightRadius, PRESSED_D, project, step, STEP, VIEW_H, VIEW_W, type Input, type Room, type Shade } from '../engine.ts';
import { nightRoom, NIGHT_H } from '../night.ts';
import { ACTS, ROOMS } from '../rooms.ts';
import { decodeSave, emptySave, loadGhosts } from '../storage.ts';
import { explore, replay, type Move } from './explorer.ts';
import routes from './routes.json' with { type: 'json' };

const idle: Input = { left: false, right: false, down: false, jump: false, press: false, aimX: 800, aimY: 400 };
const plat = (more: Partial<Shade> = {}): Shade => ({ kind: 'plat', art: 'boat', x: 800, y: 600, w: 220, h: 60, d: 0.35, ...more });
const lab = (shades: Shade[], more: Partial<Room> = {}): Room => ({
  id: 'lab', name: '', act: 0, w: VIEW_W, h: VIEW_H, par: 1, spawn: [800, 540], exit: [-500, 0], star: [-500, 0], walls: [],
  shades, moons: [{ x: 800, y: 400, r: 5000 }], ...more,
});
const run = (world: ReturnType<typeof createWorld>, input: Partial<Input>, seconds: number) => {
  let top = world.hero.y;
  for (let i = 0; i < seconds / STEP; i++) {
    step(world, { ...idle, ...input });
    top = Math.min(top, world.hero.y);
  }
  return top;
};

test('影子躲着灯走，越远离幕布跑得越快，灯在正后方时回到挂点', () => {
  const near = plat({ d: 0.15 }), far = plat({ d: 0.4 });
  const at = (s: Shade, lx: number) => project(s, s.x, s.y, lx, 600, 1).x;
  assert.equal(at(far, 800), 800);
  assert.ok(at(far, 600) > 800 && at(far, 1000) < 800);
  assert.ok(at(far, 600) - 800 > at(near, 600) - 800);
  assert.ok(gainAt(0.35, PRESSED_D) > gainAt(0.35, 1) * 1.5);
});

test('站在影子上会被一起带走，相对位置不变', () => {
  const world = createWorld(lab([plat()]), { x: 800, y: 300 });
  run(world, { aimX: 800, aimY: 300 }, 0.8);
  assert.equal(world.hero.on, 0);
  const before = world.hero.x;
  run(world, { aimX: 500, aimY: 300 }, 0.8);
  assert.equal(world.hero.on, 0);
  assert.ok(Math.abs(world.hero.x - before - 300 * gainAt(0.35, 1)) < 3);
});

test('压灯弹射：灯离脚下越远弹得越高，灯在头顶则弹不起来', () => {
  const height = (below: number) => {
    const world = createWorld(lab([plat({ y: 2000 })], { h: 3000, spawn: [800, 1900], moons: [{ x: 800, y: 1800, r: 5000 }] }));
    const hold = (y: number, press = false) => step(world, { ...idle, press, aimY: y - world.camY });
    for (let i = 0; i < 150; i++) hold(2000);
    for (let i = 0; i < 260; i++) hold(2000 + below * Math.min(1, i / 200));
    assert.equal(world.hero.on, 0);
    const from = world.hero.y;
    let top = from;
    for (let i = 0; i < 120; i++) {
      hold(2000 + below, true);
      top = Math.min(top, world.hero.y);
    }
    return from - top;
  };
  const [above, close, far] = [height(-200), height(80), height(190)];
  assert.ok(above < 5, `灯在上方 ${above}`);
  assert.ok(far > close + 120, `近 ${close} 远 ${far}`);
});

test('下坠时把影子扫到脚下能接住人', () => {
  const room = lab([plat({ x: 560, y: 700, d: 0.4 })], { spawn: [800, 200] });
  const missed = createWorld(room, { x: 560, y: 450 });
  run(missed, { aimX: 560, aimY: 450 }, 1.6);
  assert.equal(missed.status, 'dead');
  const saved = createWorld(room, { x: 560, y: 450 });
  run(saved, { aimX: 200, aimY: 450 }, 1.1);
  assert.equal(saved.hero.on, 0);
});

test('黑暗会吃人，压灯会缩小光圈，月光不需要灯', () => {
  const room = lab([], { walls: [{ x: 0, y: 540, w: 1600, h: 400 }], moons: [] });
  const world = createWorld(room);
  assert.ok(Math.abs(lightRadius(world) - 450) < 1);
  run(world, { aimX: 1500, aimY: 100 }, 2.2);
  assert.equal(world.cause, 'dark');
  const safe = createWorld({ ...room, moons: [{ x: 800, y: 500, r: 200 }] });
  run(safe, { aimX: 1500, aimY: 100, press: true }, 2.2);
  assert.equal(safe.status, 'play');
  assert.ok(lightRadius(safe) < 330);
});

test('纸蛾扑光，和别的影子相反', () => {
  const world = createWorld(lab([{ ...plat({ x: 800, y: 600, d: 0.2 }), kind: 'moth', leash: 300 }], { spawn: [800, 540] }));
  const before = world.cur[0];
  run(world, { aimX: 1100, aimY: 500 }, 1.5);
  assert.ok(world.cur[0] > before + 60);
});

test('剪刀和墨也躲灯，灯放在前头能推回去', () => {
  const chase = { dir: 'right', start: 300, speed: 0, g: 0.3 } as const;
  const lineWith = (aimX: number) => {
    const world = createWorld(lab([], { chase, walls: [{ x: 0, y: 540, w: 1600, h: 400 }], spawn: [1000, 540] }));
    run(world, { aimX }, 1);
    return world.chaseLine;
  };
  assert.ok(lineWith(900) < lineWith(300) - 100);
});

test('同样的输入得到同样的结果', () => {
  const moves: Move[] = [[40, 2, 700, 500], [30, 10, 500, 600], [60, 18, 900, 800]];
  const a = replay(ROOMS[0], moves), b = replay(ROOMS[0], moves);
  assert.deepEqual([a.hero, a.lamp], [b.hero, b.lamp]);
});

test('每一场、每个灯座之后都有一条走得通的路', () => {
  const list = routes as unknown as { id: string; mark: number; moves: Move[] }[];
  for (const room of ROOMS) for (let mark = -1; mark < (room.marks?.length ?? 0); mark++) {
    const route = list.find(r => r.id === room.id && r.mark === mark);
    assert.ok(route, `${room.id} 缺少走法`);
    const world = replay(room, route.moves, mark);
    const last = mark < 0 || mark + 1 >= room.marks!.length;
    assert.ok(last ? world.status === 'won' : world.mark > mark, `${room.id} 灯座 ${mark} 走不通了，运行 design/tools/routes.ts`);
  }
});

test('灯不离头顶的懒办法过不了后面几幕的入门关', () => {
  for (const id of ['1-2', '3-1', '4-1']) {
    assert.equal(explore(ROOMS.find(r => r.id === id)!, { lazyLamp: true, seconds: 0.6 }).won, false, id);
  }
});

test('关卡资料完整，出口、风车和灯座都在台面范围里', () => {
  assert.equal(new Set(ROOMS.map(r => r.id)).size, ROOMS.length);
  for (const room of ROOMS) {
    assert.ok(ACTS[room.act]);
    for (const [x, y] of [room.spawn, room.exit, room.star, ...(room.marks ?? []), ...(room.oils ?? [])]) {
      assert.ok(x > 0 && x < room.w && y > 0 && y < room.h, room.id);
    }
    for (const [x, y] of [room.spawn, room.exit, ...(room.marks ?? [])]) {
      assert.ok(room.walls.some(w => x >= w.x && x <= w.x + w.w && w.y === y), `${room.id} ${x},${y} 悬空`);
    }
  }
});

test('夜场同种子同塔，相邻落脚处不会断得太远', () => {
  assert.deepEqual(nightRoom(5), nightRoom(5));
  assert.notDeepEqual(nightRoom(5).shades, nightRoom(6).shades);
  for (let seed = 1; seed < 40; seed++) {
    const room = nightRoom(seed);
    const ys = [room.spawn[1], ...room.shades.filter(s => s.kind !== 'thorn').map(s => s.y), ...room.walls.map(w => w.y)].sort((a, b) => b - a);
    for (let i = 1; i < ys.length; i++) assert.ok(ys[i - 1] - ys[i] < 330, `种子 ${seed}`);
    assert.ok(ys[ys.length - 1] < 800 && room.h === NIGHT_H);
  }
});

test('存档损坏时回到初始状态，部分字段坏了只丢那几项', () => {
  assert.deepEqual(decodeSave('{坏'), emptySave());
  assert.deepEqual(decodeSave('null'), emptySave());
  const save = decodeSave(JSON.stringify({ reached: 4.7, best: { '1-1': 3.2, '1-2': 'x' }, stars: { '1-1': true, '1-2': 1 }, falls: -3, night: null }));
  assert.equal(save.reached, 4);
  assert.deepEqual(save.best, { '1-1': 3.2 });
  assert.deepEqual(save.stars, { '1-1': true });
  assert.equal(save.falls, 0);
  assert.deepEqual(loadGhosts({ getItem: () => '{"1-1":[1,2,3],"1-2":[1,2]}', setItem() {} }), { '1-2': [1, 2] });
});
