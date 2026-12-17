import type { ReactNode } from 'react';
import './passenger.css';

const ink = '#392932';
const milk = '#fff7db';

function Pair({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <g transform="translate(100 0) scale(-1 1)">{children}</g>
    </>
  );
}

function Eyes({ x, y, panda = false }: { x: number; y: number; panda?: boolean }) {
  return (
    <g className="cp-blink" stroke="none">
      {[x, 100 - x].map((cx) => (
        <g key={cx} transform={`translate(${cx} ${y})`}>
          <ellipse rx="4.2" ry="5.5" fill="#29202a" stroke={panda ? '#c6b3a2' : 'none'} strokeWidth="1.3" />
          <circle cx="-1" cy="-2" r="1.6" fill="white" />
        </g>
      ))}
    </g>
  );
}

function Smile({ y }: { y: number }) {
  return (
    <g transform={`translate(50 ${y})`} strokeWidth="2">
      <path d="M-7 4Q-4 9 0 4Q4 9 7 4M0 4V1" fill="none" />
      <path d="M-3 0Q-4-3 0-3T3 0Q0 4-3 0" fill={ink} />
    </g>
  );
}

function Chick() {
  return (
    <>
      <Pair>
        <path fill="#ff9535" d="M46 86C49 99 39 100 28 96C21 91 32 84 46 86Z" />
      </Pair>
      <path fill="#ffca33" d="M28 59C3 93 34 94 50 94S97 93 72 59Z" />
      <ellipse cx="50" cy="82" rx="17" ry="10" stroke="none" fill="#ffe788" />
      <Pair>
        <path fill="#ffdf4f" strokeWidth="2.5" d="M24 66Q9 75 16 85Q22 91 32 78" />
      </Pair>
      <path fill="#079587" d="M67 67Q90 61 93 74L85 75L89 83Q76 84 67 67Z" />
      <path fill="#2dd4ac" d="M23 60Q14 76 45 80Q53 90 60 80Q81 76 77 61Z" />
      <g className="cp-nod">
        <path
          fill="#ffdf40"
          d="M39 19C31 17 29 8 36 8Q41 8 47 14C46 2 62 2 56 17C73 18 86 30 87 46C94 83 7 83 13 46Q15 25 39 19Z"
        />
        <path stroke="none" fill="#ffb41e" d="M15 47C17 72 79 71 85 47C92 80 9 79 15 47Z" />
        <path stroke="#fff798" strokeWidth="4.5" d="M25 35Q31 26 42 25M52 24h2" fill="none" />
        <Pair>
          <ellipse cx="24" cy="53" rx="6.8" ry="4.7" stroke="none" fill="#ff8d52" />
        </Pair>
        <Eyes x={33} y={44} />
        <path fill="#ff8533" strokeWidth="2.5" d="M41 51Q50 41 59 51Q52 62 41 51Z" />
        <path stroke="#ffc347" strokeWidth="2.4" d="M47 51l3-1" />
      </g>
    </>
  );
}

function Rabbit() {
  return (
    <>
      <path fill={milk} d="M29 64C5 99 36 93 50 93S95 99 71 64Z" />
      <Pair>
        <path fill="#fffbea" d="M32 96C18 100 14 85 23 82C33 78 42 94 32 96Z" />
        <path strokeWidth="2" d="M35 77Q31 89 40 87L42 81" fill="#fffcf3" />
      </Pair>
      <path fill="#bd354e" d="M58 70Q70 64 89 77L80 81L82 89Q66 86 58 70Z" />
      <path d="M72 82l5-9" stroke="#ffad86" />
      <path fill="#f45764" d="M25 65Q20 79 49 81Q84 80 74 65Z" />
      <g className="cp-nod">
        <path
          fill="#fffcf3"
          d="M28 36C12 2 35-13 43 30H55C62 4 81 1 84 14Q85 24 71 23L68 34C79 40 86 48 84 58C80 78 20 79 16 58Q14 46 28 36Z"
        />
        <path stroke="none" fill="#f2a49d" d="M32 34C21 9 33 3 38 31ZM60 31Q73 6 78 18Q67 16 65 33Z" />
        <path stroke="none" fill="#e3d0bc" d="M18 56C21 73 78 72 82 55C85 76 15 78 18 56Z" />
        <Pair>
          <ellipse cx="26" cy="59" rx="6" ry="3.8" stroke="none" fill="#ffada6" />
        </Pair>
        <Eyes x={34} y={51} />
        <Smile y={56} />
        <g strokeWidth="2.3" transform="translate(70 32)">
          <path fill="#ff7479" d="M-4-4C-14-7-12 6-5 4C-7 13 6 12 5 4C14 6 14-7 5-5C6-13-6-13-4-4Z" />
          <circle r="3.5" fill="#ffe169" />
        </g>
      </g>
    </>
  );
}

