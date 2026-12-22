// 全部剪影都用代码画。约定：原点在影子顶边左端，y=0 就是能站的那条线，装饰只往下长。
// 剪影是深色皮影，挖空的地方透光，再垫一层有色薄皮。

export type Palette = {
  /** 灯心、光圈中段、光圈外沿、光照不到的地方 */
  core: string; mid: string; edge: string; dark: string;
  /** 影子的颜色和透光的彩皮 */
  ink: string; glass: [string, string, string];
  /** 远景薄纸 */
  far: string;
};

type Ctx = CanvasRenderingContext2D;
type Path = (c: Ctx) => void;

export function seeded(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = Math.PI * 2;

function pen(c: Ctx, p: Palette) {
  const shape = (path: Path, color = p.ink) => {
    c.fillStyle = color;
    c.beginPath();
    path(c);
    c.fill();
  };
  const line = (path: Path, width: number, color = p.ink) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    path(c);
    c.stroke();
  };
  /** 挖空，再垫彩皮 */
  const cut = (path: Path, tint?: string, alpha = 0.8) => {
    c.save();
    c.globalCompositeOperation = 'destination-out';
    shape(path, '#000');
    c.restore();
    if (tint) {
      c.save();
      c.globalAlpha = alpha;
      shape(path, tint);
      c.restore();
    }
  };
  return { shape, line, cut };
}

const box = (x: number, y: number, w: number, h: number, r = 0): Path => c => c.roundRect(x, y, w, h, r);
const disc = (x: number, y: number, r: number, ry = r, a = 0): Path => c => { c.moveTo(x + r * Math.cos(a), y + r * Math.sin(a)); c.ellipse(x, y, r, ry, a, 0, TAU); };
const poly = (...pts: number[]): Path => c => {
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
};
/** 柳叶形的刻口，皮影最常见的一刀 */
const leaf = (x: number, y: number, len: number, wide: number, a: number): Path => c => {
  const dx = Math.cos(a) * len, dy = Math.sin(a) * len;
  const nx = -Math.sin(a) * wide, ny = Math.cos(a) * wide;
  c.moveTo(x, y);
  c.quadraticCurveTo(x + dx / 2 + nx, y + dy / 2 + ny, x + dx, y + dy);
  c.quadraticCurveTo(x + dx / 2 - nx, y + dy / 2 - ny, x, y);
};
const flower = (x: number, y: number, r: number, n = 6): Path => c => {
  for (let i = 0; i < n; i++) leaf(x, y, r, r * 0.42, i / n * TAU + 0.3)(c);
};

type Draw = (c: Ctx, w: number, h: number, p: Palette) => void;

