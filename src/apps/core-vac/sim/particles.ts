/** Flying matter: sprayed streams, enemy spit and explosion debris. Struct-of-arrays pool. */

export const OWNER_WORLD = 0;
export const OWNER_PLAYER = 1;
export const OWNER_ENEMY = 2;

export const MAX_PARTICLES = 4200;

export class ParticlePool {
  count = 0;
  readonly x = new Float32Array(MAX_PARTICLES);
  readonly y = new Float32Array(MAX_PARTICLES);
  readonly vx = new Float32Array(MAX_PARTICLES);
  readonly vy = new Float32Array(MAX_PARTICLES);
  readonly m = new Uint8Array(MAX_PARTICLES);
  readonly owner = new Uint8Array(MAX_PARTICLES);
  readonly age = new Uint16Array(MAX_PARTICLES);

  add(x: number, y: number, vx: number, vy: number, m: number, owner: number): boolean {
    if (this.count >= MAX_PARTICLES) return false;
    const i = this.count++;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.m[i] = m;
    this.owner[i] = owner;
    this.age[i] = 0;
    return true;
  }

  /** Swap-remove: callers iterating downwards stay valid. */
  remove(i: number): void {
    const last = --this.count;
    if (i === last) return;
    this.x[i] = this.x[last]!;
    this.y[i] = this.y[last]!;
    this.vx[i] = this.vx[last]!;
    this.vy[i] = this.vy[last]!;
    this.m[i] = this.m[last]!;
    this.owner[i] = this.owner[last]!;
    this.age[i] = this.age[last]!;
  }

  clear(): void {
    this.count = 0;
  }
}
