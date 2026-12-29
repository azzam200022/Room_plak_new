import type { RoomGameType } from '../types';

export function GameEmblemSvg({
  type,
  className = 'h-12 w-12',
}: {
  type: RoomGameType;
  className?: string;
}) {
  if (type === 'shadow_threads') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <defs>
          <radialGradient id="stEmblemBg" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#3c1b70" />
            <stop offset="100%" stopColor="#14072c" />
          </radialGradient>
          <radialGradient id="stEmblemGold" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#fff4c4" />
            <stop offset="55%" stopColor="#e6b84d" />
            <stop offset="100%" stopColor="#9e6d1c" />
          </radialGradient>
        </defs>
        <rect
          x="3"
          y="3"
          width="58"
          height="58"
          rx="16"
          fill="url(#stEmblemBg)"
          stroke="rgba(245,198,84,0.65)"
          strokeWidth="1.6"
        />
        <circle cx="32" cy="32" r="22" fill="none" stroke="#d9aa4c" strokeWidth="1.3" opacity="0.85" />
        <circle cx="32" cy="32" r="15" fill="none" stroke="#f5d273" strokeWidth="1.15" opacity="0.78" />
        <circle cx="32" cy="32" r="8.5" fill="url(#stEmblemGold)" stroke="#fff4cc" strokeWidth="1.1" />
        {/* Bridges */}
        <line x1="32" y1="10" x2="32" y2="23.5" stroke="#fce6a2" strokeWidth="1.4" />
        <line x1="32" y1="40.5" x2="32" y2="54" stroke="#d9aa4c" strokeWidth="1.2" opacity="0.8" />
        <line x1="10" y1="32" x2="17" y2="32" stroke="#d9aa4c" strokeWidth="1.2" opacity="0.8" />
        <line x1="47" y1="32" x2="54" y2="32" stroke="#d9aa4c" strokeWidth="1.2" opacity="0.8" />
        {/* Corner mini home dots */}
        <circle cx="13" cy="13" r="4.5" fill="#2f9e4f" stroke="#86efac" strokeWidth="1" />
        <circle cx="51" cy="13" r="4.5" fill="#2b75b8" stroke="#93c5fd" strokeWidth="1" />
        <circle cx="13" cy="51" r="4.5" fill="#d49e2a" stroke="#fef08a" strokeWidth="1" />
        <circle cx="51" cy="51" r="4.5" fill="#c73636" stroke="#fca5a5" strokeWidth="1" />
        {/* Center eye/cloak sigil */}
        <path
          d="M25.5 32 Q32 26.8 38.5 32 Q32 37.2 25.5 32 Z"
          fill="#240e46"
          stroke="#fff6d6"
          strokeWidth="1.1"
        />
        <circle cx="32" cy="32" r="2.2" fill="#d8b4fe" />
        <circle cx="32" cy="32" r="1" fill="#1b0836" />
      </svg>
    );
  }

  if (type === 'chess') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="chessBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#312257" />
            <stop offset="100%" stopColor="#141029" />
          </linearGradient>
          <linearGradient id="chessGold" x1="0" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="55%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
          <linearGradient id="chessObsidian" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
        </defs>
        <rect x="3" y="3" width="58" height="58" rx="16" fill="url(#chessBg)" stroke="rgba(251,191,36,0.45)" strokeWidth="1.5" />
        {/* Perspective checkerboard floor */}
        <path d="M12 46 L52 46 L56 54 L8 54 Z" fill="#2a1c44" />
        <path d="M15 46 L23 46 L21 54 L11 54 Z" fill="#c084fc" opacity="0.28" />
        <path d="M31 46 L39 46 L39 54 L31 54 Z" fill="#c084fc" opacity="0.28" />
        <path d="M47 46 L52 46 L55 54 L47 54 Z" fill="#c084fc" opacity="0.28" />
        {/* Back Obsidian Queen silhouette */}
        <path
          d="M41 48 L47 48 L45 30 L48 22 L43 25 L41 19 L38 25 L34 22 L37 30 Z"
          fill="url(#chessObsidian)"
          stroke="rgba(226,232,240,0.4)"
          strokeWidth="1"
        />
        {/* Hero Gold King */}
        <rect x="24" y="10" width="3.5" height="9" rx="1.2" fill="url(#chessGold)" />
        <rect x="21.2" y="12.5" width="9" height="3.2" rx="1.2" fill="url(#chessGold)" />
        <path
          d="M19 20 C22 17, 30 17, 33 20 L30 27 L33 44 L36 48 L16 48 L19 44 L22 27 Z"
          fill="url(#chessGold)"
          stroke="#fef9c3"
          strokeOpacity="0.55"
          strokeWidth="1"
        />
        <rect x="14.5" y="47" width="23" height="4" rx="2" fill="#92400e" />
      </svg>
    );
  }

  if (type === 'domino') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="domBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0f4c3a" />
            <stop offset="100%" stopColor="#07251d" />
          </linearGradient>
          <linearGradient id="domIvory" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fffdf7" />
            <stop offset="100%" stopColor="#e5dbc5" />
          </linearGradient>
        </defs>
        <rect x="3" y="3" width="58" height="58" rx="16" fill="url(#domBg)" stroke="rgba(52,211,153,0.45)" strokeWidth="1.5" />
        {/* Back leaning tile */}
        <g transform="translate(32 32) rotate(14) translate(-32 -32)">
          <rect x="27" y="14" width="21" height="36" rx="4" fill="#d6ccb6" stroke="#92400e" strokeWidth="1" />
          <line x1="29" y1="32" x2="46" y2="32" stroke="#b45309" strokeWidth="1.5" />
        </g>
        {/* Front hero tile */}
        <g transform="translate(27 32) rotate(-10) translate(-27 -32)">
          <rect x="15" y="13" width="23" height="39" rx="5" fill="url(#domIvory)" stroke="#f59e0b" strokeWidth="1.4" />
          <rect x="15" y="48" width="23" height="4" rx="2" fill="#cbbba0" />
          <line x1="18" y1="32.5" x2="35" y2="32.5" stroke="#b45309" strokeWidth="2" strokeLinecap="round" />
          <circle cx="26.5" cy="32.5" r="2" fill="#f59e0b" />
          {/* Top 5 pips */}
          <circle cx="21" cy="19" r="2.1" fill="#be123c" />
          <circle cx="32" cy="19" r="2.1" fill="#be123c" />
          <circle cx="26.5" cy="23" r="2.1" fill="#be123c" />
          <circle cx="21" cy="27" r="2.1" fill="#be123c" />
          <circle cx="32" cy="27" r="2.1" fill="#be123c" />
          {/* Bottom 6 pips */}
          <circle cx="21" cy="37.5" r="2.1" fill="#1e293b" />
          <circle cx="32" cy="37.5" r="2.1" fill="#1e293b" />
          <circle cx="21" cy="42" r="2.1" fill="#1e293b" />
          <circle cx="32" cy="42" r="2.1" fill="#1e293b" />
          <circle cx="21" cy="46.5" r="2.1" fill="#1e293b" />
          <circle cx="32" cy="46.5" r="2.1" fill="#1e293b" />
        </g>
      </svg>
    );
  }

  if (type === 'uno') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <defs>
          <linearGradient id="unoBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1e1b4b" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
        </defs>
        <rect x="3" y="3" width="58" height="58" rx="16" fill="url(#unoBg)" stroke="rgba(167,139,250,0.45)" strokeWidth="1.5" />
        {/* Left Blue Card */}
        <g transform="translate(22 36) rotate(-18) translate(-22 -36)">
          <rect x="12" y="16" width="21" height="33" rx="4" fill="#2563eb" stroke="#f8fafc" strokeWidth="1.8" />
          <ellipse cx="22.5" cy="32.5" rx="7" ry="11" transform="rotate(-22 22.5 32.5)" fill="rgba(255,255,255,0.9)" />
        </g>
        {/* Right Yellow Card */}
        <g transform="translate(42 36) rotate(18) translate(-42 -36)">
          <rect x="31" y="16" width="21" height="33" rx="4" fill="#eab308" stroke="#f8fafc" strokeWidth="1.8" />
          <ellipse cx="41.5" cy="32.5" rx="7" ry="11" transform="rotate(-22 41.5 32.5)" fill="rgba(255,255,255,0.9)" />
        </g>
        {/* Center Crimson Card */}
        <rect x="21.5" y="13" width="22" height="35" rx="4.5" fill="#dc2626" stroke="#ffffff" strokeWidth="2" />
        <ellipse cx="32.5" cy="30.5" rx="7.8" ry="12.5" transform="rotate(-24 32.5 30.5)" fill="#ffffff" />
        <text
          x="32.5"
          y="34"
          textAnchor="middle"
          fontSize="12"
          fontWeight="900"
          fill="#dc2626"
          fontFamily="sans-serif"
        >
          +4
        </text>
      </svg>
    );
  }

  // snakes_ladders
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="snlBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1e2758" />
          <stop offset="100%" stopColor="#101433" />
        </linearGradient>
        <linearGradient id="snlLadder" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="58" height="58" rx="16" fill="url(#snlBg)" stroke="rgba(251,191,36,0.45)" strokeWidth="1.5" />
      {/* Mini ladder */}
      <g transform="rotate(24 41 32)">
        <line x1="36" y1="12" x2="36" y2="50" stroke="url(#snlLadder)" strokeWidth="3" strokeLinecap="round" />
        <line x1="46" y1="12" x2="46" y2="50" stroke="url(#snlLadder)" strokeWidth="3" strokeLinecap="round" />
        <line x1="36" y1="19" x2="46" y2="19" stroke="#fde68a" strokeWidth="2.4" />
        <line x1="36" y1="27" x2="46" y2="27" stroke="#fde68a" strokeWidth="2.4" />
        <line x1="36" y1="35" x2="46" y2="35" stroke="#fde68a" strokeWidth="2.4" />
        <line x1="36" y1="43" x2="46" y2="43" stroke="#fde68a" strokeWidth="2.4" />
      </g>
      {/* Friendly coiled emerald snake */}
      <path
        d="M21 20 C12 24, 14 34, 24 34 C33 34, 33 45, 22 49"
        fill="none"
        stroke="#22c55e"
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <circle cx="22" cy="19" r="6" fill="#16a34a" />
      <circle cx="20" cy="17.5" r="2" fill="#ffffff" />
      <circle cx="24.2" cy="17.5" r="2" fill="#ffffff" />
      <circle cx="20.4" cy="17.5" r="1" fill="#090d1a" />
      <circle cx="24.6" cy="17.5" r="1" fill="#090d1a" />
      {/* Mini 3D Ivory Die */}
      <rect x="35" y="37" width="16" height="16" rx="4" fill="#fffdf7" stroke="#f59e0b" strokeWidth="1.4" />
      <circle cx="39.5" cy="41.5" r="1.6" fill="#b91c1c" />
      <circle cx="46.5" cy="41.5" r="1.6" fill="#b91c1c" />
      <circle cx="43" cy="45" r="1.6" fill="#b91c1c" />
      <circle cx="39.5" cy="48.5" r="1.6" fill="#b91c1c" />
      <circle cx="46.5" cy="48.5" r="1.6" fill="#b91c1c" />
    </svg>
  );
}
