import * as THREE from 'three';
import { HERO_DEFS } from './content.ts';
import type {
  BossArchetypeId,
  BossState,
  HeroActor,
  HeroClassId,
  MinionActor,
  MinionKind,
} from './types.ts';

let sharedShadowTex: THREE.CanvasTexture | null = null;

export function getContactShadowTexture(): THREE.CanvasTexture {
  if (sharedShadowTex) return sharedShadowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  g.addColorStop(0, 'rgba(3, 6, 14, 0.72)');
  g.addColorStop(0.55, 'rgba(3, 6, 14, 0.34)');
  g.addColorStop(1, 'rgba(3, 6, 14, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  sharedShadowTex = new THREE.CanvasTexture(c);
  sharedShadowTex.needsUpdate = true;
  return sharedShadowTex;
}

export interface HeroRig3D {
  uid: string;
  heroClass: HeroClassId;
  isEcho: boolean;
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  capePivot: THREE.Group;
  armLeft: THREE.Group;
  armRight: THREE.Group;
  legLeft: THREE.Group;
  legRight: THREE.Group;
  groundRing: THREE.Mesh;
  echoClockRing: THREE.Mesh | null;
  liveCrown: THREE.Mesh | null;
  specialProp: THREE.Group;
  nockedArrow: THREE.Mesh | null;
  primaryArmorMat: THREE.MeshStandardMaterial;
  accentGlowMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshBasicMaterial;
  disposables: Array<{ dispose: () => void }>;
}

export interface BossRig3D {
  archetype: BossArchetypeId;
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armLeft: THREE.Group;
  armRight: THREE.Group;
  wingLeft: THREE.Group;
  wingRight: THREE.Group;
  wingBladesLeft: THREE.Object3D[];
  wingBladesRight: THREE.Object3D[];
  haloOuter: THREE.Mesh;
  haloInner: THREE.Mesh;
  chestCore: THREE.Mesh;
  staggerChains: THREE.Group;
  armorMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  coreMat: THREE.MeshStandardMaterial;
  disposables: Array<{ dispose: () => void }>;
}

export interface MinionRig3D {
  id: number;
  kind: MinionKind;
  root: THREE.Group;
  body: THREE.Group;
  wingLeft: THREE.Object3D | null;
  wingRight: THREE.Object3D | null;
  orbitRing: THREE.Object3D | null;
  mainMat: THREE.MeshStandardMaterial;
  glowMat: THREE.MeshStandardMaterial;
  disposables: Array<{ dispose: () => void }>;
}

function makeShieldShape(w: number, h: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, h * 0.52);
  s.lineTo(w * 0.5, h * 0.36);
  s.lineTo(w * 0.44, -h * 0.14);
  s.quadraticCurveTo(w * 0.25, -h * 0.44, 0, -h * 0.56);
  s.quadraticCurveTo(-w * 0.25, -h * 0.44, -w * 0.44, -h * 0.14);
  s.lineTo(-w * 0.5, h * 0.36);
  s.closePath();
  return s;
}

