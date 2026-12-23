import { Check, Crown, Diamond, Flame, Shield, Star } from 'lucide-react';
import { findCosmeticItem } from '../data/cosmeticsRegistry';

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

  if (item.badgeImageUrl) {
    return (
      <img
        src={item.badgeImageUrl}
        alt={item.name}
        title={item.name}
        className={`inline-block shrink-0 rounded-full object-contain drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)] ${
          isRoyalBadge ? 'royal-crest-glow' : ''
        } ${sizeClass} ${className}`}
      />
    );
  }

  return (
    <span
      title={item.name}
      aria-label={item.name}
      className={`inline-flex shrink-0 items-center justify-center rounded-full ${
        isRoyalBadge
          ? 'royal-badge-sheen royal-crest-glow ring-1 ring-amber-200/55 shadow-[0_0_10px_rgba(251,191,36,0.48)]'
          : 'shadow-[0_1px_6px_rgba(0,0,0,0.45)]'
      } ${sizeClass} ${className}`}
      style={{
        background: item.badgeBg || item.accentHex,
        color: item.badgeColor || '#ffffff',
      }}
    >
      <Icon className={`${iconClass} stroke-[2.8]`} aria-hidden="true" />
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
} {
  const item = findCosmeticItem(wallpaperId);
  if (!item || item.category !== 'chat_wallpaper') return {};
  if (item.imageUrl) {
    return { imageUrl: item.imageUrl };
  }
  return item.wallpaperCss ? { style: { background: item.wallpaperCss } } : {};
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
    return (
      <img
        src={imageUrl}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        draggable={false}
        style={sizePxStyle}
        className={`pointer-events-none absolute ${centerClass} ${zIndexClass} aspect-square max-w-none -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.55)]`}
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
