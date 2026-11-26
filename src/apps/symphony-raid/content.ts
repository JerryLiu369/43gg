import type {
  DifficultyDef,
  EncounterDef,
  HeroClassDef,
  HeroClassId,
  RaidDifficulty,
} from './types.ts';

export const ARENA_SIZE = 1000;
export const ARENA_CENTER = 500;
export const ARENA_RADIUS = 432;
export const FIXED_DT = 1 / 60;
export const LOOP_DURATION_SEC = 16;
export const MAX_LOOP_TICKS = LOOP_DURATION_SEC * 60; // 960 ticks = 8 bars @ 120 BPM
export const MAX_ACTIVE_ECHOES = 3; // 3 past Echoes + 1 live Hero = 4-Hero Full Raid Party

export const DIFFICULTY_ORDER: ReadonlyArray<RaidDifficulty> = [
  'casual',
  'standard',
  'master',
];

export const DIFFICULTY_DEFS: Record<RaidDifficulty, DifficultyDef> = {
  casual: {
    id: 'casual',
    name: '轻松',
    badge: '7 轨宽裕 · 圣佑容错',
    description: '充裕的 7 次回环预算与 140% 生命上限，预警更从容，首次致命伤害自动触发圣佑免死。',
    loopBudget: 7,
    heroHpMult: 1.4,
    bossHpMult: 0.8,
    telegraphMult: 1.3,
    concurrentAttackerCap: 2,
    freeAegisSave: true,
  },
  standard: {
    id: 'standard',
    name: '标准',
    badge: '5 轨标准 · 经典团本',
    description: '标准 5 次回环预算（含 1 轨容错补位），鼓励利用双印破甲、折射与棱门连携击败首领。',
    loopBudget: 5,
    heroHpMult: 1.0,
    bossHpMult: 1.0,
    telegraphMult: 1.0,
    concurrentAttackerCap: 3,
    freeAegisSave: false,
  },
  master: {
    id: 'master',
    name: '宗师',
    badge: '4 轨极限 · 零失误合奏',
    description: '严格限定 4 轨（四职各出一轨定乾坤），首领生命与攻势强化，考验跨时空精密排轴。',
    loopBudget: 4,
    heroHpMult: 0.88,
    bossHpMult: 1.2,
    telegraphMult: 0.88,
    concurrentAttackerCap: 4,
    freeAegisSave: false,
  },
};

export const HERO_CLASS_ORDER: ReadonlyArray<HeroClassId> = [
  'bastion',
  'marksman',
  'cantor',
  'arcanist',
];

export const HERO_DEFS: Record<HeroClassId, HeroClassDef> = {
  bastion: {
    id: 'bastion',
    name: '磐音圣卫',
    title: '低音声部 · 嘲讽破势',
    instrumentLabel: '大提琴 / 圆号',
    roleTag: '主坦 · 折射死光',
    color: '#F59E0B',
    accentSoft: '#FDE68A',
    maxHp: 260,
    moveSpeed: 218,
    radius: 22,
    attackInterval: 0.58,
    attackRange: 138,
    attackDamage: 26,
    skillName: '折射圣盾',
    skillCooldown: 5.0,
    skillDuration: 2.6,
    skillDesc: '架起扇形金盾减伤 80%，拦截敌方弹幕并将首领死光折射为高伤黄金贯通束。',
    passiveDesc: '重锤每次命中产生高额仇恨吸引首领转向，把首领后背弱点亮给其他时间线的队友。',
    spawnPos: { x: 425, y: 745 },
  },
  marksman: {
    id: 'marksman',
    name: '弦羽猎手',
    title: '拨弦声部 · 绕背穿云',
    instrumentLabel: '竖琴 / 律动琶音',
    roleTag: '游侠 · 背刺易伤',
    color: '#38BDF8',
    accentSoft: '#BAE6FD',
    maxHp: 155,
    moveSpeed: 256,
    radius: 18,
    attackInterval: 0.33,
    attackRange: 490,
    attackDamage: 15,
    skillName: '瞬步钉阵',
    skillCooldown: 4.4,
    skillDuration: 0.24,
    skillDesc: '无敌翻滚瞬移并射出五连穿云矢，在前方布下破甲音钉阵（首领受伤 +35%）。',
    passiveDesc: '命中首领后背扇形弱点时必定触发 2.2× 黄金背刺暴击。',
    spawnPos: { x: 575, y: 745 },
  },
  cantor: {
    id: 'cantor',
    name: '圣咏司祭',
    title: '合唱声部 · 逆命回春',
    instrumentLabel: '圣咏合唱 / 钟琴',
    roleTag: '治疗 · 改写生死',
    color: '#10B981',
    accentSoft: '#A7F3D0',
    maxHp: 180,
    moveSpeed: 232,
    radius: 19,
    attackInterval: 0.52,
    attackRange: 450,
    attackDamage: 18,
    skillName: '逆命回春阵',
    skillCooldown: 5.8,
    skillDuration: 4.5,
    skillDesc: '展开翡翠音律圣域，持续治疗圈内全时间线队友、攻速 +38%，并直接复苏受创灵体！',
    passiveDesc: '每次普攻同时向血量最低的友方残影送出一缕回春圣辉，改写过去倒坦结局。',
    spawnPos: { x: 350, y: 690 },
  },
  arcanist: {
    id: 'arcanist',
    name: '星导奏者',
    title: '管风琴部 · 棱镜裂变',
    instrumentLabel: '圣堂管风琴',
    roleTag: '爆发 · 弹道三裂',
    color: '#F43F5E',
    accentSoft: '#FECDD3',
    maxHp: 150,
    moveSpeed: 222,
    radius: 19,
    attackInterval: 0.64,
    attackRange: 480,
    attackDamage: 30,
    skillName: '裂变棱门',
    skillCooldown: 5.6,
    skillDuration: 5.2,
    skillDesc: '架设星界裂变棱门：任何时间线队友穿门而过的箭矢与光球都会一分为三且伤害 ×1.45！',
    passiveDesc: '重型星陨脉冲可穿透目标，对处于【破防易伤】状态的首领额外造成 +40% 处决伤害。',
    spawnPos: { x: 650, y: 690 },
  },
};

