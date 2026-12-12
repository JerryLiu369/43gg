import { create, DAILY, levels, play, stars, status, type Board } from './engine.ts'

export const KEY = '43gg.boba_soda.shop.v1'
export interface Shop {
  level: number
  day: number
  moves: number[][]
  board: Board
  medals: number[]
  best: number
  muted: boolean
}

export function today(now: Date) {
  return now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate()
}

export function start(shop: Shop, level: number, day: number): Shop {
  return { ...shop, level, day, board: create(level, day), moves: [], best: day === shop.day ? shop.best : 0 }
}

export function record(shop: Shop, board: Board, path: number[]): Shop {
  const medals = [...shop.medals]
  if (status(board) === 'win') medals[shop.level] = Math.max(medals[shop.level], stars(board))
  const best = status(board) === 'daily' ? Math.max(shop.best, board.score) : shop.best
  return { ...shop, board, moves: [...shop.moves, path], medals, best }
}

// 只保存玩家操作，读取时重新演算，避免损坏的棋盘进入视图。
export function load(day: number): Shop {
  const fresh = { level: 0, day, moves: [], board: create(0), medals: levels.map(() => 0), best: 0, muted: false }
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (!data) return fresh
    const medals = fresh.medals.map((_, i) => [1, 2, 3].includes(data.medals?.[i]) ? data.medals[i] : 0)
    const level = Number.isInteger(data.level) && data.level >= 0 && data.level <= DAILY ? data.level : 0
    const best = data.day === day && Number.isSafeInteger(data.best) && data.best > 0 ? data.best : 0
    const initial = start({ ...fresh, best, medals, muted: data.muted === true }, level, day)
    if ((level === DAILY && day !== data.day) || !Array.isArray(data.moves) || data.moves.length > 16) return initial
    let shop = initial
    for (const path of data.moves) {
      const result = Array.isArray(path) && play(shop.board, path)
      if (!result) return initial
      shop = record(shop, result.board, path)
    }
    return shop
  } catch { return fresh }
}

export function save({ board, ...data }: Shop) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
    return true
  } catch { return false }
}
