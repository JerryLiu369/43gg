import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CELL } from '../core/beach.ts';
import { headlandWidth, NX, NY, profile } from '../core/levels.ts';
import type { Session, Tool } from '../core/session.ts';
import {
  farSeaFragment,
  farSeaVertex,
  flagFragment,
  flagVertex,
  particleFragment,
  particleVertex,
  plasticFragment,
  rockFragment,
  seabedFragment,
  seabedVertex,
  skyFragment,
  skyVertex,
  boulderVertex,
  outerVertex,
  solidFragment,
  solidVertex,
  terrainFragment,
  terrainVertex,
  waterFragment,
  waterVertex,
} from './materials.ts';
import { PALETTES, sunDirection, type Palette, type RGB } from './palette.ts';
import { flagGeometry, poleGeometry, towerGeometry, towerTopHeight } from './towers.ts';

export const WORLD_W = NX * CELL;
export const WORLD_D = NY * CELL;

const lin = (c: RGB) => new THREE.Vector3(c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2);

interface TowerView {
  group: THREE.Group;
  body: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  flag?: THREE.Mesh;
  fallAnim: number;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  size: number;
  r: number;
  g: number;
  b: number;
  a: number;
  drag: number;
  grav: number;
}

const MAX_PARTICLES = 900;

const BRUSH_COLORS: Record<Tool, THREE.Color> = {
  dig: new THREE.Color(0.95, 0.55, 0.3),
  pile: new THREE.Color(1.0, 0.92, 0.6),
  pat: new THREE.Color(0.6, 0.9, 1.0),
};

