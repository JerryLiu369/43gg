import type { GameEvent } from '../engine.ts';

export const gain = (value: number) => '+' + Math.max(1, Math.round(value)).toLocaleString('en-US');
type Drop = Extract<GameEvent, { type: 'break' }>;
type Fall = Extract<GameEvent, { type: 'fall' }>;
export type Label<T> = { event: T; value: number; age: number; bump: number };

// 浮字独立于坠枝和飞花，合并报酬不会延长粒子或枝条的生命。
export class Feedback {
  drops: Label<Drop>[] = [];
  limb?: Label<Fall>;
  private critWait = 0;
  private limbWait = 0;
  age(dt: number) {
    this.critWait = Math.max(0, this.critWait - dt);
    this.limbWait = Math.max(0, this.limbWait - dt);
    for (const label of this.drops) {
      label.age += dt;
      label.bump += dt;
    }
    this.drops = this.drops.filter((d) => d.age < 0.74);
    if (this.limb) {
      this.limb.age += dt;
      this.limb.bump += dt;
      if (this.limb.age >= 0.94) this.limb = undefined;
    }
  }
  private merge<T>(label: Label<T>, value: number) {
    label.value += value;
    label.age = Math.min(label.age, 0.19);
    label.bump = 0;
  }
  private drop(e: Drop, scale: number) {
    let nearest: Label<Drop> | undefined;
    let best = Infinity;
    for (const label of this.drops) {
      const d = Math.hypot(e.x - label.event.x, e.y - label.event.y) * scale;
      if (label.age < 0.38 && d < 112 && d < best) {
        nearest = label;
        best = d;
      }
    }
    if (nearest) this.merge(nearest, e.value);
    else {
      // 第七处不再增加浮字，把它并入距离最近的一处，保留精确总额。
      if (this.drops.length === 6) {
        const distance = (d: Label<Drop>) => (e.x - d.event.x) ** 2 + (e.y - d.event.y) ** 2;
        const closest = this.drops.reduce((a, b) => (distance(a) < distance(b) ? a : b));
        const weight = e.value / Math.max(0.001, e.value + closest.value);
        if (closest.age === 0) {
          closest.event = {
            ...closest.event,
            x: closest.event.x + (e.x - closest.event.x) * weight,
            y: closest.event.y + (e.y - closest.event.y) * weight,
          };
        }
        this.merge(closest, e.value);
      } else this.drops.push({ event: e, value: e.value, age: 0, bump: 0 });
    }
  }
  push(events: GameEvent[], scale: number) {
    let crit = false,
      fall = false;
    for (const e of events) {
      if (e.type === 'hit' && e.crit) crit = true;
      if (e.type === 'break') this.drop(e, scale);
      if (e.type === 'fall') {
        fall = true;
        if (this.limb) this.merge(this.limb, e.value);
        else this.limb = { event: e, value: e.value, age: 0, bump: 0 };
      }
    }
    // 同帧优先折枝，只消费实际触发的那一档顿帧。
    if (fall && this.limbWait <= 1e-8) {
      this.limbWait = 0.5;
      return 0.06;
    }
    if (crit && this.critWait <= 1e-8) {
      this.critWait = 0.8;
      return 0.04;
    }
    return 0;
  }
}
