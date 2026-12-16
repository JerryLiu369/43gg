import { APP_ID_ALIASES, APP_REGISTRY } from '../apps/registry.ts';

export interface StorageReader {
  getItem(key: string): string | null;
}

export interface StorageWriter extends StorageReader {
  setItem(key: string, value: string): void;
}

export interface HubProgressSnapshot {
  lastPlayedAppId: string | null;
  progressByAppId: Record<string, string>;
}

export const HUB_LAST_PLAYED_KEY = '43gg.hub.last_played.v1';

const XUANJI_META_KEY = '43gg.xuanji_breach.meta.v1';
const INK_BLADE_META_KEY = '43gg.ink_blade.meta.v1';
const ORRERY_RUN_KEY = '43gg.astral_orrery.run.v1';
const ORRERY_META_KEY = '43gg.astral_orrery.meta.v1';
const LANDLORD_RUN_KEY = '43gg.lucky_landlord.active_run.v1';
const LANDLORD_META_KEY = '43gg.lucky_landlord.meta.v1';
const RALLY_RECORDS_KEY = '43gg.chrono_stage.records.v1';
const MERIDIAN_META_KEY = '43gg.meridian_rails.meta.v1';
const MERIDIAN_RUN_KEY = '43gg.meridian_rails.active_run.v1';
const FANGCUN_META_KEY = '43gg.fangcun_realms.meta.v1';
const FANGCUN_RUN_KEY = '43gg.fangcun_realms.active_run.v1';
/**
 * Saves written under an app's retired id (see APP_ID_ALIASES). The game migrates them to the new
 * keys the first time it opens; until then the hub keeps reading the old ones.
 */
const LEGACY_SAVE_KEYS: Readonly<Record<string, string>> = {
  [MERIDIAN_META_KEY]: '43gg.ticket_to_ride_europe.meta.v1',
  [MERIDIAN_RUN_KEY]: '43gg.ticket_to_ride_europe.active_run.v1',
  [FANGCUN_META_KEY]: '43gg.carcassonne_bigbox.meta.v1',
  [FANGCUN_RUN_KEY]: '43gg.carcassonne_bigbox.active_run.v1',
};

function readWithLegacy(storage: StorageReader, key: string): string | null {
  const current = storage.getItem(key);
  if (current !== null) return current;
  const legacy = LEGACY_SAVE_KEYS[key];
  return legacy ? storage.getItem(legacy) : null;
}
const INCH_OF_SHADE_META_KEY = '43gg.inch_of_shade.meta.v1';
const INCH_OF_SHADE_LEVEL_COUNT = 20;

function safeParseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object') {
      return parsed as T;
    }
    return null;
  } catch {
    return null;
  }
}

function getBrowserStorage(): StorageWriter | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function recordLastPlayedApp(
  appId: string,
  storage: StorageWriter | null = getBrowserStorage(),
): void {
  if (!storage || !appId) return;
  try {
    storage.setItem(
      HUB_LAST_PLAYED_KEY,
      JSON.stringify({
        appId,
        playedAt: Date.now(),
      }),
    );
  } catch {
    // Ignore storage quota or sandbox errors
  }
}

function summarizeXuanji(storage: StorageReader): string | null {
  const meta = safeParseJson<{
    runsPlayed?: unknown;
    victories?: unknown;
    bestScore?: unknown;
    highestSectorReached?: unknown;
  }>(storage.getItem(XUANJI_META_KEY));
  if (!meta) return null;

  const victories = typeof meta.victories === 'number' ? Math.floor(meta.victories) : 0;
  const runsPlayed = typeof meta.runsPlayed === 'number' ? Math.floor(meta.runsPlayed) : 0;
  const bestScore = typeof meta.bestScore === 'number' ? Math.floor(meta.bestScore) : 0;
  const highestSector =
    typeof meta.highestSectorReached === 'number' ? Math.floor(meta.highestSectorReached) : 0;

  if (victories > 0) {
    return `已破阵通关 ${victories} 次 · 最高 ${bestScore} 分`;
  }
  if (runsPlayed > 0 || highestSector > 0) {
    return `最高抵达第 ${Math.max(1, highestSector)} 阵 · 累计 ${Math.max(1, runsPlayed)} 局`;
  }
  return null;
}

