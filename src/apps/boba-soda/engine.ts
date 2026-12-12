export const SIZE = 7
export const COUNT = SIZE ** 2
export const MAX_PRESSURE = 10
export const CAP = 5
export const ICE = 6
export const names = ['莓莓', '海盐', '柠檬', '青提', '葡萄', '瓶盖', '冰块']
export type Goals = Record<number, number>
interface Recipe {
  name: string
  turns: number
  order: Goals
  colors: number
  ice: number[]
  caps: number[]
}
function recipe(name: string, turns: number, order: Goals, colors = 4, ice: number[] = [], caps: number[] = []): Recipe {
  return { name, turns, order, colors, ice, caps }
}
const corners = [0, 6, 42, 48]
const diamond = [3, 9, 11, 15, 19, 21, 27, 29, 33, 37, 39, 45]
export const levels = [
  recipe('海风初夏', 10, { 0: 12, 1: 12 }),
  recipe('柠檬漩涡', 10, { 2: 24, 3: 15 }),
  recipe('碎冰青提', 10, { 3: 18 }, 4, [16, 18, 24, 30, 32]),
  recipe('冰山派对', 11, { 1: 22, 2: 12 }, 4, [...corners, 17, 23, 25, 31]),
  recipe('漂流瓶', 10, { 0: 16 }, 4, [], [30, 32]),
  recipe('涨潮时间', 11, { 2: 22 }, 4, [8, 12, 22, 26], [36, 40]),
  recipe('葡萄星球', 11, { 4: 20, 1: 14, 0: 12 }, 5),
  recipe('极地冰沙', 12, { 4: 18 }, 5, diamond),
  recipe('彩虹航线', 12, { 0: 18, 3: 18 }, 5, [], [35, 31, 41]),
  recipe('双倍加冰', 12, { 2: 18, 4: 18 }, 5, [...corners, 8, 12, 16, 18, 30, 32, 36, 40]),
  recipe('深海打捞', 13, { 1: 22 }, 5, [1, 3, 5, 22, 24, 26], [43, 45, 47]),
  recipe('夏日限定', 14, { 4: 22, 0: 20 }, 5, diamond, [42, 48]),
]
export const DAILY = levels.length
export type Board = {
  cells: number[]
  ice: number[]
  goals: Goals
  turns: number
  score: number
  seed: number
  pressure: number
  shakes: number
  colors: number
}

export const row = (i: number) => Math.floor(i / SIZE)
export const col = (i: number) => i % SIZE
export const adjacent = (a: number, b: number) =>
  a !== b && Math.abs(row(a) - row(b)) <= 1 && Math.abs(col(a) - col(b)) <= 1
const neighbors = Array.from({ length: COUNT }, (_, i) =>
  Array.from({ length: COUNT }, (_, j) => j).filter(j => adjacent(i, j)))

function draw(b: Board, max: number) {
  b.seed = (Math.imul(1664525, b.seed) + 1013904223) >>> 0
  return Math.floor(b.seed * max / 4294967296)
}

export function create(level: number, day = 0): Board {
  const r = levels[level] ?? recipe('每日特调', 15, {}, 5)
  const goals = { ...r.order }
  if (r.caps.length) goals[CAP] = r.caps.length
  if (r.ice.length) goals[ICE] = r.ice.length
  const b: Board = {
    cells: [], ice: [...r.ice], goals, turns: r.turns, colors: r.colors,
    score: 0, seed: level === DAILY ? day : 99871 + level * 947, pressure: 0, shakes: 1,
  }
  b.cells = Array.from({ length: COUNT }, (_, i) => r.caps.includes(i) ? CAP : draw(b, b.colors))
  if (!level) {
    b.cells = [
      2,1,3,0,0,2,1,
      0,3,2,1,3,1,1,
      1,2,0,0,1,3,2,
      3,0,0,2,2,1,0,
      2,3,1,1,3,0,3,
      1,1,2,3,0,2,2,
      3,0,3,2,1,1,0,
    ]
  }
  ensureMove(b)
  return b
}

export const isLoop = (path: number[]) => path.length >= 5 && path[0] === path.at(-1)
export function extend(cells: number[], path: number[], i: number): number[] {
  if (!Number.isInteger(i) || i < 0 || i >= COUNT || cells[i] === CAP) return path
  if (!path.length) return [i]
  if (path.at(-2) === i) return path.slice(0, -1)
  if (isLoop(path) || cells[path[0]] !== cells[i] || !adjacent(path.at(-1)!, i)) return path
  if (path.includes(i) && (i !== path[0] || path.length < 4)) return path
  return [...path, i]
}

