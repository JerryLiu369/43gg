import assert from 'node:assert/strict';
import test from 'node:test';
import { BEDROCK, cohesion, erodibility, reposeTan } from './beach.ts';
import { collapse, placeTowers } from './castle.ts';
import { buildBeach, DAYS, getDay, NX, NY } from './levels.ts';
import { BUCKET_CAP, DT, Session } from './session.ts';
import { planWaves, waveSurface } from './waves.ts';

const tick = (s: Session, n: number) => {
  for (let k = 0; k < n; k++) s.tick();
};

test('湿沙最结实：半湿沙休止角最大、最难冲走', () => {
  assert.ok(reposeTan(0.5, 0) > reposeTan(0.05, 0));
  assert.ok(reposeTan(0.5, 0) > reposeTan(1, 0));
  assert.ok(cohesion(0.5) > cohesion(0.05));
  assert.ok(erodibility(0.5, 0) < erodibility(0.05, 0));
  assert.ok(erodibility(1, 0) > erodibility(0.5, 0));
  // 拍实让墙更陡、更耐冲
  assert.ok(reposeTan(0.5, 1) > reposeTan(0.5, 0));
  assert.ok(erodibility(0.5, 1) < erodibility(0.5, 0));
});

test('浪谱可复现：同一种子同一组浪，最后有一道疯狗浪', () => {
  for (const day of DAYS) {
    const a = planWaves(day.waves, day.duration, day.seed);
    const b = planWaves(day.waves, day.duration, day.seed);
    assert.deepEqual(a, b);
    assert.ok(a.length > day.duration / day.waves.interval / 2, day.id);
    const rogue = a.filter(w => w.rogue);
    assert.equal(rogue.length, 1, day.id);
    assert.ok(Math.abs(rogue[0].t0 - (day.waves.rogueAt ?? NaN)) < 1e-6);
    // 浪只在窗口内起作用
    assert.equal(waveSurface(a, -100, 0, 0, 1.4), 0);
  }
  const other = planWaves(DAYS[0].waves, DAYS[0].duration, DAYS[0].seed + 1);
  assert.notDeepEqual(other, planWaves(DAYS[0].waves, DAYS[0].duration, DAYS[0].seed));
});

test('每一天的沙滩都完整：海在近处、城堡在干沙上', () => {
  for (const day of DAYS) {
    const beach = buildBeach(day);
    assert.equal(beach.nx, NX);
    assert.equal(beach.ny, NY);
    const mid = Math.floor(NX / 2);
    assert.ok(beach.b[mid] < day.tideFrom, `${day.id} 外海要在水下`);
    for (const spec of day.castle) {
      const i = Math.round(spec.y) * NX + Math.round(spec.x);
      assert.ok(beach.b[i] > day.tideTo, `${day.id} 塔基要高过最高潮位`);
      assert.equal(beach.rock[i], 0);
    }
  }
});

test('模拟稳定：水深不为负、没有 NaN，沙量守恒', () => {
  const s = new Session(getDay('d4')!, { skipTutorial: true });
  const b = s.beach;
  const sand0 = b.sandVolume();
  tick(s, 900);
  for (let i = 0; i < b.n; i++) {
    assert.ok(Number.isFinite(b.b[i]) && Number.isFinite(b.h[i]), `NaN @${i}`);
    assert.ok(b.h[i] >= 0, `负水深 @${i}`);
    assert.ok(b.b[i] >= BEDROCK - 1e-6);
    assert.ok(b.m[i] >= 0 && b.m[i] <= 1.0001);
  }
  // 冲刷与坍塌只搬沙不造沙；外海边界的海绵层会吞吐极少一点
  const drift = Math.abs(b.sandVolume() - sand0);
  assert.ok(drift < 0.02 * BUCKET_CAP * 10, `沙量漂移 ${drift}`);
});

test('挖进桶里的沙一粒不少地堆回去', () => {
  const s = new Session(getDay('d1')!, { skipTutorial: true });
  const b = s.beach;
  const before = b.sandVolume();
  let dug = 0;
  for (let k = 0; k < 400 && s.bucket.vol < BUCKET_CAP - 1e-6; k++) dug += s.dig(40, 80, 3.2, DT);
  assert.ok(Math.abs(s.bucket.vol - BUCKET_CAP) < 1e-6, '桶装满就停');
  assert.ok(Math.abs(dug - BUCKET_CAP) < 1e-6);
  assert.equal(s.dig(40, 80, 3.2, DT), 0, '满桶挖不动');
  assert.ok(Math.abs(b.sandVolume() - (before - BUCKET_CAP)) < 1e-6);
  let piled = 0;
  for (let k = 0; k < 400 && s.bucket.vol > 0; k++) piled += s.pile(70, 85, 3.2, DT);
  assert.equal(s.bucket.vol, 0);
  assert.ok(Math.abs(piled - BUCKET_CAP) < 1e-6);
  assert.ok(Math.abs(b.sandVolume() - before) < 1e-6);
  // 越挖越湿：挖到水位附近桶里是湿沙
  assert.ok(s.bucket.m > 0);
});

