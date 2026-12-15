import type { TimeOfDay } from '../core/levels.ts';

export const DAY_INTRO: Record<string, { story: string; tip: string }> = {
  d1: {
    story: '妹妹堆好沙堡，跑去买冰棍了。潮水正在涨。',
    tip: '浪打湿的沙最黏。挖湿沙，堆在城堡前面。',
  },
  d2: {
    story: '今天起了斜风，浪贴着沙滩横扫过来。城也多了一座后塔。',
    tip: '一道直墙挡不住：浪会从墙头绕进来。把墙弯过去，护住两侧的塔。',
  },
  d3: {
    story: '沙堡搭在小溪旁边。溪水要入海，浪要上岸。',
    tip: '别把溪堵死。水总要有地方去。',
  },
  d4: {
    story: '退潮时露出一片礁石。斜着来的浪会从礁缝里钻过来。',
    tip: '礁石冲不走：沙墙靠着它，就有了靠山。',
  },
  d5: {
    story: '一年一次的大潮。夜里的海在发光。',
    tip: '今晚的潮比城还高。在城边挖下去，水会从沟底冒出来——去远处取沙，把城垫高。',
  },
};

export const TIME_LABEL: Record<TimeOfDay, string> = {
  afternoon: '午后',
  golden: '傍晚',
  sunset: '日落',
  dusk: '暮色',
  night: '夜',
};

export const TIME_SWATCH: Record<TimeOfDay, [string, string]> = {
  afternoon: ['#5aa3d8', '#e9dcc0'],
  golden: ['#e7b06a', '#f5dfb4'],
  sunset: ['#e0704a', '#f2b07a'],
  dusk: ['#5a4a8a', '#d9798a'],
  night: ['#0b1631', '#2ec7d8'],
};

export const DAY_NAMES = ['第一天', '第二天', '第三天', '第四天', '第五天'];

export function tutorialText(step: number, touch: boolean) {
  if (step === 0) return touch ? '手指按住拖动，在被浪打湿的沙上挖一桶沙' : '按住左键拖动，在被浪打湿的沙上挖一桶沙';
  if (step === 1) return touch ? '切到「堆」，在城堡前面堆一道墙' : '按住右键拖动，在城堡前面堆一道墙';
  if (step === 2) return touch ? '切到「拍」，把墙抹一遍——拍实的墙更扛浪' : '按 3 切到「拍」，左键抹过墙面——拍实的墙更扛浪';
  return '';
}

export function resultLine(survived: boolean, stars: number) {
  if (!survived) return '主塔倒了。潮水明天还会再来。';
  if (stars >= 3) return '整座城都守住了。妹妹回来会看到的。';
  return '主塔还在，旗还在飘。';
}

export function formatTime(sec: number) {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
