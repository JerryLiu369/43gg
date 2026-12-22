// 远景是几层更淡的薄纸。它们也离幕有一点距离，灯动时会跟着错开，纵深全靠这个。
import { seeded, type Palette } from './art.ts';

export const FAR_W = 2100;
export const FAR_H = 1250;
type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

function wrap(c: Ctx, draw: () => void) {
  for (const dx of [-FAR_W, 0, FAR_W]) {
    c.save();
    c.translate(dx, 0);
    draw();
    c.restore();
  }
}

function eave(c: Ctx, x: number, y: number, w: number, h: number) {
  c.beginPath();
  c.moveTo(x - w * 0.62, y);
  c.quadraticCurveTo(x - w * 0.4, y - h * 0.22, x - w * 0.24, y - h);
  c.lineTo(x + w * 0.24, y - h);
  c.quadraticCurveTo(x + w * 0.4, y - h * 0.22, x + w * 0.62, y);
  c.closePath();
  c.fill();
}

function town(c: Ctx, layer: number, r: () => number) {
  const base = FAR_H * (0.66 + layer * 0.13);
  const n = 7 + layer * 2;
  for (let i = 0; i < n; i++) {
    const x = (i + r() * 0.5) * FAR_W / n;
    const w = 130 + r() * 130;
    const floors = 1 + Math.floor(r() * (3 - layer * 0.6));
    const h = 78 + r() * 34;
    wrap(c, () => {
      for (let f = 0; f < floors; f++) {
        const y = base - f * h;
        const fw = w * (1 - f * 0.17);
        c.fillRect(x - fw * 0.42, y - h * 0.62, fw * 0.84, f ? h * 0.7 : FAR_H);
        eave(c, x, y - h * 0.58, fw, h * 0.42);
      }
      c.fillRect(x - 2, base - floors * h - 34, 4, 40);
      c.save();
      c.globalCompositeOperation = 'destination-out';
      for (let f = 0; f < floors; f++) for (let k = -1; k <= 1; k++) c.fillRect(x + k * w * 0.2 - 11, base - f * h - h * 0.42, 22, h * 0.3);
      c.restore();
    });
  }
  if (layer === 1) {
    wrap(c, () => {
      c.lineWidth = 2;
      for (let k = 0; k < 3; k++) {
        const x0 = k * FAR_W / 3;
        c.beginPath(); c.moveTo(x0, 330); c.quadraticCurveTo(x0 + FAR_W / 6, 450, x0 + FAR_W / 3, 330); c.stroke();
        for (let i = 1; i < 7; i++) {
          const u = i / 7;
          const y = 330 + 240 * u * (1 - u);
          c.beginPath(); c.ellipse(x0 + u * FAR_W / 3, y + 20, 11, 15, 0, 0, TAU); c.fill();
        }
      }
    });
  }
}

function garden(c: Ctx, layer: number, r: () => number) {
  if (layer === 0) {
    wrap(c, () => {
      c.fillRect(0, 610, FAR_W, FAR_H);
      for (let i = 0; i < 3; i++) {
        c.save(); c.globalCompositeOperation = 'destination-out';
        c.beginPath(); c.arc(340 + i * FAR_W / 3, 760, 128, 0, TAU); c.fill(); c.restore();
      }
      for (let i = 0; i < 30; i++) c.fillRect(i * FAR_W / 30, 594, FAR_W / 30 - 6, 22);
    });
    return;
  }
  const n = layer === 1 ? 26 : 13;
  for (let i = 0; i < n; i++) {
    const x = (i + r()) * FAR_W / n;
    const lean = (r() - 0.5) * 130;
    const top = 60 + r() * 420;
    const joints = 6 + Math.floor(r() * 4);
    const wide = 5 + layer * 4 + r() * 4;
    const seeds = Array.from({ length: joints * 3 }, () => r());
    wrap(c, () => {
      for (let j = 0; j < joints; j++) {
        const u0 = j / joints, u1 = (j + 0.94) / joints;
        c.lineWidth = wide;
        c.beginPath();
        c.moveTo(x + lean * u0 * u0, FAR_H - (FAR_H - top) * u0);
        c.lineTo(x + lean * u1 * u1, FAR_H - (FAR_H - top) * u1);
        c.stroke();
        for (let k = 0; k < 3; k++) {
          const s = seeds[j * 3 + k];
          if (j < 2) continue;
          const a = s * 2.4 + (k % 2 ? 0.2 : 1.4);
          const len = 60 + s * 62;
          const lx = x + lean * u1 * u1, ly = FAR_H - (FAR_H - top) * u1;
          c.beginPath(); c.moveTo(lx, ly);
          c.quadraticCurveTo(lx + Math.cos(a) * len * 0.5 - 8, ly + Math.sin(a) * len * 0.5 - 8, lx + Math.cos(a) * len, ly + Math.sin(a) * len);
          c.quadraticCurveTo(lx + Math.cos(a) * len * 0.5 + 8, ly + Math.sin(a) * len * 0.5 + 8, lx, ly);
          c.fill();
        }
      }
    });
  }
}