function summarizeInkBlade(storage: StorageReader): string | null {
  const meta = safeParseJson<{
    highestUnlockedStage?: unknown;
    bestScore?: unknown;
    totalKills?: unknown;
    totalVictories?: unknown;
  }>(storage.getItem(INK_BLADE_META_KEY));
  if (!meta) return null;

  const victories =
    typeof meta.totalVictories === 'number' ? Math.floor(meta.totalVictories) : 0;
  const bestScore = typeof meta.bestScore === 'number' ? Math.floor(meta.bestScore) : 0;
  const totalKills = typeof meta.totalKills === 'number' ? Math.floor(meta.totalKills) : 0;
  const unlockedStage =
    typeof meta.highestUnlockedStage === 'number'
      ? Math.max(0, Math.floor(meta.highestUnlockedStage))
      : 0;

  if (victories > 0) {
    return `剑破终幕 ${victories} 次 · 最高 ${bestScore} 分`;
  }
  if (totalKills > 0 || bestScore > 0 || unlockedStage > 0) {
    return `解锁至第 ${unlockedStage + 1} 幕 · 累计斩敌 ${totalKills}`;
  }
  return null;
}

function summarizeAstralOrrery(storage: StorageReader): string | null {
  const meta = safeParseJson<{
    ascensionCount?: unknown;
    completedFinale?: unknown;
  }>(storage.getItem(ORRERY_META_KEY));
  const run = safeParseJson<{
    totalLuminanceEarned?: unknown;
    syzygyCount?: unknown;
  }>(storage.getItem(ORRERY_RUN_KEY));

  const ascensions =
    meta && typeof meta.ascensionCount === 'number' ? Math.floor(meta.ascensionCount) : 0;
  const completedFinale = Boolean(meta?.completedFinale);
  const totalLum =
    run && typeof run.totalLuminanceEarned === 'number' ? run.totalLuminanceEarned : 0;
  const syzygyCount =
    run && typeof run.syzygyCount === 'number' ? Math.floor(run.syzygyCount) : 0;

  if (completedFinale) {
    return `已铸就天枢终章 · 重铸 ${ascensions} 次`;
  }
  if (ascensions > 0) {
    return `星盘重铸 ${ascensions} 次 · 朔望连珠 ${syzygyCount} 次`;
  }
  if (totalLum > 0 || syzygyCount > 0) {
    return syzygyCount > 0
      ? `星轨运转中 · 朔望连珠 ${syzygyCount} 次`
      : '星轨工坊存档进行中';
  }
  return null;
}

function summarizeLuckyLandlord(storage: StorageReader): string | null {
  const activeRun = safeParseJson<{
    phase?: unknown;
    cycle?: unknown;
    coins?: unknown;
  }>(storage.getItem(LANDLORD_RUN_KEY));
  const meta = safeParseJson<{
    totalRuns?: unknown;
    totalVictories?: unknown;
    highestCycle?: unknown;
  }>(storage.getItem(LANDLORD_META_KEY));

  if (
    activeRun &&
    activeRun.phase !== 'gameover' &&
    typeof activeRun.cycle === 'number' &&
    activeRun.cycle >= 1
  ) {
    const coins = typeof activeRun.coins === 'number' ? Math.floor(activeRun.coins) : 0;
    return `第 ${Math.floor(activeRun.cycle)} 周期收租进行中 · 账面 ${coins} 金`;
  }

  if (!meta) return null;
  const totalVictories =
    typeof meta.totalVictories === 'number' ? Math.floor(meta.totalVictories) : 0;
  const totalRuns = typeof meta.totalRuns === 'number' ? Math.floor(meta.totalRuns) : 0;
  const highestCycle =
    typeof meta.highestCycle === 'number' ? Math.floor(meta.highestCycle) : 1;

  if (totalVictories > 0) {
    return `已缴清通关 ${totalVictories} 次 · 最高第 ${highestCycle} 周期`;
  }
  if (totalRuns > 0 || highestCycle > 1) {
    return `最高抵达第 ${highestCycle} 周期 · 累计 ${Math.max(1, totalRuns)} 局`;
  }
  return null;
}

function summarizeChronoStage(storage: StorageReader): string | null {
  const records = safeParseJson<Record<string, { bestTimeSec?: unknown }>>(
    storage.getItem(RALLY_RECORDS_KEY),
  );
  if (!records) return null;

  const validCount = Object.values(records).filter(
    (entry) => entry && typeof entry.bestTimeSec === 'number' && entry.bestTimeSec > 0,
  ).length;

  if (validCount > 0) {
    return `已刷新 ${validCount} / 6 站赛段最佳成绩`;
  }
  return null;
}

