import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CELL } from '../core/beach.ts';
import type { Tower } from '../core/castle.ts';

/** 桶模沙塔：微收的筒身、桶箍纹、顶沿与垛口。主塔再叠一层小塔并插一面旗。 */
export function towerGeometry(t: Tower) {
  const R = t.r * CELL;
  const H = t.height;
  const keep = t.kind === 'keep';
  const body = keep ? H * 0.72 : H;
  const pts: THREE.Vector2[] = [];
  pts.push(new THREE.Vector2(R * 1.1, -0.03));
  pts.push(new THREE.Vector2(R * 1.06, 0.0));
  pts.push(new THREE.Vector2(R * 1.02, body * 0.05));
  const bands = keep ? 3 : 2;
  for (let k = 0; k <= bands; k++) {
    const y = body * (0.12 + (0.72 * k) / bands);
    const rr = R * (1 - (0.09 * k) / bands);
    pts.push(new THREE.Vector2(rr, y - 0.008));
    pts.push(new THREE.Vector2(rr * 1.03, y));
    pts.push(new THREE.Vector2(rr, y + 0.008));
  }
  pts.push(new THREE.Vector2(R * 0.9, body * 0.93));
  pts.push(new THREE.Vector2(R * 0.95, body * 0.95));
  pts.push(new THREE.Vector2(R * 0.95, body));
  pts.push(new THREE.Vector2(R * 0.72, body));
  pts.push(new THREE.Vector2(R * 0.72, body * 0.96));
  pts.push(new THREE.Vector2(0.0001, body * 0.96));
  const parts: THREE.BufferGeometry[] = [new THREE.LatheGeometry(pts, 30)];
  // 垛口：顺着塔沿弯的弧形短墙，边角被桶模压圆
  const merlons = (rOut: number, y: number, count: number, size: number) => {
    const rIn = rOut - size * 0.85;
    const span = ((Math.PI * 2) / count) * 0.52;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2;
      const shape = new THREE.Shape();
      shape.absarc(0, 0, rOut - size * 0.08, a - span / 2, a + span / 2, false);
      shape.absarc(0, 0, rIn + size * 0.08, a + span / 2, a - span / 2, true);
      shape.closePath();
      const g = new THREE.ExtrudeGeometry(shape, {
        depth: size * 0.8,
        curveSegments: 5,
        bevelEnabled: true,
        bevelThickness: size * 0.12,
        bevelSize: size * 0.08,
        bevelSegments: 2,
      });
      g.rotateX(-Math.PI / 2);
      g.translate(0, y + size * 0.1, 0);
      g.deleteAttribute('uv');
      parts.push(g);
    }
  };
  merlons(R * 0.95, body, keep ? 9 : 7, R * 0.3);
  if (keep) {
    // 顶上的小塔
    const r2 = R * 0.5;
    const h2 = H * 0.32;
    const p2 = [
      new THREE.Vector2(r2 * 1.05, body - 0.01),
      new THREE.Vector2(r2, body + h2 * 0.1),
      new THREE.Vector2(r2 * 0.94, body + h2 * 0.92),
      new THREE.Vector2(r2 * 1.0, body + h2),
      new THREE.Vector2(0.0001, body + h2),
    ];
    parts.push(new THREE.LatheGeometry(p2, 22));
    merlons(r2, body + h2, 6, r2 * 0.36);
  }
  const merged = mergeGeometries(
    parts.map(p => {
      const g = p.index ? p.toNonIndexed() : p;
      if (g.getAttribute('uv')) g.deleteAttribute('uv');
      return g;
    }),
    false,
  );
  for (const p of parts) p.dispose();
  return merged!;
}

export function towerTopHeight(t: Tower) {
  return t.kind === 'keep' ? t.height * 0.72 + t.height * 0.32 : t.height;
}

export function flagGeometry() {
  const g = new THREE.PlaneGeometry(0.16, 0.1, 10, 2);
  g.translate(0.08, 0, 0);
  return g;
}

export function poleGeometry() {
  const g = new THREE.CylinderGeometry(0.005, 0.006, 0.3, 6);
  g.translate(0, 0.15, 0);
  return g;
}
