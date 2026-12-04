/** 画布布局：大厦剖面、电梯井与候梯区；桌面宽屏与手机竖屏共用一套计算。 */
import { clamp } from '../core.ts';

export interface Layout {
  w: number;
  h: number;
  portrait: boolean;
  /** HUD 底边：屋顶不许压到它 */
  top: number;
  /** 楼体左缘与宽度 */
  bx: number;
  bw: number;
  roofY: number;
  groundY: number;
  floors: number;
  cars: number;
  floorH: number;
  shaftW: number;
  /** 第一条电梯井的左缘 */
  shaftX: number;
  /** 候梯区左缘与宽度 */
  roomX: number;
  roomW: number;
  /** 人物缩放：1 个美术单位 = 1 像素 × unit */
  unit: number;
}

/**
 * @param reserveBottom 画面底部留给界面面板（带教卡、电梯条）的高度，楼体整体上移
 */
export function computeLayout(
  w: number,
  h: number,
  floors: number,
  cars: number,
  reserveBottom = 0,
): Layout {
  const portrait = w < h * 0.85;
  // 竖屏 HUD 会折成两行，屋顶招牌与天线必须让开
  const top = portrait ? clamp(h * 0.13, 76, 112) : clamp(h * 0.085, 54, 82);
  const ground = clamp(h * 0.075, 38, 66);
  // 屋顶上的机房、招牌与天线约占 40 像素
  const avail = Math.max(120, h - top - ground - 40 - reserveBottom);
  const floorH = clamp(avail / Math.max(1, floors), 22, 104);
  const groundY = h - ground - reserveBottom;
  const bw = portrait ? Math.min(w - 12, 470) : clamp(w * 0.46, 420, 660);
  const bx = Math.round((w - bw) / 2);
  const pad = clamp(bw * 0.02, 5, 12);
  const shaftW = clamp(bw * 0.125, 36, 64);
  const shaftX = bx + pad;
  const roomX = shaftX + shaftW * Math.max(1, cars) + pad;
  const roomW = Math.max(60, bx + bw - roomX - pad);
  return {
    w,
    h,
    portrait,
    top,
    bx,
    bw,
    roofY: groundY - floorH * floors,
    groundY,
    floors,
    cars,
    floorH,
    shaftW,
    shaftX,
    roomX,
    roomW,
    unit: clamp(floorH / 60, 0.5, 1.3),
  };
}

/** 第 floor 层的地板线（0 为大堂） */
export function floorBaseY(L: Layout, floor: number): number {
  return L.groundY - floor * L.floorH;
}

export function floorMidY(L: Layout, floor: number): number {
  return L.groundY - (floor + 0.5) * L.floorH;
}

/** 屏幕 y 落在第几层 */
export function floorFromY(L: Layout, y: number): number {
  return clamp(Math.floor((L.groundY - y) / L.floorH), 0, L.floors - 1);
}

export function shaftLeft(L: Layout, car: number): number {
  return L.shaftX + car * L.shaftW;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 轿厢外框：y 为浮点楼层，车身随楼层连续移动 */
export function carBox(L: Layout, car: number, y: number): Box {
  const h = L.floorH * 0.86;
  const w = L.shaftW * 0.8;
  return {
    x: shaftLeft(L, car) + (L.shaftW - w) / 2,
    y: L.groundY - y * L.floorH - h - L.floorH * 0.05,
    w,
    h,
  };
}

/** 候梯队列里第 slot 位客人的站位（靠近电梯井的是 0 号位） */
export function queueX(L: Layout, slot: number): number {
  const gap = clamp(L.unit * 26, 14, 32);
  const max = Math.max(1, Math.floor((L.roomW * 0.62) / gap));
  return L.roomX + 10 + Math.min(slot, max - 1) * gap + Math.max(0, slot - (max - 1)) * 3;
}

/** 轿厢里第 slot 位乘客的位置 */
export function riderX(L: Layout, car: number, y: number, slot: number): number {
  const box = carBox(L, car, y);
  const gap = box.w / 4.2;
  return box.x + box.w * 0.5 + (slot - 1.5) * gap;
}

export function pointInBox(b: Box, x: number, y: number, grow = 0): boolean {
  return x >= b.x - grow && x <= b.x + b.w + grow && y >= b.y - grow && y <= b.y + b.h + grow;
}