export const ART: Record<string, Draw> = {
  boat(c, w, h, p) {
    const { shape, cut, line } = pen(c, p);
    shape(g => {
      g.moveTo(0, 0); g.lineTo(w, 0);
      g.quadraticCurveTo(w * 0.93, h * 0.92, w * 0.72, h);
      g.lineTo(w * 0.28, h);
      g.quadraticCurveTo(w * 0.07, h * 0.92, 0, 0);
    });
    cut(box(w * 0.09, h * 0.2, w * 0.82, h * 0.07, 2), p.glass[1]);
    const n = Math.round(w / 34);
    for (let i = 0; i < n; i++) {
      const x = w * 0.2 + (i + 0.5) * w * 0.6 / n;
      cut(flower(x, h * 0.58, h * 0.2, 5), p.glass[i % 2 ? 0 : 2]);
    }
    line(g => { g.moveTo(w * 0.5, h); g.lineTo(w * 0.5, h * 1.5); }, 2);
    shape(disc(w * 0.5, h * 1.72, h * 0.2, h * 0.27));
    cut(disc(w * 0.5, h * 1.72, h * 0.12, h * 0.18), p.glass[0], 0.95);
  },
  stool(c, w, h, p) {
    const { shape, cut } = pen(c, p);
    shape(box(0, 0, w, h * 0.16, 4));
    shape(poly(w * 0.1, h * 0.1, w * 0.2, h * 0.1, w * 0.13, h, w * 0.04, h));
    shape(poly(w * 0.9, h * 0.1, w * 0.8, h * 0.1, w * 0.87, h, w * 0.96, h));
    shape(g => {
      g.moveTo(w * 0.14, h * 0.14); g.lineTo(w * 0.86, h * 0.14); g.lineTo(w * 0.84, h * 0.5);
      g.quadraticCurveTo(w * 0.72, h * 0.3, w * 0.6, h * 0.46);
      g.quadraticCurveTo(w * 0.5, h * 0.6, w * 0.4, h * 0.46);
      g.quadraticCurveTo(w * 0.28, h * 0.3, w * 0.16, h * 0.5);
    });
    cut(flower(w * 0.5, h * 0.33, h * 0.12, 6), p.glass[0]);
    cut(leaf(w * 0.42, h * 0.28, -w * 0.18, h * 0.05, 0), p.glass[1]);
    cut(leaf(w * 0.58, h * 0.28, w * 0.18, h * 0.05, 0), p.glass[1]);
    shape(box(w * 0.1, h * 0.74, w * 0.8, h * 0.06));
  },
  books(c, w, h, p) {
    const { shape, cut } = pen(c, p);
    const r = seeded(7);
    let y = 0;
    for (let i = 0; i < 5; i++) {
      const bh = h * 0.2;
      const inset = i === 0 ? 0 : r() * w * 0.12;
      const bw = i === 0 ? w : w * (0.8 + r() * 0.1);
      shape(box(inset, y, bw, bh - 1.5, 3));
      cut(box(inset + bw * 0.06, y + bh * 0.28, bw * 0.05, bh * 0.36), p.glass[i % 3]);
      cut(box(inset + bw * 0.14, y + bh * 0.42, bw * 0.55, bh * 0.1), p.glass[1], 0.5);
      if (i % 2) cut(leaf(inset + bw * 0.76, y + bh * 0.45, bw * 0.16, bh * 0.22, 0), p.glass[2]);
      y += bh;
    }
  },
  umbrella(c, w, h, p) {
    const { shape, cut, line } = pen(c, p);
    // 倒扣着挂的伞，伞面朝下，正好托人
    shape(g => {
      g.moveTo(0, 0); g.lineTo(w, 0);
      g.quadraticCurveTo(w * 0.86, h * 0.62, w * 0.5, h * 0.78);
      g.quadraticCurveTo(w * 0.14, h * 0.62, 0, 0);
    });
    for (let i = 0; i < 6; i++) {
      const a = 0.08 + i * 0.14;
      cut(g => {
        g.moveTo(w * (a + 0.012), h * 0.13); g.lineTo(w * (a + 0.118), h * 0.13);
        g.lineTo(w * (0.5 + (a + 0.1 - 0.5) * 0.35), h * 0.6);
        g.lineTo(w * (0.5 + (a + 0.03 - 0.5) * 0.35), h * 0.6);
      }, p.glass[i % 2 ? 0 : 1], 0.85);
    }
    line(g => { g.moveTo(w * 0.5, h * 0.7); g.lineTo(w * 0.5, h * 1.35); g.quadraticCurveTo(w * 0.5, h * 1.55, w * 0.56, h * 1.5); }, 4);
  },
  comb(c, w, h, p) {
    const { shape, cut } = pen(c, p);
    shape(g => { g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w * 0.97, h * 0.46); g.lineTo(w * 0.03, h * 0.46); });
    const n = Math.round(w / 9);
    for (let i = 0; i <= n; i++) shape(poly(w * 0.03 + i * w * 0.94 / n - 2, h * 0.4, w * 0.03 + i * w * 0.94 / n + 2, h * 0.4, w * 0.03 + i * w * 0.94 / n, h * (i % n ? 1 : 1.08)));
    for (let i = 0; i < 5; i++) cut(i % 2 ? disc(w * (0.18 + i * 0.16), h * 0.23, h * 0.07) : flower(w * (0.18 + i * 0.16), h * 0.23, h * 0.14, 6), p.glass[i % 3]);
  },
  roof(c, w, h, p) {
    const { shape, cut, line } = pen(c, p);
    shape(g => {
      g.moveTo(w * 0.06, 0); g.lineTo(w * 0.94, 0);
      g.quadraticCurveTo(w * 0.96, h * 0.4, w * 1.06, h * 0.52);
      g.lineTo(w * 1.02, h * 0.62); g.lineTo(-w * 0.02, h * 0.62); g.lineTo(-w * 0.06, h * 0.52);
      g.quadraticCurveTo(w * 0.04, h * 0.4, w * 0.06, 0);
    });
    shape(box(0, 0, w, h * 0.09, 3));
    for (let i = 0; i < 9; i++) cut(leaf(w * (0.12 + i * 0.095), h * 0.2, h * 0.32, w * 0.012, Math.PI / 2 + (4 - i) * 0.05), p.glass[1], 0.6);
    shape(box(w * 0.12, h * 0.6, w * 0.76, h * 0.42));
    for (let i = 0; i < 4; i++) cut(box(w * (0.17 + i * 0.175), h * 0.68, w * 0.12, h * 0.26, 2), p.glass[i === 2 ? 0 : 2], i === 2 ? 0.95 : 0.55);
    for (let i = 0; i < 4; i++) line(g => { g.moveTo(w * (0.23 + i * 0.175), h * 0.66); g.lineTo(w * (0.23 + i * 0.175), h * 0.96); }, 2);
  },
  cloud(c, w, h, p) {
    const { shape, cut } = pen(c, p);
    shape(g => {
      g.moveTo(0, 0); g.lineTo(w, 0);
      g.bezierCurveTo(w * 1.04, h * 0.5, w * 0.86, h * 0.7, w * 0.76, h * 0.52);
      g.bezierCurveTo(w * 0.74, h * 1.05, w * 0.48, h * 1.1, w * 0.45, h * 0.62);
      g.bezierCurveTo(w * 0.36, h * 0.98, w * 0.16, h * 0.86, w * 0.2, h * 0.5);
      g.bezierCurveTo(w * 0.06, h * 0.66, -w * 0.04, h * 0.4, 0, 0);
    });
    for (const [x, y, s] of [[0.14, 0.26, 1], [0.6, 0.5, 1.5], [0.86, 0.26, 0.9], [0.36, 0.34, 1.1]]) {
      cut(g => {
        const r = h * 0.17 * s;
        g.arc(w * x, h * y, r, 0.4, 5.2); g.arc(w * x + r * 0.2, h * y, r * 0.56, 5.0, 0.4, true);
      }, p.glass[1], 0.75);
    }
  },
  branch(c, w, h, p) {
    const { shape, cut } = pen(c, p);
    shape(g => {
      g.moveTo(0, 0); g.lineTo(w, 0);
      g.quadraticCurveTo(w * 0.8, h * 0.2, w * 0.55, h * 0.17);
      g.quadraticCurveTo(w * 0.25, h * 0.14, 0, h * 0.3);
    });
    const r = seeded(Math.round(w));
    const n = Math.round(w / 15);
    for (let i = 0; i < n; i++) {
      const x = w * (0.04 + i / n * 0.92);
      const len = h * (0.45 + r() * 0.45);
      const a = Math.PI / 2 + (r() - 0.5) * 1.3;
      shape(leaf(x, h * 0.08, len, len * 0.3, a));
      if (i % 2) cut(leaf(x + Math.cos(a) * len * 0.25, h * 0.08 + Math.sin(a) * len * 0.25, len * 0.55, len * 0.07, a), p.glass[i % 3], 0.85);
    }
  },
  bench(c, w, h, p) {
    const { shape, cut } = pen(c, p);
    shape(box(0, 0, w, h * 0.2, 3));
    for (const x of [0.1, 0.82]) {
      shape(g => { g.moveTo(w * x, h * 0.15); g.lineTo(w * (x + 0.08), h * 0.15); g.quadraticCurveTo(w * (x + 0.03), h * 0.6, w * (x + 0.1), h); g.lineTo(w * (x - 0.02), h); g.quadraticCurveTo(w * (x + 0.05), h * 0.6, w * x, h * 0.15); });
    }
    const n = Math.round(w / 24);
    for (let i = 0; i < n; i++) {
      shape(g => { const x = w * 0.2 + i * w * 0.6 / n; g.arc(x + w * 0.3 / n, h * 0.18, w * 0.3 / n, 0, Math.PI); });
      cut(disc(w * 0.2 + (i + 0.5) * w * 0.6 / n, h * 0.24, 3.2), p.glass[i % 3]);
    }
  },
  lantern(c, w, h, p) {
    const { shape, cut, line } = pen(c, p);
    shape(box(0, 0, w, h * 0.12, 4));
    shape(g => { g.moveTo(w * 0.16, h * 0.1); g.lineTo(w * 0.84, h * 0.1); g.bezierCurveTo(w * 1.02, h * 0.35, w * 1.02, h * 0.6, w * 0.84, h * 0.84); g.lineTo(w * 0.16, h * 0.84); g.bezierCurveTo(-w * 0.02, h * 0.6, -w * 0.02, h * 0.35, w * 0.16, h * 0.1); });
    for (let i = 0; i < 5; i++) {
      const x = w * (0.19 + i * 0.155);
      cut(g => { g.moveTo(x - w * 0.045, h * 0.2); g.quadraticCurveTo(x + (i - 2) * w * 0.03, h * 0.47, x - w * 0.045, h * 0.74); g.lineTo(x + w * 0.045, h * 0.74); g.quadraticCurveTo(x + w * 0.09 + (i - 2) * w * 0.03, h * 0.47, x + w * 0.045, h * 0.2); }, p.glass[i % 2 ? 1 : 0], 0.85);
    }
    shape(box(w * 0.22, h * 0.84, w * 0.56, h * 0.08, 2));
    for (let i = 0; i < 5; i++) line(g => { g.moveTo(w * (0.3 + i * 0.1), h * 0.9); g.lineTo(w * (0.3 + i * 0.1), h * (1.12 + (i % 2) * 0.08)); }, 2);
  },
  fish(c, w, h, p) {
    const { shape, cut } = pen(c, p);
    shape(g => {
      g.moveTo(w * 0.02, 0); g.lineTo(w * 0.86, 0);
      g.quadraticCurveTo(w * 1.02, h * 0.3, w * 0.98, h * 0.5);
      g.bezierCurveTo(w * 0.86, h * 1.02, w * 0.4, h * 1.05, w * 0.18, h * 0.52);
      g.quadraticCurveTo(w * 0.1, h * 0.8, -w * 0.02, h * 0.92);
      g.quadraticCurveTo(w * 0.05, h * 0.4, w * 0.02, 0);
    });
    cut(disc(w * 0.87, h * 0.32, h * 0.09), p.glass[0], 1);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 6 - row; i++) {
      const x = w * (0.3 + i * 0.085 + row * 0.04), y = h * (0.2 + row * 0.22);
      cut(g => { g.arc(x, y, h * 0.1, -1.2, 1.2); g.arc(x - h * 0.045, y, h * 0.1, 1.1, -1.1, true); }, p.glass[1 + (i + row) % 2], 0.9);
    }
    for (let i = 0; i < 4; i++) cut(leaf(w * 0.03, h * (0.12 + i * 0.17), w * 0.12, 2.4, -0.1 + i * 0.05), p.glass[2]);
  },
  bottle(c, w, h, p) {
    const { shape, cut } = pen(c, p);
    // 横放的瓶子
    shape(g => {
      g.moveTo(0, 0); g.lineTo(w * 0.72, 0); g.quadraticCurveTo(w * 0.8, h * 0.02, w * 0.84, h * 0.24);
      g.lineTo(w, h * 0.24); g.lineTo(w, h * 0.7); g.lineTo(w * 0.84, h * 0.7);
      g.quadraticCurveTo(w * 0.8, h * 0.95, w * 0.72, h); g.lineTo(w * 0.04, h); g.quadraticCurveTo(0, h, 0, h * 0.9);
    });
    cut(box(w * 0.05, h * 0.18, w * 0.62, h * 0.16, 3), p.glass[2], 0.9);
    cut(box(w * 0.12, h * 0.46, w * 0.44, h * 0.38, 3), p.glass[1], 0.7);
    cut(box(w * 0.87, h * 0.34, w * 0.05, h * 0.26), p.glass[0]);
  },
  clock(c, w, h, p) {
    const { shape, cut, line } = pen(c, p);
    shape(box(0, 0, w, h * 0.1, 3));
    shape(poly(w * 0.08, h * 0.06, w * 0.92, h * 0.06, w * 0.84, h * 0.86, w * 0.16, h * 0.86));
    cut(disc(w * 0.5, h * 0.46, Math.min(w, h) * 0.3), p.glass[1], 0.8);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU, r = Math.min(w, h) * 0.25;
      shape(disc(w * 0.5 + Math.cos(a) * r, h * 0.46 + Math.sin(a) * r, i % 3 ? 1.6 : 3));
    }
    line(g => { g.moveTo(w * 0.5, h * 0.46); g.lineTo(w * 0.5, h * 0.27); g.moveTo(w * 0.5, h * 0.46); g.lineTo(w * 0.62, h * 0.52); }, 3);
    shape(box(w * 0.1, h * 0.84, w * 0.8, h * 0.12, 3));
  },
  stage(c, w, h, p) {
    const { shape, cut } = pen(c, p);
    shape(box(0, 0, w, h * 0.3, 2));
    const n = Math.max(3, Math.round(w / 46));
    for (let i = 0; i < n; i++) {
      const x = i * w / n, s = w / n;
      shape(g => { g.moveTo(x, h * 0.2); g.lineTo(x + s, h * 0.2); g.quadraticCurveTo(x + s * 0.95, h * 0.9, x + s / 2, h); g.quadraticCurveTo(x + s * 0.05, h * 0.9, x, h * 0.2); });
      cut(leaf(x + s / 2, h * 0.38, h * 0.42, s * 0.12, Math.PI / 2), p.glass[i % 2 ? 0 : 1], 0.85);
    }
    cut(box(w * 0.02, h * 0.12, w * 0.96, h * 0.05), p.glass[1], 0.7);
  },
};