function summarizeMeridianRails(storage: StorageReader): string | null {
  const activeRun = safeParseJson<{
    state?: { status?: unknown; turnNumber?: unknown };
  }>(readWithLegacy(storage, MERIDIAN_RUN_KEY));
  if (
    activeRun?.state &&
    activeRun.state.status !== 'GAME_OVER' &&
    activeRun.state.status !== 'ABANDONED'
  ) {
    const turn = typeof activeRun.state.turnNumber === 'number' ? Math.floor(activeRun.state.turnNumber) : 1;
    return `第 ${Math.max(1, turn)} 回合铺轨中`;
  }

  const meta = safeParseJson<{
    gamesPlayed?: unknown;
    victories?: unknown;
    bestScore?: unknown;
  }>(readWithLegacy(storage, MERIDIAN_META_KEY));
  if (!meta) return null;
  const victories = typeof meta.victories === 'number' ? Math.floor(meta.victories) : 0;
  const gamesPlayed = typeof meta.gamesPlayed === 'number' ? Math.floor(meta.gamesPlayed) : 0;
  const bestScore = typeof meta.bestScore === 'number' ? Math.floor(meta.bestScore) : 0;

  if (victories > 0) {
    return `已胜出 ${victories} 局 · 最高 ${bestScore} 分`;
  }
  if (gamesPlayed > 0) {
    return `已完赛 ${gamesPlayed} 局 · 最高 ${bestScore} 分`;
  }
  return null;
}

function summarizeFangcunRealms(storage: StorageReader): string | null {
  const activeRun = safeParseJson<{
    state?: { finished?: unknown; turn?: { number?: unknown } };
  }>(readWithLegacy(storage, FANGCUN_RUN_KEY));
  if (activeRun?.state && activeRun.state.finished === false) {
    const turn =
      typeof activeRun.state.turn?.number === 'number' ? Math.floor(activeRun.state.turn.number) : 1;
    return `第 ${Math.max(1, turn)} 回合拼地块中`;
  }

  const meta = safeParseJson<{
    gamesPlayed?: unknown;
    victories?: unknown;
    bestScore?: unknown;
  }>(readWithLegacy(storage, FANGCUN_META_KEY));
  if (!meta) return null;
  const victories = typeof meta.victories === 'number' ? Math.floor(meta.victories) : 0;
  const gamesPlayed = typeof meta.gamesPlayed === 'number' ? Math.floor(meta.gamesPlayed) : 0;
  const bestScore = typeof meta.bestScore === 'number' ? Math.floor(meta.bestScore) : 0;

  if (victories > 0) {
    return `已胜出 ${victories} 局 · 最高 ${bestScore} 分`;
  }
  if (gamesPlayed > 0) {
    return `已完赛 ${gamesPlayed} 局 · 最高 ${bestScore} 分`;
  }
  return null;
}

function summarizeInchOfShade(storage: StorageReader): string | null {
  const meta = safeParseJson<{ records?: unknown }>(storage.getItem(INCH_OF_SHADE_META_KEY));
  if (!meta || !meta.records || typeof meta.records !== 'object') return null;
  let solved = 0;
  let seals = 0;
  for (const rec of Object.values(meta.records as Record<string, unknown>)) {
    if (!rec || typeof rec !== 'object') continue;
    const r = rec as { solved?: unknown; seal?: unknown };
    if (r.solved === true) {
      solved++;
      if (r.seal === true) seals++;
    }
  }
  if (solved === 0) return null;
  const capped = Math.min(solved, INCH_OF_SHADE_LEVEL_COUNT);
  return seals > 0
    ? `已叼到 ${capped} / ${INCH_OF_SHADE_LEVEL_COUNT} 条鱼干 · 「妙」印 ${seals}`
    : `已叼到 ${capped} / ${INCH_OF_SHADE_LEVEL_COUNT} 条鱼干`;
}

