/** Company vending machine: backpack modifications bought between floors. */
import { Rng } from '../sim/rng.ts';

export type UpgradeId =
  | 'tank'
  | 'slot'
  | 'turbine'
  | 'nozzle'
  | 'jet'
  | 'suit'
  | 'asbestos'
  | 'rubber'
  | 'drill'
  | 'flint'
  | 'accelerant'
  | 'blaster'
  | 'magnet'
  | 'filter';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  desc: string;
  max: number;
  cost: number;
}

export const UPGRADES: ReadonlyArray<UpgradeDef> = [
  { id: 'tank', name: '加厚储罐', desc: '每个储罐容量 +45%', max: 3, cost: 70 },
  { id: 'slot', name: '外挂副罐', desc: '多背一个储罐', max: 1, cost: 160 },
  { id: 'turbine', name: '涡轮吸口', desc: '吸力更强、吸得更远', max: 3, cost: 80 },
  { id: 'nozzle', name: '高压喷嘴', desc: '喷射更猛，命中伤害 +25%', max: 3, cost: 90 },
  { id: 'jet', name: '喷气扩容', desc: '喷气燃料 +40%，回充更快', max: 3, cost: 60 },
  { id: 'suit', name: '加厚工服', desc: '生命上限 +30，并立即回复 30', max: 3, cost: 85 },
  { id: 'asbestos', name: '隔热衬里', desc: '火焰与熔岩伤害 -45%', max: 2, cost: 90 },
  { id: 'rubber', name: '防腐胶衣', desc: '强酸伤害 -55%，沙埋不掉血', max: 1, cost: 80 },
  { id: 'drill', name: '金刚吸钻', desc: '连岩石和黑曜岩也能吸碎', max: 1, cost: 130 },
  { id: 'flint', name: '连珠火石', desc: '一次打出更多火星，冷却更短', max: 2, cost: 65 },
  { id: 'accelerant', name: '助燃添加剂', desc: '燃烧伤害 +60%', max: 2, cost: 75 },
  { id: 'blaster', name: '爆破资质证', desc: '爆炸对怪 +50%，对自己 -65%', max: 1, cost: 100 },
  { id: 'magnet', name: '招财磁环', desc: '金币吸附范围翻倍，收入 +25%', max: 2, cost: 70 },
  { id: 'filter', name: '净水滤芯', desc: '每吸入一罐半清水回复 6 点生命', max: 1, cost: 110 },
];

export const UPGRADE_BY_ID: Record<UpgradeId, UpgradeDef> = Object.fromEntries(
  UPGRADES.map((u) => [u.id, u]),
) as Record<UpgradeId, UpgradeDef>;

export interface Stats {
  maxHp: number;
  slots: number;
  tankCap: number;
  suckRange: number;
  suckRate: number;
  sprayRate: number;
  spraySpeed: number;
  impact: number;
  fuelMax: number;
  fuelRegen: number;
  heatTaken: number;
  acidTaken: number;
  buryTaken: number;
  canDrill: boolean;
  sparkCount: number;
  sparkCd: number;
  burnBonus: number;
  blastDealt: number;
  blastTaken: number;
  magnet: number;
  goldMult: number;
  waterHeal: boolean;
}

export function deriveStats(levels: Readonly<Record<string, number>>): Stats {
  const n = (id: UpgradeId) => Math.min(UPGRADE_BY_ID[id].max, Math.max(0, levels[id] ?? 0));
  return {
    maxHp: 100 + 30 * n('suit'),
    slots: 3 + n('slot'),
    tankCap: Math.round(420 * (1 + 0.45 * n('tank'))),
    suckRange: 34 + 6 * n('turbine'),
    suckRate: 13 + 4 * n('turbine'),
    sprayRate: 4 + (n('nozzle') >= 2 ? 1 : 0),
    spraySpeed: 3.7 + 0.35 * n('nozzle'),
    impact: 1 + 0.25 * n('nozzle'),
    fuelMax: 100 * (1 + 0.4 * n('jet')),
    fuelRegen: 3.2 * (1 + 0.35 * n('jet')),
    heatTaken: 1 - 0.45 * Math.min(1, n('asbestos')) - 0.25 * Math.max(0, n('asbestos') - 1),
    acidTaken: n('rubber') ? 0.45 : 1,
    buryTaken: n('rubber') ? 0 : 1,
    canDrill: n('drill') > 0,
    sparkCount: 3 + 2 * n('flint'),
    sparkCd: 42 - 11 * n('flint'),
    burnBonus: 1 + 0.6 * n('accelerant'),
    blastDealt: n('blaster') ? 1.5 : 1,
    blastTaken: n('blaster') ? 0.35 : 1,
    magnet: 16 * (1 + n('magnet')),
    goldMult: 1 + 0.25 * n('magnet'),
    waterHeal: n('filter') > 0,
  };
}

export function priceOf(id: UpgradeId, level: number, floor: number): number {
  const base = UPGRADE_BY_ID[id].cost;
  return Math.round((base * (1 + 0.55 * level) * (1 + 0.07 * floor)) / 5) * 5;
}

export function rollOffers(rng: Rng, levels: Readonly<Record<string, number>>, count = 3): UpgradeId[] {
  const open = UPGRADES.filter((u) => (levels[u.id] ?? 0) < u.max).map((u) => u.id);
  return rng.shuffle(open).slice(0, count);
}

export const HEAL_PRICE = 40;
export const HEAL_AMOUNT = 45;
export const REROLL_PRICE = 20;
