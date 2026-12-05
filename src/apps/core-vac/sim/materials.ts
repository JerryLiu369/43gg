/** Material table of the falling-matter simulation. Pure data, no DOM. */

export const M = {
  EMPTY: 0,
  BEDROCK: 1,
  STONE: 2,
  DIRT: 3,
  SAND: 4,
  WATER: 5,
  OIL: 6,
  LAVA: 7,
  ACID: 8,
  FIRE: 9,
  SMOKE: 10,
  STEAM: 11,
  GAS: 12,
  GUNPOWDER: 13,
  WOOD: 14,
  EMBER: 15,
  SNOW: 16,
  ICE: 17,
  CRYO: 18,
  GOLD: 19,
  OBSIDIAN: 20,
  GLASS: 21,
  METAL: 22,
  BURNOIL: 23,
  MOSS: 24,
  CRYSTAL: 25,
  FUNGUS: 26,
  ASH: 27,
} as const;

export type MaterialId = (typeof M)[keyof typeof M];

export const MATERIAL_COUNT = 28;

export const KIND_EMPTY = 0;
export const KIND_SOLID = 1;
export const KIND_POWDER = 2;
export const KIND_LIQUID = 3;
export const KIND_GAS = 4;
export const KIND_FIRE = 5;
/** Decorative growth: static, flammable, entities walk through it. */
export const KIND_PLANT = 6;

export interface MaterialDef {
  id: MaterialId;
  name: string;
  kind: number;
  /** Relative weight; a heavier liquid or powder sinks through a lighter liquid. */
  density: number;
  /** Four colour variants, `#rrggbb`. */
  colors: readonly [string, string, string, string];
  /** 0..1 how strongly the material glows. */
  glow: number;
  /** 0..1 opacity for translucent matter. */
  alpha: number;
  /** Ticks of continuous suction needed to chip one solid cell loose. 0 = cannot be dug. */
  hardness: number;
}

function def(
  id: MaterialId,
  name: string,
  kind: number,
  density: number,
  colors: [string, string, string, string],
  extra: Partial<Pick<MaterialDef, 'glow' | 'alpha' | 'hardness'>> = {},
): MaterialDef {
  return { id, name, kind, density, colors, glow: 0, alpha: 1, hardness: 0, ...extra };
}

export const MATERIALS: ReadonlyArray<MaterialDef> = [
  def(M.EMPTY, '虚空', KIND_EMPTY, 0, ['#000000', '#000000', '#000000', '#000000'], { alpha: 0 }),
  def(M.BEDROCK, '基岩', KIND_SOLID, 100, ['#241d33', '#2b233c', '#1e182b', '#322946']),
  def(M.STONE, '岩石', KIND_SOLID, 90, ['#646c82', '#585f74', '#71798f', '#5d657a'], { hardness: 9 }),
  def(M.DIRT, '泥土', KIND_SOLID, 80, ['#8a5638', '#7d4d33', '#96603f', '#85523a'], { hardness: 2 }),
  def(M.SAND, '沙子', KIND_POWDER, 60, ['#eec36a', '#e2b45a', '#f7d283', '#d9a94f']),
  def(M.WATER, '清水', KIND_LIQUID, 30, ['#2b8be6', '#2680da', '#3597ef', '#2377cf'], { alpha: 0.86 }),
  def(M.OIL, '原油', KIND_LIQUID, 24, ['#4a2f63', '#412957', '#563771', '#39244d']),
  def(M.LAVA, '熔岩', KIND_LIQUID, 55, ['#ff6a14', '#ff8a1c', '#f4500f', '#ffb22e'], { glow: 1 }),
  def(M.ACID, '强酸', KIND_LIQUID, 34, ['#8cf230', '#74dc22', '#a8ff4a', '#68cc1e'], { glow: 0.42, alpha: 0.92 }),
  def(M.FIRE, '火焰', KIND_FIRE, 1, ['#ffd84a', '#ff9526', '#ff561c', '#fff1a8'], { glow: 1 }),
  def(M.SMOKE, '浓烟', KIND_GAS, 2, ['#4c4658', '#433e4f', '#565063', '#3b3746'], { alpha: 0.55 }),
  def(M.STEAM, '蒸汽', KIND_GAS, 1, ['#cfdcec', '#bccbde', '#dde8f5', '#aebfd6'], { alpha: 0.5 }),
  def(M.GAS, '沼气', KIND_GAS, 1, ['#c4d85a', '#aec54a', '#d5e870', '#9eb542'], { alpha: 0.32 }),
  def(M.GUNPOWDER, '火药', KIND_POWDER, 50, ['#5a5560', '#4a4651', '#6b6573', '#b0413e']),
  def(M.WOOD, '木料', KIND_SOLID, 70, ['#a8743c', '#976632', '#b98247', '#86592b'], { hardness: 5 }),
  def(M.EMBER, '燃木', KIND_SOLID, 70, ['#ff7a24', '#c9481a', '#ffa13a', '#8f2f18'], { glow: 0.8, hardness: 4 }),
  def(M.SNOW, '积雪', KIND_POWDER, 20, ['#eef6ff', '#dcebfb', '#f9fcff', '#cfe0f5']),
  def(M.ICE, '坚冰', KIND_SOLID, 40, ['#96d4ff', '#84c6f6', '#abdfff', '#78b8ea'], { hardness: 4, alpha: 0.9 }),
  def(M.CRYO, '液氮', KIND_LIQUID, 22, ['#7af6ff', '#58def4', '#aefcff', '#49cbe8'], { glow: 0.5, alpha: 0.9 }),
  def(M.GOLD, '金矿', KIND_SOLID, 95, ['#ffd23c', '#f0b206', '#ffe984', '#d99700'], { glow: 0.28, hardness: 3 }),
  def(M.OBSIDIAN, '黑曜岩', KIND_SOLID, 95, ['#3a2a5a', '#2f2149', '#483470', '#271b3d'], { hardness: 14 }),
  def(M.GLASS, '琉璃', KIND_SOLID, 60, ['#bff5ea', '#a7e8dc', '#dcfff8', '#92d8cc'], { hardness: 3, alpha: 0.72 }),
  def(M.METAL, '合金', KIND_SOLID, 100, ['#8392ab', '#6f7e97', '#98a7bf', '#617089']),
  def(M.BURNOIL, '烈油', KIND_LIQUID, 23, ['#ff8a1c', '#ffc23c', '#e8480f', '#6b2440'], { glow: 0.95 }),
  def(M.MOSS, '苔草', KIND_PLANT, 10, ['#63c84a', '#4fb03a', '#7ddc5c', '#3f9a33']),
  def(M.CRYSTAL, '晶簇', KIND_SOLID, 85, ['#ff62d4', '#d844b4', '#ff96e4', '#b4339a'], { glow: 0.85, hardness: 5 }),
  def(M.FUNGUS, '荧菇', KIND_PLANT, 10, ['#46e8c4', '#33ccab', '#7ef7da', '#27a98f'], { glow: 0.7 }),
  def(M.ASH, '灰烬', KIND_POWDER, 18, ['#837d8a', '#736e7a', '#948e9b', '#655f6c']),
];

