import type { Rect, Room, Shade, ShadeKind } from './engine.ts';

const wall = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });
/** 地面，从 y 一直铺到画面外 */
const ground = (x0: number, x1: number, y: number, bottom = 950): Rect => ({ x: x0, y, w: x1 - x0, h: bottom + 200 - y });

const thing = (kind: ShadeKind) => (art: string, x: number, y: number, w: number, h: number, d: number, more: Partial<Shade> = {}): Shade =>
  ({ kind, art, x, y, w, h, d, ...more });
const plat = thing('plat');
const thorn = thing('thorn');
const water = thing('water');
const moth = (x: number, y: number, w: number, leash: number, d = 0.25): Shade =>
  ({ kind: 'moth', art: 'moth', x, y, w, h: w * 0.42, d, leash });

export const ACTS = [
  { name: '起灯', line: '戏散了，只剩一盏灯和一个小影人。' },
  { name: '过园', line: '荆棘也有影子，也怕灯。' },
  { name: '扑火', line: '不是所有东西都躲着光。' },
  { name: '琉璃', line: '光穿过蓝玻璃，落下来就是水。' },
  { name: '残烛', line: '灯油不多了。天亮之前，再借一程。' },
  { name: '天亮', line: '' },
] as const;

const base = { w: 1600, h: 950 };

/** 标题页：两个大字也是挂在幕后的影子，动一下鼠标就知道这游戏玩什么 */
export const TITLE_ROOM: Room = {
  ...base, id: 'title', act: 0, name: '', par: 0,
  spawn: [270, 850], exit: [-900, 0], star: [-900, 0],
  walls: [ground(-100, 1700, 850)],
  shades: [plat('字借', 590, 390, 320, 320, 0.18), plat('字光', 1000, 390, 320, 320, 0.1), plat('boat', 1350, 640, 170, 56, 0.4), plat('cloud', 240, 300, 190, 70, 0.4)],
};