/** 荆棘：黑藤、尖刺、毒紫的芯。横竖都按长边生长。 */
ART.briar = (c, w, h, p) => {
  const { shape, cut, line } = pen(c, p);
  const along = w >= h;
  const L = along ? w : h;
  const T = along ? h : w;
  const r = seeded(Math.round(w * 3 + h));
  const at = (u: number, v: number): [number, number] => along ? [u, v] : [v, u];
  for (let s = 0; s < 3; s++) {
    line(g => {
      for (let u = 0; u <= L; u += 6) {
        const v = T / 2 + Math.sin(u / L * Math.PI * (L / 60) + s * 2.1) * T * 0.27;
        const [x, y] = at(u, v);
        if (u) g.lineTo(x, y); else g.moveTo(x, y);
      }
    }, 6 - s);
  }
  const n = Math.round(L / 11);
  for (let i = 0; i <= n; i++) {
    const u = L * i / n;
    const side = i % 2 ? 1 : -1;
    const base = T / 2 + Math.sin(u / L * Math.PI * (L / 60)) * T * 0.2;
    const tip = T / 2 + side * T * (0.5 + r() * 0.07);
    const lean = (r() - 0.5) * 12;
    const a = at(u - 6, base), b = at(u + 6, base), t = at(u + lean, tip);
    shape(poly(a[0], a[1], b[0], b[1], t[0], t[1]));
  }
  for (let i = 0; i < Math.round(L / 42); i++) {
    const [x, y] = at(L * (i + 0.5) / Math.round(L / 42), T / 2);
    cut(flower(x, y, Math.min(T * 0.26, 15), 5), '#e01f9c', 1);
  }
};
/** 圆的刺球 */
ART.burr = (c, w, h, p) => {
  const { shape, cut } = pen(c, p);
  const R = Math.min(w, h) / 2;
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * TAU, k = i % 2 ? 1.04 : 0.86;
    shape(poly(w / 2 + Math.cos(a - 0.16) * R * 0.55, h / 2 + Math.sin(a - 0.16) * R * 0.55, w / 2 + Math.cos(a + 0.16) * R * 0.55, h / 2 + Math.sin(a + 0.16) * R * 0.55, w / 2 + Math.cos(a) * R * k, h / 2 + Math.sin(a) * R * k));
  }
  shape(disc(w / 2, h / 2, R * 0.64));
  cut(flower(w / 2, h / 2, R * 0.46, 8), '#e01f9c', 1);
};

