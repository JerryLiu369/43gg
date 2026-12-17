import type { CSSProperties } from 'react';

const ink = '#252839';
const cream = '#fff0bf';

export function Cabin({
  red,
  load,
  slope,
  snow,
  ready,
}: {
  red: boolean;
  load: number;
  slope: number;
  snow: number;
  ready: boolean;
}) {
  const main = red ? '#ef4030' : '#0b9d92';
  const light = red ? '#ff7a4b' : '#44d6be';
  const shade = red ? '#aa1f29' : '#11616a';
  const id = red ? 'cp-red' : 'cp-jade';
  return (
    <svg
      className="cp-cabin"
      aria-hidden
      viewBox="0 0 260 205"
      fill={ink}
      stroke={ink}
      strokeWidth="4.5"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor={light} />
          <stop offset=".42" stopColor={main} />
          <stop offset=".9" stopColor={main} />
          <stop offset="1" stopColor={shade} />
        </linearGradient>
        <linearGradient id={id + 'glass'} x2="0" y2="1">
          <stop stopColor="#317293" />
          <stop offset=".58" stopColor="#7bc2d3" />
          <stop offset="1" stopColor="#cce2d8" />
        </linearGradient>
      </defs>
      <path d="M82 12L81 0L120-11V-70H140V-11L179 0V12" fill="#52637a" />
      <path d="M127-52V-8L88 3" fill="none" stroke="#aac7cb" strokeWidth="5" />
      <g transform={`rotate(${slope} 130 -74)`}>
        {[94, 166].map((x) => (
          <g key={x} transform={`translate(${x} -86)`}>
            <circle r="14" fill="#52637a" />
            <circle r="7" fill="#c2c9bf" strokeWidth="3" />
          </g>
        ))}
        <rect x="71" y="-81" width="118" height="18" rx="7" fill="#495367" />
        <path d="M78-75H181" stroke="#95a5b3" strokeWidth="3" />
        <circle cx="130" cy="-69" r="14" fill="#d5893b" />
        <circle cx="130" cy="-69" r="7" fill="#ffe597" strokeWidth="2" />
        <path d="M82-72h5m87 0h5" stroke={cream} strokeWidth="3" />
      </g>
      <rect x="41" y="181" width="178" height="22" rx="9" fill="#435463" />
      <rect x="10" y="14" width="240" height="181" rx="30" fill={cream} />
      <path
        d="M14 134V49Q14 21 40 21H218Q246 21 246 49V134H235V54Q235 38 217 38H42Q24 38 24 54V134"
        fill="#d09758"
        opacity=".6"
        stroke="none"
      />
      <rect x="4" y="6" width="252" height="24" rx="12" fill={`url(#${id})`} />
      <path d="M18 13H118M127 13H155" stroke="#fff4c6" opacity=".72" strokeWidth="4" />
      {[23, 135].map((x) => (
        <g transform={`translate(${x} 41)`} key={x}>
          <rect width="102" height="93" rx="14" fill={`url(#${id}glass)`} />
          <path d="M3 68L54 3H71L3 88M8 91L80 3H88L19 91" stroke="none" fill="#fff" opacity=".23" />
          <path
            d="M3 17Q3 3 17 3H86Q99 3 99 17L92 13Q87 10 79 10H23L11 12"
            fill="#24394b"
            opacity=".4"
            stroke="none"
          />
          <rect y="75" width="102" height="19" rx="7" fill="#495468" strokeWidth="3" />
          <path d="M9 81H92" stroke="#93a1ab" strokeWidth="3" />
        </g>
      ))}
      <path d="M10 134H250V164Q250 195 219 195H41Q10 195 10 164Z" fill={`url(#${id})`} />
      <path d="M15 144H245" stroke={light} strokeWidth="5" />
      <path d="M16 151H244M27 183H233" stroke={cream} strokeWidth="4" />
      {[0, 1].map((i) => (
        <g key={i} transform={i ? 'translate(260 0) scale(-1 1)' : ''}>
          <path
            d="M25 175L42 159L51 168L62 155L82 175H74L62 164L52 175H46L42 169L35 175Z"
            stroke="none"
            fill={cream}
          />
          <path d="M8 92H3V125H8" fill="#697388" />
          <rect x="29" y="197" width="19" height="5" rx="2" />
          <path d="M18 62V107" stroke="#fffbd8" strokeWidth="3" />
        </g>
      ))}
      <rect x="85" y="141" width="90" height="51" rx="20" fill="#742732" opacity=".35" stroke="none" />
      <rect x="86" y="138" width="88" height="50" rx="19" fill={ready ? '#b4ff97' : cream} />
      <circle cx="108" cy="156" r="5" fill="none" strokeWidth="3" />
      <path d="M101 160H115L120 174H96Z" strokeWidth="1" />
      <text key={load} className="cp-load" x="144" y="176" fontSize="37" strokeWidth="1" textAnchor="middle">
        {load}
      </text>
      {snow > 0 && (
        <g stroke="#213959" strokeWidth="3">
          <path
            d="M9 15Q6 0 25 0Q33-13 51-8Q71-20 86-5Q98-5 104 3Q110 18 94 16Q87 14 80 20Q75 28 68 18Q53 13 42 18Q23 24 9 15"
            fill="white"
          />
          {snow === 2 && (
            <path
              d="M156 13Q150 3 161-5Q170-13 184-9Q197-23 210-14Q224-19 234-4Q254-2 251 14Q239 19 227 17Q208 13 205 22Q196 30 189 18Q175 23 156 13"
              fill="white"
            />
          )}
        </g>
      )}
    </svg>
  );
}

