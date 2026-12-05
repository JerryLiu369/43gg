/** The cleaning manual: reactions and tricks the player discovers by doing them. */

export interface CodexEntry {
  id: string;
  group: 'reaction' | 'trick';
  name: string;
  how: string;
  blurb: string;
  reward: number;
}

export const CODEX: ReadonlyArray<CodexEntry> = [
  { id: 'quench', group: 'reaction', name: '淬火成岩', how: '清水 + 熔岩', blurb: '熔岩遇水凝成岩石，能当场铺桥、封口。', reward: 12 },
  { id: 'extinguish', group: 'reaction', name: '浇灭', how: '清水 + 火焰', blurb: '最朴素的消防知识，也最常救命。', reward: 8 },
  { id: 'ignite', group: 'reaction', name: '引燃', how: '原油 + 火源', blurb: '油火会流淌，烧到哪算哪。', reward: 10 },
  { id: 'boom', group: 'reaction', name: '爆破', how: '火药 + 火源', blurb: '火药堆会一格一格地连环炸开。', reward: 12 },
  { id: 'corrode', group: 'reaction', name: '蚀穿', how: '强酸 + 泥石木', blurb: '酸能替你挖洞，偶尔还会冒出沼气。', reward: 10 },
  { id: 'melt', group: 'reaction', name: '消融', how: '冰雪 + 热源', blurb: '冰盖烤化就是一场小型水灾。', reward: 8 },
  { id: 'freeze', group: 'reaction', name: '速冻', how: '液氮 + 清水', blurb: '水面瞬间结冰，冰可以踩也可以吸。', reward: 12 },
  { id: 'obsidian', group: 'reaction', name: '急冷黑曜', how: '液氮 + 熔岩', blurb: '得到最硬的天然材料。', reward: 15 },
  { id: 'glass', group: 'reaction', name: '熔沙成璃', how: '沙子 + 熔岩', blurb: '泡得够久，沙子会烧成琉璃。', reward: 15 },
  { id: 'gasflash', group: 'reaction', name: '沼气闪燃', how: '沼气 + 火源', blurb: '一整团气体在一眨眼里烧光。', reward: 12 },
  { id: 'condense', group: 'reaction', name: '冷凝回水', how: '蒸汽放凉', blurb: '蒸汽升到顶上，又变成雨掉下来。', reward: 8 },
  { id: 'burnwood', group: 'reaction', name: '烧梁', how: '木料 + 火源', blurb: '支撑烧断以后，上面的东西自己会下来。', reward: 8 },
  { id: 'torch', group: 'trick', name: '火上浇油', how: '给怪涂油再点着', blurb: '浸油的目标燃烧得又久又狠。', reward: 20 },
  { id: 'petrify', group: 'trick', name: '当场石化', how: '用水解决火系怪', blurb: '熔岩身子最怕冷水。', reward: 20 },
  { id: 'shatter', group: 'trick', name: '冻后敲碎', how: '冻住后用沙子轰击', blurb: '冰冻目标受到成倍冲击伤害。', reward: 20 },
  { id: 'bury', group: 'trick', name: '就地掩埋', how: '用沙雪把怪埋死', blurb: '清洁工最环保的处理方式。', reward: 20 },
  { id: 'demolish', group: 'trick', name: '定点爆破', how: '用爆炸结束战斗', blurb: '请确认自己站在安全线外。', reward: 20 },
  { id: 'dissolve', group: 'trick', name: '无痕溶解', how: '用强酸解决怪物', blurb: '连打扫都省了。', reward: 20 },
  { id: 'defuse', group: 'trick', name: '徒手拆弹', how: '把飞来的炸弹吸进背包', blurb: '敌人的火药，现在是你的火药。', reward: 25 },
  { id: 'gutboom', group: 'trick', name: '喂它吃席', how: '趁首领吸气时喂火药再点火', blurb: '从内部解决问题。', reward: 80 },
];

export const CODEX_BY_ID: Readonly<Record<string, CodexEntry>> = Object.fromEntries(CODEX.map((e) => [e.id, e]));
