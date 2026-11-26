import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CathedralArena3D,
  STAGE_RADIUS_3D,
  WORLD_SCALE,
  simToWorldX,
  simToWorldZ,
  worldToSimX,
  worldToSimY,
} from './cathedral3d.ts';
import { ENCOUNTER_DEFS, HERO_CLASS_ORDER, HERO_DEFS } from './content.ts';
import {
  createBossRig3D,
  createHeroRig3D,
  createMinionRig3D,
  disposeRigList,
  updateBossRig3D,
  updateHeroRig3D,
  updateMinionRig3D,
  type BossRig3D,
  type HeroRig3D,
  type MinionRig3D,
} from './models3d.ts';
import type {
  BossArchetypeId,
  HeroActor,
  HeroClassId,
  RaidRunState,
  SimEvent,
} from './types.ts';

interface SparkParticle3D {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  life: number;
  maxLife: number;
  colorHex: number;
}

interface ShockwaveRing3D {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface SlashArc3D {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface FloatingCallout2D {
  active: boolean;
  wx: number;
  wy: number;
  wz: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface SealVisual3D {
  group: THREE.Group;
  outerRing: THREE.Mesh;
  outerMat: THREE.MeshBasicMaterial;
  innerDisc: THREE.Mesh;
  innerMat: THREE.MeshBasicMaterial;
  pillar: THREE.Mesh;
  pillarMat: THREE.MeshBasicMaterial;
  beaconCrystal: THREE.Mesh;
}

interface ZoneVisual3D {
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  domeMesh: THREE.Mesh;
  domeMat: THREE.MeshBasicMaterial;
  gateGroup: THREE.Group;
  gateCurtain: THREE.Mesh;
  gateCurtainMat: THREE.MeshBasicMaterial;
  pylonLeft: THREE.Mesh;
  pylonRight: THREE.Mesh;
}

interface BeamVisual3D {
  group: THREE.Group;
  core: THREE.Mesh;
  coreMat: THREE.MeshBasicMaterial;
  sheath: THREE.Mesh;
  sheathMat: THREE.MeshBasicMaterial;
}

interface ProjectileVisual3D {
  group: THREE.Group;
  shaft: THREE.Mesh;
  shaftMat: THREE.MeshBasicMaterial;
  orb: THREE.Mesh;
  orbMat: THREE.MeshStandardMaterial;
}

const MAX_SPARKS = 240;
const MAX_SHOCKWAVES = 10;
const MAX_SLASHES = 16;
const MAX_CALLOUTS = 36;
const MAX_ZONE_VISUALS = 8;
const MAX_PROJECTILE_VISUALS = 48;
const MAX_LANE_WAVES = 3;

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class SymphonyRaidRenderer {
  public readonly isSoftwareGl: boolean;

  private mountContainer: HTMLElement;
  private overlayCanvas: HTMLCanvasElement;
  private overlayCtx: CanvasRenderingContext2D;
  private webglRenderer: THREE.WebGLRenderer;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private scene: THREE.Scene;
  private fog: THREE.FogExp2;
  private camera: THREE.PerspectiveCamera;
  private arena: CathedralArena3D;

  private width = 960;
  private height = 720;
  private overlayDpr = 1;
  private elapsedSec = 0;
  private cameraInitialized = false;
  private camPos = new THREE.Vector3(0, 18, 19);
  private camLook = new THREE.Vector3(0, 0.8, -1.2);
  private disposed = false;
  private afterDrawTimer = 0;

  // Dynamic Actor Rig Caches
  private heroRigs: Map<string, HeroRig3D> = new Map();
  private showcaseHeroRigs: HeroRig3D[] = [];
  private showcaseHeroActors: HeroActor[] = [];
  private bossRig: BossRig3D | null = null;
  private minionRigs: Map<number, MinionRig3D> = new Map();

  // 3D Raid Mechanic Visuals
  private sealVisuals: [SealVisual3D, SealVisual3D];
  private sealSyncBeam: THREE.Mesh;
  private sealSyncBeamMat: THREE.MeshBasicMaterial;
  private meteorGroup: THREE.Group;
  private meteorGroundRing: THREE.Mesh;
  private meteorGroundMat: THREE.MeshBasicMaterial;
  private meteorCountdownRing: THREE.Mesh;
  private meteorCountdownMat: THREE.MeshBasicMaterial;
  private meteorRock: THREE.Group;
  private meteorCoreMat: THREE.MeshStandardMaterial;
  private meteorPillarMat: THREE.MeshBasicMaterial;
  private bossMeleeCone: THREE.Mesh;
  private bossMeleeConeMat: THREE.MeshBasicMaterial;
  private bossBackstabArc: THREE.Mesh;
  private bossArmorHalo: THREE.Mesh;
  private beamPool: BeamVisual3D[] = [];
  private zonePool: ZoneVisual3D[] = [];
  private laneWavePool: Array<{
    group: THREE.Group;
    leftBar: THREE.Mesh;
    rightBar: THREE.Mesh;
    barMat: THREE.MeshBasicMaterial;
    safeFrame: THREE.Mesh;
  }> = [];
  private projectilePool: ProjectileVisual3D[] = [];

  // Zero-GC 3D VFX Pools
  private sparkInstanced: THREE.InstancedMesh;
  private sparks: SparkParticle3D[] = [];
  private sparkCursor = 0;
  private shockwaves: ShockwaveRing3D[] = [];
  private shockwaveCursor = 0;
  private slashes: SlashArc3D[] = [];
  private slashCursor = 0;
  private callouts: FloatingCallout2D[] = [];
  private calloutCursor = 0;

  // Reusable math scratchpad (Zero GC inside render loop!)
  private _dummy = new THREE.Object3D();
  private _color = new THREE.Color();
  private _projVec = new THREE.Vector3();
  private _raycaster = new THREE.Raycaster();
  private _ndc = new THREE.Vector2();
  private _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private _hitPoint = new THREE.Vector3();
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(mountContainer: HTMLElement, overlayCanvas: HTMLCanvasElement) {
    this.mountContainer = mountContainer;
    this.overlayCanvas = overlayCanvas;
    const ctx2d = overlayCanvas.getContext('2d');
    if (!ctx2d) {
      throw new Error('2D overlay canvas context unavailable');
    }
    this.overlayCtx = ctx2d;

    this.isSoftwareGl = detectSoftwareWebGL();

    this.webglRenderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.webglRenderer.outputColorSpace = THREE.SRGBColorSpace;
    this.webglRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.webglRenderer.toneMappingExposure = 1.14;
    const glPixelRatio = this.isSoftwareGl
      ? 1
      : Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
    this.webglRenderer.setPixelRatio(glPixelRatio);
    this.webglRenderer.shadowMap.enabled = !this.isSoftwareGl;
    this.webglRenderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const glCanvas = this.webglRenderer.domElement;
    glCanvas.style.position = 'absolute';
    glCanvas.style.inset = '0';
    glCanvas.style.width = '100%';
    glCanvas.style.height = '100%';
    glCanvas.style.display = 'block';
    glCanvas.style.pointerEvents = 'none';
    this.mountContainer.appendChild(glCanvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070b14);
    this.fog = new THREE.FogExp2(0x070b14, 0.0155);
    this.scene.fog = this.fog;

    // Mandatory Studio PBR Reflections (`RoomEnvironment`) on every device
    const pmrem = new THREE.PMREMGenerator(this.webglRenderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(46, 16 / 10, 0.5, 145);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // Balanced 3-Point Warm/Cool Cathedral Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e1b4b, 0.94);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfef08a, 2.35);
    keyLight.position.set(9.5, 19.5, 11.5);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 48;
      const d = 14.5;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.28);
    rimLight.position.set(-11, 10.5, -13.5);
    this.scene.add(rimLight);

    const organGlowLight = new THREE.PointLight(0xf59e0b, 3.2, 24, 1.5);
    organGlowLight.position.set(0, 4.8, -(STAGE_RADIUS_3D + 0.6));
    this.scene.add(organGlowLight);

    const maxAniso = this.webglRenderer.capabilities.getMaxAnisotropy();
    this.arena = new CathedralArena3D(maxAniso, !this.isSoftwareGl);
    this.scene.add(this.arena.root);

    // Initialize 3D Raid Mechanic & VFX Pools
    this.sealVisuals = [this.buildSealVisual(0xf59e0b), this.buildSealVisual(0x38bdf8)];
    const syncBeamGeo = new THREE.CylinderGeometry(0.08, 0.08, 1, 8, 1, true);
    this.sealSyncBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sealSyncBeam = new THREE.Mesh(syncBeamGeo, this.sealSyncBeamMat);
    this.sealSyncBeam.visible = false;
    this.scene.add(this.sealSyncBeam);
    this.disposables.push(syncBeamGeo, this.sealSyncBeamMat);

    // Falling 3D Soak Meteor
    const meteorBuild = this.buildSoakMeteor3D();
    this.meteorGroup = meteorBuild.group;
    this.meteorGroundRing = meteorBuild.groundRing;
    this.meteorGroundMat = meteorBuild.groundMat;
    this.meteorCountdownRing = meteorBuild.countdownRing;
    this.meteorCountdownMat = meteorBuild.countdownMat;
    this.meteorRock = meteorBuild.rock;
    this.meteorCoreMat = meteorBuild.coreMat;
    this.meteorPillarMat = meteorBuild.pillarMat;

    // Boss Melee Telegraph Sector + Rear Backstab Sweetspot + Armor Broken Halo
    const coneGeo = new THREE.CircleGeometry(1, 28, -1.02, 2.04);
    this.bossMeleeConeMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.bossMeleeCone = new THREE.Mesh(coneGeo, this.bossMeleeConeMat);
    this.bossMeleeCone.rotation.x = -Math.PI / 2;
    this.bossMeleeCone.position.y = 0.042;
    this.bossMeleeCone.visible = false;
    this.scene.add(this.bossMeleeCone);

    const backArcGeo = new THREE.RingGeometry(0.94, 1.05, 24, 1, -0.85, 1.7);
    const backArcMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.bossBackstabArc = new THREE.Mesh(backArcGeo, backArcMat);
    this.bossBackstabArc.rotation.x = -Math.PI / 2;
    this.bossBackstabArc.position.y = 0.038;
    this.scene.add(this.bossBackstabArc);

    const brokenHaloGeo = new THREE.RingGeometry(1.18, 1.32, 36);
    const brokenHaloMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.bossArmorHalo = new THREE.Mesh(brokenHaloGeo, brokenHaloMat);
    this.bossArmorHalo.rotation.x = -Math.PI / 2;
    this.bossArmorHalo.position.y = 0.05;
    this.bossArmorHalo.visible = false;
    this.scene.add(this.bossArmorHalo);
    this.disposables.push(
      coneGeo,
      this.bossMeleeConeMat,
      backArcGeo,
      backArcMat,
      brokenHaloGeo,
      brokenHaloMat,
    );

    this.initMechanicPools();
    this.sparkInstanced = this.initSparkPool();
    this.initShockwaveAndSlashPools();
    this.initTitleShowcaseQuartet();

    this.callouts = Array.from({ length: MAX_CALLOUTS }, () => ({
      active: false,
      wx: 0,
      wy: 1.8,
      wz: 0,
      vy: 1.4,
      text: '',
      color: '#FEF3C7',
      life: 0,
      maxLife: 0.9,
      scale: 1,
    }));

    if (!this.isSoftwareGl) {
      this.webglRenderer.compile(this.scene, this.camera);
    }
  }

  private buildSealVisual(tintHex: number): SealVisual3D {
    const group = new THREE.Group();
    group.visible = false;

    const outerGeo = new THREE.RingGeometry(0.86, 1.02, 40);
    const outerMat = new THREE.MeshBasicMaterial({
      color: tintHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const outerRing = new THREE.Mesh(outerGeo, outerMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.036;

    const innerGeo = new THREE.CircleGeometry(0.84, 32);
    const innerMat = new THREE.MeshBasicMaterial({
      color: tintHex,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const innerDisc = new THREE.Mesh(innerGeo, innerMat);
    innerDisc.rotation.x = -Math.PI / 2;
    innerDisc.position.y = 0.03;

    const pillarGeo = new THREE.CylinderGeometry(0.92, 0.98, 5.2, 24, 1, true);
    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.y = 2.6;

    const crystalGeo = new THREE.OctahedronGeometry(0.24, 0);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: tintHex,
      emissiveIntensity: 1.4,
      roughness: 0.18,
      metalness: 0.5,
    });
    const beaconCrystal = new THREE.Mesh(crystalGeo, crystalMat);
    beaconCrystal.position.y = 0.55;

    group.add(outerRing, innerDisc, pillar, beaconCrystal);
    this.scene.add(group);
    this.disposables.push(
      outerGeo,
      outerMat,
      innerGeo,
      innerMat,
      pillarGeo,
      pillarMat,
      crystalGeo,
      crystalMat,
    );

    return {
      group,
      outerRing,
      outerMat,
      innerDisc,
      innerMat,
      pillar,
      pillarMat,
      beaconCrystal,
    };
  }

  private buildSoakMeteor3D() {
    const group = new THREE.Group();
    group.visible = false;

    const groundGeo = new THREE.RingGeometry(0.92, 1.02, 48);
    const groundMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const groundRing = new THREE.Mesh(groundGeo, groundMat);
    groundRing.rotation.x = -Math.PI / 2;
    groundRing.position.y = 0.04;

    const countGeo = new THREE.RingGeometry(0.9, 0.98, 40);
    const countMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const countdownRing = new THREE.Mesh(countGeo, countMat);
    countdownRing.rotation.x = -Math.PI / 2;
    countdownRing.position.y = 0.048;

    const pillarGeo = new THREE.CylinderGeometry(0.18, 0.85, 11, 18, 1, true);
    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.y = 5.5;

    const rock = new THREE.Group();
    const coreGeo = new THREE.OctahedronGeometry(0.62, 1);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x451a03,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.1,
      roughness: 0.35,
      metalness: 0.4,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);

    const tailGeo = new THREE.ConeGeometry(0.54, 2.4, 12, 1, true);
    const tailMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const tailMesh = new THREE.Mesh(tailGeo, tailMat);
    tailMesh.position.y = 1.25;

    rock.add(coreMesh, tailMesh);
    group.add(groundRing, countdownRing, pillar, rock);
    this.scene.add(group);

    this.disposables.push(
      groundGeo,
      groundMat,
      countGeo,
      countMat,
      pillarGeo,
      pillarMat,
      coreGeo,
      coreMat,
      tailGeo,
      tailMat,
    );

    return {
      group,
      groundRing,
      groundMat,
      countdownRing,
      countdownMat: countMat,
      rock,
      coreMat,
      pillarMat,
    };
  }

  private initMechanicPools(): void {
    // 1. Boss Sweeping Laser Beams (up to 4 simultaneous)
    const coreGeo = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true);
    const sheathGeo = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true);
    this.disposables.push(coreGeo, sheathGeo);

    for (let i = 0; i < 4; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xfff1f2,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sheathMat = new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.rotation.x = Math.PI / 2;
      const sheath = new THREE.Mesh(sheathGeo, sheathMat);
      sheath.rotation.x = Math.PI / 2;
      group.add(core, sheath);
      this.scene.add(group);
      this.beamPool.push({ group, core, coreMat, sheath, sheathMat });
      this.disposables.push(coreMat, sheathMat);
    }

    // 2. Field Zones (`vuln_trap`, `sanctum_chorus`, `refraction_gate`)
    const zRingGeo = new THREE.RingGeometry(0.92, 1.0, 40);
    const zDomeGeo = new THREE.CylinderGeometry(1, 1, 1.45, 32, 1, true);
    const gatePlaneGeo = new THREE.PlaneGeometry(1, 1.55);
    const pylonGeo = new THREE.OctahedronGeometry(0.24, 0);
    const pylonMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf43f5e,
      emissiveIntensity: 1.2,
      roughness: 0.2,
      metalness: 0.85,
    });
    this.disposables.push(zRingGeo, zDomeGeo, gatePlaneGeo, pylonGeo, pylonMat);