export class TideScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.05, 400);
  private session: Session;
  private palette: Palette;
  private common: Record<string, THREE.IUniform>;
  private stateTex: THREE.DataTexture;
  private auxTex: THREE.DataTexture;
  private flowTex: THREE.DataTexture;
  private stateData: Float32Array;
  private auxData: Float32Array;
  private flowData: Float32Array;
  private terrainMat: THREE.ShaderMaterial;
  private waterMat: THREE.ShaderMaterial;
  private farMat: THREE.ShaderMaterial;
  private gridGeo: THREE.BufferGeometry;
  private disposables: { dispose(): void }[] = [];
  private towerViews: TowerView[] = [];
  private particles: Particle[] = [];
  private pGeo: THREE.BufferGeometry;
  private pPos: Float32Array;
  private pCol: Float32Array;
  private pSize: Float32Array;
  private pMat: THREE.ShaderMaterial;
  private width = 1;
  private height = 1;
  private waveUniform: THREE.Vector4[];
  private raycaster = new THREE.Raycaster();
  private time = 0;
  /** 镜头微动 */
  private shake = 0;
  private camBase = new THREE.Vector3();
  private camTarget = new THREE.Vector3();
  portrait = false;
  /** 软件光栅化：画面降级保流畅 */
  readonly software: boolean;

  constructor(canvas: HTMLCanvasElement, session: Session) {
    this.session = session;
    this.palette = PALETTES[session.day.time];
    this.software = softwareGL();
    // 软件渲染（无显卡的机器、无头浏览器）关掉多重采样，分辨率由控制器压低
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.software, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setClearColor(0x000000, 1);
    const n = NX * NY;
    this.stateData = new Float32Array(n * 4);
    this.auxData = new Float32Array(n * 4);
    this.flowData = new Float32Array(n * 4);
    const mkTex = (data: Float32Array) => {
      const t = new THREE.DataTexture(data, NX, NY, THREE.RGBAFormat, THREE.FloatType);
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.needsUpdate = true;
      this.disposables.push(t);
      return t;
    };
    this.stateTex = mkTex(this.stateData);
    this.auxTex = mkTex(this.auxData);
    this.flowTex = mkTex(this.flowData);
    this.waveUniform = Array.from({ length: 16 }, () => new THREE.Vector4());

    this.common = {
      uSunDir: { value: new THREE.Vector3() },
      uDiscDir: { value: new THREE.Vector3() },
      uSunColor: { value: new THREE.Vector3() },
      uZenith: { value: new THREE.Vector3() },
      uHorizon: { value: new THREE.Vector3() },
      uAmbient: { value: new THREE.Vector3() },
      uBounce: { value: new THREE.Vector3() },
      uDeep: { value: new THREE.Vector3() },
      uShallow: { value: new THREE.Vector3() },
      uCloud: { value: new THREE.Vector3() },
      uSandTint: { value: new THREE.Vector3() },
      uCloudCover: { value: 0.3 },
      uGlow: { value: 1 },
      uNight: { value: 0 },
      uTime: { value: 0 },
      uFog: { value: 0.012 },
      tState: { value: this.stateTex },
      tAux: { value: this.auxTex },
      tFlow: { value: this.flowTex },
      uGrid: { value: new THREE.Vector2(NX, NY) },
      uCell: { value: CELL },
      uTide: { value: session.tide },
    };
    this.applyPalette(this.palette);

    this.gridGeo = gridGeometry();
    this.disposables.push(this.gridGeo);

    // 天穹
    const skyGeo = new THREE.SphereGeometry(200, 32, 16);
    const skyMat = this.material(skyVertex, skyFragment, {}, { side: THREE.BackSide, depthWrite: false });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.frustumCulled = false;
    sky.renderOrder = -10;
    this.scene.add(sky);
    this.disposables.push(skyGeo);

    // 外海海床
    const bedGeo = new THREE.PlaneGeometry(400, 330, 40, 40);
    bedGeo.rotateX(-Math.PI / 2);
    {
      const bp = bedGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < bp.count; i++) {
        const z = bp.getZ(i) - 165 + 0.05;
        bp.setZ(i, z);
        bp.setX(i, bp.getX(i) + WORLD_W / 2);
        bp.setY(i, Math.max(-3, profile(0) + z * 0.035) - 0.004);
      }
    }
    const bed = new THREE.Mesh(bedGeo, this.material(seabedVertex, seabedFragment, {}));
    bed.frustumCulled = false;
    this.scene.add(bed);
    this.disposables.push(bedGeo);

    // 远海
    const farGeo = farSeaGeometry();
    this.farMat = this.material(farSeaVertex, farSeaFragment, {
      uWaves: { value: this.waveUniform },
      uTT: { value: 0 },
      uC: { value: 1.4 },
      uIdle: { value: 1 },
      uSimT: { value: 0 },
      uMidX: { value: WORLD_W / 2 },
      uSeabed: { value: profile(0) },
    }, { transparent: true, depthWrite: false });
    const far = new THREE.Mesh(farGeo, this.farMat);
    far.renderOrder = 1;
    far.frustumCulled = false;
    this.scene.add(far);
    this.disposables.push(farGeo);

    // 礁岬与外侧沙丘
    const outerGeo = outerGeometry(session.day.seed, session.beach);
    const outerMat = this.material(outerVertex, rockFragment, {});
    const outer = new THREE.Mesh(outerGeo, outerMat);
    this.scene.add(outer);
    this.disposables.push(outerGeo);

    // 礁岬上的巨石
    const boulderGeo = bouldersGeometry(session.day.seed, session);
    const boulderMat = this.material(boulderVertex, rockFragment, {});
    const boulders = new THREE.Mesh(boulderGeo, boulderMat);
    this.scene.add(boulders);
    this.disposables.push(boulderGeo);

    // 地形
    this.terrainMat = this.material(terrainVertex, terrainFragment, {
      uBrush: { value: new THREE.Vector4(0, 0, 0, 0) },
      uBrushColor: { value: new THREE.Color() },
      uZone: { value: new THREE.Vector4() },
      uZoneOn: { value: 0 },
      uTowerA: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
      uTowerB: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
      uFeet: { value: Array.from({ length: 20 }, () => new THREE.Vector4()) },
    });
    const terrain = new THREE.Mesh(this.gridGeo, this.terrainMat);
    terrain.frustumCulled = false;
    this.scene.add(terrain);

    // 水面
    this.waterMat = this.material(waterVertex, waterFragment, {}, { transparent: true, depthWrite: false });
    const water = new THREE.Mesh(this.gridGeo, this.waterMat);
    water.frustumCulled = false;
    water.renderOrder = 2;
    this.scene.add(water);

    // 沙塔
    for (const t of session.towers) this.addTower(t);

    // 孩子留下的东西与脚印
    this.addProps();
    this.placeFootprints();

    // 粒子
    this.pGeo = new THREE.BufferGeometry();
    this.pPos = new Float32Array(MAX_PARTICLES * 3);
    this.pCol = new Float32Array(MAX_PARTICLES * 4);
    this.pSize = new Float32Array(MAX_PARTICLES);
    this.pGeo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    this.pGeo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 4));
    this.pGeo.setAttribute('size', new THREE.BufferAttribute(this.pSize, 1));
    this.pMat = new THREE.ShaderMaterial({
      vertexShader: particleVertex,
      fragmentShader: particleFragment,
      uniforms: { uScale: { value: 800 } },
      transparent: true,
      depthWrite: false,
    });
    const points = new THREE.Points(this.pGeo, this.pMat);
    points.frustumCulled = false;
    points.renderOrder = 5;
    this.scene.add(points);
    this.disposables.push(this.pGeo, this.pMat);
  }

  private material(
    vertexShader: string,
    fragmentShader: string,
    extra: Record<string, THREE.IUniform>,
    opts: Partial<THREE.ShaderMaterialParameters> = {},
  ) {
    const mat = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { ...this.common, ...extra },
      ...opts,
    });
    this.disposables.push(mat);
    return mat;
  }

  applyPalette(p: Palette) {
    const u = this.common;
    const sd = sunDirection(p);
    (u.uSunDir.value as THREE.Vector3).set(sd[0], sd[1], sd[2]).normalize();
    const dd = sunDirection(p, true);
    (u.uDiscDir.value as THREE.Vector3).set(dd[0], dd[1], dd[2]).normalize();
    (u.uSunColor.value as THREE.Vector3).copy(lin(p.sunColor)).multiplyScalar(p.sunIntensity * 1.75);
    (u.uZenith.value as THREE.Vector3).copy(lin(p.zenith));
    (u.uHorizon.value as THREE.Vector3).copy(lin(p.horizon));
    (u.uAmbient.value as THREE.Vector3).copy(lin(p.ambient));
    (u.uBounce.value as THREE.Vector3).copy(lin(p.bounce));
    (u.uDeep.value as THREE.Vector3).copy(lin(p.deepWater));
    (u.uShallow.value as THREE.Vector3).copy(lin(p.shallowWater));
    (u.uCloud.value as THREE.Vector3).copy(lin(p.cloud));
    (u.uSandTint.value as THREE.Vector3).set(p.sandTint[0], p.sandTint[1], p.sandTint[2]);
    u.uCloudCover.value = p.cloudCover;
    u.uGlow.value = p.glow;
    u.uNight.value = p.night;
    u.uFog.value = p.fog;
  }

  private placeFootprints() {
    const feet = this.terrainMat.uniforms.uFeet.value as THREE.Vector4[];
    if (this.palette.night > 0.5) return;
    const keep = this.session.towers.find(t => t.kind === 'keep')!;
    // 从城堡后面走向镜头一侧（买冰棍去了）
    let x = keep.x * CELL + 0.35;
    let z = keep.y * CELL + keep.r * CELL + 0.35;
    const seed = this.session.day.seed;
    for (let k = 0; k < 20; k++) {
      const wob = Math.sin(k * 0.9 + seed) * 0.25;
      const dir = 0.25 + wob * 0.4; // 朝 +z 略偏右
      const side = k % 2 === 0 ? -1 : 1;
      const fx = x + Math.cos(dir) * 0.055 * side;
      const fz = z - Math.sin(dir) * 0.055 * side;
      feet[k].set(fx, fz, -dir + Math.PI / 2 + Math.PI, 1);
      x += Math.sin(dir) * 0.19;
      z += Math.cos(dir) * 0.19;
    }
  }

  private addProps() {
    const night = this.palette.night > 0.5;
    const b = this.session.beach;
    const place = (obj: THREE.Object3D, gx: number, gy: number, lift = 0) => {
      obj.position.set(gx * CELL, b.sampleB(gx, gy) + lift, gy * CELL);
      this.scene.add(obj);
    };
    const mat = (c: [number, number, number]) =>
      this.material(solidVertex, plasticFragment, { uColor: { value: new THREE.Vector3(...c) } }, { side: THREE.DoubleSide });
    // 红色小桶（侧倒）
    const bucket = new THREE.Group();
    const prof = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.06, 0.0),
      new THREE.Vector2(0.085, 0.13),
      new THREE.Vector2(0.09, 0.135),
      new THREE.Vector2(0.083, 0.135),
      new THREE.Vector2(0.078, 0.005),
    ];
    const bg = new THREE.LatheGeometry(prof, 24);
    const body = new THREE.Mesh(bg, mat(night ? [0.5, 0.25, 0.3] : [0.86, 0.22, 0.18]));
    bucket.add(body);
    bucket.rotation.set(0, 0.7, Math.PI / 2 - 0.15);
    place(bucket, 22, 91, 0.075);
    // 蓝色小铲
    const spade = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.008, 0.09), mat([0.2, 0.45, 0.85]));
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 8), mat([0.95, 0.75, 0.25]));
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.14;
    spade.add(blade, shaft);
    spade.rotation.y = -0.8;
    place(spade, 27, 93, 0.01);
    // 人字拖
    const flip = (dx: number, rot: number) => {
      const g = new THREE.CylinderGeometry(0.045, 0.045, 0.012, 16);
      g.scale(0.62, 1, 1.45);
      const m = new THREE.Mesh(g, mat(night ? [0.3, 0.5, 0.6] : [0.25, 0.7, 0.75]));
      m.rotation.y = rot;
      place(m, 84 + dx, 94, 0.006);
      this.disposables.push(g);
    };
    flip(0, 0.2);
    flip(1.6, -0.15);
    this.disposables.push(bg, blade.geometry, shaft.geometry);
  }

  private addTower(t: Session['towers'][number]) {
    const geo = towerGeometry(t);
    const mat = this.material(solidVertex, solidFragment, {
      uHp: { value: 1 },
      uWetLine: { value: t.base },
      uHurt: { value: 0 },
      uSeed: { value: t.id * 7.3 },
      uHeight: { value: towerTopHeight(t) },
      uBase: { value: new THREE.Vector3(t.x * CELL, t.base, t.y * CELL) },
    });
    const body = new THREE.Mesh(geo, mat);
    const group = new THREE.Group();
    group.position.set(t.x * CELL, t.base, t.y * CELL);
    group.add(body);
    this.disposables.push(geo);
    const view: TowerView = { group, body, mat, fallAnim: 0 };
    if (t.kind === 'keep') {
      const pole = new THREE.Mesh(poleGeometry(), this.material(solidVertex, flagFragment, { uFlagColor: { value: new THREE.Color(0.55, 0.42, 0.3) } }));
      pole.position.set(0, towerTopHeight(t) - 0.02, 0);
      const flag = new THREE.Mesh(
        flagGeometry(),
        this.material(flagVertex, flagFragment, { uFlagColor: { value: new THREE.Color(0.93, 0.33, 0.24) } }, { side: THREE.DoubleSide }),
      );
      flag.position.set(0.004, towerTopHeight(t) + 0.22, 0);
      group.add(pole, flag);
      this.disposables.push(pole.geometry, flag.geometry);
      view.flag = flag;
    }
    this.scene.add(group);
    this.towerViews.push(view);
  }

  resize(width: number, height: number, dpr: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.width, this.height, false);
    this.portrait = this.width / this.height < 0.85;
    this.fitCamera();
  }

  /** 菜单背景用更开阔的取景 */
  menuView = false;

  setMenuView(v: boolean) {
    this.menuView = v;
    this.fitCamera();
  }

  private fitCamera() {
    const aspect = this.width / this.height;
    const cam = this.camera;
    cam.aspect = aspect;
    const towers = this.session.towers;
    const cx = (towers.reduce((a, t) => a + t.x, 0) / towers.length) * CELL;
    const cz = (towers.reduce((a, t) => a + t.y, 0) / towers.length) * CELL;
    // 俯角、视角、目标处需要容纳的宽度、城堡在屏幕上的高度（自上而下的比例）
    const [pitch, fov, widthNeeded, yFrac] = this.portrait
      ? this.menuView
        ? [34, 58, 7.2, 0.36]
        : [46, 52, 4.9, 0.52]
      : this.menuView
        ? [22, 48, WORLD_W * 1.15, 0.47]
        : [45, 46, 7.6, 0.5];
    const tx = this.portrait ? Math.max(widthNeeded / 2, Math.min(WORLD_W - widthNeeded / 2, cx)) : WORLD_W / 2;
    cam.fov = fov;
    const half = Math.tan(((fov / 2) * Math.PI) / 180);
    const dist = widthNeeded / (2 * half * aspect);
    const pr = (pitch * Math.PI) / 180;
    // 游玩时取景中心往海边挪一点：城前的墙、湿沙带和来浪都在画面中间，不被塔身挡住
    const tz = this.menuView ? cz : this.portrait ? cz - 0.7 : cz - 0.8;
    this.camTarget.set(tx, 0.1, tz);
    this.camBase.set(tx, 0.1 + Math.sin(pr) * dist, tz + Math.cos(pr) * dist);
    cam.position.copy(this.camBase);
    cam.lookAt(this.camTarget);
    // 平移取景窗：城堡落在 yFrac 处，透视不变
    const shift = yFrac - 0.5;
    cam.setViewOffset(this.width, this.height, 0, -this.height * shift * 2 * 0.5, this.width, this.height);
    cam.updateProjectionMatrix();
    this.pMat.uniforms.uScale.value = (this.height * this.renderer.getPixelRatio()) / (2 * half);
  }

  /** 屏幕坐标 → 网格坐标（格） */
  pick(clientX: number, clientY: number, rect: DOMRect): { x: number; y: number } | null {
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const ray = this.raycaster.ray;
    if (ray.direction.y >= -1e-4) return null;
    const beach = this.session.beach;
    let y = 0.05;
    let px = 0;
    let pz = 0;
    for (let k = 0; k < 6; k++) {
      const t = (y - ray.origin.y) / ray.direction.y;
      px = ray.origin.x + ray.direction.x * t;
      pz = ray.origin.z + ray.direction.z * t;
      const gx = px / CELL;
      const gy = pz / CELL;
      y = beach.sampleB(gx, gy);
    }
    const gx = px / CELL;
    const gy = pz / CELL;
    if (gx < -2 || gy < -2 || gx > NX + 1 || gy > NY + 1) return null;
    return { x: gx, y: gy };
  }

  setBrush(x: number, y: number, r: number, tool: Tool, active: boolean, visible: boolean) {
    const u = this.terrainMat.uniforms;
    (u.uBrush.value as THREE.Vector4).set(x * CELL, y * CELL, visible ? r * CELL : 0, active ? 1 : 0);
    (u.uBrushColor.value as THREE.Color).copy(BRUSH_COLORS[tool]);
  }

  setZone(zone: [number, number, number, number] | null) {
    const u = this.terrainMat.uniforms;
    if (!zone) {
      u.uZoneOn.value = 0;
      return;
    }
    u.uZoneOn.value = 1;
    (u.uZone.value as THREE.Vector4).set(zone[0] * CELL, zone[1] * CELL, zone[2] * CELL, zone[3] * CELL);
  }

  addShake(v: number) {
    this.shake = Math.min(1, this.shake + v);
  }

  private upload() {
    const s = this.session;
    const b = s.beach;
    const n = b.n;
    const st = this.stateData;
    const ax = this.auxData;
    const fl = this.flowData;
    const { h, foam, ux, uy } = b;
    const sed = b.s;
    for (let i = 0; i < n; i++) {
      const k = i * 4;
      st[k] = b.b[i];
      st[k + 1] = h[i];
      st[k + 2] = b.m[i];
      st[k + 3] = foam[i];
      ax[k] = b.b[i];
      ax[k + 1] = b.c[i];
      ax[k + 2] = b.dist[i];
      ax[k + 3] = b.rock[i];
      fl[k] = ux[i];
      fl[k + 1] = uy[i];
      fl[k + 2] = sed[i];
      // 被挖低了多少：夜里沟底渗水会发光
      const dug = b.b0[i] - b.b[i];
      fl[k + 3] = dug > 0 ? dug : 0;
    }
    this.stateTex.needsUpdate = true;
    this.auxTex.needsUpdate = true;
    this.flowTex.needsUpdate = true;
  }

  // ———— 粒子 ————
  private spawn(p: Partial<Particle> & { x: number; y: number; z: number }) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
    this.particles.push({
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      max: 0.6,
      size: 0.012,
      r: 1,
      g: 1,
      b: 1,
      a: 1,
      drag: 1.5,
      grav: 9.8,
      ...p,
    });
  }

  sandSpray(gx: number, gy: number, moist: number, count: number, up = 1) {
    const b = this.session.beach;
    const y = b.sampleB(gx, gy);
    const c = sandColor(moist);
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.2 + Math.random() * 0.6;
      this.spawn({
        x: gx * CELL + (Math.random() - 0.5) * 0.12,
        y: y + 0.01,
        z: gy * CELL + (Math.random() - 0.5) * 0.12,
        vx: Math.cos(a) * sp,
        vz: Math.sin(a) * sp,
        vy: (0.6 + Math.random() * 1.0) * up,
        max: 0.35 + Math.random() * 0.3,
        size: 0.008 + Math.random() * 0.012,
        r: c[0] * (0.85 + Math.random() * 0.2),
        g: c[1] * (0.85 + Math.random() * 0.2),
        b: c[2] * (0.85 + Math.random() * 0.2),
      });
    }
  }

  splash(gx: number, gy: number, power: number) {
    const b = this.session.beach;
    const i = b.idx(Math.max(0, Math.min(NX - 1, Math.round(gx))), Math.max(0, Math.min(NY - 1, Math.round(gy))));
    const y = b.b[i] + b.h[i];
    const night = this.palette.night > 0.5;
    const count = Math.round(14 + power * 30);
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.3 + Math.random() * 0.9) * (0.6 + power * 0.6);
      this.spawn({
        x: gx * CELL + (Math.random() - 0.5) * 0.4,
        y: y + 0.02,
        z: gy * CELL + (Math.random() - 0.5) * 0.4,
        vx: Math.cos(a) * sp * 0.6,
        vz: Math.sin(a) * sp * 0.6 - 0.2,
        vy: 0.8 + Math.random() * (1.2 + power * 1.6),
        max: 0.5 + Math.random() * 0.5,
        size: 0.014 + Math.random() * 0.03,
        r: night ? 0.45 : 0.95,
        g: night ? 0.95 : 0.97,
        b: 1,
        a: night ? 0.9 : 0.8,
        drag: 0.8,
      });
    }
  }

  dust(t: Session['towers'][number]) {
    const b = this.session.beach;
    for (let k = 0; k < 90; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * t.r * CELL;
      const c = sandColor(0.6 + Math.random() * 0.3);
      this.spawn({
        x: t.x * CELL + Math.cos(a) * r,
        y: t.base + Math.random() * t.height,
        z: t.y * CELL + Math.sin(a) * r,
        vx: Math.cos(a) * (0.2 + Math.random() * 0.8),
        vz: Math.sin(a) * (0.2 + Math.random() * 0.8),
        vy: Math.random() * 1.2,
        max: 0.6 + Math.random() * 0.7,
        size: 0.015 + Math.random() * 0.03,
        r: c[0],
        g: c[1],
        b: c[2],
      });
    }
    void b;
  }

  private updateParticles(dt: number) {
    const ps = this.particles;
    const b = this.session.beach;
    let w = 0;
    for (let k = 0; k < ps.length; k++) {
      const p = ps[k];
      p.life += dt;
      if (p.life >= p.max) continue;
      p.vy -= p.grav * dt;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d;
      p.vz *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const ground = b.sampleB(p.x / CELL, p.z / CELL);
      if (p.y < ground) {
        p.y = ground;
        p.vy *= -0.2;
        p.vx *= 0.4;
        p.vz *= 0.4;
      }
      ps[w++] = p;
    }
    ps.length = w;
    for (let k = 0; k < MAX_PARTICLES; k++) {
      if (k < w) {
        const p = ps[k];
        this.pPos[k * 3] = p.x;
        this.pPos[k * 3 + 1] = p.y;
        this.pPos[k * 3 + 2] = p.z;
        const fade = 1 - p.life / p.max;
        this.pCol[k * 4] = p.r;
        this.pCol[k * 4 + 1] = p.g;
        this.pCol[k * 4 + 2] = p.b;
        this.pCol[k * 4 + 3] = p.a * Math.min(1, fade * 3);
        this.pSize[k] = p.size;
      } else {
        this.pSize[k] = 0;
        this.pCol[k * 4 + 3] = 0;
      }
    }
    (this.pGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.pGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    (this.pGeo.attributes.size as THREE.BufferAttribute).needsUpdate = true;
  }

  private updateTowers(dt: number) {
    const s = this.session;
    const b = s.beach;
    s.towers.forEach((t, k) => {
      const v = this.towerViews[k];
      if (!v) return;
      // 塔脚的水线
      let wl = t.base;
      const R = t.r + 1.2;
      for (let a = 0; a < 8; a++) {
        const x = Math.round(t.x + Math.cos((a / 8) * Math.PI * 2) * R);
        const y = Math.round(t.y + Math.sin((a / 8) * Math.PI * 2) * R);
        if (x < 0 || y < 0 || x >= NX || y >= NY) continue;
        const i = b.idx(x, y);
        if (b.h[i] > 0.002) wl = Math.max(wl, b.b[i] + b.h[i] + 0.01);
      }
      const ta = (this.terrainMat.uniforms.uTowerA.value as THREE.Vector4[])[k];
      const tb = (this.terrainMat.uniforms.uTowerB.value as THREE.Vector4[])[k];
      if (ta) {
        const vis = v.group.visible ? 1 : 0;
        const sc = v.group.scale.y;
        ta.set(v.group.position.x, t.y * CELL, t.r * CELL * (t.kind === 'keep' ? 0.95 : 1), v.group.position.y + towerTopHeight(t) * sc);
        tb.set(t.base, vis, t.fallen ? 1 - v.fallAnim : 1, 0);
      }
      const u = v.mat.uniforms;
      u.uWetLine.value = Math.max(u.uWetLine.value - dt * 0.004, wl);
      u.uHp.value = t.hp;
      u.uHurt.value = t.hurt;
      const lean = (1 - t.hp) * 0.22;
      if (t.fallen) {
        v.fallAnim = Math.min(1, v.fallAnim + dt / 0.9);
        const f = v.fallAnim;
        const e = f * f;
        v.group.rotation.set(t.leanY * (lean + e * 1.1), 0, -t.leanX * (lean + e * 1.1));
        v.group.position.y = t.base - e * t.height * 0.6;
        v.group.scale.set(1 + e * 0.35, 1 - e * 0.75, 1 + e * 0.35);
        v.group.visible = f < 1;
      } else {
        v.group.rotation.set(t.leanY * lean, 0, -t.leanX * lean);
        const wob = t.hurt * 0.01 * Math.sin(this.time * 40);
        v.group.position.x = t.x * CELL + wob;
      }
    });
  }

  render(dt: number) {
    const s = this.session;
    this.time += dt;
    const u = this.common;
    u.uTime.value = this.time;
    u.uTide.value = s.tide;
    this.upload();
    // 远海浪
    const fu = this.farMat.uniforms;
    let k = 0;
    for (const w of s.waves) {
      if (k >= 16) break;
      if (w.t0 < s.tt - 12 || w.t0 > s.tt + 30) continue;
      this.waveUniform[k++].set(w.t0, w.amp, w.tau, w.angle);
    }
    for (; k < 16; k++) this.waveUniform[k].set(0, 0, 1, 0);
    fu.uTT.value = s.tt;
    fu.uC.value = s.celerity;
    fu.uSimT.value = s.t;
    fu.uIdle.value = s.tutorial ? 1 : Math.max(0, 1 - s.tt / 3);
    this.updateTowers(dt);
    this.updateParticles(dt);
    // 镜头微震
    this.shake = Math.max(0, this.shake - dt * 2.5);
    const sh = this.shake * this.shake * 0.03;
    this.camera.position.set(
      this.camBase.x + (Math.random() - 0.5) * sh,
      this.camBase.y + (Math.random() - 0.5) * sh,
      this.camBase.z,
    );
    this.renderer.render(this.scene, this.camera);
  }

  /** 世界坐标投到屏幕（CSS 像素），给界面标注用 */
  project(gx: number, gy: number, height: number) {
    const v = new THREE.Vector3(gx * CELL, height, gy * CELL).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.width, y: (-v.y * 0.5 + 0.5) * this.height, visible: v.z < 1 };
  }

  dispose() {
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.scene.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

function sandColor(m: number): RGB {
  const dry: RGB = [0.94, 0.86, 0.69];
  const damp: RGB = [0.8, 0.67, 0.47];
  const wet: RGB = [0.5, 0.4, 0.29];
  const t1 = Math.min(1, Math.max(0, (m - 0.1) / 0.4));
  const t2 = Math.min(1, Math.max(0, (m - 0.62) / 0.35));
  const c: RGB = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const a = dry[k] + (damp[k] - dry[k]) * t1;
    c[k] = a + (wet[k] - a) * t2;
  }
  return c;
}