export const KIND = new Uint8Array(MATERIAL_COUNT);
export const DENSITY = new Uint8Array(MATERIAL_COUNT);
export const HARDNESS = new Uint8Array(MATERIAL_COUNT);
for (const d of MATERIALS) {
  KIND[d.id] = d.kind;
  DENSITY[d.id] = d.density;
  HARDNESS[d.id] = d.hardness;
}

export function isBlocking(m: number): boolean {
  const k = KIND[m];
  return k === KIND_SOLID || k === KIND_POWDER;
}

export function isLoose(m: number): boolean {
  const k = KIND[m];
  return k === KIND_POWDER || k === KIND_LIQUID || k === KIND_GAS || k === KIND_FIRE;
}

/** Materials the backpack can hold. */
export const TANKABLE: ReadonlyArray<MaterialId> = [
  M.SAND,
  M.WATER,
  M.OIL,
  M.LAVA,
  M.ACID,
  M.GUNPOWDER,
  M.SNOW,
  M.CRYO,
  M.GAS,
];

/**
 * What a sucked cell turns into inside the backpack. `EMPTY` means it is vented (nothing to keep).
 * Gold and crystals are handled separately as currency.
 */
export function tankYield(m: number): MaterialId {
  switch (m) {
    case M.SAND:
    case M.DIRT:
    case M.STONE:
    case M.OBSIDIAN:
    case M.GLASS:
    case M.ASH:
      return M.SAND;
    case M.WATER:
    case M.STEAM:
      return M.WATER;
    case M.OIL:
    case M.BURNOIL:
      return M.OIL;
    case M.LAVA:
      return M.LAVA;
    case M.ACID:
      return M.ACID;
    case M.GUNPOWDER:
      return M.GUNPOWDER;
    case M.SNOW:
    case M.ICE:
      return M.SNOW;
    case M.CRYO:
      return M.CRYO;
    case M.GAS:
      return M.GAS;
    default:
      return M.EMPTY;
  }
}

export const REACTIONS = [
  'quench',
  'extinguish',
  'ignite',
  'boom',
  'corrode',
  'melt',
  'freeze',
  'obsidian',
  'glass',
  'gasflash',
  'condense',
  'burnwood',
] as const;

export type ReactionId = (typeof REACTIONS)[number];
