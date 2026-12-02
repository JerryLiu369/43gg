/** Pooled visual effects. Cosmetic only: uses Math.random and never feeds back into the simulation. */
import { TAU, clamp, easeOut } from '../mathx.ts';
import { TILT, drawGlow, type Ctx, type GlowColor } from './draw.ts';

type Kind = 'spark' | 'ember' | 'chunk' | 'smoke' | 'ring' | 'text' | 'bolt' | 'flash' | 'slash' | 'ghost';

interface Particle {
  kind: Kind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  t: number;
  life: number;
  size: number;
  color: string;
  glow: GlowColor;
  rot: number;
  spin: number;
  text: string;
  tx: number;
  ty: number;
}

const MAX = 900;

export class Effects {
  private readonly items: Particle[] = [];

  clear(): void {
    this.items.length = 0;
  }

  private add(p: Partial<Particle> & { kind: Kind; x: number; y: number; life: number }): void {
    if (this.items.length >= MAX) this.items.shift();
    this.items.push({ z: 0, vx: 0, vy: 0, vz: 0, t: 0, size: 3, color: '#fff', glow: 'gold', rot: 0, spin: 0, text: '', tx: 0, ty: 0, ...p });
  }

  sparks(x: number, y: number, z: number, count: number, speed: number, color: string, dirX = 0, dirY = 0): void {
    const base = dirX || dirY ? Math.atan2(dirY, dirX) : null;
    for (let i = 0; i < count; i += 1) {
      const a = base === null ? Math.random() * TAU : base + (Math.random() - 0.5) * 1.7;
      const v = speed * (0.3 + Math.random() * 0.9);
      this.add({ kind: 'spark', x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 60 + Math.random() * 260, life: 0.2 + Math.random() * 0.35, size: 1.4 + Math.random() * 1.8, color });
    }
  }