function summarizeMoonMirror(storage: StorageReader): string | null {
  const validLevelIds = new Set([
    'first-light',
    'twin-dew',
    'far-near',
    'two-rivers',
    'moving-stars',
    'color-chorus',
    'echo-court',
    'three-colors',
    'full-moon',
  ]);
  const save = safeParseJson<{
    records?: Record<string, {
      bestMoves?: unknown;
      stars?: unknown;
      completed?: Record<string, unknown>;
    }>;
  }>(storage.getItem('43gg.moon_mirror.progress.v1'));
  if (!save?.records || typeof save.records !== 'object') return null;
  const completed = Object.entries(save.records).filter(
    ([levelId, record]) =>
      validLevelIds.has(levelId) &&
      record &&
      typeof record.bestMoves === 'number' &&
      Number.isFinite(record.bestMoves) &&
      record.bestMoves > 0 &&
      typeof record.stars === 'number' &&
      Number.isFinite(record.stars) &&
      ['casual', 'standard', 'master'].some((tier) => record.completed?.[tier] === true),
  ).length;
  return completed > 0 ? `已唤醒 ${completed} / 9 座夜庭` : null;
}

function summarizeMistlight(storage: StorageReader): string | null {
  const save = safeParseJson<{ version?: unknown; records?: unknown }>(
    storage.getItem('43gg.mistlight_voyage.progress.v1'),
  );
  if (save?.version !== 1 || !save.records || typeof save.records !== 'object' || Array.isArray(save.records)) return null;
  const records = Object.values(save.records).filter(
    (record): record is { stars: number } => record && Number.isInteger(record.stars) && record.stars >= 1 && record.stars <= 3,
  );
  if (!records.length) return null;
  return `已通航 ${records.length} 片海域 · 收集 ${records.reduce((sum, record) => sum + record.stars, 0)} 枚星`;
}

function summarizeEmberForge(storage: StorageReader): string | null {
  const active = safeParseJson<{
    phase?: unknown;
    stageIndex?: unknown;
    score?: unknown;
  }>(storage.getItem('43gg.ember_forge.run.v1'));
  if (
    active &&
    active.phase !== 'defeat' &&
    active.phase !== 'victory' &&
    typeof active.stageIndex === 'number' &&
    Number.isFinite(active.stageIndex) &&
    active.stageIndex >= 0
  ) {
    const score = typeof active.score === 'number' ? Math.floor(active.score) : 0;
    return `第 ${Math.floor(active.stageIndex) + 1} 阵锻打中 · ${score} 分`;
  }

  const meta = safeParseJson<{
    runsPlayed?: unknown;
    victories?: unknown;
    bestScore?: unknown;
    highestStageReached?: unknown;
  }>(storage.getItem('43gg.ember_forge.meta.v1'));
  if (!meta) return null;
  const victories = typeof meta.victories === 'number' ? Math.floor(meta.victories) : 0;
  const bestScore = typeof meta.bestScore === 'number' ? Math.floor(meta.bestScore) : 0;
  const runsPlayed = typeof meta.runsPlayed === 'number' ? Math.floor(meta.runsPlayed) : 0;
  const highest = typeof meta.highestStageReached === 'number' ? Math.floor(meta.highestStageReached) : 1;

  if (victories > 0) {
    return `已通关 ${victories} 次 · 最高 ${bestScore} 分`;
  }
  if (runsPlayed > 0 || bestScore > 0 || highest > 1) {
    return `最高第 ${Math.max(1, highest)} 阵 · 最高 ${bestScore} 分`;
  }
  return null;
}

function summarizeSymphonyRaid(storage: StorageReader): string | null {
  const meta = safeParseJson<{
    highestUnlockedEncounter?: unknown;
    runsPlayed?: unknown;
    victories?: unknown;
    bestScore?: unknown;
    bestEncore?: unknown;
  }>(storage.getItem('43gg.symphony_raid.meta.v1'));
  if (!meta) return null;

  const victories = typeof meta.victories === 'number' ? Math.floor(meta.victories) : 0;
  const bestScore = typeof meta.bestScore === 'number' ? Math.floor(meta.bestScore) : 0;
  const runsPlayed = typeof meta.runsPlayed === 'number' ? Math.floor(meta.runsPlayed) : 0;
  const bestEncore = typeof meta.bestEncore === 'number' ? Math.floor(meta.bestEncore) : 0;
  const unlocked =
    typeof meta.highestUnlockedEncounter === 'number'
      ? Math.max(0, Math.floor(meta.highestUnlockedEncounter))
      : 0;

  if (victories > 0) {
    return bestEncore > 0
      ? `已讨伐通关 ${victories} 次 · 终曲返场 +${bestEncore}`
      : `已讨伐通关 ${victories} 次 · 最高 ${bestScore} 分`;
  }
  if (runsPlayed > 0 || bestScore > 0 || unlocked > 0) {
    return `解锁至第 ${unlocked + 1} 乐章 · 最高 ${bestScore} 分`;
  }
  return null;
}

