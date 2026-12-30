import React from 'react';
import { Bot } from 'lucide-react';
import { findCosmeticItem } from '../data/cosmeticsRegistry';
import { Avatar } from './Avatar';

export interface GamePlayerAvatarCardProps {
  uid: string;
  displayName: string;
  avatarUrl?: string;
  avatarFrameId?: string;
  isSelf?: boolean;
  isTurn?: boolean;
  /** Remaining turn fraction between 0 and 1 for the soft green clockwise countdown overlay */
  turnProgress?: number;
  isAuto?: boolean;
  isForfeited?: boolean;
  isSpeaking?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  testId?: string;
  ariaLabel?: string;
  throwTargetUid?: string;
  onClick?: () => void;
  /** Tiny overlays tucked around the avatar frame (e.g., card shield, mic dot, sticker, pinned throw) */
  avatarOverlay?: React.ReactNode;
  /** Optional compact badge displayed right beneath the username (e.g., timer pill, square dot, pass badge) */
  belowContent?: React.ReactNode;
  /** Extra outer className */
  className?: string;
  /** Toggle showing username below the frame (defaults to true) */
  showName?: boolean;
  /** Max width class for username pill below frame */
  nameMaxWidthClass?: string;
}

const AVATAR_PROP_SIZE: Record<
  NonNullable<GamePlayerAvatarCardProps['size']>,
  'xs' | 'sm' | 'md' | 'lg'
> = {
  xs: 'xs',
  sm: 'sm',
  md: 'md',
  lg: 'lg',
};

/**
 * Unified luxury game player avatar card modeled after Domino's design:
 * circular photo + equipped frame (or gold ring), soft translucent green
 * radial turn countdown overlay, gray bot icon when auto-playing,
 * and the username cleanly placed directly below the frame.
 */
export const GamePlayerAvatarCard: React.FC<GamePlayerAvatarCardProps> = ({
  uid,
  displayName,
  avatarUrl,
  avatarFrameId,
  isSelf = false,
  isTurn = false,
  turnProgress = 1,
  isAuto = false,
  isForfeited = false,
  isSpeaking = false,
  size = 'md',
  testId,
  ariaLabel,
  throwTargetUid,
  onClick,
  avatarOverlay,
  belowContent,
  className = '',
  showName = true,
  nameMaxWidthClass = 'max-w-[78px]',
}) => {
  const customFrame = findCosmeticItem(avatarFrameId);
  const hasCustomFrame = Boolean(customFrame && customFrame.category === 'avatar_frame');
  const clampedProgress = Math.max(0, Math.min(1, turnProgress));
  const deg = Math.round(clampedProgress * 360);
  const showGreenTimer = isTurn && !isAuto && !isForfeited;
  const resolvedTestId = testId ?? (isSelf ? `game-player-self-${uid}` : `game-player-avatar-${uid}`);
  const shortLabel = displayName?.trim() || 'لاعب';

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
      data-testid={resolvedTestId}
      aria-label={ariaLabel ?? `ملف اللاعب ${shortLabel}`}
      className={[
        'group relative flex shrink-0 flex-col items-center gap-1 transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-amber-300',
        isForfeited ? 'opacity-50 grayscale' : '',
        onClick ? 'cursor-pointer' : 'cursor-default',
        className,
      ].join(' ')}
    >
      {/* Circular Avatar + Frame */}
      <div
        data-throw-target-uid={throwTargetUid ?? uid}
        className={`relative flex shrink-0 items-center justify-center rounded-full ${
          isAuto ? 'grayscale brightness-90' : ''
        } ${
          isSpeaking && !isForfeited
            ? 'ring-2 ring-emerald-300/90 shadow-[0_0_16px_rgba(52,211,153,0.68)]'
            : ''
        }`}
      >
        {hasCustomFrame ? (
          <Avatar
            src={avatarUrl}
            name={shortLabel}
            size={AVATAR_PROP_SIZE[size]}
            avatarFrameId={avatarFrameId}
          />
        ) : (
          <div
            className={`rounded-full p-[2.5px] shadow-[0_6px_16px_rgba(0,0,0,0.65)] ${
              showGreenTimer
                ? 'bg-gradient-to-b from-emerald-300/90 via-emerald-500/80 to-emerald-700/85'
                : 'bg-gradient-to-b from-[#fce694]/90 via-[#d8a73a]/85 to-[#8e6312]/90'
            }`}
          >
            <div className="flex items-center justify-center rounded-full bg-[#1a0a38] p-[1.5px]">
              <Avatar
                src={avatarUrl}
                name={shortLabel}
                size={AVATAR_PROP_SIZE[size]}
              />
            </div>
          </div>
        )}

        {/* Soft translucent green radial turn overlay that gradually sweeps away */}
        {showGreenTimer && (
          <div
            aria-hidden="true"
            data-testid="domino-avatar-green-timer"
            style={{
              background: `conic-gradient(rgba(52, 211, 153, 0.36) ${deg}deg, transparent ${deg}deg)`,
            }}
            className="pointer-events-none absolute inset-[2px] z-20 rounded-full ring-2 ring-emerald-300/70 transition-[background] duration-100 ease-linear"
          />
        )}

        {/* Auto-play state: gray bot icon only (NO text) */}
        {isAuto && !isForfeited && (
          <span
            aria-label="لعب تلقائي"
            data-testid={`domino-auto-bot-badge-${uid}`}
            className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center rounded-full bg-slate-900/45"
          >
            <Bot
              className="h-5 w-5 text-slate-300 drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]"
              aria-hidden="true"
            />
          </span>
        )}

        {avatarOverlay}
      </div>

      {/* Username cleanly below the frame */}
      {showName && (
        <span
          dir="auto"
          className={`pointer-events-none z-20 ${nameMaxWidthClass} truncate rounded-full border border-[#d8a73a]/55 bg-[#14072b]/90 px-2 py-[1px] text-center text-[10px] font-black leading-tight text-amber-50 shadow-[0_2px_6px_rgba(0,0,0,0.72)] backdrop-blur-[2px]`}
        >
          {shortLabel}
        </span>
      )}

      {belowContent}
    </button>
  );
};
