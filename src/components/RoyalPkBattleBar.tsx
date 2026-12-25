import { useEffect, useState } from 'react';
import { Crown, Gift, Swords, Timer, Trash2, Trophy } from 'lucide-react';
import type { RoomPkBattleEvent } from '../types';
import { Avatar } from './Avatar';

interface RoyalPkBattleBarProps {
  event: RoomPkBattleEvent;
  canManage: boolean;
  onGiftCompetitor: (uid: string) => void;
  onClear?: () => Promise<{ ok: boolean; error?: string }> | void;
  variant?: 'inline' | 'modal';
}

function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function RoyalPkBattleBar({
  event,
  canManage,
  onGiftCompetitor,
  onClear,
  variant = 'inline',
}: RoyalPkBattleBarProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyClear, setBusyClear] = useState(false);

  useEffect(() => {
    if (event.status === 'finished') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(id);
  }, [event.id, event.status, event.endsAt]);

  const remainingMs = event.status === 'finished' ? 0 : Math.max(0, event.endsAt - nowMs);
  const isUrgent = event.status === 'playing' && remainingMs > 0 && remainingMs <= 15000;
  const isFinished = event.status === 'finished';

  const scoreA = event.competitorA.score;
  const scoreB = event.competitorB.score;
  const total = scoreA + scoreB;
  const pctA = total === 0 ? 50 : Math.min(92, Math.max(8, Math.round((scoreA / total) * 100)));
  const pctB = 100 - pctA;

  const isAWinner = isFinished && !event.isTie && event.winnerUid === event.competitorA.uid;
  const isBWinner = isFinished && !event.isTie && event.winnerUid === event.competitorB.uid;

  const handleClear = async () => {
    if (!onClear || busyClear) return;
    setBusyClear(true);
    try {
      await onClear();
    } finally {
      setBusyClear(false);
    }
  };

  return (
    <div
      data-testid="room-pk-battle-bar"
      className={`relative w-full overflow-hidden rounded-2xl border backdrop-blur-md shadow-[0_8px_24px_rgba(0,0,0,0.42)] ${
        isFinished
          ? 'border-amber-300/75 bg-[linear-gradient(135deg,rgba(48,24,78,0.92)_0%,rgba(24,10,46,0.94)_50%,rgba(54,28,16,0.92)_100%)]'
          : 'border-[#e5ba56]/55 bg-[linear-gradient(90deg,rgba(126,22,56,0.82)_0%,rgba(24,10,48,0.88)_50%,rgba(88,28,135,0.84)_100%)]'
      } ${variant === 'modal' ? 'p-3.5' : 'px-2.5 py-2'}`}
    >
      {/* Top status strip: timer / finished banner + manage clear */}
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-amber-200">
          {isFinished ? (
            <Trophy className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
          ) : (
            <Swords className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
          )}
          <span>
            {isFinished
              ? event.isTie
                ? 'انتهت الجولة · تعادل!'
                : `الفائز: ${event.winnerName || 'لاعب'}`
              : 'منافسة الهدايا'}
          </span>
        </span>

        <div className="flex items-center gap-1.5">
          <span
            data-testid="pk-battle-timer"
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono-num text-[10.5px] font-black leading-none ${
              isFinished
                ? 'border-amber-300/50 bg-amber-400/20 text-amber-100'
                : isUrgent
                  ? 'animate-pulse border-rose-300/80 bg-rose-500/35 text-rose-100'
                  : 'border-amber-300/45 bg-black/40 text-amber-200'
            }`}
          >
            <Timer className="h-3 w-3" aria-hidden="true" />
            {isFinished ? '00:00' : formatCountdown(remainingMs)}
          </span>

          {canManage && onClear && (
            <button
              type="button"
              disabled={busyClear}
              onClick={() => void handleClear()}
              data-testid="pk-battle-clear-btn"
              aria-label={isFinished ? 'إغلاق نتيجة المنافسة' : 'إنهاء المنافسة'}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-white/15 bg-black/35 text-slate-200 transition-colors hover:border-rose-400/55 hover:text-rose-200 disabled:opacity-50"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Competitors Row */}
      <div className="flex items-center justify-between gap-2">
        {/* Competitor A (Right side in RTL) */}
        <button
          type="button"
          onClick={() => !isFinished && onGiftCompetitor(event.competitorA.uid)}
          data-testid="pk-competitor-a-btn"
          className="group flex min-w-0 flex-1 items-center gap-2 text-right focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <div className="relative shrink-0">
            <Avatar
              src={event.competitorA.avatarUrl}
              name={event.competitorA.displayName}
              size="sm"
              avatarFrameId={event.competitorA.avatarFrame}
            />
            {isAWinner && (
              <span className="absolute -top-1.5 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-[#1d1202] shadow">
                <Crown className="h-3 w-3 fill-current" aria-hidden="true" />
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-extrabold text-white">
              {event.competitorA.displayName}
            </p>
            <div className="mt-0.5 flex items-center gap-1">
              <span className="font-mono-num text-[11.5px] font-black text-amber-200">
                {scoreA.toLocaleString('en-US')}
              </span>
              {!isFinished && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400/20 px-1.5 py-[1px] text-[9px] font-bold text-amber-100 group-hover:bg-amber-400/35">
                  <Gift className="h-2.5 w-2.5" aria-hidden="true" />
                  دعم
                </span>
              )}
            </div>
          </div>
        </button>

        {/* Center VS Badge */}
        <span className="shrink-0 font-display text-[11px] font-black tracking-wider text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.6)]">
          VS
        </span>

        {/* Competitor B (Left side in RTL) */}
        <button
          type="button"
          onClick={() => !isFinished && onGiftCompetitor(event.competitorB.uid)}
          data-testid="pk-competitor-b-btn"
          className="group flex min-w-0 flex-1 flex-row-reverse items-center gap-2 text-left focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <div className="relative shrink-0">
            <Avatar
              src={event.competitorB.avatarUrl}
              name={event.competitorB.displayName}
              size="sm"
              avatarFrameId={event.competitorB.avatarFrame}
            />
            {isBWinner && (
              <span className="absolute -top-1.5 -left-1 flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-[#1d1202] shadow">
                <Crown className="h-3 w-3 fill-current" aria-hidden="true" />
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-extrabold text-white">
              {event.competitorB.displayName}
            </p>
            <div className="mt-0.5 flex flex-row-reverse items-center gap-1">
              <span className="font-mono-num text-[11.5px] font-black text-fuchsia-200">
                {scoreB.toLocaleString('en-US')}
              </span>
              {!isFinished && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-fuchsia-400/20 px-1.5 py-[1px] text-[9px] font-bold text-fuchsia-100 group-hover:bg-fuchsia-400/35">
                  <Gift className="h-2.5 w-2.5" aria-hidden="true" />
                  دعم
                </span>
              )}
            </div>
          </div>
        </button>
      </div>

      {/* Live Tug-of-War Progress Bar */}
      <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-black/45 p-[1px] ring-1 ring-white/10">
        <div
          style={{ width: `${pctA}%` }}
          className="h-full rounded-r-full bg-[linear-gradient(90deg,#fbbf24_0%,#f43f5e_100%)] transition-all duration-300"
        />
        <div
          style={{ width: `${pctB}%` }}
          className="h-full rounded-l-full bg-[linear-gradient(90deg,#6366f1_0%,#d946ef_100%)] transition-all duration-300"
        />
      </div>
    </div>
  );
}