function forest(c: Ctx, layer: number, r: () => number) {
  const n = 9 - layer * 2;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.2 + r() * 0.6) * FAR_W / n;
    const w = 26 + layer * 26 + r() * 24;
    const bends = Array.from({ length: 5 }, () => (r() - 0.5) * 70);
    const arms = Array.from({ length: 6 }, () => [0.12 + r() * 0.5, r() < 0.5 ? -1 : 1, 110 + r() * 190, r()]);
    wrap(c, () => {
      c.beginPath();
      c.moveTo(x - w * 1.6, FAR_H);
      c.bezierCurveTo(x - w * 0.5 + bends[0], FAR_H * 0.7, x - w * 0.6 + bends[1], FAR_H * 0.35, x - w * 0.36 + bends[2], 0);
      c.lineTo(x + w * 0.36 + bends[2], 0);
      c.bezierCurveTo(x + w * 0.6 + bends[1], FAR_H * 0.35, x + w * 0.5 + bends[0], FAR_H * 0.7, x + w * 1.6, FAR_H);
      c.fill();
      for (const [u, side, len, k] of arms) {
        const y = FAR_H * u;
        c.lineWidth = 5 + w * 0.13;
        c.beginPath(); c.moveTo(x + bends[1] * 0.7, y + 60);
        c.quadraticCurveTo(x + side * len * 0.5, y + 24, x + side * len, y - 50 - k * 60); c.stroke();
        if (layer) {
          c.lineWidth = 1.5;
          c.beginPath(); c.moveTo(x + side * len * 0.72, y - 8); c.lineTo(x + side * len * 0.72, y + 70 + k * 90); c.stroke();
          c.beginPath(); c.ellipse(x + side * len * 0.72, y + 92 + k * 90, 11, 25, 0, 0, TAU); c.fill();
        }
      }
    });
  }
}

function glasshouse(c: Ctx, layer: number, r: () => number) {
  if (layer === 0) {
    wrap(c, () => {
      for (let row = 0; row < 3; row++) {
        const y = 420 + row * 300;
        c.fillRect(0, y, FAR_W, 13);
      }
    });
    for (let row = 0; row < 3; row++) for (let i = 0; i < 15; i++) {
      const x = (i + 0.2 + r() * 0.4) * FAR_W / 15, y = 420 + row * 300;
      const w = 42 + r() * 46, h = 90 + r() * 120, neck = 0.25 + r() * 0.2;
      wrap(c, () => {
        c.globalAlpha = 0.72;
        c.beginPath();
        c.moveTo(x - w / 2, y); c.lineTo(x - w / 2, y - h * 0.55);
        c.quadraticCurveTo(x - w / 2, y - h * 0.72, x - w * neck / 2, y - h * 0.78);
        c.lineTo(x - w * neck / 2, y - h); c.lineTo(x + w * neck / 2, y - h); c.lineTo(x + w * neck / 2, y - h * 0.78);
        c.quadraticCurveTo(x + w / 2, y - h * 0.72, x + w / 2, y - h * 0.55); c.lineTo(x + w / 2, y);
        c.fill();
        c.globalAlpha = 1;
        c.fillRect(x - w / 2, y - h * 0.34, w, h * 0.34);
      });
    }
    return;
  }
  const n = 12 - layer * 3;
  for (let i = 0; i < n; i++) {
    const x = (i + r() * 0.8) * FAR_W / n, h = 300 + r() * 460, k = r() * 6, w = 15 + layer * 9;
    wrap(c, () => {
      c.beginPath();
      for (let s = 0; s <= 24; s++) c.lineTo(x + Math.sin(s * 0.5 + k) * 26 - w * (1 - s / 24), FAR_H - h * s / 24);
      for (let s = 24; s >= 0; s--) c.lineTo(x + Math.sin(s * 0.5 + k) * 26 + w * (1 - s / 24), FAR_H - h * s / 24);
      c.fill();
      for (let b = 0; b < 4; b++) { c.lineWidth = 2; c.beginPath(); c.arc(x + 50 + b * 17, FAR_H - h * 0.5 - b * 74, 6 + b * 2.4, 0, TAU); c.stroke(); }
    });
  }
}

