import React from 'react';
import type { HeroClassId } from './types.ts';

export const SymphonyRaidEmblemSvg: React.FC<{ className?: string }> = ({
  className = 'w-16 h-16',
}) => (
  <svg
    viewBox="0 0 96 96"
    className={className}
    fill="none"
    aria-hidden="true"
  >
    {/* Outer obsidian & double brushed-brass rose window bezel */}
    <circle cx="48" cy="48" r="44" fill="#0B101D" stroke="#D4A359" strokeWidth="2.2" />
    <circle
      cx="48"
      cy="48"
      r="38.5"
      stroke="#F59E0B"
      strokeOpacity="0.48"
      strokeWidth="1.2"
      strokeDasharray="4 3"
    />
    {/* 7-Pipe Gothic Sanctuary Organ Silhouette */}
    <g fill="#D4A359" opacity="0.9">
      <rect x="31" y="34" width="3.2" height="26" rx="1.2" />
      <rect x="36.2" y="27" width="3.4" height="33" rx="1.2" />
      <rect x="41.6" y="21" width="3.8" height="39" rx="1.4" />
      <rect x="46" y="15" width="4" height="45" rx="1.5" fill="#FEF08A" />
      <rect x="50.6" y="21" width="3.8" height="39" rx="1.4" />
      <rect x="56.4" y="27" width="3.4" height="33" rx="1.2" />
      <rect x="61.8" y="34" width="3.2" height="26" rx="1.2" />
    </g>
    {/* Gothic Cathedral Pointed Arch */}
    <path
      d="M24 66C24 44 35 28 48 18C61 28 72 44 72 66"
      stroke="#FDE68A"
      strokeWidth="2"
      strokeLinecap="round"
    />
    {/* Four Quartet Specialist Gems */}
    <polygon points="48,50 54,58 48,66 42,58" fill="#1E293B" stroke="#FEF08A" strokeWidth="1.8" />
    <circle cx="24" cy="66" r="4.2" fill="#F59E0B" stroke="#0B101D" strokeWidth="1.2" />
    <circle cx="72" cy="66" r="4.2" fill="#38BDF8" stroke="#0B101D" strokeWidth="1.2" />
    <circle cx="36" cy="74" r="3.8" fill="#10B981" stroke="#0B101D" strokeWidth="1.2" />
    <circle cx="60" cy="74" r="3.8" fill="#F43F5E" stroke="#0B101D" strokeWidth="1.2" />
    {/* Lower Measure Pedestal */}
    <path d="M26 66Q48 80 70 66" stroke="#94A3B8" strokeOpacity="0.6" strokeWidth="1.4" />
  </svg>
);

export const HeroClassIconSvg: React.FC<{
  heroClass: HeroClassId;
  className?: string;
}> = ({ heroClass, className = 'w-5 h-5' }) => {
  if (heroClass === 'bastion') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <path
          d="M12 2L20 5.5V12C20 16.9 16.5 20.5 12 22C7.5 20.5 4 16.9 4 12V5.5L12 2Z"
          fill="#2C1606"
          stroke="#F59E0B"
          strokeWidth="1.8"
        />
        <path
          d="M12 4.8L17.2 7.2V11.8C17.2 15.2 14.9 17.8 12 19"
          stroke="#FDE68A"
          strokeOpacity="0.55"
          strokeWidth="1.1"
        />
        <path d="M12 6.2V17.5M8.2 10.5H15.8" stroke="#FEF3C7" strokeWidth="1.9" strokeLinecap="round" />
      </svg>
    );
  }
  if (heroClass === 'marksman') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" fill="#082032" stroke="#0284C7" strokeOpacity="0.5" strokeWidth="1.2" />
        <path
          d="M6.2 4.5C13.8 5.8 18.2 10.2 19.5 17.8"
          stroke="#38BDF8"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <line x1="6.2" y1="4.5" x2="19.5" y2="17.8" stroke="#BAE6FD" strokeOpacity="0.75" strokeWidth="1.1" />
        <line x1="5.2" y1="18.8" x2="18.2" y2="5.8" stroke="#F0F9FF" strokeWidth="2" strokeLinecap="round" />
        <polyline
          points="13.5,5.8 18.2,5.8 18.2,10.5"
          stroke="#38BDF8"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (heroClass === 'cantor') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#052E24" stroke="#10B981" strokeWidth="1.8" />
        <circle cx="12" cy="10.2" r="3.8" stroke="#A7F3D0" strokeWidth="1.6" />
        <line x1="12" y1="6.4" x2="12" y2="19.2" stroke="#ECFDF5" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="9" y1="15.2" x2="15" y2="15.2" stroke="#6EE7B7" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <polygon
        points="12,2 21,12 12,22 3,12"
        fill="#3B0718"
        stroke="#F43F5E"
        strokeWidth="1.8"
      />
      <circle cx="12" cy="12" r="6.2" stroke="#FDA4AF" strokeOpacity="0.65" strokeWidth="1.1" />
      <polygon points="12,6.2 16.8,12 12,17.8 7.2,12" fill="#FB7185" stroke="#FFF1F2" strokeWidth="1" />
    </svg>
  );
};

export const VitalityPipSvg: React.FC<{
  state: 'full' | 'damaged' | 'empty';
  color: string;
}> = ({ state, color }) => (
  <svg viewBox="0 0 18 18" className="w-3.5 h-3.5 shrink-0" fill="none" aria-hidden="true">
    <polygon
      points="9,1.4 16,5.8 16,12.2 9,16.6 2,12.2 2,5.8"
      fill={state === 'full' ? color : state === 'damaged' ? '#273449' : '#090E1A'}
      stroke={state === 'empty' ? '#475569' : color}
      strokeWidth="1.6"
    />
    {state === 'full' && (
      <polyline points="5.2,6.8 9,4 12.8,6.8" stroke="#FFFFFF" strokeOpacity="0.72" strokeWidth="1.2" />
    )}
    {state === 'damaged' && (
      <line x1="5" y1="13" x2="13" y2="5" stroke={color} strokeWidth="1.5" />
    )}
  </svg>
);
