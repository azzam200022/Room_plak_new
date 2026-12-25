import { useEffect, useState } from 'react';
import type { ThrowablePlayEvent } from '../types';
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
  /** Optional fallback origin/target selector if specific user avatar is off-screen */
  seenIdsRef: React.MutableRefObject<Set<string>>;
}

function getElementCenter(selector: string): { x: number; y: number } | null {
  if (typeof document === 'undefined') return null;
  const nodes = document.querySelectorAll<HTMLElement>(selector);
  for (const el of Array.from(nodes)) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    }
  }
  return null;
}

function renderImpactSvg(item: ThrowableActionItem) {
  switch (item.impactStyle) {
    case 'egg_splat':
      return (
        <svg viewBox="0 0 120 120" className="h-[88px] w-[88px] drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)]">
          <path
            d="M54 14 C75 10 92 24 91 41 C110 48 112 76 92 84 C96 104 68 114 52 99 C34 114 10 98 18 76 C4 64 10 37 29 36 C28 18 42 16 54 14 Z"
            fill="#fffdf7"
            stroke="#e7e5e4"
            strokeWidth="2.5"
          />
          <circle cx="58" cy="58" r="24" fill="#f59e0b" stroke="#fde68a" strokeWidth="2.5" />
          <ellipse cx="49" cy="49" rx="7" ry="4.5" transform="rotate(-25 49 49)" fill="#ffffff" opacity="0.82" />
          <path d="M58 82 L58 106" stroke="#f59e0b" strokeWidth="6" strokeLinecap="round" opacity="0.85" />
          <path d="M40 78 L36 96" stroke="#fffdf7" strokeWidth="5" strokeLinecap="round" opacity="0.85" />
        </svg>
      );
    case 'tomato_splat':
      return (
        <svg viewBox="0 0 120 120" className="h-[88px] w-[88px] drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)]">
          <path
            d="M60 12 C74 14 78 28 96 28 C108 32 104 52 110 64 C112 84 90 92 82 104 C66 112 50 96 36 106 C18 104 20 82 12 70 C6 50 22 40 24 24 C36 16 48 24 60 12 Z"
            fill="#dc2626"
            stroke="#fecaca"
            strokeWidth="2"
          />
          <circle cx="44" cy="46" r="6" fill="#fca5a5" opacity="0.5" />
          <circle cx="76" cy="70" r="4" fill="#fef08a" opacity="0.7" />
          <circle cx="52" cy="76" r="3.2" fill="#fef08a" opacity="0.7" />
          <path d="M60 94 L60 112" stroke="#b91c1c" strokeWidth="6" strokeLinecap="round" />
        </svg>
      );
    case 'boom_smoke':
      return (
        <svg viewBox="0 0 120 120" className="h-[92px] w-[92px] drop-shadow-[0_6px_16px_rgba(0,0,0,0.7)]">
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
    default:
      return (
        <span
          className="select-none text-[54px] leading-none drop-shadow-[0_8px_18px_rgba(0,0,0,0.75)]"
          style={{ filter: `drop-shadow(0 0 14px ${item.accentHex})` }}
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
}: ThrowableStageOverlayProps) {
  const [flights, setFlights] = useState<ActiveThrowFlight[]>([]);

  useEffect(() => {
    if (!latestEvent) return;
    if (seenIdsRef.current.has(latestEvent.throwId)) return;
    seenIdsRef.current.add(latestEvent.throwId);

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
      if (!sfxMuted) {
        playThrowImpactSound(item.id);
      }
      setFlights((prev) =>
        prev.map((f) =>
          f.event.throwId === flightId ? { ...f, phase: 'impact' } : f
        )
      );
    }, 520);

    const clearTimer = window.setTimeout(() => {
      setFlights((prev) => prev.filter((f) => f.event.throwId !== flightId));
    }, 2250);

    return () => {
      window.clearTimeout(impactTimer);
      window.clearTimeout(clearTimer);
    };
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
                <span className="inline-block select-none text-[40px] leading-none drop-shadow-[0_8px_16px_rgba(0,0,0,0.75)]">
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
                  {/* Soft impact glow ring */}
                  <span
                    className="anim-throw-ring pointer-events-none absolute h-[76px] w-[76px] rounded-full border-2"
                    style={{
                      borderColor: f.item.accentHex,
                      boxShadow: `0 0 22px ${f.item.accentHex}`,
                    }}
                  />
                  {renderImpactSvg(f.item)}
                  {/* Radial bursting mini particles */}
                  {f.item.particleEmojis.map((pe, idx) => {
                    const angle = (idx / f.item.particleEmojis.length) * Math.PI * 2 - Math.PI / 4;
                    const dist = 48;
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
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {THROWABLE_ACTIONS_CATALOG.map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`throw-action-btn-${item.id}`}
            onClick={() => onSelectAction(item.id)}
            title={item.label}
            className={`flex shrink-0 flex-col items-center justify-center rounded-xl border border-white/12 bg-[#2a1252]/85 transition-transform hover:scale-105 hover:border-amber-300/70 active:scale-90 ${
              compact ? 'h-10 min-w-[44px] px-1.5' : 'h-12 min-w-[50px] px-1.5'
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
