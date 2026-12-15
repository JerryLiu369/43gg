import {
  computeWorld,
  distanceToPolyline,
  segmentIntersection,
  type EnemyKind,
  type GameEvent,
  type GameSnapshot,
  type Vec2,
  type WorldSize,
} from './engine.ts';

const SERIF = '"Noto Serif SC", "Noto Serif CJK SC", "Songti SC", "STSong", serif';
const SANS = '"Noto Sans SC", "Noto Sans CJK SC", system-ui, sans-serif';

interface Palette {
  skyTop: string;
  skyMid: string;
  skyLow: string;
  skyHorizon: string;
  sun: string;
  sunGlow: string;
  sunX: number;
  sunY: number;
  sunRadius: number;
  moon: boolean;
  stars: boolean;
  mountainFar: string;
  mountainMid: string;
  mountainNear: string;
  mist: string;
  cloud: string;
  cloudShade: string;
  roof: string;
  roofEdge: string;
  lantern: string;
  lane: string;
  laneBright: string;
  vignette: string;
}

const PALETTES: Palette[] = [
  {
    skyTop: '#96B9BC',
    skyMid: '#CBD8C6',
    skyLow: '#EFDFBE',
    skyHorizon: '#F7CD92',
    sun: '#FFF4D2',
    sunGlow: 'rgba(255,224,158,0.55)',
    sunX: 0.24,
    sunY: 0.27,
    sunRadius: 42,
    moon: false,
    stars: false,
    mountainFar: '#92ABA9',
    mountainMid: '#6D8D8B',
    mountainNear: '#486667',
    mist: 'rgba(247,240,222,0.55)',
    cloud: '#FFF7E6',
    cloudShade: '#E4D6BC',
    roof: '#2C3238',
    roofEdge: '#4B5259',
    lantern: '#F4A45A',
    lane: '#F8D68E',
    laneBright: '#FFF3D0',
    vignette: 'rgba(52,60,58,0.24)',
  },
  {
    skyTop: '#6B9AB0',
    skyMid: '#C3CBB4',
    skyLow: '#EFC187',
    skyHorizon: '#EE9A62',
    sun: '#FFE3AD',
    sunGlow: 'rgba(255,178,98,0.55)',
    sunX: 0.72,
    sunY: 0.33,
    sunRadius: 50,
    moon: false,
    stars: false,
    mountainFar: '#9D9FB0',
    mountainMid: '#7B7A94',
    mountainNear: '#524F69',
    mist: 'rgba(252,224,192,0.46)',
    cloud: '#FFEBCF',
    cloudShade: '#E2C0A2',
    roof: '#2D2934',
    roofEdge: '#4F4555',
    lantern: '#FFB45E',
    lane: '#F8D68E',
    laneBright: '#FFF1CE',
    vignette: 'rgba(58,44,54,0.25)',
  },
  {
    skyTop: '#3D4C78',
    skyMid: '#8A6D94',
    skyLow: '#D78B7B',
    skyHorizon: '#EFA46A',
    sun: '#FFD2A2',
    sunGlow: 'rgba(255,148,98,0.5)',
    sunX: 0.3,
    sunY: 0.42,
    sunRadius: 56,
    moon: false,
    stars: false,
    mountainFar: '#6A6388',
    mountainMid: '#4F486B',
    mountainNear: '#342F50',
    mist: 'rgba(242,182,152,0.34)',
    cloud: '#EFC3B4',
    cloudShade: '#A47F9B',
    roof: '#1E1B2D',
    roofEdge: '#3A3352',
    lantern: '#FFB65E',
    lane: '#FFE0A8',
    laneBright: '#FFF2D2',
    vignette: 'rgba(28,22,46,0.34)',
  },
  {
    skyTop: '#0A132E',
    skyMid: '#1C2951',
    skyLow: '#3C3C6C',
    skyHorizon: '#6C5376',
    sun: '#FFF4DA',
    sunGlow: 'rgba(204,218,255,0.4)',
    sunX: 0.24,
    sunY: 0.24,
    sunRadius: 58,
    moon: true,
    stars: true,
    mountainFar: '#2A345C',
    mountainMid: '#1F2849',
    mountainNear: '#131A34',
    mist: 'rgba(150,172,224,0.22)',
    cloud: '#5C6896',
    cloudShade: '#39446F',
    roof: '#0D1226',
    roofEdge: '#293256',
    lantern: '#FFC46B',
    lane: '#BFE6FF',
    laneBright: '#EAF7FF',
    vignette: 'rgba(4,8,22,0.46)',
  },
];

const TITLE_PALETTE: Palette = {
  skyTop: '#0D1738',
  skyMid: '#24305E',
  skyLow: '#644A78',
  skyHorizon: '#D88E74',
  sun: '#FFEBC8',
  sunGlow: 'rgba(255,196,132,0.46)',
  sunX: 0.71,
  sunY: 0.27,
  sunRadius: 64,
  moon: true,
  stars: true,
  mountainFar: '#3B3D68',
  mountainMid: '#282B54',
  mountainNear: '#181C3A',
  mist: 'rgba(232,176,158,0.26)',
  cloud: '#7C6C9C',
  cloudShade: '#4A3F6E',
  roof: '#0B0F22',
  roofEdge: '#2E3559',
  lantern: '#FFC063',
  lane: '#FFE0A6',
  laneBright: '#FFF4D8',
  vignette: 'rgba(4,7,20,0.44)',
};

interface EnemyStyle {
  core: string;
  glow: string;
  paper: string;
  dark: string;
  accent: string;
}

const ENEMY_STYLES: Record<EnemyKind, EnemyStyle> = {
  swallow: { core: '#B9F3E8', glow: '#3D9E94', paper: '#DDEBE1', dark: '#1D3B38', accent: '#3E8E86' },
  crow: { core: '#FFB394', glow: '#D64A30', paper: '#342A31', dark: '#1A1015', accent: '#E15637' },
  falcon: { core: '#D6E0FF', glow: '#5C6FBE', paper: '#2E3A60', dark: '#121831', accent: '#93A8EC' },
  centipede: { core: '#FFBEA2', glow: '#B03A36', paper: '#EBD8B6', dark: '#3A1518', accent: '#C63E38' },
  windlord: { core: '#F0E5FF', glow: '#917FE2', paper: '#EDE6F8', dark: '#2B2350', accent: '#8070D8' },
};

const BOSS_PHASE_ACCENTS = ['#8A95E8', '#E8AA54', '#E0607A'];
const BOSS_PHASE_GLOWS = ['#6A76D8', '#D98936', '#C84364'];

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'spark' | 'ember' | 'scrap' | 'petal' | 'dot';
  rot: number;
  spin: number;
  gravity: number;
  drag: number;
}

interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

interface Ring {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  radius: number;
  color: string;
  width: number;
}

interface Banner {
  title: string;
  sub: string;
  life: number;
  maxLife: number;
  color: string;
}

interface CloudSprite {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function catmullRom(points: Vec2[], perSeg = 10): Vec2[] {
  if (points.length < 2) return [...points];
  const out: Vec2[] = [];
  const n = points.length;
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(n - 1, i + 2)];
    for (let s = 0; s < perSeg; s += 1) {
      const t = s / perSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y = 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      out.push({ x, y });
    }
  }
  out.push(points[n - 1]);
  return out;
}

function polylineLengths(points: Vec2[]): { lengths: number[]; total: number } {
  const lengths = [0];
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    lengths.push(total);
  }
  return { lengths, total };
}

