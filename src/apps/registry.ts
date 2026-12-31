import type { ComponentType } from 'react';
import zheGui from './zhe-gui/entry.ts';
import cloudpost from './cloudpost/entry.ts';
import jieGuang from './jie-guang/entry.ts';
import huiLan from './hui-lan/entry.ts';

export type AppRuntimeKind = 'react-lazy' | 'iframe';

export type AppAccent = 'amber' | 'cyan' | 'emerald' | 'rose';

export type AppCategory =
  | 'strategy'
  | 'action'
  | 'incremental'
  | 'racing'
  | 'puzzle'
  | 'roguelike'
  | 'rhythm'
  | 'simulation'
  | 'arcade';

export const APP_CATEGORY_ORDER: ReadonlyArray<AppCategory> = [
  'strategy',
  'action',
  'incremental',
  'racing',
  'puzzle',
  'roguelike',
  'rhythm',
  'simulation',
  'arcade',
];

export const APP_CATEGORY_LABELS: Record<AppCategory, string> = {
  strategy: '策略',
  action: '动作',
  incremental: '增量',
  racing: '竞速',
  puzzle: '解谜',
  roguelike: '肉鸽',
  rhythm: '节奏',
  simulation: '模拟',
  arcade: '街机',
};

export const PLATFORM_LABELS = {
  universal: '全平台',
  'desktop-first': '桌面优先',
  'desktop-only': '仅桌面',
} as const;

export interface WorkspaceAppEntry {
  /** 留空沿用全平台。桌面优先支持基础触控，仅桌面允许依赖键鼠。 */
  platform?: keyof typeof PLATFORM_LABELS;
  /** 包内封面地址和轻量进度读取器，不得依赖游戏引擎。 */
  coverUrl?: string;
  readProgress?: (storage: Pick<Storage, 'getItem'>) => string | null;
  /** Stable slug used in URL routing (`?app=<id>`) and directory naming */
  id: string;
  /** Primary display title shown on the Home Hub card and top nav bar */
  title: string;
  /** Concise secondary label */
  subtitle: string;
  /** Short description for the Home Hub card */
  description: string;
  /** Creator credited on the Home Hub card (GitHub handle or display name) */
  author: string;
  /** AI model(s) used to build the game, credited on the Home Hub card, e.g. `Gemini 4 Carbon` */
  model: string;
  /**
   * Author-written selling points shown on the card footer (joined with " · "), e.g.
   * `['单局 3 分钟', '物理连锁', '触屏可玩']`. Keep it to 2–3 short items so it fits one line.
   */
  highlights: string[];
  /** Stack badge shown on the card */
  techLabel: string;
  /** Compact feature descriptors */
  tags: string[];
  /** Functional domain category for directory filtering */
  category: AppCategory;
  /** Visual accent token */
  accent: AppAccent;
  /** Runtime isolation strategy */
  kind: AppRuntimeKind;
  /** Lazy dynamic importer for React sub-apps (`kind: 'react-lazy'`) */
  loader?: () => Promise<{ default: ComponentType }>;
  /** Relative HTML entry path for isolated static/sandboxed apps (`kind: 'iframe'`) */
  entryPath?: string;
  /** Repository directory where the app lives */
  sourceDir: string;
  /**
   * Date the game went live (`YYYY-MM-DD`). Drives the hub's「最新」sort.
   * APP_REGISTRY is append-only in this order: add new games at the END of the list.
   * Registry order is NOT the hub display order (the hub shuffles daily by default).
   */
  addedAt: string;
}

/**
 * Single registration list for all games hosted inside the 43gg 大游戏 portal shell.
 *
 * Adding a new game:
 * - React game: place component under `src/apps/<slug>/`, then add one entry with `kind: 'react-lazy'` and `loader`.
 * - Static HTML/JS game: place folder under `apps/<slug>/` with `index.html`, then add one entry with `kind: 'iframe'` and `entryPath`.
 * The 43gg HomeHub automatically derives category tabs, search indexing, grid/list layout, and a procedural cover fallback.
 * Always append new entries at the end (sorted by `addedAt`); the hub decides display order on its own
 * (daily per-visitor shuffle by default, or newest first), so moving an entry up does not promote it.
 */
