import { APP_REGISTRY, resolveAppId } from '../src/apps/registry.ts';

// 只有引入相应检查之前已发布的游戏可以豁免。补齐后从对应集合移除，勿追加新作。
const gamesWithoutSpecs = [
  'chrono-stage', 'lucky-landlord', 'astral-orrery', 'xuanji-breach',
  'meridian-rails', 'fangcun-realms', 'inch-of-shade', 'moon-mirror',
  'mistlight-voyage', 'ember-forge', 'symphony-raid', 'ji-ji-feng',
  'ding-dong-tower', 'core-vac', 'return-protocol', 'boba-soda', 'snow-rush',
];
const gamesWithLegacySpecs = ['ink-blade', 'comet-flail', 'ropebound'];

export const pendingPlaytests = new Set(gamesWithoutSpecs.map(resolveAppId));
const pendingReviews = new Set([...gamesWithoutSpecs, ...gamesWithLegacySpecs].map(resolveAppId));

export const reviewIds = APP_REGISTRY.map(app => app.id).filter(id => !pendingReviews.has(id));

// 试玩跟游戏一起维护。旧路径继续可用，避免强制搬迁。
export function specPaths({ id, sourceDir }: Pick<typeof APP_REGISTRY[number], 'id' | 'sourceDir'>) {
  return [`${sourceDir}/tests/${id}.spec.ts`, `playtests/${id}.spec.ts`];
}

export function devicesFor({ platform }: Pick<typeof APP_REGISTRY[number], 'platform'>) {
  return platform === 'desktop-only' ? ['desktop'] as const : ['desktop', 'mobile'] as const;
}

// 注册表、外壳、工具或无法归属的路径一律回到全量。只把确定独立的改动缩小范围。
export function reviewScope(paths: string[], apps: ReadonlyArray<Pick<typeof APP_REGISTRY[number], 'id' | 'sourceDir'>> = APP_REGISTRY) {
  const selected = new Set<string>();
  for (const path of paths) {
    if (/^(docs\/|[^/]+\.md$|(?:src\/)?apps\/[a-z0-9-]+\/design\/)/.test(path)) continue;
    const app = apps.find(app => path.startsWith(app.sourceDir + '/') || specPaths(app).includes(path));
    if (!app || pendingPlaytests.has(app.id)) return 'all';
    selected.add(app.id);
  }
  return [...selected];
}