export function createHeroRig3D(
  uid: string,
  heroClass: HeroClassId,
  isEcho: boolean,
  enableShadows: boolean,
): HeroRig3D {
  const def = HERO_DEFS[heroClass];
  const classColor = new THREE.Color(def.color);
  const disposables: Array<{ dispose: () => void }> = [];

  const root = new THREE.Group();

  // 1. Contact shadow + role ground ring (offset >= 0.02 on Y so zero Z-fighting)
  const shadowGeo = new THREE.PlaneGeometry(1.45, 1.45);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: isEcho ? 0.32 : 0.55,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.018;
  root.add(shadow);

  const ringGeo = new THREE.RingGeometry(0.48, 0.58, 32);
  const ringMat = new THREE.MeshBasicMaterial({
    color: isEcho ? 0xfbbf24 : classColor,
    transparent: true,
    opacity: isEcho ? 0.52 : 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const groundRing = new THREE.Mesh(ringGeo, ringMat);
  groundRing.rotation.x = -Math.PI / 2;
  groundRing.position.y = 0.032;
  root.add(groundRing);
  disposables.push(shadowGeo, shadowMat, ringGeo, ringMat);

  let echoClockRing: THREE.Mesh | null = null;
  let liveCrown: THREE.Mesh | null = null;

  if (isEcho) {
    // Astral horological gear ring under past Echoes
    const echoGeo = new THREE.TorusGeometry(0.64, 0.022, 6, 24);
    const echoMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.45,
    });
    echoClockRing = new THREE.Mesh(echoGeo, echoMat);
    echoClockRing.rotation.x = Math.PI / 2;
    echoClockRing.position.y = 0.045;
    root.add(echoClockRing);
    disposables.push(echoGeo, echoMat);
  } else {
    // Crisp floating golden diamond beacon over the LIVE player hero
    const crownGeo = new THREE.OctahedronGeometry(0.13, 0);
    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: classColor,
      emissiveIntensity: 1.2,
      roughness: 0.15,
      metalness: 0.6,
    });
    liveCrown = new THREE.Mesh(crownGeo, crownMat);
    liveCrown.position.set(0, 2.25, 0);
    liveCrown.scale.set(0.85, 1.35, 0.85);
    root.add(liveCrown);
    disposables.push(crownGeo, crownMat);
  }

  // Shared per-rig materials (roughness varied by >= 0.3 between armor, cloth, and glowing core!)
  const primaryArmorMat = new THREE.MeshStandardMaterial({
    color: isEcho ? new THREE.Color(0xfde68a).lerp(classColor, 0.45) : classColor.clone().lerp(new THREE.Color(0x1e293b), 0.35),
    emissive: isEcho ? classColor : new THREE.Color(0x000000),
    emissiveIntensity: isEcho ? 0.38 : 0.0,
    roughness: 0.24,
    metalness: 0.82,
    transparent: isEcho,
    opacity: isEcho ? 0.78 : 1.0,
  });

  const secondaryClothMat = new THREE.MeshStandardMaterial({
    color: isEcho
      ? new THREE.Color(0x78350f).lerp(classColor, 0.35)
      : heroClass === 'cantor'
        ? 0xe2e8f0
        : heroClass === 'arcanist'
          ? 0x3b071e
          : 0x172033,
    roughness: 0.78,
    metalness: 0.12,
    transparent: isEcho,
    opacity: isEcho ? 0.72 : 1.0,
    side: THREE.DoubleSide,
  });

  const trimGoldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: isEcho ? 0.4 : 0.14,
    roughness: 0.2,
    metalness: 0.92,
    transparent: isEcho,
    opacity: isEcho ? 0.82 : 1.0,
  });

  const accentGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: classColor,
    emissiveIntensity: 1.5,
    roughness: 0.15,
    metalness: 0.2,
  });

  disposables.push(primaryArmorMat, secondaryClothMat, trimGoldMat, accentGlowMat);

  // 2. Articulated Skeleton Hierarchy
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.68, 0);
  root.add(pelvis);

  const legGeo = new THREE.CylinderGeometry(0.095, 0.075, 0.66, 8);
  const bootGeo = new THREE.BoxGeometry(0.16, 0.12, 0.24);
  disposables.push(legGeo, bootGeo);

  const buildLeg = (side: -1 | 1): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.16, 0, 0);
    const shin = new THREE.Mesh(legGeo, primaryArmorMat);
    shin.position.y = -0.33;
    shin.castShadow = enableShadows;
    const boot = new THREE.Mesh(bootGeo, trimGoldMat);
    boot.position.set(0, -0.62, 0.04);
    legPivot.add(shin, boot);
    pelvis.add(legPivot);
    return legPivot;
  };
  const legLeft = buildLeg(1);
  const legRight = buildLeg(-1);

  const torso = new THREE.Group();
  pelvis.add(torso);

  // Sculpted Torso Cuirass / Robes per class
  if (heroClass === 'cantor' || heroClass === 'arcanist') {
    const robePts = [
      new THREE.Vector2(0.36, -0.58),
      new THREE.Vector2(0.26, -0.1),
      new THREE.Vector2(0.28, 0.35),
      new THREE.Vector2(0.2, 0.56),
    ];
    const robeGeo = new THREE.LatheGeometry(robePts, 14);
    const robe = new THREE.Mesh(robeGeo, secondaryClothMat);
    robe.castShadow = enableShadows;
    torso.add(robe);

    const stoleGeo = new THREE.BoxGeometry(0.16, 0.85, 0.42);
    const stole = new THREE.Mesh(stoleGeo, trimGoldMat);
    stole.position.set(0, 0.04, 0.05);
    torso.add(stole);
    disposables.push(robeGeo, stoleGeo);
  } else {
    const chestGeo = new THREE.CylinderGeometry(0.29, 0.22, 0.62, 10);
    const chest = new THREE.Mesh(chestGeo, primaryArmorMat);
    chest.position.y = 0.31;
    chest.scale.set(1.12, 1, 0.82);
    chest.castShadow = enableShadows;

    const beltGeo = new THREE.CylinderGeometry(0.24, 0.27, 0.18, 10);
    const belt = new THREE.Mesh(beltGeo, trimGoldMat);
    belt.position.y = 0.02;
    torso.add(chest, belt);
    disposables.push(chestGeo, beltGeo);
  }

  // Sculpted Swallowtail Heraldic Cloak + Gilded Spine Trim (-Z in local space)
  const capePivot = new THREE.Group();
  capePivot.position.set(0, 0.58, -0.17);
  const cw = heroClass === 'bastion' ? 0.31 : 0.24;
  const capeShape = new THREE.Shape();
  capeShape.moveTo(-cw * 0.72, 0);
  capeShape.lineTo(cw * 0.72, 0);
  capeShape.lineTo(cw, -0.82);
  capeShape.lineTo(cw * 0.36, -0.96);
  capeShape.lineTo(0, -0.78);
  capeShape.lineTo(-cw * 0.36, -0.96);
  capeShape.lineTo(-cw, -0.82);
  capeShape.closePath();
  const capeGeo = new THREE.ExtrudeGeometry(capeShape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 1,
  });
  const capeMesh = new THREE.Mesh(capeGeo, secondaryClothMat);
  capeMesh.position.set(0, 0, -0.04);
  const capeSpineGeo = new THREE.BoxGeometry(0.045, 0.72, 0.036);
  const capeSpine = new THREE.Mesh(capeSpineGeo, trimGoldMat);
  capeSpine.position.set(0, -0.38, -0.028);
  capePivot.add(capeMesh, capeSpine);
  torso.add(capePivot);
  disposables.push(capeGeo, capeSpineGeo);

  // Head & Class Headgear
  const head = new THREE.Group();
  head.position.set(0, 0.72, 0);
  torso.add(head);

  const helmGeo = new THREE.SphereGeometry(0.2, 12, 10);
  const helm = new THREE.Mesh(helmGeo, heroClass === 'marksman' ? secondaryClothMat : primaryArmorMat);
  helm.castShadow = enableShadows;
  head.add(helm);

  const visorGeo = new THREE.BoxGeometry(0.24, 0.065, 0.14);
  const visor = new THREE.Mesh(visorGeo, accentGlowMat);
  visor.position.set(0, 0.01, 0.14);
  head.add(visor);
  disposables.push(helmGeo, visorGeo);

  if (heroClass === 'bastion') {
    // Winged paladin crest horns
    const crestGeo = new THREE.ConeGeometry(0.08, 0.36, 5);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(crestGeo, trimGoldMat);
      horn.position.set(s * 0.18, 0.18, -0.02);
      horn.rotation.z = -s * 0.42;
      head.add(horn);
    }
    disposables.push(crestGeo);
  } else if (heroClass === 'marksman') {
    // Pointed ranger falcon hood peak
    const hoodGeo = new THREE.ConeGeometry(0.22, 0.34, 8);
    const hood = new THREE.Mesh(hoodGeo, secondaryClothMat);
    hood.position.set(0, 0.15, -0.04);
    hood.rotation.x = -0.25;
    head.add(hood);
    disposables.push(hoodGeo);
  } else if (heroClass === 'cantor') {
    // Radiant Liturgical Halo behind head
    const haloGeo = new THREE.TorusGeometry(0.32, 0.032, 8, 24);
    const halo = new THREE.Mesh(haloGeo, trimGoldMat);
    halo.position.set(0, 0.12, -0.14);
    head.add(halo);
    disposables.push(haloGeo);
  } else if (heroClass === 'arcanist') {
    // High star-scholar crown Spire
    const crownSpireGeo = new THREE.OctahedronGeometry(0.16, 0);
    const crownSpire = new THREE.Mesh(crownSpireGeo, accentGlowMat);
    crownSpire.position.set(0, 0.28, 0);
    crownSpire.scale.set(0.7, 1.4, 0.7);
    head.add(crownSpire);
    disposables.push(crownSpireGeo);
  }

  // Shoulders & Articulated Arms (+X is Hero's Left, -X is Hero's Right when facing +Z)
  const pauldronGeo = new THREE.SphereGeometry(0.15, 10, 8);
  const armShaftGeo = new THREE.CylinderGeometry(0.075, 0.065, 0.48, 8);
  disposables.push(pauldronGeo, armShaftGeo);

  const buildArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.34, 0.54, 0);
    const pauldron = new THREE.Mesh(pauldronGeo, trimGoldMat);
    pauldron.scale.set(1.15, 0.85, 1.1);
    const limb = new THREE.Mesh(armShaftGeo, primaryArmorMat);
    limb.position.y = -0.22;
    pivot.add(pauldron, limb);
    torso.add(pivot);
    return pivot;
  };
  const armLeft = buildArm(1);
  const armRight = buildArm(-1);

  // 3. Signature Weapons & Class Special Props
  const specialProp = new THREE.Group();
  root.add(specialProp);
  let nockedArrow: THREE.Mesh | null = null;

  if (heroClass === 'bastion') {
    // Right hand: Gilded Cathedral Warhammer
    const handleGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.15, 8);
    const handle = new THREE.Mesh(handleGeo, trimGoldMat);
    handle.rotation.x = Math.PI / 2;
    handle.position.set(0, -0.42, 0.38);

    const headBlockGeo = new THREE.BoxGeometry(0.38, 0.24, 0.24);
    const hammerHead = new THREE.Mesh(headBlockGeo, primaryArmorMat);
    hammerHead.position.set(0, -0.42, 0.88);

    const strikeCoreGeo = new THREE.OctahedronGeometry(0.12, 0);
    const strikeCore = new THREE.Mesh(strikeCoreGeo, accentGlowMat);
    strikeCore.position.set(0, -0.42, 0.98);
    armRight.add(handle, hammerHead, strikeCore);

    // Left hand: Bevelled Gothic Tower Pavise Shield
    const shieldGeo = new THREE.ExtrudeGeometry(makeShieldShape(0.62, 0.86), {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    const shield = new THREE.Mesh(shieldGeo, primaryArmorMat);
    shield.position.set(0.08, -0.32, 0.22);
    shield.rotation.y = 0.25;

    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.56, 0.09), trimGoldMat);
    crossV.position.set(0.08, -0.32, 0.25);
    crossV.rotation.y = 0.25;
    armLeft.add(shield, crossV);

    // Special Prop: Curved 3D Golden Hexagonal Aegis Forcefield Barrier!
    const aegisGeo = new THREE.CylinderGeometry(1.35, 1.35, 1.65, 16, 1, true, -Math.PI * 0.42, Math.PI * 0.84);
    const aegisMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const aegisWall = new THREE.Mesh(aegisGeo, aegisMat);
    aegisWall.rotation.y = Math.PI; // Face +Z forward!
    aegisWall.position.set(0, 0.92, 0.15);

    const aegisRimGeo = new THREE.TorusGeometry(1.35, 0.04, 8, 24, Math.PI * 0.84);
    const aegisRim = new THREE.Mesh(aegisRimGeo, accentGlowMat);
    aegisRim.rotation.x = Math.PI / 2;
    aegisRim.rotation.z = Math.PI * 0.08;
    aegisRim.position.set(0, 1.72, 0.15);

    specialProp.add(aegisWall, aegisRim);
    specialProp.visible = false;
    disposables.push(handleGeo, headBlockGeo, strikeCoreGeo, shieldGeo, crossV.geometry, aegisGeo, aegisMat, aegisRimGeo);
  } else if (heroClass === 'marksman') {
    // Left hand holds Celestial Recurve Greatbow forward
    const bowArcGeo = new THREE.TorusGeometry(0.56, 0.04, 8, 20, Math.PI * 1.12);
    const bowArc = new THREE.Mesh(bowArcGeo, trimGoldMat);
    bowArc.rotation.y = Math.PI / 2;
    bowArc.rotation.z = -Math.PI * 0.56;
    bowArc.position.set(0, -0.34, 0.32);

    const stringGeo = new THREE.CylinderGeometry(0.008, 0.008, 1.06, 4);
    const stringMesh = new THREE.Mesh(stringGeo, accentGlowMat);
    stringMesh.position.set(0, -0.34, 0.12);
    armLeft.add(bowArc, stringMesh);

    // Nocked glowing cyan arrow drawn by right hand
    const arrowGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.82, 6);
    nockedArrow = new THREE.Mesh(arrowGeo, accentGlowMat);
    nockedArrow.rotation.x = Math.PI / 2;
    nockedArrow.position.set(0, -0.34, 0.35);
    armRight.add(nockedArrow);

    // Dash wind ring on specialProp
    const windGeo = new THREE.TorusGeometry(0.85, 0.05, 8, 24);
    const windMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const windRing = new THREE.Mesh(windGeo, windMat);
    windRing.rotation.x = Math.PI / 2;
    windRing.position.y = 0.7;
    specialProp.add(windRing);
    specialProp.visible = false;
    disposables.push(bowArcGeo, stringGeo, arrowGeo, windGeo, windMat);
  } else if (heroClass === 'cantor') {
    // Right hand: Choir Chime Crosier Staff
    const staffGeo = new THREE.CylinderGeometry(0.032, 0.028, 1.65, 8);
    const staff = new THREE.Mesh(staffGeo, trimGoldMat);
    staff.position.set(0, -0.1, 0.26);
    staff.rotation.x = 0.18;

    const chimeRingGeo = new THREE.TorusGeometry(0.22, 0.03, 8, 20);
    const chimeRing = new THREE.Mesh(chimeRingGeo, trimGoldMat);
    chimeRing.position.set(0, 0.72, 0.4);

    const gemGeo = new THREE.OctahedronGeometry(0.11, 0);
    const gem = new THREE.Mesh(gemGeo, accentGlowMat);
    gem.position.set(0, 0.72, 0.4);
    armRight.add(staff, chimeRing, gem);

    // Left hand: Swinging Golden Censer Thurible
    const censerGeo = new THREE.OctahedronGeometry(0.13, 1);
    const censer = new THREE.Mesh(censerGeo, accentGlowMat);
    censer.position.set(0, -0.52, 0.22);
    armLeft.add(censer);
    disposables.push(staffGeo, chimeRingGeo, gemGeo, censerGeo);
  } else {
    // Arcanist: Twin Shoulder Astrolabes + 3 Orbiting Crystalline Star Prisms!
    const astroGeo = new THREE.TorusGeometry(0.28, 0.022, 6, 20);
    const astroA = new THREE.Mesh(astroGeo, trimGoldMat);
    astroA.rotation.x = Math.PI / 3;
    astroA.position.set(0, 0.95, -0.1);
    torso.add(astroA);

    const prismGeo = new THREE.OctahedronGeometry(0.14, 0);
    for (let i = 0; i < 3; i++) {
      const pGroup = new THREE.Group();
      const core = new THREE.Mesh(prismGeo, accentGlowMat);
      core.scale.set(0.75, 1.45, 0.75);
      const cage = new THREE.Mesh(astroGeo, trimGoldMat);
      cage.scale.setScalar(0.62);
      pGroup.add(core, cage);
      specialProp.add(pGroup);
    }
    specialProp.position.y = 1.18;
    specialProp.visible = true;
    disposables.push(astroGeo, prismGeo);
  }

  return {
    uid,
    heroClass,
    isEcho,
    root,
    pelvis,
    torso,
    head,
    capePivot,
    armLeft,
    armRight,
    legLeft,
    legRight,
    groundRing,
    echoClockRing,
    liveCrown,
    specialProp,
    nockedArrow,
    primaryArmorMat,
    accentGlowMat,
    ringMat,
    disposables,
  };
}