function Fox() {
  return (
    <>
      <path fill="#ed6327" d="M61 85Q84 87 82 54C102 66 105 103 63 94Z" />
      <path fill={milk} d="M82 54Q96 61 97 77L91 72L87 77L82 70L76 74Q82 64 82 54Z" />
      <path fill="#f07429" d="M28 66Q4 100 49 94Q87 100 70 66Z" />
      <path fill={milk} stroke="none" d="M37 75Q48 108 62 76Z" />
      <Pair>
        <path fill="#593236" d="M30 83C25 96 28 98 38 96Q43 96 40 87" />
      </Pair>
      <path fill="#276597" d="M40 73Q30 91 7 89L14 82L6 76L28 69Z" />
      <path d="M18 74l5 10" stroke="#99dcd4" />
      <path fill="#368cc2" d="M19 59Q12 80 54 83Q89 78 76 60Z" />
      <g className="cp-nod">
        <path
          fill="#fa802a"
          d="M13 40Q5 27 12 7Q24 8 37 23Q50 20 63 23Q76 8 88 7Q95 27 87 40L94 53L86 54L89 59C65 80 33 80 11 59L14 54L6 53Z"
        />
        <Pair>
          <path fill="#533038" stroke="none" d="M12 23L12 7L26 13L18 14Z" />
          <path fill="#aa4332" stroke="none" d="M17 37L16 17L30 27Z" />
          <path fill="#ffb698" stroke="none" d="M20 34L19 24L27 29Z" />
          <path stroke="#ffba4a" fill="none" d="M33 32l5-2" />
        </Pair>
        <path
          stroke="none"
          fill={milk}
          d="M13 46Q38 46 50 56Q62 46 87 46L91 52L83 53L87 58C63 78 36 78 13 58L17 53L9 52Z"
        />
        <Pair>
          <ellipse cx="24" cy="55" rx="6" ry="3.8" stroke="none" fill="#ffaf85" />
        </Pair>
        <Eyes x={33} y={46} />
        <Smile y={55} />
      </g>
    </>
  );
}

function Bear() {
  return (
    <>
      <path fill="#9c5336" d="M27 56Q-4 94 31 94H69Q104 94 73 56Z" />
      <Pair>
        <ellipse cx="25" cy="86" rx="11" ry="11" fill="#bb6630" />
        <ellipse cx="25" cy="87" rx="5" ry="5.5" fill="#efae65" stroke="none" />
      </Pair>
      <path fill="#f6aa2d" d="M20 59Q12 74 50 87Q86 77 80 59Z" />
      <path fill="none" stroke="#ffe788" d="M41 78l9 4l8-4" />
      <g className="cp-nod">
        <path fill="#ba6b39" d="M15 36C-1 21 21 7 32 23Q50 17 68 23C79 7 101 21 85 36C107 91-7 91 15 36Z" />
        <Pair>
          <circle cx="21" cy="28" r="7" fill="#814034" stroke="none" />
        </Pair>
        <path fill="#f5623c" d="M23 27C22-4 76-2 76 29Z" />
        <circle cx="49" cy="9" r="7" fill="#ffcc4c" />
        <path fill="#dd3c32" d="M22 24Q47 16 77 24Q83 25 80 34Q51 28 20 34Q16 26 22 24Z" />
        <path fill="none" stroke="#ff9263" d="M25 29L39 26M46 26h2" />
        <Pair>
          <ellipse cx="22" cy="56" rx="6" ry="4" stroke="none" fill="#ec8558" />
        </Pair>
        <ellipse cx="50" cy="59" rx="15" ry="12" fill="#ffdaa3" stroke="none" />
        <Eyes x={32} y={48} />
        <path fill={ink} d="M46 55Q50 52 54 55Q50 61 46 55" />
        <path fill="#ef7560" strokeWidth="2.2" d="M43 60Q49 61 57 60C56 70 44 70 43 60Z" />
      </g>
    </>
  );
}