function clockwork(c: Ctx, layer: number, r: () => number) {
  if (layer < 2) {
    for (let i = 0; i < 6 - layer; i++) {
      const x = (i + 0.3 + r() * 0.4) * FAR_W / (6 - layer), y = 200 + r() * 800, R = 90 + r() * 120;
      const teeth = Math.round(R / 8);
      wrap(c, () => {
        c.beginPath();
        for (let t = 0; t < teeth; t++) {
          const a = t / teeth * TAU, s = TAU / teeth;
          c.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R); c.lineTo(x + Math.cos(a + s * 0.25) * (R + 15), y + Math.sin(a + s * 0.25) * (R + 15));
          c.lineTo(x + Math.cos(a + s * 0.5) * (R + 15), y + Math.sin(a + s * 0.5) * (R + 15)); c.lineTo(x + Math.cos(a + s * 0.72) * R, y + Math.sin(a + s * 0.72) * R);
        }
        c.closePath();
        c.moveTo(x + R * 0.74, y); c.arc(x, y, R * 0.74, 0, TAU, true);
        c.fill();
        for (let s = 0; s < 5; s++) { c.lineWidth = 12; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(s / 5 * TAU) * R * 0.78, y + Math.sin(s / 5 * TAU) * R * 0.78); c.stroke(); }
        c.beginPath(); c.arc(x, y, R * 0.2, 0, TAU); c.fill();
      });
    }
    return;
  }
  for (let i = 0; i < 16; i++) {
    const x = (i + r() * 0.6) * FAR_W / 16, w = 34 + r() * 40, h = 90 + r() * 330;
    wrap(c, () => {
      c.beginPath(); c.moveTo(x - w * 1.5, 0); c.quadraticCurveTo(x - w * 0.4, 30, x - w * 0.34, h * 0.8);
      c.arc(x, h * 0.86, w * 0.36, Math.PI, 0, true); c.quadraticCurveTo(x + w * 0.4, 30, x + w * 1.5, 0); c.fill();
    });
  }
}

function hills(c: Ctx, layer: number, r: () => number) {
  const k = [2, 3, 5][layer], y0 = 640 + layer * 130, a = r() * 6;
  c.beginPath(); c.moveTo(0, FAR_H);
  for (let x = 0; x <= FAR_W; x += 12) c.lineTo(x, y0 + Math.sin(x / FAR_W * TAU * k + a) * (80 - layer * 16) + Math.sin(x / FAR_W * TAU * (k * 3) + a) * 16);
  c.lineTo(FAR_W, FAR_H); c.fill();
}

const SCENES = [town, garden, forest, glasshouse, clockwork, hills];

export function bakeBackdrop(act: number, p: Palette) {
  return [0, 1, 2].map(layer => {
    const el = document.createElement('canvas');
    const res = 0.8;
    el.width = FAR_W * res;
    el.height = FAR_H * res;
    const c = el.getContext('2d')!;
    c.scale(res, res);
    c.fillStyle = c.strokeStyle = p.far;
    c.lineCap = 'round';
    SCENES[act](c, layer, seeded(act * 97 + layer * 13 + 5));
    return el;
  });
}

/** 桑皮纸：长纤维、云斑和细颗粒，铺在整块幕布上 */
export function bakePaper() {
  const el = document.createElement('canvas');
  el.width = el.height = 768;
  const c = el.getContext('2d')!;
  const r = seeded(20261222);
  c.fillStyle = '#f4f0e8';
  c.fillRect(0, 0, 768, 768);
  for (let i = 0; i < 90; i++) {
    const x = r() * 768, y = r() * 768, R = 50 + r() * 130, on = r() < 0.5;
    for (const dx of [-768, 0, 768]) for (const dy of [-768, 0, 768]) {
      const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, R);
      g.addColorStop(0, on ? 'rgba(120,100,80,.075)' : 'rgba(255,255,255,.16)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(x + dx - R, y + dy - R, R * 2, R * 2);
    }
  }
  for (let i = 0; i < 620; i++) {
    const x = r() * 768, y = r() * 768, a = r() * TAU, len = 14 + r() * 62, bend = (r() - 0.5) * 30;
    c.strokeStyle = r() < 0.6 ? `rgba(90,66,44,${0.05 + r() * 0.12})` : `rgba(255,255,255,${0.14 + r() * 0.25})`;
    c.lineWidth = 0.5 + r() * 0.9;
    for (const dx of [-768, 0, 768]) for (const dy of [-768, 0, 768]) {
      c.beginPath(); c.moveTo(x + dx, y + dy);
      c.quadraticCurveTo(x + dx + Math.cos(a) * len / 2 + bend, y + dy + Math.sin(a) * len / 2 - bend, x + dx + Math.cos(a) * len, y + dy + Math.sin(a) * len);
      c.stroke();
    }
  }
  return el;
}