export function updateHeroRig3D(
  rig: HeroRig3D,
  hero: HeroActor,
  wx: number,
  wz: number,
  elapsedSec: number,
): void {
  rig.root.position.set(wx, 0, wz);

  // Facing direction: aim vector `(hero.aimX, hero.aimY)` mapped to `(dx, dz)`
  const targetYaw = Math.atan2(hero.aimX, hero.aimY);
  let dyaw = targetYaw - rig.root.rotation.y;
  while (dyaw > Math.PI) dyaw -= Math.PI * 2;
  while (dyaw < -Math.PI) dyaw += Math.PI * 2;
  rig.root.rotation.y += dyaw * 0.28;

  // Hit-flash emissive spike
  if (hero.hitFlashTimer > 0) {
    rig.primaryArmorMat.emissive.setHex(0xffffff);
    rig.primaryArmorMat.emissiveIntensity = 1.25;
  } else if (rig.isEcho) {
    rig.primaryArmorMat.emissive.set(HERO_DEFS[rig.heroClass].color);
    rig.primaryArmorMat.emissiveIntensity = 0.38;
  } else {
    rig.primaryArmorMat.emissive.setHex(0x000000);
    rig.primaryArmorMat.emissiveIntensity = 0;
  }

  if (rig.echoClockRing) {
    rig.echoClockRing.rotation.z = -elapsedSec * 1.4;
  }
  if (rig.liveCrown) {
    rig.liveCrown.position.y = 2.26 + Math.sin(elapsedSec * 4.2) * 0.08;
    rig.liveCrown.rotation.y = elapsedSec * 2.2;
  }

  // Downed spirit state: heroic kneel waiting for Cantor Causal Revival!
  if (hero.downed) {
    rig.pelvis.position.y = 0.4;
    rig.torso.rotation.set(0.52, 0, 0);
    rig.armLeft.rotation.set(0.35, 0, 0.2);
    rig.armRight.rotation.set(0.35, 0, -0.2);
    rig.legLeft.rotation.set(-0.85, 0, 0);
    rig.legRight.rotation.set(0.45, 0, 0);
    rig.ringMat.color.setHex(0xef4444);
    rig.ringMat.opacity = 0.45 + 0.35 * Math.sin(elapsedSec * 7);
    if (rig.heroClass !== 'arcanist') rig.specialProp.visible = false;
    return;
  }

  rig.ringMat.color.set(rig.isEcho ? 0xfbbf24 : HERO_DEFS[rig.heroClass].color);
  rig.ringMat.opacity = rig.isEcho ? 0.5 : 0.88;

  // Locomotion stride & lean synced to actual distance traveled (`hero.gaitPhase`)
  const speed = Math.hypot(hero.vx, hero.vy);
  const moveNorm = Math.min(1, speed / 240);
  const stride = Math.sin(hero.gaitPhase * 2) * 0.58 * moveNorm;
  const bob = Math.abs(Math.cos(hero.gaitPhase * 2)) * 0.08 * moveNorm + Math.sin(elapsedSec * 2.6) * 0.02;

  rig.pelvis.position.y = 0.68 + bob;
  rig.legLeft.rotation.set(stride, 0, 0);
  rig.legRight.rotation.set(-stride, 0, 0);

  // Forward lean & cape billow
  const forwardLean = moveNorm * 0.16;
  rig.capePivot.rotation.x = 0.16 + moveNorm * 0.56 + Math.sin(elapsedSec * 6 + hero.slotIndex) * 0.07;

  // Reset base upper-body pose before layering 3-phase Attack & Cast curves
  let torsoTwistY = 0;
  let torsoPitchX = forwardLean;
  let armLX = -stride * 0.65;
  let armLZ = 0.12;
  let armRX = stride * 0.65;
  let armRZ = -0.12;
  let armRY = 0;

  // Class-specific 3-phase Attack Kinematics (`Anticipation -> Active Strike -> Recovery`)
  if (rig.heroClass === 'bastion') {
    const shieldUp = hero.skillActiveTimer > 0;
    rig.specialProp.visible = shieldUp;

    if (shieldUp) {
      // Braced behind Tower Pavise + 3D Golden Forcefield
      armLX = -0.55;
      armLZ = -0.28;
      torsoPitchX = 0.12;
    }

    if (hero.attackAnimTimer > 0) {
      const p = 1 - hero.attackAnimTimer / 0.42; // 0 -> 1
      if (p < 0.28) {
        // Phase 1: Windup — wind Warhammer high back over right shoulder
        const w = p / 0.28;
        torsoTwistY = -0.55 * w;
        armRX = -2.15 * w;
        armRZ = -0.45 * w;
      } else if (p < 0.62) {
        // Phase 2: Explosive Cleave Strike!
        const s = (p - 0.28) / 0.34;
        const ease = 1 - Math.pow(1 - s, 3);
        torsoTwistY = -0.55 + 1.25 * ease;
        torsoPitchX += 0.22 * Math.sin(s * Math.PI);
        armRX = -2.15 + 3.05 * ease;
        armRZ = -0.45 + 0.85 * ease;
        armRY = 0.5 * ease;
      } else {
        // Phase 3: Weighted Follow-Through Recovery
        const r = 1 - (p - 0.62) / 0.38;
        torsoTwistY = 0.7 * r;
        armRX = 0.9 * r;
        armRZ = 0.4 * r;
      }
    }
  } else if (rig.heroClass === 'marksman') {
    // Archer side-stance: Left arm holds Recurve Greatbow forward
    torsoTwistY = -0.38;
    armLX = -1.32;
    armLZ = 0.22;

    rig.specialProp.visible = hero.dashTimer > 0;
    if (hero.dashTimer > 0) {
      torsoPitchX = 0.55;
      rig.specialProp.rotation.z = elapsedSec * 12;
    }

    if (hero.attackAnimTimer > 0) {
      const p = 1 - hero.attackAnimTimer / 0.27;
      if (p < 0.58) {
        // Draw glowing cyan arrow back to cheek
        const draw = p / 0.58;
        armRX = -1.38;
        armRY = -0.25 * draw;
        if (rig.nockedArrow) {
          rig.nockedArrow.visible = true;
          rig.nockedArrow.position.z = 0.42 - draw * 0.32;
        }
      } else {
        // Release snap & bow recoil!
        const rec = 1 - (p - 0.58) / 0.42;
        armRX = -1.38 - 0.28 * rec;
        armLX = -1.32 - 0.14 * rec;
        if (rig.nockedArrow) rig.nockedArrow.visible = false;
      }
    } else {
      armRX = -1.15;
      if (rig.nockedArrow) {
        rig.nockedArrow.visible = true;
        rig.nockedArrow.position.z = 0.38;
      }
    }
  } else if (rig.heroClass === 'cantor') {
    if (hero.castAnimTimer > 0) {
      const c = Math.sin((hero.castAnimTimer / 0.54) * Math.PI);
      armRX = -2.2 * c;
      armLX = -1.9 * c;
      rig.pelvis.position.y += c * 0.28;
    } else if (hero.attackAnimTimer > 0) {
      const p = Math.sin((1 - hero.attackAnimTimer / 0.36) * Math.PI);
      armRX = -1.45 * p;
      torsoTwistY = 0.35 * p;
    }
  } else {
    // Arcanist: 3 Orbiting Crystalline Prisms flare outward on attack & cast!
    const flare =
      hero.castAnimTimer > 0
        ? 0.55 * Math.sin((hero.castAnimTimer / 0.54) * Math.PI)
        : hero.attackAnimTimer > 0
          ? 0.34 * Math.sin((1 - hero.attackAnimTimer / 0.36) * Math.PI)
          : 0;

    const orbitRad = 0.62 + flare;
    const spinSpeed = hero.castAnimTimer > 0 ? 6.5 : 2.4;
    rig.specialProp.children.forEach((prism, idx) => {
      const a = elapsedSec * spinSpeed + (idx * Math.PI * 2) / 3;
      prism.position.set(
        Math.cos(a) * orbitRad,
        Math.sin(elapsedSec * 3.2 + idx) * 0.14,
        Math.sin(a) * orbitRad + (flare > 0.1 ? 0.28 : 0),
      );
      prism.rotation.set(elapsedSec * 2.1, a, elapsedSec * 1.4);
    });

    if (hero.attackAnimTimer > 0 || hero.castAnimTimer > 0) {
      armRX = -1.45;
      armLX = -1.15;
    }
  }

  rig.torso.rotation.set(torsoPitchX, torsoTwistY, 0);
  rig.armLeft.rotation.set(armLX, 0, armLZ);
  rig.armRight.rotation.set(armRX, armRY, armRZ);
}

