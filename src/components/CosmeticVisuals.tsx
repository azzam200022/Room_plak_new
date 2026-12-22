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
