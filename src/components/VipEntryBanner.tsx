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
      {/* Royal Sunburst Rays Eruption (phone-proportioned) */}
      {tier === 'royal' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-[4%] -inset-y-[18%] z-0 animate-entry-rays"
          style={{
            background:
              'conic-gradient(from 0deg at 50% 52%, transparent 0deg, rgba(253,224,71,0.34) 14deg, transparent 28deg, transparent 48deg, rgba(251,191,36,0.3) 62deg, transparent 78deg, transparent 102deg, rgba(254,240,138,0.34) 118deg, transparent 136deg, transparent 180deg, rgba(251,191,36,0.26) 196deg, transparent 214deg, transparent 245deg, rgba(253,224,71,0.34) 262deg, transparent 280deg, transparent 315deg, rgba(254,240,138,0.28) 334deg, transparent 352deg)',
            maskImage:
              'radial-gradient(ellipse 56% 52% at 50% 52%, black 20%, transparent 72%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 56% 52% at 50% 52%, black 20%, transparent 72%)',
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

type CustomEntryStyle =
  | 'phoenix_flame'
  | 'aurora_galaxy'
  | 'royal_lightning'
  | 'sakura_bloom'
  | 'diamond_frost'
  | 'emerald_dragon';

const CUSTOM_ENTRY_THEMES: Record<
  CustomEntryStyle,
  {
    bg: string;
    border: string;
    glow: string;
    sheen: string;
    badgeBg: string;
    badgeText: string;
    ring: string;
    sparkle: string;
    emoji: string;
  }
> = {
  phoenix_flame: {
    bg: 'linear-gradient(90deg, rgba(124,45,18,0.95) 0%, rgba(194,65,12,0.92) 48%, rgba(69,26,3,0.95) 100%)',
    border: 'rgba(251,146,60,0.75)',
    glow: '0 4px 16px rgba(249,115,22,0.45)',
    sheen: 'linear-gradient(90deg, transparent 0%, rgba(254,240,138,0.55) 50%, transparent 100%)',
    badgeBg: 'linear-gradient(135deg, #fde047, #f97316)',
    badgeText: '#431407',
    ring: 'linear-gradient(135deg, #fef08a, #f97316, #b91c1c)',
    sparkle: '#fef08a',
    emoji: '🔥',
  },
  aurora_galaxy: {
    bg: 'linear-gradient(90deg, rgba(59,7,100,0.95) 0%, rgba(107,33,168,0.92) 50%, rgba(23,37,84,0.95) 100%)',
    border: 'rgba(192,132,252,0.75)',
    glow: '0 4px 16px rgba(168,85,247,0.45)',
    sheen: 'linear-gradient(90deg, transparent 0%, rgba(233,213,255,0.5) 50%, transparent 100%)',
    badgeBg: 'linear-gradient(135deg, #e879f9, #818cf8)',
    badgeText: '#2e1065',
    ring: 'linear-gradient(135deg, #f5d0fe, #a855f7, #38bdf8)',
    sparkle: '#e9d5ff',
    emoji: '🌌',
  },
  sakura_bloom: {
    bg: 'linear-gradient(90deg, rgba(131,24,67,0.94) 0%, rgba(190,24,93,0.9) 50%, rgba(76,29,149,0.94) 100%)',
    border: 'rgba(249,168,212,0.78)',
    glow: '0 4px 16px rgba(244,114,182,0.42)',
    sheen: 'linear-gradient(90deg, transparent 0%, rgba(255,241,242,0.55) 50%, transparent 100%)',
    badgeBg: 'linear-gradient(135deg, #fbcfe8, #f472b6)',
    badgeText: '#500724',
    ring: 'linear-gradient(135deg, #fff1f2, #f472b6, #facc15)',
    sparkle: '#fce7f3',
    emoji: '🌸',
  },
  royal_lightning: {
    bg: 'linear-gradient(90deg, rgba(46,16,101,0.96) 0%, rgba(113,63,18,0.92) 52%, rgba(24,7,52,0.96) 100%)',
    border: 'rgba(253,224,71,0.85)',
    glow: '0 4px 18px rgba(250,204,21,0.5)',
    sheen: 'linear-gradient(90deg, transparent 0%, rgba(254,249,195,0.68) 50%, transparent 100%)',
    badgeBg: 'linear-gradient(135deg, #fef08a, #eab308)',
    badgeText: '#3b1d02',
    ring: 'linear-gradient(135deg, #fef9c3, #facc15, #7e22ce)',
    sparkle: '#fef08a',
    emoji: '⚡',
  },
  diamond_frost: {
    bg: 'linear-gradient(90deg, rgba(12,74,110,0.95) 0%, rgba(14,116,144,0.9) 50%, rgba(30,27,75,0.95) 100%)',
    border: 'rgba(125,211,252,0.82)',
    glow: '0 4px 16px rgba(56,189,248,0.46)',
    sheen: 'linear-gradient(90deg, transparent 0%, rgba(224,242,254,0.62) 50%, transparent 100%)',
    badgeBg: 'linear-gradient(135deg, #e0f2fe, #38bdf8)',
    badgeText: '#082f49',
    ring: 'linear-gradient(135deg, #ffffff, #38bdf8, #818cf8)',
    sparkle: '#e0f2fe',
    emoji: '💎',
  },
  emerald_dragon: {
    bg: 'linear-gradient(90deg, rgba(6,78,59,0.95) 0%, rgba(4,120,87,0.9) 50%, rgba(6,44,34,0.96) 100%)',
    border: 'rgba(52,211,153,0.82)',
    glow: '0 4px 16px rgba(16,185,129,0.45)',
    sheen: 'linear-gradient(90deg, transparent 0%, rgba(209,250,229,0.58) 50%, transparent 100%)',
    badgeBg: 'linear-gradient(135deg, #a7f3d0, #fbbf24)',
    badgeText: '#022c22',
    ring: 'linear-gradient(135deg, #a7f3d0, #10b981, #eab308)',
    sparkle: '#bbf7d0',
    emoji: '🐉',
  },
};

export function CustomEntryBanner({
  entryStyle = 'aurora_galaxy',
  displayName,
  avatarUrl,
  level,
  className = '',
}: {
  entryStyle?: CustomEntryStyle;
  displayName: string;
  avatarUrl?: string;
  level: number;
  className?: string;
}) {
  const theme = CUSTOM_ENTRY_THEMES[entryStyle] ?? CUSTOM_ENTRY_THEMES.aurora_galaxy;
  const safeAvatar = sanitizeDisplayMediaUrl(avatarUrl);
  const initial = (displayName || 'ع').trim().charAt(0);

  return (
    <div
      dir="ltr"
      data-custom-entry-style={entryStyle}
      className={`relative flex h-[44px] w-full items-center gap-2 overflow-hidden rounded-full border py-1 pl-2 pr-1.5 select-none ${className}`}
      style={{
        background: theme.bg,
        borderColor: theme.border,
        boxShadow: theme.glow,
      }}
    >
      {/* Animated sheen sweep */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
        <div
          className="animate-entry-sheen h-full w-[38%]"
          style={{ background: theme.sheen }}
        />
      </div>

      {/* Sparkles */}
      <span
        aria-hidden="true"
        className="animate-entry-sparkle pointer-events-none absolute left-[24%] top-[16%] h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: theme.sparkle, boxShadow: `0 0 8px ${theme.sparkle}` }}
      />
      <span
        aria-hidden="true"
        className="animate-entry-sparkle pointer-events-none absolute left-[58%] bottom-[16%] h-1.5 w-1.5 rounded-full"
        style={{
          backgroundColor: theme.sparkle,
          boxShadow: `0 0 8px ${theme.sparkle}`,
          animationDelay: '0.55s',
        }}
      />
      <span
        aria-hidden="true"
        className="animate-entry-sparkle pointer-events-none absolute left-[76%] top-[20%] h-1 w-1 rounded-full"
        style={{
          backgroundColor: theme.sparkle,
          boxShadow: `0 0 6px ${theme.sparkle}`,
          animationDelay: '1.1s',
        }}
      />

      {/* Level badge + accent emoji */}
      <span
        className="relative z-10 inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-[2px] text-[9.5px] font-black leading-none shadow-sm"
        style={{ background: theme.badgeBg, color: theme.badgeText }}
      >
        <span>{theme.emoji}</span>
        <span className="font-mono-num">Lv.{level}</span>
      </span>

      {/* Arabic name + join text */}
      <div dir="rtl" className="relative z-10 min-w-0 flex-1 text-right">
        <p className="truncate whitespace-nowrap text-[11px] font-extrabold leading-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.7)]">
          {displayName} انضم إلى الغرفة
        </p>
      </div>

      {/* Avatar inside animated glowing ring */}
      <div
        className="relative z-10 flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full p-[2px]"
        style={{ background: theme.ring }}
      >
        <div className="h-full w-full overflow-hidden rounded-full bg-[#1a0b33]">
          {safeAvatar ? (
            <img
              src={safeAvatar}
              alt={displayName}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xs font-black text-white">
              {initial}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