export function createBossRig3D(
  archetype: BossArchetypeId,
  enableShadows: boolean,
): BossRig3D {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();

  // Giant Contact Shadow Disc
  const shadowGeo = new THREE.PlaneGeometry(4.2, 4.2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.7,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.016;
  root.add(shadow);
  disposables.push(shadowGeo, shadowMat);

  const palette =
    archetype === 'warden'
      ? { armor: 0x2b3b59, trim: 0xfbbf24, core: 0xf59e0b }
      : archetype === 'siren'
        ? { armor: 0x243b7a, trim: 0xe2e8f0, core: 0x38bdf8 }
        : { armor: 0x3b183a, trim: 0xfbbf24, core: 0xf43f5e };

  const armorMat = new THREE.MeshStandardMaterial({
    color: palette.armor,
    roughness: 0.34,
    metalness: 0.68,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: palette.trim,
    emissive: palette.trim,
    emissiveIntensity: 0.22,
    roughness: 0.2,
    metalness: 0.9,
  });
  const clothMat = new THREE.MeshStandardMaterial({
    color: archetype === 'siren' ? 0x172554 : 0x5c1118,
    roughness: 0.76,
    metalness: 0.14,
    side: THREE.DoubleSide,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: palette.core,
    emissive: palette.core,
    emissiveIntensity: 1.65,
    roughness: 0.14,
    metalness: 0.25,
  });
  disposables.push(armorMat, trimMat, clothMat, coreMat);

  const pelvis = new THREE.Group();
  pelvis.position.set(0, archetype === 'warden' ? 1.35 : 1.65, 0);
  root.add(pelvis);

  const torso = new THREE.Group();
  pelvis.add(torso);

  const head = new THREE.Group();
  const armLeft = new THREE.Group();
  const armRight = new THREE.Group();
  const wingLeft = new THREE.Group();
  const wingRight = new THREE.Group();
  const wingBladesLeft: THREE.Object3D[] = [];
  const wingBladesRight: THREE.Object3D[] = [];

  torso.add(head, armLeft, armRight, wingLeft, wingRight);

  // Chest Core Singularity Heart + Gilded Horological Bezel
  const coreGeo = new THREE.OctahedronGeometry(0.26, 0);
  const chestCore = new THREE.Mesh(coreGeo, coreMat);
  chestCore.position.set(0, 0.58, 0.48);
  const coreBezelGeo = new THREE.TorusGeometry(0.34, 0.045, 8, 24);
  const coreBezel = new THREE.Mesh(coreBezelGeo, trimMat);
  coreBezel.position.set(0, 0.58, 0.45);
  torso.add(chestCore, coreBezel);
  disposables.push(coreGeo, coreBezelGeo);

  // Twin Interlocking Horological Halos behind Boss
  const haloOuterGeo = new THREE.TorusGeometry(1.48, 0.055, 10, 48);
  const haloInnerGeo = new THREE.TorusGeometry(1.06, 0.04, 8, 36);
  const haloOuter = new THREE.Mesh(haloOuterGeo, trimMat);
  haloOuter.position.set(0, 1.15, -0.48);
  const haloInner = new THREE.Mesh(haloInnerGeo, coreMat);
  haloInner.position.set(0, 1.15, -0.45);
  torso.add(haloOuter, haloInner);
  disposables.push(haloOuterGeo, haloInnerGeo);

  if (archetype === 'warden') {
    // 1. WARDEN: Towering Clockwork Cathedral Inquisitor (3.7m tall)
    const lowerSkirtPts = [
      new THREE.Vector2(0.88, -1.32),
      new THREE.Vector2(0.72, -0.55),
      new THREE.Vector2(0.58, 0.08),
    ];
    const skirtGeo = new THREE.LatheGeometry(lowerSkirtPts, 10);
    const skirt = new THREE.Mesh(skirtGeo, clothMat);
    skirt.castShadow = enableShadows;
    const beltRingGeo = new THREE.TorusGeometry(0.62, 0.06, 8, 24);
    const beltRing = new THREE.Mesh(beltRingGeo, trimMat);
    beltRing.rotation.x = Math.PI / 2;
    beltRing.position.y = 0.05;
    pelvis.add(skirt, beltRing);

    const chestGeo = new THREE.CylinderGeometry(0.78, 0.56, 1.25, 8);
    const chest = new THREE.Mesh(chestGeo, armorMat);
    chest.position.y = 0.58;
    chest.scale.set(1.18, 1, 0.82);
    chest.castShadow = enableShadows;

    const chestRibGeo = new THREE.BoxGeometry(0.14, 1.16, 0.72);
    const chestRib = new THREE.Mesh(chestRibGeo, trimMat);
    chestRib.position.set(0, 0.58, 0.04);
    torso.add(chest, chestRib);

    // Cathedral Shoulder Bastions
    const pauldronGeo = new THREE.ConeGeometry(0.52, 0.82, 6);
    armLeft.position.set(0.95, 1.05, 0);
    armRight.position.set(-0.95, 1.05, 0);

    for (const [arm, side] of [
      [armLeft, 1],
      [armRight, -1],
    ] as const) {
      const p = new THREE.Mesh(pauldronGeo, trimMat);
      p.rotation.z = -side * 0.45;
      p.position.y = 0.14;
      const gaunt = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 1.05, 8), armorMat);
      gaunt.position.y = -0.48;
      arm.add(p, gaunt);
      disposables.push(gaunt.geometry);
    }

    // Crowned Inquisitor Greathelm
    head.position.set(0, 1.42, 0.06);
    const helmGeo = new THREE.CylinderGeometry(0.32, 0.38, 0.66, 8);
    const helm = new THREE.Mesh(helmGeo, armorMat);
    const visorGeo = new THREE.BoxGeometry(0.46, 0.1, 0.34);
    const visor = new THREE.Mesh(visorGeo, coreMat);
    visor.position.set(0, 0.04, 0.24);
    const spireGeo = new THREE.ConeGeometry(0.14, 0.58, 4);
    const spire = new THREE.Mesh(spireGeo, trimMat);
    spire.position.y = 0.6;
    head.add(helm, visor, spire);

    // Right Arm Weapon: 3.9m Great Pendulum Halberd!
    const shaftGeo = new THREE.CylinderGeometry(0.065, 0.065, 3.85, 8);
    const shaft = new THREE.Mesh(shaftGeo, trimMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(0, -0.88, 1.15);

    const axeBladeGeo = new THREE.TorusGeometry(0.68, 0.11, 6, 18, Math.PI * 1.1);
    const axeBlade = new THREE.Mesh(axeBladeGeo, coreMat);
    axeBlade.rotation.y = Math.PI / 2;
    axeBlade.position.set(0, -0.88, 2.65);

    const spearTipGeo = new THREE.ConeGeometry(0.16, 0.7, 6);
    const spearTip = new THREE.Mesh(spearTipGeo, trimMat);
    spearTip.rotation.x = Math.PI / 2;
    spearTip.position.set(0, -0.88, 3.22);
    armRight.add(shaft, axeBlade, spearTip);

    // Left Arm: Heavy Cathedral Bell Buckler + Gilded Cross Filigree!
    const shieldGroup = new THREE.Group();
    shieldGroup.position.set(0.18, -0.68, 0.48);
    shieldGroup.rotation.y = 0.32;
    const shieldGeo = new THREE.ExtrudeGeometry(makeShieldShape(1.15, 1.65), {
      depth: 0.12,
      bevelEnabled: true,
      bevelSize: 0.04,
      bevelThickness: 0.04,
      bevelSegments: 2,
    });
    const shield = new THREE.Mesh(shieldGeo, armorMat);
    const shieldCrossV = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.28, 0.18), trimMat);
    shieldCrossV.position.z = 0.06;
    const shieldCrossH = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.13, 0.18), trimMat);
    shieldCrossH.position.set(0, 0.16, 0.06);
    const shieldGem = new THREE.Mesh(coreGeo, coreMat);
    shieldGem.scale.setScalar(0.68);
    shieldGem.position.set(0, 0.16, 0.18);
    shieldGroup.add(shield, shieldCrossV, shieldCrossH, shieldGem);
    armLeft.add(shieldGroup);

    disposables.push(
      skirtGeo,
      beltRingGeo,
      chestGeo,
      chestRibGeo,
      pauldronGeo,
      helmGeo,
      visorGeo,
      spireGeo,
      shaftGeo,
      axeBladeGeo,
      spearTipGeo,
      shieldGeo,
      shieldCrossV.geometry,
      shieldCrossH.geometry,
    );
  } else if (archetype === 'siren') {
    // 2. SIREN: Porcelain & Sapphire Valkyrie Diva with 6 Articulated Harp-Blade Wings!
    const gownPts = [
      new THREE.Vector2(1.05, -1.55),
      new THREE.Vector2(0.62, -0.75),
      new THREE.Vector2(0.38, 0.05),
      new THREE.Vector2(0.46, 0.65),
      new THREE.Vector2(0.28, 1.05),
    ];
    const gownGeo = new THREE.LatheGeometry(gownPts, 18);
    const gown = new THREE.Mesh(gownGeo, armorMat);
    gown.castShadow = enableShadows;
    torso.add(gown);

    head.position.set(0, 1.32, 0.04);
    const faceGeo = new THREE.SphereGeometry(0.28, 14, 12);
    const face = new THREE.Mesh(faceGeo, trimMat);
    const crownCrescentGeo = new THREE.TorusGeometry(0.42, 0.045, 8, 24, Math.PI * 1.3);
    const crownCrescent = new THREE.Mesh(crownCrescentGeo, coreMat);
    crownCrescent.rotation.z = -Math.PI * 0.15;
    crownCrescent.position.set(0, 0.25, 0);
    head.add(face, crownCrescent);

    armLeft.position.set(0.55, 0.85, 0.1);
    armRight.position.set(-0.55, 0.85, 0.1);
    const sleeveGeo = new THREE.ConeGeometry(0.22, 0.95, 10);
    const armLMesh = new THREE.Mesh(sleeveGeo, trimMat);
    armLMesh.position.y = -0.4;
    const armRMesh = new THREE.Mesh(sleeveGeo, trimMat);
    armRMesh.position.y = -0.4;
    armLeft.add(armLMesh);
    armRight.add(armRMesh);

    // Floating Twin-Moon Lyre held in front
    const lyreGeo = new THREE.TorusGeometry(0.58, 0.055, 8, 28, Math.PI * 1.45);
    const lyre = new THREE.Mesh(lyreGeo, trimMat);
    lyre.position.set(0, 0.42, 0.86);
    lyre.rotation.z = Math.PI * 0.28;
    torso.add(lyre);

    // 6 Articulated Golden Harp-Blade Feathers (3 per wing)
    wingLeft.position.set(0.35, 0.88, -0.28);
    wingRight.position.set(-0.35, 0.88, -0.28);
    const featherGeo = new THREE.BoxGeometry(0.16, 1.95, 0.06);
    for (let i = 0; i < 3; i++) {
      const pivotL = new THREE.Group();
      const meshL = new THREE.Mesh(featherGeo, i === 1 ? coreMat : trimMat);
      meshL.position.set(0.55 + i * 0.34, 0.45 - i * 0.18, 0);
      meshL.rotation.z = -0.58 - i * 0.24;
      pivotL.add(meshL);
      wingLeft.add(pivotL);
      wingBladesLeft.push(pivotL);

      const pivotR = new THREE.Group();
      const meshR = new THREE.Mesh(featherGeo, i === 1 ? coreMat : trimMat);
      meshR.position.set(-(0.55 + i * 0.34), 0.45 - i * 0.18, 0);
      meshR.rotation.z = 0.58 + i * 0.24;
      pivotR.add(meshR);
      wingRight.add(pivotR);
      wingBladesRight.push(pivotR);
    }

    disposables.push(gownGeo, faceGeo, crownCrescentGeo, sleeveGeo, lyreGeo, featherGeo);
  } else {
    // 3. ARCHON: Supreme Seraphic Pipe-Organ Emperor (4.4m tall, 10 Organ-Cannon Wings!)
    const reliquaryPts = [
      new THREE.Vector2(0.32, -1.45),
      new THREE.Vector2(0.92, -0.65),
      new THREE.Vector2(0.68, 0.15),
      new THREE.Vector2(0.88, 0.88),
      new THREE.Vector2(0.45, 1.32),
    ];
    const reliquaryGeo = new THREE.LatheGeometry(reliquaryPts, 8);
    const reliquary = new THREE.Mesh(reliquaryGeo, armorMat);
    reliquary.castShadow = enableShadows;
    torso.add(reliquary);

    head.position.set(0, 1.62, 0);
    const seraphHelmGeo = new THREE.OctahedronGeometry(0.38, 0);
    const seraphHelm = new THREE.Mesh(seraphHelmGeo, trimMat);
    seraphHelm.scale.set(0.85, 1.45, 0.85);
    const crownRingGeo = new THREE.TorusGeometry(0.62, 0.045, 8, 24);
    const crownRing = new THREE.Mesh(crownRingGeo, coreMat);
    crownRing.rotation.x = Math.PI / 3;
    head.add(seraphHelm, crownRing);

    armLeft.position.set(0.98, 0.95, 0.15);
    armRight.position.set(-0.98, 0.95, 0.15);
    const scepterGeo = new THREE.CylinderGeometry(0.08, 0.16, 1.55, 8);
    for (const arm of [armLeft, armRight]) {
      const gauntlet = new THREE.Mesh(scepterGeo, trimMat);
      gauntlet.position.y = -0.55;
      arm.add(gauntlet);
    }

    // Twin 5-Pipe Gilded Organ-Cannon Wings!
    wingLeft.position.set(0.52, 1.05, -0.35);
    wingRight.position.set(-0.52, 1.05, -0.35);
    const pipeCannonGeo = new THREE.CylinderGeometry(0.11, 0.13, 2.35, 10);
    for (let i = 0; i < 5; i++) {
      const pL = new THREE.Mesh(pipeCannonGeo, i % 2 === 0 ? trimMat : coreMat);
      pL.position.set(0.48 + i * 0.28, 0.55 - i * 0.14, -i * 0.05);
      pL.rotation.z = -0.32 - i * 0.12;
      wingLeft.add(pL);
      wingBladesLeft.push(pL);

      const pR = new THREE.Mesh(pipeCannonGeo, i % 2 === 0 ? trimMat : coreMat);
      pR.position.set(-(0.48 + i * 0.28), 0.55 - i * 0.14, -i * 0.05);
      pR.rotation.z = 0.32 + i * 0.12;
      wingRight.add(pR);
      wingBladesRight.push(pR);
    }

    disposables.push(reliquaryGeo, seraphHelmGeo, crownRingGeo, scepterGeo, pipeCannonGeo);
  }

  // Orbiting Golden Stagger Shards shown when Boss Armor is Broken!
  const staggerChains = new THREE.Group();
  const shardGeo = new THREE.OctahedronGeometry(0.22, 0);
  const shardMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  for (let i = 0; i < 4; i++) {
    const sh = new THREE.Mesh(shardGeo, shardMat);
    const a = (i * Math.PI) / 2;
    sh.position.set(Math.cos(a) * 1.45, 2.2, Math.sin(a) * 1.45);
    staggerChains.add(sh);
  }
  staggerChains.visible = false;
  root.add(staggerChains);
  disposables.push(shardGeo, shardMat);

  return {
    archetype,
    root,
    pelvis,
    torso,
    head,
    armLeft,
    armRight,
    wingLeft,
    wingRight,
    wingBladesLeft,
    wingBladesRight,
    haloOuter,
    haloInner,
    chestCore,
    staggerChains,
    armorMat,
    trimMat,
    coreMat,
    disposables,
  };
}

