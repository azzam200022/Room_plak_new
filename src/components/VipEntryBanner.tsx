import { sanitizeDisplayMediaUrl } from '../utils/giftMediaLayout';

export type VipEntryBannerTier = 'silver' | 'gold' | 'royal';

export interface VipEntryBannerConfig {
  tier: VipEntryBannerTier;
  imageUrl: string;
  aspectRatio: string;
  tierLabel: string;
  durationMs: number;
  glowFilter: string;
  plaque: {
    left: string;
    top: string;
    width: string;
    height: string;
    textColor: string;
  };
  avatar: {
    centerX: string;
    centerY: string;
    sizePct: string;
    ringBg: string;
  };
  textArea: {
    left: string;
    right: string;
    top: string;
    textColor: string;
  };
}

export const VIP_ENTRY_BANNER_CONFIGS: Record<VipEntryBannerTier, VipEntryBannerConfig> = {
  silver: {
    tier: 'silver',
    imageUrl: '/assets/entry-banners/entry_vip_silver.webp',
    aspectRatio: '960 / 195',
    tierLabel: 'دخولية VIP الفضية',
    durationMs: 4000,
    glowFilter:
      'drop-shadow(0 6px 14px rgba(15,18,38,0.65)) drop-shadow(0 0 12px rgba(212,175,140,0.34))',
    plaque: {
      left: '6.2%',
      top: '36.8%',
      width: '12.5%',
      height: '25.8%',
      textColor: '#2c190e',
    },
    avatar: {
      centerX: '89.01%',
      centerY: '48.72%',
      sizePct: '12.71%',
      ringBg: 'linear-gradient(135deg, #6b7280 0%, #374151 100%)',
    },
    textArea: {
      left: '20.5%',
      right: '19.5%',
      top: '50%',
      textColor: '#f8fafc',
    },
  },
  gold: {
    tier: 'gold',
    imageUrl: '/assets/entry-banners/entry_vip_gold.webp',
    aspectRatio: '960 / 241',
    tierLabel: 'دخولية VIP الذهبية',
    durationMs: 4700,
    glowFilter:
      'drop-shadow(0 8px 18px rgba(0,0,0,0.62)) drop-shadow(0 0 18px rgba(245,196,76,0.52))',
    plaque: {
      left: '7.1%',
      top: '46.0%',
      width: '11.4%',
      height: '18.2%',
      textColor: '#3a1f05',
    },
    avatar: {
      centerX: '89.06%',
      centerY: '54.77%',
      sizePct: '11.88%',
      ringBg: 'linear-gradient(135deg, #a855f7 0%, #581c87 100%)',
    },
    textArea: {
      left: '20.8%',
      right: '21.0%',
      top: '55.0%',
      textColor: '#fef9e7',
    },
  },
  royal: {
    tier: 'royal',
    imageUrl: '/assets/entry-banners/entry_vip_royal.webp',
    aspectRatio: '960 / 294',
    tierLabel: 'دخولية VIP الملكية',
    durationMs: 5500,
    glowFilter:
      'drop-shadow(0 10px 24px rgba(0,0,0,0.7)) drop-shadow(0 0 26px rgba(251,191,36,0.72)) drop-shadow(0 0 12px rgba(190,24,93,0.42))',
    plaque: {
      left: '8.0%',
      top: '47.2%',
      width: '10.6%',
      height: '14.5%',
      textColor: '#381b03',
    },
    avatar: {
      centerX: '88.59%',
      centerY: '54.42%',
      sizePct: '10.63%',
      ringBg: 'linear-gradient(135deg, #be185d 0%, #581c87 100%)',
    },
    textArea: {
      left: '21.8%',
      right: '22.0%',
      top: '54.4%',
      textColor: '#fffbeb',
    },
  },
};

const GOLD_SPARKLES = [
  { left: '16%', top: '18%', delay: '0s', size: 4 },
  { left: '34%', top: '8%', delay: '0.4s', size: 5 },
  { left: '54%', top: '12%', delay: '0.9s', size: 4 },
  { left: '72%', top: '20%', delay: '0.2s', size: 5 },
  { left: '84%', top: '14%', delay: '0.7s', size: 6 },
  { left: '24%', top: '82%', delay: '0.5s', size: 4 },
  { left: '46%', top: '88%', delay: '1.1s', size: 5 },
  { left: '68%', top: '84%', delay: '0.3s', size: 4 },
];