function summarizeCometFlail(storage: StorageReader): string | null {
  const meta = safeParseJson<{ runs?: unknown; victories?: unknown; bestScore?: unknown; furthest?: unknown }>(
    storage.getItem('43gg.comet_flail.meta.v1'),
  );
  if (!meta) return null;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  const victories = num(meta.victories);
  if (victories > 0) return `追回明月 ${victories} 次 · 最高 ${num(meta.bestScore)} 分`;
  const furthest = num(meta.furthest);
  if (furthest > 0) return `最远抵达第 ${furthest} 阵 · 最高 ${num(meta.bestScore)} 分`;
  return null;
}

function summarizeJiJiFeng(storage: StorageReader): string | null {
  const meta = safeParseJson<{ runs?: unknown; victories?: unknown; bestScore?: unknown; furthest?: unknown }>(
    storage.getItem('43gg.ji_ji_feng.meta.v1'),
  );
  if (!meta) return null;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  const victories = num(meta.victories);
  if (victories > 0) return `已唱完三折 ${victories} 次 · 最高 ${num(meta.bestScore)} 分`;
  const furthest = num(meta.furthest);
  if (furthest > 0) return `最远唱到第 ${furthest} 折 · 最高 ${num(meta.bestScore)} 分`;
  return null;
}

function summarizeDingDongTower(storage: StorageReader): string | null {
  const run = safeParseJson<{ day?: unknown; tips?: unknown }>(
    storage.getItem('43gg.ding_dong_tower.run.v1'),
  );
  if (run && typeof run.day === 'number' && run.day >= 1) {
    const tips = typeof run.tips === 'number' ? Math.floor(run.tips) : 0;
    return `第 ${Math.floor(run.day)} 天营业中 · 小费 ${tips}`;
  }

  const meta = safeParseJson<{
    runs?: unknown;
    victories?: unknown;
    bestTips?: unknown;
    bestDay?: unknown;
  }>(storage.getItem('43gg.ding_dong_tower.meta.v1'));
  if (!meta) return null;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  const victories = num(meta.victories);
  if (victories > 0) return `已撑过整周 ${victories} 次 · 最高小费 ${num(meta.bestTips)}`;
  const bestDay = num(meta.bestDay);
  if (bestDay > 0) return `最远营业到第 ${bestDay} 天 · 最高小费 ${num(meta.bestTips)}`;
  return null;
}

function summarizeCoreVac(storage: StorageReader): string | null {
  const saved = safeParseJson<{ run?: { floor?: unknown } | null; shop?: unknown }>(
    storage.getItem('43gg.core_vac.run.v1'),
  );
  const floor = saved?.run?.floor;
  if (typeof floor === 'number' && Number.isInteger(floor) && floor >= 0) {
    return saved?.shop ? `第 ${floor} 层清完 · 停在售货机前` : `第 ${floor + 1} 层清扫中`;
  }

  const meta = safeParseJson<{ wins?: unknown; bestFloor?: unknown; discoveries?: unknown }>(
    storage.getItem('43gg.core_vac.meta.v1'),
  );
  if (!meta) return null;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  const found = Array.isArray(meta.discoveries) ? meta.discoveries.length : 0;
  if (num(meta.wins) > 0) return `已通关 ${num(meta.wins)} 次 · 图鉴 ${found} 项`;
  if (num(meta.bestFloor) > 0) return `最深到第 ${num(meta.bestFloor)} 层 · 图鉴 ${found} 项`;
  return null;
}

function summarizeBobaSoda(storage: StorageReader): string | null {
  const save = safeParseJson<{ medals?: unknown }>(storage.getItem('43gg.boba_soda.shop.v1'));
  if (!Array.isArray(save?.medals) || save.medals.length !== 12) return null;
  const earned = save.medals.filter(n => n === 1 || n === 2 || n === 3);
  return earned.length ? `已完成 ${earned.length} 单 · ${earned.reduce((a, b) => a + b, 0)} 星` : null;
}

