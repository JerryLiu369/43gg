import type { WorkspaceAppEntry } from '../registry.ts';
import { readBook } from './storage.ts';

export default {
  id: 'cloudpost',
  title: '云顶缆车',
  subtitle: '两辆车，一根索，十八站山间旅行',
  description: '点选两站的小动物，用下山的车拉起上山的车。带上砝码往返山谷，或留个空座，让初雪替你压车。',
  author: 'JerryLiu369',
  model: 'GPT-6',
  highlights: ['双车配重', '空座接雪', '三季十八站'],
  techLabel: '双向配重解谜',
  tags: ['缆车', '动物', '解谜', '触屏'],
  category: 'puzzle',
  accent: 'emerald',
  platform: 'universal',
  coverUrl: new URL('./assets/cover.webp', import.meta.url).href,
  kind: 'react-lazy',
  loader: () => import('./index.tsx'),
  sourceDir: 'src/apps/cloudpost',
  addedAt: '2026-12-17',
  readProgress(storage) {
    const { cleared } = readBook(storage);
    return cleared ? `已抵达 ${cleared} / 18 站` : null;
  },
} satisfies WorkspaceAppEntry;