    for (let i = 0; i < MAX_ZONE_VISUALS; i++) {
      const group = new THREE.Group();
      group.visible = false;

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(zRingGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = 0.035;

      const domeMat = new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const domeMesh = new THREE.Mesh(zDomeGeo, domeMat);
      domeMesh.position.y = 0.72;

      const gateGroup = new THREE.Group();
      const gateCurtainMat = new THREE.MeshBasicMaterial({
        color: 0xfda4af,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const gateCurtain = new THREE.Mesh(gatePlaneGeo, gateCurtainMat);
      gateCurtain.position.y = 0.82;

      const pylonLeft = new THREE.Mesh(pylonGeo, pylonMat);
      pylonLeft.scale.set(0.8, 2.4, 0.8);
      pylonLeft.position.y = 0.82;
      const pylonRight = new THREE.Mesh(pylonGeo, pylonMat);
      pylonRight.scale.set(0.8, 2.4, 0.8);
      pylonRight.position.y = 0.82;

      gateGroup.add(gateCurtain, pylonLeft, pylonRight);
      group.add(ringMesh, domeMesh, gateGroup);
      this.scene.add(group);
      this.zonePool.push({
        group,
        ringMesh,
        ringMat,
        domeMesh,
        domeMat,
        gateGroup,
        gateCurtain,
        gateCurtainMat,
        pylonLeft,
        pylonRight,
      });
      this.disposables.push(ringMat, domeMat, gateCurtainMat);
    }

    // 3. Archon Phase 1 Lane Waves
    const waveBarGeo = new THREE.BoxGeometry(1, 0.45, 3.8);
    const safeFrameGeo = new THREE.BoxGeometry(1, 0.12, 3.8);
    const safeMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.push(waveBarGeo, safeFrameGeo, safeMat);

    for (let i = 0; i < MAX_LANE_WAVES; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const barMat = new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      });
      const leftBar = new THREE.Mesh(waveBarGeo, barMat);
      const rightBar = new THREE.Mesh(waveBarGeo, barMat);
      const safeFrame = new THREE.Mesh(safeFrameGeo, safeMat);
      group.add(leftBar, rightBar, safeFrame);
      this.scene.add(group);
      this.laneWavePool.push({ group, leftBar, rightBar, barMat, safeFrame });
      this.disposables.push(barMat);
    }

    // 4. 3D Oriented Projectiles Pool
    const shaftGeo = new THREE.CylinderGeometry(0.045, 0.02, 0.95, 6);
    const orbGeo = new THREE.OctahedronGeometry(0.22, 1);
    this.disposables.push(shaftGeo, orbGeo);

    for (let i = 0; i < MAX_PROJECTILE_VISUALS; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const shaftMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.95,
      });
      const shaft = new THREE.Mesh(shaftGeo, shaftMat);
      shaft.rotation.x = Math.PI / 2;

