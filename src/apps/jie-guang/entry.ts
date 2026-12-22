import type { WorkspaceAppEntry } from '../registry.ts';
import { decodeSave, SAVE_KEY } from './storage.ts';

const entry: WorkspaceAppEntry = {
  platform: 'desktop-only',
  id: 'jie-guang',
  title: '借光',
  subtitle: '一手提灯，一手过戏',
  description: '左手让小影人跑跳，右手提着幕后的灯。影子总躲着光：把灯压低，脚下就升起来；猛地凑近，整台戏炸开，把你弹上屋顶。',
  author: 'JerryLiu369',
  model: 'Claude Opus 5.6',
  highlights: ['挪灯推动整个舞台', '五幕影戏与天亮', '无尽夜场'],
  techLabel: 'Canvas 2D',
  tags: ['平台跳跃', '影戏', '双手操作', '物理', '速通'],
  category: 'action',
  accent: 'amber',
  coverUrl: new URL('./assets/cover.webp', import.meta.url).href,
  kind: 'react-lazy',
  loader: () => import('./index.tsx'),
  sourceDir: 'src/apps/jie-guang',
  addedAt: '2026-12-22',
  readProgress(storage) {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return null;
    const save = decodeSave(raw);
    const stars = Object.keys(save.stars).length;
    if (save.finished) return `已天亮 · 风车 ${stars}${save.night ? ` · 夜场 ${save.night} 尺` : ''}`;
    return save.reached ? `走过 ${save.reached} 场 · 风车 ${stars}` : null;
  },
};

export default entry;
