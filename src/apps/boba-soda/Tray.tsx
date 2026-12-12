import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { CAP, COUNT, ICE, SIZE, col, extend, hint, names, preview, row, type Board, type Result } from './engine.ts'
import { Candy } from './Art.tsx'

interface Props {
  board: Board
  path: number[]
  update: (path: number[]) => void
  commit: (path: number[]) => void
  motion: Result | null
  blocked: boolean
}

type Point = { x: number, y: number }
const center = (i: number) => (col(i)+.5)*100 + ',' + (row(i)+.5)*100
const colors = ['#ff396b', '#1593ff', '#ffb926', '#53bc2d', '#bf60ff']

// 采样快速划过的线段，避免低频触摸事件漏掉中间的泡泡。
function trace(cells: number[], path: number[], a: Point, b: Point) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x-a.x, b.y-a.y) * 5))
  for (let k = 1; k <= n; k++) {
    const x = a.x+(b.x-a.x)*k/n, y = a.y+(b.y-a.y)*k/n
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) continue
    if (Math.hypot(x%1-.5, y%1-.5) > .44) continue
    path = extend(cells, path, Math.floor(y)*SIZE+Math.floor(x))
  }
  return path
}

export function Tray({ board, path, update, commit, blocked, motion }: Props) {
  const drag = useRef<{id: number, at: Point, route: number[]} | null>(null)
  const [cursor, setCursor] = useState<number | null>(null)
  const [guide, setGuide] = useState<number[]>([])
  const idle = !blocked && !path.length
  useEffect(() => {
    if (blocked) drag.current = null
    setGuide([])
    if (!idle) return
    const timer = setTimeout(() => setGuide(hint(board)), board.score ? 12000 : 3600)
    return () => clearTimeout(timer)
  }, [board, idle, blocked])

  function point(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    return { x: (e.clientX - rect.left) * SIZE / rect.width, y: (e.clientY - rect.top) * SIZE / rect.height }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId || blocked) return
    const at = point(e)
    const route = trace(board.cells, d.route, d.at, at)
    if (route !== d.route) update(route)
    d.at = at
    d.route = route
  }

  const { hits, fountain, loop } = preview(board, path)
  const ink = colors[board.cells[path[0]]]
  const line = path.map(center).join(' ')
  return <div className="bs-well">
    <div className="bs-tray" role="application" tabIndex={0} aria-label="汽水盘，方向键移动，空格选取，回车收取，Esc 取消"
      onKeyDown={e => {
        if (blocked || drag.current) return
        const i = cursor ?? 0
        const moves: Record<string, number> = { ArrowUp: -SIZE, ArrowDown: SIZE, ArrowLeft: -1, ArrowRight: 1 }
        if (e.key in moves) {
          const to = i + moves[e.key]
          if (to >= 0 && to < COUNT && Math.abs(col(i)-col(to)) <= 1) setCursor(to)
        } else if (e.key === ' ') update(extend(board.cells, path, i))
        else if (e.key === 'Enter' && path.length) commit(path)
        else if (e.key === 'Escape') update([])
        else return
        e.preventDefault()
      }}
      onFocus={() => setCursor(0)}
      onBlur={() => {setCursor(null); if (!drag.current) update([])}}
      onPointerDown={e => {
        if (blocked || drag.current || e.button !== 0) return
        e.preventDefault()
        setCursor(null)
        const at = point(e)
        const route = extend(board.cells, [], Math.floor(at.y)*SIZE + Math.floor(at.x))
        if (!route.length) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { id:e.pointerId, at, route }
        update(route)
      }}
      onPointerMove={move}
      onPointerUp={e => {
        const d = drag.current
        if (!d || d.id !== e.pointerId || blocked) return
        move(e)
        drag.current = null
        commit(d.route)
      }}
      onLostPointerCapture={e => {
        if (drag.current?.id === e.pointerId) { drag.current = null; update([]) }
      }}
      onContextMenu={e => e.preventDefault()}>
      {board.cells.map((color,i) => {
        const src = motion?.from[i] ?? i
        const css = { '--dx': (col(src)-col(i))*100+'%', '--dy': (row(src)-row(i))*100+'%', '--ink': ink } as CSSProperties
        const selected = path.includes(i)
        return <div key={i} style={css} data-color={color} aria-label={names[color]}
          className={'bs-slot' + (cursor === i ? ' focus' : '') + (hits.has(i) ? ' hit' : '') + (selected ? ' selected' : '')}>
          <div className={src !== i ? 'bs-rise' : ''}>
            <div className={'bs-jelly' + (guide.includes(i) && idle ? ' guide' : '') + (color===CAP ? ' cap' : '')}>
              <Candy color={color}/>
            </div>
          </div>
          {board.ice.includes(i) && <div className="bs-ice"><Candy color={ICE}/></div>}
          {motion?.removed.includes(i) && <div className="bs-pop">{[0,60,120,180,240,300].map(r => <i key={r} style={{rotate:r+'deg'}}/>)}</div>}
          {motion?.rescued.includes(i) && <div className="bs-rescue"><Candy color={CAP}/></div>}
        </div>
      })}
      <svg className="bs-line" viewBox="0 0 700 700" aria-hidden="true">
        {fountain && <path d={`M0 ${(row(path.at(-1)!)+.5)*100}h700M${(col(path.at(-1)!)+.5)*100} 0v700`} stroke="#fff693" strokeWidth="22" opacity=".65"/>}
        {path.length > 1 && <g strokeLinejoin="round" strokeLinecap="round">
          <polyline points={line} fill={loop ? '#ffffff55' : 'none'} stroke={ink} strokeWidth="23"/>
          <polyline points={line} fill="none" stroke="white" strokeWidth="12"/>
          {path.map((i,k) => <circle key={k} cx={(col(i)+.5)*100} cy={(row(i)+.5)*100} r="10" fill="white"/>)}
        </g>}
      </svg>
    </div>
  </div>
}
