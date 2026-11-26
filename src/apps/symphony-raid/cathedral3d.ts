import * as THREE from 'three';
import { ARENA_CENTER, ARENA_RADIUS, MAX_LOOP_TICKS } from './content.ts';
import type { HeroClassId, RaidRunState } from './types.ts';

export const WORLD_SCALE = 0.025;
export const STAGE_RADIUS_3D = ARENA_RADIUS * WORLD_SCALE; // 10.8m

export function simToWorldX(simX: number): number {
  return (simX - ARENA_CENTER) * WORLD_SCALE;
}

export function simToWorldZ(simY: number): number {
  return (simY - ARENA_CENTER) * WORLD_SCALE;
}

export function worldToSimX(wx: number): number {
  return wx / WORLD_SCALE + ARENA_CENTER;
}

export function worldToSimY(wz: number): number {
  return wz / WORLD_SCALE + ARENA_CENTER;
}

interface DustSeed {
  x: number;
  y: number;
  z: number;
  phase: number;
  speed: number;
  scale: number;
}

const STEM_COLORS: Record<HeroClassId, number> = {
  bastion: 0xf59e0b,
  marksman: 0x38bdf8,
  cantor: 0x10b981,
  arcanist: 0xf43f5e,
};

const STEM_ORDER: ReadonlyArray<HeroClassId> = [
  'bastion',
  'cantor',
  'marksman',
  'arcanist',
];

function createCathedralFloorTextures(maxAnisotropy: number): {
  albedoMap: THREE.CanvasTexture;
  reliefMap: THREE.CanvasTexture;
} {
  const size = 1024;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;

  const reliefCanvas = document.createElement('canvas');
  reliefCanvas.width = 512;
  reliefCanvas.height = 512;
  const rctx = reliefCanvas.getContext('2d')!;

  const half = size / 2;

  // 1. Deep veined obsidian-slate marble base
  const baseGrad = ctx.createRadialGradient(half, half, 40, half, half, half);
  baseGrad.addColorStop(0, '#1B2438');
  baseGrad.addColorStop(0.55, '#121929');
  baseGrad.addColorStop(0.88, '#0D1320');
  baseGrad.addColorStop(1, '#080C15');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  rctx.fillStyle = '#585858';
  rctx.fillRect(0, 0, 512, 512);

  // Subtle marble veins & stone ashlar radial joints
  ctx.save();
  ctx.translate(half, half);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    ctx.strokeStyle = i % 4 === 0 ? 'rgba(217, 169, 91, 0.16)' : 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = i % 4 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 68, Math.sin(a) * 68);
    ctx.lineTo(Math.cos(a) * (half - 16), Math.sin(a) * (half - 16));
    ctx.stroke();
  }

  // Concentric musical-staff & cathedral geometry inlays
  const staffRadii = [110, 185, 200, 215, 230, 245, 340, 442, 476];
  for (const [idx, rad] of staffRadii.entries()) {
    const isMajor = idx === 0 || idx === 6 || idx >= 7;
    ctx.strokeStyle = isMajor ? 'rgba(234, 179, 8, 0.42)' : 'rgba(217, 169, 91, 0.2)';
    ctx.lineWidth = isMajor ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 8-pointed Gothic Star / Compass Rose at center
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.36)';
  ctx.lineWidth = 2.2;
  for (let p = 0; p < 8; p++) {
    const a = (p * Math.PI) / 4;
    const nextA = a + (Math.PI * 3) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 108, Math.sin(a) * 108);
    ctx.lineTo(Math.cos(nextA) * 108, Math.sin(nextA) * 108);
    ctx.stroke();
  }

  // 32 bar/beat tick marks around outer measure dial
  for (let t = 0; t < 32; t++) {
    const a = (t / 32) * Math.PI * 2 - Math.PI / 2;
    const isBar = t % 4 === 0;
    const r0 = isBar ? 444 : 454;
    const r1 = 474;
    ctx.strokeStyle = isBar ? 'rgba(253, 224, 71, 0.65)' : 'rgba(203, 213, 225, 0.25)';
    ctx.lineWidth = isBar ? 3.5 : 1.6;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.stroke();
  }

  // West & East Twin Seal inlaid sockets on floor (x = ±232/500 * half ≈ ±222)
  const sealOffsetPx = (232 / 432) * 476;
  for (const sx of [-sealOffsetPx, sealOffsetPx]) {
    ctx.strokeStyle = sx < 0 ? 'rgba(245, 158, 11, 0.42)' : 'rgba(56, 189, 248, 0.42)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(sx, 0, 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx, 0, 38, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Relief / roughness map (bright = smooth metallic inlay, dark = rough stone joints)
  rctx.save();
  rctx.translate(256, 256);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    rctx.strokeStyle = '#2A2A2A';
    rctx.lineWidth = 2;
    rctx.beginPath();
    rctx.moveTo(Math.cos(a) * 34, Math.sin(a) * 34);
    rctx.lineTo(Math.cos(a) * 246, Math.sin(a) * 246);
    rctx.stroke();
  }
  for (const rad of [55, 96, 118, 170, 221, 238]) {
    rctx.strokeStyle = '#D8D8D8';
    rctx.lineWidth = 2.2;
    rctx.beginPath();
    rctx.arc(0, 0, rad, 0, Math.PI * 2);
    rctx.stroke();
  }
  rctx.restore();

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.anisotropy = maxAnisotropy;
  albedoMap.needsUpdate = true;

  const reliefMap = new THREE.CanvasTexture(reliefCanvas);
  reliefMap.anisotropy = maxAnisotropy;
  reliefMap.needsUpdate = true;

  return { albedoMap, reliefMap };
}