export const ROOMS: Room[] = [
  // —— 第一幕 起灯：影子躲灯、带人、托人、弹人、接人
  {
    ...base, id: '1-1', act: 0, name: '影子怕灯', par: 9,
    hint: 'A D 走，空格跳。鼠标拿着灯，影子总往灯的反方向躲。',
    spawn: [170, 720], exit: [1450, 720], star: [800, 470],
    walls: [ground(0, 470, 720), ground(1130, 1600, 720)],
    shades: [plat('boat', 800, 660, 230, 64, 0.4)],
    moons: [{ x: 90, y: 560, r: 330 }],
  },
  {
    ...base, id: '1-2', act: 0, name: '把灯放低', par: 11,
    hint: '灯低一点，影子就高一点。',
    spawn: [150, 800], exit: [1470, 400], star: [260, 420],
    walls: [ground(0, 560, 800), ground(1040, 1600, 400)],
    shades: [plat('stool', 800, 640, 190, 110, 0.4)],
  },
  {
    ...base, id: '1-3', act: 0, name: '猛地凑近', par: 8,
    hint: '按住鼠标左键，灯会贴近幕布，影子一下炸开。站在上面试试。',
    spawn: [150, 830], exit: [1460, 300], star: [560, 170],
    walls: [ground(0, 900, 830), ground(1020, 1600, 300)],
    shades: [plat('books', 640, 700, 230, 100, 0.35)],
  },
  {
    ...base, id: '1-4', act: 0, name: '接住自己', par: 9,
    hint: '掉下去也别慌，把影子扫到脚下。',
    spawn: [130, 250], exit: [1470, 640], star: [800, 860],
    walls: [ground(0, 330, 250), ground(1290, 1600, 640)],
    shades: [plat('umbrella', 640, 760, 220, 90, 0.4), plat('boat', 1040, 700, 170, 56, 0.25)],
  },
  {
    ...base, id: '1-5', act: 0, name: '划影子', par: 11,
    hint: '站在影子上推灯，跳在空中收灯，像划船一样。',
    spawn: [110, 620], exit: [1500, 560], star: [800, 240],
    walls: [ground(0, 260, 620), ground(1400, 1600, 560)],
    shades: [plat('boat', 500, 700, 180, 58, 0.4), plat('comb', 830, 640, 170, 60, 0.2), plat('boat', 1150, 700, 180, 58, 0.4)],
  },
  {
    ...base, id: '1-6', act: 0, name: '上屋顶', par: 14,
    spawn: [120, 850], exit: [1420, 190], star: [160, 230],
    walls: [ground(0, 420, 850), wall(1250, 190, 350, 46)],
    shades: [
      plat('stool', 560, 740, 170, 100, 0.35), plat('roof', 900, 560, 220, 80, 0.3),
      plat('comb', 420, 400, 170, 60, 0.35), plat('cloud', 1010, 330, 160, 60, 0.4),
    ],
  },

  // —— 第二幕 过园：荆棘也躲灯，同一只手要顾两头
  {
    ...base, id: '2-1', act: 1, name: '请让一让', par: 6,
    hint: '荆棘的影子也怕灯。从底下照它，它就让开。',
    spawn: [130, 740], exit: [1470, 740], star: [1060, 330],
    walls: [ground(0, 1600, 740)],
    shades: [
      thorn('briar', 620, 590, 64, 300, 0.4), thorn('briar', 620, 190, 56, 330, 0),
      plat('bench', 900, 560, 170, 60, 0.35),
      thorn('briar', 1200, 610, 64, 260, 0.35), thorn('briar', 1200, 210, 56, 330, 0),
    ],
  },
  {
    ...base, id: '2-2', act: 1, name: '举高一点', par: 8,
    hint: '船比荆棘跑得快。灯往上举，看看谁沉得多。',
    spawn: [130, 660], exit: [1480, 660], star: [800, 905],
    walls: [ground(0, 330, 660), ground(1270, 1600, 660)],
    shades: [
      plat('boat', 800, 700, 230, 62, 0.4), thorn('briar', 800, 500, 60, 270, 0.15),
      thorn('briar', 800, 150, 60, 300, 0),
    ],
  },
  {
    ...base, id: '2-3', act: 1, name: '越过篱笆', par: 7,
    spawn: [130, 840], exit: [1480, 840], star: [810, 130],
    walls: [ground(0, 1600, 840)],
    shades: [
      plat('bench', 470, 720, 200, 70, 0.35), thorn('briar', 800, 640, 90, 400, 0),
      thorn('burr', 620, 330, 110, 110, 0.3), thorn('burr', 1010, 300, 110, 110, 0.3),
      plat('branch', 1080, 640, 190, 90, 0.25),
    ],
  },
  {
    ...base, id: '2-4', act: 1, name: '刺球井', par: 9,
    spawn: [800, 880], exit: [800, 190], star: [1250, 420],
    walls: [ground(600, 1000, 880), wall(690, 190, 220, 40)],
    shades: [
      plat('branch', 500, 700, 190, 90, 0.35), plat('branch', 1100, 560, 190, 90, 0.35),
      plat('branch', 520, 390, 180, 90, 0.3), thorn('burr', 800, 640, 120, 120, 0.4), thorn('burr', 800, 390, 120, 120, 0.2),
      thorn('burr', 1360, 620, 100, 100, 0.3),
    ],
  },
  {
    ...base, id: '2-5', act: 1, name: '借过借过', par: 13,
    spawn: [100, 420], exit: [1510, 420], star: [800, 170],
    walls: [ground(0, 230, 420), ground(1410, 1600, 420), wall(750, 640, 100, 40)],
    shades: [
      plat('bench', 440, 610, 170, 64, 0.4), thorn('burr', 600, 420, 110, 110, 0.4),
      plat('branch', 1130, 620, 190, 90, 0.35), thorn('burr', 980, 380, 110, 110, 0.25),
      thorn('burr', 1280, 330, 90, 90, 0.3), thorn('briar', 800, 900, 900, 60, 0),
    ],
  },

  // —— 第三幕 扑火：蛾子反过来追灯，第一幕的手感要倒着用
  {
    ...base, id: '3-1', act: 2, name: '它追着光', par: 7,
    hint: '纸蛾不躲光，它扑光。想去哪边，灯就先到哪边。',
    spawn: [130, 640], exit: [1480, 560], star: [800, 250],
    walls: [ground(0, 330, 640), ground(1290, 1600, 560)],
    shades: [moth(800, 620, 170, 460)],
  },
  {
    ...base, id: '3-2', act: 2, name: '一个追一个躲', par: 9,
    spawn: [120, 820], exit: [1470, 250], star: [1000, 860],
    walls: [ground(0, 360, 820), ground(1330, 1600, 250)],
    shades: [plat('lantern', 640, 700, 170, 110, 0.4), moth(1010, 520, 170, 330), thorn('briar', 1230, 640, 60, 420, 0)],
  },
  {
    ...base, id: '3-3', act: 2, name: '穿针', par: 9,
    spawn: [110, 480], exit: [1500, 480], star: [800, 210],
    walls: [ground(0, 240, 480), ground(1400, 1600, 480)],
    shades: [
      moth(490, 540, 180, 340, 0.2), moth(1110, 540, 180, 340, 0.2),
      thorn('briar', 800, 870, 1100, 60, 0), thorn('briar', 560, 190, 56, 260, 0),
      thorn('briar', 1040, 190, 56, 260, 0), thorn('burr', 800, 640, 110, 110, 0.35),
    ],
  },
  {
    ...base, id: '3-4', act: 2, name: '蛾梯', par: 9,
    spawn: [170, 870], exit: [1400, 150], star: [330, 230],
    walls: [ground(0, 380, 870), wall(1280, 150, 320, 40)],
    shades: [
      moth(560, 740, 150, 210), moth(900, 540, 150, 210), moth(620, 330, 150, 200),
      plat('lantern', 1080, 330, 150, 96, 0.35), thorn('burr', 1000, 800, 120, 120, 0.3),
    ],
  },
  {
    ...base, id: '3-5', act: 2, name: '惊蛾', par: 10,
    hint: '灯压近时蛾子飞得更疯，影子也被推得更远。',
    spawn: [110, 300], exit: [1500, 300], star: [800, 820],
    walls: [ground(0, 230, 300), ground(1410, 1600, 300), wall(1010, 470, 170, 44)],
    shades: [
      moth(520, 520, 190, 340, 0.33), moth(1290, 620, 180, 270, 0.25),
      thorn('briar', 800, 100, 60, 200, 0), thorn('burr', 860, 640, 100, 100, 0.35),
      thorn('briar', 800, 920, 1300, 56, 0),
    ],
  },

  // —— 第四幕 琉璃：一团会跑的水
  {
    ...base, id: '4-1', act: 3, name: '一碗水', par: 7,
    hint: '蓝玻璃的光落下来就是水。跳进去，按住空格往上游。',
    spawn: [130, 820], exit: [1470, 340], star: [800, 150],
    walls: [ground(0, 1000, 820), ground(1180, 1600, 340)],
    shades: [water('glass', 760, 640, 330, 330, 0.35)],
  },
  {
    ...base, id: '4-2', act: 3, name: '把水泼过去', par: 7,
    hint: '灯一甩，水就带着人走。从水面冲出去时按住空格。',
    spawn: [120, 560], exit: [1490, 480], star: [1010, 170],
    walls: [ground(0, 320, 560), ground(1370, 1600, 480)],
    shades: [water('glass', 640, 640, 270, 270, 0.4), plat('bottle', 1090, 700, 180, 66, 0.25)],
  },
  {
    ...base, id: '4-3', act: 3, name: '水底有刺', par: 10,
    spawn: [110, 300], exit: [1500, 760], star: [800, 640],
    walls: [ground(0, 240, 300), ground(1390, 1600, 760), wall(760, 0, 80, 360)],
    shades: [
      water('glass', 520, 470, 300, 300, 0.35), water('glass', 1090, 600, 270, 270, 0.4),
      thorn('burr', 520, 690, 110, 110, 0.15), thorn('briar', 800, 890, 1000, 60, 0), thorn('burr', 1130, 330, 120, 120, 0.3),
    ],
  },
  {
    ...base, id: '4-4', act: 3, name: '鱼跃', par: 10,
    spawn: [120, 850], exit: [1470, 170], star: [640, 90],
    walls: [ground(0, 330, 850), wall(1320, 170, 280, 40), wall(700, 520, 44, 430)],
    shades: [
      water('glass', 500, 680, 260, 260, 0.35), plat('fish', 940, 560, 220, 90, 0.35),
      water('glass', 1130, 390, 240, 240, 0.3), thorn('burr', 860, 210, 100, 100, 0.25),
    ],
  },
  {
    ...base, id: '4-5', act: 3, name: '蛾、水、船', par: 13,
    spawn: [100, 700], exit: [1500, 260], star: [330, 180],
    walls: [ground(0, 210, 700), ground(1420, 1600, 260)],
    shades: [
      plat('fish', 400, 760, 170, 76, 0.35), water('glass', 700, 560, 230, 230, 0.35),
      moth(1010, 420, 150, 230, 0.2), thorn('briar', 1220, 620, 60, 420, 0), thorn('burr', 860, 270, 100, 100, 0.3),
    ],
  },

  // —— 第五幕 残烛：灯要顾路，还要顾身后
  {
    id: '5-1', act: 4, name: '剪刀来了', par: 16, w: 4300, h: 950,
    hint: '剪刀也是影子。灯放在前头，能把它往回推。',
    spawn: [420, 700], exit: [4180, 640], star: [2230, 250],
    marks: [[2100, 700]],
    walls: [ground(0, 900, 700), ground(1980, 2220, 700), ground(3960, 4300, 640)],
    shades: [
      plat('clock', 1150, 720, 190, 110, 0.35), plat('comb', 1480, 660, 180, 64, 0.3), plat('clock', 1790, 720, 170, 104, 0.35),
      plat('stage', 2480, 640, 180, 60, 0.35), thorn('burr', 2700, 440, 110, 110, 0.3), plat('comb', 2860, 700, 190, 64, 0.35),
      moth(3190, 620, 160, 240, 0.2), thorn('briar', 3420, 250, 56, 340, 0), plat('stage', 3540, 640, 180, 60, 0.35), plat('clock', 3820, 720, 150, 96, 0.25),
    ],
    chase: { dir: 'right', start: -60, speed: 215, g: 0.28, delay: 1.6, slack: 900 },
  },
  {
    ...base, id: '5-2', act: 4, name: '月窗', par: 9,
    hint: '灯油在烧，光圈越来越小。月光底下不用灯。',
    spawn: [130, 760], exit: [1480, 300], star: [470, 200], burn: 0.055,
    walls: [ground(0, 300, 760), wall(700, 560, 200, 40), ground(1370, 1600, 300)],
    shades: [plat('stage', 500, 700, 160, 56, 0.4), plat('comb', 1130, 470, 160, 60, 0.4), thorn('burr', 800, 360, 100, 100, 0.35)],
    moons: [{ x: 160, y: 660, r: 200 }, { x: 800, y: 500, r: 150 }], oils: [[470, 480]],
  },
  {
    id: '5-3', act: 4, name: '墨往上漫', par: 18, w: 1600, h: 2700,
    hint: '灯举得高，墨就压得低。可是灯低，你才跳得高。',
    spawn: [800, 2480], exit: [800, 240], star: [260, 1290],
    marks: [[800, 1500]],
    walls: [ground(560, 1040, 2480, 2700), wall(700, 1500, 200, 40), wall(680, 240, 240, 40)],
    shades: [
      plat('stage', 520, 2270, 190, 60, 0.35), plat('clock', 1020, 2070, 180, 110, 0.35), plat('comb', 600, 1860, 180, 64, 0.35), plat('stage', 1050, 1680, 180, 60, 0.3),
      thorn('burr', 1130, 1380, 110, 110, 0.3), plat('stage', 480, 1290, 180, 60, 0.35), plat('comb', 960, 1090, 180, 64, 0.35),
      thorn('burr', 700, 900, 110, 110, 0.35), plat('clock', 540, 820, 180, 110, 0.35), plat('stage', 1080, 610, 190, 60, 0.35), plat('comb', 560, 430, 170, 64, 0.3),
    ],
    chase: { dir: 'up', start: 2760, speed: 105, g: 0.3, delay: 2.2, slack: 760 },
  },
  {
    id: '5-4', act: 4, name: '一滴一滴', par: 15, w: 3300, h: 950,
    spawn: [130, 620], exit: [3170, 420], star: [1660, 180], burn: 0.05,
    marks: [[1650, 660]],
    walls: [ground(0, 280, 620), wall(1540, 660, 220, 40), ground(3030, 3300, 420)],
    shades: [
      plat('stage', 520, 690, 180, 60, 0.35), water('glass', 900, 560, 240, 240, 0.35), plat('comb', 1260, 640, 170, 64, 0.35), thorn('burr', 1120, 330, 110, 110, 0.3),
      moth(2030, 560, 160, 270, 0.25), thorn('briar', 2220, 260, 56, 320, 0), plat('clock', 2520, 640, 170, 104, 0.35), plat('stage', 2830, 520, 170, 60, 0.35), thorn('burr', 2680, 330, 100, 100, 0.35),
    ],
    oils: [[900, 330], [1650, 590], [2330, 420]],
  },
  {
    id: '5-5', act: 4, name: '天亮之前', par: 32, w: 1600, h: 4200,
    spawn: [260, 3980], exit: [800, 260], star: [1380, 1640], burn: 0.028,
    marks: [[1350, 3220], [290, 2330], [800, 1330]],
    walls: [ground(0, 560, 3980, 4200), wall(1240, 3220, 220, 40), wall(180, 2330, 220, 40), wall(700, 1330, 200, 40), wall(660, 260, 280, 40)],
    shades: [
      plat('stage', 760, 3830, 190, 60, 0.35), plat('clock', 1120, 3650, 180, 110, 0.35), plat('comb', 760, 3440, 180, 64, 0.35),
      water('glass', 980, 3030, 260, 260, 0.35), thorn('burr', 1220, 2840, 110, 110, 0.25), moth(700, 2680, 170, 270, 0.25), thorn('burr', 420, 2720, 110, 110, 0.3),
      plat('stage', 560, 2140, 180, 60, 0.35), plat('clock', 960, 1960, 180, 110, 0.35), thorn('burr', 760, 1760, 120, 120, 0.35), plat('comb', 1110, 1700, 180, 64, 0.35), plat('stage', 640, 1530, 180, 60, 0.35),
      moth(1080, 1120, 160, 240, 0.25), thorn('briar', 800, 1010, 60, 260, 0.2), water('glass', 620, 830, 240, 240, 0.35), plat('stage', 1060, 610, 190, 60, 0.35), plat('comb', 560, 460, 180, 64, 0.35),
    ],
    oils: [[800, 3210], [300, 2240], [1100, 1560], [800, 1240], [620, 640]],
    chase: { dir: 'up', start: 4300, speed: 118, g: 0.28, delay: 2, slack: 780 },
  },

  // —— 尾声 天亮：太阳在无穷远，影子不再动了。灯可以放下
  {
    id: '6-1', act: 5, name: '天亮', par: 30, w: 3400, h: 950,
    spawn: [160, 760], exit: [3240, 560], star: [1700, 420],
    walls: [ground(0, 620, 760), ground(860, 1240, 700), ground(2080, 2420, 660), ground(2860, 3400, 560)],
    shades: [
      plat('boat', 740, 770, 150, 50, 0), plat('stool', 1400, 700, 150, 90, 0), plat('umbrella', 1650, 610, 190, 80, 0), plat('books', 1920, 660, 170, 80, 0),
      plat('comb', 2540, 640, 150, 60, 0), plat('fish', 2740, 600, 150, 70, 0),
    ],
    moons: [{ x: 1700, y: 400, r: 9000 }],
  },
];
