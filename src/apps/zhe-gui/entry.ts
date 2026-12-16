import type { WorkspaceAppEntry } from '../registry.ts';
import { readProgress } from './storage.ts';

export default {
  id: 'zhe-gui',
  title: '折桂',
  subtitle: '玉斧扫花',
  description: '移动玉斧，连击扫花。趁桂花重开前折断整枝，在月宫图点亮本领，一轮打穿桂心，直至折下望月之树。',
  author: 'JerryLiu369',
  model: 'Claude Sonnet 5.5 + GPT-6.3-Astra',
  addedAt: '2026-12-16',
  highlights: ['扫花连击', '爆燃折枝', '月宫图进阶'],
  category: 'incremental',
  platform: 'desktop-first',
  tags: ['桂树', '连击', '增量', '月相'],
  accent: 'amber',
  techLabel: 'React / WebGL',
  kind: 'react-lazy',
  loader: () => import('./index.tsx'),
  sourceDir: 'src/apps/zhe-gui',
  coverUrl: new URL('./assets/cover.webp', import.meta.url).href,
  readProgress,
} satisfies WorkspaceAppEntry;
