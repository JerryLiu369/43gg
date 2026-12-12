import { memo } from 'react'
import { CAP, ICE } from './engine.ts'

// 每种汽泡有独立轮廓、表情、边缘折射和高光，棋盘与订单共享图元。
const candy = [
  ['#fff1db', '#ff7897', '#ff396b', '#d7165e', '#ff9ac1', '#b72252',
    'M50 94C31 94 7 72 7 48C7 21 27 8 50 8S93 21 93 48C93 72 69 94 50 94Z'],
  ['#e2ffff', '#5aeaff', '#16b6ff', '#2561e3', '#61efff', '#1d6ac2',
    'M50 4C60 4 91 38 91 59C91 81 74 94 50 94S9 81 9 59C9 38 40 4 50 4Z'],
  ['#ffffef', '#fff470', '#ffd028', '#ff8926', '#fff26d', '#e7801c',
    'M38 15Q50 -4 62 15L72 29L87 33Q104 38 94 53L82 67L82 83Q81 99 64 92L50 86L35 92Q18 99 18 83L18 67L6 53Q-4 38 13 33L28 29Z'],
  ['#ffffd8', '#c8fc64', '#76df47', '#1db760', '#b4ff71', '#179c56',
    'M50 9C82 9 91 17 92 48C93 81 84 91 50 91S7 81 8 48C9 17 18 9 50 9Z'],
  ['#fff8ff', '#efa3ff', '#c074fe', '#843add', '#e89aff', '#863dc2',
    'M50 6Q64 6 70 21C94 18 105 51 85 64C91 91 65 100 50 88C33 101 8 88 15 64C-5 51 6 18 30 21Q36 6 50 6Z'],
]
const glints = ['M19 39Q22 24 40 21', 'M25 47Q29 37 41 26', 'M39 32L47 19', 'M20 36Q20 20 40 21', 'M16 47Q17 34 29 34']
const smiles = ['M44 58Q50 66 56 58', 'M44 65Q50 71 56 65', 'M43 56Q50 59 57 56Q56 67 50 67T43 56', 'M41 56Q45 62 50 56Q55 62 59 56', 'M45 61Q50 57 55 61']
export const CandyArt = memo(function CandyArt() {
  return <svg className="bs-defs" width="0" height="0" aria-hidden="true">
    <defs>
      {candy.map(([lit, top, mid, bottom, rim, edge, d], i) => {
        const y = i === 1 ? 59 : 51
        return <g key={i}>
          <radialGradient id={'bs-color'+i} cx=".43" cy=".3" r=".74">
            <stop stopColor={lit}/><stop offset=".26" stopColor={top}/><stop offset=".61" stopColor={mid}/>
            <stop offset=".86" stopColor={bottom}/><stop offset="1" stopColor={rim}/>
          </radialGradient>
          <g id={'bs-candy'+i}>
            <path d={d} fill={edge} stroke={edge} strokeWidth="3" transform="translate(0 1.5)"/>
            <path d={d} fill={'url(#bs-color'+i+')'} stroke={edge} strokeWidth="2.6"/>
            <path d={d} fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="2.6" transform="translate(3 2) scale(.94)"/>
            <path d={glints[i]} stroke="white" strokeWidth="8" strokeLinecap="round" opacity=".9"/>
            <circle cx={i === 2 ? 26 : 16} cy={i === 1 ? 57 : 49} r="3.2" fill="white" opacity=".9"/>
            <ellipse cx="69" cy="78" rx="6" ry="2.5" fill="white" opacity=".58" transform="rotate(-30 69 78)"/>
            <g fill="#492944" stroke="#492944" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
              {[34,66].map(x => <g key={x}>
                <ellipse cx={x < 50 ? 26 : 74} cy={y+10} rx="6" ry="3.8" fill={i ? '#ff7d76' : '#ffcbbe'} opacity=".83" stroke="none"/>
                {i === 2 ? <path d={`M${x-5} ${y}q5 -8 10 0`} fill="none" strokeWidth="4.5"/> :
                  <ellipse cx={x} cy={y} rx="3.7" ry="5.8" stroke="none"/>}
              </g>)}
              <path d={smiles[i]} fill={i === 2 ? '#802848' : 'none'}/>
            </g>
            {i === 0 && <g stroke="#237849" strokeWidth="2.2" strokeLinejoin="round">
              <path d="M53 13Q52 -1 69 3Q65 12 53 13" fill="#9ee734"/>
              <path d="M53 13Q45 0 35 5Q39 16 53 13" fill="#5ed753"/>
            </g>}
          </g>
        </g>
      })}
      <g id={'bs-candy'+CAP}>
        {Array.from({length:16}, (_,i) => <rect key={i} transform={`rotate(${i*22.5} 50 50)`} x="42" y="5" rx="4" width="16" height="26" fill="#ffb120" stroke="#be5626" strokeWidth="2"/>)}
        <circle cx="50" cy="50" r="37" fill="#ffdb53" stroke="#fff198" strokeWidth="4"/>
        <circle cx="50" cy="50" r="30" fill="#ff683e" stroke="#d95228" strokeWidth="3"/>
        <path d="M37 68V33L68 41L44 52V68Z" fill="white"/>
      </g>
      <g id={'bs-candy'+ICE} strokeLinejoin="round">
        <rect width="94" height="94" x="3" y="3" rx="15" stroke="#266ec5" strokeWidth="4" fill="#9ffdff" fillOpacity=".38"/>
        <rect width="87" height="87" x="6.5" y="6.5" rx="12" stroke="#f7ffff" strokeWidth="5" fill="none"/>
        <path d="M9 30L30 9H56L9 56ZM91 70L70 91H40L91 40" fill="#fff" opacity=".55"/>
        <path d="M11 88L24 75H67L88 88M88 11L76 25V70L88 83" fill="#6bdfff" stroke="#88d7ff" strokeWidth="2"/>
      </g>
      <path id="bs-spark" d="M0 -15Q2 -2 12 0Q2 2 0 15Q-2 2 -12 0Q-2 -2 0 -15" fill="white"/>
    </defs>
  </svg>
})

