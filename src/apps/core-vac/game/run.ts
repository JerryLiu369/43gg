/** A shift: the state that carries across floors, and the vending machine between them. */
import { M } from '../sim/materials.ts';
import { Rng, hashSeed } from '../sim/rng.ts';
import { HEAL_AMOUNT, HEAL_PRICE, REROLL_PRICE, UPGRADE_BY_ID, deriveStats, priceOf, rollOffers } from './upgrades.ts';
import type { UpgradeId } from './upgrades.ts';
import type { Difficulty, RunState, Tank } from './types.ts';

export function emptyTank(): Tank {
  return { mat: M.EMPTY, amount: 0 };
}

export function createRun(seed: number, difficulty: Difficulty): RunState {
  return {
    seed: seed >>> 0,
    difficulty,
    floor: 0,
    hp: 100,
    gold: 0,
    upgrades: {},
    tanks: [{ mat: M.SAND, amount: 300 }, emptyTank(), emptyTank()],
    active: 0,
    stats: { kills: 0, combos: 0, goldEarned: 0, sucked: 0, ticks: 0 },
  };
}

export function cloneRun(run: RunState): RunState {
  return {
    ...run,
    upgrades: { ...run.upgrades },
    tanks: run.tanks.map((t) => ({ ...t })),
    stats: { ...run.stats },
  };
}

export interface Shop {
  offers: UpgradeId[];
  rerolls: number;
  healed: boolean;
}

function offersFor(run: RunState, rerolls: number): UpgradeId[] {
  return rollOffers(new Rng(hashSeed(run.seed, run.floor, rerolls, 0x5a09)), run.upgrades, 3);
}

export function openShop(run: RunState): Shop {
  return { offers: offersFor(run, 0), rerolls: 0, healed: false };
}

export function offerPrice(run: RunState, id: UpgradeId): number {
  return priceOf(id, run.upgrades[id] ?? 0, run.floor);
}

export function buyUpgrade(run: RunState, shop: Shop, id: UpgradeId): boolean {
  if (!shop.offers.includes(id)) return false;
  const level = run.upgrades[id] ?? 0;
  if (level >= UPGRADE_BY_ID[id].max) return false;
  const price = offerPrice(run, id);
  if (run.gold < price) return false;
  run.gold -= price;
  run.upgrades[id] = level + 1;
  shop.offers = shop.offers.filter((o) => o !== id);
  const stats = deriveStats(run.upgrades);
  if (id === 'suit') run.hp = Math.min(stats.maxHp, run.hp + 30);
  while (run.tanks.length < stats.slots) run.tanks.push(emptyTank());
  return true;
}

export function buyHeal(run: RunState, shop: Shop): boolean {
  const max = deriveStats(run.upgrades).maxHp;
  if (shop.healed || run.gold < HEAL_PRICE || run.hp >= max) return false;
  run.gold -= HEAL_PRICE;
  run.hp = Math.min(max, run.hp + HEAL_AMOUNT);
  shop.healed = true;
  return true;
}

export function reroll(run: RunState, shop: Shop): boolean {
  if (run.gold < REROLL_PRICE) return false;
  run.gold -= REROLL_PRICE;
  shop.rerolls++;
  shop.offers = offersFor(run, shop.rerolls);
  return true;
}