function Panda() {
  return (
    <>
      <path fill="#31303a" d="M23 55Q-8 94 28 95H72Q108 94 77 55Z" />
      <path fill="#42b593" d="M32 67L20 94H80L68 67Z" />
      <path fill="#d87c39" d="M61 69L26 88L31 94L72 71Z" />
      <Pair>
        <circle cx="21" cy="85" r="12" fill="#43414b" />
        <ellipse cx="21" cy="86" rx="6" ry="6.5" fill="#262531" stroke="none" />
      </Pair>
      <g className="cp-nod">
        <Pair>
          <circle cx="18" cy="28" r="14" fill="#413a43" />
          <path fill="none" d="M9 27Q10 21 16 20" stroke="#73656a" />
        </Pair>
        <path fill="#fffdf0" d="M50 13C27 13 8 27 8 50C8 84 92 84 92 50C92 27 73 13 50 13Z" />
        <path fill="#e8d7c3" stroke="none" d="M10 47C10 78 90 78 90 47C95 82 5 82 10 47Z" />
        <Pair>
          <ellipse
            cx="30"
            cy="47"
            rx="11"
            ry="14"
            transform="rotate(32 30 47)"
            stroke="none"
            fill="#443d47"
          />
          <ellipse cx="19" cy="58" rx="6" ry="4" stroke="none" fill="#ffae9d" />
        </Pair>
        <Eyes x={33} y={46} panda />
        <Smile y={54} />
        <g transform="rotate(-9 50 19)">
          <path fill="#31668b" d="M30 22Q16 11 33 8Q51-1 67 8Q85 11 70 22Z" />
          <path fill="none" stroke="#6faecc" d="M32 15Q34 12 40 11" />
          <path fill="#223a57" d="M30 20Q50 15 70 20C68 31 32 31 30 20Z" />
          <circle cx="50" cy="15" r="5.5" fill="#ffc955" strokeWidth="2" />
        </g>
      </g>
    </>
  );
}

function Ballast() {
  return (
    <g stroke="#222839">
      <path
        fill="#ffbb37"
        fillRule="evenodd"
        d="M50 7a20 20 0 1 1 0 40a20 20 0 1 1 0-40M50 17a10 10 0 1 0 0 20a10 10 0 1 0 0-20"
      />
      <path fill="none" stroke="#ffeb93" d="M36 22Q39 12 50 11" />
      <path fill="#4b576e" d="M10 84L21 41Q22 35 32 35H68Q78 35 79 41L90 84Z" />
      <path fill="#74889e" stroke="none" d="M12 83L23 42Q24 37 32 37H62L67 82Z" />
      <path fill="none" stroke="#b7ceda" strokeWidth="4.5" d="M22 68L29 44H56" />
      <path fill="#323649" d="M11 81H89Q94 81 94 92Q94 97 89 97H11Q6 97 6 92Q6 81 11 81Z" />
      <path fill="none" stroke="#73879f" d="M14 87H36" />
      <path fill="#ffc65c" strokeWidth="2.5" stroke="#36445a" d="M28 72L40 55L46 63L54 51L69 72Z" />
      <path fill="#fff1aa" stroke="none" d="M49 61L54 53L60 61L55 59L53 62Z" />
    </g>
  );
}

const passengers = [Ballast, Chick, Rabbit, Fox, Bear, Panda];

export function Passenger({ weight }: { weight: number }) {
  const Figure = passengers[weight] ?? Ballast;
  return (
    <svg
      className="cp-passenger"
      aria-hidden="true"
      viewBox="0 0 100 100"
      width="100%"
      height="100%"
      stroke={ink}
      strokeWidth="3.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ animationDelay: `${-weight * 0.53}s` }}
    >
      <Figure />
    </svg>
  );
}