test('同一桶沙：湿沙能堆出陡墙，干沙会塌成矮坡', () => {
  const crest = (moist: number) => {
    const s = new Session(getDay('d1')!, { skipTutorial: true });
    const b = s.beach;
    const y = 85;
    s.bucket = { vol: BUCKET_CAP, m: moist };
    for (let k = 0; k < 900 && s.bucket.vol > 0; k++) {
      s.pile(50 + (k % 12), y, 3, DT);
      if (k % 2) s.tick();
    }
    tick(s, 240);
    let mx = 0;
    for (let x = 44; x <= 68; x++) {
      for (let yy = y - 6; yy <= y + 6; yy++) mx = Math.max(mx, b.b[yy * NX + x] - b.b0[yy * NX + x]);
    }
    return mx;
  };
  const damp = crest(0.55);
  const dry = crest(0.05);
  assert.ok(damp > dry + 0.015, `湿沙墙高 ${damp.toFixed(3)}，干沙 ${dry.toFixed(3)}`);
});

test('大潮夜：城堡后面低于潮位的坑会从沙底渗出水来', () => {
  const day = getDay('d5')!;
  const s = new Session(day, { skipTutorial: true });
  const b = s.beach;
  // 推到高潮
  s.tt = day.duration * 0.8;
  tick(s, 30);
  s.drainEvents();
  const keep = s.towers.find(t => t.kind === 'keep')!;
  // 主塔背后：离海最远、地面高过潮位
  const y = Math.round(keep.y + keep.r + 3);
  const x0 = Math.round(keep.x - 6);
  for (let x = x0; x <= x0 + 12; x++) {
    for (const i of [y * NX + x, (y + 1) * NX + x]) {
      assert.ok(b.b[i] > s.tide + 0.01, '坑原本在潮位之上');
      assert.equal(b.h[i], 0);
      b.b[i] = s.tide - 0.05;
    }
  }
  const holeWater = () => {
    let v = 0;
    for (let x = x0; x <= x0 + 12; x++) v += b.h[y * NX + x] + b.h[(y + 1) * NX + x];
    return v;
  };
  tick(s, 120);
  assert.ok(holeWater() > 0.05, `坑里渗出了 ${holeWater().toFixed(3)}`);
  assert.ok(s.drainEvents().some(e => e.type === 'seep'));
});

test('塔脚被掏空会塌成一堆湿沙', () => {
  const s = new Session(getDay('d1')!, { skipTutorial: true });
  const b = s.beach;
  const t = s.towers[1];
  // 环绕塔基挖一圈深沟
  for (let y = Math.floor(t.y - t.r - 2); y <= t.y + t.r + 2; y++) {
    for (let x = Math.floor(t.x - t.r - 2); x <= t.x + t.r + 2; x++) {
      const d = Math.hypot(x - t.x, y - t.y);
      if (d > t.r + 0.3 && d < t.r + 1.7) b.b[y * NX + x] = t.base - 0.12;
    }
  }
  const sand0 = b.sandVolume();
  let fell = false;
  for (let k = 0; k < 60 * 10 && !fell; k++) {
    s.tick();
    fell = s.drainEvents().some(e => e.type === 'fall' && e.tower === t);
  }
  assert.ok(fell, '塔应该塌');
  assert.equal(t.fallen, true);
  assert.ok(b.sandVolume() > sand0, '塔身的沙落回了地面');
  assert.equal(s.keepFallen(), false);
});

test('主塔倒了这一天就结束，零星', () => {
  const s = new Session(getDay('d2')!, { skipTutorial: true });
  const keep = s.towers.find(t => t.kind === 'keep')!;
  keep.hp = 0;
  collapse(s.beach, keep);
  let guard = 0;
  while (s.phase !== 'done' && guard++ < 60 * 20) s.tick();
  assert.equal(s.phase, 'done');
  assert.deepEqual(s.result, { survived: false, standing: s.towers.length - 1, total: s.towers.length, stars: 0 });
});

test('塔基压实、不被浪冲：placeTowers 只占干沙', () => {
  for (const day of DAYS) {
    const beach = buildBeach(day);
    const towers = placeTowers(beach, day.castle);
    for (const t of towers) {
      const i = Math.round(t.y) * NX + Math.round(t.x);
      assert.equal(beach.solid[i], 1);
      assert.ok(beach.cap[i] > beach.b[i]);
    }
  }
});
