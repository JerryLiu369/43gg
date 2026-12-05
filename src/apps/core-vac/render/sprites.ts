/** Hand-drawn pixel art, written as strings and baked into small canvases once. */
import type { EnemyKind } from '../game/types.ts';

const INK: Record<string, string> = {
  K: '#140d1f',
  Y: '#ffd53e',
  y: '#d6940c',
  C: '#9ff6ff',
  c: '#2cb4dc',
  S: '#ffc9a0',
  O: '#ff7b22',
  o: '#bd4c17',
  W: '#fff6e0',
  D: '#4b3b66',
  T: '#aab6cc',
  t: '#69758e',
  G: '#72e65f',
  g: '#3da93f',
  h: '#d4ffbe',
  E: '#ffffff',
  P: '#0f2418',
  V: '#9d75e0',
  v: '#5e40a0',
  R: '#ff4a6e',
  N: '#33c4b0',
  n: '#1b7a76',
  Z: '#ffa23f',
  Q: '#ff566a',
  q: '#b32e4b',
  I: '#f6e7c8',
  i: '#c6ae8c',
  A: '#acdd3c',
  a: '#689222',
  s: '#eaff8c',
  r: '#ffd23a',
  F: '#ff8a1f',
  f: '#ffe066',
  x: '#d1381c',
  J: '#57313d',
  j: '#2e1822',
  L: '#ff6a1f',
  l: '#ffbd38',
  U: '#c6f6ff',
  u: '#62bdea',
  H: '#e0ba52',
  d: '#a5822c',
  p: '#865c36',
};

type Frames = ReadonlyArray<ReadonlyArray<string>>;

const JANITOR_TOP = [
  '....KKKK...',
  '...KYYYYK..',
  '..KYYWYYYK.',
  '..KyyyyyyyK',
  '...KSKCCCK.',
  '.KKKSKcCCK.',
  'KTTKKSSSK..',
  'KTMTKOOOOK.',
  'KTMTKOWWOK.',
  'KTMTKOOOOK.',
  'KtttKooooK.',
  '.KKKKDDDK..',
];

export const JANITOR: Frames = [
  [...JANITOR_TOP, '....KOKOK..', '....KDKDK..', '...KDDKDDK.'],
  [...JANITOR_TOP, '...KOOKOOK.', '..KOK..KOK.', '.KDDK..KDDK'],
  [...JANITOR_TOP, '....KOOK...', '....KOOK...', '...KDDDDK..'],
  [...JANITOR_TOP, '...KOKKOK..', '..KDDKKDDK.', '...........'],
];

export interface ArtDef {
  frames: Frames;
  /** Characters that also glow in the dark. */
  glow: string;
}