export function updateBossRig3D(
  rig: BossRig3D,
  boss: BossState,
  wx: number,
  wz: number,
  elapsedSec: number,
  isShowcase: boolean,
): void {
  rig.root.position.set(wx, 0, wz);

  // Convert sim facingAngle (0 = +X, PI/2 = +Z) to Three.js Yaw (0 = +Z, PI/2 = +X)
  const targetYaw = isShowcase ? Math.sin(elapsedSec * 0.45) * 0.28 : Math.PI / 2 - boss.facingAngle;
  let dyaw = targetYaw - rig.root.rotation.y;
  while (dyaw > Math.PI) dyaw -= Math.PI * 2;
  while (dyaw < -Math.PI) dyaw += Math.PI * 2;
  rig.root.rotation.y += dyaw * 0.22;

  // Hit-flash emissive feedback
  if (boss.hitFlashTimer > 0) {
    rig.armorMat.emissive.setHex(0xffffff);
    rig.armorMat.emissiveIntensity = 1.1;
  } else {
    rig.armorMat.emissive.setHex(0x000000);
    rig.armorMat.emissiveIntensity = 0;
  }

  // Phase 2 Overdrive Aura
  const phaseMult = boss.phase === 2 ? 1.85 : 1.0;
  rig.haloOuter.rotation.z = elapsedSec * 0.55 * phaseMult;
  rig.haloInner.rotation.z = -elapsedSec * 0.95 * phaseMult;
  rig.haloInner.rotation.x = Math.sin(elapsedSec * 1.2) * 0.28;
  rig.chestCore.rotation.y = elapsedSec * 2.4 * phaseMult;
  rig.chestCore.scale.setScalar(1 + Math.sin(elapsedSec * 6) * 0.12);

  // Armor-Broken Stagger Pose!
  if (!isShowcase && boss.armorBrokenTimer > 0) {
    rig.staggerChains.visible = true;
    rig.staggerChains.rotation.y = elapsedSec * 3.4;
    const basePelvisY = rig.archetype === 'warden' ? 0.92 : 1.12;
    rig.pelvis.position.y = basePelvisY + Math.sin(elapsedSec * 12) * 0.03;
    rig.torso.rotation.set(0.48, 0, Math.sin(elapsedSec * 9) * 0.06);
    rig.armRight.rotation.set(0.65, 0, -0.3);
    rig.armLeft.rotation.set(0.55, 0, 0.3);
    rig.wingLeft.rotation.set(0.3, -0.25, -0.35);
    rig.wingRight.rotation.set(0.3, 0.25, 0.35);
    return;
  }
  rig.staggerChains.visible = false;

  // Hover / Heavy Breathing Base Motion
  const baseY = rig.archetype === 'warden' ? 1.35 : 1.72;
  const hoverAmp = rig.archetype === 'warden' ? 0.06 : 0.18;
  rig.pelvis.position.y = baseY + Math.sin(elapsedSec * 2.2) * hoverAmp;

  let torsoPitch = 0;
  let torsoYaw = 0;
  let armRX = -0.25 + Math.sin(elapsedSec * 2.2) * 0.08;
  let armRZ = -0.18;
  let armLX = -0.22 - Math.sin(elapsedSec * 2.2) * 0.08;
  let armLZ = 0.18;

  // 3-Phase Boss Melee Windup -> Violent Halberd/Wing Slam -> Recovery!
  if (!isShowcase && boss.meleeWindupTimer > 0) {
    // Anticipation: Raise 3.9m Pendulum Halberd high overhead with ominous tremor!
    const tremor = Math.sin(elapsedSec * 38) * 0.05;
    torsoPitch = -0.26;
    torsoYaw = -0.52;
    armRX = -2.35 + tremor;
    armRZ = -0.48;
    armLX = -0.65;
  } else if (!isShowcase && boss.meleeSlashTimer > 0) {
    const p = 1 - boss.meleeSlashTimer / 0.44;
    if (p < 0.35) {
      // Violent downward/horizontal cleave!
      const s = p / 0.35;
      torsoPitch = -0.26 + 0.68 * s;
      torsoYaw = -0.52 + 1.35 * s;
      armRX = -2.35 + 3.25 * s;
      armRZ = -0.48 + 0.9 * s;
    } else {
      // Heavy follow-through recovery
      const r = 1 - (p - 0.35) / 0.65;
      torsoPitch = 0.42 * r;
      torsoYaw = 0.83 * r;
      armRX = 0.9 * r - 0.25 * (1 - r);
      armRZ = 0.42 * r - 0.18 * (1 - r);
    }
  } else if (!isShowcase && (boss.castAnimTimer > 0 || boss.beam.active)) {
    // Grand Symphonic Cast / Laser Channelling Pose!
    const c = boss.beam.active ? 1 : Math.sin((boss.castAnimTimer / 0.65) * Math.PI);
    armRX = -1.55 * c;
    armLX = -1.55 * c;
    armRZ = -0.55 * c;
    armLZ = 0.55 * c;
    torsoPitch = -0.14 * c;
  }

  rig.torso.rotation.set(torsoPitch, torsoYaw, 0);
  rig.armRight.rotation.set(armRX, 0, armRZ);
  rig.armLeft.rotation.set(armLX, 0, armLZ);

  // Wing articulation (Siren Harp-Blades & Archon 10-Pipe Organ Wings)
  const wingSpread =
    (boss.phase === 2 ? 0.35 : 0) +
    (boss.castAnimTimer > 0 || boss.beam.active ? 0.32 : 0) +
    Math.sin(elapsedSec * 2.5) * 0.12;
  rig.wingLeft.rotation.set(0, -wingSpread * 0.6, wingSpread * 0.45);
  rig.wingRight.rotation.set(0, wingSpread * 0.6, -wingSpread * 0.45);

  for (let i = 0; i < rig.wingBladesLeft.length; i++) {
    const ripple = Math.sin(elapsedSec * 4.5 + i * 0.7) * 0.08;
    rig.wingBladesLeft[i].rotation.x = ripple;
    rig.wingBladesRight[i].rotation.x = -ripple;
  }
}