export function hint(b: Board): number[] {
  // 任意三连都有一个与另外两颗相邻的中点。
  for (let i = 0; i < COUNT; i++) {
    if (b.cells[i] === CAP) continue
    const same = neighbors[i].filter(j => b.cells[i] === b.cells[j])
    if (same.length >= 2) return [same[0], i, same[1]]
  }
  return []
}

function ensureMove(b: Board) {
  if (hint(b).length) return false
  // 每列至多一个瓶盖，至少有一行没有瓶盖。
  const i = b.cells.findIndex((_, j) => !col(j) && !b.cells.slice(j, j + SIZE).includes(CAP))
  b.cells[i + 1] = b.cells[i + 2] = b.cells[i]
  return true
}

export function preview(b: Board, path: number[]) {
  const hits = new Set(path)
  const end = path.at(-1)!
  const loop = isLoop(path)
  const fountain = b.pressure === MAX_PRESSURE && path.length >= 3
  if (loop || fountain) b.cells.forEach((color, i) => {
    if (color === CAP) return
    if ((loop && color === b.cells[end]) || (fountain && (col(i) === col(end) || row(i) === row(end)))) hits.add(i)
  })
  return { hits, loop, fountain }
}

export function status(b: Board) {
  const daily = !Object.keys(b.goals).length
  if (!daily && Object.values(b.goals).every(n => !n)) return 'win'
  return b.turns ? 'playing' : daily ? 'daily' : 'loss'
}
export function stars(b: Board) {
  return status(b) === 'win' ? 1 + Number(b.turns >= 2) + Number(b.turns >= 4) : 0
}

export type Result = {
  board: Board
  removed: number[]
  // 每格的新气泡来自哪一格，盘外从第七行开始编号。
  from: number[]
  rescued: number[]
  reset: boolean
}
export function play(prev: Board, path: number[]): Result | null {
  if (status(prev) !== 'playing') return null
  const b = { ...prev, cells: [...prev.cells], goals: { ...prev.goals } }
  const from = b.cells.map((_, i) => i)
  const rescued: number[] = []
  if (!path.length) {
    if (!prev.shakes) return null
    b.shakes--
    const pool = from.filter(i => b.cells[i] !== CAP)
    for (let k = pool.length - 1; k > 0; --k) {
      const i = pool[k], j = pool[draw(b, k + 1)]
      ;[from[i], from[j]] = [from[j], from[i]]
    }
    b.cells = from.map(i => prev.cells[i])
    return { board: b, removed: [], from, rescued, reset: ensureMove(b) }
  }
  if (path.length < 3 || path.length > COUNT + 1) return null
  let checked: number[] = []
  for (const i of path) {
    const next = extend(b.cells, checked, i)
    if (next.length !== checked.length + 1) return null
    checked = next
  }
  const { hits, loop, fountain } = preview(prev, path)
  const collect = (color: number) => { if (b.goals[color]) b.goals[color]-- }
  for (const i of hits) collect(prev.cells[i])
  b.ice = prev.ice.filter(i => !hits.has(i))
  if (prev.goals[ICE]) b.goals[ICE] = b.ice.length
  for (let x = 0; x < SIZE; x++) {
    let dest = x
    for (let i = x; i < COUNT; i += SIZE) {
      if (hits.has(i)) continue
      if (prev.cells[i] === CAP && dest === x) {
        collect(CAP)
        rescued.push(i)
        continue
      }
      b.cells[dest] = prev.cells[i]
      from[dest] = i
      dest += SIZE
    }
    for (let i = COUNT + x; dest < COUNT; dest += SIZE, i += SIZE) {
      b.cells[dest] = draw(b, b.colors)
      from[dest] = i
    }
  }
  b.turns--
  const length = path.length - Number(loop)
  b.pressure = Math.min(MAX_PRESSURE, (fountain ? 0 : b.pressure) + length)
  b.score += hits.size * 10 + length * (length - 3) * 5 + (loop ? 100 : 0) + rescued.length * 100
  return { board: b, removed: [...hits], from, rescued, reset: ensureMove(b) }
}