export const ART: Record<EnemyKind, ArtDef> = {
  slime: {
    glow: '',
    frames: [
      ['....KKKK...', '..KKGGGGKK.', '.KGhGGGGGGK', '.KhEPGGEPGK', 'KGGEPGGEPGK', 'KGGGGGGGGGK', 'KggGKKKGggK', '.KKKKKKKKK.'],
      ['...........', '...KKKKK...', '.KKGGGGGKK.', 'KGhEPGEPGGK', 'KGhEPGEPGGK', 'KGGGGGGGGGK', 'KgggKKKgggK', 'KKKKKKKKKKK'],
      ['...KKKKK...', '..KGhGGGK..', '.KGhEPGEPK.', '.KGGEPGEPK.', '.KGGGGGGGK.', '.KGGKKKGGK.', '..KgggggK..', '...KKKKK...'],
    ],
  },
  bat: {
    glow: 'R',
    frames: [
      ['KK.........KK', 'KvK..K.K..KvK', 'KvvKKVKVKKvvK', '.KvvVVVVVvvK.', '..KKVRVRVKK..', '....KVVVK....', '.....KWK.....', '.............'],
      ['.....K.K.....', '....KVKVK....', '..KKVVVVVKK..', '.KvvVRVRVvvK.', 'KvvKKVVVKKvvK', 'KvK..KWK..KvK', 'KK.........KK', '.............'],
    ],
  },
  beetle: {
    glow: 'R',
    frames: [
      ['....KKKKK....', '..KKNNNNNKK..', '.KNNhNNnNNNK.', 'KNNhNNNnNNNKZ', 'KNNNNNNnNNKZZ', 'KnnnnnnnnKRK.', '.KKKKKKKKKK..', '.K.K..K..K...', 'K..K..K...K..'],
      ['....KKKKK....', '..KKNNNNNKK..', '.KNNhNNnNNNK.', 'KNNhNNNnNNNKZ', 'KNNNNNNnNNKZZ', 'KnnnnnnnnKRK.', '.KKKKKKKKKK..', '..KK..KK..K..', '..K...K...K..'],
    ],
  },
  shroom: {
    glow: '',
    frames: [
      ['...KKKKK...', '.KKQQQQQKK.', 'KQQWWQQQQQK', 'KQQWWQQQWWK', 'KqQQQQQQWqK', 'KKqqqqqqqKK', '..KIIIIIK..', '..KIKIKIK..', '..KIIIIIK..', '..KIKKKIK..', '..KiIIIiK..', '.KiiKKKiiK.', '.KKK...KKK.'],
      ['.KKKKKKKKK.', 'KQQQQQQQQQK', 'KQWWWQQQQQK', 'KQWWWQQWWWK', 'KQQQQQQWWQK', 'KqqqqqqqqqK', '.KKIIIIIKK.', '..KKKIKKK..', '..KIIIIIK..', '..KIKKKIK..', '..KiKKKiK..', '.KiiIIIiiK.', '.KKK...KKK.'],
    ],
  },
  toad: {
    glow: 'r',
    frames: [
      ['.KKK.....KKK.', 'KrKrK...KrKrK', 'KrrrKKKKKrrrK', '.KAAAAAAAAAK.', 'KAAaAAAAAaAAK', 'KAKKKKKKKKKAK', 'KAsssssssssAK', 'KaAsssssssAaK', 'KaaKaaaaaKaaK', '.KKK.KKK.KKK.'],
      ['.KKK.....KKK.', 'KrKrK...KrKrK', 'KrrrKKKKKrrrK', 'KAAAAAAAAAAAK', 'KAKKKKKKKKKAK', 'KKssssssssssK', 'KssssssssssaK', 'KsssssssssssK', 'KaKsssssssKaK', '.KKKKKKKKKKK.'],
    ],
  },
  imp: {
    glow: 'Ffx',
    frames: [
      ['....x....', '..K.F.K..', '..KFFFK..', '.xFFfFFx.', '.FfKfKfF.', '.FfffffF.', 'xFfKKKfFx', '.FFfffFF.', '..xFFFx..', '...xFx...', '....x....', '....x....'],
      ['...x.....', '..K.x.K..', '..KFFFK..', 'x.FFfFF.x', '.FfKfKfF.', '.FfffffF.', '.FfKKKfF.', 'xFFfffFFx', '..xFFFx..', '....Fx...', '...x.....', '.........'],
    ],
  },
  slug: {
    glow: 'Ll',
    frames: [
      ['.....KKKKK.....', '...KKJJLJJKK...', '..KJJLJJJLJJK..', '.KJLJJJLJJJLJKK', 'KJJJJLJJJJLJJJK', 'KjLjjjjLjjjjKlK', 'KllllllllllllKK', 'KLLLLLLLLLLLLLK', '.KKKKKKKKKKKKK.'],
      ['...............', '....KKKKKKK....', '..KKJLJJJLJKK..', '.KJJJJLJJJJJJK.', 'KJLJJJJJLJJLJKK', 'KjjjLjjjjjLjKlK', 'KlllllllllllllK', 'KLLLLLLLLLLLLLK', '.KKKKKKKKKKKKK.'],
    ],
  },
  wisp: {
    glow: 'UuE',
    frames: [
      ['....KK....', '...KUUK...', '..KUEUuK..', '.KUEUUUuK.', 'KUUKUUKUuK', 'KUUKUUKUuK', '.KUUUUUuK.', '..KUKKuK..', '...KUuK...', '....KK....'],
      ['....KK....', '...KUUK...', '..KUUEuK..', '.KUUEUUuK.', 'KUKKUUKKuK', 'KUUUUUUUuK', '.KUUKKUuK.', '..KUUUuK..', '...KUuK...', '....KK....'],
    ],
  },
  dummy: {
    glow: '',
    frames: [
      ['...KKK...', '..KHHHK..', '..KHKHK..', '..KHHHK..', '.KKKKKKK.', 'KHdRRRdHK', 'KHRWWWRHK', 'KHRWRWRHK', 'KHRWWWRHK', '.KdRRRdK.', '..KKpKK..', '...KpK...', '..KpppK..'],
    ],
  },
};