export const APP_REGISTRY: WorkspaceAppEntry[] = [
  {
    id: 'chrono-stage',
    title: 'CHRONO STAGE',
    subtitle: '3D 拟真世界拉力锦标赛',
    description: '六站世界赛段、WRC 锦标赛模式、四轮悬挂物理与手自一体序列排挡。',
    author: 'JerryLiu369',
    model: 'Gemini 4 Carbon',
    highlights: ['四步领航带教', '路书图解', '三档难度'],
    techLabel: '3D 竞速',
    tags: ['拟真竞速'],
    category: 'racing',
    accent: 'amber',
    kind: 'react-lazy',
    loader: () => import('./chrono-stage/ChronoStageApp.tsx'),
    sourceDir: 'src/apps/chrono-stage',
    addedAt: '2026-11-11',
  },
  {
    id: 'lucky-landlord',
    title: '吉星包租公',
    subtitle: '桌面收租构筑游戏',
    description: '四乘五账本控盘、格子装修与三连升星构筑。',
    author: 'JerryLiu369',
    model: 'Gemini 4 Carbon',
    highlights: ['四步实战带教', '多档难度', '全图鉴'],
    techLabel: '策略构筑',
    tags: ['桌面策略'],
    category: 'strategy',
    accent: 'rose',
    kind: 'react-lazy',
    loader: () => import('./lucky-landlord/LuckyLandlordApp.tsx'),
    sourceDir: 'src/apps/lucky-landlord',
    addedAt: '2026-11-11',
  },
  {
    id: 'astral-orrery',
    title: '天枢浑仪',
    subtitle: '发条星轨共鸣增量工坊',
    description: '五曜子午交汇、十二星宫棱镜构筑、朔望连珠阶乘爆发与星盘转生。',
    author: 'JerryLiu369',
    model: 'Gemini 4 Carbon',
    highlights: ['五步实战带教', '三维星盘手册', '桌面 / 触屏双端'],
    techLabel: '物理增量',
    tags: ['放置构筑'],
    category: 'incremental',
    accent: 'amber',
    kind: 'react-lazy',
    loader: () => import('./astral-orrery/AstralOrreryApp.tsx'),
    sourceDir: 'src/apps/astral-orrery',
    addedAt: '2026-11-12',
  },
  {
    id: 'ink-blade',
    title: '墨刃：一闪',
    subtitle: '水墨瞬身弹反剑戟动作坊',
    description: '心眼慢镜刀路推演、击杀即刻一闪刷新、刹那弹反破甲与十二刀铭秘传。',
    author: 'JerryLiu369',
    model: 'Gemini 4 Carbon',
    highlights: ['三步实战教学', '三档难度', '虚拟摇杆触屏操作'],
    techLabel: '瞬身动作',
    tags: ['剑戟动作'],
    category: 'action',
    accent: 'rose',
    kind: 'react-lazy',
    loader: () => import('./ink-blade/InkBladeApp.tsx'),
    sourceDir: 'src/apps/ink-blade',
    addedAt: '2026-11-12',
  },
  {
    id: 'xuanji-breach',
    title: '璇玑破阵',
    subtitle: '青铜罗盘移星 · 全明牌立体沙盘战棋',
    description: '三尊青铜神机协同、中央璇玑内环 90° 扭转敌方弹道、水脉导电与地形连锁绝杀。',
    author: 'JerryLiu369',
    model: 'Gemini 4 Carbon',
    highlights: ['四步实战指引', '三档难度', '键鼠 / 触屏双端'],
    techLabel: '沙盘战棋',
    tags: ['战棋策略'],
    category: 'strategy',
    accent: 'emerald',
    kind: 'react-lazy',
    loader: () => import('./xuanji-breach/XuanjiBreachApp.tsx'),
    sourceDir: 'src/apps/xuanji-breach',
    addedAt: '2026-11-12',
  },
  {
    id: 'meridian-rails',
    title: '经纬铁道',
    subtitle: '欧陆铁路连线 · 单机对战',
    description: '攒同色车厢卡修筑铁路，开隧道、搭渡轮、设车站，把手中车票上的城市连起来，与 1–4 位电脑对手比拼线路网。',
    author: 'JerryLiu369',
    model: 'Claude Opus 5.5',
    highlights: ['三步实战引导', '三档电脑难度', '触屏二次确认'],
    techLabel: '版图策略',
    tags: ['铁路规划', '路线连通', '单机对战'],
    category: 'strategy',
    accent: 'amber',
    kind: 'react-lazy',
    loader: () => import('./meridian-rails/MeridianRailsApp.tsx'),
    sourceDir: 'src/apps/meridian-rails',
    addedAt: '2026-11-13',
  },
  {
    id: 'fangcun-realms',
    title: '方寸山河',
    subtitle: '方寸地块拼山河 · 同屏多人/人机对战',
    description: '一块块拼出城池、驿道、寺院与田野，派随从抢占地盘，十一个规则模块可自由搭配，支持 2–6 位真人与电脑同屏混战。',
    author: 'JerryLiu369',
    model: 'Claude Opus 5.5',
    highlights: ['同屏多人/人机混战', '十一个规则模块', '三步实战引导'],
    techLabel: '板块拼接',
    tags: ['板块拼接', '区域控制', '同屏多人', '单机对战'],
    category: 'strategy',
    accent: 'emerald',
    kind: 'react-lazy',
    loader: () => import('./fangcun-realms/FangcunRealmsApp.tsx'),
    sourceDir: 'src/apps/fangcun-realms',
    addedAt: '2026-11-13',
  },
  {
    id: 'inch-of-shade',
    title: '寸阴',
    subtitle: '日晷光影 · 橘猫只走阴凉的解谜',
    description: '推动时辰让影子转向，推花盆、借云影，带橘猫踩着阴凉在日落前叼到鱼干。',
    author: 'JerryLiu369',
    model: 'Claude Opus 5.5',
    highlights: ['二十关解谜', '四步实战指引', '三档难度'],
    techLabel: '光影解谜',
    tags: ['烧脑解谜', '推箱子'],
    category: 'puzzle',
    accent: 'amber',
    kind: 'react-lazy',
    loader: () => import('./inch-of-shade/InchOfShadeApp.tsx'),
    sourceDir: 'src/apps/inch-of-shade',
    addedAt: '2026-11-13',
  },
  {
    id: 'moon-mirror',
    title: '月镜庭',
    subtitle: '月光折射机关 · 九庭光学解谜',
    description: '推移银镜、折转光路，用分光、跃迁与三色合束唤醒沉睡的花铃。',
    author: 'JerryLiu369',
    model: 'Kimi K3.1 Pro',
    highlights: ['九庭手工谜题', '真实最优解提示', '三档难度与触屏预演'],
    techLabel: '光学解谜',
    tags: ['光路解谜', '关卡'],
    category: 'puzzle',
    accent: 'cyan',
    kind: 'react-lazy',
    loader: () => import('./moon-mirror/MoonMirrorApp.tsx'),
    sourceDir: 'src/apps/moon-mirror',
    addedAt: '2026-11-13',
  },
  {
    id: 'mistlight-voyage',
    title: '雾海折光',
    subtitle: '旋转镜塔，为群岛点亮归航的路',
    description: '在微缩海岛间反射、分流与汇聚双色光束，借潮汐改变航路，解开十二片海域。',
    author: 'JerryLiu369',
    model: 'GPT 6 Astra',
    highlights: ['十二道光路谜题', '潮汐与双色合光', '整盘因果预演'],
    techLabel: '光路解谜',
    tags: ['光路解谜', '海岛', '镜塔', '潮汐'],
    category: 'puzzle',
    accent: 'cyan',
    kind: 'react-lazy',
    loader: () => import('./mistlight-voyage/MistlightVoyageApp.tsx'),
    sourceDir: 'src/apps/mistlight-voyage',
    addedAt: '2026-11-13',
  },
  {
    id: 'ember-forge',
    title: '炽穹弹炉',
    subtitle: '物理弹射 × 半空鼓风控球肉鸽',
    description: '瞄准青铜符钉打出炽铁球，半空触发鼓风磁冲托举连击、接住承火金盂，锻造八种弹丸与十二件圣物讨伐玄铁饕餮。',
    author: 'JerryLiu369',
    model: 'Gemini 4 Neon',
    highlights: ['真实物理弹射预演', '半空鼓风主动控球', '八球十二圣物构筑'],
    techLabel: '物理肉鸽',
    tags: ['物理弹射', '肉鸽构筑', '打铁花', '鼓风控球'],
    category: 'roguelike',
    accent: 'amber',
    kind: 'react-lazy',
    loader: () => import('./ember-forge/EmberForgeApp.tsx'),
    sourceDir: 'src/apps/ember-forge',
    addedAt: '2026-11-18',
  },
  {
    id: 'symphony-raid',
    title: '回响圣咏',
    subtitle: '时空叠影 · 一人成军四重奏首领战',
    description:
      '每轮 16 秒乐章将走位与特技录为真实残影，一人集结圣盾、猎手、司祭、星导四重奏，双印破甲、棱门裂变、逆命救赎讨伐圣堂巨像。',
    author: 'JerryLiu369',
    model: 'Gemini 4 Carbon',
    highlights: ['四轨时空自协同团本', '四声部动态交响', '逆命改写历史'],
    techLabel: '时空团本',
    tags: ['时空回环', '首领讨伐', '自协同动作', '动态交响'],
    category: 'action',
    accent: 'amber',
    kind: 'react-lazy',
    loader: () => import('./symphony-raid/SymphonyRaidApp.tsx'),
    sourceDir: 'src/apps/symphony-raid',
    addedAt: '2026-11-25',
  },
  {
    id: 'comet-flail',
    title: '曳星',
    subtitle: '天狗食月夜 · 链星抡击动作肉鸽',
    description:
      '用铁链抡起一颗坠星：蓄热、顺势掷出、凌空接回，把傩面群鬼撞得连环飞起，选星赋改写兵器，登台讨伐镇岳石狮与食月天狗。',
    author: 'JerryLiu369',
    model: 'Claude Sonnet 5.5（疑似 Sonnet 5.6）',
    highlights: ['真实链锤手感', '抡掷接星连段', '两大首领追月'],
    techLabel: '链星动作',
    tags: ['动作肉鸽', '流星锤', '首领讨伐', '物理撞飞'],
    category: 'action',
    accent: 'amber',
    kind: 'react-lazy',
    loader: () => import('./comet-flail/CometFlailApp.tsx'),
    sourceDir: 'src/apps/comet-flail',
    addedAt: '2026-12-02',
  },
  {
    id: 'ji-ji-feng',
    title: '急急风',
    subtitle: '戏曲锣鼓 · 四件家伙的节奏对决',
    description:
      '你是戏班鼓师：按板眼敲板、鼓、锣、钹，台上武生替你出枪；架住杀气、打空架势、叫好开急急风，连唱三折讨伐巡山夜叉、青鳞蟒与金翅鹏王。',
    author: 'JerryLiu369',
    model: 'MiniMax-M4',
    highlights: ['四步实战带教', '三档板式难度', '触屏四键敲击'],
    techLabel: '节奏动作',
    tags: ['戏曲锣鼓', '节奏对决', '首领讨伐', '连击'],
    category: 'rhythm',
    accent: 'rose',
    kind: 'react-lazy',
    loader: () => import('./ji-ji-feng/JiJiFengApp.tsx'),
    sourceDir: 'src/apps/ji-ji-feng',
    addedAt: '2026-12-04',
  },
  {
    id: 'ding-dong-tower',
    title: '叮咚大厦',
    subtitle: '电梯调度肉鸽 · 七天把一栋楼管明白',
    description:
      '拖电梯、点楼层，把一栋楼里四种脾气各异的客人送到门口：外卖员最急、老板要独享一梯、搬家工占两个名额。每天收工挑一项升级，撑过第七天算通关，之后是无尽营业。',
    author: 'JerryLiu369',
    model: 'MiniMax-M4',
    highlights: ['四步实战带教', '三档营业难度', '拖拽 / 点楼层双操作'],
    techLabel: '调度肉鸽',
    tags: ['电梯调度', '时间管理', '肉鸽升级', '连击小费'],
    category: 'simulation',
    accent: 'cyan',
    kind: 'react-lazy',
    loader: () => import('./ding-dong-tower/DingDongTowerApp.tsx'),
    sourceDir: 'src/apps/ding-dong-tower',
    addedAt: '2026-12-04',
  },
  {
    id: 'core-vac',
    title: '地心吸尘员',
    subtitle: '像素物质沙盒 · 吸什么，就能喷什么',
    description:
      '整个地下都是活的沙、水、油、酸和熔岩。背着一台吸喷两用背包下六层矿井：挖开泥墙引洪水、浇灭熔岩铺路、喷一滩油再打个火星，或者把酸蟾的口水吸回去还给它。层间在自动售货机升级背包，最深处那位什么都吃。',
    author: 'JerryLiu369',
    model: 'Claude Sonnet 5.5（疑似 Sonnet 5.6）',
    highlights: ['每个像素都在实时模拟', '吸喷两用的元素连锁', '六层肉鸽与反应图鉴'],
    techLabel: '落沙肉鸽',
    tags: ['落沙模拟', '动作肉鸽', '元素反应', '像素'],
    category: 'roguelike',
    accent: 'emerald',
    kind: 'react-lazy',
    loader: () => import('./core-vac/index.tsx'),
    sourceDir: 'src/apps/core-vac',
    addedAt: '2026-12-05',
  },
  {
    id: 'return-protocol',
    title: '退件协议',
    subtitle: '反向弹幕 · 敌人的火力就是你的弹药',
    description:
      '你没有枪，只有退件权。按住把整片来件吸成轨道，松手化作追踪纸飞机原路轰回；管理过热、闪避扫描线、挑选员工福利，穿过六段派送路线，把三位机械首领和最终解释权一起退回去。',
    author: 'JerryLiu369',
    model: 'Sonus in Qoder',
    highlights: ['吸弹成环，松手退件', '三首领与八种协议升级', '原创程序美术与合成音效'],
    techLabel: '反向弹幕',
    tags: ['反向弹幕', '动作肉鸽', '弹幕吸收', '机械首领', '触屏'],
    category: 'roguelike',
    accent: 'cyan',
    kind: 'react-lazy',
    loader: () => import('./return-protocol/index.tsx'),
    sourceDir: 'src/apps/return-protocol',
    addedAt: '2026-12-08',
  },
  {
    id: 'boba-soda',
    title: '啵啵汽水厂',
    subtitle: '拖线收泡 · 海边汽水小铺',
    description: '绕圈收走整盘同色泡泡，攒满气压在落点喷出十字水柱，击碎冰块，让瓶盖一路浮到水面。',
    author: 'JerryLiu369',
    model: 'GPT-6.3-Astra',
    highlights: ['闭环清色', '落点喷泉', '十二关与每日特调'],
    techLabel: '连线消除',
    tags: ['消除', '连线', '解谜', '汽水', '触屏'],
    category: 'puzzle',
    accent: 'cyan',
    kind: 'react-lazy',
    loader: () => import('./boba-soda'),
    sourceDir: 'src/apps/boba-soda',
    addedAt: '2026-12-12',
  },
  {
    id: 'snow-rush',
    title: '飞跃雪线',
    subtitle: '单键滑雪 · 与自己的影子竞速',
    description: '戴好绒线帽，踩上单板！按住压坡，松手摘星，再俯冲接住下坡。集满八颗星，带着彗星尾迹飞过雪松林。',
    author: 'JerryLiu369',
    model: 'GPT-6.3-Astra',
    highlights: ['单键飞跃', '三条像素雪道', '最佳影子竞速'],
    techLabel: '滑雪竞速',
    tags: ['企鹅', '滑雪', '街机', '竞速', '像素', '触屏'],
    category: 'racing',
    accent: 'rose',
    kind: 'react-lazy',
    loader: () => import('./snow-rush'),
    sourceDir: 'src/apps/snow-rush',
    addedAt: '2026-12-12',
  },
  {
    id: 'ropebound',
    title: '绳界',
    subtitle: '闭环即陷阱 · 反向围猎',
    description: '移动留下光线，绕出一块足够大的区域再回到起点，把圈内的追光兽一笔缝住。',
    author: 'JerryLiu369',
    model: 'GPT-6.3-Astra',
    highlights: ['闭环捕获', '四幕追光兽', '键鼠 / 触屏双端'],
    techLabel: '闭环动作',
    tags: ['动作', '围猎', '路线规划', '触屏'],
    category: 'action',
    accent: 'cyan',
    kind: 'react-lazy',
    loader: () => import('./ropebound/index.tsx'),
    sourceDir: 'src/apps/ropebound',
    addedAt: '2026-12-12',
  },
  {
    id: 'mothloom',
    title: '双生绣',
    subtitle: '一针落下，金丝越过蝶身',
    description: '沿金丝走针，每走一步就把路送到对翼。借回针绣亮双生花，转动旋梭，在丝尽前让巨蛾醒来。',
    author: 'JerryLiu369',
    model: 'GPT-6.3-Astra',
    highlights: ['两翼移丝', '旋梭翻线', '逐针寻优'],
    techLabel: '移丝解谜',
    tags: ['益智', '解谜', '刺绣', '触屏'],
    category: 'puzzle',
    accent: 'emerald',
    kind: 'react-lazy',
    loader: () => import('./mothloom'),
    sourceDir: 'src/apps/mothloom',
    addedAt: '2026-12-14',
  },
  {
    id: 'jian-feng',
    title: '剪风',
    subtitle: '云上斗线 · 以风断鸢',
    description:
      '在绢本设色的高空放一只纸鸢：拉线聚劲、借风提速，把鸢飞到对手线的另一侧交叉成 ✕，在线劲较力中割断对方，四折赶风会讨伐云上风伯，胜后开启无尽风。',
    author: 'JerryLiu369',
    model: 'deepseek-v4.1-flash-1214',
    highlights: ['两线交叉较力断鸢', '四折赶风会与无尽风', '八道线诀改变打法'],
    techLabel: '云上斗线',
    tags: ['动作', '纸鸢', '斗线', '风带', '首领讨伐', '触屏'],
    category: 'action',
    accent: 'amber',
    kind: 'react-lazy',
    loader: () => import('./jian-feng'),
    sourceDir: 'src/apps/jian-feng',
    addedAt: '2026-12-15',
  },
  {
    id: 'tidekeep',
    title: '守潮',
    subtitle: '沙堡对涨潮 · 挖湿沙，筑墙守到潮水回头',
    description:
      '海湾里，孩子堆的沙堡正被潮水一寸寸逼近。去水边挖湿沙、把墙弯成马蹄护住两侧的塔，给小溪留出路、借礁石当靠山——浪和沙面实时变化。最后一夜大潮比城还高，往下挖，水会从沙底冒出来。',
    author: 'JerryLiu369',
    model: 'Claude Opus 5.5',
    highlights: ['实时浅水与泥沙模拟', '五天潮汐从午后到夜光海', '键鼠 / 触屏双端'],
    techLabel: '潮汐沙盒',
    tags: ['模拟', '沙堡', '潮汐', '流体', '守护', '触屏'],
    category: 'simulation',
    accent: 'cyan',
    kind: 'react-lazy',
    loader: () => import('./tidekeep'),
    sourceDir: 'src/apps/tidekeep',
    addedAt: '2026-12-15',
  },
  zheGui,
  cloudpost,
  jieGuang,
  huiLan,
];

