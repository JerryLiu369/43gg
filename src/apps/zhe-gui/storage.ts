import type { State, NodeId } from './engine.ts';

const KEY = '43gg.zhe_gui.save.v2';
const phases = ['朔', '眉月', '上弦', '盈凸', '十四', '望'];
// v2 存档边界单独列出，避免大厅为读取进度加载规则模块。
const limits: Record<NodeId, number> = {
  edge: 24,
  wide: 10,
  swift: 10,
  crit: 8,
  critx: 6,
  chain: 8,
  rich: 24,
  combo: 6,
  silver: 6,
  night: 8,
  regrow: 8,
  moon: 5,
  limb: 8,
  red: 6,
  boom: 5,
  rabbit: 4,
  pestle: 6,
  store: 5,
};
const amount = (n: number) => Number.isFinite(n) && n >= 0;
const integer = (n: number) => Number.isSafeInteger(n) && n >= 0;
function valid(s: State): boolean {
  if (
    s?.version !== 2 ||
    !integer(s.phase) ||
    s.phase >= phases.length ||
    typeof s.finished !== 'boolean' ||
    (s.finished && s.phase !== 5) ||
    !integer(s.rounds) ||
    ![s.petals, s.lifetime, s.last, s.best].every(amount) ||
    s.best > 1 ||
    s.petals > s.lifetime ||
    s.last > s.lifetime ||
    !s.lv ||
    typeof s.lv !== 'object' ||
    Array.isArray(s.lv)
  )
    return false;
  return Object.entries(s.lv).every(
    ([id, n]) => Object.hasOwn(limits, id) && integer(n) && n <= limits[id as NodeId],
  );
}

function read(storage: Pick<Storage, 'getItem'>): { state: State; now: number } | null {
  try {
    const value = JSON.parse(storage.getItem(KEY) ?? 'null');
    return value && amount(value.now) && valid(value.state) ? value : null;
  } catch {
    return null;
  }
}

export function readProgress(storage: Pick<Storage, 'getItem'>): string | null {
  const data = read(storage);
  if (!data) return null;
  const s = data.state;
  return (s.finished ? '望月已折' : '月相 · ' + phases[s.phase]) + ' · ' + s.rounds + ' 轮';
}

export function load(storage: Storage): { state: State; awaySeconds: number } | null {
  const data = read(storage);
  return data && { state: data.state, awaySeconds: Math.max(0, (Date.now() - data.now) / 1000) };
}

export function save(storage: Storage, state: State, now = Date.now()): void {
  try {
    storage.setItem(KEY, JSON.stringify({ state, now }));
  } catch {
    /* 存储被禁用或已满时仍可继续本局。 */
  }
}

export function clear(storage: Storage): void {
  try {
    storage.removeItem(KEY);
  } catch {
    /* 浏览器可能禁用存储。 */
  }
}