export type Tint = 'none' | 'flash' | 'oil' | 'frozen' | 'wind';

function shade(hex: string, tint: Tint, ch: string): string {
  if (tint === 'none') return hex;
  if (tint === 'flash') return '#ffffff';
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const mix = (tr: number, tg: number, tb: number, k: number) => `rgb(${Math.round(r + (tr - r) * k)},${Math.round(g + (tg - g) * k)},${Math.round(b + (tb - b) * k)})`;
  if (tint === 'oil') return ch === 'K' ? hex : mix(52, 24, 74, 0.58);
  if (tint === 'frozen') return mix(178, 238, 255, ch === 'K' ? 0.4 : 0.72);
  return ch === 'K' ? '#ff5a3c' : mix(255, 240, 200, 0.42);
}

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  return c;
}

export function context(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

export class SpriteBank {
  private cache = new Map<string, HTMLCanvasElement>();

  private bake(rows: ReadonlyArray<string>, flip: boolean, tint: Tint, only: string | null, window: string): HTMLCanvasElement {
    const w = Math.max(...rows.map((r) => r.length));
    const c = makeCanvas(w, rows.length);
    const ctx = context(c);
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const ch = row[x]!;
        if (ch === '.' || (only !== null && !only.includes(ch))) continue;
        const ink = ch === 'M' ? window : INK[ch];
        if (!ink) continue;
        ctx.fillStyle = ch === 'M' && tint !== 'flash' ? ink : shade(ink, tint, ch);
        ctx.fillRect(flip ? w - 1 - x : x, y, 1, 1);
      }
    });
    return c;
  }

  private get(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
    let c = this.cache.get(key);
    if (!c) this.cache.set(key, (c = make()));
    return c;
  }

  enemy(kind: EnemyKind, frame: number, flip: boolean, tint: Tint): HTMLCanvasElement {
    const f = ART[kind].frames;
    const i = frame % f.length;
    return this.get(`e${kind}${i}${flip}${tint}`, () => this.bake(f[i]!, flip, tint, null, '#000000'));
  }

  enemyGlow(kind: EnemyKind, frame: number, flip: boolean): HTMLCanvasElement | null {
    const def = ART[kind];
    if (!def.glow) return null;
    const i = frame % def.frames.length;
    return this.get(`g${kind}${i}${flip}`, () => this.bake(def.frames[i]!, flip, 'none', def.glow, '#000000'));
  }

  /** `window` is the colour showing through the backpack's sight glass. */
  janitor(frame: number, flip: boolean, tint: Tint, window: string): HTMLCanvasElement {
    return this.get(`j${frame}${flip}${tint}${window}`, () => this.bake(JANITOR[frame]!, flip, tint, null, window));
  }
}

export function disc(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string): void {
  ctx.fillStyle = color;
  const x0 = Math.round(cx);
  const y0 = Math.round(cy);
  const R = Math.max(0, Math.round(r));
  for (let dy = -R; dy <= R; dy++) {
    const w = Math.floor(Math.sqrt(R * R + R * 0.7 - dy * dy));
    ctx.fillRect(x0 - w, y0 + dy, w * 2 + 1, 1);
  }
}

export function line(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string, thick = 1): void {
  ctx.fillStyle = color;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  const half = (thick - 1) / 2;
  for (let i = 0; i <= n; i++) {
    ctx.fillRect(Math.round(x0 + ((x1 - x0) * i) / n - half), Math.round(y0 + ((y1 - y0) * i) / n - half), thick, thick);
  }
}
