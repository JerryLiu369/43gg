// 《回澜》Canvas 渲染器：波场 / 墨场像素层 + 矢量实体 + 光效氛围。
// 所有绘制都在 1000×1000 的世界坐标内，由调用方按正方形缩放。

import type { GameState } from '../engine/sim.ts';
import { GRID_N, WORLD } from '../engine/types.ts';

const FONT_CJK = '"Noto Sans CJK SC","Noto Sans CJK HK","PingFang SC","Microsoft YaHei",sans-serif';

export class Renderer {
  private waveCanvas: HTMLCanvasElement;
  private waveCtx: CanvasRenderingContext2D;
  private waveImg: ImageData;
  private inkCanvas: HTMLCanvasElement;
  private inkCtx: CanvasRenderingContext2D;
  private inkImg: ImageData;

  constructor() {
    this.waveCanvas = document.createElement('canvas');
    this.waveCanvas.width = GRID_N;
    this.waveCanvas.height = GRID_N;
    this.waveCtx = this.waveCanvas.getContext('2d')!;
    this.waveImg = this.waveCtx.createImageData(GRID_N, GRID_N);
    this.inkCanvas = document.createElement('canvas');
    this.inkCanvas.width = GRID_N;
    this.inkCanvas.height = GRID_N;
    this.inkCtx = this.inkCanvas.getContext('2d')!;
    this.inkImg = this.inkCtx.createImageData(GRID_N, GRID_N);
  }

  render(ctx: CanvasRenderingContext2D, g: GameState, cssSize: number, dpr: number, time: number): void {
    const k = cssSize / WORLD;
    // 屏幕底色（也覆盖震屏露出的边缘）
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#04101a';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    ctx.scale(k, k);
    if (g.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * g.shake * 1.6, (Math.random() - 0.5) * g.shake * 1.6);
    }

    drawWaterBase(ctx, time);
    drawInkLayer(this, ctx, g);
    drawWaveLayer(this, ctx, g);
    drawCurrent(ctx, g, time);
    drawRipples(ctx, g);
    drawAnchors(ctx, g, time);
    drawVents(ctx, g, time);
    drawObstacles(ctx, g);
    drawChimes(ctx, g);
    drawDew(ctx, g, time);
    drawLanterns(ctx, g, time);
    drawFish(ctx, g, time);
    drawEnemies(ctx, g, time);
    drawParticles(ctx, g);
    drawTexts(ctx, g);
    drawRim(ctx);

    ctx.restore();

    // 屏幕空间：闪光与暗角
    if (g.flash > 0.01) {
      ctx.fillStyle = `rgba(214,246,255,${(g.flash * 0.22).toFixed(3)})`;
      ctx.fillRect(0, 0, cssSize, cssSize);
    }
    const vg = ctx.createRadialGradient(
      cssSize / 2, cssSize / 2, cssSize * 0.36,
      cssSize / 2, cssSize / 2, cssSize * 0.74,
    );
    vg.addColorStop(0, 'rgba(2,8,16,0)');
    vg.addColorStop(1, 'rgba(2,8,16,0.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, cssSize, cssSize);
  }

  /** 供同模块函数访问离屏缓冲。 */
  get buffers() {
    return {
      waveCanvas: this.waveCanvas,
      waveCtx: this.waveCtx,
      waveImg: this.waveImg,
      inkCanvas: this.inkCanvas,
      inkCtx: this.inkCtx,
      inkImg: this.inkImg,
    };
  }
}

// ---- 水面 -----------------------------------------------------------------