/** 纸蛾，翅膀分左右两片画，扇动时压扁 */
ART.wing = (c, w, h, p) => {
  const { shape, cut } = pen(c, p);
  shape(g => {
    g.moveTo(0, h * 0.02); g.lineTo(w, 0);
    g.quadraticCurveTo(w * 0.98, h * 0.5, w * 0.66, h * 0.62);
    g.quadraticCurveTo(w * 0.74, h * 0.98, w * 0.4, h);
    g.quadraticCurveTo(w * 0.1, h * 0.92, 0, h * 0.4);
  });
  cut(disc(w * 0.62, h * 0.32, h * 0.17), p.glass[0], 1);
  shape(disc(w * 0.62, h * 0.32, h * 0.08));
  cut(disc(w * 0.4, h * 0.74, h * 0.1), p.glass[2], 0.95);
  for (let i = 0; i < 4; i++) cut(leaf(w * 0.08, h * (0.14 + i * 0.09), w * 0.32, h * 0.024, -0.06 + i * 0.28), p.glass[1], 0.95);
};

/** 剪刀，追逐关的主角。开口朝右。 */
export function drawScissors(c: Ctx, size: number, open: number, p: Palette) {
  const { shape, cut } = pen(c, p);
  for (const side of [-1, 1]) {
    c.save();
    c.rotate(side * open);
    shape(g => {
      g.moveTo(size * 0.62, -side * size * 0.005);
      g.quadraticCurveTo(size * 0.2, side * size * 0.085, -size * 0.06, side * size * 0.05);
      g.lineTo(-size * 0.34, -side * size * 0.06);
      g.lineTo(-size * 0.3, -side * size * 0.11);
      g.lineTo(size * 0.02, -side * size * 0.02);
    });
    shape(g => { g.ellipse(-size * 0.45, -side * size * 0.12, size * 0.16, size * 0.1, side * 0.25, 0, TAU); });
    cut(g => { g.ellipse(-size * 0.45, -side * size * 0.12, size * 0.105, size * 0.056, side * 0.25, 0, TAU); });
    cut(leaf(size * 0.08, side * size * 0.024, size * 0.36, size * 0.012, -side * 0.03), '#e01f9c', 0.9);
    c.restore();
  }
  shape(disc(0, 0, size * 0.04));
  cut(disc(0, 0, size * 0.016), p.glass[0], 1);
}

