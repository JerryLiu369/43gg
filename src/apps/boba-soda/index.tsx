import { useEffect, useRef, useState } from 'react'
import { ArrowRight, CalendarDays, Check, CircleHelp, Flag, Hand, LayoutGrid, LockKeyhole, RotateCcw, Shuffle, Star, Volume2, VolumeX, X, Zap } from 'lucide-react'
import { Beach, Candy, CandyArt, Logo } from './Art.tsx'
import { Tray } from './Tray.tsx'
import { CAP, DAILY, ICE, MAX_PRESSURE, levels, names, play, preview, stars, status, type Result } from './engine.ts'
import { load, record, save, start, today } from './storage.ts'
import { soundKit } from './sound.ts'
import './style.css'

type Panel = 'menu' | 'help' | 'retry' | 'result' | null

function Stars({ count }: { count: number }) {
  return <span className="bs-stars" aria-label={count+' 星'}>{[1,2,3].map(i =>
    <Star key={i} fill={i<=count ? '#ffda35' : '#dae4e5'} color={i<=count ? '#ef9117' : '#c0cfd4'}/>)}</span>
}

export default function SodaShop() {
  const [shop, setShop] = useState(() => load(today(new Date())))
  const { board, level, medals, best, muted } = shop
  const state = status(board)
  const [panel, setPanel] = useState<Panel>(state === 'playing' ? null : 'result')
  const [path, setPath] = useState<number[]>([])
  const [motion, setMotion] = useState<Result | null>(null)
  const [notice, setNotice] = useState('')
  const [unsaved, setUnsaved] = useState(false)
  const [sound] = useState(soundKit)
  const dialog = useRef<HTMLDialogElement>(null)
  const daily = level === DAILY
  const ready = board.pressure === MAX_PRESSURE
  const { hits, loop, fountain } = preview(board, path)
  const won = state === 'win'
  const playing = state === 'playing'
  const close = () => setPanel(null)

  useEffect(() => () => sound.dispose(), [sound])
  useEffect(() => {
    // 快速划线后浏览器可能吞掉下一次合成 click。仅接管结算按钮上的单指轻触。
    const box = dialog.current!
    function finish(e: TouchEvent) {
      if (e.touches.length || e.changedTouches.length !== 1 || !e.cancelable) return
      const target = e.target instanceof Element && e.target.closest('button')
      const { clientX, clientY } = e.changedTouches[0]
      if (!target || !target.contains(document.elementFromPoint(clientX, clientY))) return
      e.preventDefault()
      target.click()
    }
    if (panel !== 'result') return
    box.addEventListener('touchend', finish, { passive: false })
    return () => box.removeEventListener('touchend', finish)
  }, [panel])
  useEffect(() => { setUnsaved(!save(shop)) }, [shop])
  useEffect(() => {
    if (panel) {
      setPath([])
      dialog.current?.showModal()
    } else dialog.current?.close()
  }, [panel])
  useEffect(() => {
    if (!motion) return
    const id = setTimeout(() => {
      setMotion(null)
      if (!playing) setPanel('result')
    }, playing ? 335 : 700)
    return () => clearTimeout(id)
  }, [motion, playing])
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(''), 1600)
    return () => clearTimeout(id)
  }, [notice])

  function begin(i: number) {
    setPanel(null)
    setMotion(null)
    setNotice('')
    setShop(start(shop, i, today(new Date())))
    if (!muted) sound.ping(3,3)
  }

  function update(route: number[]) {
    if (route.length && !muted) sound.ping(route.length-1)
    setPath(route)
  }

  function commit(route: number[]) {
    setPath([])
    if (motion || panel) return
    const result = play(board, route)
    if (!result) { setNotice('再连几颗，至少需要 3 颗同色'); return }
    const next = result.board
    setMotion(result)
    setShop(record(shop, next, route))
    const combo = preview(board, route)
    const label = result.reset ? '自动补线' : result.rescued.length ? '瓶盖到站' : combo.loop ? '整色清空' : combo.fountain ? '十字喷泉' : route.length >= 6 ? '超长连线' : '收集成功'
    setNotice(route.length ? label + '  +' + (next.score-board.score) : '摇匀啦！不消耗步数')
    if (!muted) sound.ping(3, status(next) === 'win' ? 9 : combo.loop ? 6 : 3)
  }

  function tip() {
    if (path.length) {
      if (path.length < 3) return '继续拖动，可斜连同色泡泡'
      return (loop ? '整色清空' : fountain ? '十字喷泉' : '松手收取') + ' · ' + hits.size + ' 颗'
    }
    if (!playing) return won ? '订单完成！' : daily ? '特调出杯！' : '步数用完啦'
    if (ready) return '喷泉就绪！落点清除整行整列'
    if (notice) return notice
    if (board.goals[CAP]) return '消掉瓶盖上方的泡泡，让它浮到顶'
    if (board.ice.length) return '消掉冰里的泡泡就能破冰'
    if (board.score) return '连 4 颗以上绕回起点，清空同色'
    return '拖动连接 3 颗以上同色泡泡'
  }

  return <section className="bs-game">
    <CandyArt/><Beach/>
    <div className="bs-layout">
      <Logo/>
      <div className="bs-ticket">
        <div className="bs-ribbon">
          <Flag size={21} fill="currentColor"/>
          {daily ? '每日特调' : <>第 {level+1} 关 <span/> {levels[level].name}</>}
        </div>
        <div className={'bs-order' + (daily ? ' daily' : '')}>
          <h3>{daily ? '今日最佳' : '订单目标'}</h3>
          <div className="bs-targets">
            {daily ? best : Object.entries(board.goals).map(([key, n]) =>
              <div key={key} aria-label={names[+key]+'还需'+n+'颗'}>
                <Candy color={+key}/><b>{n || <Check size={24} color="#15aa81" strokeWidth={4}/>}</b>
              </div>)}
          </div>
        </div>
        <div className="bs-stats">
          <div>剩余步数<b className="bs-turns">{board.turns}</b></div>
          <div>得分<b>{board.score}</b></div>
        </div>
        <div className={'bs-meter'+(ready ? ' ready' : '')}>
          <Zap size={22} fill="#ffdb2e" stroke="#e89215"/>气压
          <div><i style={{width:board.pressure/MAX_PRESSURE*100+'%'}}/></div>
          <b>{board.pressure}/{MAX_PRESSURE}</b>
        </div>
      </div>
      <nav className="bs-tools" aria-label="游戏操作">
        <button title="选关与每日特调" aria-label="选关" onClick={() => setPanel('menu')}><LayoutGrid/></button>
        <button title="重新开始" aria-label="重新开始" onClick={() => setPanel('retry')}><RotateCcw/></button>
        <button title={muted?'开启音效':'关闭音效'} aria-label={muted?'开启音效':'关闭音效'} onClick={() => {
          if (muted) sound.ping(4,2)
          setShop({...shop, muted:!muted})
        }}>{muted ? <VolumeX/> : <Volume2/>}</button>
        <button title="玩法说明" aria-label="玩法说明" onClick={() => setPanel('help')}><CircleHelp/></button>
      </nav>
      <div className="bs-main">
        <Tray board={board} path={path} update={update} commit={commit} motion={motion} blocked={!!panel || !!motion || !playing}/>
        <div className="bs-foot">
          <span aria-live="polite"><Hand size={21} fill="#ffdd94"/>{tip()}</span>
          {playing ? <button disabled={!board.shakes || !!motion || !!path.length} onClick={() => commit([])} title="免费重排一次，瓶盖位置不变">
            <Shuffle size={20}/>摇一摇<b>{board.shakes}</b>
          </button> : <button onClick={() => setPanel('result')}>查看结算<ArrowRight size={18}/></button>}
        </div>
        {motion && motion.removed.length > 0 && <div className="bs-bonus" aria-hidden="true">{notice}</div>}
      </div>
    </div>
    {unsaved && <small className="bs-warn">本地存储不可用，进度仅在本次游玩有效</small>}
    <dialog className="bs-dialog" ref={dialog} onCancel={e => {e.preventDefault();close()}} aria-labelledby="bs-heading">
      <button className="bs-x" aria-label="关闭" onClick={close}><X/></button>
      {panel === 'menu' && <>
        <h2 id="bs-heading">汽水订单</h2>
        <div className="bs-levels">{levels.map((r,i) => {
          const locked = i > 0 && !medals[i-1]
          return <button key={i} disabled={locked} title={r.name} aria-label={'第 '+(i+1)+' 关 '+r.name}
            onClick={() => playing && level===i ? close() : begin(i)}>
            {locked ? <LockKeyhole size={20}/> : i+1}
            <Stars count={medals[i]}/>
          </button>
        })}</div>
        <button className="bs-primary" onClick={() => playing && daily ? close() : begin(DAILY)}><CalendarDays/>每日特调 · 15 步冲分</button>
        <p>切换订单会重新开局，已获得的星星保留。</p>
      </>}
      {panel === 'help' && <>
        <h2 id="bs-heading">调制秘诀</h2>
        <div className="bs-help">
          <p><Candy color={0}/>横、竖、斜连起至少 3 颗同色泡泡，松手收取。原路退回可以撤线。</p>
          <p><Candy color={2}/>连起至少 4 颗再绕回第一颗，清空全盘同色！长线和闭环都有加分。</p>
          <p><Zap fill="#ffdf3c"/>每连 1 颗加 1 气压。攒满后，下一笔的终点喷出十字水柱，清掉整行整列。</p>
          <p><Candy color={ICE}/>消掉冰里的泡泡就能破冰。冰块固定在原位。</p>
          <p><Candy color={CAP}/>瓶盖不能连。消除上方的泡泡，让瓶盖浮到顶端就能收取。</p>
        </div>
        <p>剩 2 步得两星，剩 4 步得三星。每局可免费摇匀一次。</p>
        <p>键盘用方向键移动，空格连线，回车收取，Esc 取消。</p>
      </>}
      {panel === 'retry' && <>
        <h2 id="bs-heading">重新开局？</h2>
        <p>本局步数、订单和气压都会重置。</p>
        <button className="bs-primary" onClick={() => begin(level)}><RotateCcw/>重新开始</button>
      </>}
      {panel === 'result' && <>
        <h2 id="bs-heading">{won ? level === DAILY-1 ? '全部完成！' : '订单完成！' : daily ? '特调出杯！' : '步数用完啦'}</h2>
        {won && <Stars count={stars(board)}/>}
        <p>{daily ? '今日最佳 '+best : won ? '剩余 '+board.turns+' 步' : '试试闭环，把同色泡泡一次收走。'}</p>
        <strong>{board.score} 分</strong>
        {won && level < DAILY-1 ?
          <button className="bs-primary" onClick={() => begin(level+1)}>下一关 · {levels[level+1].name}<ArrowRight/></button> :
          <button className="bs-primary" onClick={() => begin(level)}><RotateCcw/>再来一局</button>}
        <button className="bs-secondary" onClick={() => setPanel('menu')}><LayoutGrid size={18}/>选关与每日特调</button>
      </>}
    </dialog>
  </section>
}