export function Candy({color}: {color: number}) {
  return <svg viewBox="0 0 100 100" aria-hidden="true"><use href={'#bs-candy'+color}/></svg>
}

export const Logo = memo(function Logo() {
  return <svg viewBox="0 0 350 184" className="bs-logo" role="img" aria-label="啵啵汽水厂">
    <defs>
      <linearGradient id="bs-orange" x2="0" y2="1"><stop stopColor="#fff894"/><stop offset=".6" stopColor="#ffcf39"/><stop offset="1" stopColor="#ff9940"/></linearGradient>
      <linearGradient id="bs-rose" x2="0" y2="1"><stop stopColor="#ff8d84"/><stop offset=".5" stopColor="#ff5159"/><stop offset="1" stopColor="#fc2858"/></linearGradient>
      <g id="bs-type" fontFamily="'Noto Sans CJK SC', 'Noto Sans SC', sans-serif" fontWeight="1000" textAnchor="middle" letterSpacing="5">
        <text x="140" y="82" fontSize="80">啵啵</text>
        <text x="177" y="155" fontSize="74">汽水厂</text>
      </g>
    </defs>
    <g transform="rotate(17 262 60)" strokeLinejoin="round" strokeLinecap="round">
      <path d="M247 21V46C247 54 228 58 228 74V103Q228 112 237 112H289Q298 112 298 103V74C298 58 279 54 279 46V21Z" stroke="white" strokeWidth="17" fill="white"/>
      <path d="M247 21V46C247 54 228 58 228 74V103Q228 112 237 112H289Q298 112 298 103V74C298 58 279 54 279 46V21Z" fill="#92f9ff" stroke="#184978" strokeWidth="6"/>
      <path d="M233 72Q246 66 263 71T293 70V104H233Z" fill="#10b9f0"/>
      <path d="M257 34V46Q257 53 244 63" stroke="white" strokeWidth="6" fill="none"/>
      <rect x="241" y="13" width="44" height="15" rx="6" fill="#ff5f62" stroke="#174679" strokeWidth="5"/>
      <path d="M251 20h13" stroke="white" strokeWidth="4"/>
      <path d="M250 78v4m24 -4v4m-16 1q4 5 8 0" stroke="#154068" strokeWidth="4" fill="none"/>
    </g>
    <g transform="rotate(-7 176 90) translate(5 0) skewX(-5)" strokeLinejoin="round" fill="#154577">
      <use href="#bs-type" stroke="white" strokeWidth="24" y="4"/>
      <use href="#bs-type" stroke="#154577" strokeWidth="14" y="6"/>
      <use href="#bs-type" stroke="#154577" strokeWidth="13"/>
      <use href="#bs-type" stroke="#fffde3" strokeWidth="5" fill="#fffde3"/>
      <text x="140" y="82" fontSize="80" fill="url(#bs-rose)" stroke="#fa485a" strokeWidth="1.6" className="bs-type">啵啵</text>
      <text x="177" y="155" fontSize="74" fill="url(#bs-orange)" stroke="#ffbf33" strokeWidth="1.6" className="bs-type">汽水厂</text>
    </g>
    <g stroke="white" strokeWidth="4">
      <circle cx="30" cy="101" r="11" fill="#33d4ff"/><circle cx="37" cy="60" r="6" fill="#ffdb54"/>
      <circle cx="309" cy="42" r="8" fill="#ffde36"/><circle cx="293" cy="134" r="9" fill="#21d6fc"/>
    </g>
    <use href="#bs-spark" x="44" y="133"/><use href="#bs-spark" x="325" y="79"/>
  </svg>
})

