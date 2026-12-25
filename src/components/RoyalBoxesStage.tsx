import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, EyeOff, Gift, Loader2, Lock, Trash2 } from 'lucide-react';
import type { RoomBoxesEvent } from '../types';
import { sanitizeDisplayMediaUrl } from '../utils/giftMediaLayout';
import { GiftSvg } from './GiftArtwork';
import { gameSoundFx } from '../three/soundFx';

interface AudienceMember {
  uid: string;
  displayName: string;
  avatarUrl: string;
  avatarFrame?: string;
}

interface RoyalBoxesStageProps {
  event: RoomBoxesEvent;
  currentUserUid: string;
  canManage: boolean;
  roomAudience?: AudienceMember[];
  variant?: 'overlay' | 'modal';
  onOpenBox?: (boxIndex: number) => Promise<{ ok: boolean; foundGift?: boolean; error?: string }>;
  onAwardGift?: (recipientUid: string) => Promise<{ ok: boolean; error?: string }>;
  onClear?: () => Promise<{ ok: boolean; error?: string }>;
  onHide?: () => void;
}

function MiniGoldCrown({ className = 'h-3.5 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 18" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="boxMiniCrownGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="55%" stopColor="#eab308" />
          <stop offset="100%" stopColor="#92400e" />
        </linearGradient>
      </defs>
      <path
        d="M2 15L1 4l6 4 5-7 5 7 6-4-1 11H2z"
        fill="url(#boxMiniCrownGrad)"
        stroke="#fff6cc"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BigRoyalCrown({ className = 'h-8 w-12' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 42" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="bigBoxCrownGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff7b8" />
          <stop offset="45%" stopColor="#f0b738" />
          <stop offset="100%" stopColor="#9a5c09" />
        </linearGradient>
      </defs>
      <path
        d="M8 34 L4 12 L19 22 L32 5 L45 22 L60 12 L56 34 Q32 39 8 34 Z"
        fill="url(#bigBoxCrownGold)"
        stroke="#fff7d6"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <rect x="10" y="33" width="44" height="5" rx="2.5" fill="url(#bigBoxCrownGold)" stroke="#fff7d6" strokeWidth="1.2" />
      <circle cx="32" cy="5" r="3" fill="#fef9c3" stroke="#b45309" strokeWidth="1" />
      <circle cx="4" cy="12" r="2.6" fill="#fef9c3" stroke="#b45309" strokeWidth="1" />
      <circle cx="60" cy="12" r="2.6" fill="#fef9c3" stroke="#b45309" strokeWidth="1" />
      <circle cx="32" cy="24" r="3.4" fill="#a855f7" stroke="#fef08a" strokeWidth="1.1" />
      <circle cx="20" cy="27" r="2.3" fill="#ec4899" stroke="#fef08a" strokeWidth="0.9" />
      <circle cx="44" cy="27" r="2.3" fill="#ec4899" stroke="#fef08a" strokeWidth="0.9" />
    </svg>
  );
}

/** Crisp royal purple & gold SVG treasure chest matching the reference screenshot */
function RoyalChestSvg({
  number,
  state,
  idPrefix,
}: {
  number: number;
  state: 'closed' | 'empty' | 'hit';
  idPrefix: string;
}) {
  const goldId = `${idPrefix}-gold`;
  const woodId = `${idPrefix}-wood`;
  const glowId = `${idPrefix}-glow`;
  const isOpen = state !== 'closed';
  const isHit = state === 'hit';

  return (
    <svg
      viewBox="0 0 80 76"
      className={`h-full w-full overflow-visible ${state === 'empty' ? 'opacity-50 grayscale-[45%]' : ''}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={goldId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff3b0" />
          <stop offset="45%" stopColor="#e6a92e" />
          <stop offset="100%" stopColor="#8d5307" />
        </linearGradient>
        <linearGradient id={woodId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#8b3fd9" />
          <stop offset="55%" stopColor="#5c1da3" />
          <stop offset="100%" stopColor="#350e63" />
        </linearGradient>
        <radialGradient id={glowId} cx="50%" cy="55%" r="55%">
          <stop offset="0%" stopColor="#fef08a" stopOpacity="0.95" />
          <stop offset="48%" stopColor="#f59e0b" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Golden radiant burst behind opened winning chest */}
      {isHit && (
        <>
          <circle cx="40" cy="30" r="34" fill={`url(#${glowId})`} />
          <path d="M40 0 L43 10 L52 13 L43 16 L40 25 L37 16 L28 13 L37 10 Z" fill="#fef08a" opacity="0.9" />
          <circle cx="15" cy="14" r="2.2" fill="#fef9c3" />
          <circle cx="65" cy="16" r="2" fill="#fde047" />
          <circle cx="62" cy="4" r="1.5" fill="#fffbeb" />
        </>
      )}

      {/* Ground shadow */}
      <ellipse cx="40" cy="67" rx="28" ry="5" fill="rgba(7,2,18,0.65)" />

      {/* Open lid tilted back */}
      {isOpen ? (
        <g transform="translate(0, -10) rotate(-14, 16, 36)">
          <path
            d="M12 36 Q14 14 40 12 Q66 14 68 36 Z"
            fill={`url(#${woodId})`}
            stroke={`url(#${goldId})`}
            strokeWidth="3.2"
          />
          <path d="M26 14 L26 35 M54 14 L54 35" stroke={`url(#${goldId})`} strokeWidth="2.8" />
          <path d="M14 35 Q40 31 66 35" fill="none" stroke={`url(#${goldId})`} strokeWidth="3.5" />
        </g>
      ) : (
        /* Closed domed velvet-purple lid */
        <g>
          <path
            d="M11 36 Q13 13 40 12 Q67 13 69 36 Z"
            fill={`url(#${woodId})`}
            stroke={`url(#${goldId})`}
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <path d="M26 14 L26 36 M54 14 L54 36" stroke={`url(#${goldId})`} strokeWidth="2.8" />
          {/* Side lip trim */}
          <path
            d="M9 36 L71 36 L68 41 L12 41 Z"
            fill={`url(#${goldId})`}
            stroke="#5a3204"
            strokeWidth="0.9"
          />
        </g>
      )}

      {/* Interior glow if open */}
      {isOpen && (
        <path
          d="M13 36 L67 36 L65 44 L15 44 Z"
          fill={isHit ? '#fef08a' : '#1b0a33'}
          stroke={`url(#${goldId})`}
          strokeWidth="2"
        />
      )}

      {/* Main chest body */}
      <path
        d="M12 40 L68 40 L65 66 Q40 69 15 66 Z"
        fill={`url(#${woodId})`}
        stroke={`url(#${goldId})`}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      {/* Vertical gold bands */}
      <path d="M26 40 L26 67 M54 40 L54 67" stroke={`url(#${goldId})`} strokeWidth="2.8" />
      {/* Bottom gold rim */}
      <path
        d="M14 63 Q40 66 66 63 L65 67 Q40 70 15 67 Z"
        fill={`url(#${goldId})`}
      />

      {/* Side padlock emblem (matching screenshot) */}
      <rect
        x="58"
        y="46"
        width="8"
        height="9"
        rx="2"
        fill={`url(#${goldId})`}
        stroke="#4f2c05"
        strokeWidth="0.9"
      />
      <circle cx="62" cy="50.5" r="1.4" fill="#3a125f" />

      {/* Center gold clasp / number plate */}
      <rect
        x="29"
        y="42"
        width="22"
        height="19"
        rx="4"
        fill="#240b47"
        stroke={`url(#${goldId})`}
        strokeWidth="2.2"
      />
      <text
        x="40"
        y="53"
        textAnchor="middle"
        dominantBaseline="middle"
        fill={isHit ? '#fef08a' : '#fde68a'}
        fontSize="13.5"
        fontWeight="900"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
      >
        {number}
      </text>
    </svg>
  );
}

function CornerFlourish({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 36 36" className={`pointer-events-none h-7 w-7 ${className}`} aria-hidden="true">
      <path
        d="M3 33 L3 12 Q3 3 12 3 L33 3"
        fill="none"
        stroke="#f4d06b"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M8 22 Q8 8 22 8"
        fill="none"
        stroke="#fef3c7"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.85"
      />
      <circle cx="11" cy="11" r="2.6" fill="#fef08a" stroke="#92400e" strokeWidth="0.8" />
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
      {(name || 'ف').trim().charAt(0)}
    </div>
  );
}

export function RoyalBoxesStage({
  event,
  currentUserUid,
  canManage,
  roomAudience = [],
  variant = 'overlay',
  onOpenBox,
  onAwardGift,
  onClear,
  onHide,
}: RoyalBoxesStageProps) {
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [selectedWinnerUid, setSelectedWinnerUid] = useState<string>('');

  const canOpenBox =
    event.status === 'playing' && (currentUserUid === event.hostUid || canManage);
  const openedCount = event.boxes.filter((b) => b.opened).length;
  const remainingCount = event.totalBoxes - openedCount;
  const giftMedia = sanitizeDisplayMediaUrl(event.giftImageUrl);
  const gridCols = event.totalBoxes === 9 ? 'grid-cols-3' : 'grid-cols-4';
  const isOverlay = variant === 'overlay';

  const recipientMember = useMemo(() => {
    if (!event.giftDelivered && !event.recipientUid) return null;
    const match = roomAudience.find((m) => m.uid === event.recipientUid);
    return {
      uid: event.recipientUid || '',
      displayName: event.recipientName || match?.displayName || 'الفائز',
      avatarUrl: match?.avatarUrl || '',
    };
  }, [event.giftDelivered, event.recipientName, event.recipientUid, roomAudience]);

  const handleBoxTap = async (boxIndex: number) => {
    if (!canOpenBox || !onOpenBox || busy) return;
    gameSoundFx.unlock();
    gameSoundFx.playUiTap();
    setBusy(true);
    setErrMsg('');
    const res = await onOpenBox(boxIndex);
    setBusy(false);
    if (!res.ok && res.error) {
      setErrMsg(res.error);
    } else if (res.foundGift) {
      gameSoundFx.playVictory?.();
    }
  };

  const handleAward = async () => {
    if (!selectedWinnerUid || !onAwardGift || busy) return;
    setBusy(true);
    setErrMsg('');
    const res = await onAwardGift(selectedWinnerUid);
    setBusy(false);
    if (!res.ok && res.error) setErrMsg(res.error);
  };

  const handleClear = async () => {
    if (!canManage || !onClear || busy) return;
    setBusy(true);
    setErrMsg('');
    const res = await onClear();
    setBusy(false);
    if (!res.ok && res.error) setErrMsg(res.error);
  };

  return (
    <motion.div
      data-testid="royal-boxes-stage"
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ scale: 0.9, opacity: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className={
        isOverlay
          ? 'pointer-events-auto relative mx-auto flex w-full max-w-[286px] flex-col items-center select-none'
          : 'relative mx-auto flex w-full max-w-[330px] flex-col items-center select-none'
      }
    >
      {/* Top tiny floating actions: Clear (owner/mod) & Hide */}
      {(canManage || onHide) && (
        <div className="mb-1 flex w-full items-center justify-between px-1">
          {canManage && onClear ? (
            <button
              type="button"
              disabled={busy}
              data-testid="clear-room-event-btn"
              onClick={() => void handleClear()}
              className="inline-flex items-center gap-1 rounded-full border border-rose-300/45 bg-[#2a0c2c]/92 px-2.5 py-1 text-[10px] font-black text-rose-200 shadow-md backdrop-blur-md hover:bg-rose-900/75"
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
              data-testid="hide-boxes-overlay-btn"
              aria-label="إخفاء الصناديق مؤقتاً"
              onClick={onHide}
              className="inline-flex items-center gap-1 rounded-full border border-amber-300/35 bg-[#1b0b36]/92 px-2.5 py-1 text-[10px] font-bold text-amber-100 shadow-md backdrop-blur-md hover:bg-[#2c1257]"
            >
              <EyeOff className="h-3 w-3 text-amber-300" aria-hidden="true" />
              <span>إخفاء</span>
            </button>
          )}
        </div>
      )}

      {/* Main Ornate Royal Velvet Purple Frame (matching screenshot!) */}
      <div className={`relative w-full ${isOverlay ? 'pt-5' : 'pt-7'}`}>
        {/* Top Crown + Ribbon Header «صناديق الهدايا» */}
        <div className="pointer-events-none absolute top-0 left-1/2 z-20 flex w-[224px] -translate-x-1/2 flex-col items-center">
          <BigRoyalCrown className="-mb-2 h-7 w-11 drop-shadow-[0_4px_10px_rgba(0,0,0,0.8)]" />
          <div className="relative flex h-[34px] w-full items-center justify-center">
            <svg viewBox="0 0 240 42" className="h-full w-full drop-shadow-[0_6px_14px_rgba(0,0,0,0.7)]" aria-hidden="true">
              <defs>
                <linearGradient id="boxRibbonPurple" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#8b3ce0" />
                  <stop offset="55%" stopColor="#5a1da6" />
                  <stop offset="100%" stopColor="#310d60" />
                </linearGradient>
                <linearGradient id="boxRibbonGold" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#a16207" />
                  <stop offset="28%" stopColor="#fef08a" />
                  <stop offset="50%" stopColor="#eab308" />
                  <stop offset="72%" stopColor="#fef08a" />
                  <stop offset="100%" stopColor="#a16207" />
                </linearGradient>
              </defs>
              {/* Left & right swallowtail ends */}
              <path d="M6 12 L34 15 L30 38 L4 34 L14 24 Z" fill="#3f1173" stroke="url(#boxRibbonGold)" strokeWidth="1.4" />
              <path d="M234 12 L206 15 L210 38 L236 34 L226 24 Z" fill="#3f1173" stroke="url(#boxRibbonGold)" strokeWidth="1.4" />
              {/* Center banner */}
              <path
                d="M28 6 Q120 12 212 6 L216 36 Q120 42 24 36 Z"
                fill="url(#boxRibbonPurple)"
                stroke="url(#boxRibbonGold)"
                strokeWidth="2.2"
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center font-display text-[14px] font-black text-[#fef08a] drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
              صناديق الهدايا
            </span>
          </div>
        </div>

        {/* Royal Frame Box */}
        <div
          className={`relative overflow-visible rounded-2xl border-2 border-[#d4a23c] bg-[linear-gradient(180deg,#3d1a70_0%,#260c4c_50%,#1b0836_100%)] shadow-[0_0_32px_rgba(147,51,234,0.38),0_14px_34px_rgba(5,2,14,0.9),inset_0_1px_0_rgba(255,243,190,0.28)] ${
            isOverlay ? 'px-2 pt-6 pb-2' : 'px-2.5 pt-7 pb-3'
          }`}
        >
          {/* 4 Ornate Gold Corner Flourishes */}
          <CornerFlourish className="absolute -top-1 -left-1" />
          <CornerFlourish className="absolute -top-1 -right-1 scale-x-[-1]" />
          <CornerFlourish className="absolute -bottom-1 -left-1 scale-y-[-1]" />
          <CornerFlourish className="absolute -bottom-1 -right-1 scale-[-1]" />

          {/* Subtle meta strip showing remaining chests & hidden gift name */}
          <div className="mb-2 flex items-center justify-between gap-1.5 rounded-xl border border-amber-300/25 bg-black/30 px-2 py-1 text-[10px]">
            <div className="flex min-w-0 items-center gap-1.5">
              <GiftSvg
                giftId={event.giftId}
                imageUrl={giftMedia ?? undefined}
                alt={event.giftName}
                className="h-4.5 w-4.5 shrink-0"
              />
              <span className="truncate font-bold text-amber-100">{event.giftName}</span>
            </div>
            <span className="shrink-0 font-mono-num font-black text-amber-300">
              {event.status === 'finished'
                ? 'تم الكشف!'
                : `${remainingCount}/${event.totalBoxes}`}
            </span>
          </div>

          {/* 4×3 Mystery Treasure Chests Grid */}
          <div className={`grid ${gridCols} gap-1.5`} data-testid="royal-boxes-grid">
            {event.boxes.map((box) => {
              const isHit = box.opened && box.hasGift;
              const isEmpty = box.opened && !box.hasGift;
              const chestState = isHit ? 'hit' : isEmpty ? 'empty' : 'closed';
              return (
                <motion.button
                  key={box.index}
                  type="button"
                  whileTap={canOpenBox && !box.opened ? { scale: 0.9 } : undefined}
                  disabled={busy || box.opened || !canOpenBox}
                  data-testid={`mystery-box-${box.index}`}
                  onClick={() => void handleBoxTap(box.index)}
                  className={`group relative flex ${isOverlay ? 'aspect-[1.12/1]' : 'aspect-square'} items-center justify-center rounded-xl p-0.5 transition-transform ${
                    canOpenBox && !box.opened
                      ? 'cursor-pointer hover:-translate-y-0.5 hover:brightness-110'
                      : 'cursor-default'
                  }`}
                >
                  <RoyalChestSvg
                    number={box.index + 1}
                    state={chestState}
                    idPrefix={`chest-${event.id}-${box.index}`}
                  />

                  {/* Rising Gift Reveal over Winning Open Chest */}
                  {isHit && (
                    <motion.div
                      initial={{ scale: 0.2, y: 8, opacity: 0 }}
                      animate={{ scale: 1, y: -12, opacity: 1 }}
                      transition={{ type: 'spring', stiffness: 280, damping: 14 }}
                      className="pointer-events-none absolute top-0 left-1/2 z-10 -translate-x-1/2 drop-shadow-[0_0_12px_rgba(254,240,138,0.95)]"
                    >
                      <GiftSvg
                        giftId={event.giftId}
                        imageUrl={giftMedia ?? undefined}
                        alt={event.giftName}
                        className="h-8 w-8"
                      />
                    </motion.div>
                  )}

                  {isEmpty && (
                    <span className="pointer-events-none absolute bottom-0.5 rounded-full bg-black/75 px-1.5 py-[1px] text-[8.5px] font-bold text-slate-300">
                      فارغ
                    </span>
                  )}
                </motion.button>
              );
            })}
          </div>

          {/* Bottom «الفائزون» Ornate Gold Plaque (matching screenshot!) */}
          <div className={`relative ${isOverlay ? 'mt-2 pt-2' : 'mt-3 pt-2.5'}`}>
            {/* Title sitting across top rim of plaque */}
            <div className="absolute top-0 left-1/2 z-10 -translate-x-1/2 rounded-full border border-[#d4a23c] bg-[#2a0f52] px-3 py-0.5 text-[10px] font-black text-[#fef08a] shadow">
              الفائزون
            </div>

            <div
              className={`flex flex-col items-center justify-center rounded-xl border border-[#d4a23c]/85 bg-[linear-gradient(180deg,#2d1258_0%,#1a0836_100%)] px-2 shadow-[inset_0_0_14px_rgba(0,0,0,0.45)] ${
                isOverlay ? 'min-h-[44px] pt-3 pb-1.5' : 'min-h-[54px] pt-3.5 pb-2'
              }`}
            >
              {event.giftDelivered && recipientMember ? (
                <div className="flex items-center gap-2">
                  <div className="relative h-9 w-9 shrink-0 rounded-full border-2 border-amber-300 bg-[#230e44]">
                    <MiniGoldCrown className="absolute -top-2.5 left-1/2 h-3 w-4 -translate-x-1/2" />
                    <div className="h-full w-full overflow-hidden rounded-full">
                      <PortraitImg
                        src={recipientMember.avatarUrl}
                        name={recipientMember.displayName}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-amber-100 bg-amber-400 text-[#261102]">
                      <Gift className="h-2.5 w-2.5" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="min-w-0 text-right">
                    <p className="truncate text-[11px] font-black text-amber-100">
                      {recipientMember.displayName}
                    </p>
                    <p className="flex items-center gap-1 text-[9.5px] font-bold text-emerald-300">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      <span>استلم «{event.giftName}»</span>
                    </p>
                  </div>
                </div>
              ) : event.status === 'finished' ? (
                canManage && onAwardGift ? (
                  <div className="w-full space-y-1.5">
                    <p className="text-center text-[10px] font-bold text-amber-200">
                      صندوق رقم {(event.winningBoxIndex ?? 0) + 1} يحتوي «{event.giftName}» — اختر الفائز:
                    </p>
                    <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                      {roomAudience.map((member) => {
                        const active = selectedWinnerUid === member.uid;
                        return (
                          <button
                            key={member.uid}
                            type="button"
                            onClick={() => setSelectedWinnerUid(member.uid)}
                            className={`flex shrink-0 flex-col items-center gap-0.5 rounded-xl border px-1.5 py-1 transition-all ${
                              active
                                ? 'border-amber-300 bg-amber-400/25'
                                : 'border-white/10 bg-white/[0.04] hover:border-white/25'
                            }`}
                          >
                            <div className="relative h-7 w-7 overflow-hidden rounded-full border border-amber-300/70">
                              <PortraitImg
                                src={member.avatarUrl}
                                name={member.displayName}
                                className="h-full w-full object-cover"
                              />
                            </div>
                            <span className="max-w-[54px] truncate text-[8.5px] font-bold text-white">
                              {member.displayName}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      disabled={busy || !selectedWinnerUid}
                      data-testid="boxes-award-gift-btn"
                      onClick={() => void handleAward()}
                      className="luxe-gold-btn flex min-h-[30px] w-full items-center justify-center gap-1 rounded-lg text-[10.5px] font-black disabled:opacity-50"
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <>
                          <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>إرسال الهدية للفائز</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  <p className="text-center text-[10.5px] font-bold text-amber-200">
                    ظهر الصندوق رقم {(event.winningBoxIndex ?? 0) + 1} — بانتظار تسليم الهدية
                  </p>
                )
              ) : (
                <div className="flex items-center justify-center gap-2 text-[10px] font-bold text-purple-100/90">
                  {canOpenBox ? (
                    <span>اضغط على أي صندوق لفتحه وكشف الهدية</span>
                  ) : (
                    <>
                      <Lock className="h-3 w-3 shrink-0 text-amber-300" aria-hidden="true" />
                      <span className="truncate">يفتحها {event.hostName}</span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          <AnimatePresence>
            {errMsg && (
              <motion.p
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-1.5 rounded-lg border border-rose-400/40 bg-rose-950/90 px-2 py-1 text-center text-[10px] font-bold text-rose-200"
              >
                {errMsg}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}