export const ENCOUNTER_DEFS: ReadonlyArray<EncounterDef> = [
  {
    index: 0,
    id: 'warden',
    chapterLabel: '第一乐章 · 序曲',
    name: '钟摆审讯官',
    subtitle: '双印同调与死光折射教学战',
    description:
      '镇守圣堂前庭的青曜巨像。开局热身无小怪干扰，利用两轨英雄同时踩亮东西双印即可震碎其重甲，再用圣盾折射审讯死光。',
    bossMaxHp: 2150,
    bossRadius: 48,
    bossMoveSpeed: 88,
    primaryColor: '#EAB308',
    secondaryColor: '#38BDF8',
    mechanicSummary: [
      '双生共鸣印：两轨自己同时踩住西、东双印 0.8 秒，直接震碎首领护甲（受伤 ×2.0）',
      '审讯死光：锁定最高仇恨目标发射激光，用【磐音圣卫】特技可正面折射反杀',
    ],
  },
  {
    index: 1,
    id: 'siren',
    chapterLabel: '第二乐章 · 谐谑曲',
    name: '朔望双弦歌姬',
    subtitle: '瞬移风筝、分摊圣陨与跨时空救赎',
    description:
      '在四方音阶台间瞬移吟唱的幻律歌姬，会唤出追猎音灵与环轨浮游钟，并在中盘降下需要多人同圈分摊的终焉圣陨。',
    bossMaxHp: 2950,
    bossRadius: 44,
    bossMoveSpeed: 112,
    primaryColor: '#38BDF8',
    secondaryColor: '#F43F5E',
    mechanicSummary: [
      '终焉分摊圣陨：单人硬吃重伤，2–3 轨自己准时聚拢进圈即可均摊伤害并获全队狂热',
      '追猎与浮游钟：优先清掉护法音柱，用【圣咏司祭】回春阵救活过往时间线残血队友',
    ],
  },
  {
    index: 2,
    id: 'archon',
    chapterLabel: '第三乐章 · 终曲',
    name: '万籁管风琴皇',
    subtitle: '双阶段四重奏终极团本首领',
    description:
      '圣咏回廊的至高主宰。上半场驱动三路音浪洪流与双印试炼；半血破相后跃入中央展开旋转十字死光与分摊圣陨，唯有四人成军方能奏响终章！',
    bossMaxHp: 3900,
    bossRadius: 54,
    bossMoveSpeed: 96,
    primaryColor: '#F43F5E',
    secondaryColor: '#F59E0B',
    mechanicSummary: [
      '一阶段音浪洪流：观察地面金色安全走廊躲避全屏音浪，协同踩印破甲',
      '二阶段万籁齐鸣：半血后旋转十字死光 + 分摊圣陨齐发，架设【裂变棱门】倾泻四重奏绝杀',
    ],
  },
];

export type OnboardingStep = 1 | 2 | 3 | 4 | null;

export const ONBOARDING_STEPS: Record<
  Exclude<OnboardingStep, null>,
  { title: string; detail: string; actionLabel: string }
> = {
  1: {
    title: '实战带教 1/4 · 走位踩亮西侧共鸣印并拉住仇恨',
    detail:
      '用 WASD / 方向键（触屏拖动左摇杆）操纵【磐音圣卫】移至左侧金色「西印」圆环，靠近首领会自动挥锤吸引其转向。',
    actionLabel: '示范走位',
  },
  2: {
    title: '实战带教 2/4 · 发动「折射圣盾」录下特技帧',
    detail:
      '按空格 / E / 右键（或右下「特技」键）架起金色折射圣盾，不仅减免 80% 伤害，还能把敌方弹道与死光反射回去！',
    actionLabel: '示范开盾',
  },
  3: {
    title: '实战带教 3/4 · 回溯叠影！切入第 2 轨与过去的自己合击',
    detail:
      '点击「回溯叠影 [R]」（或等 16 秒乐章走完），把刚才的操作存为金色残影，并化身第 2 轨【弦羽猎手】同时登场！',
    actionLabel: '立即叠影',
  },
  4: {
    title: '实战带教 4/4 · 双印同调破甲 + 绕背暴击讨伐首领',
    detail:
      '看！第 1 轨的你正在西侧拉怪踩印——操纵猎手踩亮右侧「东印」即可震碎首领护甲，再绕到首领背后打出 2.2× 黄金暴击！',
    actionLabel: '示范合击',
  },
};