function sampleAlong(points: Vec2[], lengths: number[], total: number, t: number): { x: number; y: number; tx: number; ty: number } {
  const target = clamp01(t) * total;
  let idx = 1;
  while (idx < points.length - 1 && lengths[idx] < target) idx += 1;
  const a = points[idx - 1];
  const b = points[idx];
  const segLen = lengths[idx] - lengths[idx - 1] || 1;
  const k = (target - lengths[idx - 1]) / segLen;
  const tx = (b.x - a.x) / segLen;
  const ty = (b.y - a.y) / segLen;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, tx, ty };
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export class SceneRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private cssW = 1;
  private cssH = 1;
  private dpr = 1;
  private backdrop: HTMLCanvasElement | null = null;
  private backdropKey = '';
  private cloudSprites = new Map<string, CloudSprite>();
  private trails = new Map<number, Vec2[]>();
  private lastTrailTime = -1;
  private particles: Particle[] = [];
  private floats: FloatText[] = [];
  private rings: Ring[] = [];
  private banner: Banner | null = null;
  private shake = 0;
  private flash = 0;
  private flashColor = '#FFF4D6';
  private rng = mulberry32(20261215);
  private lastNow = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    this.cssW = Math.max(1, cssW);
    this.cssH = Math.max(1, cssH);
    this.dpr = Math.min(2, Math.max(1, dpr));
    const pw = Math.round(this.cssW * this.dpr);
    const ph = Math.round(this.cssH * this.dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.backdrop = null;
    this.backdropKey = '';
  }

  resetRunFx(clearTrails = true): void {
    this.particles = [];
    this.floats = [];
    this.rings = [];
    this.banner = null;
    this.shake = 0;
    this.flash = 0;
    if (clearTrails) {
      this.trails.clear();
      this.lastTrailTime = -1;
    }
  }

  pushEvents(events: GameEvent[], snapshot: GameSnapshot): void {
    const styleFor = (kind: EnemyKind) => ENEMY_STYLES[kind];
    for (const ev of events) {
      if (ev.type === 'enemy-cut') {
        const st = styleFor(ev.kind);
        const count = ev.kind === 'windlord' ? 70 : 30;
        for (let i = 0; i < count; i += 1) {
          const ang = this.rng() * Math.PI * 2;
          const sp = 60 + this.rng() * (ev.kind === 'windlord' ? 420 : 280);
          this.particles.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(ang) * sp,
            vy: Math.sin(ang) * sp - 40,
            life: 0.7 + this.rng() * 0.9,
            maxLife: 1.6,
            size: 4 + this.rng() * 8,
            color: this.rng() < 0.42 ? st.paper : this.rng() < 0.7 ? st.accent : '#F7E4B2',
            kind: 'scrap',
            rot: this.rng() * Math.PI * 2,
            spin: (this.rng() - 0.5) * 10,
            gravity: 120,
            drag: 1.4,
          });
        }
        for (let i = 0; i < 16; i += 1) {
          const ang = this.rng() * Math.PI * 2;
          const sp = 100 + this.rng() * 260;
          this.particles.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(ang) * sp,
            vy: Math.sin(ang) * sp,
            life: 0.3 + this.rng() * 0.4,
            maxLife: 0.7,
            size: 2 + this.rng() * 2.4,
            color: '#FFE7A8',
            kind: 'spark',
            rot: 0,
            spin: 0,
            gravity: 0,
            drag: 2.4,
          });
        }
        this.rings.push({ x: ev.x, y: ev.y, life: 0.55, maxLife: 0.55, radius: ev.kind === 'windlord' ? 260 : 120, color: '#FFE9B0', width: 3 });
        this.floats.push({
          x: ev.x,
          y: ev.y - 26,
          text: ev.combo > 1 ? `+${ev.score} ×${ev.combo}` : `+${ev.score}`,
          color: '#FFE9A8',
          life: 1.25,
          maxLife: 1.25,
          size: ev.kind === 'windlord' ? 34 : 25,
        });
        if (ev.kind === 'windlord') {
          this.addBanner('风止线收', '断其线者，得整片天', '#FFE9B0', 1.8);
        }
        this.shake = Math.max(this.shake, ev.kind === 'windlord' ? 16 : 8);
        this.flash = Math.max(this.flash, ev.kind === 'windlord' ? 0.55 : 0.2);
        this.flashColor = '#FFF1CC';
      } else if (ev.type === 'clash-break-win') {
        for (let i = 0; i < 12; i += 1) {
          const ang = this.rng() * Math.PI * 2;
          const sp = 70 + this.rng() * 220;
          this.particles.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(ang) * sp,
            vy: Math.sin(ang) * sp,
            life: 0.22 + this.rng() * 0.32,
            maxLife: 0.55,
            size: 1.8 + this.rng() * 2.2,
            color: '#FFE08A',
            kind: 'spark',
            rot: 0,
            spin: 0,
            gravity: 0,
            drag: 2.6,
          });
        }
        this.rings.push({ x: ev.x, y: ev.y, life: 0.34, maxLife: 0.34, radius: 72, color: '#FFE4A0', width: 2.4 });
        this.floats.push({ x: ev.x, y: ev.y - 16, text: '断股', color: '#FFE4A0', life: 0.7, maxLife: 0.7, size: 17 });
        this.shake = Math.max(this.shake, 4);
      } else if (ev.type === 'clash-break-lose') {
        for (let i = 0; i < 12; i += 1) {
          const ang = this.rng() * Math.PI * 2;
          const sp = 70 + this.rng() * 200;
          this.particles.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(ang) * sp,
            vy: Math.sin(ang) * sp,
            life: 0.22 + this.rng() * 0.3,
            maxLife: 0.5,
            size: 1.8 + this.rng() * 2.2,
            color: '#FF9B7A',
            kind: 'spark',
            rot: 0,
            spin: 0,
            gravity: 0,
            drag: 2.6,
          });
        }
        this.floats.push({
          x: ev.x,
          y: ev.y - 16,
          text: ev.shielded ? '卸力' : '折线',
          color: ev.shielded ? '#BFE6FF' : '#FF9B7A',
          life: 0.75,
          maxLife: 0.75,
          size: 17,
        });
        this.shake = Math.max(this.shake, ev.shielded ? 2 : 6);
      } else if (ev.type === 'player-cut') {
        for (let i = 0; i < 34; i += 1) {
          const ang = this.rng() * Math.PI * 2;
          const sp = 60 + this.rng() * 260;
          this.particles.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(ang) * sp,
            vy: Math.sin(ang) * sp - 30,
            life: 0.6 + this.rng() * 0.7,
            maxLife: 1.3,
            size: 4 + this.rng() * 6,
            color: this.rng() < 0.5 ? '#F8EBD0' : this.rng() < 0.7 ? '#E9B44C' : '#C4472F',
            kind: 'scrap',
            rot: this.rng() * Math.PI * 2,
            spin: (this.rng() - 0.5) * 10,
            gravity: 150,
            drag: 1.4,
          });
        }
        this.rings.push({ x: ev.x, y: ev.y, life: 0.5, maxLife: 0.5, radius: 130, color: '#FFC27A', width: 3 });
        this.shake = Math.max(this.shake, 10);
        this.flash = Math.max(this.flash, 0.3);
        this.flashColor = '#FF9E7A';
      } else if (ev.type === 'lane-enter') {
        this.floats.push({ x: ev.x, y: ev.y - 24, text: '乘风', color: '#FFF2C2', life: 0.8, maxLife: 0.8, size: 17 });
        for (let i = 0; i < 10; i += 1) {
          const ang = this.rng() * Math.PI * 2;
          this.particles.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(ang) * (40 + this.rng() * 90),
            vy: Math.sin(ang) * (40 + this.rng() * 90),
            life: 0.4 + this.rng() * 0.4,
            maxLife: 0.8,
            size: 2.6 + this.rng() * 2.6,
            color: '#FFF0BE',
            kind: 'petal',
            rot: this.rng() * Math.PI,
            spin: (this.rng() - 0.5) * 6,
            gravity: 12,
            drag: 1.8,
          });
        }
      } else if (ev.type === 'overheat') {
        this.floats.push({ x: snapshot.player.x, y: snapshot.player.y - 30, text: '烧线！', color: '#FF8B5C', life: 0.85, maxLife: 0.85, size: 20 });
      } else if (ev.type === 'falcon-dive') {
        this.floats.push({ x: ev.x, y: ev.y - 34, text: '俯冲', color: '#FFB0A0', life: 0.9, maxLife: 0.9, size: 20 });
      } else if (ev.type === 'falcon-exhaust') {
        this.floats.push({ x: ev.x, y: ev.y - 34, text: '力竭 · 破绽', color: '#FFE7A8', life: 1.0, maxLife: 1.0, size: 18 });
      } else if (ev.type === 'boss-phase') {
        const names = ['行风', '回风', '风眼'];
        const accent = BOSS_PHASE_ACCENTS[Math.min(ev.phase, 2)];
        this.addBanner(`风伯 · ${names[Math.min(ev.phase, 2)]}`, ev.phase === 1 ? '风刃出袖，留神左右' : '风眼收拢，握紧线劲', accent, 1.6);
        this.rings.push({ x: ev.x, y: ev.y, life: 0.8, maxLife: 0.8, radius: 320, color: accent, width: 4 });
        this.shake = Math.max(this.shake, 9);
        this.flash = Math.max(this.flash, 0.25);
        this.flashColor = accent;
      } else if (ev.type === 'blade-hit') {
        this.floats.push({ x: ev.x, y: ev.y - 20, text: '风刃', color: '#FF9E88', life: 0.7, maxLife: 0.7, size: 17 });
        this.shake = Math.max(this.shake, 5);
      } else if (ev.type === 'respawn') {
        this.rings.push({ x: ev.x, y: ev.y, life: 0.55, maxLife: 0.55, radius: 90, color: '#FFE9A8', width: 2.6 });
        this.floats.push({ x: ev.x, y: ev.y - 30, text: '再起一鸢', color: '#FFE9A8', life: 0.9, maxLife: 0.9, size: 18 });
      } else if (ev.type === 'vortex-start') {
        this.floats.push({ x: ev.x, y: ev.y - 150, text: '风眼', color: '#CFE8FF', life: 1.1, maxLife: 1.1, size: 20 });
      }
    }
  }

  addBanner(title: string, sub: string, color: string, life: number): void {
    this.banner = { title, sub, life, maxLife: life, color };
  }

  private paletteFor(snapshot: GameSnapshot | null): Palette {
    if (!snapshot) return TITLE_PALETTE;
    return PALETTES[((snapshot.palette % PALETTES.length) + PALETTES.length) % PALETTES.length];
  }

  private buildBackdrop(world: WorldSize, palette: Palette, paletteKey: string, resScale: number): HTMLCanvasElement {
    const key = `${paletteKey}:${Math.round(world.width)}x${Math.round(world.height)}:${resScale.toFixed(2)}`;
    if (this.backdrop && this.backdropKey === key) return this.backdrop;
    const maxDim = 2300;
    let pixelW = Math.max(320, Math.round(world.width * resScale));
    let pixelH = Math.max(240, Math.round(world.height * resScale));
    const over = Math.max(pixelW / maxDim, pixelH / maxDim);
    if (over > 1) {
      pixelW = Math.round(pixelW / over);
      pixelH = Math.round(pixelH / over);
    }
    const canvas = document.createElement('canvas');
    canvas.width = pixelW;
    canvas.height = pixelH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.scale(pixelW / world.width, pixelH / world.height);
    this.paintBackdrop(ctx, world, palette, paletteKey);
    this.backdrop = canvas;
    this.backdropKey = key;
    return canvas;
  }

  private paintBackdrop(ctx: CanvasRenderingContext2D, world: WorldSize, p: Palette, paletteKey: string): void {
    const W = world.width;
    const H = world.height;
    const unit = Math.min(W, H) / 760;
    const isTitle = paletteKey === 'title';
    let seed = 20261215;
    for (let i = 0; i < paletteKey.length; i += 1) seed = (seed * 31 + paletteKey.charCodeAt(i)) >>> 0;
    const rand = mulberry32(seed);

    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, p.skyTop);
    sky.addColorStop(0.36, p.skyMid);
    sky.addColorStop(0.64, p.skyLow);
    sky.addColorStop(0.84, p.skyHorizon);
    sky.addColorStop(1, p.skyHorizon);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // subtle paper grain
    for (let i = 0; i < 420; i += 1) {
      const x = rand() * W;
      const y = rand() * H;
      ctx.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.028)' : 'rgba(20,16,30,0.024)';
      ctx.fillRect(x, y, 1 + rand() * 2, 1 + rand() * 1.5);
    }

    if (p.stars) {
      for (let i = 0; i < 120; i += 1) {
        const x = rand() * W;
        const y = rand() * H * 0.6;
        const r = 0.5 + rand() * 1.5;
        ctx.globalAlpha = 0.25 + rand() * 0.65;
        ctx.fillStyle = rand() < 0.2 ? '#FFE9C4' : '#EEF3FF';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // sun / moon
    const sx = W * p.sunX;
    let sy = H * p.sunY;
    if (isTitle && !world.landscape) sy = H * 0.44;
    const sr = p.sunRadius * unit;
    const halo = ctx.createRadialGradient(sx, sy, sr * 0.4, sx, sy, sr * 5.4);
    halo.addColorStop(0, p.sunGlow);
    halo.addColorStop(0.45, p.sunGlow.replace(/[\d.]+\)$/, '0.16)'));
    halo.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.sun;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
    if (p.moon) {
      ctx.strokeStyle = 'rgba(255,240,214,0.35)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sx, sy, sr * 1.28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(212,200,180,0.22)';
      ctx.beginPath();
      ctx.arc(sx - sr * 0.25, sy - sr * 0.2, sr * 0.26, 0, Math.PI * 2);
      ctx.arc(sx + sr * 0.28, sy + sr * 0.12, sr * 0.18, 0, Math.PI * 2);
      ctx.arc(sx + sr * 0.05, sy + sr * 0.4, sr * 0.14, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(sx - sr * 0.2, sy - sr * 0.22, sr * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }

    // thin decorative cloud streaks near the sun
    ctx.save();
    for (let i = 0; i < 4; i += 1) {
      const cy = H * (0.16 + i * 0.075) + Math.sin(i * 2.3) * 18 * unit;
      const cw = W * (0.24 + rand() * 0.24);
      const cx = W * (0.08 + rand() * 0.7);
      ctx.globalAlpha = 0.16 + rand() * 0.1;
      ctx.fillStyle = p.cloud;
      roundRectPath(ctx, cx, cy, cw, 7 * unit + rand() * 6 * unit, 6 * unit);
      ctx.fill();
    }
    ctx.restore();

    // ink mountains
    const ridge = (base: number, amp: number, color: string, alpha: number, phase: number, peaks: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-20, H);
      const steps = 72;
      for (let i = 0; i <= steps; i += 1) {
        const x = (i / steps) * (W + 40) - 20;
        const t = x / W;
        const y =
          H * base -
          Math.sin(t * Math.PI * peaks + phase) * amp * unit * 0.62 -
          Math.sin(t * Math.PI * peaks * 2.3 + phase * 1.7) * amp * unit * 0.26 -
          Math.sin(t * Math.PI * peaks * 4.1 + phase * 0.6) * amp * unit * 0.1;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W + 20, H);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    ridge(0.795, 62, p.mountainFar, 0.72, 0.8, 2.2);
    ridge(0.845, 52, p.mountainMid, 0.85, 2.6, 3.1);

    // pagoda silhouette on a mid ridge
    const pagX = W * (world.landscape ? 0.17 : 0.24);
    const pagBase = H * 0.865;
    const pagH = 132 * unit;
    const pagW = 46 * unit;
    ctx.save();
    const pagGrad = ctx.createLinearGradient(0, pagBase - pagH, 0, pagBase);
    pagGrad.addColorStop(0, p.mountainNear);
    pagGrad.addColorStop(1, p.roof);
    ctx.fillStyle = pagGrad;
    ctx.globalAlpha = 0.94;
    const tiers = 6;
    for (let i = 0; i < tiers; i += 1) {
      const k = i / (tiers - 1);
      const y = pagBase - k * pagH * 0.9;
      const half = pagW * (1 - k * 0.42);
      const bh = (pagH / tiers) * 0.74;
      // body
      ctx.fillRect(pagX - half * 0.42, y - bh * 0.62, half * 0.84, bh * 0.62 + 2);
      // curved eaves
      ctx.beginPath();
      ctx.moveTo(pagX - half * 1.56, y - bh * 0.66);
      ctx.quadraticCurveTo(pagX - half * 1.0, y - bh * 0.42, pagX - half * 0.52, y - bh * 0.72);
      ctx.quadraticCurveTo(pagX - half * 0.22, y - bh * 0.98, pagX, y - bh * 1.08);
      ctx.quadraticCurveTo(pagX + half * 0.22, y - bh * 0.98, pagX + half * 0.52, y - bh * 0.72);
      ctx.quadraticCurveTo(pagX + half * 1.0, y - bh * 0.42, pagX + half * 1.56, y - bh * 0.66);
      ctx.quadraticCurveTo(pagX + half * 0.94, y - bh * 0.5, pagX + half * 0.42, y - bh * 0.5);
      ctx.lineTo(pagX - half * 0.42, y - bh * 0.5);
      ctx.quadraticCurveTo(pagX - half * 0.94, y - bh * 0.5, pagX - half * 1.56, y - bh * 0.66);
      ctx.closePath();
      ctx.fill();
      // little warm window in the body
      if (i < tiers - 1) {
        ctx.save();
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = p.lantern;
        ctx.fillRect(pagX - 1.4 * unit, y - bh * 0.36, 2.8 * unit, bh * 0.2);
        ctx.restore();
      }
    }
    // spire with rings
    const spireTop = pagBase - pagH;
    ctx.strokeStyle = p.mountainNear;
    ctx.lineWidth = 2.6 * unit;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pagX, spireTop + 6 * unit);
    ctx.lineTo(pagX, spireTop - 28 * unit);
    ctx.stroke();
    ctx.fillStyle = p.mountainNear;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.ellipse(pagX, spireTop - 6 * unit - i * 8 * unit, (7 - i * 1.6) * unit, 2 * unit, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(pagX, spireTop - 31 * unit, 3.2 * unit, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // flying birds
    ctx.save();
    ctx.strokeStyle = paletteKey === 'night' || p.moon ? 'rgba(230,236,255,0.5)' : p.mountainNear;
    ctx.globalAlpha = isTitle ? 0.55 : 0.42;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 5; i += 1) {
      const bx = W * (0.52 + rand() * 0.34);
      const by = H * (0.2 + rand() * 0.2);
      const s = (5 + rand() * 4) * unit;
      ctx.beginPath();
      ctx.moveTo(bx - s, by);
      ctx.quadraticCurveTo(bx - s * 0.4, by - s * 0.62, bx, by - s * 0.1);
      ctx.quadraticCurveTo(bx + s * 0.4, by - s * 0.62, bx + s, by);
      ctx.stroke();
    }
    ctx.restore();

    ridge(0.895, 40, p.mountainNear, 0.95, 4.4, 2.7);

    // mist band above the roofs
    const mist = ctx.createLinearGradient(0, H * 0.76, 0, H * 0.94);
    mist.addColorStop(0, 'rgba(255,255,255,0)');
    mist.addColorStop(0.55, p.mist);
    mist.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, H * 0.76, W, H * 0.18);

    // cloud sea puffs
    ctx.save();
    for (let i = 0; i < 14; i += 1) {
      const cx = rand() * W;
      const cy = H * (0.835 + rand() * 0.05);
      const rx = (70 + rand() * 120) * unit;
      const ry = (12 + rand() * 14) * unit;
      ctx.globalAlpha = 0.2 + rand() * 0.14;
      ctx.fillStyle = i % 3 === 0 ? p.cloudShade : p.cloud;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // foreground rooftops & city wall
    const roofBand = (world.landscape ? 112 : 138) * (H / (world.landscape ? 800 : 1395));
    const wallTop = H - roofBand;
    ctx.save();
    ctx.fillStyle = p.roof;
    ctx.fillRect(0, wallTop + roofBand * 0.42, W, roofBand);
    // wall crenels hint
    for (let x = 0; x < W; x += 46 * unit) {
      ctx.fillRect(x, wallTop + roofBand * 0.34, 20 * unit, roofBand * 0.12);
    }
    const roofCount = Math.max(6, Math.round(W / (150 * unit)));
    for (let i = 0; i < roofCount; i += 1) {
      const cx = (i + 0.5) * (W / roofCount) + (rand() - 0.5) * 24 * unit;
      const rw = (86 + rand() * 52) * unit;
      const rh = (24 + rand() * 18) * unit;
      const ry = wallTop + roofBand * (0.2 + rand() * 0.18);
      ctx.fillStyle = p.roof;
      ctx.beginPath();
      ctx.moveTo(cx - rw * 0.62, ry + rh * 0.24);
      ctx.quadraticCurveTo(cx - rw * 0.54, ry, cx - rw * 0.4, ry);
      ctx.lineTo(cx + rw * 0.4, ry);
      ctx.quadraticCurveTo(cx + rw * 0.54, ry, cx + rw * 0.62, ry + rh * 0.24);
      ctx.quadraticCurveTo(cx + rw * 0.36, ry + rh * 0.42, cx + rw * 0.42, ry + rh * 0.62);
      ctx.lineTo(cx - rw * 0.42, ry + rh * 0.62);
      ctx.quadraticCurveTo(cx - rw * 0.36, ry + rh * 0.42, cx - rw * 0.62, ry + rh * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = p.roofEdge;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(cx - rw * 0.4, ry + 1);
      ctx.lineTo(cx + rw * 0.4, ry + 1);
      ctx.stroke();
      ctx.globalAlpha = 1;
      // windows / lanterns
      const dots = 2 + Math.floor(rand() * 3);
      for (let d = 0; d < dots; d += 1) {
        const lx = cx + (rand() - 0.5) * rw * 0.6;
        const ly = ry + rh * (0.72 + rand() * 0.3);
        ctx.fillStyle = p.lantern;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(lx, ly, (1.7 + rand() * 1.6) * unit, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // roof under player anchor gets a little eave glow
    const anchorRoofX = W * 0.5;
    ctx.fillStyle = p.roof;
    ctx.beginPath();
    ctx.moveTo(anchorRoofX - 96 * unit, wallTop + roofBand * 0.36);
    ctx.quadraticCurveTo(anchorRoofX - 66 * unit, wallTop + roofBand * 0.2, anchorRoofX - 40 * unit, wallTop + roofBand * 0.18);
    ctx.lineTo(anchorRoofX + 40 * unit, wallTop + roofBand * 0.18);
    ctx.quadraticCurveTo(anchorRoofX + 66 * unit, wallTop + roofBand * 0.2, anchorRoofX + 96 * unit, wallTop + roofBand * 0.36);
    ctx.quadraticCurveTo(anchorRoofX + 46 * unit, wallTop + roofBand * 0.5, anchorRoofX + 58 * unit, wallTop + roofBand * 0.68);
    ctx.lineTo(anchorRoofX - 58 * unit, wallTop + roofBand * 0.68);
    ctx.quadraticCurveTo(anchorRoofX - 46 * unit, wallTop + roofBand * 0.5, anchorRoofX - 96 * unit, wallTop + roofBand * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // vignette
    const vg = ctx.createRadialGradient(W * 0.5, H * 0.46, Math.min(W, H) * 0.32, W * 0.5, H * 0.5, Math.max(W, H) * 0.76);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, p.vignette);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  private getCloudSprite(palette: Palette, variant: number, key: string): CloudSprite {
    const ck = `${key}:${variant}`;
    const cached = this.cloudSprites.get(ck);
    if (cached) return cached;
    const w = 520;
    const h = 190;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { canvas, w, h };
    const rand = mulberry32(900 + variant * 71);
    const puffs = 13;
    // soft shaded underbelly
    for (let i = 0; i < 8; i += 1) {
      const bx = 70 + rand() * 380;
      const by = 108 + rand() * 26;
      const rx = 90 + rand() * 90;
      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(1, 0.34);
      const grad = ctx.createRadialGradient(0, 0, rx * 0.05, 0, 0, rx);
      grad.addColorStop(0, hexToRgba(palette.cloudShade, 0.3));
      grad.addColorStop(0.55, hexToRgba(palette.cloudShade, 0.16));
      grad.addColorStop(1, hexToRgba(palette.cloudShade, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (let i = 0; i < puffs; i += 1) {
      const bx = 80 + (i / (puffs - 1)) * 360 + (rand() - 0.5) * 46;
      const lift = Math.sin((i / (puffs - 1)) * Math.PI);
      const by = 104 - lift * 34 - rand() * 14;
      const rx = 58 + rand() * 56 + lift * 26;
      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(1, 0.5 + rand() * 0.18);
      const grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
      const tint = i % 3 === 0 ? palette.cloudShade : palette.cloud;
      grad.addColorStop(0, hexToRgba(tint, 0.42));
      grad.addColorStop(0.5, hexToRgba(tint, 0.24));
      grad.addColorStop(1, hexToRgba(tint, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    const sprite = { canvas, w, h };
    this.cloudSprites.set(ck, sprite);
    return sprite;
  }

  private drawClouds(ctx: CanvasRenderingContext2D, world: WorldSize, p: Palette, key: string, now: number): void {
    const W = world.width;
    const H = world.height;
    const unit = Math.min(W, H) / 760;
    const clouds = [
      { x: 0.08, y: 0.13, s: 1.05, speed: 5, v: 0 },
      { x: 0.56, y: 0.08, s: 0.85, speed: 7, v: 1 },
      { x: 0.8, y: 0.22, s: 0.95, speed: 4, v: 0 },
      { x: 0.26, y: 0.3, s: 0.72, speed: 6, v: 1 },
      { x: 0.66, y: 0.43, s: 0.62, speed: 3.4, v: 0 },
      { x: 0.04, y: 0.5, s: 0.66, speed: 4.6, v: 1 },
    ];
    ctx.save();
    for (const c of clouds) {
      const sprite = this.getCloudSprite(p, c.v, key);
      const span = W + sprite.w * c.s * unit;
      const cx = ((((c.x * W + now * 0.001 * c.speed) % span) + span) % span) - sprite.w * c.s * unit * 0.5;
      const cy = c.y * H;
      ctx.globalAlpha = p.moon ? 0.78 : 0.86;
      ctx.drawImage(sprite.canvas, cx, cy, sprite.w * c.s * unit, sprite.h * c.s * unit);
    }
    ctx.restore();
  }

  private drawLanes(ctx: CanvasRenderingContext2D, snapshot: GameSnapshot, now: number): void {
    const p = this.paletteFor(snapshot);
    const player = snapshot.player;
    const unit = Math.min(snapshot.world.width, snapshot.world.height) / 760;
    const t = now * 0.001;
    for (const lane of snapshot.lanes) {
      const pts = catmullRom(lane.points, 12);
      const { lengths, total } = polylineLengths(pts);
      const inWind = player.alive && distanceToPolyline(player, pts) <= lane.width * 0.5;
      ctx.save();
      ctx.globalAlpha = inWind ? 0.38 : 0.22;
      // fill ribbon
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 1) {
        const a = pts[Math.max(0, i - 1)];
        const b = pts[Math.min(pts.length - 1, i + 1)];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const half = lane.width * 0.5;
        const px = pts[i].x + nx * half;
        const py = pts[i].y + ny * half;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let i = pts.length - 1; i >= 0; i -= 1) {
        const a = pts[Math.max(0, i - 1)];
        const b = pts[Math.min(pts.length - 1, i + 1)];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const half = lane.width * 0.5;
        ctx.lineTo(pts[i].x - nx * half, pts[i].y - ny * half);
      }
      ctx.closePath();
      const grad = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[pts.length - 1].x, pts[pts.length - 1].y);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.18, p.lane);
      grad.addColorStop(0.82, p.lane);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fill();
      // boundary dashed curves
      ctx.globalAlpha = inWind ? 0.95 : 0.62;
      ctx.strokeStyle = p.laneBright;
      ctx.lineWidth = inWind ? 2.4 : 1.8;
      ctx.setLineDash([16 * unit, 18 * unit]);
      ctx.lineDashOffset = -now * 0.04 * lane.flow;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i += 1) {
          const a = pts[Math.max(0, i - 1)];
          const b = pts[Math.min(pts.length - 1, i + 1)];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;
          const half = lane.width * 0.5;
          const px = pts[i].x + nx * half * side;
          const py = pts[i].y + ny * half * side;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
      // center stream guide
      ctx.globalAlpha = inWind ? 0.85 : 0.48;
      ctx.strokeStyle = p.laneBright;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3 * unit, 24 * unit]);
      ctx.lineDashOffset = -now * 0.09 * lane.flow;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 1) {
        if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
        else ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      // flowing petals / wind strokes
      const count = 12;
      for (let k = 0; k < count; k += 1) {
        let phase = (t * 0.075 * lane.flow + k / count + lane.seed) % 1;
        if (phase < 0) phase += 1;
        const s = sampleAlong(pts, lengths, total, phase);
        const ang = Math.atan2(s.ty, s.tx);
        const jitter = Math.sin(k * 12.7 + lane.seed * 4) * lane.width * 0.28;
        const px = s.x - s.ty * jitter;
        const py = s.y + s.tx * jitter;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.globalAlpha = inWind ? 0.95 : 0.72;
        ctx.fillStyle = k % 3 === 0 ? p.laneBright : p.lane;
        ctx.beginPath();
        ctx.ellipse(0, 0, (9 + (k % 3) * 2.8) * unit, 2.5 * unit, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  private updateTrails(snapshot: GameSnapshot): void {
    if (snapshot.time === this.lastTrailTime) return;
    this.lastTrailTime = snapshot.time;
    const aliveIds = new Set<number>();
    for (const e of snapshot.enemies) {
      if (!e.alive) continue;
      aliveIds.add(e.id);
      let trail = this.trails.get(e.id);
      if (!trail) {
        trail = [];
        this.trails.set(e.id, trail);
      }
      trail.push({ x: e.x, y: e.y });
      if (trail.length > 70) trail.shift();
    }
    for (const id of [...this.trails.keys()]) {
      if (!aliveIds.has(id)) this.trails.delete(id);
    }
  }

  private sampleTrail(id: number, enemy: { x: number; y: number; heading: number }, back: number): Vec2 {
    const trail = this.trails.get(id);
    if (!trail || trail.length < 2) {
      return { x: enemy.x - Math.cos(enemy.heading) * back, y: enemy.y - Math.sin(enemy.heading) * back };
    }
    let remaining = back;
    let current = trail[trail.length - 1];
    for (let i = trail.length - 2; i >= 0; i -= 1) {
      const prev = trail[i];
      const d = Math.hypot(current.x - prev.x, current.y - prev.y);
      if (d >= remaining && d > 0.001) {
        const k = remaining / d;
        return { x: current.x + (prev.x - current.x) * k, y: current.y + (prev.y - current.y) * k };
      }
      remaining -= d;
      current = prev;
    }
    return { x: current.x - Math.cos(enemy.heading) * remaining, y: current.y - Math.sin(enemy.heading) * remaining };
  }

  private drawSilkLine(
    ctx: CanvasRenderingContext2D,
    a: Vec2,
    b: Vec2,
    tension: number,
    time: number,
    opts: {
      core: string;
      glow: string;
      width: number;
      alpha: number;
      hot?: boolean;
      sag?: number;
      seed?: number;
    },
  ): void {
    const tNorm = clamp01(tension / 100);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const sag = opts.sag ?? (1 - tNorm) * Math.min(len * 0.055, 46);
    const sway = Math.sin(time * 1.6 + (opts.seed ?? 0) * 2.1) * (1 - tNorm) * 8;
    const mx = (a.x + b.x) * 0.5 + nx * sway;
    const my = (a.y + b.y) * 0.5 + ny * sway + sag;
    ctx.save();
    ctx.globalAlpha = opts.alpha;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(mx, my, b.x, b.y);
    ctx.strokeStyle = opts.glow;
    ctx.globalAlpha = opts.alpha * (0.2 + 0.22 * tNorm);
    ctx.lineWidth = opts.width * (3.4 + 2.4 * tNorm);
    ctx.stroke();
    ctx.globalAlpha = opts.alpha;
    ctx.strokeStyle = opts.core;
    ctx.lineWidth = opts.width * (0.75 + 0.85 * tNorm);
    ctx.stroke();
    if (tNorm > 0.45) {
      ctx.globalAlpha = opts.alpha * (opts.hot ? 0.9 : 0.55);
      ctx.strokeStyle = opts.hot ? '#FFFFFF' : '#FFF7E0';
      ctx.lineWidth = opts.width * (0.35 + 0.4 * tNorm);
      ctx.stroke();
      // travelling glint
      ctx.setLineDash([3, 30 + 30 * (1 - tNorm)]);
      ctx.lineDashOffset = -time * (120 + 260 * tNorm);
      ctx.globalAlpha = opts.alpha * 0.85;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = opts.width * 0.7;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private drawRibbons(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rot: number,
    time: number,
    seed: number,
    colors: [string, string],
    length: number,
    width: number,
    alpha = 1,
    spread = 9,
  ): void {
    const dirX = Math.cos(rot);
    const dirY = Math.sin(rot);
    const perpX = -dirY;
    const perpY = dirX;
    const segs = 9;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    for (let j = 0; j < 2; j += 1) {
      const sign = j === 0 ? -1 : 1;
      const pts: Vec2[] = [];
      for (let i = 0; i <= segs; i += 1) {
        const k = i / segs;
        const back = (length * k) + 26 * k;
        const lateral = sign * spread * (1 - k * 0.45) + Math.sin(time * 5.2 - k * 4.4 + seed + j * 1.9) * (3 + 13 * k);
        pts.push({
          x: x - dirX * back + perpX * lateral,
          y: y - dirY * back + perpY * lateral,
        });
      }
      ctx.strokeStyle = j === 0 ? colors[0] : colors[1];
      for (let pass = 0; pass < 2; pass += 1) {
        ctx.lineWidth = pass === 0 ? width * 1.9 : width * 0.85;
        ctx.globalAlpha = alpha * (pass === 0 ? 0.32 : 0.95);
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length - 1; i += 1) {
          const midX = (pts[i].x + pts[i + 1].x) * 0.5;
          const midY = (pts[i].y + pts[i + 1].y) * 0.5;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
        }
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawPlayerKite(ctx: CanvasRenderingContext2D, snapshot: GameSnapshot, now: number, unit: number): void {
    const p = snapshot.player;
    if (!p.alive) return;
    const time = now * 0.001;
    const tension = p.tension;
    const tNorm = tension / 100;
    const hot = tension > 78;
    // 余风 streaks
    if (p.surge > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,236,176,0.5)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 4; i += 1) {
        const off = (i - 1.5) * 16;
        const bx = p.x - Math.cos(p.heading) * (44 + i * 8) - Math.sin(p.heading) * off;
        const by = p.y - Math.sin(p.heading) * (44 + i * 8) + Math.cos(p.heading) * off;
        ctx.globalAlpha = 0.25 + 0.2 * Math.sin(time * 9 + i * 1.7);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx - Math.cos(p.heading) * (26 + i * 4), by - Math.sin(p.heading) * (26 + i * 4));
        ctx.stroke();
      }
      ctx.restore();
    }
    // ribbons
    this.drawRibbons(ctx, p.x, p.y, p.heading, time, 1.7, ['#F4C658', '#D2583C'], 106 * unit, 3.2 * unit, 0.95, 9 * unit);
    if (snapshot.upgrades.includes('tail-edge')) {
      // 剪尾刃光
      const tip = snapshot.tailTip;
      ctx.save();
      const g = ctx.createLinearGradient(p.x, p.y, tip.x, tip.y);
      g.addColorStop(0, 'rgba(255,240,190,0.1)');
      g.addColorStop(1, 'rgba(255,246,214,0.85)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 7 * unit;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.5 + 0.25 * Math.sin(time * 8);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6 * unit;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
      ctx.restore();
    }
    // invulnerability halo
    if (p.invuln > 0) {
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.22 * Math.sin(time * 12);
      ctx.strokeStyle = '#FFEAB0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 44 * unit, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // kite body
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.heading);
    const s = unit * (1 + 0.05 * Math.sin(time * 6));
    ctx.scale(s, s);
    ctx.save();
    ctx.globalAlpha = hot ? 0.45 + 0.2 * Math.sin(time * 18) : 0.26;
    ctx.fillStyle = hot ? '#FF9A55' : '#FFD77A';
    ctx.beginPath();
    ctx.ellipse(-2, 0, 42, 32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(32, 0);
    ctx.lineTo(7, -8);
    ctx.lineTo(-10, -34);
    ctx.lineTo(-16, -12);
    ctx.lineTo(-30, -16);
    ctx.lineTo(-20, -4);
    ctx.lineTo(-27, 0);
    ctx.lineTo(-20, 4);
    ctx.lineTo(-30, 16);
    ctx.lineTo(-16, 12);
    ctx.lineTo(-10, 34);
    ctx.lineTo(7, 8);
    ctx.closePath();
    const bodyGrad = ctx.createLinearGradient(30, 0, -26, 0);
    bodyGrad.addColorStop(0, '#FFF6DE');
    bodyGrad.addColorStop(0.55, '#F7E6C2');
    bodyGrad.addColorStop(1, '#EACB98');
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = '#3A2A22';
    ctx.lineWidth = 2.1;
    ctx.stroke();
    // cinnabar wing markings
    ctx.strokeStyle = '#C7482F';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, -12);
    ctx.quadraticCurveTo(-6, -22, -10, -29);
    ctx.moveTo(2, 12);
    ctx.quadraticCurveTo(-6, 22, -10, 29);
    ctx.moveTo(-4, -8);
    ctx.quadraticCurveTo(-10, -18, -13, -24);
    ctx.moveTo(-4, 8);
    ctx.quadraticCurveTo(-10, 18, -13, 24);
    ctx.stroke();
    ctx.fillStyle = '#D8543A';
    ctx.beginPath();
    ctx.moveTo(-16, -14);
    ctx.lineTo(-28, -15);
    ctx.lineTo(-21, -6);
    ctx.closePath();
    ctx.moveTo(-16, 14);
    ctx.lineTo(-28, 15);
    ctx.lineTo(-21, 6);
    ctx.closePath();
    ctx.fill();
    // gold spine and eyes
    ctx.strokeStyle = '#D6A243';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(28, 0);
    ctx.lineTo(-18, 0);
    ctx.stroke();
    ctx.fillStyle = '#3A2A22';
    ctx.beginPath();
    ctx.arc(12, -4.5, 2.1, 0, Math.PI * 2);
    ctx.arc(12, 4.5, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFE9A8';
    ctx.beginPath();
    ctx.arc(12.6, -5, 0.8, 0, Math.PI * 2);
    ctx.arc(12.6, 4, 0.8, 0, Math.PI * 2);
    ctx.fill();
    if (hot) {
      ctx.strokeStyle = `rgba(255,236,190,${0.5 + 0.35 * Math.sin(time * 20)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(32, 0);
      ctx.lineTo(7, -8);
      ctx.lineTo(-10, -34);
      ctx.moveTo(32, 0);
      ctx.lineTo(7, 8);
      ctx.lineTo(-10, 34);
      ctx.stroke();
    }
    ctx.restore();
    void tNorm;
  }

  private drawEnemyKite(ctx: CanvasRenderingContext2D, snapshot: GameSnapshot, enemy: GameSnapshot['enemies'][number], now: number, unit: number): void {
    const time = now * 0.001;
    const st = ENEMY_STYLES[enemy.kind];
    const tNorm = enemy.tension / 100;
    if (!enemy.alive) {
      // severed kite tumbling
      const alpha = clamp01(enemy.cutTimer / 0.9);
      if (alpha <= 0) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(enemy.x, enemy.y);
      ctx.rotate(enemy.cutRot);
      const s = unit * (enemy.kind === 'windlord' ? 1.9 : 0.96);
      ctx.scale(s, s);
      this.drawEnemyShape(ctx, enemy.kind, 0, 0, 0, st, time, true, enemy.phase, 0.5);
      ctx.restore();
      return;
    }
    const hot = enemy.stoking && enemy.tension > 45;
    // ribbons
    if (enemy.kind === 'centipede') {
      // segments along trail drawn later in drawCentipede
      this.drawCentipede(ctx, enemy, time, unit, st);
    } else if (enemy.kind !== 'windlord') {
      const ribbonAlpha = enemy.state === 'exhaust' ? 0.45 : 0.85;
      const len = enemy.kind === 'crow' ? 78 : enemy.kind === 'falcon' ? 88 : 74;
      this.drawRibbons(ctx, enemy.x, enemy.y, enemy.heading, time, enemy.id * 1.3, [st.accent, st.core], len * unit, 2.6 * unit, ribbonAlpha, 7 * unit);
    }
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    ctx.rotate(enemy.heading);
    const baseScale = enemy.kind === 'windlord' ? 1.9 : 0.94;
    const diveSweep = enemy.kind === 'falcon' && enemy.state === 'diving' ? 0.9 : 1;
    ctx.scale(unit * baseScale * diveSweep, unit * baseScale);
    // soft glow
    ctx.save();
    ctx.globalAlpha = (hot ? 0.34 : 0.18) + (enemy.flash > 0 ? 0.4 : 0);
    ctx.fillStyle = st.glow;
    const gr = enemy.kind === 'windlord' ? 88 : 38;
    ctx.beginPath();
    ctx.ellipse(-2, 0, gr, gr * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (enemy.kind === 'windlord') {
      this.drawBossHalo(ctx, time, enemy.phase, enemy.hp);
    }
    this.drawEnemyShape(ctx, enemy.kind, 0, 0, 0, st, time, false, enemy.phase, tNorm, enemy.stoking, enemy.flash);
    if (enemy.flash > 0) {
      ctx.globalAlpha = clamp01(enemy.flash / 0.28) * 0.75;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(0, 0, 42, 30, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    if (enemy.kind === 'windlord' && enemy.state === 'exhaust') {
      // nothing extra; boss has no exhaust state
    }
    // telegraph for falcon dive / exhaust
    if (enemy.kind === 'falcon' && enemy.state === 'diving') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,150,120,0.55)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 10]);
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, 46 * unit + Math.sin(time * 14) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawBossHalo(ctx: CanvasRenderingContext2D, time: number, phase: number, _hp: number): void {
    const accent = BOSS_PHASE_ACCENTS[Math.min(phase, 2)];
    ctx.save();
    ctx.rotate(-time * 0.25);
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([26, 14]);
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.32;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 86, 0, Math.PI * 2);
    ctx.stroke();
    // cloud curls
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 74, Math.sin(a) * 74, 5.5, 0, Math.PI * 1.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawCentipede(
    ctx: CanvasRenderingContext2D,
    enemy: GameSnapshot['enemies'][number],
    time: number,
    unit: number,
    st: EnemyStyle,
  ): void {
    const segments = 8;
    ctx.save();
    for (let i = segments; i >= 1; i -= 1) {
      const back = (i * 27 + 14) * unit;
      const pos = this.sampleTrail(enemy.id, enemy, back);
      const r = (18 - i * 1.55) * unit;
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(Math.sin(time * 3 + i * 0.8) * 0.25);
      // legs
      ctx.strokeStyle = st.dark;
      ctx.lineWidth = 2 * unit;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.5);
      ctx.lineTo(-r * 0.7, -r * 1.15);
      ctx.moveTo(0, r * 0.5);
      ctx.lineTo(-r * 0.7, r * 1.15);
      ctx.stroke();
      // lantern disc
      const grad = ctx.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.1, 0, 0, r);
      grad.addColorStop(0, i % 2 === 0 ? '#FFD58E' : '#FFE3B8');
      grad.addColorStop(0.6, i % 2 === 0 ? st.accent : '#E8A04C');
      grad.addColorStop(1, st.dark);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = st.dark;
      ctx.lineWidth = 1.6 * unit;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,246,220,0.65)';
      ctx.beginPath();
      ctx.arc(-r * 0.22, -r * 0.24, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawEnemyShape(
    ctx: CanvasRenderingContext2D,
    kind: EnemyKind,
    x: number,
    y: number,
    _rot: number,
    st: EnemyStyle,
    time: number,
    debris: boolean,
    phase: number,
    tNorm: number,
    stoking = false,
    flash = 0,
  ): void {
    void x;
    void y;
    void debris;
    ctx.save();
    ctx.translate(x, y);
    if (kind === 'swallow' || kind === 'crow' || kind === 'falcon' || kind === 'windlord') {
      const big = kind === 'windlord';
      const flap = Math.sin(time * 5.4 + (big ? 1 : 0)) * (big ? 0.025 : 0.045);
      ctx.save();
      ctx.scale(1, 1 + flap);
      let path: Path2D;
      if (kind === 'crow') {
        path = new Path2D(
          'M 31 0 L 8 -6 L -4 -33 L -23 -27 L -14 -8 L -31 -11 L -18 -2 L -27 0 L -18 2 L -31 11 L -14 8 L -23 27 L -4 33 L 8 6 Z',
        );
      } else if (kind === 'falcon') {
        path = new Path2D(
          'M 33 0 L 10 -7 L 2 -41 L -19 -35 L -10 -10 L -29 -14 L -19 -3 L -25 0 L -19 3 L -29 14 L -10 10 L -19 35 L 2 41 L 10 7 Z',
        );
      } else {
        path = new Path2D(
          'M 32 0 L 7 -8 L -10 -34 L -16 -12 L -30 -16 L -20 -4 L -27 0 L -20 4 L -30 16 L -16 12 L -10 34 L 7 8 Z',
        );
      }
      const accent = big ? BOSS_PHASE_ACCENTS[Math.min(phase, 2)] : st.accent;
      const glow = big ? BOSS_PHASE_GLOWS[Math.min(phase, 2)] : st.glow;
      const grad = ctx.createLinearGradient(30, 0, -28, 0);
      if (kind === 'crow') {
        grad.addColorStop(0, '#4A3940');
        grad.addColorStop(0.6, st.paper);
        grad.addColorStop(1, '#211820');
      } else if (kind === 'falcon') {
        grad.addColorStop(0, '#44548A');
        grad.addColorStop(0.6, st.paper);
        grad.addColorStop(1, '#1B2444');
      } else if (big) {
        grad.addColorStop(0, '#FBF7FF');
        grad.addColorStop(0.55, st.paper);
        grad.addColorStop(1, '#CFC3E6');
      } else {
        grad.addColorStop(0, '#F2FAF2');
        grad.addColorStop(0.6, st.paper);
        grad.addColorStop(1, '#BFD8CC');
      }
      ctx.fillStyle = grad;
      ctx.fill(path);
      ctx.strokeStyle = st.dark;
      ctx.lineWidth = big ? 2.6 : 2.0;
      ctx.stroke(path);

      if (kind === 'swallow') {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(2, -12);
        ctx.quadraticCurveTo(-5, -21, -9, -28);
        ctx.moveTo(2, 12);
        ctx.quadraticCurveTo(-5, 21, -9, 28);
        ctx.stroke();
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(12, -4.5, 2, 0, Math.PI * 2);
        ctx.arc(12, 4.5, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(26, 0);
        ctx.lineTo(-14, 0);
        ctx.stroke();
      } else if (kind === 'crow') {
        ctx.strokeStyle = st.accent;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -12);
        ctx.lineTo(-16, -24);
        ctx.moveTo(0, 12);
        ctx.lineTo(-16, 24);
        ctx.moveTo(-8, -10);
        ctx.lineTo(-18, -16);
        ctx.moveTo(-8, 10);
        ctx.lineTo(-18, 16);
        ctx.stroke();
        ctx.fillStyle = '#FFD27A';
        ctx.beginPath();
        ctx.arc(14, 0, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = st.accent;
        ctx.beginPath();
        ctx.moveTo(-18, -12);
        ctx.lineTo(-29, -14);
        ctx.lineTo(-20, -4);
        ctx.closePath();
        ctx.moveTo(-18, 12);
        ctx.lineTo(-29, 14);
        ctx.lineTo(-20, 4);
        ctx.closePath();
        ctx.fill();
        // ember core
        ctx.globalAlpha = 0.5 + 0.3 * Math.sin(time * 9);
        ctx.fillStyle = '#FF8C4C';
        ctx.beginPath();
        ctx.arc(-4, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else if (kind === 'falcon') {
        ctx.strokeStyle = st.accent;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-2, -14);
        ctx.quadraticCurveTo(-12, -26, -14, -33);
        ctx.moveTo(-2, 14);
        ctx.quadraticCurveTo(-12, 26, -14, 33);
        ctx.moveTo(4, -9);
        ctx.lineTo(-6, -16);
        ctx.moveTo(4, 9);
        ctx.lineTo(-6, 16);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(230,238,255,0.75)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(24, 0);
        ctx.lineTo(-20, 0);
        ctx.moveTo(10, -2.5);
        ctx.lineTo(0, -9);
        ctx.moveTo(10, 2.5);
        ctx.lineTo(0, 9);
        ctx.stroke();
        ctx.fillStyle = '#FFD27A';
        ctx.beginPath();
        ctx.arc(15, -3.6, 2.3, 0, Math.PI * 2);
        ctx.arc(15, 3.6, 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = st.accent;
        ctx.beginPath();
        ctx.moveTo(-20, -12);
        ctx.lineTo(-29, -16);
        ctx.lineTo(-22, -4);
        ctx.closePath();
        ctx.moveTo(-20, 12);
        ctx.lineTo(-29, 16);
        ctx.lineTo(-22, 4);
        ctx.closePath();
        ctx.fill();
      } else {
        // boss windlord ornaments
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        const plumes = 3 - Math.min(phase, 2);
        for (let i = 0; i < plumes; i += 1) {
          const off = (i - (plumes - 1) / 2) * 9;
          ctx.strokeStyle = accent;
          ctx.globalAlpha = 0.85;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(-24, off);
          ctx.quadraticCurveTo(-52, off * 1.5 + Math.sin(time * 3 + i) * 5, -78 - i * 4, off * 2 + Math.sin(time * 2.6 + i * 1.4) * 7);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        // wing cloud ticks
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -13);
        ctx.quadraticCurveTo(-10, -24, -13, -31);
        ctx.moveTo(0, 13);
        ctx.quadraticCurveTo(-10, 24, -13, 31);
        ctx.moveTo(-6, -9);
        ctx.lineTo(-17, -19);
        ctx.moveTo(-6, 9);
        ctx.lineTo(-17, 19);
        ctx.stroke();
        // three eye spots across the wings
        for (let i = 0; i < 3; i += 1) {
          const ey = (i - 1) * 10;
          const ex = i === 1 ? 14 : 2;
          const alive = i < 3 - Math.min(phase, 2);
          ctx.fillStyle = alive ? accent : 'rgba(60,50,90,0.35)';
          ctx.beginPath();
          ctx.arc(ex, ey, i === 1 ? 4.2 : 3.2, 0, Math.PI * 2);
          ctx.fill();
          if (alive) {
            ctx.fillStyle = '#FFF6DC';
            ctx.beginPath();
            ctx.arc(ex + 1, ey - 1, 1.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        // cloud collar curls
        ctx.strokeStyle = glow;
        ctx.globalAlpha = 0.8;
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i += 1) {
          ctx.beginPath();
          ctx.arc(-8 - i * 6, 0, 7 - i * 1.4, -Math.PI * 0.7, Math.PI * 0.7);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#FFE9A8';
        ctx.beginPath();
        ctx.arc(20, 0, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (kind === 'centipede') {
      // head kite
      const grad = ctx.createRadialGradient(4, -4, 2, 0, 0, 32);
      grad.addColorStop(0, '#FFE8BE');
      grad.addColorStop(0.55, '#D85A3C');
      grad.addColorStop(1, '#7A2424');
      // antennae
      ctx.strokeStyle = st.dark;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(22, -12);
      ctx.quadraticCurveTo(36, -24 + Math.sin(time * 5) * 4, 46, -14);
      ctx.moveTo(22, 12);
      ctx.quadraticCurveTo(36, 24 + Math.sin(time * 5 + 1) * 4, 46, 14);
      ctx.stroke();
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(32, 0);
      ctx.lineTo(8, -20);
      ctx.lineTo(-14, -24);
      ctx.lineTo(-22, 0);
      ctx.lineTo(-14, 24);
      ctx.lineTo(8, 20);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = st.dark;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      // mandibles
      ctx.fillStyle = st.dark;
      ctx.beginPath();
      ctx.moveTo(24, -6);
      ctx.lineTo(36, -2);
      ctx.lineTo(26, -2);
      ctx.closePath();
      ctx.moveTo(24, 6);
      ctx.lineTo(36, 2);
      ctx.lineTo(26, 2);
      ctx.closePath();
      ctx.fill();
      // eyes
      ctx.fillStyle = '#FFE07A';
      ctx.beginPath();
      ctx.arc(14, -8, 3.4, 0, Math.PI * 2);
      ctx.arc(14, 8, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = st.dark;
      ctx.beginPath();
      ctx.arc(14.8, -8, 1.4, 0, Math.PI * 2);
      ctx.arc(14.8, 8, 1.4, 0, Math.PI * 2);
      ctx.fill();
      // crown mark
      ctx.strokeStyle = '#FFE2A8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-4, -10);
      ctx.lineTo(-10, 0);
      ctx.lineTo(-4, 10);
      ctx.stroke();
    }
    if (!debris && stoking && tNorm > 0.5) {
      ctx.globalAlpha = (tNorm - 0.5) * 0.7;
      ctx.strokeStyle = st.core;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 38, 28, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (flash > 0) {
      ctx.globalAlpha = Math.min(1, flash / 0.28) * 0.5;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawEnemyIntel(ctx: CanvasRenderingContext2D, snapshot: GameSnapshot, enemy: GameSnapshot['enemies'][number], now: number, unit: number): void {
    if (!enemy.alive) return;
    const time = now * 0.001;
    const isBoss = enemy.kind === 'windlord';
    const topY = enemy.y - (isBoss ? 96 : 48) * unit;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const showLabel = !isBoss && enemy.labelTimer > 0;
    // pips
    const pips = Math.max(0, Math.round(enemy.hp / 40));
    const maxPips = Math.max(1, Math.round(enemy.maxHp / 40));
    if (!isBoss) {
      const gap = 9 * unit;
      const startX = enemy.x - ((maxPips - 1) * gap) / 2;
      for (let i = 0; i < maxPips; i += 1) {
        const px = startX + i * gap;
        const py = topY + (showLabel ? 9 : 0) * unit;
        ctx.beginPath();
        ctx.moveTo(px, py - 3.4 * unit);
        ctx.lineTo(px + 3.4 * unit, py);
        ctx.lineTo(px, py + 3.4 * unit);
        ctx.lineTo(px - 3.4 * unit, py);
        ctx.closePath();
        if (i < pips) {
          ctx.fillStyle = ENEMY_STYLES[enemy.kind].core;
          ctx.globalAlpha = 0.95;
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(255,245,230,0.55)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }
    if (showLabel) {
      ctx.font = `600 16px ${SERIF}`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(20,14,26,0.6)';
      ctx.fillStyle = '#FBF1DE';
      ctx.strokeText(enemy.name, enemy.x, topY - 10 * unit);
      ctx.fillText(enemy.name, enemy.x, topY - 10 * unit);
    }
    // 望气：敌方线劲与换气破绽
    if (snapshot.showEnemyIntel) {
      const barW = (isBoss ? 86 : 46) * unit;
      const barH = 5 * unit;
      const bx = enemy.x - barW / 2;
      const by = enemy.y + (isBoss ? 68 : 38) * unit;
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = 'rgba(18,14,26,0.6)';
      roundRectPath(ctx, bx - 1.5, by - 1.5, barW + 3, barH + 3, 3);
      ctx.fill();
      const tn = clamp01(enemy.tension / 100);
      const grad = ctx.createLinearGradient(bx, 0, bx + barW, 0);
      grad.addColorStop(0, '#9ADFD6');
      grad.addColorStop(0.65, '#FFD27A');
      grad.addColorStop(1, '#FF7E5C');
      ctx.fillStyle = grad;
      roundRectPath(ctx, bx, by, Math.max(2, barW * tn), barH, 2.5);
      ctx.fill();
      ctx.globalAlpha = 1;
      if (!enemy.stoking && enemy.kind !== 'falcon') {
        ctx.font = `700 ${14 * unit + 2}px ${SERIF}`;
        ctx.fillStyle = `rgba(255,232,168,${0.78 + 0.2 * Math.sin(time * 8)})`;
        ctx.strokeStyle = 'rgba(26,18,28,0.7)';
        ctx.lineWidth = 3;
        const txt = enemy.kind === 'windlord' ? '换气 · 破绽' : '换气';
        ctx.strokeText(txt, enemy.x, by + 18 * unit);
        ctx.fillText(txt, enemy.x, by + 18 * unit);
        // dashed break ring around kite
        ctx.strokeStyle = `rgba(255,226,150,${0.5 + 0.3 * Math.sin(time * 6)})`;
        ctx.lineWidth = 1.8;
        ctx.setLineDash([7, 8]);
        ctx.lineDashOffset = -time * 20;
        ctx.beginPath();
        ctx.arc(enemy.x, enemy.y, (isBoss ? 88 : 40) * unit, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (enemy.kind === 'falcon' && enemy.state === 'exhaust') {
        ctx.font = `700 ${16}px ${SERIF}`;
        ctx.fillStyle = '#FFE8A8';
        ctx.strokeStyle = 'rgba(26,18,28,0.7)';
        ctx.lineWidth = 3;
        ctx.strokeText('力竭 · 破绽', enemy.x, by + 18 * unit);
        ctx.fillText('力竭 · 破绽', enemy.x, by + 18 * unit);
      }
    }
    ctx.restore();
  }

  private drawBlades(ctx: CanvasRenderingContext2D, snapshot: GameSnapshot, now: number, unit: number): void {
    const time = now * 0.001;
    const W = snapshot.world.width;
    const b = snapshot.world;
    for (const blade of snapshot.blades) {
      if (!blade.active) {
        const k = 1 - blade.warn / blade.warnMax;
        ctx.save();
        ctx.globalAlpha = 0.35 + 0.35 * Math.abs(Math.sin(time * 16));
        ctx.strokeStyle = '#FFD9A2';
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 12]);
        ctx.lineDashOffset = blade.side > 0 ? -time * 60 : time * 60;
        ctx.beginPath();
        ctx.moveTo(12, blade.y);
        ctx.lineTo(W - 12, blade.y);
        ctx.stroke();
        ctx.setLineDash([]);
        // chevrons at the firing edge
        for (let i = 0; i < 3; i += 1) {
          const cx = blade.side > 0 ? 26 + i * 18 : W - 26 - i * 18;
          ctx.globalAlpha = (0.35 + 0.55 * k) * (1 - i * 0.22);
          ctx.strokeStyle = '#FFE3B0';
          ctx.lineWidth = 3;
          ctx.beginPath();
          if (blade.side > 0) {
            ctx.moveTo(cx - 5, blade.y - 12);
            ctx.lineTo(cx + 6, blade.y);
            ctx.lineTo(cx - 5, blade.y + 12);
          } else {
            ctx.moveTo(cx + 5, blade.y - 12);
            ctx.lineTo(cx - 6, blade.y);
            ctx.lineTo(cx + 5, blade.y + 12);
          }
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }
      ctx.save();
      ctx.translate(blade.x, blade.y);
      ctx.scale(blade.side > 0 ? 1 : -1, 1);
      ctx.globalAlpha = 0.85;
      const grad = ctx.createLinearGradient(-34 * unit, 0, 34 * unit, 0);
      grad.addColorStop(0, 'rgba(200,236,255,0)');
      grad.addColorStop(0.4, 'rgba(200,236,255,0.45)');
      grad.addColorStop(1, '#F2FBFF');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(30 * unit, 0);
      ctx.quadraticCurveTo(2 * unit, -32 * unit, -30 * unit, -6 * unit);
      ctx.quadraticCurveTo(6 * unit, -10 * unit, 14 * unit, 0);
      ctx.quadraticCurveTo(6 * unit, 10 * unit, -30 * unit, 6 * unit);
      ctx.quadraticCurveTo(2 * unit, 32 * unit, 30 * unit, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(28 * unit, 0);
      ctx.quadraticCurveTo(2 * unit, -28 * unit, -26 * unit, -6 * unit);
      ctx.stroke();
      // trailing wisps
      ctx.strokeStyle = 'rgba(206,238,255,0.5)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath();
        ctx.moveTo(-24 * unit - i * 10, (i - 1) * 9 * unit);
        ctx.lineTo(-54 * unit - i * 14, (i - 1) * 9 * unit + Math.sin(time * 12 + i) * 3);
        ctx.stroke();
      }
      ctx.restore();
    }
    void b;
  }

  private drawVortex(ctx: CanvasRenderingContext2D, snapshot: GameSnapshot, now: number, unit: number): void {
    const v = snapshot.vortex;
    if (!v) return;
    const time = now * 0.001;
    ctx.save();
    const rad = 190 * unit;
    const grad = ctx.createRadialGradient(v.x, v.y, 8, v.x, v.y, rad);
    grad.addColorStop(0, 'rgba(200,232,255,0.16)');
    grad.addColorStop(0.6, 'rgba(170,206,255,0.06)');
    grad.addColorStop(1, 'rgba(170,206,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(v.x, v.y, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(v.x, v.y);
    ctx.rotate(-time * 1.4);
    ctx.strokeStyle = 'rgba(208,236,255,0.55)';
    ctx.lineWidth = 2;
    for (let arm = 0; arm < 4; arm += 1) {
      ctx.beginPath();
      for (let i = 0; i <= 26; i += 1) {
        const k = i / 26;
        const r = 24 + k * (rad - 24);
        const a = arm * (Math.PI / 2) + k * 2.4;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.globalAlpha = 0.5;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.setLineDash([10, 14]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawAnchorProps(ctx: CanvasRenderingContext2D, snapshot: GameSnapshot, now: number, unit: number): void {
    const time = now * 0.001;
    const p = snapshot.player;
    const ax = p.anchor.x;
    const ay = p.anchor.y;
    ctx.save();
    // player figure & reel
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#241C22';
    ctx.beginPath();
    ctx.ellipse(ax, ay - 8 * unit, 9 * unit, 11 * unit, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ax, ay - 24 * unit, 5.2 * unit, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#241C22';
    ctx.lineWidth = 3 * unit;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ax + 5 * unit, ay - 16 * unit);
    ctx.lineTo(ax + 14 * unit, ay - 24 * unit);
    ctx.stroke();
    // golden reel glint
    ctx.fillStyle = '#FFE1A0';
    ctx.globalAlpha = 0.75 + 0.2 * Math.sin(time * 4);
    ctx.beginPath();
    ctx.arc(ax + 15 * unit, ay - 25 * unit, 3.4 * unit, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // lantern pole beside player
    ctx.fillStyle = '#241C22';
    ctx.fillRect(ax - 32 * unit, ay - 46 * unit, 2.4 * unit, 44 * unit);
    ctx.fillStyle = '#FFC46B';
    ctx.beginPath();
    ctx.arc(ax - 31 * unit, ay - 24 * unit, 4.4 * unit, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.25 + 0.1 * Math.sin(time * 3);
    ctx.beginPath();
    ctx.arc(ax - 31 * unit, ay - 24 * unit, 14 * unit, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // enemy anchor beacons
    for (const e of snapshot.enemies) {
      if (!e.active || e.cutTimer > 0) continue;
      const ex = e.anchor.x;
      const ey = e.anchor.y;
      const st = ENEMY_STYLES[e.kind];
      const boss = e.kind === 'windlord';
      ctx.save();
      ctx.fillStyle = 'rgba(20,16,26,0.85)';
      ctx.fillRect(ex - 1.4 * unit, ey - (boss ? 58 : 38) * unit, 2.8 * unit, (boss ? 52 : 32) * unit);
      const beaconY = ey - (boss ? 58 : 38) * unit;
      const pulse = 0.7 + 0.3 * Math.sin(time * 5 + e.id);
      ctx.fillStyle = boss ? BOSS_PHASE_ACCENTS[Math.min(e.phase, 2)] : st.accent;
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(ex, beaconY, (boss ? 8 : 5) * unit, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.28 * pulse;
      ctx.beginPath();
      ctx.arc(ex, beaconY, (boss ? 24 : 15) * unit, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawClashes(ctx: CanvasRenderingContext2D, snapshot: GameSnapshot, now: number, unit: number): void {
    const time = now * 0.001;
    for (const c of snapshot.clashes) {
      const gauge = c.gauge;
      const win = gauge >= 0;
      const color = win ? '#FFE08A' : '#FF8A72';
      const pulse = 1 + 0.08 * Math.sin(time * 16);
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(pulse, pulse);
      // glow
      ctx.globalAlpha = 0.38;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, 30 * unit, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      // ring
      ctx.strokeStyle = 'rgba(20,14,24,0.6)';
      ctx.lineWidth = 6 * unit;
      ctx.beginPath();
      ctx.arc(0, 0, 24 * unit, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,250,235,0.3)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 24 * unit, 0, Math.PI * 2);
      ctx.stroke();
      // gauge arc
      const mag = clamp01(Math.abs(gauge));
      if (mag > 0.015) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 5 * unit;
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (win) {
          ctx.arc(0, 0, 24 * unit, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * mag);
        } else {
          ctx.arc(0, 0, 24 * unit, -Math.PI / 2, -Math.PI / 2 - Math.PI * 2 * mag, true);
        }
        ctx.stroke();
      }
      // star crossing
      this.drawSparkStar(ctx, 0, 0, (mag > 0.65 ? 15 : 11) * unit, color, time + c.enemyId);
      // strong tug ping
      if (mag > 0.65) {
        ctx.globalAlpha = 0.5 + 0.3 * Math.sin(time * 22);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, (32 + 6 * Math.sin(time * 18)) * unit, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawSparkStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, phase: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(phase * 1.6);
    ctx.fillStyle = '#FFF9E8';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i += 1) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.24);
      ctx.lineTo(r * 0.58, 0);
      ctx.lineTo(0, r * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    for (let i = 0; i < 4; i += 1) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.14);
      ctx.lineTo(r * 0.34, 0);
      ctx.lineTo(0, r * 0.14);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private updateFx(dt: number): void {
    this.shake = Math.max(0, this.shake * Math.exp(-dt * 7) - 1.2 * dt);
    this.flash = Math.max(0, this.flash - dt * 1.8);
    if (this.banner) {
      this.banner.life -= dt;
      if (this.banner.life <= 0) this.banner = null;
    }
    for (const f of this.floats) f.life -= dt;
    this.floats = this.floats.filter((f) => f.life > 0);
    for (const r of this.rings) r.life -= dt;
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      const dr = Math.max(0, 1 - p.drag * dt);
      p.vx *= dr;
      p.vy *= dr;
      p.rot += p.spin * dt;
    }
    if (this.particles.length > 420) this.particles.splice(0, this.particles.length - 420);
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  private drawFx(ctx: CanvasRenderingContext2D, snapshot: GameSnapshot, now: number): void {
    const p = this.paletteFor(snapshot);
    const unit = Math.min(snapshot.world.width, snapshot.world.height) / 760;
    // ongoing particles along tension line / clash sparks
    const time = now * 0.001;
    const player = snapshot.player;
    if (player.alive && player.tension > 64) {
      const k = (player.tension - 64) / 36;
      if (this.rng() < 0.25 + k * 0.55) {
        const tt = this.rng();
        const bx = player.anchor.x + (player.x - player.anchor.x) * tt;
        const by = player.anchor.y + (player.y - player.anchor.y) * tt;
        this.particles.push({
          x: bx,
          y: by,
          vx: (this.rng() - 0.5) * 40,
          vy: -20 - this.rng() * 40,
          life: 0.3 + this.rng() * 0.4,
          maxLife: 0.6,
          size: 1.4 + this.rng() * 2,
          color: player.tension > 88 ? '#FFB066' : '#FFE7A8',
          kind: 'ember',
          rot: 0,
          spin: 0,
          gravity: -12,
          drag: 1.2,
        });
      }
    }
    for (const c of snapshot.clashes) {
      if (this.rng() < 0.8) {
        const ang = this.rng() * Math.PI * 2;
        const sp = 40 + this.rng() * 170;
        this.particles.push({
          x: c.x,
          y: c.y,
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp,
          life: 0.18 + this.rng() * 0.26,
          maxLife: 0.45,
          size: 1.5 + this.rng() * 2,
          color: c.gauge >= 0 ? '#FFE38F' : '#FF9A80',
          kind: 'spark',
          rot: 0,
          spin: 0,
          gravity: 60,
          drag: 2.2,
        });
      }
    }
    // ambient wind petals drifting on lanes
    if (this.rng() < 0.11) {
      const lane = snapshot.lanes[Math.floor(this.rng() * snapshot.lanes.length)];
      if (lane) {
        const pts = catmullRom(lane.points, 8);
        const { lengths, total } = polylineLengths(pts);
        const s = sampleAlong(pts, lengths, total, this.rng());
        this.particles.push({
          x: s.x,
          y: s.y,
          vx: s.tx * 34 * lane.flow + (this.rng() - 0.5) * 16,
          vy: s.ty * 34 * lane.flow + 8,
          life: 1.2 + this.rng() * 1.2,
          maxLife: 2.4,
          size: 2.4 + this.rng() * 2.8,
          color: this.rng() < 0.3 ? p.laneBright : p.lane,
          kind: 'petal',
          rot: this.rng() * Math.PI,
          spin: (this.rng() - 0.5) * 3,
          gravity: 4,
          drag: 0.2,
        });
      }
    }
    for (const ring of this.rings) {
      const k = 1 - ring.life / ring.maxLife;
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.8;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.width * (1 - k * 0.6);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, 8 + ring.radius * k, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    for (const part of this.particles) {
      const alpha = clamp01(part.life / Math.min(0.5, part.maxLife));
      ctx.save();
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.fillStyle = part.color;
      if (part.kind === 'scrap') {
        ctx.translate(part.x, part.y);
        ctx.rotate(part.rot);
        ctx.fillRect(-part.size / 2, -part.size * 0.3, part.size, part.size * 0.6);
      } else if (part.kind === 'petal') {
        ctx.translate(part.x, part.y);
        ctx.rotate(part.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, part.size * 1.5, part.size * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (part.kind === 'spark') {
        ctx.translate(part.x, part.y);
        ctx.beginPath();
        ctx.arc(0, 0, part.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = part.color;
        ctx.globalAlpha *= 0.5;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-part.size * 2.2, 0);
        ctx.lineTo(part.size * 2.2, 0);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(part.x, part.y, part.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    // floating numbers
    for (const f of this.floats) {
      const k = 1 - f.life / f.maxLife;
      const rise = k * 34;
      const alpha = f.life < 0.3 ? f.life / 0.3 : 1;
      const scale = k < 0.15 ? 1 + (0.15 - k) * 2.6 : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(f.x, f.y - rise);
      ctx.scale(scale, scale);
      ctx.font = `700 ${f.size}px ${SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(3, f.size * 0.2);
      ctx.strokeStyle = 'rgba(24,16,24,0.72)';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
    if (this.flash > 0.01) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.6, this.flash * 0.7);
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, snapshot.world.width, snapshot.world.height);
      ctx.restore();
    }
    if (this.banner) {
      const k = 1 - this.banner.life / this.banner.maxLife;
      const appear = Math.min(1, k * 6);
      const fade = this.banner.life < 0.35 ? this.banner.life / 0.35 : 1;
      const W = snapshot.world.width;
      const y = snapshot.world.height * 0.26;
      ctx.save();
      ctx.globalAlpha = appear * fade;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${Math.min(46, W * 0.06) + 6}px ${SERIF}`;
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(18,12,22,0.7)';
      ctx.strokeText(this.banner.title, W / 2, y);
      const g = ctx.createLinearGradient(W / 2 - 120, 0, W / 2 + 120, 0);
      g.addColorStop(0, '#FFF8E6');
      g.addColorStop(0.5, this.banner.color);
      g.addColorStop(1, '#FFF8E6');
      ctx.fillStyle = g;
      ctx.fillText(this.banner.title, W / 2, y);
      ctx.font = `500 ${16}px ${SANS}`;
      ctx.fillStyle = 'rgba(255,244,228,0.88)';
      ctx.strokeStyle = 'rgba(18,12,22,0.55)';
      ctx.lineWidth = 3;
      ctx.strokeText(this.banner.sub, W / 2, y + 38);
      ctx.fillText(this.banner.sub, W / 2, y + 38);
      ctx.restore();
    }
    void unit;
    void time;
  }

  private drawTitleScene(ctx: CanvasRenderingContext2D, world: WorldSize, now: number): void {
    const p = TITLE_PALETTE;
    const unit = Math.min(world.width, world.height) / 760;
    const t = now * 0.001;
    const W = world.width;
    const H = world.height;
    this.drawClouds(ctx, world, p, 'title', now);

    // decorative kites & lines
    const heroX = world.landscape ? 0.77 : 0.72;
    const heroY = world.landscape ? 0.35 : 0.31;
    const rivalX = world.landscape ? 0.56 : 0.27;
    const rivalY = world.landscape ? 0.2 : 0.44;
    const k1 = {
      x: W * (heroX + 0.04 * Math.sin(t * 0.31)),
      y: H * (heroY + 0.05 * Math.sin(t * 0.46 + 0.8)),
    };
    const k1v = {
      x: W * 0.04 * 0.31 * Math.cos(t * 0.31),
      y: H * 0.05 * 0.46 * Math.cos(t * 0.46 + 0.8),
    };
    const k1Head = Math.atan2(k1v.y, k1v.x);
    const k2 = {
      x: W * (rivalX + 0.045 * Math.sin(t * 0.27 + 2.1)),
      y: H * (rivalY + 0.05 * Math.sin(t * 0.41 + 0.2)),
    };
    const k2v = {
      x: W * 0.045 * 0.27 * Math.cos(t * 0.27 + 2.1),
      y: H * 0.05 * 0.41 * Math.cos(t * 0.41 + 0.2),
    };
    const k2Head = Math.atan2(k2v.y, k2v.x);
    const k3 = {
      x: W * (world.landscape ? 0.91 : 0.84) + W * 0.02 * Math.sin(t * 0.23 + 4),
      y: H * (world.landscape ? 0.14 : 0.2) + H * 0.03 * Math.sin(t * 0.37 + 1.4),
    };
    const a1 = { x: W * (world.landscape ? 0.42 : 0.12), y: H * 0.95 };
    const a2 = { x: W * 0.88, y: H * 0.94 };
    const a3 = { x: W * 0.54, y: H * 0.95 };

    this.drawSilkLine(ctx, a1, k1, 78, t, { core: '#FFE9A8', glow: '#F5B94E', width: 2.2 * unit, alpha: 0.9, seed: 1 });
    this.drawSilkLine(ctx, a2, k2, 66, t, { core: '#FFD1C0', glow: '#D85A44', width: 2 * unit, alpha: 0.85, seed: 2 });
    this.drawSilkLine(ctx, a3, k3, 40, t, { core: '#FFF0D6', glow: '#E1B76A', width: 1.5 * unit, alpha: 0.6, seed: 3 });

    const cross = segmentIntersection(a1, k1, a2, k2);
    if (cross) {
      ctx.save();
      ctx.translate(cross.x, cross.y);
      ctx.globalAlpha = 0.55 + 0.3 * Math.sin(t * 5);
      this.drawSparkStar(ctx, 0, 0, 12 * unit, '#FFE4A0', t);
      ctx.restore();
    }

    // small distant kite
    ctx.save();
    ctx.translate(k3.x, k3.y);
    ctx.rotate(-0.5 + 0.2 * Math.sin(t * 0.5));
    ctx.scale(unit * 0.5, unit * 0.5);
    ctx.globalAlpha = 0.7;
    this.drawEnemyShape(ctx, 'swallow', 0, 0, 0, ENEMY_STYLES.swallow, t, false, 0, 0.4);
    ctx.restore();

    // hero kite (player swallow)
    this.drawRibbons(ctx, k1.x, k1.y, k1Head, t, 2.4, ['#F4C658', '#D2583C'], 150 * unit, 4 * unit, 0.95, 13 * unit);
    ctx.save();
    ctx.translate(k1.x, k1.y);
    ctx.rotate(k1Head);
    ctx.scale(unit * 1.55, unit * 1.55);
    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = '#FFD77A';
    ctx.beginPath();
    ctx.ellipse(-2, 0, 46, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(32, 0);
    ctx.lineTo(7, -8);
    ctx.lineTo(-10, -34);
    ctx.lineTo(-16, -12);
    ctx.lineTo(-30, -16);
    ctx.lineTo(-20, -4);
    ctx.lineTo(-27, 0);
    ctx.lineTo(-20, 4);
    ctx.lineTo(-30, 16);
    ctx.lineTo(-16, 12);
    ctx.lineTo(-10, 34);
    ctx.lineTo(7, 8);
    ctx.closePath();
    const grad = ctx.createLinearGradient(30, 0, -26, 0);
    grad.addColorStop(0, '#FFF8E4');
    grad.addColorStop(0.55, '#F7E6C2');
    grad.addColorStop(1, '#E7C68F');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#33241E';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = '#C7482F';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, -12);
    ctx.quadraticCurveTo(-6, -22, -10, -29);
    ctx.moveTo(2, 12);
    ctx.quadraticCurveTo(-6, 22, -10, 29);
    ctx.stroke();
    ctx.fillStyle = '#D8543A';
    ctx.beginPath();
    ctx.moveTo(-16, -14);
    ctx.lineTo(-28, -15);
    ctx.lineTo(-21, -6);
    ctx.closePath();
    ctx.moveTo(-16, 14);
    ctx.lineTo(-28, 15);
    ctx.lineTo(-21, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#33241E';
    ctx.beginPath();
    ctx.arc(12, -4.5, 2, 0, Math.PI * 2);
    ctx.arc(12, 4.5, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // rival kite (crow)
    this.drawRibbons(ctx, k2.x, k2.y, k2Head, t, 5.1, ['#D6543C', '#FFB394'], 112 * unit, 3.4 * unit, 0.85, 10 * unit);
    ctx.save();
    ctx.translate(k2.x, k2.y);
    ctx.rotate(k2Head);
    ctx.scale(unit * 1.25, unit * 1.25);
    this.drawEnemyShape(ctx, 'crow', 0, 0, 0, ENEMY_STYLES.crow, t, false, 0, 0.7);
    ctx.restore();

    // drifting embers / petals
    for (let i = 0; i < 12; i += 1) {
      const px = ((i * 173.3 + t * (12 + i * 2)) % (W + 80)) - 40;
      const py = H * (0.22 + ((i * 37) % 60) / 100) + Math.sin(t * 0.8 + i) * 18;
      ctx.save();
      ctx.globalAlpha = 0.25 + 0.25 * Math.sin(t * 1.2 + i * 1.7);
      ctx.fillStyle = i % 3 === 0 ? '#FFE7A8' : '#F3C7A8';
      ctx.beginPath();
      ctx.ellipse(px, py, 5 * unit, 2 * unit, t * 0.3 + i, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  draw(snapshot: GameSnapshot | null, nowMs: number): void {
    const ctx = this.ctx;
    const dt = Math.min(0.05, Math.max(0, (nowMs - this.lastNow) / 1000 || 0));
    this.lastNow = nowMs;
    this.updateFx(dt);

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssW, this.cssH);

    if (!snapshot) {
      const world = computeWorld(this.cssW, this.cssH);
      const scale = Math.min(this.cssW / world.width, this.cssH / world.height);
      const offX = (this.cssW - world.width * scale) / 2;
      const offY = (this.cssH - world.height * scale) / 2;
      const p = TITLE_PALETTE;
      ctx.fillStyle = p.skyTop;
      ctx.fillRect(0, 0, this.cssW, this.cssH);
      ctx.save();
      ctx.setTransform(this.dpr * scale, 0, 0, this.dpr * scale, this.dpr * offX, this.dpr * offY);
      const back = this.buildBackdrop(world, p, 'title', scale * this.dpr);
      ctx.drawImage(back, 0, 0, world.width, world.height);
      this.drawTitleScene(ctx, world, nowMs);
      ctx.restore();
      return;
    }

    const world = snapshot.world;
    const p = this.paletteFor(snapshot);
    const unit = Math.min(world.width, world.height) / 760;
    const scale = Math.min(this.cssW / world.width, this.cssH / world.height);
    const offX = (this.cssW - world.width * scale) / 2;
    const offY = (this.cssH - world.height * scale) / 2;
    ctx.fillStyle = p.roof;
    ctx.fillRect(0, 0, this.cssW, this.cssH);
    const shakeX = Math.sin(nowMs * 0.093) * this.shake;
    const shakeY = Math.cos(nowMs * 0.117) * this.shake;
    ctx.save();
    ctx.setTransform(
      this.dpr * scale,
      0,
      0,
      this.dpr * scale,
      this.dpr * (offX + shakeX),
      this.dpr * (offY + shakeY),
    );
    ctx.beginPath();
    ctx.rect(-4, -4, world.width + 8, world.height + 8);
    ctx.clip();
    const paletteKey = `p${snapshot.palette}`;
    const back = this.buildBackdrop(world, p, paletteKey, scale * this.dpr);
    ctx.drawImage(back, 0, 0, world.width, world.height);
    this.updateTrails(snapshot);
    this.drawClouds(ctx, world, p, paletteKey, nowMs);
    this.drawLanes(ctx, snapshot, nowMs);
    this.drawVortex(ctx, snapshot, nowMs, unit);
    this.drawAnchorProps(ctx, snapshot, nowMs, unit);

    // enemy lines
    const time = snapshot.time;
    for (const e of snapshot.enemies) {
      if (!e.alive) continue;
      const st = ENEMY_STYLES[e.kind];
      const accent = e.kind === 'windlord' ? BOSS_PHASE_ACCENTS[Math.min(e.phase, 2)] : st.accent;
      const core = e.kind === 'windlord' ? BOSS_PHASE_ACCENTS[Math.min(e.phase, 2)] : st.core;
      const dim = e.state === 'exhaust' ? 0.35 : !e.stoking && e.kind !== 'windlord' ? 0.62 : 1;
      const wMul = e.kind === 'windlord' ? 1.7 : 1;
      this.drawSilkLine(ctx, e.anchor, { x: e.x, y: e.y }, e.tension, time, {
        core,
        glow: accent,
        width: 1.9 * wMul * unit,
        alpha: 0.88 * dim,
        hot: e.stoking && e.tension > 78,
        seed: e.id * 1.9,
      });
    }
    // player line
    const pl = snapshot.player;
    if (pl.alive) {
      const hot = pl.tension > 88;
      this.drawSilkLine(ctx, pl.anchor, { x: pl.x, y: pl.y }, pl.tension, time, {
        core: hot ? '#FFFFFF' : '#FFE9A8',
        glow: hot ? '#FF8450' : '#FFC44E',
        width: 2.3 * unit,
        alpha: 1,
        hot,
        seed: 0.7,
      });
    }

    // kites
    for (const e of snapshot.enemies) {
      this.drawEnemyKite(ctx, snapshot, e, nowMs, unit);
    }
    this.drawPlayerKite(ctx, snapshot, nowMs, unit);
    this.drawBlades(ctx, snapshot, nowMs, unit);

    // gauges & labels
    for (const e of snapshot.enemies) {
      this.drawEnemyIntel(ctx, snapshot, e, nowMs, unit);
    }
    this.drawClashes(ctx, snapshot, nowMs, unit);
    this.drawFx(ctx, snapshot, nowMs);
    ctx.restore();
  }

  dispose(): void {
    this.particles = [];
    this.floats = [];
    this.rings = [];
    this.trails.clear();
    this.cloudSprites.clear();
    this.backdrop = null;
  }
}