/**
 * Retired app ids that must keep working (old links `?app=<old>`, last-played records).
 * Maps old id -> current id. Append only; an alias never points to another alias and never
 * shadows a live id. See docs/compatibility.md「应用 id 改名与别名」.
 */
export const APP_ID_ALIASES: Readonly<Record<string, string>> = {
  'ticket-to-ride-europe': 'meridian-rails',
  'carcassonne-bigbox': 'fangcun-realms',
};

/** Normalizes an id from a URL or storage and follows a retired alias to the current id. */
export function resolveAppId(id: string | null | undefined): string | null {
  if (!id) return null;
  const normalized = id.trim().toLowerCase();
  const target = APP_ID_ALIASES[normalized] ?? normalized;
  return APP_REGISTRY.some((entry) => entry.id === target) ? target : null;
}

export function getAppById(id: string | null | undefined): WorkspaceAppEntry | null {
  const resolved = resolveAppId(id);
  return resolved ? APP_REGISTRY.find((entry) => entry.id === resolved) ?? null : null;
}

export function filterWorkspaceApps(
  apps: ReadonlyArray<WorkspaceAppEntry>,
  category: 'all' | AppCategory,
  query: string,
): ReadonlyArray<WorkspaceAppEntry> {
  const byCategory =
    category === 'all' ? apps : apps.filter((app) => app.category === category);
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return byCategory;

  return byCategory.filter((app) => {
    const categoryLabel = APP_CATEGORY_LABELS[app.category] ?? '';
    const haystack = [
      app.id,
      app.title,
      app.subtitle,
      app.description,
      app.techLabel,
      app.author,
      app.model,
      ...app.highlights,
      categoryLabel,
      ...app.tags,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(trimmed);
  });
}
