/**
 * Autopilot. Drives the title-screen demo and the tutorial demonstration, and lets the unit tests
 * prove that every encounter can actually be beaten by playing the real rules.
 */
import { ARENA_R } from './content.ts';
import { diff, isBoss, isTargetable } from './core.ts';
import { emptyInput } from './engine.ts';
import { clamp, wrapAngle } from './mathx.ts';
import { chainLength, inSweetArc } from './star.ts';
import type { Enemy, InputFrame, RunState } from './types.ts';

/** `ace` reacts instantly; `casual` plays like a first-time player and is used for balance checks */
export type BotProfile = 'ace' | 'casual';

export interface BotMemory {
  profile: BotProfile;
  held: boolean;
  pressedRecall: boolean;
  strafe: 1 | -1;
  think: number;
  releaseHeat: number;
  /** Casual-profile lapses, re-rolled every think tick */
  notice: boolean;
  aimError: number;
  patience: boolean;
  tryCatch: boolean;
}

export function createBotMemory(profile: BotProfile = 'ace'): BotMemory {
  return { profile, held: false, pressedRecall: false, strafe: 1, think: 0, releaseHeat: 0.75, notice: true, aimError: 0, patience: true, tryCatch: true };
}

function chooseTarget(s: RunState): Enemy | null {
  let best: Enemy | null = null;
  let bestScore = Infinity;
  for (const e of s.enemies) {
    if (!isTargetable(e) || (e.kind === 'lantern' && e.state === 'fuse')) continue;
    let score = Math.hypot(e.x - s.hero.x, e.y - s.hero.y);
    if (e.kind === 'archer') score -= 90;
    if (isBoss(e.kind)) score -= e.state === 'stunned' ? 600 : 60;
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

/** Direction to flee if something is about to land, or null when it is safe */
function threat(s: RunState): { x: number; y: number; urgent: boolean } | null {
  const h = s.hero;
  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    const dx = h.x - e.x;
    const dy = h.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const side = wrapAngle(Math.atan2(dy, dx) - e.face) >= 0 ? 1 : -1;
    const lateral = { x: Math.cos(e.face + (side * Math.PI) / 2), y: Math.sin(e.face + (side * Math.PI) / 2) };
    const remaining = e.dur - e.t;
    if (e.kind === 'lion' || e.kind === 'hound') {
      if (e.state === 'windup' && (e.attack === 'charge' || e.attack === 'rush' || e.attack === 'bite')) return { ...lateral, urgent: remaining < 0.16 };
      if (e.state === 'act' && (e.attack === 'charge' || e.attack === 'rush' || e.attack === 'bite') && d < 300) return { ...lateral, urgent: d < 190 };
      if ((e.state === 'leap' || (e.state === 'windup' && e.attack === 'pounce')) && Math.hypot(h.x - e.aimX, h.y - e.aimY) < 190) {
        const ax = h.x - e.aimX;
        const ay = h.y - e.aimY;
        const n = Math.hypot(ax, ay);
        return { x: n > 2 ? ax / n : 1, y: n > 2 ? ay / n : 0, urgent: e.state === 'leap' && remaining < 0.2 };
      }
    } else if (e.state === 'windup' || e.state === 'fuse') {
      const reach = e.kind === 'brute' ? 175 : e.kind === 'lantern' ? (e.stage === 0 ? 135 : 0) : e.kind === 'archer' ? 0 : 130;
      if (d < reach) return { x: dx / d, y: dy / d, urgent: remaining < 0.17 };
    }
  }
  for (const z of s.zones) {
    if (z.kind !== 'ring' || z.done) continue;
    const d = Math.hypot(h.x - z.x, h.y - z.y);
    if (d > z.r && d - z.r < 62) return { x: (h.x - z.x) / (d || 1), y: (h.y - z.y) / (d || 1), urgent: d - z.r < 40 };
  }
  for (const b of s.bolts) {
    if (b.friendly) continue;
    const dx = h.x - b.x;
    const dy = h.y - b.y;
    const d = Math.hypot(dx, dy);
    if (d < 110 && dx * b.vx + dy * b.vy > 0) {
      const sp = Math.hypot(b.vx, b.vy) || 1;
      return { x: -b.vy / sp, y: b.vx / sp, urgent: d < 55 };
    }
  }
  return null;
}

export function botInput(s: RunState, m: BotMemory, dt: number): InputFrame {
  const input = emptyInput();
  const h = s.hero;
  const st = s.star;
  const target = chooseTarget(s);
  m.think -= dt;
  if (m.think <= 0) {
    const casual = m.profile === 'casual';
    const roll = (k: number) => {
      const v = Math.sin((s.time + k) * 12.9898 + s.seed) * 43758.5453;
      return v - Math.floor(v);
    };
    m.think = casual ? 0.7 : 1.4;
    m.strafe = roll(1) > 0.5 ? 1 : -1;
    m.releaseHeat = casual ? 0.35 + 0.65 * roll(2) : 0.62 + 0.38 * roll(2);
    m.notice = !casual || roll(3) < 0.45;
    m.aimError = casual ? (roll(4) - 0.5) * 0.7 : 0;
    m.patience = !casual || roll(5) < 0.4;
    m.tryCatch = !casual || roll(6) < 0.35;
  }

  const tx = target ? target.x : 0;
  const ty = target ? target.y : 0;
  const dx = tx - h.x;
  const dy = ty - h.y;
  const dist = Math.hypot(dx, dy) || 1;
  const aim = Math.atan2(dy, dx) + m.aimError;
  input.aimX = target ? h.x + Math.cos(aim) * dist : h.x + 100;
  input.aimY = target ? h.y + Math.sin(aim) * dist : h.y;

  // Footwork: hold a mid distance, circle, and drift back toward the middle of the terrace.
  let mx = 0;
  let my = 0;
  if (target) {
    const want = target.kind === 'shield' ? 170 : isBoss(target.kind) ? 240 : 200;
    const radial = clamp((dist - want) / 90, -1, 1);
    mx = (dx / dist) * radial - (dy / dist) * m.strafe * 0.7;
    my = (dy / dist) * radial + (dx / dist) * m.strafe * 0.7;
  }
  for (const e of s.enemies) {
    if (!isTargetable(e)) continue;
    const ex = h.x - e.x;
    const ey = h.y - e.y;
    const d = Math.hypot(ex, ey) || 1;
    const room = e.r + 90;
    if (d < room) {
      mx += (ex / d) * ((room - d) / room) * 2.4;
      my += (ey / d) * ((room - d) / room) * 2.4;
    }
  }
  const fromCentre = Math.hypot(h.x, h.y);
  if (fromCentre > ARENA_R * 0.6) {
    mx -= (h.x / fromCentre) * ((fromCentre - ARENA_R * 0.6) / 120);
    my -= (h.y / fromCentre) * ((fromCentre - ARENA_R * 0.6) / 120);
  }
  const danger = m.notice ? threat(s) : null;
  if (danger) {
    mx = danger.x - (fromCentre > ARENA_R * 0.75 ? h.x / fromCentre : 0);
    my = danger.y - (fromCentre > ARENA_R * 0.75 ? h.y / fromCentre : 0);
    if (danger.urgent && h.dashCd <= 0) input.dashPress = true;
  }
  input.moveX = clamp(mx, -1, 1);
  input.moveY = clamp(my, -1, 1);

  if (h.energy >= 100 && target) {
    const crowd = s.enemies.filter((e) => isTargetable(e) && Math.hypot(e.x - tx, e.y - ty) < 190).length;
    if (isBoss(target.kind) || crowd >= 4 || h.hp < h.maxHp * 0.35) input.ultPress = true;
  }

  const L = chainLength(s);
  const wasHeld = m.held;
  let hold = false;
  if (st.mode === 'drag') {
    hold = !!target && dist < L * 2.6;
    m.pressedRecall = false;
  } else if (st.mode === 'whirl') {
    const ready = st.heat >= m.releaseHeat && !!target && dist < L * 2.1 + (target?.r ?? 0);
    // Keep holding until the star is inside the golden arc, then let go.
    hold = !(ready && (!m.patience || inSweetArc(s, aim) || st.t > 3.6)) && !!target;
  } else if (st.mode === 'recall') {
    const back = Math.hypot(st.x - h.x, st.y - h.y);
    const speed = Math.hypot(st.vx, st.vy);
    if (m.tryCatch && !m.pressedRecall && st.t > 0.02 && (back - 30) / Math.max(speed, 1) < diff(s).catchWindow * 0.8) {
      m.pressedRecall = true;
      hold = true;
      input.whirlPress = true;
    } else hold = m.pressedRecall;
  }
  input.whirlHeld = hold;
  if (hold && !wasHeld && st.mode !== 'recall') input.whirlPress = true;
  m.held = hold;
  return input;
}