export class CathedralArena3D {
  public readonly root = new THREE.Group();

  private organBanks: Map<HeroClassId, THREE.Mesh[]> = new Map();
  private organBankMats: Map<HeroClassId, THREE.MeshStandardMaterial> = new Map();
  private roseInnerGroup: THREE.Group;
  private outerAstrolabeRing: THREE.Mesh;
  private measureSegments: THREE.InstancedMesh;
  private measureActiveMat: THREE.Color = new THREE.Color(0xfbbf24);
  private measureDimMat: THREE.Color = new THREE.Color(0x1e293b);
  private measureStylus: THREE.Mesh;
  private brazierFlames: THREE.InstancedMesh;
  private flamePositions: THREE.Vector3[] = [];
  private dustInstanced: THREE.InstancedMesh;
  private dustSeeds: DustSeed[] = [];
  private lightShafts: THREE.Mesh[] = [];

  private disposables: Array<{ dispose: () => void }> = [];
  private _dummy = new THREE.Object3D();
  private _color = new THREE.Color();

  constructor(maxAnisotropy: number, enableShadows: boolean) {
    const { albedoMap, reliefMap } = createCathedralFloorTextures(maxAnisotropy);
    this.disposables.push(albedoMap, reliefMap);

    // 1. Main Circular Cathedral Stage Floor (y = 0)
    const floorGeo = new THREE.CylinderGeometry(STAGE_RADIUS_3D, STAGE_RADIUS_3D + 0.35, 0.55, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: albedoMap,
      bumpMap: reliefMap,
      bumpScale: 0.035,
      roughnessMap: reliefMap,
      roughness: 0.46,
      metalness: 0.34,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = -0.275;
    floorMesh.receiveShadow = enableShadows;
    this.root.add(floorMesh);
    this.disposables.push(floorGeo, floorMat);

    // 2. Stepped Lower Stone Plinth & Brushed Brass Cornice Bezel
    const plinthGeo = new THREE.CylinderGeometry(STAGE_RADIUS_3D + 0.7, STAGE_RADIUS_3D + 1.5, 1.8, 48);
    const darkStoneMat = new THREE.MeshStandardMaterial({
      color: 0x0e1422,
      roughness: 0.82,
      metalness: 0.18,
    });
    const plinthMesh = new THREE.Mesh(plinthGeo, darkStoneMat);
    plinthMesh.position.y = -1.25;
    plinthMesh.receiveShadow = enableShadows;
    this.root.add(plinthMesh);

    const abyssFloorGeo = new THREE.CircleGeometry(42, 48);
    const abyssMat = new THREE.MeshStandardMaterial({
      color: 0x060911,
      roughness: 0.95,
      metalness: 0.05,
    });
    const abyssFloor = new THREE.Mesh(abyssFloorGeo, abyssMat);
    abyssFloor.rotation.x = -Math.PI / 2;
    abyssFloor.position.y = -2.2;
    this.root.add(abyssFloor);

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a359,
      roughness: 0.24,
      metalness: 0.88,
    });
    const rimTorusGeo = new THREE.TorusGeometry(STAGE_RADIUS_3D + 0.14, 0.14, 14, 72);
    const rimTorus = new THREE.Mesh(rimTorusGeo, brassMat);
    rimTorus.rotation.x = Math.PI / 2;
    rimTorus.position.y = 0.02;
    this.root.add(rimTorus);

