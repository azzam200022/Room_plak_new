import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Crown, EyeOff, Loader2, Skull, Trash2, Users } from 'lucide-react';
import type { RoomWheelEvent, WheelParticipant } from '../types';
import { sanitizeDisplayMediaUrl } from '../utils/giftMediaLayout';
import { gameSoundFx } from '../three/soundFx';

interface RoyalRouletteStageProps {
  event: RoomWheelEvent;
  currentUserUid: string;
  canManage: boolean;
  variant?: 'overlay' | 'modal';
  onJoin?: () => Promise<{ ok: boolean; error?: string }>;
  onSpin?: () => Promise<{ ok: boolean; error?: string }>;
  onClear?: () => Promise<{ ok: boolean; error?: string }>;
  onHide?: () => void;
}

const FREE_SLICE_COLORS = ['#4d1e8a', '#31115c', '#63207f', '#28104a', '#3d1975', '#551e6e'];

function polarToXY(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function slicePath(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const s = polarToXY(cx, cy, r, startAngle);
  const e = polarToXY(cx, cy, r, endAngle);
  const large = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)} Z`;
}

function MiniGoldCrown({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 18" className={className} aria-hidden="true">
      <path
        d="M2 15L1 4l6 4 5-7 5 7 6-4-1 11H2z"
        fill="url(#miniCrownGold)"
        stroke="#fff6cc"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <defs>
        <linearGradient id="miniCrownGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="55%" stopColor="#eab308" />
          <stop offset="100%" stopColor="#a16207" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function MiniSilverCrown({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 18" className={className} aria-hidden="true">
      <path
        d="M2 15L1 4l6 4 5-7 5 7 6-4-1 11H2z"
        fill="url(#miniCrownSilver)"
        stroke="#f8fafc"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <defs>
        <linearGradient id="miniCrownSilver" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f1f5f9" />
          <stop offset="55%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function PortraitImg({
  src,
  name,
  className,
}: {
  src?: string;
  name: string;
  className?: string;
}) {
  const safe = sanitizeDisplayMediaUrl(src);
  if (safe) {
    return (
      <img
        src={safe}
        alt={name}
        className={className}
        referrerPolicy="no-referrer"
        draggable={false}
      />
    );
  }
  return (
    <div
      className={`flex items-center justify-center bg-gradient-to-br from-purple-700 to-indigo-950 font-black text-amber-200 ${className ?? ''}`}
    >
      {(name || 'ل').trim().charAt(0)}
    </div>
  );
}

export function RoyalRouletteStage({
  event,
  currentUserUid,
  canManage,
  variant = 'overlay',
  onJoin,
  onSpin,
  onClear,
  onHide,
}: RoyalRouletteStageProps) {
  const isElim4 = event.wheelMode !== 'free_draw';
  const totalSlots = isElim4 ? 4 : Math.max(2, event.participants.length);
  const sliceDeg = 360 / totalSlots;

  const [rotation, setRotation] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [revealedElimSet, setRevealedElimSet] = useState<Set<string>>(() => {
    const set = new Set<string>();
    for (const p of event.participants) {
      if (p.eliminated) set.add(p.uid);
    }
    return set;
  });
  const [winnerRevealed, setWinnerRevealed] = useState(event.status === 'finished');
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  const lastSeqRef = useRef<number>(event.spinSeq);
  const lastEventIdRef = useRef<string>(event.id);
  const timerRef = useRef<number | null>(null);

  // Sync rotation & dramatic skull/winner reveals when server broadcasts new spinSeq
  useEffect(() => {
    if (event.id !== lastEventIdRef.current) {
      lastEventIdRef.current = event.id;
      lastSeqRef.current = event.spinSeq;
      setIsSpinning(false);
      setErrMsg('');
      const initialElim = new Set<string>();
      for (const p of event.participants) {
        if (p.eliminated) initialElim.add(p.uid);
      }
      setRevealedElimSet(initialElim);
      setWinnerRevealed(event.status === 'finished');
      setRotation(0);
      return;
    }

    if (event.spinSeq > lastSeqRef.current) {
      lastSeqRef.current = event.spinSeq;
      const targetUid =
        event.wheelMode === 'free_draw' ? event.winnerUid : event.lastEliminatedUid;
      const targetIdx = event.participants.findIndex((p) => p.uid === targetUid);
      const safeIdx = targetIdx >= 0 ? targetIdx : 0;
      const centerAngle = safeIdx * sliceDeg;
      const desiredMod = (360 - centerAngle) % 360;

      // Hold the newly eliminated player's skull & final winner reveal until wheel finishes stopping!
      if (event.wheelMode !== 'free_draw' && event.lastEliminatedUid) {
        const prevElim = new Set<string>();
        for (const p of event.participants) {
          if (p.eliminated && p.uid !== event.lastEliminatedUid) prevElim.add(p.uid);
        }
        setRevealedElimSet(prevElim);
      }
      setWinnerRevealed(false);
      setIsSpinning(true);

      setRotation((prev) => {
        const currentMod = ((prev % 360) + 360) % 360;
        const delta = (desiredMod - currentMod + 360) % 360;
        return prev + 360 * 5 + delta;
      });

      gameSoundFx.unlock();
      gameSoundFx.playDiceRoll?.();

      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setIsSpinning(false);
        const allElim = new Set<string>();
        for (const p of event.participants) {
          if (p.eliminated) allElim.add(p.uid);
        }
        setRevealedElimSet(allElim);
        if (event.status === 'finished') {
          setWinnerRevealed(true);
          gameSoundFx.playVictory?.();
        } else {
          gameSoundFx.playTurnChime?.();
        }
      }, 3300);
    }
  }, [event, sliceDeg]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const fourSlots: Array<WheelParticipant | null> = useMemo(
    () => [0, 1, 2, 3].map((idx) => event.participants[idx] ?? null),
    [event.participants]
  );

  const aliveCount = event.participants.filter((p) => !p.eliminated).length;
  const amJoined = event.participants.some((p) => p.uid === currentUserUid);
  const canJoin =
    isElim4 &&
    event.status === 'waiting' &&
    !amJoined &&
    event.participants.length < event.maxPlayers;
  const canTriggerSpin =
    canManage &&
    event.status !== 'finished' &&
    !isSpinning &&
    (isElim4 ? aliveCount >= 2 && !event.isAutoSpinning : event.participants.length >= 2);

  const winnerParticipant = useMemo(() => {
    if (!winnerRevealed || !event.winnerUid) return null;
    return (
      event.participants.find((p) => p.uid === event.winnerUid) ?? {
        uid: event.winnerUid,
        displayName: event.winnerName || 'الفائز',
        avatarUrl: event.winnerAvatar || '',
        eliminated: false,
        joinedAt: 0,
      }
    );
  }, [event, winnerRevealed]);

  const runnerUpParticipant = useMemo(() => {
    if (!isElim4 || !winnerRevealed || !event.runnerUpUid) return null;
    return (
      event.participants.find((p) => p.uid === event.runnerUpUid) ?? {
        uid: event.runnerUpUid,
        displayName: event.runnerUpName || '',
        avatarUrl: event.runnerUpAvatar || '',
        eliminated: true,
        joinedAt: 0,
      }
    );
  }, [event, isElim4, winnerRevealed]);

  const handleSpinClick = async () => {
    if (!canTriggerSpin || !onSpin) return;
    setBusy(true);
    setErrMsg('');
    const res = await onSpin();
    setBusy(false);
    if (!res.ok && res.error) setErrMsg(res.error);
  };

  const handleJoinClick = async () => {
    if (!canJoin || !onJoin) return;
    setBusy(true);
    setErrMsg('');
    const res = await onJoin();
    setBusy(false);
    if (!res.ok && res.error) setErrMsg(res.error);
  };

  const handleClearClick = async () => {
    if (!canManage || !onClear) return;
    setBusy(true);
    setErrMsg('');
    const res = await onClear();
    setBusy(false);
    if (!res.ok && res.error) setErrMsg(res.error);
  };

  const wheelSize = variant === 'overlay' ? 276 : 268;
  const isOverlay = variant === 'overlay';

  return (
    <motion.div
      data-testid="royal-roulette-stage"
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ scale: 0.9, opacity: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className={
        isOverlay
          ? 'pointer-events-auto relative mx-auto flex w-full max-w-[310px] flex-col items-center select-none'
          : 'relative mx-auto flex w-full max-w-[300px] flex-col items-center select-none'
      }
    >
      {/* Top tiny floating action buttons (Clear for owner/mod + Hide) */}
      {(canManage || onHide) && (
        <div className="mb-1 flex w-full items-center justify-between px-3">
          {canManage && onClear ? (
            <button
              type="button"
              disabled={busy}
              data-testid="clear-room-event-btn"
              onClick={() => void handleClearClick()}
              className="inline-flex items-center gap-1 rounded-full border border-rose-300/45 bg-[#2a0c2c]/90 px-2.5 py-1 text-[10px] font-black text-rose-200 shadow-md backdrop-blur-md hover:bg-rose-900/75"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              <span>تنظيف</span>
            </button>
          ) : (
            <span />
          )}

          {onHide && (
            <button
              type="button"
              data-testid="hide-roulette-overlay-btn"
              aria-label="إخفاء الروليت مؤقتاً"
              onClick={onHide}
              className="inline-flex items-center gap-1 rounded-full border border-amber-300/35 bg-[#1b0b36]/90 px-2.5 py-1 text-[10px] font-bold text-amber-100 shadow-md backdrop-blur-md hover:bg-[#2c1257]"
            >
              <EyeOff className="h-3 w-3 text-amber-300" aria-hidden="true" />
              <span>إخفاء</span>
            </button>
          )}
        </div>
      )}

      {/* Ambient radial golden aura behind wheel */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-10 left-1/2 h-[260px] w-[260px] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.34)_0%,rgba(147,51,234,0.22)_46%,transparent_72%)] blur-xl"
      />

      {/* Main Wheel Wrapper */}
      <div
        className="relative flex items-center justify-center"
        style={{ width: wheelSize, height: wheelSize }}
      >
        {/* Top Gold Pointer Triangle with Purple Crown */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-2.5 left-1/2 z-30 -translate-x-1/2 drop-shadow-[0_6px_12px_rgba(0,0,0,0.8)]"
        >
          <svg width="40" height="34" viewBox="0 0 40 34">
            <defs>
              <linearGradient id="topPtrGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fef3c7" />
                <stop offset="45%" stopColor="#e5a934" />
                <stop offset="100%" stopColor="#9c630c" />
              </linearGradient>
            </defs>
            <path
              d="M20 32 L3 4 Q20 0 37 4 Z"
              fill="url(#topPtrGrad)"
              stroke="#fff7d6"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M14 15L13 8l4 3 3-4.5 3 4.5 4-3-1 7H14z"
              fill="#5b21b6"
              stroke="#f5d0fe"
              strokeWidth="0.6"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        {/* Outer Royal Double-Gold Bezel */}
        <div className="relative h-full w-full rounded-full bg-[linear-gradient(155deg,#fff3b0_0%,#d49422_28%,#fef08a_50%,#945b0b_75%,#f6cf67_100%)] p-[7px] shadow-[0_0_32px_rgba(251,191,36,0.48),0_12px_34px_rgba(6,2,18,0.88)]">
          {/* Inner velvet gold frame */}
          <div className="relative h-full w-full overflow-hidden rounded-full border-[3px] border-[#4b1d78] bg-[#240a47] shadow-[inset_0_0_24px_rgba(0,0,0,0.8)]">
            {/* Rotating Inner Wheel Disc */}
            <div
              className="relative h-full w-full will-change-transform"
              style={{
                transform: `rotate(${rotation}deg)`,
                transition: isSpinning
                  ? 'transform 3.25s cubic-bezier(0.12, 0.85, 0.2, 1)'
                  : 'transform 0.45s ease-out',
              }}
            >
              <svg viewBox="0 0 260 260" className="h-full w-full">
                <defs>
                  <radialGradient id="royalSliceBase" cx="50%" cy="50%" r="55%">
                    <stop offset="0%" stopColor="#652db3" />
                    <stop offset="68%" stopColor="#3c1670" />
                    <stop offset="100%" stopColor="#230b47" />
                  </radialGradient>
                  <radialGradient id="royalSliceWinner" cx="50%" cy="50%" r="55%">
                    <stop offset="0%" stopColor="#f59e0b" />
                    <stop offset="70%" stopColor="#92400e" />
                    <stop offset="100%" stopColor="#451a03" />
                  </radialGradient>
                </defs>

                {isElim4
                  ? fourSlots.map((player, i) => {
                      const isElim = Boolean(player && revealedElimSet.has(player.uid));
                      const isWin = Boolean(
                        winnerRevealed && player && event.winnerUid === player.uid
                      );
                      // Align slot 0 center straight UP (0 deg): spans -45°..45°
                      const startA = i * 90 - 45;
                      const endA = startA + 90;
                      return (
                        <path
                          key={i}
                          d={slicePath(130, 130, 128, startA, endA)}
                          fill={
                            isElim
                              ? '#1d1629'
                              : isWin
                                ? 'url(#royalSliceWinner)'
                                : 'url(#royalSliceBase)'
                          }
                          stroke="#e6b94c"
                          strokeWidth={isWin ? '3' : '2'}
                          opacity={isElim ? 0.68 : 1}
                        />
                      );
                    })
                  : event.participants.map((player, i) => {
                      const startA = i * sliceDeg - sliceDeg / 2;
                      const endA = startA + sliceDeg;
                      const midA = i * sliceDeg;
                      const isWin = Boolean(winnerRevealed && event.winnerUid === player.uid);
                      const labelRadius = event.participants.length > 10 ? 86 : 82;
                      const pos = polarToXY(130, 130, labelRadius, midA);
                      return (
                        <g key={player.uid}>
                          <path
                            d={slicePath(130, 130, 128, startA, endA)}
                            fill={
                              isWin
                                ? 'url(#royalSliceWinner)'
                                : FREE_SLICE_COLORS[i % FREE_SLICE_COLORS.length]
                            }
                            stroke="#e5b84b"
                            strokeWidth={isWin ? '2.5' : '1.4'}
                          />
                          <text
                            x={pos.x}
                            y={pos.y}
                            fill={isWin ? '#fef9c3' : '#f8fafc'}
                            fontSize={event.participants.length > 10 ? '9.5' : '11.5'}
                            fontWeight="800"
                            textAnchor="middle"
                            dominantBaseline="middle"
                            transform={`rotate(${midA}, ${pos.x}, ${pos.y})`}
                          >
                            {player.displayName.length > 10
                              ? `${player.displayName.slice(0, 9)}…`
                              : player.displayName}
                          </text>
                        </g>
                      );
                    })}
              </svg>

              {/* Framed Square Portraits for 4-Player Elimination Mode (matching screenshot!) */}
              {isElim4 &&
                fourSlots.map((player, i) => {
                  const angleDeg = i * 90;
                  const rad = ((angleDeg - 90) * Math.PI) / 180;
                  const dist = 76; // px offset from center inside 260px frame
                  const xPct = 50 + (Math.cos(rad) * dist) / 2.6;
                  const yPct = 50 + (Math.sin(rad) * dist) / 2.6;
                  const isElim = Boolean(player && revealedElimSet.has(player.uid));
                  const isWin = Boolean(
                    winnerRevealed && player && event.winnerUid === player.uid
                  );

                  return (
                    <div
                      key={i}
                      style={{
                        left: `${xPct}%`,
                        top: `${yPct}%`,
                        transform: `translate(-50%, -50%) rotate(${angleDeg}deg)`,
                      }}
                      className="pointer-events-none absolute flex flex-col items-center"
                    >
                      <div
                        className={`relative h-[50px] w-[50px] overflow-visible rounded-xl border-2 p-0.5 shadow-[0_6px_14px_rgba(0,0,0,0.65)] transition-all duration-300 ${
                          isElim
                            ? 'border-slate-500/60 bg-slate-900/80'
                            : isWin
                              ? 'border-amber-200 bg-gradient-to-b from-amber-300 to-amber-600 shadow-[0_0_20px_rgba(251,191,36,0.85)]'
                              : 'border-[#f4d06b] bg-gradient-to-b from-[#4c1d95] to-[#1e0a3c]'
                        }`}
                      >
                        <MiniGoldCrown
                          className={`absolute -top-2.5 left-1/2 h-3.5 w-4.5 -translate-x-1/2 drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)] ${
                            isElim ? 'opacity-30 grayscale' : ''
                          }`}
                        />
                        {player ? (
                          <div className="relative h-full w-full overflow-hidden rounded-[9px]">
                            <PortraitImg
                              src={player.avatarUrl}
                              name={player.displayName}
                              className={`h-full w-full object-cover transition-all duration-500 ${
                                isElim ? 'brightness-[0.35] grayscale contrast-125' : ''
                              }`}
                            />
                            {isElim && (
                              <motion.div
                                initial={{ scale: 0.3, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ type: 'spring', stiffness: 320, damping: 16 }}
                                data-testid={`wheel-skull-${player.uid}`}
                                className="absolute inset-0 flex items-center justify-center bg-rose-950/55"
                              >
                                <Skull
                                  className="h-7 w-7 text-rose-100 drop-shadow-[0_2px_8px_rgba(244,63,94,0.9)]"
                                  aria-label="خاسر"
                                />
                              </motion.div>
                            )}
                          </div>
                        ) : (
                          <div className="flex h-full w-full items-center justify-center rounded-[9px] border border-dashed border-amber-300/35 bg-white/[0.04] text-[10px] font-black text-amber-200/70">
                            {i + 1}
                          </div>
                        )}
                      </div>

                      <span
                        className={`mt-1 max-w-[68px] truncate text-[10.5px] font-black leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] ${
                          isElim
                            ? 'text-slate-400 line-through opacity-75'
                            : isWin
                              ? 'text-amber-200'
                              : 'text-white'
                        }`}
                      >
                        {player ? player.displayName : `مقعد ${i + 1}`}
                      </span>
                    </div>
                  );
                })}
            </div>

            {/* 4 Gold Diamond Rivets along bezel */}
            {[
              'top-1 left-1/2 -translate-x-1/2',
              'bottom-1 left-1/2 -translate-x-1/2',
              'left-1 top-1/2 -translate-y-1/2',
              'right-1 top-1/2 -translate-y-1/2',
            ].map((posCls, idx) => (
              <span
                key={idx}
                aria-hidden="true"
                className={`pointer-events-none absolute ${posCls} h-2 w-2 rotate-45 rounded-[1px] border border-[#fff8d1] bg-[#e5ab36] shadow-[0_0_6px_rgba(251,191,36,0.9)]`}
              />
            ))}
          </div>
        </div>

        {/* Center Royal Gold-Rimmed SPIN Hub Button */}
        <button
          type="button"
          disabled={!canTriggerSpin || busy}
          data-testid="wheel-spin-btn"
          onClick={() => void handleSpinClick()}
          aria-label="تدوير الروليت"
          className={`absolute z-20 flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full border-[3.5px] border-[#fae087] bg-[radial-gradient(circle_at_35%_28%,#a855f7_0%,#6d28d9_50%,#311068_100%)] text-amber-100 shadow-[0_0_24px_rgba(250,204,21,0.55),0_6px_16px_rgba(0,0,0,0.8),inset_0_2px_8px_rgba(255,255,255,0.3)] transition-transform ${
            canTriggerSpin ? 'animate-pulse cursor-pointer hover:scale-105 active:scale-95' : 'cursor-default'
          }`}
        >
          {busy ? (
            <Loader2 className="h-6 w-6 animate-spin text-amber-200" />
          ) : (
            <>
              <MiniGoldCrown className="h-5 w-6 drop-shadow-[0_2px_6px_rgba(251,191,36,0.8)]" />
              <span className="mt-0.5 font-display text-[13px] font-black tracking-widest text-[#fef08a] drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
                SPIN
              </span>
            </>
          )}
        </button>
      </div>

      {/* Bottom Royal Purple & Gold Ribbon Banner «الفائزون» (matching screenshot!) */}
      <div className="relative -mt-5 z-20 flex w-[274px] items-center justify-center">
        <svg viewBox="0 0 280 62" className="h-[58px] w-full drop-shadow-[0_8px_18px_rgba(4,2,14,0.85)]" aria-hidden="true">
          <defs>
            <linearGradient id="ribbonPurple" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8b3ce0" />
              <stop offset="50%" stopColor="#5b1da6" />
              <stop offset="100%" stopColor="#350f68" />
            </linearGradient>
            <linearGradient id="ribbonGold" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#b97b12" />
              <stop offset="28%" stopColor="#fef08a" />
              <stop offset="50%" stopColor="#e5ab36" />
              <stop offset="72%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#b97b12" />
            </linearGradient>
          </defs>
          {/* Left tail */}
          <path d="M12 18 L52 22 L46 52 L8 46 L20 34 Z" fill="#461580" stroke="url(#ribbonGold)" strokeWidth="1.6" />
          {/* Right tail */}
          <path d="M268 18 L228 22 L234 52 L272 46 L260 34 Z" fill="#461580" stroke="url(#ribbonGold)" strokeWidth="1.6" />
          {/* Main sweeping curve */}
          <path
            d="M42 12 Q140 24 238 12 L242 46 Q140 58 38 46 Z"
            fill="url(#ribbonPurple)"
            stroke="url(#ribbonGold)"
            strokeWidth="2.4"
          />
        </svg>

        {/* Left Medallion (#2 Silver Crown — runner-up in 4-player elimination mode) */}
        {isElim4 && (
          <div className="absolute left-[40px] top-[6px] flex flex-col items-center">
            <div className="relative h-9 w-9 rounded-full border-2 border-slate-200 bg-[#231144] shadow-md">
              <MiniSilverCrown className="absolute -top-2.5 left-1/2 h-3 w-4 -translate-x-1/2" />
              <div className="h-full w-full overflow-hidden rounded-full">
                {runnerUpParticipant ? (
                  <PortraitImg
                    src={runnerUpParticipant.avatarUrl}
                    name={runnerUpParticipant.displayName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[10px] font-bold text-slate-300">
                    2
                  </div>
                )}
              </div>
              <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-white bg-slate-400 text-[9px] font-black text-slate-950">
                2
              </span>
            </div>
          </div>
        )}

        {/* Center Title: الفائزون */}
        <span className="pointer-events-none absolute top-[18px] font-display text-[17px] font-black tracking-wide text-[#fef08a] drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
          الفائزون
        </span>

        {/* Right Medallion (#1 Gold Crown — Winner!) */}
        <div
          className={`absolute top-[6px] flex flex-col items-center ${
            isElim4 ? 'right-[40px]' : 'right-[42px]'
          }`}
        >
          <div className="relative h-9 w-9 rounded-full border-2 border-amber-300 bg-[#2a124a] shadow-[0_0_12px_rgba(251,191,36,0.6)]">
            <MiniGoldCrown className="absolute -top-2.5 left-1/2 h-3 w-4 -translate-x-1/2" />
            <div className="h-full w-full overflow-hidden rounded-full">
              {winnerParticipant ? (
                <PortraitImg
                  src={winnerParticipant.avatarUrl}
                  name={winnerParticipant.displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <Crown className="h-4 w-4 text-amber-300/70" />
                </div>
              )}
            </div>
            <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-amber-100 bg-amber-400 text-[9px] font-black text-[#2a1203]">
              1
            </span>
          </div>
        </div>
      </div>

      {/* Status & Actions Pill below ribbon */}
      <div className="mt-1 flex w-full flex-col items-center gap-1.5 px-2">
        {winnerRevealed && winnerParticipant ? (
          <div
            data-testid="wheel-winner-banner"
            className="w-full rounded-2xl border border-amber-300/65 bg-[#190836]/95 px-3 py-1.5 text-center shadow-[0_6px_18px_rgba(0,0,0,0.65)] backdrop-blur-md"
          >
            <p className="text-xs font-black text-amber-100">
              👑 الفائز: <span className="text-amber-300">{winnerParticipant.displayName}</span>
            </p>
            {isElim4 && (event.winnerPrize ?? event.prizePool) > 0 && (
              <p className="mt-0.5 text-[10px] font-bold text-emerald-300">
                الجائزة {(event.winnerPrize ?? event.prizePool).toLocaleString()} عملة
                {event.fundingMode === 'entry_fee' && (event.hostFee ?? 0) > 0
                  ? ` · مدير الروم 5%: ${(event.hostFee ?? 0).toLocaleString()}`
                  : ''}
              </p>
            )}
          </div>
        ) : isElim4 && event.status === 'waiting' ? (
          <div className="flex w-full items-center justify-center gap-2">
            {canJoin ? (
              <button
                type="button"
                disabled={busy}
                data-testid="wheel-join-btn"
                onClick={() => void handleJoinClick()}
                className="luxe-gold-btn inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-4 text-xs font-black shadow-[0_4px_16px_rgba(245,180,50,0.5)]"
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  انضمام ({event.participants.length}/4)
                  {event.fundingMode === 'entry_fee'
                    ? ` · ${event.amountPerUnit.toLocaleString()}`
                    : ''}
                </span>
              </button>
            ) : (
              <div className="rounded-full border border-amber-300/40 bg-[#190836]/92 px-3.5 py-1 text-[10.5px] font-bold text-amber-100 shadow backdrop-blur-md">
                بانتظار اكتمال اللاعبين ({event.participants.length}/4)
                {event.fundingMode === 'entry_fee'
                  ? ` · اشتراك ${event.amountPerUnit.toLocaleString()}`
                  : ''}
              </div>
            )}
          </div>
        ) : isSpinning ? (
          <div className="rounded-full border border-amber-300/50 bg-[#190836]/92 px-3.5 py-1 text-[10.5px] font-black text-amber-200 shadow backdrop-blur-md">
            {isElim4 ? `تدور العجلة · الجولة ${event.round}...` : 'جارٍ اختيار الفائز...'}
          </div>
        ) : isElim4 && event.lastEliminatedName ? (
          <div className="rounded-full border border-rose-400/50 bg-rose-950/90 px-3 py-1 text-[10.5px] font-black text-rose-100 shadow backdrop-blur-md">
            💀 خسر {event.lastEliminatedName} · متبقي {aliveCount}
          </div>
        ) : !isElim4 ? (
          <div className="rounded-full border border-amber-300/40 bg-[#190836]/92 px-3.5 py-1 text-[10.5px] font-bold text-amber-100 shadow backdrop-blur-md">
            {canManage ? 'اضغط SPIN لسحب الفائز (فرة واحدة)' : `بانتظار سحب الفائز (${event.participants.length} مشارك)`}
          </div>
        ) : null}

        {errMsg && (
          <p className="rounded-xl border border-rose-400/40 bg-rose-950/90 px-2.5 py-1 text-[10px] font-bold text-rose-200">
            {errMsg}
          </p>
        )}
      </div>
    </motion.div>
  );
}