export const Beach = memo(function Beach() {
  return <div className="bs-beach" aria-hidden="true">
    <svg width="100%" height="100%" viewBox="0 0 1440 860" preserveAspectRatio="none">
      <defs>
        <linearGradient id="bs-cloud" x2="0" y2="1">
          <stop stopColor="#fffef0"/><stop offset="1" stopColor="#e0ffff"/>
        </linearGradient>
        <linearGradient id="bs-sea" x2="0" y2="1">
          <stop stopColor="#17c1e5"/><stop offset=".4" stopColor="#40e9df"/><stop offset="1" stopColor="#acffe4"/>
        </linearGradient>
        <g id="bs-palm">
          <path d="M0 0C75 -123 211 -84 250 -12L188 -37L174 -57L179 -37L129 -46L104 -67L111 -46L84 -47L61 -63L68 -44Q25 -28 0 0" fill="#14ac87"/>
          <path d="M0 0Q92 -116 250 -12Q108 -86 0 0" fill="#62dc90"/>
        </g>
        <g id="bs-tree">
          <use href="#bs-palm" transform="rotate(-24) scale(.8)"/>
          <use href="#bs-palm" transform="rotate(54) scale(.87)"/>
          <use href="#bs-palm" transform="rotate(21)"/>
          <use href="#bs-palm" transform="rotate(79) scale(.7)"/>
        </g>
      </defs>
      <path d="M0 310Q40 305 62 347C100 304 151 318 162 339C169 224 310 181 366 292L540 500L1030 412Q1040 248 1210 323C1276 212 1380 303 1379 357Q1408 331 1440 345V600H0" fill="#fffef0" opacity=".56"/>
      <path d="M0 368Q68 354 90 413Q156 357 195 422Q255 415 289 462L1170 510Q1235 385 1310 432Q1319 386 1363 401Q1383 350 1440 370V592H0" fill="url(#bs-cloud)"/>
      <path d="M0 540Q70 457 160 527Q212 465 293 518L1130 559L1280 481Q1307 464 1354 523Q1408 492 1440 488V592H0" fill="#85e6df"/>
      <path d="M0 546Q65 510 170 563Q224 517 295 560L1120 578Q1220 509 1337 561Q1400 524 1440 538V598H0" fill="#44cfc8"/>
      <path d="M0 582H1440V840H0" fill="url(#bs-sea)"/>
      <g fill="white" opacity=".68">
        {Array.from({length:81}, (_,i)=><rect key={i} x={(i*307)%1440} y={585+(i*i*13%190)} rx="3" width={14+i*37%98} height={3+i%4}/>)}
        <path d="M0 579H1440V583H0Z"/>
      </g>
      <g stroke="#38bbd2" strokeWidth="5" fill="none" strokeLinecap="round">
        <path d="M109 410q18 -5 28 12q0 -16 21 -23m-2 38q9 -4 18 7q0 -12 12 -13M1260 369q22 -9 34 7q0 -14 18 -19"/>
      </g>
      <g transform="translate(122 603)">
        <path d="M-32 0H35L23 11H-20Z" fill="#ff7250"/>
        <path d="M0 -65L-31 -6H0Z" fill="white"/><path d="M5 -53V-6H33Z" fill="#ffdf64"/>
      </g>
      <g transform="translate(1365 561)">
        <path d="M-26 0L-16 -98H16L26 0" fill="#fffcdf"/>
        <path d="M-20 -62L18 -78L20 -57L-22 -41M-24 -21L22 -41L24 -20L-25 0M-21 -119L0 -138L21 -119" fill="#ff7552"/>
        <path d="M-20 -97H20M-17 -118H17M-13 -115V-97M13 -115V-97" stroke="#2184a7" strokeWidth="6"/>
        <path d="M-93 12Q-72 -15 -41 -4Q-26 -27 9 -10Q51 -29 88 12" fill="#27b698"/>
      </g>
      <use href="#bs-tree" transform="translate(-52 130) rotate(10)"/>
      <use href="#bs-tree" transform="translate(1493 108) scale(-1.16 1.16) rotate(7)"/>
    </svg>
    {Array.from({length:16}, (_,i) => <i key={i} style={{left:(i*31%100)+'%',top:(15+(i*47)%65)+'%',width:1+i*17%5+'vmin',animationDelay:-i*1.3+'s'}}/>)}
    <div className="bs-counter"/>
    <div className="bs-awning"/>
  </div>
})