    // Outer slowly counter-rotating horological astrolabe gear ring
    const astroGeo = new THREE.RingGeometry(STAGE_RADIUS_3D + 0.42, STAGE_RADIUS_3D + 0.78, 64);
    const astroMat = new THREE.MeshStandardMaterial({
      color: 0xb7863d,
      roughness: 0.3,
      metalness: 0.85,
      side: THREE.DoubleSide,
    });
    this.outerAstrolabeRing = new THREE.Mesh(astroGeo, astroMat);
    this.outerAstrolabeRing.rotation.x = -Math.PI / 2;
    this.outerAstrolabeRing.position.y = -0.06;
    this.root.add(this.outerAstrolabeRing);

    this.disposables.push(plinthGeo, darkStoneMat, abyssFloorGeo, abyssMat, brassMat, rimTorusGeo, astroGeo, astroMat);

    // 3. 64-Segment Live 16-Second Symphonic Loop Progress Ring + Conductor Stylus
    const segGeo = new THREE.BoxGeometry(0.88, 0.09, 0.18);
    const segMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.7,
    });
    const SEG_COUNT = 64;
    this.measureSegments = new THREE.InstancedMesh(segGeo, segMat, SEG_COUNT);
    const dialRadius = STAGE_RADIUS_3D + 0.34;
    for (let i = 0; i < SEG_COUNT; i++) {
      // Clockwise starting at North (-Z)
      const angle = (i / SEG_COUNT) * Math.PI * 2 - Math.PI / 2;
      this._dummy.position.set(
        Math.cos(angle) * dialRadius,
        0.07,
        Math.sin(angle) * dialRadius,
      );
      this._dummy.rotation.set(0, -angle + Math.PI / 2, 0);
      this._dummy.scale.setScalar(i % 8 === 0 ? 1.18 : 0.92);
      this._dummy.updateMatrix();
      this.measureSegments.setMatrixAt(i, this._dummy.matrix);
      this.measureSegments.setColorAt(i, this.measureDimMat);
    }
    this.measureSegments.instanceMatrix.needsUpdate = true;
    if (this.measureSegments.instanceColor) this.measureSegments.instanceColor.needsUpdate = true;
    this.measureSegments.computeBoundingSphere();
    this.root.add(this.measureSegments);

    const stylusGeo = new THREE.OctahedronGeometry(0.24, 0);
    const stylusMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
      roughness: 0.15,
      metalness: 0.6,
    });
    this.measureStylus = new THREE.Mesh(stylusGeo, stylusMat);
    this.measureStylus.position.set(0, 0.22, -dialRadius);
    this.root.add(this.measureStylus);

    this.disposables.push(segGeo, segMat, stylusGeo, stylusMat);

    // 4. Grand Northern 24-Pipe Cathedral Organ Sanctuary (z = -12.4)
    this.roseInnerGroup = new THREE.Group();
    this.buildGrandOrganSanctuary(darkStoneMat, brassMat, enableShadows);

    // 5. Perimeter Gothic Columns & Flickering Golden Braziers (skipping south camera sightline)
    const colAngles: number[] = [];
    for (let i = 0; i < 12; i++) {
      // Angle around arena: 0 = East, PI/2 = South (camera), -PI/2 = North (organ)
      const a = (i / 12) * Math.PI * 2;
      const distFromSouth = Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2)));
      const distFromNorth = Math.abs(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2)));
      if (distFromSouth < 0.72 || distFromNorth < 0.42) continue;
      colAngles.push(a);
    }

    const colShaftGeo = new THREE.CylinderGeometry(0.36, 0.46, 7.2, 10);
    const colCapGeo = new THREE.CylinderGeometry(0.62, 0.38, 0.65, 8);
    const colShaftInst = new THREE.InstancedMesh(colShaftGeo, darkStoneMat, colAngles.length);
    const colCapInst = new THREE.InstancedMesh(colCapGeo, brassMat, colAngles.length);

    const flameGeo = new THREE.ConeGeometry(0.28, 0.78, 7);
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.9,
    });
    this.brazierFlames = new THREE.InstancedMesh(flameGeo, flameMat, colAngles.length);

    colAngles.forEach((a, idx) => {
      const r = STAGE_RADIUS_3D + 2.35;
      const px = Math.cos(a) * r;
      const pz = Math.sin(a) * r;

      this._dummy.position.set(px, 2.3, pz);
      this._dummy.rotation.set(0, -a, 0);
      this._dummy.scale.setScalar(1);
      this._dummy.updateMatrix();
      colShaftInst.setMatrixAt(idx, this._dummy.matrix);

      this._dummy.position.set(px, 5.95, pz);
      this._dummy.updateMatrix();
      colCapInst.setMatrixAt(idx, this._dummy.matrix);

      // Brazier flame atop column capital
      const fp = new THREE.Vector3(px, 6.55, pz);
      this.flamePositions.push(fp);
      this._dummy.position.copy(fp);
      this._dummy.updateMatrix();
      this.brazierFlames.setMatrixAt(idx, this._dummy.matrix);
    });
    colShaftInst.computeBoundingSphere();
    colCapInst.computeBoundingSphere();
    this.brazierFlames.frustumCulled = false;
    this.root.add(colShaftInst, colCapInst, this.brazierFlames);
    this.disposables.push(colShaftGeo, colCapGeo, flameGeo, flameMat);

    // 6. Volumetric Golden Cathedral Light Shafts (Additive, depthWrite: false)
    const shaftGeo = new THREE.ConeGeometry(3.4, 15.5, 16, 1, true);
    const shaftMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.052,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shaftConfigs = [
      { x: -4.2, y: 6.2, z: -4.8, rz: -0.26, rx: 0.22 },
      { x: 0.0, y: 6.8, z: -5.6, rz: 0.0, rx: 0.26 },
      { x: 4.2, y: 6.2, z: -4.8, rz: 0.26, rx: 0.22 },
    ];
    for (const sc of shaftConfigs) {
      const shaft = new THREE.Mesh(shaftGeo, shaftMat);
      shaft.position.set(sc.x, sc.y, sc.z);
      shaft.rotation.set(sc.rx, 0, sc.rz);
      shaft.renderOrder = 2;
      this.lightShafts.push(shaft);
      this.root.add(shaft);
    }
    this.disposables.push(shaftGeo, shaftMat);

    // 7. 180 Fine Golden Cathedral Incense Embers
    const dustCount = 180;
    const dustGeo = new THREE.OctahedronGeometry(0.024, 0);
    const dustMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustInstanced = new THREE.InstancedMesh(dustGeo, dustMat, dustCount);
    this.dustInstanced.frustumCulled = false;
    for (let i = 0; i < dustCount; i++) {
      const angle = (i * 2.39996) % (Math.PI * 2);
      const rad = 2.2 + ((i * 7.13) % (STAGE_RADIUS_3D + 1.2));
      this.dustSeeds.push({
        x: Math.cos(angle) * rad,
        y: 0.6 + ((i * 1.97) % 6.6),
        z: Math.sin(angle) * rad - 2.2,
        phase: i * 0.73,
        speed: 0.28 + (i % 7) * 0.06,
        scale: 0.55 + (i % 4) * 0.18,
      });
    }
    this.root.add(this.dustInstanced);
    this.disposables.push(dustGeo, dustMat);
  }

  private buildGrandOrganSanctuary(
    darkStoneMat: THREE.Material,
    brassMat: THREE.Material,
    enableShadows: boolean,
  ): void {
    const organGroup = new THREE.Group();
    organGroup.position.set(0, 0, -(STAGE_RADIUS_3D + 1.85));

    // Stepped Gothic Stone Sanctuary Facade
    const pedGeo = new THREE.BoxGeometry(12.6, 2.2, 1.7);
    const pedMesh = new THREE.Mesh(pedGeo, darkStoneMat);
    pedMesh.position.set(0, 0.6, 0);
    pedMesh.castShadow = enableShadows;
    pedMesh.receiveShadow = enableShadows;
    organGroup.add(pedMesh);

    // Twin flanking Gothic Bell Spires
    const spireBaseGeo = new THREE.BoxGeometry(1.7, 8.4, 1.9);
    const spireRoofGeo = new THREE.ConeGeometry(1.25, 3.2, 4);
    for (const side of [-1, 1]) {
      const sx = side * 5.8;
      const tower = new THREE.Mesh(spireBaseGeo, darkStoneMat);
      tower.position.set(sx, 3.8, 0.1);
      organGroup.add(tower);

      const roof = new THREE.Mesh(spireRoofGeo, brassMat);
      roof.position.set(sx, 9.6, 0.1);
      roof.rotation.y = Math.PI / 4;
      organGroup.add(roof);
    }

    // Stained-Glass Rose Window Backdrop Halo
    const roseOuterGeo = new THREE.TorusGeometry(3.5, 0.22, 12, 48);
    const roseOuter = new THREE.Mesh(roseOuterGeo, brassMat);
    roseOuter.position.set(0, 5.7, -0.55);
    organGroup.add(roseOuter);

    this.roseInnerGroup.position.set(0, 5.7, -0.6);
    const petalGeo = new THREE.OctahedronGeometry(0.55, 0);
    const petalColors = [0xf59e0b, 0x38bdf8, 0x10b981, 0xf43f5e];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const pMat = new THREE.MeshStandardMaterial({
        color: petalColors[i % 4],
        emissive: petalColors[i % 4],
        emissiveIntensity: 0.75,
        roughness: 0.2,
        metalness: 0.3,
      });
      const petal = new THREE.Mesh(petalGeo, pMat);
      petal.position.set(Math.cos(a) * 2.35, Math.sin(a) * 2.35, 0);
      petal.rotation.z = a;
      petal.scale.set(0.65, 1.65, 0.25);
      this.roseInnerGroup.add(petal);
      this.disposables.push(pMat);
    }
    organGroup.add(this.roseInnerGroup);

    // 24 Brass Organ Pipes grouped into 4 Stem-Reactive Banks (6 pipes per Hero Class!)
    const pipeGeo = new THREE.CylinderGeometry(0.17, 0.17, 1, 12);
    const capConeGeo = new THREE.ConeGeometry(0.21, 0.32, 10);

    for (const cls of STEM_ORDER) {
      const bankMat = new THREE.MeshStandardMaterial({
        color: 0xd9a85b,
        emissive: STEM_COLORS[cls],
        emissiveIntensity: 0.12,
        roughness: 0.22,
        metalness: 0.9,
      });
      this.organBankMats.set(cls, bankMat);
      this.organBanks.set(cls, []);
      this.disposables.push(bankMat);
    }

    // Arrange 24 pipes symmetrically from outer flanks to tall central V-cathedral crest
    for (let p = 0; p < 24; p++) {
      const norm = (p - 11.5) / 11.5; // -1 .. +1
      const px = norm * 4.55;
      // Cathedral pipe silhouette: tall center + tall outer wings
      const heightProfile =
        3.2 + Math.cos(norm * Math.PI) * 2.3 + Math.pow(Math.abs(norm), 3) * 1.9;
      const bankIdx = Math.min(3, Math.floor((Math.abs(p - 11.5) / 12) * 4));
      const cls = STEM_ORDER[bankIdx];
      const bankMat = this.organBankMats.get(cls)!;

      const pipeMesh = new THREE.Mesh(pipeGeo, bankMat);
      pipeMesh.scale.set(1, heightProfile, 1);
      pipeMesh.position.set(px, 1.7 + heightProfile * 0.5, 0.42);
      pipeMesh.userData.baseHeight = heightProfile;
      pipeMesh.userData.pipeIndex = p;
      organGroup.add(pipeMesh);

      const cap = new THREE.Mesh(capConeGeo, brassMat);
      cap.position.set(px, 1.7 + heightProfile + 0.16, 0.42);
      organGroup.add(cap);

      this.organBanks.get(cls)!.push(pipeMesh);
    }

    this.disposables.push(pedGeo, spireBaseGeo, spireRoofGeo, roseOuterGeo, petalGeo, pipeGeo, capConeGeo);
    this.root.add(organGroup);
  }

  public update(run: RaidRunState, elapsedSec: number, isShowcase: boolean): void {
    // 1. Rotate horological outer bezel & rose window
    this.outerAstrolabeRing.rotation.z = elapsedSec * 0.06;
    this.roseInnerGroup.rotation.z = elapsedSec * 0.14;

    // 2. Update 64-segment 16s loop progress arc & glowing stylus
    const loopFrac = isShowcase
      ? (elapsedSec * 0.08) % 1
      : Math.max(0, Math.min(1, run.tick / MAX_LOOP_TICKS));
    const litCount = Math.floor(loopFrac * 64);
    for (let i = 0; i < 64; i++) {
      if (i <= litCount) {
        this._color.copy(this.measureActiveMat);
        if (i === litCount) this._color.setHex(0xfef9c3);
      } else {
        this._color.copy(this.measureDimMat);
      }
      this.measureSegments.setColorAt(i, this._color);
    }
    if (this.measureSegments.instanceColor) {
      this.measureSegments.instanceColor.needsUpdate = true;
    }

    const stylusAngle = loopFrac * Math.PI * 2 - Math.PI / 2;
    const dialRadius = STAGE_RADIUS_3D + 0.34;
    this.measureStylus.position.set(
      Math.cos(stylusAngle) * dialRadius,
      0.24 + Math.sin(elapsedSec * 5) * 0.04,
      Math.sin(stylusAngle) * dialRadius,
    );
    this.measureStylus.rotation.y = elapsedSec * 2.4;

    // 3. Stem-reactive 24-pipe Sanctuary Organ resonance!
    const activeClasses = new Set<HeroClassId>();
    if (isShowcase) {
      STEM_ORDER.forEach((c) => activeClasses.add(c));
    } else {
      for (const h of run.heroes) {
        if (!h.downed) activeClasses.add(h.heroClass);
      }
    }

    const beatPulse = 0.5 + 0.5 * Math.sin(elapsedSec * Math.PI * 4); // 120 BPM pulse
    for (const cls of STEM_ORDER) {
      const isLit = activeClasses.has(cls);
      const mat = this.organBankMats.get(cls)!;
      const targetEmissive = isLit ? 0.52 + beatPulse * 0.45 : 0.05;
      mat.emissiveIntensity += (targetEmissive - mat.emissiveIntensity) * 0.18;

      const pipes = this.organBanks.get(cls)!;
      for (const pipe of pipes) {
        const baseH = pipe.userData.baseHeight as number;
        const pIdx = pipe.userData.pipeIndex as number;
        const wave = isLit ? 1 + Math.sin(elapsedSec * 9 + pIdx * 0.9) * 0.045 : 1;
        pipe.scale.y = baseH * wave;
        pipe.position.y = 1.7 + (baseH * wave) * 0.5;
      }
    }

    // 4. Flicker perimeter brazier flames
    for (let i = 0; i < this.flamePositions.length; i++) {
      const fp = this.flamePositions[i];
      const flicker = 0.86 + Math.sin(elapsedSec * 11 + i * 1.7) * 0.16;
      this._dummy.position.set(fp.x, fp.y + (flicker - 1) * 0.12, fp.z);
      this._dummy.rotation.set(0, elapsedSec * 1.5 + i, 0);
      this._dummy.scale.set(flicker, 0.9 + flicker * 0.25, flicker);
      this._dummy.updateMatrix();
      this.brazierFlames.setMatrixAt(i, this._dummy.matrix);
    }
    this.brazierFlames.instanceMatrix.needsUpdate = true;

    // 5. Drift floating golden cathedral dust motes
    for (let i = 0; i < this.dustSeeds.length; i++) {
      const s = this.dustSeeds[i];
      const y = ((s.y + elapsedSec * s.speed * 0.45) % 7.2) + 0.3;
      const swayX = s.x + Math.sin(elapsedSec * s.speed + s.phase) * 0.42;
      const swayZ = s.z + Math.cos(elapsedSec * s.speed * 0.8 + s.phase) * 0.42;
      this._dummy.position.set(swayX, y, swayZ);
      this._dummy.rotation.set(elapsedSec + s.phase, elapsedSec * 0.7, 0);
      this._dummy.scale.setScalar(s.scale);
      this._dummy.updateMatrix();
      this.dustInstanced.setMatrixAt(i, this._dummy.matrix);
    }
    this.dustInstanced.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
  }
}
