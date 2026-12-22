export const SAVE_KEY = '43gg.jie_guang.save.v1';
export const GHOST_KEY = '43gg.jie_guang.ghosts.v1';

export type Save = {
  /** 已经走到第几关（ROOMS 的序号） */
  reached: number;
  best: Record<string, number>;
  stars: Record<string, true>;
  falls: number;
  /** 夜场爬到的最高处，单位尺 */
  night: number;
  finished: boolean;
  muted: boolean;
  calm: boolean;
};

export const emptySave = (): Save => ({ reached: 0, best: {}, stars: {}, falls: 0, night: 0, finished: false, muted: false, calm: false });

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

export function decodeSave(text: string | null): Save {
  const save = emptySave();
  if (!text) return save;
  try {
    const raw = JSON.parse(text);
    if (!raw || typeof raw !== 'object') return save;
    save.reached = Math.floor(count(raw.reached));
    save.falls = Math.floor(count(raw.falls));
    save.night = Math.floor(count(raw.night));
    save.finished = raw.finished === true;
    save.muted = raw.muted === true;
    save.calm = raw.calm === true;
    if (raw.best && typeof raw.best === 'object') for (const [id, v] of Object.entries(raw.best)) if (count(v)) save.best[id] = count(v);
    if (raw.stars && typeof raw.stars === 'object') for (const [id, v] of Object.entries(raw.stars)) if (v === true) save.stars[id] = true;
  } catch {
    return emptySave();
  }
  return save;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const browserStore = (): Store | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export function loadSave(store = browserStore()) {
  try {
    return decodeSave(store?.getItem(SAVE_KEY) ?? null);
  } catch {
    return emptySave();
  }
}

export function writeSave(save: Save, store = browserStore()) {
  try {
    store?.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // 无痕模式或空间不足时只是不保存
  }
}

/** 最快一次的脚印，每 0.05 秒一个点，重玩时作影子陪跑 */
export type Ghosts = Record<string, number[]>;

export function loadGhosts(store = browserStore()): Ghosts {
  try {
    const raw = JSON.parse(store?.getItem(GHOST_KEY) ?? '{}');
    const out: Ghosts = {};
    for (const [id, path] of Object.entries(raw ?? {})) {
      if (Array.isArray(path) && path.length % 2 === 0 && path.every(n => Number.isFinite(n))) out[id] = path;
    }
    return out;
  } catch {
    return {};
  }
}

export function writeGhosts(ghosts: Ghosts, store = browserStore()) {
  try {
    store?.setItem(GHOST_KEY, JSON.stringify(ghosts));
  } catch {
    // 影子丢了不影响进度
  }
}
