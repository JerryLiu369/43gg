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