      const orbMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xf43f5e,
        emissiveIntensity: 1.8,
        roughness: 0.15,
        metalness: 0.3,
      });
      const orb = new THREE.Mesh(orbGeo, orbMat);
      group.add(shaft, orb);
      this.scene.add(group);
      this.projectilePool.push({ group, shaft, shaftMat, orb, orbMat });
      this.disposables.push(shaftMat, orbMat);
    }
  }

  private initSparkPool(): THREE.InstancedMesh {
    const geo = new THREE.OctahedronGeometry(0.08, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const inst = new THREE.InstancedMesh(geo, mat, MAX_SPARKS);
    inst.frustumCulled = false;
    for (let i = 0; i < MAX_SPARKS; i++) {
      this._dummy.position.set(0, -50, 0);
      this._dummy.scale.setScalar(0.001);
      this._dummy.updateMatrix();
      inst.setMatrixAt(i, this._dummy.matrix);
      this._color.setHex(0xfde68a);
      inst.setColorAt(i, this._color);
      this.sparks.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 1,
        life: 0,
        maxLife: 0.4,
        colorHex: 0xfde68a,
      });
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.scene.add(inst);
    this.disposables.push(geo, mat);
    return inst;
  }

  private initShockwaveAndSlashPools(): void {
    const ringGeo = new THREE.RingGeometry(0.76, 1.0, 36);
    const slashGeo = new THREE.RingGeometry(0.62, 1.05, 22, 1, -1.08, 2.16);
    this.disposables.push(ringGeo, slashGeo);

    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.08;
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({
        active: false,
        mesh,
        mat,
        life: 0,
        maxLife: 0.5,
        startScale: 0.5,
        endScale: 3.5,
      });
      this.disposables.push(mat);
    }

    for (let i = 0; i < MAX_SLASHES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(slashGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.scene.add(mesh);
      this.slashes.push({
        active: false,
        mesh,
        mat,
        life: 0,
        maxLife: 0.26,
        baseScale: 1.5,
      });
      this.disposables.push(mat);
    }
  }

  private initTitleShowcaseQuartet(): void {
    const slots: Array<{ cls: HeroClassId; x: number; y: number; ax: number; ay: number }> = [
      { cls: 'bastion', x: 432, y: 598, ax: 0.58, ay: -0.81 },
      { cls: 'marksman', x: 582, y: 612, ax: -0.64, ay: -0.77 },
      { cls: 'cantor', x: 522, y: 642, ax: -0.46, ay: -0.89 },
      { cls: 'arcanist', x: 382, y: 626, ax: 0.68, ay: -0.73 },
    ];
    slots.forEach((s, idx) => {
      const rig = createHeroRig3D(`showcase_${s.cls}`, s.cls, false, !this.isSoftwareGl);
      rig.root.visible = false;
      this.scene.add(rig.root);
      this.showcaseHeroRigs.push(rig);
      const def = HERO_DEFS[s.cls];
      this.showcaseHeroActors.push({
        uid: `showcase_${s.cls}`,
        slotIndex: idx,
        heroClass: s.cls,
        isEcho: false,
        x: s.x,
        y: s.y,
        vx: 0,
        vy: 0,
        aimX: s.ax,
        aimY: s.ay,
        radius: def.radius,
        hp: def.maxHp,
        maxHp: def.maxHp,
        downed: false,
        revivedCount: 0,
        aegisSavedUsed: false,
        threat: 100,
        attackTimer: 0,
        attackAnimTimer: 0,
        castAnimTimer: 0,
        skillCooldown: 0,
        skillActiveTimer: s.cls === 'bastion' ? 99 : 0,
        dashTimer: 0,
        dashVx: 0,
        dashVy: 0,
        invulnTimer: 0,
        hitFlashTimer: 0,
        gaitPhase: idx * 1.1,
        damageDealt: 0,
        healingDone: 0,
      });
    });
  }

  public afterDraw(cb: () => void): void {
    this.cancelPendingAfterDraw();
    if (this.disposed) return;
    const gl = this.webglRenderer.getContext() as WebGL2RenderingContext | null;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.afterDrawTimer = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.afterDrawTimer = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.afterDrawTimer = window.setTimeout(cb, 80);
      }
    };
    this.afterDrawTimer = window.setTimeout(poll, 5);
  }

  public cancelPendingAfterDraw(): void {
    if (this.afterDrawTimer) {
      window.clearTimeout(this.afterDrawTimer);
      this.afterDrawTimer = 0;
    }
  }

  public resize(cssWidth: number, cssHeight: number): void {
    const w = Math.max(280, Math.floor(cssWidth));
    const h = Math.max(280, Math.floor(cssHeight));
    const dpr =
      typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;

    if (w === this.width && h === this.height && dpr === this.overlayDpr) return;
    this.width = w;
    this.height = h;
    this.overlayDpr = dpr;

    this.webglRenderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const isPortrait = w / h < 0.85;
    this.camera.fov = isPortrait ? 56 : 45;
    this.fog.density = isPortrait ? 0.0102 : 0.0155;
    this.camera.updateProjectionMatrix();

    this.overlayCanvas.width = Math.floor(w * dpr);
    this.overlayCanvas.height = Math.floor(h * dpr);
  }

  public screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.overlayCanvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    this._ndc.set(
      ((clientX - rect.left) / w) * 2 - 1,
      -(((clientY - rect.top) / h) * 2 - 1),
    );
    this._raycaster.setFromCamera(this._ndc, this.camera);
    if (this._raycaster.ray.intersectPlane(this._groundPlane, this._hitPoint)) {
      return {
        x: worldToSimX(this._hitPoint.x),
        y: worldToSimY(this._hitPoint.z),
      };
    }
    return { x: 500, y: 500 };
  }

  private spawnSparkBurst3D(
    simX: number,
    simY: number,
    count: number,
    colorHex: number,
    speedMin = 2.2,
    speedMax = 7.5,
    size = 1.0,
    life = 0.45,
  ): void {
    const wx = simToWorldX(simX);
    const wz = simToWorldZ(simY);
    for (let i = 0; i < count; i++) {
      const p = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % MAX_SPARKS;
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      p.active = true;
      p.x = wx + (Math.random() - 0.5) * 0.25;
      p.y = 0.65 + Math.random() * 0.55;
      p.z = wz + (Math.random() - 0.5) * 0.25;
      p.vx = Math.cos(a) * spd;
      p.vy = 2.2 + Math.random() * 4.4;
      p.vz = Math.sin(a) * spd;
      p.size = size * (0.75 + Math.random() * 0.55);
      p.life = life * (0.75 + Math.random() * 0.4);
      p.maxLife = p.life;
      p.colorHex = colorHex;
    }
  }

  private spawnShockwave3D(
    simX: number,
    simY: number,
    colorHex: number,
    startScale: number,
    endScale: number,
    life = 0.48,
  ): void {
    const sw = this.shockwaves[this.shockwaveCursor];
    this.shockwaveCursor = (this.shockwaveCursor + 1) % MAX_SHOCKWAVES;
    sw.active = true;
    sw.life = life;
    sw.maxLife = life;
    sw.startScale = startScale;
    sw.endScale = endScale;
    sw.mat.color.setHex(colorHex);
    sw.mat.opacity = 0.9;
    sw.mesh.position.set(simToWorldX(simX), 0.08, simToWorldZ(simY));
    sw.mesh.scale.setScalar(startScale);
    sw.mesh.visible = true;
  }

  private spawnSlashArc3D(
    simX: number,
    simY: number,
    yawAngle: number,
    colorHex: number,
    scale: number,
    heightY = 0.95,
    life = 0.24,
  ): void {
    const sl = this.slashes[this.slashCursor];
    this.slashCursor = (this.slashCursor + 1) % MAX_SLASHES;
    sl.active = true;
    sl.life = life;
    sl.maxLife = life;
    sl.baseScale = scale;
    sl.mat.color.setHex(colorHex);
    sl.mat.opacity = 0.92;
    sl.mesh.position.set(simToWorldX(simX), heightY, simToWorldZ(simY));
    sl.mesh.rotation.set(-Math.PI / 2 + 0.14, 0, yawAngle);
    sl.mesh.scale.setScalar(scale * 0.72);
    sl.mesh.visible = true;
  }

  private spawnCallout2D(
    simX: number,
    simY: number,
    text: string,
    color: string,
    scale = 1,
    heightY = 2.1,
  ): void {
    const c = this.callouts[this.calloutCursor];
    this.calloutCursor = (this.calloutCursor + 1) % MAX_CALLOUTS;
    c.active = true;
    c.wx = simToWorldX(simX) + (Math.random() - 0.5) * 0.45;
    c.wy = heightY;
    c.wz = simToWorldZ(simY);
    c.vy = 1.65;
    c.text = text;
    c.color = color;
    c.life = 0.92;
    c.maxLife = 0.92;
    c.scale = scale;
  }

  public ingestEvents(events: ReadonlyArray<SimEvent>): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'hero_attack': {
          const clsColor = ev.heroClass
            ? new THREE.Color(HERO_DEFS[ev.heroClass].color).getHex()
            : 0xfde68a;
          this.spawnSparkBurst3D(ev.x, ev.y, 8, clsColor, 2.0, 5.5, 0.9, 0.3);
          if (!ev.heroClass || ev.heroClass === 'bastion') {
            this.spawnSlashArc3D(
              ev.x,
              ev.y,
              ev.value ?? 0,
              0xfef08a,
              2.15,
              0.92,
              0.24,
            );
          }
          break;
        }
        case 'boss_melee_slash':
          this.spawnSlashArc3D(
            ev.x,
            ev.y,
            -(ev.value ?? Math.PI / 2),
            0xfb7185,
            4.45,
            1.25,
            0.34,
          );
          this.spawnShockwave3D(ev.x, ev.y, 0xf43f5e, 1.2, 4.8, 0.4);
          this.spawnSparkBurst3D(ev.x, ev.y, 20, 0xfda4af, 3.5, 9.5, 1.35, 0.45);
          break;
        case 'hero_skill': {
          const hex = ev.heroClass
            ? new THREE.Color(HERO_DEFS[ev.heroClass].color).getHex()
            : 0xf59e0b;
          this.spawnShockwave3D(ev.x, ev.y, hex, 0.65, 2.9, 0.42);
          this.spawnSparkBurst3D(ev.x, ev.y, 16, hex, 2.5, 7.2, 1.15, 0.45);
          break;
        }
        case 'backstab_crit':
          this.spawnSparkBurst3D(ev.x, ev.y, 12, 0xfde047, 3.0, 8.2, 1.15, 0.36);
          if (ev.value) {
            this.spawnCallout2D(ev.x, ev.y, `背刺暴击 ${ev.value}!`, '#FDE047', 1.08, 2.4);
          }
          break;
        case 'beam_reflect':
          this.spawnShockwave3D(ev.x, ev.y, 0xfbbf24, 0.7, 3.4, 0.42);
          this.spawnSparkBurst3D(ev.x, ev.y, 18, 0xfef08a, 3.5, 9.5, 1.25, 0.42);
          this.spawnCallout2D(ev.x, ev.y, '圣盾折射!', '#FEF08A', 1.16, 2.2);
          break;
        case 'gate_split':
          this.spawnSparkBurst3D(ev.x, ev.y, 7, 0xf472b6, 2.0, 5.2, 0.9, 0.26);
          break;
        case 'seal_shatter':
          this.spawnShockwave3D(ev.x, ev.y, 0xfde047, 1.1, 7.8, 0.68);
          this.spawnSparkBurst3D(ev.x, ev.y, 34, 0xfde047, 4.0, 12.0, 1.5, 0.68);
          this.spawnCallout2D(
            ev.x,
            ev.y,
            '双印同调 · 巨像破甲 ×2.0!',
            '#FDE047',
            1.32,
            3.6,
          );
          break;
        case 'meteor_soaked':
          this.spawnShockwave3D(ev.x, ev.y, 0x34d399, 0.9, 5.4, 0.56);
          this.spawnSparkBurst3D(ev.x, ev.y, 26, 0x6ee7b7, 3.2, 9.5, 1.35, 0.56);
          this.spawnCallout2D(
            ev.x,
            ev.y,
            `${ev.value ?? 2}人同心分摊!`,
            '#6EE7B7',
            1.2,
            2.5,
          );
          break;
        case 'causal_revive':
          this.spawnShockwave3D(ev.x, ev.y, 0x10b981, 0.6, 3.8, 0.58);
          this.spawnSparkBurst3D(ev.x, ev.y, 24, 0x6ee7b7, 2.4, 7.6, 1.25, 0.6);
          this.spawnCallout2D(ev.x, ev.y, '逆命复苏!', '#6EE7B7', 1.24, 2.4);
          break;
        case 'boss_phase_break':
          this.spawnShockwave3D(ev.x, ev.y, 0xf43f5e, 1.2, 8.6, 0.75);
          this.spawnSparkBurst3D(ev.x, ev.y, 38, 0xfb7185, 4.5, 13.0, 1.6, 0.72);
          this.spawnCallout2D(ev.x, ev.y, '二阶段 · 万籁齐鸣!', '#FDA4AF', 1.36, 3.8);
          break;
        case 'loop_rewind':
          this.spawnShockwave3D(500, 500, 0xfbbf24, 2.0, 11.2, 0.55);
          break;
        case 'player_hurt':
          this.spawnSparkBurst3D(ev.x, ev.y, 14, 0xef4444, 2.5, 7.5, 1.15, 0.36);
          break;
        case 'boss_defeated':
          this.spawnShockwave3D(ev.x, ev.y, 0xfde047, 1.4, 10.5, 0.9);
          this.spawnSparkBurst3D(ev.x, ev.y, 48, 0xfde047, 4.5, 14.0, 1.7, 0.92);
          break;
      }
    }
  }

  private ensureBossRig(archetype: BossArchetypeId): BossRig3D {
    if (this.bossRig && this.bossRig.archetype === archetype) {
      return this.bossRig;
    }
    if (this.bossRig) {
      this.scene.remove(this.bossRig.root);
      disposeRigList([this.bossRig]);
      this.bossRig = null;
    }
    this.bossRig = createBossRig3D(archetype, !this.isSoftwareGl);
    this.scene.add(this.bossRig.root);
    return this.bossRig;
  }

  private updateCameraRig(
    run: RaidRunState,
    dt: number,
    isTitleShowcase: boolean,
  ): void {
    const aspect = this.width / Math.max(1, this.height);
    const isDesktopWide = aspect >= 1.08;

    if (isTitleShowcase) {
      // Heroic Low-Medium Cathedral Showcase Orbit!
      // On wide screens, shift lookAt.x negative (-2.55) so Cathedral Organ + Boss + 4 Heroes sit cleanly in the right ~62% of viewport!
      const t = this.elapsedSec;
      const desiredX = (isDesktopWide ? -1.45 : 0.0) + Math.sin(t * 0.34) * 1.65;
      const desiredY = 4.65 + Math.cos(t * 0.27) * 0.35;
      const desiredZ = isDesktopWide ? 10.6 : 14.8;

      const lookX = isDesktopWide ? -2.65 : 0.0;
      const lookY = isDesktopWide ? 2.15 : 1.55;
      const lookZ = -2.4;

      const alpha = this.cameraInitialized ? 1 - Math.exp(-4.5 * Math.max(0.016, dt)) : 1;
      this.camPos.x += (desiredX - this.camPos.x) * alpha;
      this.camPos.y += (desiredY - this.camPos.y) * alpha;
      this.camPos.z += (desiredZ - this.camPos.z) * alpha;
      this.camLook.x += (lookX - this.camLook.x) * alpha;
      this.camLook.y += (lookY - this.camLook.y) * alpha;
      this.camLook.z += (lookZ - this.camLook.z) * alpha;
      this.cameraInitialized = true;

      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }

    // Elevated Tactical Raid Balcony Camera with Aspect-Aware Full-Arena Framing!
    let liveHeroX = 0;
    let liveHeroZ = 3.5;
    for (const h of run.heroes) {
      if (!h.isEcho) {
        liveHeroX = simToWorldX(h.x);
        liveHeroZ = simToWorldZ(h.y);
        break;
      }
    }

    const fovRad = THREE.MathUtils.degToRad(this.camera.fov * 0.5);
    const tanHalfH = Math.max(0.18, Math.tan(fovRad) * aspect);
    // Guarantee West/East Twin Seals (±5.8m) and full 10.8m circular arena fit without lateral clipping on 390×844!
    const distForWidth = 11.15 / tanHalfH;
    const targetDist = Math.max(23.6, Math.min(43.5, distForWidth));
    const elevAngle = aspect < 0.85 ? 0.93 : 0.81; // ~53 deg on portrait, ~46.5 deg on desktop

    const trackWeight = aspect < 0.85 ? 0.14 : 0.24;
    const desiredLookX = liveHeroX * trackWeight;
    const desiredLookY = 0.65;
    const desiredLookZ = -0.85 + liveHeroZ * 0.12;

    const desiredPosX = desiredLookX * 0.85;
    const desiredPosY = Math.sin(elevAngle) * targetDist;
    const desiredPosZ = desiredLookZ + Math.cos(elevAngle) * targetDist;

    const damp = this.cameraInitialized ? 1 - Math.exp(-7.5 * Math.max(0.016, dt)) : 1;
    this.camPos.x += (desiredPosX - this.camPos.x) * damp;
    this.camPos.y += (desiredPosY - this.camPos.y) * damp;
    this.camPos.z += (desiredPosZ - this.camPos.z) * damp;

    this.camLook.x += (desiredLookX - this.camLook.x) * damp;
    this.camLook.y += (desiredLookY - this.camLook.y) * damp;
    this.camLook.z += (desiredLookZ - this.camLook.z) * damp;
    this.cameraInitialized = true;

    // Trauma * trauma impact shake
    let shakeX = 0;
    let shakeY = 0;
    if (run.cameraShake > 0.01) {
      const mag = run.cameraShake * run.cameraShake * 0.52;
      shakeX = (Math.random() - 0.5) * 2 * mag;
      shakeY = (Math.random() - 0.5) * 2 * mag;
    }

    this.camera.position.set(
      this.camPos.x + shakeX,
      this.camPos.y + shakeY,
      this.camPos.z,
    );
    this.camera.lookAt(this.camLook);
  }

  private stepVfxPools(dt: number): void {
    // 1. 3D Ballistic Sparks InstancedMesh
    for (let i = 0; i < MAX_SPARKS; i++) {
      const p = this.sparks[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this._dummy.position.set(0, -50, 0);
        this._dummy.scale.setScalar(0.001);
        this._dummy.updateMatrix();
        this.sparkInstanced.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      p.vy -= 11.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.06) {
        p.y = 0.06;
        p.vy = Math.abs(p.vy) * 0.38;
        p.vx *= 0.78;
        p.vz *= 0.78;
      }
      const alpha = Math.max(0.05, p.life / p.maxLife);
      this._dummy.position.set(p.x, p.y, p.z);
      this._dummy.rotation.set(this.elapsedSec * 6 + i, i, 0);
      this._dummy.scale.setScalar(p.size * alpha);
      this._dummy.updateMatrix();
      this.sparkInstanced.setMatrixAt(i, this._dummy.matrix);
      this._color.setHex(p.colorHex);
      this.sparkInstanced.setColorAt(i, this._color);
    }
    this.sparkInstanced.instanceMatrix.needsUpdate = true;
    if (this.sparkInstanced.instanceColor) {
      this.sparkInstanced.instanceColor.needsUpdate = true;
    }

    // 2. Expanding 3D Shockwave Tori
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const t = 1 - sw.life / sw.maxLife;
      const ease = 1 - Math.pow(1 - t, 3);
      sw.mesh.scale.setScalar(sw.startScale + (sw.endScale - sw.startScale) * ease);
      sw.mat.opacity = (1 - t) * 0.85;
    }

    // 3. 3D Crescent Weapon Slash Waves
    for (const sl of this.slashes) {
      if (!sl.active) continue;
      sl.life -= dt;
      if (sl.life <= 0) {
        sl.active = false;
        sl.mesh.visible = false;
        continue;
      }
      const t = 1 - sl.life / sl.maxLife;
      sl.mesh.scale.setScalar(sl.baseScale * (0.72 + t * 0.52));
      sl.mat.opacity = (1 - t) * 0.92;
    }

    // 4. 2D Projected Floating Callouts
    for (const c of this.callouts) {
      if (!c.active) continue;
      c.life -= dt;
      if (c.life <= 0) {
        c.active = false;
        continue;
      }
      c.wy += c.vy * dt;
      c.vy *= 0.95;
    }
  }

  private syncShowcaseScene(run: RaidRunState): void {
    // Hide live raid mechanics during Title Showcase
    this.sealVisuals[0].group.visible = false;
    this.sealVisuals[1].group.visible = false;
    this.sealSyncBeam.visible = false;
    this.meteorGroup.visible = false;
    this.bossMeleeCone.visible = false;
    this.bossBackstabArc.visible = false;
    this.bossArmorHalo.visible = false;
    for (const b of this.beamPool) b.group.visible = false;
    for (const z of this.zonePool) z.group.visible = false;
    for (const lw of this.laneWavePool) lw.group.visible = false;
    for (const pr of this.projectilePool) pr.group.visible = false;
    for (const r of this.heroRigs.values()) r.root.visible = false;
    for (const m of this.minionRigs.values()) m.root.visible = false;

    const bossRig = this.ensureBossRig(run.boss.archetype);
    bossRig.root.visible = true;
    updateBossRig3D(bossRig, run.boss, 0, -2.85, this.elapsedSec, true);

    // Choreograph periodic weapon stances on the 4 Showcase Heroes!
    const cycle = this.elapsedSec % 4.8;
    for (let i = 0; i < this.showcaseHeroRigs.length; i++) {
      const rig = this.showcaseHeroRigs[i];
      const actor = this.showcaseHeroActors[i];
      rig.root.visible = true;

      if (actor.heroClass === 'bastion') {
        actor.attackAnimTimer = cycle < 0.42 ? 0.42 - cycle : 0;
        actor.skillActiveTimer = cycle >= 1.6 && cycle <= 3.6 ? 1 : 0;
      } else if (actor.heroClass === 'marksman') {
        const mCycle = (this.elapsedSec + 1.1) % 2.4;
        actor.attackAnimTimer = mCycle < 0.27 ? 0.27 - mCycle : 0;
      } else if (actor.heroClass === 'cantor') {
        const cCycle = (this.elapsedSec + 2.2) % 3.6;
        actor.castAnimTimer = cCycle < 0.54 ? 0.54 - cCycle : 0;
      } else {
        const aCycle = (this.elapsedSec + 0.6) % 3.0;
        actor.castAnimTimer = aCycle < 0.54 ? 0.54 - aCycle : 0;
      }

      updateHeroRig3D(
        rig,
        actor,
        simToWorldX(actor.x),
        simToWorldZ(actor.y),
        this.elapsedSec,
      );
    }
  }

  private syncCombatScene(run: RaidRunState): void {
    for (const sr of this.showcaseHeroRigs) sr.root.visible = false;

    const boss = run.boss;
    const bossWx = simToWorldX(boss.x);
    const bossWz = simToWorldZ(boss.y);

    // 1. Boss 3D Rig + Telegraphs
    const bossRig = this.ensureBossRig(boss.archetype);
    if (boss.hp > 0) {
      bossRig.root.visible = true;
      updateBossRig3D(bossRig, boss, bossWx, bossWz, this.elapsedSec, false);

      // Melee Windup Cone
      if (boss.meleeWindupTimer > 0) {
        this.bossMeleeCone.visible = true;
        const reach3d = (boss.radius + 112) * WORLD_SCALE;
        this.bossMeleeCone.position.set(bossWx, 0.042, bossWz);
        this.bossMeleeCone.scale.setScalar(reach3d);
        this.bossMeleeCone.rotation.set(-Math.PI / 2, 0, -boss.meleeAngle);
        this.bossMeleeConeMat.opacity = 0.24 + 0.16 * Math.sin(this.elapsedSec * 22);
      } else {
        this.bossMeleeCone.visible = false;
      }

      // Rear Backstab Sweetspot Arc (opposite facingAngle)
      this.bossBackstabArc.visible = true;
      const rearScale = (boss.radius + 18) * WORLD_SCALE;
      this.bossBackstabArc.position.set(bossWx, 0.038, bossWz);
      this.bossBackstabArc.scale.setScalar(rearScale);
      this.bossBackstabArc.rotation.set(-Math.PI / 2, 0, -(boss.facingAngle + Math.PI));

      // Armor Broken Golden Ground Halo
      if (boss.armorBrokenTimer > 0) {
        this.bossArmorHalo.visible = true;
        this.bossArmorHalo.position.set(bossWx, 0.052, bossWz);
        this.bossArmorHalo.scale.setScalar(
          boss.radius * WORLD_SCALE * (1.28 + Math.sin(this.elapsedSec * 10) * 0.06),
        );
      } else {
        this.bossArmorHalo.visible = false;
      }
    } else {
      bossRig.root.visible = false;
      this.bossMeleeCone.visible = false;
      this.bossBackstabArc.visible = false;
      this.bossArmorHalo.visible = false;
    }

    // 2. Twin Resonance Seals & Sync Beam
    if (boss.sealsActive && !boss.sealsCompleted) {
      for (let i = 0; i < 2; i++) {
        const seal = boss.seals[i];
        const vis = this.sealVisuals[i];
        vis.group.visible = true;
        const sx = simToWorldX(seal.x);
        const sz = simToWorldZ(seal.y);
        const sr = seal.radius * WORLD_SCALE;
        vis.group.position.set(sx, 0, sz);
        vis.outerRing.scale.setScalar(sr);
        vis.innerDisc.scale.setScalar(sr);
        vis.pillar.scale.set(sr, 1, sr);
        vis.beaconCrystal.rotation.y = this.elapsedSec * (seal.occupied ? 4.5 : 1.6);
        vis.beaconCrystal.position.y =
          (seal.occupied ? 1.15 : 0.52) + Math.sin(this.elapsedSec * 4 + i) * 0.1;

        if (seal.occupied) {
          vis.outerMat.color.setHex(0xfef08a);
          vis.innerMat.opacity = 0.34;
          vis.pillarMat.opacity = 0.24 + boss.sealSyncProgress * 0.28;
        } else {
          vis.outerMat.color.setHex(i === 0 ? 0xf59e0b : 0x38bdf8);
          vis.innerMat.opacity = 0.14;
          vis.pillarMat.opacity = 0.04;
        }
      }

      if (boss.sealSyncProgress > 0.01) {
        const wWx = simToWorldX(boss.seals[0].x);
        const eWx = simToWorldX(boss.seals[1].x);
        const span = Math.abs(eWx - wWx);
        this.sealSyncBeam.visible = true;
        this.sealSyncBeam.position.set((wWx + eWx) * 0.5, 1.15, simToWorldZ(boss.seals[0].y));
        this.sealSyncBeam.rotation.set(0, 0, Math.PI / 2);
        this.sealSyncBeam.scale.set(1 + boss.sealSyncProgress, span, 1 + boss.sealSyncProgress);
        this.sealSyncBeamMat.opacity = 0.45 + boss.sealSyncProgress * 0.5;
      } else {
        this.sealSyncBeam.visible = false;
      }
    } else {
      this.sealVisuals[0].group.visible = false;
      this.sealVisuals[1].group.visible = false;
      this.sealSyncBeam.visible = false;
    }

    // 3. Falling 3D Soak Meteor
    const soak = boss.soakMeteor;
    if (soak.active) {
      this.meteorGroup.visible = true;
      const mx = simToWorldX(soak.x);
      const mz = simToWorldZ(soak.y);
      const mr = soak.radius * WORLD_SCALE;
      const progress = 1 - Math.max(0, Math.min(1, soak.timer / soak.maxTimer));
      const safe = soak.heroesInside >= 2;
      const tint = safe ? 0x10b981 : 0xf59e0b;

      this.meteorGroup.position.set(mx, 0, mz);
      this.meteorGroundRing.scale.setScalar(mr);
      this.meteorGroundMat.color.setHex(safe ? 0x34d399 : 0xf59e0b);
      this.meteorCountdownRing.scale.setScalar(Math.max(0.25, mr * (1 - progress)));
      this.meteorCountdownMat.color.setHex(safe ? 0xa7f3d0 : 0xfde047);
      this.meteorPillarMat.color.setHex(tint);
      this.meteorCoreMat.emissive.setHex(tint);

      // Actual 3D Meteor plunging from Cathedral Vault!
      const dropHeight = 13.5 * (1 - Math.pow(progress, 1.35)) + 0.55;
      this.meteorRock.position.set(0, dropHeight, 0);
      this.meteorRock.rotation.set(this.elapsedSec * 4.2, this.elapsedSec * 3.1, 0);
    } else {
      this.meteorGroup.visible = false;
    }

    // 4. Sweeping 3D Boss Laser Beams
    const beam = boss.beam;
    for (let i = 0; i < this.beamPool.length; i++) {
      const bv = this.beamPool[i];
      if (!beam.active || i >= beam.beamCount) {
        bv.group.visible = false;
        continue;
      }
      bv.group.visible = true;
      const angle = beam.angle + (i * Math.PI * 2) / beam.beamCount;
      const len3d = (i === 0 ? beam.length : 620) * WORLD_SCALE;
      const ox = simToWorldX(beam.originX);
      const oz = simToWorldZ(beam.originY);
      const yaw = Math.PI / 2 - angle;

      bv.group.position.set(ox, 1.05, oz);
      bv.group.rotation.set(0, yaw, 0);

      if (beam.phase === 'telegraph') {
        bv.core.position.set(0, 0, len3d * 0.5);
        bv.core.scale.set(0.035, len3d, 0.035);
        bv.coreMat.opacity = 0.65 + 0.3 * Math.sin(this.elapsedSec * 24);
        bv.sheath.visible = false;
      } else {
        const radius3d = Math.max(0.18, beam.width * WORLD_SCALE * 0.45);
        bv.core.position.set(0, 0, len3d * 0.5);
        bv.core.scale.set(radius3d * 0.48, len3d, radius3d * 0.48);
        bv.coreMat.opacity = 0.96;
        bv.sheath.visible = true;
        bv.sheath.position.set(0, 0, len3d * 0.5);
        bv.sheath.scale.set(radius3d, len3d, radius3d);
        bv.sheathMat.opacity = 0.48 + 0.15 * Math.sin(this.elapsedSec * 30);
      }
    }

    // 5. Archon Lane Waves
    for (let i = 0; i < this.laneWavePool.length; i++) {
      const lwVis = this.laneWavePool[i];
      const wave = boss.laneWaves[i];
      if (!wave) {
        lwVis.group.visible = false;
        continue;
      }
      lwVis.group.visible = true;
      const wz = simToWorldZ(wave.y);
      const arenaLeft = -STAGE_RADIUS_3D;
      const arenaRight = STAGE_RADIUS_3D;
      const safeLeft = simToWorldX(wave.safeCenterX - wave.safeHalfWidth);
      const safeRight = simToWorldX(wave.safeCenterX + wave.safeHalfWidth);

      const leftW = Math.max(0.05, safeLeft - arenaLeft);
      const rightW = Math.max(0.05, arenaRight - safeRight);
      const safeW = Math.max(0.2, safeRight - safeLeft);

      lwVis.group.position.set(0, wave.fired ? 0.32 : 0.12, wz);
      lwVis.barMat.opacity = wave.fired ? 0.56 : 0.22;

      lwVis.leftBar.position.set(arenaLeft + leftW * 0.5, 0, 0);
      lwVis.leftBar.scale.set(leftW, wave.fired ? 1.8 : 0.45, 1);

      lwVis.rightBar.position.set(safeRight + rightW * 0.5, 0, 0);
      lwVis.rightBar.scale.set(rightW, wave.fired ? 1.8 : 0.45, 1);

      lwVis.safeFrame.position.set((safeLeft + safeRight) * 0.5, -0.05, 0);
      lwVis.safeFrame.scale.set(safeW, 1, 1);
    }

    // 6. Field Zones (`vuln_trap`, `sanctum_chorus`, `refraction_gate`)
    for (let i = 0; i < MAX_ZONE_VISUALS; i++) {
      const zv = this.zonePool[i];
      const z = run.zones[i];
      if (!z) {
        zv.group.visible = false;
        continue;
      }
      zv.group.visible = true;
      zv.group.position.set(simToWorldX(z.x), 0, simToWorldZ(z.y));

      if (z.kind === 'refraction_gate') {
        zv.ringMesh.visible = false;
        zv.domeMesh.visible = false;
        zv.gateGroup.visible = true;
        const halfW = z.halfWidth * WORLD_SCALE;
        const yaw = Math.PI / 2 - z.angle;
        zv.gateGroup.rotation.set(0, yaw, 0);
        zv.gateCurtain.scale.set(halfW * 2, 1, 1);
        zv.gateCurtainMat.opacity = 0.36 + 0.12 * Math.sin(this.elapsedSec * 9 + z.id);
        zv.pylonLeft.position.x = -halfW;
        zv.pylonRight.position.x = halfW;
        zv.pylonLeft.rotation.y = this.elapsedSec * 2.5;
        zv.pylonRight.rotation.y = -this.elapsedSec * 2.5;
      } else {
        zv.gateGroup.visible = false;
        zv.ringMesh.visible = true;
        const rad3d = z.radius * WORLD_SCALE;
        zv.ringMesh.scale.setScalar(rad3d);
        if (z.kind === 'sanctum_chorus') {
          zv.ringMat.color.setHex(0x34d399);
          zv.domeMesh.visible = true;
          zv.domeMesh.scale.set(rad3d, 1 + 0.08 * Math.sin(this.elapsedSec * 5), rad3d);
        } else {
          zv.ringMat.color.setHex(0x38bdf8);
          zv.domeMesh.visible = false;
        }
      }
    }

    // 7. Articulated 3D Heroes (Live Player + Past Timeline Echoes)
    const activeHeroUids = new Set<string>();
    for (const hero of run.heroes) {
      activeHeroUids.add(hero.uid);
      let rig = this.heroRigs.get(hero.uid);
      if (!rig || rig.heroClass !== hero.heroClass || rig.isEcho !== hero.isEcho) {
        if (rig) {
          this.scene.remove(rig.root);
          disposeRigList([rig]);
        }
        rig = createHeroRig3D(hero.uid, hero.heroClass, hero.isEcho, !this.isSoftwareGl);
        this.heroRigs.set(hero.uid, rig);
        this.scene.add(rig.root);
      }
      rig.root.visible = true;
      updateHeroRig3D(
        rig,
        hero,
        simToWorldX(hero.x),
        simToWorldZ(hero.y),
        this.elapsedSec,
      );
    }
    for (const [uid, rig] of this.heroRigs.entries()) {
      if (!activeHeroUids.has(uid)) {
        this.scene.remove(rig.root);
        disposeRigList([rig]);
        this.heroRigs.delete(uid);
      }
    }

    // 8. Articulated 3D Minions
    const activeMinionIds = new Set<number>();
    for (const m of run.minions) {
      activeMinionIds.add(m.id);
      let mRig = this.minionRigs.get(m.id);
      if (!mRig || mRig.kind !== m.kind) {
        if (mRig) {
          this.scene.remove(mRig.root);
          disposeRigList([mRig]);
        }
        mRig = createMinionRig3D(m.id, m.kind);
        this.minionRigs.set(m.id, mRig);
        this.scene.add(mRig.root);
      }
      mRig.root.visible = true;
      updateMinionRig3D(
        mRig,
        m,
        simToWorldX(m.x),
        simToWorldZ(m.y),
        this.elapsedSec,
      );
    }
    for (const [id, mRig] of this.minionRigs.entries()) {
      if (!activeMinionIds.has(id)) {
        this.scene.remove(mRig.root);
        disposeRigList([mRig]);
        this.minionRigs.delete(id);
      }
    }

    // 9. 3D Projectiles
    for (let i = 0; i < MAX_PROJECTILE_VISUALS; i++) {
      const pv = this.projectilePool[i];
      const proj = run.projectiles[i];
      if (!proj) {
        pv.group.visible = false;
        continue;
      }
      pv.group.visible = true;
      const px = simToWorldX(proj.x);
      const pz = simToWorldZ(proj.y);
      const yaw = Math.atan2(proj.vx, proj.vy);
      pv.group.position.set(px, 0.88, pz);
      pv.group.rotation.set(0, yaw, 0);

      if (proj.kind === 'arrow' || proj.kind === 'reflected_lance') {
        pv.shaft.visible = true;
        pv.orb.visible = false;
        const lenScale = proj.kind === 'reflected_lance' ? 1.65 : 1.0;
        pv.shaft.scale.set(lenScale, lenScale, lenScale);
        pv.shaftMat.color.set(proj.color);
      } else {
        pv.shaft.visible = false;
        pv.orb.visible = true;
        const rScale = Math.max(0.65, (proj.radius * WORLD_SCALE) / 0.18);
        pv.orb.scale.setScalar(rScale);
        pv.orb.rotation.y = this.elapsedSec * 6;
        pv.orbMat.emissive.set(proj.color);
      }
    }
  }

  private projectToScreen(
    wx: number,
    wy: number,
    wz: number,
  ): { sx: number; sy: number; visible: boolean } {
    this._projVec.set(wx, wy, wz);
    this._projVec.project(this.camera);
    if (this._projVec.z < -1 || this._projVec.z > 1) {
      return { sx: 0, sy: 0, visible: false };
    }
    return {
      sx: (this._projVec.x * 0.5 + 0.5) * this.width,
      sy: (-this._projVec.y * 0.5 + 0.5) * this.height,
      visible: true,
    };
  }

  private renderTactical2DOverlay(run: RaidRunState, isTitleShowcase: boolean): void {
    const ctx = this.overlayCtx;
    ctx.save();
    ctx.setTransform(this.overlayDpr, 0, 0, this.overlayDpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    if (isTitleShowcase) {
      ctx.restore();
      return;
    }

    const boss = run.boss;

    // 1. Twin Resonance Seal Crisp CJK Labels
    if (boss.sealsActive && !boss.sealsCompleted) {
      for (const seal of boss.seals) {
        const pt = this.projectToScreen(
          simToWorldX(seal.x),
          0.42,
          simToWorldZ(seal.y) - seal.radius * WORLD_SCALE - 0.28,
        );
        if (!pt.visible) continue;
        const label =
          seal.id === 'west'
            ? seal.occupied
              ? '西印 · 已共鸣'
              : '西印 · 待驻守'
            : seal.occupied
              ? '东印 · 已共鸣'
              : '东印 · 待驻守';
        ctx.font = '700 12px "Noto Sans SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(7, 11, 20, 0.92)';
        ctx.strokeText(label, pt.sx, pt.sy);
        ctx.fillStyle = seal.occupied ? '#FEF08A' : '#FCD34D';
        ctx.fillText(label, pt.sx, pt.sy);
      }
    }

    // 2. Soak Meteor CJK Prompt
    if (boss.soakMeteor.active) {
      const soak = boss.soakMeteor;
      const safe = soak.heroesInside >= 2;
      const pt = this.projectToScreen(
        simToWorldX(soak.x),
        1.8,
        simToWorldZ(soak.y) - soak.radius * WORLD_SCALE,
      );
      if (pt.visible) {
        const txt = safe
          ? `同心分摊 (${soak.heroesInside}人就绪)`
          : `集合分摊圣陨 (${soak.heroesInside}/2人)`;
        ctx.font = '700 12.5px "Noto Sans SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = 'rgba(7, 11, 20, 0.94)';
        ctx.strokeText(txt, pt.sx, pt.sy);
        ctx.fillStyle = safe ? '#6EE7B7' : '#FEF08A';
        ctx.fillText(txt, pt.sx, pt.sy);
      }
    }

    // 3. Boss Armor-Broken Multiplier Callout
    if (boss.hp > 0 && boss.armorBrokenTimer > 0) {
      const pt = this.projectToScreen(
        simToWorldX(boss.x),
        3.9,
        simToWorldZ(boss.y),
      );
      if (pt.visible) {
        const txt = `破甲硬直 ×2.0 (${boss.armorBrokenTimer.toFixed(1)}s)`;
        ctx.font = '700 13px "Noto Sans SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(7, 11, 20, 0.95)';
        ctx.strokeText(txt, pt.sx, pt.sy);
        ctx.fillStyle = '#FDE047';
        ctx.fillText(txt, pt.sx, pt.sy);
      }
    }

    // 4. Compact World-Space Hero Plates (Micro HP Bar + Timeline Tag)
    for (const h of run.heroes) {
      const headPt = this.projectToScreen(
        simToWorldX(h.x),
        h.isEcho ? 2.15 : 2.55,
        simToWorldZ(h.y),
      );
      if (!headPt.visible) continue;
      const def = HERO_DEFS[h.heroClass];

      const barW = h.isEcho ? 30 : 38;
      const barH = h.isEcho ? 3.5 : 4.5;
      const bx = headPt.sx - barW * 0.5;
      const by = headPt.sy;

      ctx.fillStyle = 'rgba(7, 11, 20, 0.88)';
      ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
      ctx.fillStyle = h.downed ? '#EF4444' : def.color;
      ctx.fillRect(bx, by, barW * Math.max(0, h.hp / h.maxHp), barH);

      const tag = h.downed
        ? '灵体待复苏'
        : h.isEcho
          ? `第${h.slotIndex + 1}轨`
          : '当世';
      ctx.font = h.isEcho
        ? '600 10.5px "Noto Sans SC", sans-serif'
        : '700 11px "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = 'rgba(7, 11, 20, 0.92)';
      ctx.strokeText(tag, headPt.sx, by - 5);
      ctx.fillStyle = h.downed ? '#FCA5A5' : h.isEcho ? '#FDE68A' : '#FFFFFF';
      ctx.fillText(tag, headPt.sx, by - 5);
    }

    // 5. Floating Combat Callouts
    for (const c of this.callouts) {
      if (!c.active) continue;
      const pt = this.projectToScreen(c.wx, c.wy, c.wz);
      if (!pt.visible) continue;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (c.life / c.maxLife) * 1.45);
      ctx.font = `700 ${Math.round(13.5 * c.scale)}px "Noto Sans SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(7, 11, 20, 0.94)';
      ctx.strokeText(c.text, pt.sx, pt.sy);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, pt.sx, pt.sy);
      ctx.restore();
    }

    // 6. Subtle Golden Rewind Flash Vignette
    if (run.rewindAnimTimer > 0) {
      const alpha = (run.rewindAnimTimer / 0.55) * 0.22;
      ctx.fillStyle = `rgba(253, 224, 71, ${alpha.toFixed(3)})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    ctx.restore();
  }

  public render(
    run: RaidRunState,
    rawDt: number,
    isTitleShowcase: boolean,
  ): void {
    if (this.disposed) return;
    const clampedDt = Math.min(Math.max(0, rawDt), 0.08);
    this.elapsedSec += clampedDt;

    this.arena.update(run, this.elapsedSec, isTitleShowcase);

    if (isTitleShowcase) {
      this.syncShowcaseScene(run);
    } else {
      this.syncCombatScene(run);
    }

    if (clampedDt > 0) {
      this.stepVfxPools(clampedDt);
    }

    this.updateCameraRig(run, clampedDt, isTitleShowcase);
    this.camera.updateMatrixWorld();
    this.webglRenderer.render(this.scene, this.camera);
    this.renderTactical2DOverlay(run, isTitleShowcase);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cancelPendingAfterDraw();

    this.arena.dispose();
    disposeRigList(Array.from(this.heroRigs.values()));
    this.heroRigs.clear();
    disposeRigList(this.showcaseHeroRigs);
    this.showcaseHeroRigs.length = 0;
    if (this.bossRig) {
      disposeRigList([this.bossRig]);
      this.bossRig = null;
    }
    disposeRigList(Array.from(this.minionRigs.values()));
    this.minionRigs.clear();

    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;

    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }

    this.webglRenderer.dispose();
    const domEl = this.webglRenderer.domElement;
    if (domEl.parentElement) {
      domEl.parentElement.removeChild(domEl);
    }
  }
}

export { ENCOUNTER_DEFS, HERO_CLASS_ORDER };