function drawWaterBase(ctx: CanvasRenderingContext2D, time: number): void {
  // 放大绘制，避免震屏露边
  const bg = ctx.createRadialGradient(500, 420, 120, 500, 520, 780);
  bg.addColorStop(0, '#14475c');
  bg.addColorStop(0.45, '#0d3042');
  bg.addColorStop(1, '#071a28');
  ctx.fillStyle = bg;
  ctx.fillRect(-80, -80, WORLD + 160, WORLD + 160);

  // 月光倒影柱
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const moon = ctx.createLinearGradient(0, 0, 0, 620);
  moon.addColorStop(0, 'rgba(190,225,255,0.16)');
  moon.addColorStop(0.5, 'rgba(150,205,240,0.05)');
  moon.addColorStop(1, 'rgba(150,205,240,0)');
  ctx.fillStyle = moon;
  ctx.beginPath();
  ctx.moveTo(452, -20);
  ctx.lineTo(548, -20);
  ctx.lineTo(610, 640);
  ctx.lineTo(390, 640);
  ctx.closePath();
  ctx.fill();
  // 倒影碎光（克制，避免与玩法涟漪混淆）
  ctx.strokeStyle = 'rgba(210,238,255,0.05)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 7; i++) {
    const y = 70 + i * 78 + Math.sin(time * 0.8 + i) * 8;
    const w = 30 + Math.sin(time * 1.3 + i * 2) * 14 + i * 7;
    ctx.beginPath();
    ctx.moveTo(500 - w, y);
    ctx.quadraticCurveTo(500, y + 8, 500 + w, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawInkLayer(r: Renderer, ctx: CanvasRenderingContext2D, g: GameState): void {
  const { inkCanvas, inkCtx, inkImg } = r.buffers;
  const d = g.ink.d;
  const data = inkImg.data;
  for (let i = 0; i < d.length; i++) {
    const density = d[i];
    const o = i * 4;
    if (density <= 0.01) {
      data[o + 3] = 0;
      continue;
    }
    const a = Math.pow(density, 0.72) * 232;
    data[o] = 16;
    data[o + 1] = 9;
    data[o + 2] = 30;
    data[o + 3] = a;
  }
  inkCtx.putImageData(inkImg, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(inkCanvas, 0, 0, GRID_N, GRID_N, 0, 0, WORLD, WORLD);
}

function drawWaveLayer(r: Renderer, ctx: CanvasRenderingContext2D, g: GameState): void {
  const { waveCanvas, waveCtx, waveImg } = r.buffers;
  const h = g.wave.h;
  const data = waveImg.data;
  for (let i = 0; i < h.length; i++) {
    const hv = h[i];
    const o = i * 4;
    if (hv > 0) {
      // 波峰：克制的青色辉光，只在能量足够时显现
      const a = Math.min(96, Math.max(0, (hv - 2.5) * 2.1));
      data[o] = 150;
      data[o + 1] = 226;
      data[o + 2] = 255;
      data[o + 3] = a;
    } else {
      // 波谷：极淡深蓝，给水波一点层次但不形成满屏条纹
      const a = Math.min(34, Math.max(0, (-hv - 5) * 1.1));
      data[o] = 26;
      data[o + 1] = 64;
      data[o + 2] = 110;
      data[o + 3] = a;
    }
  }
  waveCtx.putImageData(waveImg, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(waveCanvas, 0, 0, GRID_N, GRID_N, 0, 0, WORLD, WORLD);
  ctx.restore();
}

/** 干净利落的扩散涟漪环：玩家主要读到的「波」。 */
function drawRipples(ctx: CanvasRenderingContext2D, g: GameState): void {
  for (const rp of g.ripples) {
    const k = Math.max(0, rp.life / rp.maxLife);
    const fade = Math.min(1, k * 1.6);
    const rgb =
      rp.tone === 'boss' ? '206,158,255' : rp.tone === 'seal' ? '170,250,255' : rp.tone === 'chime' ? '224,246,255' : '190,240,255';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // 外层柔光
    ctx.strokeStyle = `rgba(${rgb},${(0.16 * fade).toFixed(3)})`;
    ctx.lineWidth = rp.width * 3.4;
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
    ctx.stroke();
    // 内层亮线
    ctx.strokeStyle = `rgba(${rgb},${(0.75 * fade).toFixed(3)})`;
    ctx.lineWidth = rp.width;
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawCurrent(ctx: CanvasRenderingContext2D, g: GameState, time: number): void {
  const cur = g.level.current;
  if (!cur) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(190,230,255,0.16)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  const dx = cur.x;
  const dy = cur.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  for (let i = 0; i < 16; i++) {
    const seed = i * 137.5;
    const baseX = (seed * 3.1) % WORLD;
    const baseY = (seed * 7.7) % WORLD;
    const flow = ((time * 60 * cur.force * 0.05 + seed * 10) % 220) - 110;
    const x = baseX + ux * flow;
    const y = baseY + uy * flow;
    const a = 0.1 + 0.1 * Math.sin(time * 2 + i);
    ctx.globalAlpha = Math.max(0.04, a);
    ctx.beginPath();
    ctx.moveTo(x - ux * 16, y - uy * 16);
    ctx.quadraticCurveTo(x + uy * 6, y - ux * 6, x + ux * 16, y + uy * 16);
    ctx.stroke();
  }
  ctx.restore();
}

// ---- 莲台 -----------------------------------------------------------------

function drawAnchors(ctx: CanvasRenderingContext2D, g: GameState, time: number): void {
  for (const a of g.anchors) {
    const occupied = g.lanterns.some((l) => l.anchorId === a.id && l.anchored && !l.sunk);
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.2 + a.id);
    ctx.save();
    ctx.translate(a.x, a.y);
    // 光晕
    const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 78);
    glow.addColorStop(0, occupied ? 'rgba(255,214,140,0.5)' : `rgba(255,190,210,${0.22 + pulse * 0.12})`);
    glow.addColorStop(1, 'rgba(255,190,210,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 78, 0, Math.PI * 2);
    ctx.fill();
    // 花瓣
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i / 8) * Math.PI * 2 + time * 0.15);
      const pg = ctx.createLinearGradient(0, -8, 0, -34);
      pg.addColorStop(0, '#fff2f6');
      pg.addColorStop(1, occupied ? '#f6b96a' : '#e79ab8');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.ellipse(0, -22, 9, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // 莲心
    const cg = ctx.createRadialGradient(-4, -4, 2, 0, 0, 16);
    cg.addColorStop(0, '#fff8dd');
    cg.addColorStop(1, occupied ? '#f2b14e' : '#e8c46a');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,70,40,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
}

// ---- 墨眼 -----------------------------------------------------------------

function drawVents(ctx: CanvasRenderingContext2D, g: GameState, time: number): void {
  for (const v of g.vents) {
    ctx.save();
    ctx.translate(v.x, v.y);
    // 石环
    ctx.fillStyle = '#1b1726';
    ctx.beginPath();
    ctx.arc(0, 0, v.r + 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3d3454';
    ctx.lineWidth = 3;
    ctx.stroke();
    // 墨洞
    const pit = ctx.createRadialGradient(0, 0, 4, 0, 0, v.r + 4);
    pit.addColorStop(0, '#000000');
    pit.addColorStop(0.7, '#0c0718');
    pit.addColorStop(1, '#241538');
    ctx.fillStyle = pit;
    ctx.beginPath();
    ctx.arc(0, 0, v.r, 0, Math.PI * 2);
    ctx.fill();
    // 旋转墨纹
    if (!v.sealed) {
      ctx.save();
      ctx.rotate(v.corePulse);
      ctx.strokeStyle = 'rgba(168,104,235,0.55)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.arc(0, 0, v.r * 0.62, 0.2, 1.5);
        ctx.stroke();
      }
      ctx.restore();
      const eyeGlow = 0.5 + 0.5 * Math.sin(time * 3 + v.id);
      ctx.fillStyle = `rgba(190,120,255,${0.5 + eyeGlow * 0.4})`;
      ctx.beginPath();
      ctx.arc(0, 0, 6 + eyeGlow * 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 封印莲纹
      ctx.strokeStyle = 'rgba(150,235,255,0.95)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, v.r * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + time * 0.4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 8);
        ctx.lineTo(Math.cos(a) * v.r * 0.66, Math.sin(a) * v.r * 0.66);
        ctx.stroke();
      }
      ctx.fillStyle = '#d8f8ff';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    // 封印进度弧 + 点
    if (!v.sealed) {
      ctx.strokeStyle = 'rgba(120,225,255,0.9)';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, v.r + 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * v.seal);
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i < v.hits ? '#9ff0ff' : 'rgba(160,200,220,0.3)';
        ctx.beginPath();
        ctx.arc(-16 + i * 16, v.r + 32, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

// ---- 荷叶与岩石 -----------------------------------------------------------

function drawObstacles(ctx: CanvasRenderingContext2D, g: GameState): void {
  for (const o of g.obstacles) {
    ctx.save();
    ctx.translate(o.x, o.y);
    if (o.kind === 'leaf') {
      // 投影
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(4, 8, o.r * 1.02, o.r * 0.96, 0, 0, Math.PI * 2);
      ctx.fill();
      const lg = ctx.createRadialGradient(-o.r * 0.3, -o.r * 0.35, o.r * 0.1, 0, 0, o.r);
      lg.addColorStop(0, '#4a9a72');
      lg.addColorStop(0.6, '#2c6e50');
      lg.addColorStop(1, '#143a2b');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(0, 0, o.r, 0, Math.PI * 2);
      ctx.fill();
      // 叶裂缺口
      ctx.fillStyle = '#0d2a20';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, o.r, -0.16 + o.rot, 0.16 + o.rot);
      ctx.closePath();
      ctx.fill();
      // 叶脉
      ctx.strokeStyle = 'rgba(190,235,205,0.22)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 9; i++) {
        const a = o.rot + (i / 9) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * o.r * 0.92, Math.sin(a) * o.r * 0.92);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(8,30,22,0.7)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, o.r, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(4, 8, o.r * 1.05, o.r * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
      const rg = ctx.createRadialGradient(-o.r * 0.35, -o.r * 0.4, o.r * 0.1, 0, 0, o.r * 1.1);
      rg.addColorStop(0, '#7d8898');
      rg.addColorStop(0.6, '#4c5666');
      rg.addColorStop(1, '#2a313d');
      ctx.fillStyle = rg;
      ctx.beginPath();
      const pts = 8;
      for (let i = 0; i <= pts; i++) {
        const a = (i / pts) * Math.PI * 2;
        const rr = o.r * (0.88 + 0.12 * Math.sin(i * 3.1 + o.rot));
        const x = Math.cos(a) * rr;
        const y = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(15,20,28,0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // 苔痕
      ctx.fillStyle = 'rgba(96,170,120,0.35)';
      ctx.beginPath();
      ctx.ellipse(-o.r * 0.2, o.r * 0.25, o.r * 0.3, o.r * 0.16, -0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// ---- 石磬 -----------------------------------------------------------------

function drawChimes(ctx: CanvasRenderingContext2D, g: GameState): void {
  for (const c of g.chimes) {
    ctx.save();
    ctx.translate(c.x, c.y);
    // 底座微光
    const bg = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
    bg.addColorStop(0, 'rgba(150,220,255,0.22)');
    bg.addColorStop(1, 'rgba(150,220,255,0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, Math.PI * 2);
    ctx.fill();
    // 磬石（折角板）
    ctx.rotate(-0.35);
    const cg = ctx.createLinearGradient(-18, -18, 18, 18);
    cg.addColorStop(0, '#a9bcc7');
    cg.addColorStop(0.5, '#6d828e');
    cg.addColorStop(1, '#43545f');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(-20, -14);
    ctx.lineTo(16, -18);
    ctx.lineTo(20, 2);
    ctx.lineTo(-6, 16);
    ctx.lineTo(-20, 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(220,245,255,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // 青金镶边
    ctx.strokeStyle = 'rgba(120,230,255,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.lineTo(8, -8);
    ctx.lineTo(10, 4);
    ctx.stroke();
    ctx.restore();
    // 鸣响环
    if (c.ring > 0) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.strokeStyle = `rgba(200,245,255,${c.ring * 0.8})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 24 + (1 - c.ring) * 70, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}

// ---- 月露 -----------------------------------------------------------------

function drawDew(ctx: CanvasRenderingContext2D, g: GameState, time: number): void {
  for (const d of g.dewdrops) {
    const pulse = 0.7 + 0.3 * Math.sin(time * 5 + d.id);
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 18);
    glow.addColorStop(0, `rgba(190,245,255,${0.8 * pulse})`);
    glow.addColorStop(1, 'rgba(120,210,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8fbff';
    ctx.beginPath();
    ctx.moveTo(0, -7 * pulse);
    ctx.quadraticCurveTo(6, 0, 0, 7 * pulse);
    ctx.quadraticCurveTo(-6, 0, 0, -7 * pulse);
    ctx.fill();
    ctx.restore();
  }
}

// ---- 荷灯 -----------------------------------------------------------------

function drawLanterns(ctx: CanvasRenderingContext2D, g: GameState, time: number): void {
  for (const l of g.lanterns) {
    if (l.sunk) {
      // 沉没后的淡淡油光
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#3a3350';
      ctx.beginPath();
      ctx.ellipse(l.x, l.y, 16, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      continue;
    }
    const ratio = Math.max(0, l.light / l.maxLight);
    const sinking = l.light <= 0;
    const sinkK = sinking ? Math.min(1, l.sinkT / 7) : 0;
    ctx.save();
    ctx.translate(l.x, l.y + sinkK * 14);
    ctx.globalAlpha = 1 - sinkK * 0.55;

    // 暖光晕
    if (ratio > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gr = 52 + ratio * 46 + Math.sin(time * 3 + l.id) * 4;
      const glow = ctx.createRadialGradient(0, -4, 4, 0, -4, gr);
      glow.addColorStop(0, `rgba(255,206,110,${0.5 * ratio})`);
      glow.addColorStop(0.5, `rgba(255,160,70,${0.18 * ratio})`);
      glow.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -4, gr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.rotate(Math.sin(l.wobble) * 0.07 + (sinking ? 0.25 : 0));
    const bodyW = 15;
    const bodyH = 19;
    // 灯身
    const bg = ctx.createLinearGradient(0, -bodyH, 0, bodyH);
    if (sinking) {
      bg.addColorStop(0, '#6a6478');
      bg.addColorStop(1, '#3c374c');
    } else {
      bg.addColorStop(0, '#ffe6ac');
      bg.addColorStop(0.5, '#ffc46b');
      bg.addColorStop(1, '#e8792f');
    }
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(0, 0, bodyW, bodyH, 0, 0, Math.PI * 2);
    ctx.fill();
    // 竹骨
    ctx.strokeStyle = sinking ? 'rgba(30,26,44,0.6)' : 'rgba(150,70,20,0.4)';
    ctx.lineWidth = 1.4;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(0, 0, bodyW * (1 - Math.abs(i) * 0.16), bodyH, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 上下盖
    ctx.fillStyle = '#7a2f24';
    ctx.fillRect(-9, -bodyH - 4, 18, 5);
    ctx.fillRect(-8, bodyH - 1, 16, 5);
    // 流苏
    ctx.strokeStyle = '#c8453a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, bodyH + 4);
    ctx.quadraticCurveTo(Math.sin(time * 2 + l.id) * 4, bodyH + 12, 0, bodyH + 18);
    ctx.stroke();
    // 高光
    if (!sinking) {
      ctx.fillStyle = 'rgba(255,255,240,0.5)';
      ctx.beginPath();
      ctx.ellipse(-5, -7, 3.4, 6, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    // 被波推动的白边反馈
    if (l.pushFlash > 0) {
      ctx.strokeStyle = `rgba(220,250,255,${l.pushFlash * 0.8})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, bodyW + 4, bodyH + 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 熄灭抢救提示圈
    if (sinking) {
      const k = 1 - l.sinkT / 7;
      ctx.save();
      ctx.strokeStyle = `rgba(255,150,150,${0.4 + 0.4 * Math.sin(time * 8)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(l.x, l.y, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
      ctx.stroke();
      ctx.restore();
    }
  }
}

// ---- 银鱼 -----------------------------------------------------------------

function drawFish(ctx: CanvasRenderingContext2D, g: GameState, time: number): void {
  const f = g.fish;
  if (f.hp <= 0) return;
  ctx.save();
  ctx.translate(f.x, f.y);
  // 光环（玩家是画面最亮的主体之一）
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const aura = ctx.createRadialGradient(0, 0, 5, 0, 0, 58);
  aura.addColorStop(0, 'rgba(180,240,255,0.5)');
  aura.addColorStop(0.5, 'rgba(120,215,255,0.16)');
  aura.addColorStop(1, 'rgba(120,210,255,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (f.invuln > 0 && Math.floor(time * 18) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.rotate(f.angle);
  const wag = Math.sin(f.tail) * 0.6;
  // 尾鳍（更大、更飘逸）
  ctx.fillStyle = 'rgba(178,224,242,0.95)';
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.lineTo(-35, -13 + wag * 15);
  ctx.quadraticCurveTo(-27, 0, -35, 13 + wag * 15);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(230,250,255,0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // 身体
  const bg = ctx.createLinearGradient(0, -14, 0, 14);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(0.5, '#d2eef8');
  bg.addColorStop(1, '#7faec4');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.ellipse(2, 0, 23, 13.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(235,252,255,0.85)';
  ctx.stroke();
  // 背鳍
  ctx.fillStyle = 'rgba(160,214,234,0.92)';
  ctx.beginPath();
  ctx.moveTo(-3, -12);
  ctx.quadraticCurveTo(3, -23, 11, -12);
  ctx.closePath();
  ctx.fill();
  // 胸鳍
  ctx.fillStyle = 'rgba(190,232,246,0.8)';
  ctx.beginPath();
  ctx.moveTo(6, 6);
  ctx.quadraticCurveTo(2, 16 + wag * 4, -6, 12);
  ctx.closePath();
  ctx.fill();
  // 侧线
  ctx.strokeStyle = 'rgba(80,135,162,0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-14, 1);
  ctx.quadraticCurveTo(0, 5, 16, 0);
  ctx.stroke();
  // 眼睛
  ctx.fillStyle = '#0e2c3c';
  ctx.beginPath();
  ctx.arc(13, -4, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(14.1, -5.1, 1.3, 0, Math.PI * 2);
  ctx.fill();
  // 受伤红闪
  if (f.hurtFlash > 0) {
    ctx.fillStyle = `rgba(255,90,90,${f.hurtFlash * 0.5})`;
    ctx.beginPath();
    ctx.ellipse(2, 0, 23, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---- 墨影敌人 -------------------------------------------------------------

function drawEnemies(ctx: CanvasRenderingContext2D, g: GameState, time: number): void {
  for (const e of g.enemies) {
    ctx.save();
    ctx.translate(e.x, e.y);
    if (e.kind === 'tadpole') drawTadpole(ctx, e, time);
    else if (e.kind === 'toad') drawToad(ctx, e, time);
    else if (e.kind === 'eel') drawEel(ctx, e, time);
    else drawBoss(ctx, e, time);
    ctx.restore();
  }
}

function drawTadpole(ctx: CanvasRenderingContext2D, e: GameState['enemies'][number], time: number): void {
  ctx.rotate(e.angle);
  const wig = Math.sin(time * 12 + e.id) * 7;
  // 尾巴
  ctx.strokeStyle = '#241440';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-9, 0);
  ctx.quadraticCurveTo(-22, wig * 0.4, -31, wig);
  ctx.stroke();
  // 紫色微光底，帮助从深水里分离
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, e.r + 12);
  halo.addColorStop(0, 'rgba(150,90,220,0.35)');
  halo.addColorStop(1, 'rgba(150,90,220,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, e.r + 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const bg = ctx.createRadialGradient(-4, -5, 2, 0, 0, e.r + 4);
  bg.addColorStop(0, '#5d3c86');
  bg.addColorStop(1, '#1a0e2e');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(0, 0, e.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(196,150,255,0.4)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // 朱红眼睛
  ctx.fillStyle = '#ff6a6a';
  ctx.shadowColor = 'rgba(255,80,80,0.9)';
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.arc(6, -4.5, 3, 0, Math.PI * 2);
  ctx.arc(6, 4.5, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  if (e.hurt > 0) {
    ctx.fillStyle = `rgba(255,255,255,${e.hurt * 0.7})`;
    ctx.beginPath();
    ctx.arc(0, 0, e.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawToad(ctx: CanvasRenderingContext2D, e: GameState['enemies'][number], time: number): void {
  const breathe = 1 + Math.sin(time * 3 + e.id) * 0.04;
  ctx.scale(breathe, breathe);
  // 影子
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(3, 8, e.r * 1.05, e.r * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  const bg = ctx.createRadialGradient(-8, -10, 4, 0, 0, e.r * 1.2);
  bg.addColorStop(0, '#6b4596');
  bg.addColorStop(0.6, '#432863');
  bg.addColorStop(1, '#221238');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.ellipse(0, 2, e.r, e.r * 0.88, 0, 0, Math.PI * 2);
  ctx.fill();
  // 疣粒
  ctx.fillStyle = 'rgba(30,16,50,0.8)';
  const bumps: Array<[number, number, number]> = [[-12, -6, 4], [10, -10, 3.4], [14, 4, 4.4], [-6, 10, 3], [0, -14, 3]];
  for (const [x, y, r] of bumps) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // 肚皮
  ctx.fillStyle = 'rgba(190,160,220,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 10, e.r * 0.55, e.r * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  // 眼睛
  for (const sx of [-9, 9]) {
    ctx.fillStyle = '#2a1742';
    ctx.beginPath();
    ctx.arc(sx, -e.r * 0.62, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff6b6b';
    ctx.beginPath();
    ctx.arc(sx, -e.r * 0.62, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#200';
    ctx.beginPath();
    ctx.arc(sx, -e.r * 0.62, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  // 嘴
  ctx.strokeStyle = 'rgba(10,4,20,0.8)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 2, e.r * 0.5, 0.25, Math.PI - 0.25);
  ctx.stroke();
  if (e.hurt > 0) {
    ctx.fillStyle = `rgba(255,255,255,${e.hurt * 0.65})`;
    ctx.beginPath();
    ctx.ellipse(0, 2, e.r, e.r * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawEel(ctx: CanvasRenderingContext2D, e: GameState['enemies'][number], time: number): void {
  // 瞄准虚线
  if (e.mode === 1) {
    ctx.save();
    ctx.rotate(0);
    ctx.strokeStyle = `rgba(255,110,110,${0.4 + 0.3 * Math.sin(time * 16)})`;
    ctx.lineWidth = 4;
    ctx.setLineDash([18, 14]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(e.chargeX * 520, e.chargeY * 520);
    ctx.stroke();
    ctx.restore();
  }
  const segs = 9;
  for (let k = segs; k >= 0; k--) {
    const back = k * 12;
    const wave = Math.sin(time * 10 - k * 0.7 + e.id) * (3 + k * 0.7);
    const px = -Math.cos(e.angle) * back + Math.cos(e.angle + Math.PI / 2) * wave;
    const py = -Math.sin(e.angle) * back + Math.sin(e.angle + Math.PI / 2) * wave;
    const rr = e.r * (1 - k / (segs + 2));
    const sg = ctx.createRadialGradient(px - 2, py - 2, 1, px, py, rr + 2);
    sg.addColorStop(0, '#5a3a86');
    sg.addColorStop(1, '#241338');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(px, py, rr, 0, Math.PI * 2);
    ctx.fill();
  }
  // 头
  ctx.rotate(e.angle);
  const hg = ctx.createRadialGradient(-3, -4, 2, 0, 0, e.r + 3);
  hg.addColorStop(0, '#6b47a0');
  hg.addColorStop(1, '#2a1746');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.ellipse(2, 0, e.r + 3, e.r * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff5a5a';
  ctx.beginPath();
  ctx.arc(8, -5, 2.8, 0, Math.PI * 2);
  ctx.arc(8, 5, 2.8, 0, Math.PI * 2);
  ctx.fill();
  if (e.hurt > 0) {
    ctx.fillStyle = `rgba(255,255,255,${e.hurt * 0.6})`;
    ctx.beginPath();
    ctx.ellipse(2, 0, e.r + 3, e.r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBoss(ctx: CanvasRenderingContext2D, e: GameState['enemies'][number], time: number): void {
  // 冲锋预警
  if (e.mode === 1) {
    ctx.save();
    ctx.strokeStyle = `rgba(255,90,90,${0.35 + 0.25 * Math.sin(time * 14)})`;
    ctx.lineWidth = 10;
    ctx.setLineDash([30, 20]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(e.chargeX * 700, e.chargeY * 700);
    ctx.stroke();
    ctx.restore();
  }
  // 外围墨须
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + time * 0.5;
    const wob = Math.sin(time * 2.4 + i) * 14;
    const x = Math.cos(a) * (e.r * 0.85 + wob);
    const y = Math.sin(a) * (e.r * 0.85 + wob);
    const rg = ctx.createRadialGradient(x, y, 2, x, y, 34);
    rg.addColorStop(0, 'rgba(70,40,110,0.95)');
    rg.addColorStop(1, 'rgba(20,10,36,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, 34, 0, Math.PI * 2);
    ctx.fill();
  }
  // 本体
  const bg = ctx.createRadialGradient(-16, -20, 10, 0, 0, e.r * 1.25);
  bg.addColorStop(0, '#5b3a86');
  bg.addColorStop(0.55, '#33204f');
  bg.addColorStop(1, '#140a24');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(0, 0, e.r, 0, Math.PI * 2);
  ctx.fill();
  // 裂纹紫光
  ctx.strokeStyle = 'rgba(190,120,255,0.5)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3 + 0.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * e.r * 0.3, Math.sin(a) * e.r * 0.3);
    ctx.lineTo(Math.cos(a + 0.2) * e.r * 0.7, Math.sin(a + 0.2) * e.r * 0.7);
    ctx.lineTo(Math.cos(a - 0.1) * e.r * 0.95, Math.sin(a - 0.1) * e.r * 0.95);
    ctx.stroke();
  }
  // 角
  ctx.fillStyle = '#0e071c';
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sx * e.r * 0.5, -e.r * 0.7);
    ctx.lineTo(sx * e.r * 0.85, -e.r * 1.25);
    ctx.lineTo(sx * e.r * 0.2, -e.r * 0.95);
    ctx.closePath();
    ctx.fill();
  }
  // 巨眼（睁眼程度 e.eye）
  const open = Math.max(0.08, e.eye);
  ctx.save();
  ctx.translate(0, -6);
  ctx.fillStyle = '#e8e4f4';
  ctx.beginPath();
  ctx.ellipse(0, 0, 30, 22 * open, 0, 0, Math.PI * 2);
  ctx.fill();
  if (open > 0.3) {
    ctx.fillStyle = '#7a3cff';
    ctx.beginPath();
    ctx.arc(0, 0, 12 * open, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a0830';
    ctx.beginPath();
    ctx.arc(0, 0, 6 * open, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(-4 * open, -4 * open, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // 眼睑
  ctx.fillStyle = '#241438';
  ctx.beginPath();
  ctx.ellipse(0, -22 * (1 - open) - 2, 32, 22 * (1 - open) + 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // 獠牙
  ctx.fillStyle = '#d8d2e8';
  for (const sx of [-14, 0, 14]) {
    ctx.beginPath();
    ctx.moveTo(sx - 5, e.r * 0.45);
    ctx.lineTo(sx + 5, e.r * 0.45);
    ctx.lineTo(sx, e.r * 0.66);
    ctx.closePath();
    ctx.fill();
  }
  if (e.hurt > 0) {
    ctx.fillStyle = `rgba(255,255,255,${e.hurt * 0.5})`;
    ctx.beginPath();
    ctx.arc(0, 0, e.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- 粒子 / 浮字 / 池岸 ----------------------------------------------------

function drawParticles(ctx: CanvasRenderingContext2D, g: GameState): void {
  for (const p of g.particles) {
    const k = Math.max(0, p.life / p.maxLife);
    ctx.save();
    if (p.kind === 'ring') {
      ctx.globalAlpha = k * 0.9;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size + (1 - k) * 64, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'spark') {
      ctx.globalAlpha = k;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
      ctx.stroke();
    } else if (p.kind === 'glow') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = k;
      const gr = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.size * 3.2);
      gr.addColorStop(0, p.color);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'ink') {
      ctx.globalAlpha = k * 0.8;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - k * 0.5), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = k;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + k * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawTexts(ctx: CanvasRenderingContext2D, g: GameState): void {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const t of g.texts) {
    const a = Math.min(1, t.life / (t.maxLife * 0.6));
    ctx.globalAlpha = a;
    ctx.font = `800 ${t.size}px ${FONT_CJK}`;
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(4,12,22,0.85)';
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.restore();
}

function drawRim(ctx: CanvasRenderingContext2D): void {
  // 石砌池岸
  ctx.save();
  const rim = 30;
  const grad = ctx.createLinearGradient(0, 0, 0, rim);
  grad.addColorStop(0, '#39424f');
  grad.addColorStop(1, '#1d242e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WORLD, rim);
  const grad2 = ctx.createLinearGradient(0, WORLD - rim, 0, WORLD);
  grad2.addColorStop(0, '#1d242e');
  grad2.addColorStop(1, '#39424f');
  ctx.fillStyle = grad2;
  ctx.fillRect(0, WORLD - rim, WORLD, rim);
  ctx.fillStyle = '#232b36';
  ctx.fillRect(0, 0, rim, WORLD);
  ctx.fillRect(WORLD - rim, 0, rim, WORLD);
  // 石缝
  ctx.strokeStyle = 'rgba(8,12,18,0.6)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 10; i++) {
    const p = (i / 10) * WORLD;
    ctx.beginPath();
    ctx.moveTo(p, 4);
    ctx.lineTo(p + 14, rim - 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p, WORLD - 4);
    ctx.lineTo(p - 14, WORLD - rim + 4);
    ctx.stroke();
  }
  // 内沿水光
  ctx.strokeStyle = 'rgba(150,220,255,0.22)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(rim + 1, rim + 1, WORLD - rim * 2 - 2, WORLD - rim * 2 - 2);
  ctx.restore();
}