  embers(x: number, y: number, z: number, count: number, glow: GlowColor, spread: number): void {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * TAU;
      const v = Math.random() * spread;
      this.add({ kind: 'ember', x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 8, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 20 + Math.random() * 120, life: 0.4 + Math.random() * 0.9, size: 3 + Math.random() * 6, glow });
    }
  }

  chunks(x: number, y: number, colors: string[], count: number, dirX: number, dirY: number): void {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * TAU;
      const v = 70 + Math.random() * 220;
      this.add({
        kind: 'chunk',
        x,
        y,
        z: 14 + Math.random() * 30,
        vx: Math.cos(a) * v + dirX * 0.45,
        vy: Math.sin(a) * v + dirY * 0.45,
        vz: 140 + Math.random() * 320,
        life: 0.7 + Math.random() * 0.8,
        size: 3 + Math.random() * 5.5,
        color: colors[i % colors.length],
        rot: Math.random() * TAU,
        spin: (Math.random() - 0.5) * 18,
      });
    }
  }

  smoke(x: number, y: number, count: number, size: number, color = '60,46,96'): void {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * TAU;
      const v = Math.random() * 90;
      this.add({ kind: 'smoke', x: x + Math.cos(a) * size * 0.5, y: y + Math.sin(a) * size * 0.5, z: 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 14 + Math.random() * 40, life: 0.45 + Math.random() * 0.55, size: size * (0.5 + Math.random() * 0.7), color });
    }
  }

  ring(x: number, y: number, radius: number, color: string, life = 0.4, width = 6): void {
    this.add({ kind: 'ring', x, y, life, size: radius, color, spin: width });
  }

  text(x: number, y: number, z: number, text: string, color: string, size: number): void {
    this.add({ kind: 'text', x: x + (Math.random() - 0.5) * 20, y, z, vz: 80, life: 0.75, text, color, size });
  }

  lightning(x: number, y: number, tx: number, ty: number): void {
    this.add({ kind: 'bolt', x, y, tx, ty, life: 0.22 });
  }

  flash(x: number, y: number, radius: number, glow: GlowColor, life = 0.3): void {
    this.add({ kind: 'flash', x, y, z: 20, life, size: radius, glow });
  }

  slash(x: number, y: number, dirX: number, dirY: number, size: number, color: string): void {
    this.add({ kind: 'slash', x, y, z: 26, life: 0.16, size, color, rot: Math.atan2(dirY * TILT, dirX) });
  }

  ghost(x: number, y: number, facing: number): void {
    this.add({ kind: 'ghost', x, y, life: 0.28, rot: facing });
  }

  update(dt: number): void {
    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const p = this.items[i];
      p.t += dt;
      if (p.t >= p.life) {
        this.items.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rot += p.kind === 'chunk' ? p.spin * dt : 0;
      if (p.kind === 'spark' || p.kind === 'chunk') {
        p.vz -= 950 * dt;
        if (p.z < 0) {
          p.z = 0;
          p.vz *= -0.36;
          p.vx *= 0.62;
          p.vy *= 0.62;
          p.spin *= 0.5;
        }
      } else if (p.kind === 'ember') {
        p.vx *= 1 - dt * 2.4;
        p.vy *= 1 - dt * 2.4;
        p.vz += 20 * dt;
      } else if (p.kind === 'smoke') {
        p.vx *= 1 - dt * 3;
        p.vy *= 1 - dt * 3;
      } else if (p.kind === 'text') p.vz *= 1 - dt * 4;
    }
  }

  /** Opaque debris and smoke, drawn before lighting */
  drawSolid(ctx: Ctx): void {
    for (const p of this.items) {
      const k = 1 - p.t / p.life;
      if (p.kind === 'chunk') {
        ctx.save();
        ctx.translate(p.x, p.y * TILT - p.z);
        ctx.rotate(p.rot);
        ctx.globalAlpha = clamp(k * 3, 0, 1);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(-p.size, -p.size * 0.4);
        ctx.lineTo(p.size * 0.8, -p.size * 0.7);
        ctx.lineTo(p.size * 0.3, p.size * 0.9);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'smoke') {
        const r = p.size * (0.6 + (1 - k) * 1.1);
        ctx.fillStyle = `rgba(${p.color},${k * 0.36})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y * TILT - p.z, r, 0, TAU);
        ctx.fill();
      }
    }
  }

  /** Light contributions for the lightmap */
  lights(add: (x: number, y: number, r: number, color: GlowColor, a: number) => void): void {
    for (const p of this.items) {
      if (p.kind === 'flash') add(p.x, p.y * TILT - p.z, p.size * 1.5, p.glow, 1 - p.t / p.life);
    }
  }

  /** Additive effects, drawn after lighting */
  drawLit(ctx: Ctx): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const p of this.items) {
      const k = 1 - p.t / p.life;
      const sy = p.y * TILT - p.z;
      switch (p.kind) {
        case 'spark': {
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = clamp(k * 2, 0, 1);
          ctx.lineWidth = p.size;
          ctx.beginPath();
          ctx.moveTo(p.x, sy);
          ctx.lineTo(p.x - p.vx * 0.028, sy - (p.vy * TILT - p.vz) * 0.028);
          ctx.stroke();
          ctx.globalAlpha = 1;
          break;
        }
        case 'ember':
          drawGlow(ctx, p.x, sy, p.size * (0.5 + k), p.glow, k);
          break;
        case 'flash':
          drawGlow(ctx, p.x, sy, p.size * (0.7 + (1 - k) * 0.6), p.glow, k * k * 0.46);
          break;
        case 'ring': {
          const r = p.size * easeOut(p.t / p.life);
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = k * 0.62;
          ctx.lineWidth = p.spin * k * 0.62 + 0.8;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y * TILT, r, r * TILT, 0, 0, TAU);
          ctx.stroke();
          ctx.globalAlpha = 1;
          break;
        }
        case 'slash': {
          const grow = easeOut(p.t / p.life);
          ctx.save();
          ctx.translate(p.x, sy);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.globalAlpha = k * 0.62;
          const len = p.size * (0.6 + grow);
          ctx.beginPath();
          ctx.moveTo(-len, 0);
          ctx.quadraticCurveTo(0, -p.size * 0.16 * k, len, 0);
          ctx.quadraticCurveTo(0, p.size * 0.16 * k, -len, 0);
          ctx.fill();
          // Cross spark at the contact point
          ctx.beginPath();
          ctx.moveTo(0, -len * 0.55);
          ctx.quadraticCurveTo(p.size * 0.1 * k, 0, 0, len * 0.55);
          ctx.quadraticCurveTo(-p.size * 0.1 * k, 0, 0, -len * 0.55);
          ctx.fill();
          ctx.restore();
          ctx.globalAlpha = 1;
          break;
        }
        case 'bolt': {
          const ax = p.x;
          const ay = p.y * TILT - 28;
          const bx = p.tx;
          const by = p.ty * TILT - 28;
          for (let pass = 0; pass < 2; pass += 1) {
            ctx.strokeStyle = pass ? '#f2fbff' : 'rgba(120,180,255,0.6)';
            ctx.lineWidth = (pass ? 1.6 : 6) * k;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            for (let i = 1; i < 8; i += 1) {
              const t = i / 8;
              ctx.lineTo(ax + (bx - ax) * t + (Math.random() - 0.5) * 24, ay + (by - ay) * t + (Math.random() - 0.5) * 24);
            }
            ctx.lineTo(bx, by);
            ctx.stroke();
          }
          break;
        }
        case 'ghost': {
          ctx.globalAlpha = k * 0.5;
          ctx.fillStyle = '#ff7a50';
          const x = p.x;
          const y = p.y * TILT;
          ctx.beginPath();
          ctx.moveTo(x - 22, y - 44);
          ctx.quadraticCurveTo(x, y - 72, x + 22, y - 44);
          ctx.quadraticCurveTo(x + 10, y - 40, x + 11, y - 24);
          ctx.lineTo(x + 8, y);
          ctx.lineTo(x - 8, y);
          ctx.lineTo(x - 11, y - 24);
          ctx.quadraticCurveTo(x - 10 - p.rot * 8, y - 40, x - 22, y - 44);
          ctx.fill();
          ctx.globalAlpha = 1;
          break;
        }
        default:
          break;
      }
    }
    ctx.restore();
    for (const p of this.items) {
      if (p.kind !== 'text') continue;
      const k = 1 - p.t / p.life;
      const pop = 1 + Math.max(0, 0.12 - p.t) * 4;
      ctx.globalAlpha = clamp(k * 2.4, 0, 1);
      ctx.font = `800 ${p.size * pop}px "Barlow Condensed", "Noto Sans SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(14,8,28,0.85)';
      ctx.strokeText(p.text, p.x, p.y * TILT - p.z);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y * TILT - p.z);
      ctx.globalAlpha = 1;
    }
  }
}
