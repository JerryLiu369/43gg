/** 画布布局：戏台在上、场面（鼓谱与四件家伙）在下，桌面宽屏与手机竖屏共用一套计算。 */
import { clamp } from '../core.ts';

export interface Layout {
  w: number;
  h: number;
  portrait: boolean;
  /** 戏台区域下沿（也是鼓谱入场线） */
  stageH: number;
  /** 角色站立的台板线 */
  floorY: number;
  /** 台唇上沿 */
  frontY: number;
  /** 乐器带上沿 */
  padTop: number;
  padH: number;
  /** 判定线（乐器中心） */
  hitY: number;
  cx: number;
  /** 判定线处每道宽度 */
  laneW: number;
  /** 入场处每道宽度（近大远小） */
  topW: number;
  /** 角色缩放：1 个单位 = 1 像素 × unit */
  unit: number;
  heroX: number;
  bossX: number;
}

export function computeLayout(w: number, h: number): Layout {
  const portrait = w < h * 0.9;
  const padH = clamp(portrait ? h * 0.15 : h * 0.135, 78, 132);
  const stageH = Math.round(h * (portrait ? 0.5 : 0.56));
  const frontY = stageH;
  const floorY = stageH - stageH * 0.1;
  const hitY = h - padH * 0.58;
  const laneW = clamp(portrait ? w * 0.235 : w * 0.112, 54, 150);
  // 角色连翎子大约 330 个单位高：给顶部 HUD 留出净空，绝不让脑袋钻到血条底下
  const hudBottom = stageH * (portrait ? 0.24 : 0.13);
  return {
    w,
    h,
    portrait,
    stageH,
    floorY,
    frontY,
    padTop: h - padH,
    padH,
    hitY,
    cx: w / 2,
    laneW,
    topW: laneW * 0.6,
    unit: Math.min((floorY - hudBottom) / 330, w / (portrait ? 420 : 980)),
    heroX: portrait ? w * 0.25 : w * 0.37,
    bossX: portrait ? w * 0.75 : w * 0.63,
  };
}

/** 第 lane 道在给定 y 处的中心 x（判定线处最宽，入场处收窄） */
export function laneX(L: Layout, lane: number, y: number): number {
  const k = clamp((y - L.stageH) / (L.hitY - L.stageH), 0, 1);
  const width = L.topW + (L.laneW - L.topW) * k;
  return L.cx + (lane - 1.5) * width;
}