export function createMinionRig3D(
  id: number,
  kind: MinionKind,
): MinionRig3D {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const shadowGeo = new THREE.PlaneGeometry(1.1, 1.1);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.45,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  root.add(shadow);
  disposables.push(shadowGeo, shadowMat);

  const mainMat = new THREE.MeshStandardMaterial({
    color: kind === 'bulwark' ? 0x1e1b4b : kind === 'orbiter' ? 0xb45309 : 0x31102f,
    roughness: 0.3,
    metalness: 0.78,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: kind === 'bulwark' ? 0xa855f7 : kind === 'orbiter' ? 0x38bdf8 : 0xfb7185,
    emissiveIntensity: 1.4,
    roughness: 0.2,
    metalness: 0.3,
  });
  disposables.push(mainMat, glowMat);

  let wingLeft: THREE.Object3D | null = null;
  let wingRight: THREE.Object3D | null = null;
  let orbitRing: THREE.Object3D | null = null;

  if (kind === 'swarmer') {
    // Winged Sonic Gargoyle Hound
    body.position.y = 0.62;
    const hullGeo = new THREE.ConeGeometry(0.28, 0.78, 6);
    const hull = new THREE.Mesh(hullGeo, mainMat);
    hull.rotation.x = Math.PI / 2;
    const eyeGeo = new THREE.OctahedronGeometry(0.12, 0);
    const eye = new THREE.Mesh(eyeGeo, glowMat);
    eye.position.set(0, 0.05, 0.28);

    const wingGeo = new THREE.BoxGeometry(0.52, 0.04, 0.24);
    wingLeft = new THREE.Mesh(wingGeo, glowMat);
    wingLeft.position.set(0.28, 0.1, -0.05);
    wingRight = new THREE.Mesh(wingGeo, glowMat);
    wingRight.position.set(-0.28, 0.1, -0.05);

    body.add(hull, eye, wingLeft, wingRight);
    disposables.push(hullGeo, eyeGeo, wingGeo);
  } else if (kind === 'orbiter') {
    // Levitating Brass Cathedral Bell Turret
    body.position.y = 0.85;
    const bellPts = [
      new THREE.Vector2(0.36, -0.32),
      new THREE.Vector2(0.24, 0.05),
      new THREE.Vector2(0.18, 0.32),
      new THREE.Vector2(0.04, 0.42),
    ];
    const bellGeo = new THREE.LatheGeometry(bellPts, 12);
    const bell = new THREE.Mesh(bellGeo, mainMat);
    const clapperGeo = new THREE.SphereGeometry(0.12, 8, 8);
    const clapper = new THREE.Mesh(clapperGeo, glowMat);
    clapper.position.y = -0.28;

    const ringGeo = new THREE.TorusGeometry(0.48, 0.03, 6, 20);
    orbitRing = new THREE.Mesh(ringGeo, glowMat);
    orbitRing.rotation.x = Math.PI / 2;
    body.add(bell, clapper, orbitRing);
    disposables.push(bellGeo, clapperGeo, ringGeo);
  } else {
    // Bulwark: Faceted Resonance Obelisk inside Spinning Brass Cage
    body.position.y = 0.95;
    const obeliskGeo = new THREE.OctahedronGeometry(0.42, 0);
    const obelisk = new THREE.Mesh(obeliskGeo, mainMat);
    obelisk.scale.set(0.75, 1.85, 0.75);

    const cageGeo = new THREE.TorusGeometry(0.56, 0.035, 6, 6);
    orbitRing = new THREE.Mesh(cageGeo, glowMat);
    body.add(obelisk, orbitRing);
    disposables.push(obeliskGeo, cageGeo);
  }

  return {
    id,
    kind,
    root,
    body,
    wingLeft,
    wingRight,
    orbitRing,
    mainMat,
    glowMat,
    disposables,
  };
}

