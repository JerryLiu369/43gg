import test from 'node:test'
import assert from 'node:assert/strict'
import { CAP, DAILY, ICE, MAX_PRESSURE, create, extend, hint, levels, play, preview, stars, status } from './engine.ts'
import { load, record, save, start } from './storage.ts'

test('斜连、原路撤回、无效连线与闭环', () => {
  const b = create(0)
  const line = [16, 17, 23, 22]
  assert.deepEqual(extend(b.cells, line, 23), line.slice(0, -1))
  assert.deepEqual(extend(b.cells, line, 16), [...line, 16])
  for (const invalid of [[16, 17], [16, 17, 16], [16, 17, 24], [16, 17, 42], [...line, 16, 22]]) {
    assert.equal(play(b, invalid), null)
  }
  const result = play(b, [...line, 16])!
  assert.equal(result.removed.length, b.cells.filter(c => c === 0).length)
  assert.equal(result.board.goals[0], 0)
  assert.equal(result.board.pressure, 4)
  assert.equal(b.goals[0], 12)
  assert.equal(b.turns, 10)
})

test('喷泉由终点决定，交叉格和原连线不会重复计分', () => {
  const b = { ...create(0), pressure: MAX_PRESSURE, ice: [16, 21, 48], goals: { [ICE]: 3 } }
  const line = [16, 17, 23]
  const { hits } = preview(b, line)
  assert.equal(hits.size, 14)
  assert.ok(hits.has(21) && hits.has(44) && !hits.has(48))
  assert.equal(preview(b, [...line].reverse()).hits.has(21), false)
  const { board } = play(b, line)!
  assert.equal(board.score, 140)
  assert.equal(board.pressure, 3)
  assert.deepEqual(board.ice, [48])
  assert.equal(board.goals[ICE], 1)
})

test('瓶盖只能上浮，摇匀不消耗步数且不能重复', () => {
  const b = create(4)
  assert.deepEqual(extend(b.cells, [], 30), [])
  const shaken = play(b, [])!.board
  assert.equal(shaken.cells[30], CAP)
  assert.equal(shaken.turns, b.turns)
  assert.equal(play(shaken, []), null)
  b.pressure = MAX_PRESSURE
  b.cells[0] = b.cells[1] = b.cells[2] = 1
  const result = play(b, [0, 1, 2])!
  assert.deepEqual(result.rescued, [30])
  assert.equal(result.board.cells[25], CAP)
  assert.equal(result.board.goals[CAP], 1)
})

test('每日盘同日一致，不同日换盘，始终有路可连', () => {
  const run = (day: number) => {
    let b = create(DAILY, day)
    for (let turn = 0; turn < 15; ++turn) {
      const line = hint(b)
      assert.equal(line.length, 3)
      b = play(b, line)!.board
    }
    assert.equal(status(b), 'daily')
    assert.equal(play(b, hint(b)), null)
    return b
  }
  assert.deepEqual(run(20261212), run(20261212))
  assert.notDeepEqual(run(20261212), run(20261213))
})

test('步数耗尽时优先结算成功，未完成则禁止继续操作', () => {
  const b = { ...create(0), turns: 1 }
  assert.equal(status(play(b, [16, 17, 23])!.board), 'loss')
  b.goals = { 0: 3 }
  assert.equal(status(play(b, [16, 17, 23])!.board), 'win')
})

test('回放存档恢复进度，非法路径、损坏数据、跨日和存储不可用均安全降级', () => {
  let raw = ''
  const day = 20261212
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => raw, setItem: (_: string, value: string) => {raw = value},
  } })
  try {
    const fresh = load(day)
    const line = [16, 17, 23]
    const next = record(fresh, play(fresh.board, line)!.board, line)
    assert.ok(save(next))
    assert.deepEqual(load(day), next)
    raw = '{"moves":[[99,88,77]]}'
    assert.deepEqual(load(day), fresh)
    raw = '{'
    assert.deepEqual(load(day), fresh)
    const daily = start(next, DAILY, day)
    save({ ...daily, best: 150 })
    assert.equal(load(day+1).best, 0)
    Object.defineProperty(globalThis, 'localStorage', { get() { throw Error() } })
    assert.deepEqual(load(day), fresh)
    assert.equal(save(next), false)
  } finally {
    if (old) Object.defineProperty(globalThis, 'localStorage', old)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})

test('逐关回放验证全部订单都能在剩余四步以上拿到三星', () => {
  const solutions = [
    [[16,17,23,22,16],[28,29,37,36,28]],
    [[32,33,41,40,32],[3,10,16,22,21],[29,35,36],[0,7,14,22,30,38],[28,35,43,37,38,46],[4,11,18,24,32,38]],
    [[12,18,19,20,12],[10,16,17,18,10]],
    [[1,2,8,7,1],[10,11,12,18,10],[13,19,18,26,20,13],[25,33,39,38,44],[2,3,4,10,2],[45,39,47,48],[15,7,0,1,8,15]],
    [[38,39,40,46,38],[3,4,5,11,3],[11,12,13,19,11],[15,7,0,1,8,15]],
    [[10,11,12,18,10],[5,12,18,24,30,22],[28,21,15,8],[4,11,12,18,24,23],[2,9,17,25,19,20],[28,29,30,37,45],[35,36,37,44]],
    [[2,3,4,10,2],[27,33,41,34,27],[35,36,42,43,35],[24,16,10,11,17,24]],
    [[8,14,15,16,8],[7,14,21,15,7],[1,2,9,15,7,1],[31,24,16,17,25,31],[3,11,12,19,18,24],[9,15,22,16,8,0],[33,25,31,37]],
    [[19,25,32,33,27,19],[5,6,12,13,5],[6,12,11],[6,5,11,3,9],[24,25,31,32,24],[4,5,6],[16,8,2,3,10,16],[10,16,23,30]],
    [[1,2,8,7,1],[17,23,31,24,17],[12,19,27,20,12],[3,4,5,6,13,19],[1,2,9,15,7,1],[11,18,25,17,23,30],[3,9,16,17]],
    [[17,24,31,25,17],[18,25,32,26,18],[3,9,17,23],[1,9,3,11,18,26],[24,25,31,30,24],[21,15,23,24,18,12],[1,2,9,15,7,1],[17,9,2,10,11,17]],
    [[33,32,31,37,43],[23,30,31,39],[38,45,46],[25,17,23,16,8,14],[9,16,24,17,9],[13,12,4],[5,12,20,13,5],[8,14,22,16,8],[31,24,17,18,25,31]],
  ]
  assert.equal(solutions.length, levels.length)
  solutions.forEach((paths, i) => {
    let b = create(i)
    for (const line of paths) {
      const result = play(b, line)
      assert.ok(result, levels[i].name)
      b = result.board
    }
    assert.equal(stars(b), 3, levels[i].name)
  })
})
