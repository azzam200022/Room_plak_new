import React from 'react';
import { Crown, Users } from 'lucide-react';
import type { RoomGameType } from '../types';
import { GameEmblemSvg } from './GameEmblemSvg';

export type RoyalCardVariant = 'hero' | 'side' | 'row';

export interface RoyalGameCardProps {
  gameType: RoomGameType;
  title: string;
  iconUrl: string;
  badgeText: string;
  isLiveCount?: boolean;
  isVip?: boolean;
  variant: RoyalCardVariant;
  isActive?: boolean;
  tiltDirection?: 'left' | 'right' | 'none';
  onCardClick: () => void;
  onPlayClick: () => void;
  onHoverPrefetch?: () => void;
}

const ROYAL_CARD_FRAME_URL = '/assets/games-hub/royal/card_frame.webp';

function GameArt({
  gameType,
  iconUrl,
  title,
  sizeClass,
}: {
  gameType: RoomGameType;
  iconUrl: string;
  title: string;
  sizeClass: string;
}) {
  if (gameType === 'shadow_threads') {
    return (
      <GameEmblemSvg
        type="shadow_threads"
        className={`${sizeClass} drop-shadow-[0_10px_18px_rgba(4,2,14,0.88)] transition-transform duration-200 group-hover:scale-105`}
      />
    );
  }
  return (
    <img
      src={iconUrl}
      alt={title}
      loading="eager"
      decoding="async"
      draggable={false}
      className={`${sizeClass} object-contain drop-shadow-[0_10px_18px_rgba(4,2,14,0.88)] transition-transform duration-200 group-hover:scale-105`}
    />
  );
}

/**
 * Reusable Royal Theater game card built on the illustrated ornate purple/gold
 * card frame asset (`/assets/games-hub/royal/card_frame.webp`).
 */