export function updateMinionRig3D(
  rig: MinionRig3D,
  minion: MinionActor,
  wx: number,
  wz: number,
  elapsedSec: number,
): void {
  rig.root.position.set(wx, 0, wz);

  if (minion.koTimer > 0) {
    // Smooth KO topple & shrink dissolve!
    const s = Math.max(0.05, minion.koTimer / 0.32);
    rig.root.scale.setScalar(s);
    rig.body.rotation.x += 0.25;
    rig.body.rotation.z += 0.2;
    return;
  }
  rig.root.scale.setScalar(1);

  if (minion.hitFlashTimer > 0) {
    rig.mainMat.emissive.setHex(0xffffff);
    rig.mainMat.emissiveIntensity = 1.1;
  } else {
    rig.mainMat.emissive.setHex(0x000000);
    rig.mainMat.emissiveIntensity = 0;
  }

  if (rig.kind === 'swarmer') {
    const yaw = Math.atan2(minion.vx, minion.vy);
    rig.root.rotation.y = yaw;
    const flap = Math.sin(elapsedSec * 18 + minion.id) * 0.55;
    if (rig.wingLeft) rig.wingLeft.rotation.z = flap;
    if (rig.wingRight) rig.wingRight.rotation.z = -flap;
    rig.body.position.y = 0.62 + Math.sin(elapsedSec * 9 + minion.id) * 0.08;
    rig.body.rotation.x = minion.windupTimer > 0 ? -0.45 : 0.12;
  } else if (rig.kind === 'orbiter') {
    rig.body.position.y = 0.88 + Math.sin(elapsedSec * 4 + minion.id) * 0.12;
    if (rig.orbitRing) rig.orbitRing.rotation.z = elapsedSec * 2.6;
  } else {
    rig.body.position.y = 0.96 + Math.sin(elapsedSec * 2.8 + minion.id) * 0.1;
    rig.body.rotation.y = elapsedSec * 0.9;
    if (rig.orbitRing) {
      rig.orbitRing.rotation.y = -elapsedSec * 2.2;
      rig.orbitRing.rotation.x = Math.PI / 4;
    }
  }
}

export function disposeRigList(items: ReadonlyArray<{ disposables: Array<{ dispose: () => void }> }>): void {
  for (const item of items) {
    for (const d of item.disposables) {
      d.dispose();
    }
  }
}
