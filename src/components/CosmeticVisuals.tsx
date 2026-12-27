import { Check, Crown, Diamond, Flame, Shield, Star } from 'lucide-react';
import { findCosmeticItem } from '../data/cosmeticsRegistry';
import { getLiveRoomThemesCatalog, ROOM_THEMES_CATALOG } from '../data/themesRegistry';
import type { RoomThemeItem } from '../types';

export function UserVerifyBadge({
  badgeId,
  size = 'sm',
  className = '',
}: {
  badgeId?: string;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}) {
  const item = findCosmeticItem(badgeId);
  if (!item || item.category !== 'verify_badge') return null;

  const sizeClass =
    size === 'xs'
      ? 'h-3.5 w-3.5'
      : size === 'md'
        ? 'h-5 w-5'
        : 'h-4 w-4';
  const iconClass =
    size === 'xs'
      ? 'h-2 w-2'
      : size === 'md'
        ? 'h-3 w-3'
        : 'h-2.5 w-2.5';

  const Icon =
    item.badgeKind === 'crown'
      ? Crown
      : item.badgeKind === 'diamond'
        ? Diamond
        : item.badgeKind === 'shield'
          ? Shield
          : item.badgeKind === 'flame'
            ? Flame
            : item.badgeKind === 'star'
              ? Star
              : Check;

  const isRoyalBadge =
    item.id === 'badge_verified_gold' ||
    item.badgeKind === 'crown' ||
    item.badgeKind === 'diamond' ||
    item.badgeKind === 'flame';

  const isAnimated = Boolean(item.isAnimated || item.badgeAnimation);
  const animKind = item.badgeAnimation;

  if (item.badgeImageUrl) {
    return (
      <span className={`relative inline-flex shrink-0 items-center justify-center ${sizeClass} ${className}`}>
        {isAnimated && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[2px] rounded-full opacity-80 animate-spin"
            style={{
              background: `conic-gradient(from 0deg, transparent, ${item.accentHex}, #ffffff, transparent)`,
              animationDuration: '3.2s',
            }}
          />
        )}
        <img
          src={item.badgeImageUrl}
          alt={item.name}
          title={item.name}
          className={`relative z-[1] h-full w-full rounded-full object-contain drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)] ${
            isRoyalBadge ? 'royal-crest-glow' : ''
          }`}
        />
      </span>
    );
  }

  return (
    <span
      title={item.name}
      aria-label={item.name}
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${sizeClass} ${className}`}
    >
      {isAnimated && animKind === 'rainbow' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[2.5px] rounded-full animate-spin"
          style={{
            background: 'conic-gradient(from 0deg, #f43f5e, #f59e0b, #22c55e, #06b6d4, #8b5cf6, #ec4899, #f43f5e)',
            animationDuration: '2.4s',
          }}
        />
      )}
      {isAnimated && animKind === 'pulse_ring' && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[2px] rounded-full animate-ping opacity-55"
            style={{ backgroundColor: item.accentHex, animationDuration: '1.9s' }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[1.5px] rounded-full animate-spin opacity-90"
            style={{
              background: `conic-gradient(from 0deg, transparent 0deg, ${item.accentHex} 90deg, #fff 130deg, transparent 190deg)`,
              animationDuration: '2.8s',
            }}
          />
        </>
      )}
      {isAnimated && (animKind === 'shimmer' || (!animKind && isAnimated)) && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[2px] rounded-full animate-spin opacity-85"
          style={{
            background: `conic-gradient(from 0deg, transparent, ${item.accentHex}, #ffffff, transparent)`,
            animationDuration: '2.6s',
          }}
        />
      )}
      {isAnimated && animKind === 'sparkle' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[2.5px] rounded-full animate-pulse opacity-85"
          style={{
            boxShadow: `0 0 10px ${item.accentHex}, 0 0 4px #ffffff`,
          }}
        />
      )}
      <span
        className={`relative z-[1] inline-flex h-full w-full items-center justify-center rounded-full ${
          isRoyalBadge || isAnimated
            ? 'royal-badge-sheen royal-crest-glow ring-1 ring-amber-100/70 shadow-[0_0_10px_rgba(251,191,36,0.52)]'
            : 'shadow-[0_1px_6px_rgba(0,0,0,0.45)]'
        } ${animKind === 'sparkle' ? 'animate-pulse' : ''}`}
        style={{
          background: item.badgeBg || item.accentHex,
          color: item.badgeColor || '#ffffff',
        }}
      >
        <Icon className={`${iconClass} stroke-[2.8]`} aria-hidden="true" />
      </span>
    </span>
  );
}

export function getChatFrameStyle(chatFrameId?: string): React.CSSProperties | undefined {
  const item = findCosmeticItem(chatFrameId);
  if (!item || item.category !== 'chat_frame') return undefined;
  return {
    background: item.bubbleBg,
    border: item.bubbleBorder,
    boxShadow: item.bubbleShadow,
  };
}

export function getChatWallpaperStyle(wallpaperId?: string): {
  style?: React.CSSProperties;
  imageUrl?: string;
  animatedVariant?: RoomThemeItem['animatedVariant'];
  gradientCss?: string;
} {
  if (!wallpaperId) return {};
  const item = findCosmeticItem(wallpaperId);
  if (item && item.category === 'chat_wallpaper') {
    if (item.imageUrl) {
      return { imageUrl: item.imageUrl };
    }
    return item.wallpaperCss ? { style: { background: item.wallpaperCss } } : {};
  }
  const theme =
    getLiveRoomThemesCatalog().find((t) => t.id === wallpaperId) ??
    ROOM_THEMES_CATALOG.find((t) => t.id === wallpaperId);
  if (theme) {
    if (theme.isAnimated && theme.animatedVariant) {
      return { animatedVariant: theme.animatedVariant, gradientCss: theme.gradientCss };
    }
    if (theme.imageUrl) {
      return { imageUrl: theme.imageUrl, gradientCss: theme.gradientCss };
    }
    return theme.gradientCss ? { style: { background: theme.gradientCss } } : {};
  }
  return {};
}

export function isVideoAssetUrl(url?: string): boolean {
  if (!url) return false;
  return /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url.trim());
}

export function isEmojiOnlyReaction(text?: string): boolean {
  if (!text) return false;
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 24) return false;
  // Exclude plain ASCII/Arabic letters and digits
  if (/[a-zA-Z0-9\u0600-\u06FF]/.test(trimmed)) return false;
  // Require at least one pictograph / emoji symbol
  return /[\p{Extended_Pictographic}\p{Emoji_Presentation}]/u.test(trimmed);
}