export const RoyalTheaterGameCard: React.FC<RoyalGameCardProps> = ({
  gameType,
  title,
  iconUrl,
  badgeText,
  isLiveCount = false,
  isVip = false,
  variant,
  isActive = true,
  tiltDirection = 'none',
  onCardClick,
  onPlayClick,
  onHoverPrefetch,
}) => {
  if (variant === 'row') {
    return (
      <div
        role="button"
        tabIndex={0}
        data-testid={`game-card-${gameType}`}
        onPointerEnter={onHoverPrefetch}
        onFocus={onHoverPrefetch}
        onClick={onCardClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onCardClick();
          }
        }}
        className="group relative flex w-full cursor-pointer items-center justify-between gap-3 overflow-hidden rounded-2xl border-[1.5px] border-[#d4af37]/75 bg-[linear-gradient(135deg,#431c6e_0%,#2d124e_55%,#1f0a3a_100%)] px-3.5 py-2.5 shadow-[0_10px_24px_rgba(6,2,18,0.62),inset_0_1px_0_rgba(255,235,168,0.28)] transition-all hover:border-[#f3d47a] active:scale-[0.99]"
      >
        <div className="relative z-10 flex min-w-0 flex-1 items-center gap-3">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center">
            <GameArt
              gameType={gameType}
              iconUrl={iconUrl}
              title={title}
              sizeClass="h-[52px] w-[52px]"
            />
          </div>

          <div className="flex min-w-0 flex-col items-start gap-1.5">
            <div className="flex max-w-full items-center gap-1.5">
              <h3 className="truncate font-display text-[15px] font-black leading-none text-[#f8de8c] drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
                {title}
              </h3>
              {isVip && (
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-[#f5d370]/65 bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-black text-[#ffe699]">
                  <Crown className="h-2.5 w-2.5" aria-hidden="true" />
                  <span>VIP</span>
                </span>
              )}
            </div>

            <span
              data-testid={`game-badge-${gameType}`}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#120624]/80 px-2.5 py-0.5 text-[10.5px] font-bold text-amber-100/90"
            >
              {isLiveCount ? (
                <span
                  className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]"
                  aria-hidden="true"
                />
              ) : (
                <Users className="h-2.5 w-2.5 text-[#e5be62]" aria-hidden="true" />
              )}
              <span className="font-mono-num whitespace-nowrap tabular-nums">{badgeText}</span>
            </span>
          </div>
        </div>

        <button
          type="button"
          data-testid={`game-play-btn-${gameType}`}
          onClick={(e) => {
            e.stopPropagation();
            onPlayClick();
          }}
          className="relative z-10 inline-flex min-h-[40px] min-w-[78px] shrink-0 items-center justify-center rounded-xl border border-[#fff3c2]/85 bg-[linear-gradient(180deg,#fff0b3_0%,#eac359_42%,#c99224_100%)] px-4 text-xs font-black text-[#2a1302] shadow-[0_6px_14px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.72)] transition-transform hover:brightness-105 active:scale-95"
        >
          العب
        </button>
      </div>
    );
  }

  if (variant === 'side') {
    const tiltClass =
      tiltDirection === 'left'
        ? '-rotate-3 -translate-x-1'
        : tiltDirection === 'right'
          ? 'rotate-3 translate-x-1'
          : '';
    return (
      <div
        role="button"
        tabIndex={0}
        data-testid={`game-card-${gameType}`}
        onPointerEnter={onHoverPrefetch}
        onFocus={onHoverPrefetch}
        onClick={onCardClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onCardClick();
          }
        }}
        className={`group relative flex h-[228px] w-[160px] shrink-0 cursor-pointer select-none flex-col items-center justify-center gap-2 px-4 py-6 text-center opacity-88 transition-all duration-200 hover:scale-[1.02] hover:opacity-100 active:scale-95 ${tiltClass}`}
      >
        <img
          src={ROYAL_CARD_FRAME_URL}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full object-fill drop-shadow-[0_12px_22px_rgba(4,1,16,0.72)]"
        />
        <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center pt-1">
          <GameArt
            gameType={gameType}
            iconUrl={iconUrl}
            title={title}
            sizeClass="h-[96px] w-[96px]"
          />
        </div>
        <div className="relative z-10 flex w-full flex-col items-center gap-1 pb-2">
          <h3 className="w-full truncate font-display text-[14px] font-black leading-tight text-[#fce498] drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
            {title}
          </h3>
        </div>
      </div>
    );
  }

  // variant === 'hero' (Center Royal Spotlight Card using the ornate frame asset)
  return (
    <div
      role="button"
      tabIndex={0}
      aria-current={isActive ? 'true' : undefined}
      data-testid={`game-card-${gameType}`}
      onPointerEnter={onHoverPrefetch}
      onFocus={onHoverPrefetch}
      onClick={onCardClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onCardClick();
        }
      }}
      className={`group relative flex h-[284px] w-[202px] sm:h-[304px] sm:w-[216px] shrink-0 cursor-pointer select-none flex-col items-center justify-between px-5 pt-7 pb-6 text-center transition-all duration-300 ease-out active:scale-[0.98] ${
        isActive
          ? 'z-20 scale-100 opacity-100 drop-shadow-[0_0_24px_rgba(245,200,76,0.42)]'
          : 'z-10 scale-[0.84] opacity-85 hover:opacity-100'
      }`}
    >
      {/* Ornate Royal Purple & Gold Card Frame Asset */}
      <img
        src={ROYAL_CARD_FRAME_URL}
        alt=""
        aria-hidden="true"
        draggable={false}
        className={`pointer-events-none absolute inset-0 h-full w-full object-fill transition-all duration-300 ${
          isActive
            ? 'drop-shadow-[0_18px_30px_rgba(4,1,16,0.88)] brightness-105'
            : 'drop-shadow-[0_12px_20px_rgba(4,1,16,0.72)] brightness-90'
        }`}
      />

      {/* Focused warm spotlight cone strictly behind the ACTIVE card only */}
      {isActive && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-8 -z-10 h-32 rounded-full bg-[radial-gradient(circle,rgba(255,230,148,0.42)_0%,rgba(212,175,55,0.16)_48%,transparent_76%)] blur-xl"
        />
      )}

      {/* Optional VIP badge (kept cleanly above artwork, never overlapping) */}
      <div className="relative z-10 flex h-5 items-center justify-center gap-1">
        {isVip && (
          <span className="inline-flex items-center gap-0.5 rounded-full border border-[#f5d370]/75 bg-[#1a0833]/80 px-2 py-0.5 text-[9px] font-black text-[#fff0b8] shadow-sm">
            <Crown className="h-2.5 w-2.5 text-[#f7d469]" aria-hidden="true" />
            <span>VIP</span>
          </span>
        )}
      </div>

      {/* Main Illustrated Game Artwork (cleanly separated from title & player badge) */}
      <div className="relative z-10 flex h-[108px] sm:h-[118px] w-full items-center justify-center">
        <GameArt
          gameType={gameType}
          iconUrl={iconUrl}
          title={title}
          sizeClass="h-[108px] w-[108px] sm:h-[118px] sm:w-[118px]"
        />
      </div>

      {/* Title + Separate Non-Overlapping Player Badge + Metallic Gold Play CTA */}
      <div className="relative z-10 flex w-full flex-col items-center gap-2 pt-1">
        <h2 className="w-full truncate font-display text-[17px] sm:text-[18px] font-black leading-tight text-[#fce498] drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
          {title}
        </h2>

        <span
          data-testid={`game-badge-${gameType}`}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#d4af37]/40 bg-[#120624]/88 px-3 py-1 text-[10.5px] font-extrabold text-amber-50 shadow-inner"
        >
          {isLiveCount ? (
            <span
              className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]"
              aria-hidden="true"
            />
          ) : (
            <Users className="h-3 w-3 text-[#e8c362]" aria-hidden="true" />
          )}
          <span className="font-mono-num whitespace-nowrap tabular-nums">{badgeText}</span>
        </span>

        <button
          type="button"
          data-testid={`game-play-btn-${gameType}`}
          onClick={(e) => {
            e.stopPropagation();
            onPlayClick();
          }}
          className={`mt-0.5 inline-flex min-h-[40px] w-[86%] items-center justify-center rounded-xl border border-[#fff3c2]/90 bg-[linear-gradient(180deg,#fff0b3_0%,#eac359_42%,#c99224_100%)] text-[14px] font-black text-[#2a1202] shadow-[0_8px_18px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.75)] transition-all hover:brightness-105 active:scale-95 ${
            isActive ? 'opacity-100' : 'opacity-70'
          }`}
        >
          العب
        </button>
      </div>
    </div>
  );
};
