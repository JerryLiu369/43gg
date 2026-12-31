// 《回澜》注册元数据。loader 动态导入游戏本体，大厅不加载引擎与音频。

import type { WorkspaceAppEntry } from '../registry.ts';
import { readProgress } from './storage.ts';

const entry: WorkspaceAppEntry = {
  id: 'hui-lan',
  title: '回澜',
  subtitle: '墨池护灯 · 推波成澜',
  description:
    '化身墨池里的一尾银鱼，摆尾放出真实干涉的涟漪：洗墨、退敌、封墨眼，也推动要保护的荷灯。绕到灯的另一侧放波，把它推上莲台；借池岸反射与石磬共鸣叠出强澜，守过五更墨兽，再入无尽夜。',
  author: 'JerryLiu369',
  model: 'Crux-Alpha Free',
  highlights: ['真实波场干涉与反射', '推灯归台的取舍', '五更墨兽与无尽夜'],
  techLabel: '波场动作',
  tags: ['动作', '波场物理', '护灯', '肉鸽潮信', '触屏'],
  category: 'action',
  accent: 'cyan',
  platform: 'desktop-first',
  kind: 'react-lazy',
  loader: () => import('./index.tsx'),
  sourceDir: 'src/apps/hui-lan',
  addedAt: '2026-12-31',
  readProgress,
};

export default entry;
