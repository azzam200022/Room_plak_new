import { useEffect, useRef, useState } from 'react';
import type { PinnedThrowState, ThrowablePlayEvent } from '../types';
import {
  THROWABLE_ACTIONS_CATALOG,
  findThrowableAction,
  type ThrowActionId,
  type ThrowableActionItem,
} from '../data/throwableActions';
import { playThrowImpactSound, playThrowLaunchSound } from '../utils/throwSoundFx';

interface ActiveThrowFlight {
  event: ThrowablePlayEvent;
  item: ThrowableActionItem;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  phase: 'fly' | 'impact';
}

interface ThrowableStageOverlayProps {
  latestEvent: ThrowablePlayEvent | null;
  sfxMuted?: boolean;
  seenIdsRef: React.MutableRefObject<Set<string>>;
  onImpactComplete?: (event: ThrowablePlayEvent) => void;
}

const SHAKE_IMPACT_STYLES = new Set([
  'egg_splat',
  'tomato_splat',
  'bonk_spin',
  'boom_smoke',
  'fire_blast',
]);

function getElementNode(selector: string): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const nodes = document.querySelectorAll<HTMLElement>(selector);
  for (const el of Array.from(nodes)) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return el;
  }
  return null;
}

function getElementCenter(selector: string): { x: number; y: number } | null {
  const el = getElementNode(selector);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

function triggerAvatarReaction(targetUid: string, item: ThrowableActionItem): void {
  const el = getElementNode(`[data-throw-target-uid="${targetUid}"]`);
  if (!el) return;
  const cls = SHAKE_IMPACT_STYLES.has(item.impactStyle)
    ? 'anim-throw-target-shake'
    : 'anim-throw-target-bounce';
  el.classList.remove('anim-throw-target-shake', 'anim-throw-target-bounce');
  // Force reflow so rapid consecutive hits replay cleanly
  void el.offsetWidth;
  el.classList.add(cls);
  window.setTimeout(() => {
    el.classList.remove(cls);
  }, 580);
}

function renderImpactSvg(item: ThrowableActionItem) {
  switch (item.impactStyle) {
    case 'egg_splat':
      return (
        <svg viewBox="0 0 120 120" className="h-[96px] w-[96px] drop-shadow-[0_8px_16px_rgba(0,0,0,0.68)]">
          {/* Egg white splat */}
          <path
            d="M54 14 C75 10 92 24 91 41 C110 48 112 76 92 84 C96 104 68 114 52 99 C34 114 10 98 18 76 C4 64 10 37 29 36 C28 18 42 16 54 14 Z"
            fill="#fffdf7"
            stroke="#e7e5e4"
            strokeWidth="2.5"
          />
          {/* Dripping white & yolk */}
          <path
            d="M40 78 L36 102"
            stroke="#fffdf7"
            strokeWidth="6"
            strokeLinecap="round"
            className="anim-throw-egg-drip"
          />
          <circle cx="59" cy="56" r="23" fill="#f59e0b" stroke="#fde68a" strokeWidth="2.5" />
          <ellipse cx="50" cy="47" rx="7" ry="4.5" transform="rotate(-25 50 47)" fill="#ffffff" opacity="0.86" />
          <path
            d="M59 77 L59 110"
            stroke="#f59e0b"
            strokeWidth="7"
            strokeLinecap="round"
            className="anim-throw-egg-drip"
          />
          {/* Broken eggshell halves popping out */}
          <path d="M18 30 L34 20 L38 30 L28 36 Z" fill="#fef3c7" stroke="#d6b47c" strokeWidth="2" />
          <path d="M84 22 L102 32 L90 40 L82 32 Z" fill="#fef3c7" stroke="#d6b47c" strokeWidth="2" />
        </svg>
      );
    case 'bonk_spin':
      return (
        <div className="relative flex items-center justify-center">
          {/* Comic slap burst */}
          <svg viewBox="0 0 120 120" className="h-[104px] w-[104px] drop-shadow-[0_8px_16px_rgba(0,0,0,0.65)]">
            <polygon
              points="60,8 71,36 102,22 86,49 114,62 84,74 96,104 66,86 54,114 44,84 14,96 32,68 8,52 38,44 26,16 52,34"
              fill="#fb923c"
              stroke="#fef08a"
              strokeWidth="3"
              opacity="0.88"
            />
          </svg>
          {/* Slapping slipper swinging across avatar */}
          <span
            className="anim-throw-slipper-slap absolute select-none text-[58px] leading-none drop-shadow-[0_10px_18px_rgba(0,0,0,0.8)]"
          >
            🩴
          </span>
          {/* Orbiting dizzy stars */}
          <div className="anim-throw-dizzy-orbit pointer-events-none absolute -top-5 flex h-12 w-12 items-center justify-between text-lg">
            <span>⭐</span>
            <span>💫</span>
          </div>
        </div>
      );
    case 'tomato_splat':
      return (
        <svg viewBox="0 0 120 120" className="h-[96px] w-[96px] drop-shadow-[0_8px_16px_rgba(0,0,0,0.68)]">
          <path
            d="M60 12 C74 14 78 28 96 28 C108 32 104 52 110 64 C112 84 90 92 82 104 C66 112 50 96 36 106 C18 104 20 82 12 70 C6 50 22 40 24 24 C36 16 48 24 60 12 Z"
            fill="#dc2626"
            stroke="#fecaca"
            strokeWidth="2.5"
          />
          <circle cx="44" cy="46" r="7" fill="#fca5a5" opacity="0.55" />
          <circle cx="76" cy="68" r="4.5" fill="#fef08a" opacity="0.8" />
          <circle cx="52" cy="76" r="3.6" fill="#fef08a" opacity="0.8" />
          <circle cx="64" cy="44" r="3" fill="#fef08a" opacity="0.72" />
          <path
            d="M60 92 L60 115"
            stroke="#b91c1c"
            strokeWidth="7"
            strokeLinecap="round"
            className="anim-throw-egg-drip"
          />
          <path d="M56 18 L60 28 L65 16 L60 23 Z" fill="#16a34a" />
        </svg>
      );
    case 'boom_smoke':
      return (
        <svg viewBox="0 0 120 120" className="h-[98px] w-[98px] drop-shadow-[0_8px_18px_rgba(0,0,0,0.75)]">
          <polygon
            points="60,6 74,34 106,24 88,52 114,72 82,78 86,110 60,88 34,110 38,78 6,72 32,52 14,24 46,34"
            fill="#a855f7"
            stroke="#fef08a"
            strokeWidth="3"
          />
          <polygon
            points="60,24 70,44 92,38 78,56 94,72 72,74 72,94 60,78 48,94 48,74 26,72 42,56 28,38 50,44"
            fill="#fde047"
          />
        </svg>
      );
    case 'kiss_mark':
      return (
        <span
          className="select-none text-[60px] leading-none drop-shadow-[0_8px_18px_rgba(236,72,153,0.7)]"
          style={{ filter: 'drop-shadow(0 0 14px #ec4899)' }}
        >
          💋
        </span>
      );
    case 'crown_drop':
      return (
        <div className="relative flex flex-col items-center">
          <span
            className="select-none text-[58px] leading-none drop-shadow-[0_8px_16px_rgba(250,204,21,0.72)]"
            style={{ filter: 'drop-shadow(0 0 16px #fde047)' }}
          >
            👑
          </span>
        </div>
      );
    default:
      return (
        <span
          className="select-none text-[56px] leading-none drop-shadow-[0_8px_18px_rgba(0,0,0,0.75)]"
          style={{ filter: `drop-shadow(0 0 16px ${item.accentHex})` }}
        >
          {item.emoji}
        </span>
      );
  }
}

export function ThrowableStageOverlay({
  latestEvent,
  sfxMuted = false,
  seenIdsRef,
  onImpactComplete,
}: ThrowableStageOverlayProps) {
  const [flights, setFlights] = useState<ActiveThrowFlight[]>([]);
  const onImpactRef = useRef(onImpactComplete);
  onImpactRef.current = onImpactComplete;

  const timersRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) {
        window.clearTimeout(id);
      }
      timers.clear();
    };
  }, []);

  useEffect(() => {
    if (!latestEvent) return;
    if (seenIdsRef.current.has(latestEvent.throwId)) return;
    seenIdsRef.current.add(latestEvent.throwId);
    if (seenIdsRef.current.size > 200) {
      const oldest = seenIdsRef.current.values().next().value;
      if (oldest) seenIdsRef.current.delete(oldest);
    }

    const item = findThrowableAction(latestEvent.actionId);
    if (!item) return;

    const vw = typeof window !== 'undefined' ? window.innerWidth : 400;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 760;

    const targetPos =
      getElementCenter(`[data-throw-target-uid="${latestEvent.targetUid}"]`) ?? {
        x: vw / 2,
        y: vh * 0.28,
      };
    const senderPos =
      getElementCenter(`[data-throw-target-uid="${latestEvent.senderUid}"]`) ?? {
        x: latestEvent.senderUid === latestEvent.targetUid ? vw * 0.25 : vw * 0.5,
        y: vh * 0.84,
      };

    const flightId = latestEvent.throwId;
    if (!sfxMuted) {
      playThrowLaunchSound();
    }

    setFlights((prev) => [
      ...prev.slice(-6),
      {
        event: latestEvent,
        item,
        fromX: senderPos.x,
        fromY: senderPos.y,
        toX: targetPos.x,
        toY: targetPos.y,
        phase: 'fly',
      },
    ]);

    const impactTimer = window.setTimeout(() => {
      timersRef.current.delete(impactTimer);
      if (!sfxMuted) {
        playThrowImpactSound(item.id);
      }
      // Refresh target coordinates right at landing so scrolling/resizing stays dead-on!
      const freshTarget = getElementCenter(
        `[data-throw-target-uid="${latestEvent.targetUid}"]`
      );
      triggerAvatarReaction(latestEvent.targetUid, item);
      setFlights((prev) =>
        prev.map((f) =>
          f.event.throwId === flightId
            ? {
                ...f,
                phase: 'impact',
                toX: freshTarget?.x ?? f.toX,
                toY: freshTarget?.y ?? f.toY,
              }
            : f
        )
      );
      onImpactRef.current?.(latestEvent);
    }, 520);
    timersRef.current.add(impactTimer);

    const clearTimer = window.setTimeout(() => {
      timersRef.current.delete(clearTimer);
      setFlights((prev) => prev.filter((f) => f.event.throwId !== flightId));
    }, 2250);
    timersRef.current.add(clearTimer);
  }, [latestEvent, sfxMuted, seenIdsRef]);

  if (flights.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[92] overflow-hidden"
    >
      {flights.map((f) => {
        const dx = f.toX - f.fromX;
        const dy = f.toY - f.fromY;
        return (
          <div key={f.event.throwId}>
            {f.phase === 'fly' && (
              <div
                style={
                  {
                    left: `${f.fromX}px`,
                    top: `${f.fromY}px`,
                    '--throw-dx': `${dx}px`,
                    '--throw-dy': `${dy}px`,
                  } as React.CSSProperties
                }
                className="anim-throw-flight fixed -translate-x-1/2 -translate-y-1/2"
              >
                <span className="inline-block select-none text-[42px] leading-none drop-shadow-[0_8px_16px_rgba(0,0,0,0.75)]">
                  {f.item.emoji}
                </span>
              </div>
            )}

            {f.phase === 'impact' && (
              <div
                data-testid={`throw-impact-${f.item.id}`}
                style={{ left: `${f.toX}px`, top: `${f.toY}px` }}
                className="fixed -translate-x-1/2 -translate-y-1/2"
              >
                <div className="anim-throw-impact relative flex items-center justify-center">
                  <span
                    className="anim-throw-ring pointer-events-none absolute h-[80px] w-[80px] rounded-full border-2"
                    style={{
                      borderColor: f.item.accentHex,
                      boxShadow: `0 0 22px ${f.item.accentHex}`,
                    }}
                  />
                  {renderImpactSvg(f.item)}
                  {f.item.particleEmojis.map((pe, idx) => {
                    const angle =
                      (idx / f.item.particleEmojis.length) * Math.PI * 2 - Math.PI / 4;
                    const dist = 52;
                    return (
                      <span
                        key={`${f.event.throwId}-p-${idx}`}
                        style={
                          {
                            '--p-x': `${Math.round(Math.cos(angle) * dist)}px`,
                            '--p-y': `${Math.round(Math.sin(angle) * dist)}px`,
                          } as React.CSSProperties
                        }
                        className="anim-throw-particle absolute select-none text-lg"
                      >
                        {pe}
                      </span>
                    );
                  })}
                  <span className="absolute -bottom-7 whitespace-nowrap rounded-full border border-white/20 bg-[#14072b]/92 px-2 py-0.5 text-[10px] font-black text-amber-200 shadow-lg">
                    {f.event.senderName} ← {f.item.label}
                  </span>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

interface PinnedThrowBadgeProps {
  pinned?: PinnedThrowState | null;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

function renderPinnedIcon(item: ThrowableActionItem, sizePx: string) {
  if (item.id === 'egg') {
    return (
      <svg viewBox="0 0 48 48" className={sizePx}>
        <path
          d="M21 5 C31 4 38 10 37 18 C45 21 46 33 37 36 C39 43 27 46 21 41 C13 46 4 40 8 32 C2 26 5 15 13 14 C13 7 17 6 21 5 Z"
          fill="#fffdf7"
          stroke="#d6d3d1"
          strokeWidth="2"
        />
        <circle cx="23" cy="23" r="10" fill="#f59e0b" stroke="#fde68a" strokeWidth="1.5" />
        <ellipse cx="19.5" cy="19.5" rx="3" ry="1.8" transform="rotate(-25 19.5 19.5)" fill="#fff" opacity="0.88" />
        <path d="M23 32 L23 44" stroke="#f59e0b" strokeWidth="3.2" strokeLinecap="round" />
      </svg>
    );
  }
  if (item.id === 'tomato') {
    return (
      <svg viewBox="0 0 48 48" className={sizePx}>
        <path
          d="M24 5 C30 6 32 12 39 12 C44 14 42 22 44 27 C45 35 36 39 33 43 C27 46 20 40 14 43 C7 42 8 34 5 29 C3 21 9 16 10 10 C15 7 19 10 24 5 Z"
          fill="#dc2626"
          stroke="#fecaca"
          strokeWidth="1.6"
        />
        <circle cx="18" cy="19" r="2.8" fill="#fca5a5" opacity="0.6" />
        <circle cx="29" cy="28" r="1.8" fill="#fef08a" opacity="0.85" />
        <path d="M24 37 L24 46" stroke="#b91c1c" strokeWidth="3.2" strokeLinecap="round" />
      </svg>
    );
  }
  if (item.id === 'slipper') {
    return (
      <span
        className="inline-block -rotate-12 select-none leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]"
        style={{ fontSize: 'inherit' }}
      >
        🩴
      </span>
    );
  }
  return (
    <span
      className="inline-block select-none leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]"
      style={{ fontSize: 'inherit' }}
    >
      {item.emoji}
    </span>
  );
}

/**
 * Persistent mini-badge pinned to the side of a player's avatar frame until
 * replaced by a newer throwable action.
 */
export function PinnedThrowBadge({
  pinned,
  size = 'sm',
  className = '',
}: PinnedThrowBadgeProps) {
  if (!pinned) return null;
  const item = findThrowableAction(pinned.actionId);
  if (!item) return null;

  const boxClass =
    size === 'xs'
      ? 'h-5 w-5 text-[11px]'
      : size === 'md'
        ? 'h-7 w-7 text-[15px]'
        : 'h-6 w-6 text-[13px]';
  const svgClass = size === 'xs' ? 'h-4 w-4' : size === 'md' ? 'h-5.5 w-5.5' : 'h-4.5 w-4.5';

  return (
    <span
      key={pinned.throwId}
      data-testid={`pinned-throw-${item.id}`}
      title={`${item.label} من ${pinned.senderName}`}
      aria-label={`${item.label} من ${pinned.senderName}`}
      style={{
        borderColor: `${item.accentHex}CC`,
        boxShadow: `0 3px 10px rgba(0,0,0,0.65), 0 0 8px ${item.accentHex}66`,
      }}
      className={`anim-throw-pin-swap pointer-events-none absolute z-[22] flex items-center justify-center rounded-full border bg-[#190933]/92 ${boxClass} ${className || '-left-2 top-1/2 -translate-y-1/2'}`}
    >
      <span className="anim-throw-pin-idle flex items-center justify-center">
        {renderPinnedIcon(item, svgClass)}
      </span>
    </span>
  );
}

interface ThrowableActionBarProps {
  title?: string;
  compact?: boolean;
  onSelectAction: (actionId: ThrowActionId) => void;
}

export function ThrowableActionBar({
  title = 'إرسال حركة تفاعلية',
  compact = false,
  onSelectAction,
}: ThrowableActionBarProps) {
  return (
    <div className="rounded-2xl border border-amber-300/25 bg-black/30 p-2">
      {title && (
        <p className="mb-1.5 text-center text-[10px] font-bold text-amber-200">
          {title}
        </p>
      )}
      <div
        className={
          THROWABLE_ACTIONS_CATALOG.length <= 8
            ? 'grid grid-cols-4 gap-1.5'
            : 'grid grid-flow-col grid-rows-2 auto-cols-[minmax(52px,1fr)] gap-1.5 overflow-x-auto pb-1'
        }
      >
        {THROWABLE_ACTIONS_CATALOG.map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`throw-action-btn-${item.id}`}
            onClick={() => onSelectAction(item.id)}
            title={item.label}
            className={`flex flex-col items-center justify-center rounded-xl border border-white/12 bg-[#2a1252]/85 transition-transform hover:scale-105 hover:border-amber-300/70 active:scale-90 ${
              compact ? 'h-11 px-1.5' : 'h-12 px-1.5'
            }`}
          >
            <span className={compact ? 'text-lg leading-none' : 'text-xl leading-none'}>
              {item.emoji}
            </span>
            <span className="mt-0.5 text-[9px] font-bold text-purple-100/90 whitespace-nowrap">
              {item.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