function summarizeJianFeng(storage: StorageReader): string | null {
  const meta = safeParseJson<{
    bestScore?: unknown;
    victories?: unknown;
    bestEndlessWave?: unknown;
  }>(storage.getItem('43gg.jian_feng.meta.v1'));
  if (!meta) return null;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  const victories = num(meta.victories);
  const bestScore = num(meta.bestScore);
  const bestWave = num(meta.bestEndlessWave);
  if (victories > 0) return `已胜 ${victories} 次 · 最高 ${bestScore} 分`;
  if (bestWave > 0) return `无尽风第 ${bestWave} 阵 · 最高 ${bestScore} 分`;
  if (bestScore > 0) return `最高 ${bestScore} 分 · 尚未收风`;
  return null;
}

function summarizeSnowRush(storage: StorageReader): string | null {
  const save = safeParseJson<{ records?: unknown }>(storage.getItem('43gg.snow_rush.records.v1'));
  if (!Array.isArray(save?.records) || save.records.length !== 3) return null;
  const completed = save.records.filter(r => Number.isInteger(r?.best) && r.best >= 120 && r.best <= 24000);
  return completed.length ? `已滑完 ${completed.length} / 3 条雪道` : null;
}

function summarizeTidekeep(storage: StorageReader): string | null {
  const save = safeParseJson<{ v?: unknown; days?: unknown }>(storage.getItem('43gg.tidekeep.progress.v1'));
  if (!save || save.v !== 1 || !save.days || typeof save.days !== 'object') return null;
  let done = 0;
  let stars = 0;
  for (const id of ['d1', 'd2', 'd3', 'd4', 'd5']) {
    const r = (save.days as Record<string, { done?: unknown; stars?: unknown } | undefined>)[id];
    if (!r || typeof r !== 'object') continue;
    if (r.done === true) done++;
    if (typeof r.stars === 'number' && Number.isFinite(r.stars)) stars += Math.max(0, Math.min(3, Math.floor(r.stars)));
  }
  return done > 0 ? `守住 ${done} / 5 天 · ${stars} 星` : null;
}

export function readHubSnapshot(
  validAppIds: ReadonlyArray<string>,
  storage: StorageReader | null = getBrowserStorage(),
): HubProgressSnapshot {
  if (!storage) {
    return { lastPlayedAppId: null, progressByAppId: {} };
  }

  const validSet = new Set(validAppIds);
  const lastRaw = safeParseJson<{ appId?: unknown }>(
    storage.getItem(HUB_LAST_PLAYED_KEY),
  );
  const rawId = lastRaw && typeof lastRaw.appId === 'string' ? lastRaw.appId : null;
  const candidateId = rawId ? APP_ID_ALIASES[rawId] ?? rawId : null;
  const lastPlayedAppId =
    candidateId && validSet.has(candidateId) ? candidateId : null;

  const progressByAppId: Record<string, string> = {};

  const summaries: Array<[string, string | null]> = [
    ['moon-mirror', summarizeMoonMirror(storage)],
    ['mistlight-voyage', summarizeMistlight(storage)],
    ['xuanji-breach', summarizeXuanji(storage)],
    ['ink-blade', summarizeInkBlade(storage)],
    ['astral-orrery', summarizeAstralOrrery(storage)],
    ['lucky-landlord', summarizeLuckyLandlord(storage)],
    ['chrono-stage', summarizeChronoStage(storage)],
    ['meridian-rails', summarizeMeridianRails(storage)],
    ['fangcun-realms', summarizeFangcunRealms(storage)],
    ['inch-of-shade', summarizeInchOfShade(storage)],
    ['ember-forge', summarizeEmberForge(storage)],
    ['symphony-raid', summarizeSymphonyRaid(storage)],
    ['comet-flail', summarizeCometFlail(storage)],
    ['ji-ji-feng', summarizeJiJiFeng(storage)],
    ['ding-dong-tower', summarizeDingDongTower(storage)],
    ['core-vac', summarizeCoreVac(storage)],
    ['boba-soda', summarizeBobaSoda(storage)],
    ['snow-rush', summarizeSnowRush(storage)],
    ['jian-feng', summarizeJianFeng(storage)],
    ['tidekeep', summarizeTidekeep(storage)],
  ];

  for (const { id, readProgress } of APP_REGISTRY) {
    if (!validSet.has(id) || !readProgress) continue;
    try {
      const text = readProgress(storage);
      if (typeof text === 'string' && text.trim()) summaries.push([id, text]);
    } catch {
      // 单个游戏的损坏存档不影响其他卡片。
    }
  }

  for (const [id, text] of summaries) {
    if (text && validSet.has(id)) {
      progressByAppId[id] = text;
    }
  }

  return {
    lastPlayedAppId,
    progressByAppId,
  };
}