/**
 * Overlay component that renders an avatar frame's image, video, or luxury animated SVG shape
 * precisely centered around a circular avatar of any size.
 */
export function AnimatedAvatarFrameOverlay({
  frameItem,
  centerClass = 'left-1/2 top-1/2',
  sizePercent = 132,
  zIndexClass = 'z-[5]',
}: {
  frameItem?: import('../types').CosmeticItem | null;
  centerClass?: string;
  sizePercent?: number;
  zIndexClass?: string;
}) {
  if (!frameItem || frameItem.category !== 'avatar_frame') return null;

  const videoUrl = frameItem.frameVideoUrl?.trim() || (isVideoAssetUrl(frameItem.frameImageUrl) ? frameItem.frameImageUrl?.trim() : '');
  const imageUrl = !videoUrl && frameItem.frameImageUrl?.trim() ? frameItem.frameImageUrl.trim() : '';
  const sizePxStyle: React.CSSProperties = {
    width: `${sizePercent}%`,
    height: `${sizePercent}%`,
  };

  if (videoUrl) {
    const useScreenRing = (frameItem.frameFit ?? 'screen_ring') === 'screen_ring';
    return (
      <video
        src={videoUrl}
        autoPlay
        loop
        muted
        playsInline
        disablePictureInPicture
        aria-hidden="true"
        style={sizePxStyle}
        className={`pointer-events-none absolute ${centerClass} ${zIndexClass} aspect-square max-w-none -translate-x-1/2 -translate-y-1/2 rounded-full ${
          useScreenRing
            ? 'object-cover object-center frame-video-screen-ring'
            : 'object-contain object-center drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)]'
        }`}
      />
    );
  }

  if (imageUrl) {
    const accent = frameItem.accentHex || '#F5C451';
    const isRoyalAnimated = Boolean(
      frameItem.isAnimated || imageUrl.includes('/assets/frames/')
    );
    const imgSizeStyle: React.CSSProperties =
      frameItem.frameFit === 'contain' || imageUrl.includes('/assets/frames/')
        ? {
            width: `${Math.max(sizePercent, 168)}%`,
            height: `${Math.max(sizePercent, 168)}%`,
          }
        : sizePxStyle;

    if (!isRoyalAnimated) {
      return (
        <img
          src={imageUrl}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          draggable={false}
          style={imgSizeStyle}
          className={`pointer-events-none absolute ${centerClass} ${zIndexClass} aspect-square max-w-none -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.55)]`}
        />
      );
    }

    return (
      <BespokeRoyalFrameOverlay
        frameId={frameItem.id}
        imageUrl={imageUrl}
        accent={accent}
        centerClass={centerClass}
        zIndexClass={zIndexClass}
        imgSizeStyle={imgSizeStyle}
      />
    );
  }

  const anim = frameItem.frameAnimation;
  if (!anim) return null;

  const accent = frameItem.accentHex || '#F5C451';
  const overlayStyle: React.CSSProperties = {
    width: `${Math.max(sizePercent, 146)}%`,
    height: `${Math.max(sizePercent, 146)}%`,
  };

  if (anim === 'wings') {
    return (
      <svg
        viewBox="0 0 120 120"
        fill="none"
        aria-hidden="true"
        style={{ ...overlayStyle, filter: `drop-shadow(0 0 8px ${accent}99)` }}
        className={`anim-frame-wings pointer-events-none absolute ${centerClass} ${zIndexClass} max-w-none`}
      >
        {/* Left & Right Golden Celestial Wings */}
        <path
          d="M24 58C10 50 4 36 8 24C16 32 24 36 31 44C20 42 13 38 9 34C14 44 21 51 28 56Z"
          fill="#fef08a"
          stroke="#d97706"
          strokeWidth="1.2"
        />
        <path
          d="M23 64C12 62 6 54 6 45C13 51 20 55 27 59Z"
          fill="#f59e0b"
          fillOpacity="0.9"
        />
        <path
          d="M96 58C110 50 116 36 112 24C104 32 96 36 89 44C100 42 107 38 111 34C106 44 99 51 92 56Z"
          fill="#fef08a"
          stroke="#d97706"
          strokeWidth="1.2"
        />
        <path
          d="M97 64C108 62 114 54 114 45C107 51 100 55 93 59Z"
          fill="#f59e0b"
          fillOpacity="0.9"
        />
        {/* Royal Crown Crest */}
        <path
          d="M44 24L48 12L55 19L60 8L65 19L72 12L76 24Z"
          fill="#fde047"
          stroke="#92400e"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <circle cx="60" cy="8" r="2.2" fill="#fffbeb" className="anim-frame-star" />
        {/* Ornate Double Rim */}
        <circle cx="60" cy="60" r="39" stroke="#fde047" strokeWidth="2.4" />
        <circle cx="60" cy="60" r="43" stroke="#f59e0b" strokeWidth="1" strokeDasharray="5 4" />
      </svg>
    );
  }

  if (anim === 'flame') {
    return (
      <div
        aria-hidden="true"
        style={overlayStyle}
        className={`pointer-events-none absolute ${centerClass} ${zIndexClass} max-w-none -translate-x-1/2 -translate-y-1/2`}
      >
        <svg
          viewBox="0 0 120 120"
          fill="none"
          style={{ filter: 'drop-shadow(0 0 10px rgba(249,115,22,0.85))' }}
          className="anim-frame-flame absolute left-1/2 top-1/2 h-full w-full"
        >
          <circle cx="60" cy="60" r="41" stroke="#f97316" strokeWidth="3.2" strokeOpacity="0.85" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <path
              key={deg}
              transform={`rotate(${deg} 60 60)`}
              d="M54 20C55 11 60 5 61 4C63 10 68 12 66 20C63 17 58 17 54 20Z"
              fill={deg % 90 === 0 ? '#fef08a' : '#fb923c'}
            />
          ))}
        </svg>
        <svg
          viewBox="0 0 120 120"
          fill="none"
          className="anim-frame-spin-rev absolute left-1/2 top-1/2 h-[92%] w-[92%]"
        >
          <circle
            cx="60"
            cy="60"
            r="41"
            stroke="#fde047"
            strokeWidth="1.6"
            strokeDasharray="16 14"
            strokeLinecap="round"
          />
        </svg>
      </div>
    );
  }

  if (anim === 'prism') {
    return (
      <div
        aria-hidden="true"
        style={overlayStyle}
        className={`pointer-events-none absolute ${centerClass} ${zIndexClass} max-w-none -translate-x-1/2 -translate-y-1/2`}
      >
        <svg
          viewBox="0 0 120 120"
          fill="none"
          style={{ filter: 'drop-shadow(0 0 9px rgba(103,232,249,0.85))' }}
          className="anim-frame-spin-slow absolute left-1/2 top-1/2 h-full w-full"
        >
          <polygon
            points="60,8 97,23 112,60 97,97 60,112 23,97 8,60 23,23"
            stroke="#a5f3fc"
            strokeWidth="2.1"
          />
          <polygon
            points="60,12 94,26 108,60 94,94 60,108 26,94 12,60 26,26"
            stroke="#c084fc"
            strokeWidth="1.2"
            transform="rotate(22.5 60 60)"
          />
          {[0, 90, 180, 270].map((deg) => (
            <polygon
              key={deg}
              transform={`rotate(${deg} 60 60)`}
              points="60,2 65,10 60,18 55,10"
              fill="#e0f2fe"
              stroke="#38bdf8"
              strokeWidth="1"
            />
          ))}
        </svg>
        <circle className="hidden" />
        <span className="anim-frame-star absolute left-[18%] top-[18%] h-1.5 w-1.5 rounded-full bg-white shadow-[0_0_8px_#67e8f9]" />
        <span className="anim-frame-star absolute right-[16%] bottom-[20%] h-1.5 w-1.5 rounded-full bg-cyan-200 shadow-[0_0_8px_#a855f7]" />
      </div>
    );
  }

  if (anim === 'celestial') {
    return (
      <div
        aria-hidden="true"
        style={overlayStyle}
        className={`pointer-events-none absolute ${centerClass} ${zIndexClass} max-w-none -translate-x-1/2 -translate-y-1/2`}
      >
        <svg
          viewBox="0 0 120 120"
          fill="none"
          style={{ filter: 'drop-shadow(0 0 10px rgba(245,158,11,0.9))' }}
          className="anim-frame-spin-slow absolute left-1/2 top-1/2 h-full w-full"
        >
          <circle cx="60" cy="60" r="39" stroke="#fef08a" strokeWidth="2.6" />
          {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
            <polygon
              key={deg}
              transform={`rotate(${deg} 60 60)`}
              points={deg % 60 === 0 ? '60,4 64,20 56,20' : '60,11 62.5,20 57.5,20'}
              fill={deg % 60 === 0 ? '#fde047' : '#f59e0b'}
            />
          ))}
        </svg>
        <svg
          viewBox="0 0 120 120"
          fill="none"
          className="anim-frame-spin-rev absolute left-1/2 top-1/2 h-[88%] w-[88%]"
        >
          <circle cx="60" cy="60" r="42" stroke="#fffbeb" strokeWidth="1.2" strokeDasharray="3 7" />
        </svg>
      </div>
    );
  }

  if (anim === 'aurora') {
    return (
      <div
        aria-hidden="true"
        style={overlayStyle}
        className={`pointer-events-none absolute ${centerClass} ${zIndexClass} max-w-none -translate-x-1/2 -translate-y-1/2`}
      >
        <svg
          viewBox="0 0 120 120"
          fill="none"
          style={{ filter: 'drop-shadow(0 0 10px rgba(192,132,252,0.85))' }}
          className="anim-frame-spin absolute left-1/2 top-1/2 h-full w-full"
        >
          <defs>
            <linearGradient id="auroraGradA" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f5d0fe" />
              <stop offset="50%" stopColor="#a855f7" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
          </defs>
          <ellipse cx="60" cy="60" rx="46" ry="37" stroke="url(#auroraGradA)" strokeWidth="2.4" />
          <ellipse
            cx="60"
            cy="60"
            rx="46"
            ry="37"
            stroke="#e879f9"
            strokeWidth="1.5"
            transform="rotate(90 60 60)"
            strokeOpacity="0.8"
          />
          <circle cx="14" cy="60" r="3" fill="#fff" />
          <circle cx="106" cy="60" r="2.5" fill="#7dd3fc" />
        </svg>
      </div>
    );
  }

  if (anim === 'imperial') {
    return (
      <div
        aria-hidden="true"
        style={overlayStyle}
        className={`pointer-events-none absolute ${centerClass} ${zIndexClass} max-w-none -translate-x-1/2 -translate-y-1/2`}
      >
        <svg
          viewBox="0 0 120 120"
          fill="none"
          style={{ filter: 'drop-shadow(0 0 12px rgba(253,224,71,0.92))' }}
          className="anim-frame-spin-slow absolute left-1/2 top-1/2 h-full w-full"
        >
          <circle cx="60" cy="60" r="41" stroke="#fde047" strokeWidth="2.8" />
          <circle cx="60" cy="60" r="45" stroke="#a855f7" strokeWidth="1.8" strokeDasharray="16 8" />
          {[0, 90, 180, 270].map((deg) => (
            <polygon
              key={deg}
              transform={`rotate(${deg} 60 60)`}
              points="60,7 65,17 60,23 55,17"
              fill="#fef08a"
              stroke="#92400e"
              strokeWidth="1"
            />
          ))}
        </svg>
        <svg
          viewBox="0 0 120 120"
          fill="none"
          className="anim-frame-wings absolute left-1/2 top-1/2 h-full w-full"
        >
          <path
            d="M40 23L45 9L54 18L60 5L66 18L75 9L80 23Z"
            fill="#fde047"
            stroke="#92400e"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <circle cx="60" cy="14" r="2.6" fill="#a855f7" />
          <circle cx="50" cy="17" r="1.8" fill="#fef9c3" className="anim-frame-star" />
          <circle cx="70" cy="17" r="1.8" fill="#fef9c3" className="anim-frame-star" />
        </svg>
      </div>
    );
  }

  if (anim === 'dragon') {
    return (
      <div
        aria-hidden="true"
        style={overlayStyle}
        className={`pointer-events-none absolute ${centerClass} ${zIndexClass} max-w-none -translate-x-1/2 -translate-y-1/2`}
      >
        <svg
          viewBox="0 0 120 120"
          fill="none"
          style={{ filter: 'drop-shadow(0 0 11px rgba(251,146,60,0.9))' }}
          className="anim-frame-spin absolute left-1/2 top-1/2 h-full w-full"
        >
          <defs>
            <linearGradient id="dragonArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#dc2626" />
            </linearGradient>
          </defs>
          <path
            d="M18 60A42 42 0 0 1 86 27L92 20L88 33"
            stroke="url(#dragonArcGrad)"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path
            d="M102 60A42 42 0 0 1 34 93L28 100L32 87"
            stroke="url(#dragonArcGrad)"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <circle cx="88" cy="24" r="3" fill="#fef08a" className="anim-frame-star" />
          <circle cx="32" cy="96" r="3" fill="#fef08a" className="anim-frame-star" />
        </svg>
        <svg
          viewBox="0 0 120 120"
          fill="none"
          className="anim-frame-spin-rev absolute left-1/2 top-1/2 h-[92%] w-[92%]"
        >
          <circle cx="60" cy="60" r="41" stroke="#fde047" strokeWidth="1.4" strokeDasharray="6 10" />
        </svg>
      </div>
    );
  }

  // Default: 'spin' (Emerald Dragon / Sovereign Orbit)
  return (
    <div
      aria-hidden="true"
      style={overlayStyle}
      className={`pointer-events-none absolute ${centerClass} ${zIndexClass} max-w-none -translate-x-1/2 -translate-y-1/2`}
    >
      <svg
        viewBox="0 0 120 120"
        fill="none"
        style={{ filter: `drop-shadow(0 0 9px ${accent}bb)` }}
        className="anim-frame-spin absolute left-1/2 top-1/2 h-full w-full"
      >
        <circle cx="60" cy="60" r="41" stroke={accent} strokeWidth="2.8" strokeDasharray="28 14" strokeLinecap="round" />
        <circle cx="60" cy="60" r="45" stroke="#fde047" strokeWidth="1.4" strokeDasharray="10 22" strokeLinecap="round" />
        {[0, 120, 240].map((deg) => (
          <g key={deg} transform={`rotate(${deg} 60 60)`}>
            <polygon points="60,8 64.5,16 60,21 55.5,16" fill="#fef08a" stroke={accent} strokeWidth="1" />
          </g>
        ))}
      </svg>
    </div>
  );
}

