import React from 'react';

/**
 * Hero editorial illustration: voice waves guiding a minimal browser canvas.
 */
export function HeroVoiceBrowserIllustration({ className = '' }) {
  return (
    <svg
      viewBox="0 0 320 210"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Warm paper backdrop card */}
      <rect x="28" y="20" width="264" height="168" rx="14" fill="#F3F1EB" stroke="#DFDBD1" strokeWidth="1.5" />

      {/* Browser window */}
      <rect x="48" y="36" width="224" height="136" rx="10" fill="#FFFFFF" stroke="#1E211E" strokeWidth="1.5" />
      <line x1="48" y1="60" x2="272" y2="60" stroke="#E5E1D8" strokeWidth="1.25" />

      {/* Window dots */}
      <circle cx="62" cy="48" r="3" fill="#D5D0C5" />
      <circle cx="73" cy="48" r="3" fill="#D5D0C5" />
      <circle cx="84" cy="48" r="3" fill="#364B3B" />

      {/* Address pill */}
      <rect x="98" y="42" width="124" height="12" rx="6" fill="#F3F1EB" />
      <line x1="108" y1="48" x2="178" y2="48" stroke="#9B9E98" strokeWidth="1.5" strokeLinecap="round" />

      {/* Editorial document lines inside browser */}
      <rect x="66" y="76" width="96" height="10" rx="3" fill="#EBF0EC" />
      <line x1="66" y1="98" x2="196" y2="98" stroke="#1E211E" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="66" y1="110" x2="174" y2="110" stroke="#9B9E98" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="66" y1="122" x2="152" y2="122" stroke="#C5C2B8" strokeWidth="1.5" strokeLinecap="round" />

      {/* Active result card inside browser */}
      <rect x="66" y="136" width="188" height="22" rx="6" fill="#FAF9F6" stroke="#C8D6CB" strokeWidth="1.25" />
      <circle cx="79" cy="147" r="4" fill="#364B3B" />
      <line x1="90" y1="147" x2="162" y2="147" stroke="#364B3B" strokeWidth="1.5" strokeLinecap="round" />

      {/* Floating voice badge */}
      <g>
        <rect x="198" y="76" width="66" height="44" rx="10" fill="#364B3B" />
        <line x1="214" y1="94" x2="214" y2="102" stroke="#FAF9F6" strokeWidth="2" strokeLinecap="round" />
        <line x1="222" y1="88" x2="222" y2="108" stroke="#FAF9F6" strokeWidth="2" strokeLinecap="round" />
        <line x1="230" y1="84" x2="230" y2="112" stroke="#FAF9F6" strokeWidth="2" strokeLinecap="round" />
        <line x1="238" y1="90" x2="238" y2="106" stroke="#FAF9F6" strokeWidth="2" strokeLinecap="round" />
        <line x1="246" y1="95" x2="246" y2="101" stroke="#FAF9F6" strokeWidth="2" strokeLinecap="round" />
      </g>

      {/* Subtle cursor arrow pointing to active row */}
      <path
        d="M236 144L244 162L247.5 154.5L255 151L236 144Z"
        fill="#1E211E"
        stroke="#FAF9F6"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Editorial illustration for idle browser context & results empty state.
 */
export function BrowserWorkspaceIllustration({ className = '' }) {
  return (
    <svg
      viewBox="0 0 180 112"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="16" y="18" width="148" height="82" rx="10" fill="#F3F1EB" stroke="#DFDBD1" strokeWidth="1.25" />
      <rect x="28" y="10" width="124" height="78" rx="9" fill="#FFFFFF" stroke="#C8C3B8" strokeWidth="1.25" />
      <line x1="28" y1="28" x2="152" y2="28" stroke="#E5E1D8" strokeWidth="1.25" />
      <rect x="38" y="16" width="32" height="6" rx="3" fill="#EBF0EC" />
      <rect x="75" y="16" width="24" height="6" rx="3" fill="#F3F1EB" />
      <circle cx="48" cy="46" r="8" fill="#EBF0EC" stroke="#364B3B" strokeWidth="1.25" />
      <path d="M45 46L47.5 48.5L51.5 43.5" stroke="#364B3B" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="65" y1="43" x2="132" y2="43" stroke="#1E211E" strokeWidth="1.4" strokeLinecap="round" />
      <line x1="65" y1="51" x2="112" y2="51" stroke="#A3A6A0" strokeWidth="1.4" strokeLinecap="round" />
      <rect x="40" y="64" width="100" height="12" rx="4" fill="#FAF9F6" stroke="#E5E1D8" strokeWidth="1.2" />
      <line x1="48" y1="70" x2="108" y2="70" stroke="#8C9089" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Editorial illustration for voice & productivity pipeline empty state.
 */
export function VoiceFlowIllustration({ className = '' }) {
  return (
    <svg
      viewBox="0 0 160 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="38" cy="48" r="18" fill="#EBF0EC" stroke="#364B3B" strokeWidth="1.25" />
      <rect x="34" y="39" width="8" height="13" rx="4" stroke="#364B3B" strokeWidth="1.35" />
      <path d="M30 48C30 52.4183 33.5817 56 38 56C42.4183 56 46 52.4183 46 48" stroke="#364B3B" strokeWidth="1.35" strokeLinecap="round" />
      <path d="M62 48H84" stroke="#C8C3B8" strokeWidth="1.35" strokeDasharray="3 3" strokeLinecap="round" />
      <rect x="90" y="26" width="52" height="44" rx="8" fill="#FFFFFF" stroke="#C8C3B8" strokeWidth="1.25" />
      <line x1="100" y1="39" x2="132" y2="39" stroke="#364B3B" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="100" y1="48" x2="126" y2="48" stroke="#9B9E98" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="100" y1="57" x2="118" y2="57" stroke="#C8C3B8" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
