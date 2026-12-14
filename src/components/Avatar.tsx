import { useState } from 'react';
import { OwnerCrestSvg } from './OwnerEmblem';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isSpeaking?: boolean;
  isMuted?: boolean;
  isOnline?: boolean;
  isPrimaryOwner?: boolean;
  showOwnerBadge?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-12 w-12 text-sm',
  lg: 'h-16 w-16 text-lg',
  xl: 'h-20 w-20 text-xl',
};

const PALETTES = [
  'from-amber-400/30 to-orange-700/35 text-amber-100 border-amber-400/40',
  'from-emerald-400/30 to-teal-800/35 text-emerald-100 border-emerald-400/40',
  'from-sky-400/30 to-indigo-800/35 text-sky-100 border-sky-400/40',
  'from-fuchsia-400/30 to-rose-800/35 text-rose-100 border-rose-400/40',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`;
  }
  return (name.trim().slice(0, 2) || 'س').toUpperCase();
}

function getPaletteIndex(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) % PALETTES.length;
  }
  return Math.abs(hash) % PALETTES.length;
}

export function Avatar({
  src,
  name,
  size = 'md',
  isSpeaking = false,
  isOnline,
  isPrimaryOwner = false,
  showOwnerBadge = true,
}: AvatarProps) {
  const [imgError, setImgError] = useState(false);
  const showImage = Boolean(src && !imgError);
  const paletteClass = PALETTES[getPaletteIndex(name)];

  return (
    <div className="relative inline-flex shrink-0 items-center justify-center">
      <div
        className={`relative overflow-hidden rounded-full border transition-shadow duration-200 ${
          isSpeaking
            ? 'ring-2 ring-amber-300 border-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.38)]'
            : isPrimaryOwner
              ? 'ring-2 ring-amber-400/75 border-amber-300 shadow-[0_0_14px_rgba(245,158,11,0.32)]'
              : 'border-amber-100/20'
        } ${SIZE_CLASSES[size]} flex items-center justify-center font-semibold bg-[#181430]`}
      >
        {showImage ? (
          <img
            src={src}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div
            className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${paletteClass}`}
          >
            <span>{getInitials(name)}</span>
          </div>
        )}
      </div>
      {typeof isOnline === 'boolean' && (
        <span
          title={isOnline ? 'متصل الآن' : 'غير متصل'}
          className={`absolute bottom-0 left-0 h-2.5 w-2.5 rounded-full border-2 border-[#0F0D22] ${
            isOnline ? 'bg-emerald-400' : 'bg-slate-600'
          }`}
        />
      )}
      {isPrimaryOwner && showOwnerBadge && size !== 'xs' && (
        <span
          title="المالك الرئيسي للمنصة"
          className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#090612] shadow"
        >
          <OwnerCrestSvg className="h-3.5 w-3.5" />
        </span>
      )}
    </div>
  );
}
