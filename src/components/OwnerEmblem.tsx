import type { ReactNode } from 'react';
import { Infinity as InfinityIcon } from 'lucide-react';

interface OwnerCrestSvgProps {
  className?: string;
  title?: string;
}

/**
 * شعار الملكية الرئيسي الحصري — درع ملكي مثمن بتاج ثلاثي القمم وختم ماسي ذهبي
 */
export function OwnerCrestSvg({
  className = 'h-4 w-4',
  title = 'المالك الرئيسي للمنصة',
}: OwnerCrestSvgProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      <defs>
        <linearGradient id="sawtna-owner-gold" x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <linearGradient id="sawtna-owner-shield" x1="16" y1="4" x2="16" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B1D73" />
          <stop offset="55%" stopColor="#1B0E38" />
          <stop offset="100%" stopColor="#0D061D" />
        </linearGradient>
      </defs>
      {/* Royal Shield Frame */}
      <path
        d="M16 2.5L26.5 6.8V15.4C26.5 22.1 21.9 27.1 16 29.5C10.1 27.1 5.5 22.1 5.5 15.4V6.8L16 2.5Z"
        fill="url(#sawtna-owner-shield)"
        stroke="url(#sawtna-owner-gold)"
        strokeWidth="1.8"
      />
      {/* Inner Facet Ring */}
      <path
        d="M16 5.4L23.8 8.6V15.2C23.8 20.3 20.4 24.3 16 26.3C11.6 24.3 8.2 20.3 8.2 15.2V8.6L16 5.4Z"
        stroke="#FDE68A"
        strokeOpacity="0.35"
        strokeWidth="0.9"
      />
      {/* Sovereign Three-Peak Crown */}
      <path
        d="M10.2 18.6L9.4 12.2L13.1 14.9L16 9.8L18.9 14.9L22.6 12.2L21.8 18.6H10.2Z"
        fill="url(#sawtna-owner-gold)"
      />
      {/* Crown Base Bar & Center Diamond */}
      <rect x="10.2" y="19.8" width="11.6" height="2" rx="1" fill="url(#sawtna-owner-gold)" />
      <path d="M16 13.8L17.4 15.5L16 17.2L14.6 15.5L16 13.8Z" fill="#FEF9C3" />
    </svg>
  );
}

interface OwnerEmblemProps {
  variant?: 'icon' | 'mark' | 'seal';
  email?: string;
  className?: string;
  children?: ReactNode;
}

export function OwnerEmblem({
  variant = 'mark',
  email = 'zzam8160@gmail.com',
  className = '',
  children,
}: OwnerEmblemProps) {
  if (variant === 'icon') {
    return (
      <span
        data-testid="primary-owner-crest-icon"
        title="المالك الرئيسي للمنصة"
        className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      >
        <span
          aria-hidden="true"
          className="royal-halo-pulse pointer-events-none absolute -inset-1 rounded-full bg-amber-400/35 blur-[5px]"
        />
        <OwnerCrestSvg className="royal-crest-glow relative z-10 h-4 w-4" />
      </span>
    );
  }

  if (variant === 'seal') {
    return (
      <div
        data-testid="primary-owner-seal-card"
        className={`royal-room-sheen relative overflow-hidden rounded-2xl border border-amber-300/55 bg-gradient-to-l from-[#241447]/95 via-[#160d30]/95 to-[#28184d]/95 px-3.5 py-2.5 shadow-[0_12px_32px_-12px_rgba(245,158,11,0.62),inset_0_1px_0_rgba(254,240,138,0.28)] ${className}`}
      >
        <div className="relative z-10 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-300/55 bg-[#0D071E] shadow-[0_0_14px_rgba(245,196,81,0.3)]">
              <span
                aria-hidden="true"
                className="royal-halo-pulse pointer-events-none absolute inset-0 rounded-xl bg-amber-400/20 blur-sm"
              />
              <OwnerCrestSvg className="royal-crest-glow relative z-10 h-7 w-7" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-xs font-extrabold text-amber-100 drop-shadow-[0_1px_6px_rgba(245,196,81,0.35)]">
                  شعار الملكية الرئيسية الموثّق
                </p>
              </div>
              <p dir="ltr" className="truncate font-mono-num text-[10.5px] font-semibold text-slate-200">
                {email}
              </p>
            </div>
          </div>

          <span className="royal-badge-sheen royal-vip-pill inline-flex shrink-0 items-center gap-1 rounded-xl border bg-amber-400/18 px-2.5 py-1 text-[10.5px] font-extrabold text-amber-100">
            <InfinityIcon className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
            <span>بلا حدود</span>
          </span>
        </div>
        {children}
      </div>
    );
  }

  return (
    <span
      data-testid="primary-owner-mark"
      className={`royal-badge-sheen royal-vip-pill inline-flex shrink-0 items-center gap-1 rounded-md border bg-gradient-to-l from-amber-500/28 via-yellow-400/18 to-amber-500/16 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-100 ${className}`}
    >
      <OwnerCrestSvg className="royal-crest-glow h-3.5 w-3.5 shrink-0" />
      <span className="whitespace-nowrap">المالك الرئيسي</span>
    </span>
  );
}