/** 标题大字：镂空处透出彩皮 */
function drawGlyph(c: Ctx, glyph: string, w: number, h: number, p: Palette) {
  c.font = `900 ${Math.round(h * 0.98)}px "Noto Serif SC","Noto Serif CJK SC","Source Han Serif SC","Songti SC",STSong,SimSun,serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = p.ink;
  c.fillText(glyph, w / 2, h / 2);
  c.save();
  c.globalCompositeOperation = 'source-atop';
  const r = seeded(glyph.charCodeAt(0));
  for (let i = 0; i < 26; i++) {
    c.fillStyle = p.glass[i % 3];
    c.globalAlpha = 0.75;
    c.beginPath();
    flower(r() * w, r() * h, 11 + r() * 13, 6)(c);
    c.fill();
  }
  c.restore();
}

const canvasOf = (w: number, h: number) => {
  const el = document.createElement('canvas');
  el.width = Math.max(1, Math.ceil(w));
  el.height = Math.max(1, Math.ceil(h));
  return el;
};

export type Sprite = { image: HTMLCanvasElement; pad: number; w: number; h: number; res: number };

/** 把剪影烤成贴图。离幕越远半影越宽，用偏移的投影实现，各浏览器都支持。 */
export function bake(art: string, w: number, h: number, depth: number, p: Palette, res: number): Sprite {
  const pad = 46 + h * (art === 'boat' || art === 'umbrella' ? 1.05 : 0.2);
  const crisp = canvasOf((w + pad * 2) * res, (h + pad * 2) * res);
  const c = crisp.getContext('2d')!;
  c.scale(res, res);
  c.translate(pad, pad);
  if (art[0] === '字') drawGlyph(c, art[1], w, h, p);
  else (ART[art] ?? ART.stage)(c, w, h, p);
  if (art === 'briar' || art === 'burr') {
    // 刺的外沿带一线毒紫，暗处也看得出碰到哪里会疼
    const rim = canvasOf(crisp.width, crisp.height);
    const r = rim.getContext('2d')!;
    r.shadowColor = '#ff4fbd';
    r.shadowBlur = 5 * res;
    r.drawImage(crisp, 0, 0);
    r.drawImage(crisp, 0, 0);
    r.shadowBlur = 0;
    r.drawImage(crisp, 0, 0);
    return { image: rim, pad, w, h, res };
  }
  if (depth <= 0.01) return { image: crisp, pad, w, h, res };
  const soft = canvasOf(crisp.width, crisp.height);
  const s = soft.getContext('2d')!;
  s.shadowColor = p.ink;
  s.shadowBlur = depth * 34 * res;
  s.shadowOffsetX = soft.width * 2;
  s.globalAlpha = 0.6;
  s.drawImage(crisp, -soft.width * 2, 0);
  s.shadowColor = 'transparent';
  s.shadowBlur = 0;
  s.shadowOffsetX = 0;
  s.globalAlpha = 1 - depth * 0.45;
  s.drawImage(crisp, 0, 0);
  return { image: soft, pad, w, h, res };
}