const ROYAL_SPARKLES = [
  ...GOLD_SPARKLES,
  { left: '10%', top: '42%', delay: '0.15s', size: 6 },
  { left: '40%', top: '2%', delay: '0.6s', size: 6 },
  { left: '60%', top: '4%', delay: '1.0s', size: 5 },
  { left: '92%', top: '38%', delay: '0.35s', size: 6 },
  { left: '88%', top: '76%', delay: '0.85s', size: 5 },
  { left: '30%', top: '94%', delay: '1.25s', size: 5 },
];

export function resolveVipEntryBannerTier(
  vipTier?: 'none' | 'silver' | 'gold' | 'royal',
  isPrimaryOwner?: boolean
): VipEntryBannerTier | null {
  if (isPrimaryOwner || vipTier === 'royal') return 'royal';
  if (vipTier === 'gold') return 'gold';
  if (vipTier === 'silver') return 'silver';
  return null;
}

interface VipEntryBannerProps {
  tier: VipEntryBannerTier;
  displayName: string;
  avatarUrl?: string;
  level: number;
  compact?: boolean;
  className?: string;
}

export function VipEntryBanner({
  tier,
  displayName,
  avatarUrl,
  level,
  compact = false,
  className = '',
}: VipEntryBannerProps) {
  const cfg = VIP_ENTRY_BANNER_CONFIGS[tier];
  const safeAvatar = sanitizeDisplayMediaUrl(avatarUrl);
  const initial = (displayName || 'ع').trim().charAt(0);
  const sparkles = tier === 'royal' ? ROYAL_SPARKLES : tier === 'gold' ? GOLD_SPARKLES : [];

  return (
    <div
      dir="ltr"
      data-vip-entry-tier={tier}
      className={`relative w-full select-none ${className}`}
      style={{
        aspectRatio: cfg.aspectRatio,
        filter: cfg.glowFilter,
      }}
    >
      {/* Royal Sunburst Rays Eruption (inspired by reference video) */}
      {tier === 'royal' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-[8%] -inset-y-[42%] z-0 animate-entry-rays"
          style={{
            background:
              'conic-gradient(from 0deg at 50% 52%, transparent 0deg, rgba(253,224,71,0.42) 14deg, transparent 28deg, transparent 48deg, rgba(251,191,36,0.38) 62deg, transparent 78deg, transparent 102deg, rgba(254,240,138,0.44) 118deg, transparent 136deg, transparent 180deg, rgba(251,191,36,0.34) 196deg, transparent 214deg, transparent 245deg, rgba(253,224,71,0.42) 262deg, transparent 280deg, transparent 315deg, rgba(254,240,138,0.34) 334deg, transparent 352deg)',
            maskImage:
              'radial-gradient(ellipse 60% 58% at 50% 52%, black 22%, transparent 74%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 60% 58% at 50% 52%, black 22%, transparent 74%)',
          }}
        />
      )}

      {/* Gold / Royal Avatar Ring Radiant Flare */}
      {(tier === 'gold' || tier === 'royal') && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-0"
          style={{
            left: cfg.avatar.centerX,
            top: cfg.avatar.centerY,
            width: '20%',
            aspectRatio: '1 / 1',
            transform: 'translate(-50%, -50%)',
          }}
        >
          <div
            className="h-full w-full rounded-full animate-entry-ring-flare"
            style={{
              background:
                tier === 'royal'
                  ? 'radial-gradient(circle, rgba(254,240,138,0.85) 0%, rgba(245,158,11,0.42) 45%, transparent 74%)'
                  : 'radial-gradient(circle, rgba(253,224,71,0.72) 0%, rgba(245,158,11,0.32) 45%, transparent 72%)',
              filter: 'blur(6px)',
            }}
          />
        </div>
      )}

      {/* Exact Ornate Frame Artwork */}
      <img
        src={cfg.imageUrl}
        alt={cfg.tierLabel}
        draggable={false}
        decoding="async"
        className="pointer-events-none relative z-[1] h-full w-full object-contain"
      />

      {/* Glossy Diagonal Glass / Gold Sheen Sweep inside banner body */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute z-[3] overflow-hidden rounded-full"
        style={{
          left: tier === 'silver' ? '3.5%' : tier === 'gold' ? '5.5%' : '7%',
          right: tier === 'silver' ? '3.5%' : tier === 'gold' ? '5.5%' : '7%',
          top: tier === 'silver' ? '8%' : tier === 'gold' ? '18%' : '24%',
          bottom: tier === 'silver' ? '8%' : tier === 'gold' ? '10%' : '14%',
        }}
      >
        <div
          className="animate-entry-sheen h-full w-[32%]"
          style={{
            background:
              tier === 'royal'
                ? 'linear-gradient(90deg, transparent 0%, rgba(254,249,195,0.52) 50%, transparent 100%)'
                : tier === 'gold'
                  ? 'linear-gradient(90deg, transparent 0%, rgba(253,230,138,0.44) 50%, transparent 100%)'
                  : 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.36) 50%, transparent 100%)',
          }}
        />
      </div>

      {/* Floating Golden Sparkle Particles (Gold & Royal) */}
      {sparkles.length > 0 && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[4] overflow-visible">
          {sparkles.map((sp, i) => (
            <span
              key={i}
              className="animate-entry-sparkle absolute rounded-full bg-amber-100 shadow-[0_0_8px_rgba(253,224,71,0.95)]"
              style={{
                left: sp.left,
                top: sp.top,
                width: `${compact ? Math.max(2.5, sp.size - 1.5) : sp.size}px`,
                height: `${compact ? Math.max(2.5, sp.size - 1.5) : sp.size}px`,
                animationDelay: sp.delay,
              }}
            />
          ))}
        </div>
      )}

      {/* Subtle Top Sparkle Glint for Silver */}
      {tier === 'silver' && (
        <span
          aria-hidden="true"
          className="animate-entry-sparkle pointer-events-none absolute left-[46%] top-[2%] z-[4] h-1.5 w-1.5 rounded-full bg-amber-100 shadow-[0_0_8px_rgba(255,255,255,0.9)]"
        />
      )}

      {/* Left Metallic Plaque: User Level */}
      <div
        className="pointer-events-none absolute z-[5] flex items-center justify-center overflow-hidden px-0.5"
        style={{
          left: cfg.plaque.left,
          top: cfg.plaque.top,
          width: cfg.plaque.width,
          height: cfg.plaque.height,
          color: cfg.plaque.textColor,
        }}
      >
        <span
          className={`font-mono-num truncate font-black leading-none tracking-tight ${
            compact ? 'text-[8px] sm:text-[9px]' : 'text-[9.5px] sm:text-[10.5px]'
          }`}
        >
          Lv.{level}
        </span>
      </div>

      {/* Center Banner Text (RTL Arabic) */}
      <div
        dir="rtl"
        className="pointer-events-none absolute z-[5] flex -translate-y-1/2 items-center justify-center px-1 text-center"
        style={{
          left: cfg.textArea.left,
          right: cfg.textArea.right,
          top: cfg.textArea.top,
          color: cfg.textArea.textColor,
        }}
      >
        <span
          className={`truncate whitespace-nowrap font-extrabold leading-none drop-shadow-[0_1.5px_3px_rgba(0,0,0,0.75)] ${
            compact ? 'text-[10px] sm:text-[11px]' : 'text-[11.5px] sm:text-[12.5px]'
          }`}
        >
          {displayName} انضم إلى الغرفة
        </span>
      </div>

      {/* Right Circular Avatar Slot (inside ornate ring) */}
      <div
        className="pointer-events-none absolute z-[5] overflow-hidden rounded-full"
        style={{
          left: cfg.avatar.centerX,
          top: cfg.avatar.centerY,
          width: cfg.avatar.sizePct,
          aspectRatio: '1 / 1',
          transform: 'translate(-50%, -50%)',
          background: cfg.avatar.ringBg,
        }}
      >
        {safeAvatar ? (
          <img
            src={safeAvatar}
            alt={displayName}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        ) : (
          <div
            className={`flex h-full w-full items-center justify-center font-black text-white drop-shadow ${
              compact ? 'text-[11px]' : 'text-sm'
            }`}
          >
            {initial}
          </div>
        )}
      </div>
    </div>
  );
}