export function Pier({
  top,
  width,
  unit,
  winter,
}: {
  top: boolean;
  width: number;
  unit: number;
  winter: boolean;
}) {
  return (
    <div className="cp-pier" style={{ width, '--unit': unit + 'px' } as CSSProperties} aria-hidden>
      <svg
        viewBox="0 0 400 380"
        preserveAspectRatio="none"
        fill="#824531"
        stroke="#392a31"
        strokeWidth="5"
        strokeLinejoin="round"
      >
        <g className="cp-legs">
          <path d="M27 30H83V710H27Z" />
          <path d="M65 46V710" stroke="#b66638" strokeWidth="12" />
          <path d="M36 220V380M47 265V415M56 340V415" strokeWidth="3" opacity=".5" />
          <path d="M46 172L255 25L330 40L66 206Z" fill="#ae5d34" />
          <path d="M63 192L273 56" stroke="#ed9c51" strokeWidth="6" />
          <path d="M0 343L73 294V340L0 389" fill="#ae5d34" />
          <path d="M27 220H83V246H27Z M27 433H83V459H27Z" fill="#524859" />
          <path d="M8 42L327 41L223 113L27 97Z" stroke="none" fill="#3e2531" opacity=".47" />
          <path d="M45 52L133 168L151 155L83 41Z" fill="#bb6434" />
          {[181, 232, 446].map((y) => (
            <circle key={y} cx="54" cy={y} r="6" fill="#fbd999" strokeWidth="4" />
          ))}
        </g>
        <g className="cp-braces">
          <path d="M-5 152L302 38L358 50L-5 185Z" fill="#ae5d34" />
          <path d="M-5 166L266 63" stroke="#eb9950" strokeWidth="7" />
          <path d="M-5 45L113 148L137 138L33 45Z" fill="#944326" />
          <circle cx="102" cy="130" r="7" fill="#ffcf72" strokeWidth="4" />
        </g>
        <path d="M0 43V67Q190 92 376 54" fill="#482b34" />
        <g className="cp-lights">
          <path d="M79 58Q236 156 378 51" fill="none" strokeWidth="3" />
          {['#f35431', '#ffbf42', '#19b7a2', '#fff5cd', '#ef453e', '#ffbf42', '#19b7a2'].map((c, i) => {
            const t = (i + 1) / 8;
            const y = (1 - t) ** 2 * 58 + 2 * t * (1 - t) * 156 + t * t * 51;
            return (
              <g key={c + i} transform={`translate(${79 + 299 * t} ${y}) rotate(${28 - i * 9})`}>
                {winter ? (
                  <>
                    <path d="M0 0 V8" strokeWidth="4" />
                    <circle cy="14" r="10" strokeWidth="3" fill="#ffdf79" />
                    <circle cx="-2" cy="12" r="4" fill="white" stroke="none" />
                  </>
                ) : (
                  <path d="M-14 0H14L0 29Z" fill={c} strokeWidth="3" />
                )}
              </g>
            );
          })}
        </g>
        <rect x="-5" y="13" width="395" height="42" rx="6" fill="#a7512e" />
        <path d="M5 41H112M173 33H344M80 49H180" stroke="#67352c" strokeWidth="3" />
        {[30, 70, 299, 359].map((x) => (
          <circle key={x} cx={x} cy="37" r="6" fill="#e2a05d" strokeWidth="3" />
        ))}
        <path d="M-5 20V0L380 0L397 12V20Z" fill={winter ? '#c5edfb' : '#e89645'} />
        <path d="M-3 6H375" stroke={winter ? 'white' : '#ffe195'} strokeWidth="7" />
        {[31, 158, 267, 355].map((x) => (
          <path d={`M${x} 0l7 11v7`} key={x} strokeWidth="3" />
        ))}
        <path d="M19-16V-61H357V-16" fill="none" stroke="#422834" strokeWidth="10" />
        <path d="M19-63H357" stroke="#eba758" strokeWidth="5" />
        {[15, 100, 184, 268, 350].map((x) => (
          <g key={x}>
            <rect x={x - 9} y="-78" width="18" height="77" rx="4" fill="#a35432" />
            <rect
              x={x - 13}
              y="-81"
              width="26"
              height="15"
              rx="5"
              fill={winter ? 'white' : '#ebb460'}
              strokeWidth="4"
            />
          </g>
        ))}
      </svg>
      <div className="cp-sign">{top ? '山 顶' : '山 脚'}</div>
    </div>
  );
}