/* ─── Pure SVG Shape Primitives for Signature Frame Animations ─── */
function HeartGlyph({ fill, glow, className = '', style }: { fill: string; glow: string; className?: string; style?: React.CSSProperties }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      style={{ filter: `drop-shadow(0 0 5px ${glow})`, ...style }}
    >
      <path
        d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
        fill={fill}
      />
      <ellipse cx="8" cy="7.5" rx="2" ry="1.1" fill="#ffffff" fillOpacity="0.65" transform="rotate(-25 8 7.5)" />
    </svg>
  );
}

function StarSpark({ fill = '#fffbeb', glow, className = '', style }: { fill?: string; glow: string; className?: string; style?: React.CSSProperties }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className={className}
      style={{ filter: `drop-shadow(0 0 6px ${glow})`, ...style }}
    >
      <path d="M10 0 L12 7.6 L20 10 L12 12.4 L10 20 L8 12.4 L0 10 L8 7.6 Z" fill={fill} />
    </svg>
  );
}

function DiamondGem({ fill, stroke, glow, className = '', style }: { fill: string; stroke: string; glow: string; className?: string; style?: React.CSSProperties }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      style={{ filter: `drop-shadow(0 0 6px ${glow})`, ...style }}
    >
      <polygon points="12,1 21,9 12,23 3,9" fill={fill} stroke={stroke} strokeWidth="1.2" />
      <polygon points="12,1 16,9 12,23 8,9" fill="#ffffff" fillOpacity="0.32" />
      <line x1="3" y1="9" x2="21" y2="9" stroke="#ffffff" strokeOpacity="0.65" strokeWidth="0.9" />
    </svg>
  );
}

