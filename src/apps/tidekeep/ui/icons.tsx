import type { Tool } from '../core/session.ts';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function ToolIcon({ tool }: { tool: Tool }) {
  if (tool === 'dig') {
    // 小铲子
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path {...S} d="M20.5 4.5 L27.5 11.5" />
        <path {...S} d="M24 8 L15 17" />
        <path {...S} fill="currentColor" fillOpacity="0.25" d="M15 17 C11 13, 6 15, 5 20 L4 28 L12 27 C17 26, 19 21, 15 17 Z" />
      </svg>
    );
  }
  if (tool === 'pile') {
    // 倒沙的桶
    return (
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path {...S} fill="currentColor" fillOpacity="0.25" d="M7 6 L21 6 L19 20 L9 20 Z" transform="rotate(-28 14 13)" />
        <path {...S} d="M8 5 C9 1, 19 1, 20 5" transform="rotate(-28 14 13)" />
        <path {...S} d="M20 22 C19 25, 22 26, 22 28" />
        <path {...S} d="M24 21 C24 24, 26 25, 26 28" />
        <path {...S} d="M17 27 L28 27" />
      </svg>
    );
  }
  // 拍沙的手掌
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <path
        {...S}
        fill="currentColor"
        fillOpacity="0.25"
        d="M9 20 L9 9 C9 7.5 11.5 7.5 11.5 9 L11.5 15 L11.5 6.5 C11.5 5 14 5 14 6.5 L14 15 L14 5.5 C14 4 16.5 4 16.5 5.5 L16.5 15 L16.5 7 C16.5 5.5 19 5.5 19 7 L19 18 L21.5 15.5 C22.6 14.4 24.4 15.8 23.4 17.2 L19 23 C17.5 25 15.5 26 13 26 C10.5 26 9 24 9 20 Z"
      />
      <path {...S} d="M5 29 L27 29" strokeDasharray="2 3" />
    </svg>
  );
}

export function TowerIcon({ keep, hp, fallen }: { keep: boolean; hp: number; fallen: boolean }) {
  const h = keep ? 22 : 17;
  const top = 26 - h;
  const fill = Math.max(0, Math.min(1, hp));
  return (
    <svg viewBox="0 0 24 30" aria-hidden="true">
      <defs>
        <clipPath id={`tk-clip-${keep ? 'k' : 't'}-${Math.round(fill * 20)}`}>
          <rect x="0" y={top + h * (1 - fill)} width="24" height={h * fill + 2} />
        </clipPath>
      </defs>
      {fallen ? (
        <path d="M3 27 C6 21, 18 21, 21 27 Z" fill="currentColor" opacity="0.55" />
      ) : (
        <>
          <path
            d={`M6 27 L6 ${top + 3} L5 ${top + 3} L5 ${top} L8 ${top} L8 ${top + 2} L10.5 ${top + 2} L10.5 ${top} L13.5 ${top} L13.5 ${top + 2} L16 ${top + 2} L16 ${top} L19 ${top} L19 ${top + 3} L18 ${top + 3} L18 27 Z`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d={`M6 27 L6 ${top + 3} L5 ${top + 3} L5 ${top} L8 ${top} L8 ${top + 2} L10.5 ${top + 2} L10.5 ${top} L13.5 ${top} L13.5 ${top + 2} L16 ${top + 2} L16 ${top} L19 ${top} L19 ${top + 3} L18 ${top + 3} L18 27 Z`}
            fill="currentColor"
            clipPath={`url(#tk-clip-${keep ? 'k' : 't'}-${Math.round(fill * 20)})`}
          />
          {keep && <path d={`M12 ${top} L12 ${top - 4} L16 ${top - 3} L12 ${top - 2}`} fill="#ff6a4d" stroke="#ff6a4d" strokeWidth="1" />}
        </>
      )}
    </svg>
  );
}

export function PauseIcon({ paused }: { paused: boolean }) {
  return paused ? (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 5 L19 12 L8 19 Z" fill="currentColor" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" />
      <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" />
    </svg>
  );
}

export function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 9 L8 9 L13 5 L13 19 L8 15 L4 15 Z" fill="currentColor" />
      {muted ? (
        <path d="M16 9 L21 14 M21 9 L16 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      ) : (
        <path d="M16 8.5 C18 10, 18 14, 16 15.5 M18.5 6 C22 9, 22 15, 18.5 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      )}
    </svg>
  );
}

export function FastIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 6 L12 12 L4 18 Z" fill="currentColor" opacity={on ? 1 : 0.85} />
      <path d="M12 6 L20 12 L12 18 Z" fill="currentColor" opacity={on ? 1 : 0.45} />
    </svg>
  );
}

export function Star({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={on ? 'tk-star on' : 'tk-star'}>
      {/* 海星 */}
      <path
        d="M12 2.5 C13 6.5, 14 8.5, 21 9.2 C16 12, 15.4 13.5, 17.6 21 C13.5 17, 10.5 17, 6.4 21 C8.6 13.5, 8 12, 3 9.2 C10 8.5, 11 6.5, 12 2.5 Z"
        fill={on ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function WaveIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2 15 C5 15, 6 8, 11 8 C15 8, 15 13, 12 13 C10 13, 10 11, 11.5 10.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M2 19 C6 19, 8 17, 12 17 C16 17, 18 19, 22 19" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