function gridGeometry() {
  const g = new THREE.BufferGeometry();
  const n = NX * NY;
  const cells = new Float32Array(n * 2);
  const pos = new Float32Array(n * 3);
  for (let y = 0; y < NY; y++) {
    for (let x = 0; x < NX; x++) {
      const i = y * NX + x;
      cells[i * 2] = x;
      cells[i * 2 + 1] = y;
      pos[i * 3] = x * CELL;
      pos[i * 3 + 2] = y * CELL;
    }
  }
  const idx: number[] = [];
  for (let y = 0; y < NY - 1; y++) {
    for (let x = 0; x < NX - 1; x++) {
      const a = y * NX + x;
      const b = a + 1;
      const c = a + NX;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('cell', new THREE.BufferAttribute(cells, 2));
  g.setIndex(idx);
  return g;
}

function farSeaGeometry() {
  // 近岸密、远处疏；向两侧延伸到礁岬之外
  const cols = 110;
  const rows = 80;
  const pos: number[] = [];
  const idx: number[] = [];
  const mid = WORLD_W / 2;
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    const z = -Math.pow(t, 2.4) * 320 + 0.02;
    for (let c = 0; c <= cols; c++) {
      // 中间密、两侧疏，向两边铺到天边
      const u = (c / cols) * 2 - 1;
      const xx = mid + Math.sign(u) * (Math.abs(u) < 0.5 ? Math.abs(u) * 2 * 8 : 8 + Math.pow((Math.abs(u) - 0.5) * 2, 2.2) * 400);
      pos.push(xx, 0, z);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = a + cols + 1;
      const e = d + 1;
      idx.push(a, b, d, b, e, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** 海湾外侧：两边的礁岬崖壁与身后的沙丘，静态高度场 */
function outerGeometry(seed: number, beach: Session['beach']) {
  const step = 0.14;
  const x0 = -9;
  const x1 = WORLD_W + 9;
  const z0 = -6;
  const z1 = WORLD_D + 7;
  const cols = Math.ceil((x1 - x0) / step);
  const rows = Math.ceil((z1 - z0) / step);
  const pos = new Float32Array((cols + 1) * (rows + 1) * 3);
  const rockyA = new Float32Array((cols + 1) * (rows + 1));
  const inside = new Uint8Array((cols + 1) * (rows + 1));
  const hash = (x: number, y: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + seed * 17.3) * 43758.5453;
    return s - Math.floor(s);
  };
  const vn = (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = hash(xi, yi);
    const b = hash(xi + 1, yi);
    const c = hash(xi, yi + 1);
    const d = hash(xi + 1, yi + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  const fbm = (x: number, y: number) => vn(x, y) * 0.5 + vn(x * 2.1, y * 2.1) * 0.3 + vn(x * 4.3, y * 4.3) * 0.2;
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const X = x0 + c * step;
      const Z = z0 + r * step;
      const k = r * (cols + 1) + c;
      const gy = Math.max(0, Math.min(NY - 1, Z / CELL));
      let y: number;
      const inCove = X > 0.02 && X < WORLD_W - 0.02 && Z > -0.02 && Z < WORLD_D - 0.3;
      if (inCove) {
        // 被沙滩网格盖住的部分不出面，但顶点贴着沙面放：边界法线不被拉歪，接缝处不起亮线
        inside[k] = 1;
        y = beach.sampleB(Math.max(0, Math.min(NX - 1, X / CELL)), Math.max(0, Math.min(NY - 1, Z / CELL))) - 0.008;
      } else {
        // 出了海湾两侧：越往外越高的岩崖
        const wl = headlandWidth(gy, 0, seed) * CELL;
        const wr = headlandWidth(gy, 1, seed) * CELL;
        const out = X < 0 ? -X + wl : X > WORLD_W ? X - WORLD_W + wr : 0;
        const edge = beach.sampleB(Math.max(0, Math.min(NX - 1, X / CELL)), NY - 1);
        const back = Math.max(0, Z - WORLD_D);
        const sand = Z > WORLD_D - 0.32 ? edge - 0.008 + back * 0.06 + 0.1 * fbm(X * 0.6, Z * 0.6) * Math.min(1, back * 0.8) : profile(gy);
        const boulders = Math.max(0, fbm(X * 0.8, Z * 0.8) - 0.4) * 1.2;
        const cliff = Math.max(sand, -0.1) + 0.12 + out * 0.2 + 0.5 * fbm(X * 0.4, Z * 0.4) + boulders * 0.8 + 0.04 * fbm(X * 3, Z * 3);
        const rockAmt = Math.min(1, Math.max(0, out * 2.2 + (fbm(X * 0.3, Z * 0.3) - 0.5) * 0.6));
        // 礁岬伸入海中，越远越低
        const seaDrop = Z < 0 ? -Z * 0.09 : 0;
        y = sand + (cliff - sand) * rockAmt - seaDrop * rockAmt;
        if (Z < 0 && rockAmt < 0.3) y = -0.5;
        rockyA[k] = rockAmt;
      }
      pos[k * 3] = X;
      pos[k * 3 + 1] = y;
      pos[k * 3 + 2] = Z;
    }
  }
  const idx: number[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = a + cols + 1;
      const e = d + 1;
      if (inside[a] && inside[b] && inside[d] && inside[e]) continue;
      idx.push(a, d, b, b, d, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('rocky', new THREE.BufferAttribute(rockyA, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 礁岬：沿海湾两侧堆叠的圆钝巨石，向外海延伸成岬角 */
function bouldersGeometry(seed: number, session: Session) {
  let a = (seed * 9301 + 49297) >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const parts: THREE.BufferGeometry[] = [];
  const add = (x: number, z: number, r: number, squash: number, ground: number) => {
    const g = new THREE.IcosahedronGeometry(r, 3);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const k1 = rnd() * 10;
    const k2 = rnd() * 10;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const len = Math.hypot(vx, vy, vz) || 1;
      const nx = vx / len;
      const ny = vy / len;
      const nz = vz / len;
      // 低频起伏 + 少量切面，像被海浪磨圆的花岗岩
      const n1 = Math.sin(nx * 3.1 + k1) * Math.sin(ny * 2.7 + k2) * Math.sin(nz * 2.3 + k1 * 0.5);
      const n2 = Math.sin(nx * 7.3 + k2) * Math.sin(nz * 6.1 + k1) * 0.35;
      const f = 1 + 0.16 * n1 + 0.06 * n2;
      pos.setXYZ(i, nx * r * f * (1 + (rnd() - 0.5) * 0.02), ny * r * f * squash, nz * r * f);
    }
    g.computeVertexNormals();
    g.rotateY(rnd() * Math.PI * 2);
    g.translate(x, ground + r * squash * 0.25, z);
    parts.push(g);
  };
  const b = session.beach;
  for (const side of [0, 1] as const) {
    for (let k = 0; k < 34; k++) {
      const t = k / 33;
      const Z = -3.2 + t * (WORLD_D + 3.0);
      const gy = Math.max(0, Math.min(NY - 1, Z / CELL));
      const w = headlandWidth(gy, side, seed) * CELL;
      const out = rnd();
      const r = 0.28 + rnd() * 0.45 + (Z < 0 ? 0.2 : 0) + out * 0.25;
      const X = side === 0 ? w - r * 0.55 - out * 1.6 : WORLD_W - w + r * 0.55 + out * 1.6;
      const gx = Math.max(0, Math.min(NX - 1, X / CELL));
      const ground = Z < 0 ? profile(0) + Z * 0.03 : Math.min(b.sampleB(gx, gy), profile(gy) + 0.05);
      add(X, Z, r, 0.55 + rnd() * 0.3, ground);
      // 外侧再叠大石，形成岬背
      if (rnd() < 0.7) {
        const R = 0.55 + rnd() * 0.75;
        const X2 = side === 0 ? -R * 0.5 - rnd() * 1.5 : WORLD_W + R * 0.5 + rnd() * 1.5;
        add(X2, Z + (rnd() - 0.5) * 0.6, R, 0.6 + rnd() * 0.3, Math.max(profile(gy), -0.1));
      }
    }
  }
  const merged = mergeGeometries(parts.map(p => (p.index ? p.toNonIndexed() : p)), false)!;
  for (const p of parts) p.dispose();
  return merged;
}

/** 是否跑在软件光栅化上（SwiftShader、llvmpipe 等） */
function softwareGL() {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
  } catch {
    return false;
  }
}