function FlappingButterfly({ primary, secondary, className = '', style }: { primary: string; secondary: string; className?: string; style?: React.CSSProperties }) {
  return (
    <div className={className} style={style}>
      <svg
        viewBox="0 0 28 24"
        className="sig-butterfly-wing-flap h-full w-full"
        style={{ filter: `drop-shadow(0 0 6px ${primary})` }}
      >
        <path d="M14 12C9 4 2 2 2 8C2 12 7 13 14 12Z" fill={primary} fillOpacity="0.92" />
        <path d="M14 12C8 13 4 17 6 21C8 23 12 19 14 12Z" fill={secondary} fillOpacity="0.88" />
        <path d="M14 12C19 4 26 2 26 8C26 12 21 13 14 12Z" fill={primary} fillOpacity="0.92" />
        <path d="M14 12C20 13 24 17 22 21C20 23 16 19 14 12Z" fill={secondary} fillOpacity="0.88" />
        <circle cx="14" cy="11" r="1.4" fill="#fffbeb" />
      </svg>
    </div>
  );
}

function BespokeRoyalFrameOverlay({
  frameId,
  imageUrl,
  accent,
  centerClass,
  zIndexClass,
  imgSizeStyle,
}: {
  frameId: string;
  imageUrl: string;
  accent: string;
  centerClass: string;
  zIndexClass: string;
  imgSizeStyle: React.CSSProperties;
}) {
  const wrapClass = `pointer-events-none absolute ${centerClass} ${zIndexClass} aspect-square max-w-none -translate-x-1/2 -translate-y-1/2`;

  // 1) Fire Dragon — Head turns fiercely left & breathes roaring inferno cone from its jaw
  if (frameId === 'frame_fire_dragon_crown') {
    return (
      <div aria-hidden="true" style={imgSizeStyle} className={wrapClass}>
        {/* Pulsing inferno aura behind the crown & flames */}
        <span
          className="anim-frame-aura-pulse absolute left-1/2 top-[56%] h-[78%] w-[78%] rounded-full border-2 border-orange-500/80"
          style={{ boxShadow: '0 0 22px rgba(239,68,68,0.75), inset 0 0 18px rgba(249,115,22,0.5)' }}
        />
        {/* Turning/lunging dragon rig — eye flare & fire breath stay 100% locked to the jaw! */}
        <div className="sig-dragon-turn absolute left-1/2 top-1/2 h-full w-full">
          <img
            src={imageUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-full w-full object-contain"
          />
          {/* Glowing Dragon Eye flare */}
          <span
            className="sig-dragon-eye-flare absolute left-[41%] top-[18%] h-[7%] w-[7%] rounded-full bg-amber-200"
            style={{ boxShadow: '0 0 12px 4px #f97316, 0 0 6px #ffffff' }}
          />
          {/* Roaring Dragon Fire-Breath Jet erupting from the open jaw (x:34%, y:24%) down-left */}
          <div
            className="sig-dragon-breath absolute left-[34%] top-[10%] h-[28%] w-[58%]"
            style={{ transformOrigin: '0% 50%' }}
          >
            <svg viewBox="0 0 120 56" fill="none" className="h-full w-full overflow-visible">
              <defs>
                <linearGradient id="dragonBreathOuter" x1="0%" y1="50%" x2="100%" y2="50%">
                  <stop offset="0%" stopColor="#fef08a" stopOpacity="1" />
                  <stop offset="28%" stopColor="#f97316" stopOpacity="0.95" />
                  <stop offset="72%" stopColor="#dc2626" stopOpacity="0.72" />
                  <stop offset="100%" stopColor="#7f1d1d" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="dragonBreathCore" x1="0%" y1="50%" x2="100%" y2="50%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
                  <stop offset="40%" stopColor="#fef08a" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#fb923c" stopOpacity="0" />
                </linearGradient>
              </defs>
              {/* Outer roaring flame cone */}
              <path
                d="M0 28 C14 14, 42 4, 92 2 C80 12, 114 16, 120 26 C100 32, 112 42, 86 52 C42 50, 14 42, 0 28 Z"
                fill="url(#dragonBreathOuter)"
                style={{ filter: 'drop-shadow(0 0 8px rgba(249,115,22,0.95))' }}
              />
              {/* Hot yellow/white inner stream */}
              <path
                d="M0 28 C12 20, 32 16, 68 18 C58 24, 76 28, 86 30 C64 36, 36 38, 0 28 Z"
                fill="url(#dragonBreathCore)"
              />
              {/* White-hot ignition spark at jaw */}
              <circle cx="4" cy="28" r="5" fill="#fffbeb" opacity="0.95" />
            </svg>
          </div>
        </div>
        {/* Surging embers rising from left & right flame walls */}
        {[
          { cls: 'left-[13%] top-[56%] h-2 w-2 bg-amber-300', delay: '0s' },
          { cls: 'left-[18%] top-[72%] h-1.5 w-1.5 bg-orange-400', delay: '0.45s' },
          { cls: 'right-[13%] top-[58%] h-2 w-2 bg-amber-200', delay: '0.25s' },
          { cls: 'right-[17%] top-[70%] h-1.5 w-1.5 bg-red-400', delay: '0.8s' },
          { cls: 'left-[50%] bottom-[12%] h-1.5 w-1.5 bg-yellow-200', delay: '1.1s' },
        ].map((e, i) => (
          <span
            key={i}
            style={{ animationDelay: e.delay, boxShadow: '0 0 8px #f97316' }}
            className={`sig-ember-surge absolute rounded-full ${e.cls}`}
          />
        ))}
      </div>
    );
  }

  // 2) Crimson Roses & Hearts — Double lub-dub heartbeat + beating ruby hearts + falling rose petals
  if (frameId === 'frame_crimson_roses_hearts') {
    return (
      <div aria-hidden="true" style={imgSizeStyle} className={wrapClass}>
        <span
          className="sig-heartbeat-wave absolute left-1/2 top-1/2 h-[84%] w-[84%] rounded-full border-2 border-rose-400/90"
          style={{ boxShadow: '0 0 20px rgba(244,63,94,0.8), inset 0 0 14px rgba(225,29,72,0.45)' }}
        />
        <div className="sig-heartbeat-frame absolute left-1/2 top-1/2 h-full w-full">
          <img
            src={imageUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-full w-full object-contain"
          />
          {/* Beating glowing ruby hearts locked onto the frame's real hearts */}
          {[
            { cls: 'left-[50%] top-[16%] h-[13%] w-[13%]', delay: '0s' },
            { cls: 'left-[70%] top-[27%] h-[10%] w-[10%]', delay: '0.12s' },
            { cls: 'left-[50%] top-[80%] h-[13%] w-[13%]', delay: '0.06s' },
            { cls: 'left-[18%] top-[56%] h-[9%] w-[9%]', delay: '0.18s' },
          ].map((h, i) => (
            <HeartGlyph
              key={i}
              fill={i % 2 === 0 ? '#fb7185' : '#f43f5e'}
              glow="#f43f5e"
              style={{ animationDelay: h.delay }}
              className={`sig-ruby-heart-beat absolute ${h.cls}`}
            />
          ))}
        </div>
        {/* Falling crimson rose petals tumbling from the rose clusters */}
        {[
          { cls: 'left-[22%] top-[28%] h-3 w-3', delay: '0s' },
          { cls: 'left-[28%] top-[68%] h-2.5 w-2.5', delay: '1.1s' },
          { cls: 'right-[18%] top-[44%] h-3 w-3', delay: '0.6s' },
          { cls: 'right-[24%] top-[62%] h-2.5 w-2.5', delay: '1.9s' },
        ].map((p, i) => (
          <svg
            key={i}
            viewBox="0 0 16 16"
            style={{ animationDelay: p.delay, filter: 'drop-shadow(0 1px 4px rgba(159,18,57,0.8))' }}
            className={`sig-petal-drift absolute ${p.cls}`}
          >
            <path d="M8 1C13 2 15 8 11 13C7 16 2 13 3 7C4 3 6 2 8 1Z" fill={i % 2 === 0 ? '#e11d48' : '#fb7185'} />
          </svg>
        ))}
      </div>
    );
  }

  // 3) Pink Hearts & Clouds — Bouncy popping hearts + billowing soft pink clouds
  if (frameId === 'frame_pink_hearts_clouds') {
    return (
      <div aria-hidden="true" style={imgSizeStyle} className={wrapClass}>
        {/* Billowing pink cloud puffs rolling left & right across the bottom cloud bank */}
        <span
          className="sig-cloud-billow-l absolute left-[34%] top-[80%] h-[20%] w-[36%] rounded-full bg-pink-300/60 blur-md"
        />
        <span
          className="sig-cloud-billow-r absolute left-[64%] top-[80%] h-[20%] w-[34%] rounded-full bg-fuchsia-300/55 blur-md"
        />
        <div className="sig-cloud-float absolute left-1/2 top-1/2 h-full w-full">
          <img
            src={imageUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-full w-full object-contain"
          />
          {/* Staggered beating pink heart halos locked to real hearts */}
          {[
            { cls: 'left-[50%] top-[12%] h-[12%] w-[12%]', delay: '0s' },
            { cls: 'left-[27%] top-[23%] h-[11%] w-[11%]', delay: '0.35s' },
            { cls: 'left-[82%] top-[32%] h-[11%] w-[11%]', delay: '0.7s' },
            { cls: 'left-[83%] top-[56%] h-[10%] w-[10%]', delay: '1.05s' },
            { cls: 'left-[19%] top-[46%] h-[9%] w-[9%]', delay: '0.5s' },
          ].map((h, i) => (
            <HeartGlyph
              key={i}
              fill="#f472b6"
              glow="#ec4899"
              style={{ animationDelay: h.delay }}
              className={`sig-ruby-heart-beat absolute ${h.cls}`}
            />
          ))}
        </div>
        {/* Rising floating mini bubble hearts drifting upward */}
        {[
          { cls: 'left-[14%] top-[32%] h-2.5 w-2.5', delay: '0s' },
          { cls: 'left-[88%] top-[24%] h-3 w-3', delay: '0.8s' },
          { cls: 'left-[38%] top-[10%] h-2.5 w-2.5', delay: '1.4s' },
          { cls: 'left-[72%] top-[72%] h-2.5 w-2.5', delay: '1.9s' },
        ].map((b, i) => (
          <HeartGlyph
            key={i}
            fill={i % 2 === 0 ? '#fbcfe8' : '#f472b6'}
            glow="#f472b6"
            style={{ animationDelay: b.delay }}
            className={`sig-heart-bubble-rise absolute ${b.cls}`}
          />
        ))}
      </div>
    );
  }

  // 4) Royal Lions — Majestic surge, twin alternating roar shockwaves, golden eyes & crown sunburst
  if (frameId === 'frame_royal_lions') {
    return (
      <div aria-hidden="true" style={imgSizeStyle} className={wrapClass}>
        {/* Sunburst crown rays fanning upward behind the top crown */}
        <svg
          viewBox="0 0 120 70"
          fill="none"
          className="sig-crown-sunburst absolute left-[52%] top-[16%] h-[42%] w-[72%]"
          style={{ filter: 'drop-shadow(0 0 10px rgba(251,191,36,0.9))' }}
        >
          {[ -48, -28, -10, 10, 28, 48 ].map((angle) => (
            <polygon
              key={angle}
              points="60,64 56,4 64,4"
              transform={`rotate(${angle} 60 64)`}
              fill="#fde047"
              fillOpacity="0.45"
            />
          ))}
        </svg>
        <div className="sig-lion-majesty absolute left-1/2 top-1/2 h-full w-full">
          <img
            src={imageUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-full w-full object-contain"
          />
          {/* Twin golden lion roar shockwave rings locked to lion jaws */}
          <span
            className="sig-lion-roar-wave absolute left-[24%] top-[47%] h-[22%] w-[22%] rounded-full border-2 border-amber-300"
            style={{ boxShadow: '0 0 14px rgba(251,191,36,0.9)' }}
          />
          <span
            className="sig-lion-roar-wave absolute left-[80%] top-[47%] h-[22%] w-[22%] rounded-full border-2 border-amber-300"
            style={{ animationDelay: '1.45s', boxShadow: '0 0 14px rgba(251,191,36,0.9)' }}
          />
          {/* Flashing fierce golden eyes on left & right lions */}
          {[
            'left-[22%] top-[43.5%]',
            'left-[26%] top-[43.5%]',
            'left-[79%] top-[43.5%]',
            'left-[83%] top-[43.5%]',
          ].map((pos, i) => (
            <span
              key={i}
              style={{
                animationDelay: i >= 2 ? '1.45s' : '0s',
                boxShadow: '0 0 8px 2px #fde047',
              }}
              className={`sig-lion-eye-flash absolute h-[3.2%] w-[3.2%] rounded-full bg-yellow-100 ${pos}`}
            />
          ))}
          {/* Crown purple gem sparkle & bottom shield glint */}
          <StarSpark glow="#c084fc" className="anim-frame-star absolute left-[52%] top-[10%] h-3 w-3" />
          <StarSpark glow="#fbbf24" className="sig-prism-snap absolute left-[54%] top-[79%] h-3.5 w-3.5" />
        </div>
      </div>
    );
  }

  // 5) Amethyst Diamond Crown — Tilted neon-violet plasma rings + orbiting faceted gems + sharp glints
  if (frameId === 'frame_amethyst_diamond_crown') {
    return (
      <div aria-hidden="true" style={imgSizeStyle} className={wrapClass}>
        {/* Dual tilted electric violet plasma orbit rings */}
        <svg
          viewBox="0 0 120 120"
          fill="none"
          className="sig-plasma-tilt-a absolute left-1/2 top-[34%] h-[112%] w-[112%]"
          style={{ filter: 'drop-shadow(0 0 8px rgba(192,132,252,0.95))' }}
        >
          <path d="M12 60 A48 48 0 0 1 108 60" stroke="#e9d5ff" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="108" cy="60" r="4.5" fill="#ffffff" />
        </svg>
        <img
          src={imageUrl}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          draggable={false}
          className="sig-crystal-shimmer absolute left-1/2 top-1/2 h-full w-full object-contain"
        />
        <svg
          viewBox="0 0 120 120"
          fill="none"
          className="sig-plasma-tilt-b absolute left-1/2 top-[68%] h-[108%] w-[108%]"
          style={{ filter: 'drop-shadow(0 0 8px rgba(168,85,247,0.95))' }}
        >
          <path d="M108 60 A48 48 0 0 1 12 60" stroke="#c084fc" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="12" cy="60" r="4" fill="#f5d0fe" />
        </svg>
        {/* Floating faceted amethyst diamonds bobbing around the ring */}
        {[
          { cls: 'left-[10%] top-[30%] h-3.5 w-3.5', delay: '0s' },
          { cls: 'left-[90%] top-[24%] h-4 w-4', delay: '0.6s' },
          { cls: 'left-[92%] top-[68%] h-3 w-3', delay: '1.1s' },
          { cls: 'left-[12%] top-[74%] h-3 w-3', delay: '1.6s' },
        ].map((g, i) => (
          <DiamondGem
            key={i}
            fill="#a855f7"
            stroke="#f3e8ff"
            glow="#c084fc"
            style={{ animationDelay: g.delay }}
            className={`sig-gem-bob absolute ${g.cls}`}
          />
        ))}
        {/* Razor-sharp prismatic star flashes snapped onto the giant crystal facets */}
        {[
          { cls: 'left-[22%] top-[56%] h-4 w-4', delay: '0s' },
          { cls: 'left-[80%] top-[60%] h-4.5 w-4.5', delay: '0.8s' },
          { cls: 'left-[50%] top-[14%] h-3.5 w-3.5', delay: '1.4s' },
          { cls: 'left-[50%] top-[79%] h-3.5 w-3.5', delay: '1.9s' },
        ].map((s, i) => (
          <StarSpark
            key={i}
            fill="#ffffff"
            glow="#d8b4fe"
            style={{ animationDelay: s.delay }}
            className={`sig-prism-snap absolute ${s.cls}`}
          />
        ))}
      </div>
    );
  }

  // 6) Angel Wings Gold — Flapping wing-beat lift + divine sunbeams + falling white feathers + golden hearts
  if (frameId === 'frame_angel_wings_gold') {
    return (
      <div aria-hidden="true" style={imgSizeStyle} className={wrapClass}>
        {/* Heavenly descending light rays behind the crown */}
        <span
          className="sig-heaven-beam absolute left-1/2 -top-[10%] h-[58%] w-[68%]"
          style={{
            background: 'radial-gradient(ellipse at top, rgba(254,249,195,0.65) 0%, rgba(253,224,71,0.2) 45%, transparent 75%)',
          }}
        />
        <img
          src={imageUrl}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          draggable={false}
          className="sig-angel-flap absolute left-1/2 top-1/2 h-full w-full object-contain"
        />
        {/* Soft white angel feathers drifting down left & right */}
        {[
          { cls: 'left-[10%] top-[18%] h-4 w-3', delay: '0s' },
          { cls: 'right-[10%] top-[22%] h-4 w-3', delay: '1.4s' },
          { cls: 'left-[18%] top-[44%] h-3 w-2.5', delay: '2.3s' },
          { cls: 'right-[18%] top-[46%] h-3 w-2.5', delay: '0.7s' },
        ].map((f, i) => (
          <svg
            key={i}
            viewBox="0 0 16 24"
            style={{ animationDelay: f.delay, filter: 'drop-shadow(0 0 5px rgba(255,251,235,0.9))' }}
            className={`sig-angel-feather-fall absolute ${f.cls}`}
          >
            <path d="M8 1C13 5 14 14 8 23C2 14 3 5 8 1Z" fill="#fffbeb" fillOpacity="0.92" />
            <line x1="8" y1="3" x2="8" y2="21" stroke="#fde68a" strokeWidth="1" />
          </svg>
        ))}
        {/* Floating glowing golden mini hearts */}
        <HeartGlyph
          fill="#fde047"
          glow="#f59e0b"
          className="sig-heart-bubble-rise absolute left-[24%] top-[40%] h-3 w-3"
        />
        <HeartGlyph
          fill="#fef08a"
          glow="#f59e0b"
          style={{ animationDelay: '1.2s' }}
          className="sig-heart-bubble-rise absolute left-[84%] top-[40%] h-3 w-3"
        />
      </div>
    );
  }

  // 7) Royal Purple Feather — Graceful breeze sway + curving lavender wing streaks + detached plumes
  if (frameId === 'frame_royal_purple_feather') {
    return (
      <div aria-hidden="true" style={imgSizeStyle} className={wrapClass}>
        <div className="sig-feather-breeze absolute left-1/2 top-1/2 h-full w-full">
          <img
            src={imageUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-full w-full object-contain"
          />
          {/* Crown & bottom amethyst diamond flashes + hanging gold tassel sparkles locked to frame */}
          <StarSpark fill="#f5d0fe" glow="#a855f7" className="sig-prism-snap absolute left-[50%] top-[18%] h-3.5 w-3.5" />
          <StarSpark fill="#fde68a" glow="#c084fc" style={{ animationDelay: '0.9s' }} className="sig-prism-snap absolute left-[50%] top-[83%] h-4 w-4" />
          <StarSpark fill="#fef08a" glow="#f59e0b" className="anim-frame-star absolute left-[13%] top-[55%] h-2 w-2" />
          <StarSpark fill="#fef08a" glow="#f59e0b" style={{ animationDelay: '0.6s' }} className="anim-frame-star absolute right-[13%] top-[55%] h-2 w-2" />
        </div>
        {/* Detached purple plumes floating gracefully upward from both wingtips */}
        {[
          { cls: 'left-[14%] top-[24%] h-4 w-3', delay: '0s' },
          { cls: 'right-[14%] top-[24%] h-4 w-3', delay: '1.2s' },
          { cls: 'left-[10%] top-[56%] h-3.5 w-2.5', delay: '2.1s' },
        ].map((p, i) => (
          <svg
            key={i}
            viewBox="0 0 16 24"
            style={{ animationDelay: p.delay, filter: 'drop-shadow(0 0 6px #c084fc)' }}
            className={`sig-purple-plume-drift absolute ${p.cls}`}
          >
            <path d="M8 1C13 6 13 15 8 23C3 15 3 6 8 1Z" fill={i % 2 === 0 ? '#c084fc' : '#e9d5ff'} />
            <line x1="8" y1="3" x2="8" y2="21" stroke="#fde047" strokeWidth="0.9" />
          </svg>
        ))}
      </div>
    );
  }

  // 8) Purple Butterflies & Roses — Genuinely flapping butterflies flying curved arcs + rose pollen
  if (frameId === 'frame_purple_butterflies_roses') {
    return (
      <div aria-hidden="true" style={imgSizeStyle} className={wrapClass}>
        <div className="sig-garden-sway absolute left-1/2 top-1/2 h-full w-full">
          <img
            src={imageUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-full w-full object-contain"
          />
          {/* Soft heart pulse locked onto top satin bow jewel */}
          <HeartGlyph
            fill="#f0abfc"
            glow="#d946ef"
            className="sig-ruby-heart-beat absolute left-[48%] top-[16%] h-[9%] w-[9%]"
          />
        </div>
        {/* 4 genuinely wing-flapping crystal purple butterflies taking flight! */}
        <FlappingButterfly
          primary="#e879f9"
          secondary="#a855f7"
          className="sig-butterfly-flight-a absolute left-[72%] top-[20%] h-4 w-4"
        />
        <FlappingButterfly
          primary="#f5d0fe"
          secondary="#9333ea"
          style={{ animationDelay: '1.1s' }}
          className="sig-butterfly-flight-a absolute left-[79%] top-[44%] h-4.5 w-4.5"
        />
        <FlappingButterfly
          primary="#c084fc"
          secondary="#f0abfc"
          style={{ animationDelay: '0.5s' }}
          className="sig-butterfly-flight-b absolute left-[14%] top-[48%] h-4 w-4"
        />
        <FlappingButterfly
          primary="#f0abfc"
          secondary="#7e22ce"
          style={{ animationDelay: '2.1s' }}
          className="sig-butterfly-flight-b absolute left-[78%] top-[74%] h-3.5 w-3.5"
        />
        {[
          { cls: 'left-[22%] top-[74%] h-1.5 w-1.5 bg-fuchsia-200', delay: '0s' },
          { cls: 'left-[32%] top-[78%] h-1.5 w-1.5 bg-purple-200', delay: '0.9s' },
          { cls: 'left-[28%] top-[68%] h-1.5 w-1.5 bg-white', delay: '1.6s' },
        ].map((d, i) => (
          <span
            key={i}
            style={{ animationDelay: d.delay, boxShadow: '0 0 6px #e879f9' }}
            className={`anim-frame-spark-rise absolute rounded-full ${d.cls}`}
          />
        ))}
      </div>
    );
  }

  // 9) Obsidian Silk Crown — Liquid gold opposing eclipse arcs + velvet foil sheen + floating amber gems
  if (frameId === 'frame_obsidian_silk_crown') {
    return (
      <div aria-hidden="true" style={imgSizeStyle} className={wrapClass}>
        {/* Back tilted liquid-gold eclipse orbit */}
        <svg
          viewBox="0 0 120 120"
          fill="none"
          className="sig-eclipse-orbit-a absolute left-1/2 top-[52%] h-[112%] w-[112%]"
          style={{ filter: 'drop-shadow(0 0 8px rgba(251,191,36,0.9))' }}
        >
          <path d="M10 60 A50 50 0 0 1 110 60" stroke="#fef08a" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="110" cy="60" r="3.6" fill="#ffffff" />
        </svg>
        <img
          src={imageUrl}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          draggable={false}
          className="sig-obsidian-glide absolute left-1/2 top-1/2 h-full w-full object-contain"
        />
        {/* Sharp gold foil reflection band gliding over dark silk */}
        <div className="pointer-events-none absolute inset-[10%] overflow-hidden rounded-full">
          <span className="anim-frame-shimmer-sweep absolute -left-1/4 -top-1/4 h-[150%] w-[20%] bg-gradient-to-r from-transparent via-amber-200/55 to-transparent blur-[1.5px]" />
        </div>
        {/* Front opposing liquid-gold ring */}
        <svg
          viewBox="0 0 120 120"
          fill="none"
          className="sig-eclipse-orbit-b absolute left-1/2 top-[78%] h-[102%] w-[102%]"
          style={{ filter: 'drop-shadow(0 0 6px rgba(245,158,11,0.9))' }}
        >
          <path d="M110 60 A50 50 0 0 1 10 60" stroke="#f59e0b" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="10" cy="60" r="3" fill="#fef08a" />
        </svg>
        {/* Levitating golden amber diamonds */}
        <DiamondGem fill="#fbbf24" stroke="#fef9c3" glow="#f59e0b" className="sig-gem-bob absolute left-[82%] top-[16%] h-3.5 w-3.5" />
        <DiamondGem fill="#d8b4fe" stroke="#ffffff" glow="#a855f7" style={{ animationDelay: '0.8s' }} className="sig-gem-bob absolute left-[28%] top-[12%] h-3 w-3" />
        <DiamondGem fill="#f59e0b" stroke="#fffbeb" glow="#fbbf24" style={{ animationDelay: '1.4s' }} className="sig-gem-bob absolute left-[90%] top-[66%] h-3 w-3" />
      </div>
    );
  }

  // 10) Crescent Moon & Clouds — Gentle moon cradle rock, swinging hanging stars, shooting meteor & night mist
  if (frameId === 'frame_crescent_moon_clouds') {
    return (
      <div aria-hidden="true" style={imgSizeStyle} className={wrapClass}>
        {/* Diagonal golden shooting star / meteor streaking across upper sky */}
        <span
          className="sig-shooting-meteor absolute left-[6%] top-[6%] h-[3px] w-[42%] rounded-full"
          style={{
            background: 'linear-gradient(90deg, transparent 0%, rgba(253,224,71,0.6) 60%, #ffffff 100%)',
            boxShadow: '0 0 10px 2px rgba(253,224,71,0.85)',
          }}
        />
        {/* Soft rolling twilight violet cloud mist below the crescent */}
        <span className="sig-cloud-billow-l absolute left-[30%] top-[74%] h-[20%] w-[36%] rounded-full bg-purple-400/50 blur-md" />
        <span className="sig-cloud-billow-r absolute left-[76%] top-[68%] h-[18%] w-[28%] rounded-full bg-violet-400/45 blur-md" />
        <div className="sig-moon-cradle absolute left-1/2 top-1/2 h-full w-full">
          <img
            src={imageUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-full w-full object-contain"
          />
          {/* Swinging hanging gold star pendulums locked to upper-left golden rim */}
          <div className="sig-pendulum-swing-a absolute left-[29%] top-[22%] flex flex-col items-center">
            <span className="h-3.5 w-[1.5px] bg-gradient-to-b from-amber-200 to-amber-400" />
            <StarSpark fill="#fef08a" glow="#f59e0b" className="-mt-0.5 h-3 w-3" />
          </div>
          <div className="sig-pendulum-swing-b absolute left-[36%] top-[18%] flex flex-col items-center">
            <span className="h-2.5 w-[1.5px] bg-gradient-to-b from-amber-200 to-amber-400" />
            <StarSpark fill="#ffffff" glow="#fde047" className="-mt-0.5 h-2.5 w-2.5" />
          </div>
          {/* Shimmering moonlit stardust along right crescent edge */}
          <StarSpark fill="#fef9c3" glow="#facc15" className="anim-frame-star absolute left-[82%] top-[36%] h-2.5 w-2.5" />
          <StarSpark fill="#fde047" glow="#a855f7" style={{ animationDelay: '0.7s' }} className="anim-frame-star absolute left-[85%] top-[52%] h-2 w-2" />
        </div>
      </div>
    );
  }

  // Fallback for any custom uploaded frame marked animated
  return (
    <div aria-hidden="true" style={imgSizeStyle} className={wrapClass}>
      <span
        className="anim-frame-aura-pulse absolute left-1/2 top-1/2 h-[82%] w-[82%] rounded-full border-2"
        style={{ borderColor: accent, boxShadow: `0 0 16px ${accent}` }}
      />
      <img
        src={imageUrl}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        draggable={false}
        className="anim-frame-royal-float absolute left-1/2 top-1/2 h-full w-full object-contain"
      />
      <StarSpark glow={accent} className="anim-frame-star absolute left-[12%] top-[18%] h-2.5 w-2.5" />
      <StarSpark glow={accent} style={{ animationDelay: '0.6s' }} className="anim-frame-star absolute right-[12%] bottom-[20%] h-2.5 w-2.5" />
    </div>
  );
}
