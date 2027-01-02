import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Coins,
  EyeOff,
  Gem,
  Gift,
  History,
  Loader2,
  Lock,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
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

function CornerFlourish({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      className={`pointer-events-none h-7 w-7 ${className}`}
      aria-hidden="true"
    >
      <path
        d="M3 33 L3 12 Q3 3 12 3 L33 3"
        fill="none"
        stroke="#f4d06b"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M8 22 Q8 8 22 8"
        fill="none"
        stroke="#fef3c7"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.85"
      />
      <polygon points="10,4 14,10 10,16 6,10" fill="#c084fc" stroke="#fef08a" strokeWidth="1" />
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
  const [selectedWinnerUid, setSelectedWinnerUid] = useState<string>(event.recipientUid || '');
  const [autoRevealing, setAutoRevealing] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const autoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (event.recipientUid && !selectedWinnerUid) {
      setSelectedWinnerUid(event.recipientUid);
    }
  }, [event.recipientUid, selectedWinnerUid]);

  useEffect(() => {
    if (event.status === 'finished') {
      setAutoRevealing(false);
      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
    }
  }, [event.status]);

  useEffect(() => {
    return () => {
      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current);
      }
    };
  }, []);

  const canOpenBox =
    event.status === 'playing' && (currentUserUid === event.hostUid || canManage);
  const openedCount = event.boxes.filter((b) => b.opened).length;
  const remainingCount = event.totalBoxes - openedCount;
  const giftMedia = sanitizeDisplayMediaUrl(event.giftImageUrl);
  const gridCols = event.totalBoxes === 9 ? 'grid-cols-3' : 'grid-cols-4';
  const isOverlay = variant === 'overlay';
  const giftCurrency = event.giftCurrency === 'gems' ? 'gems' : 'coins';

  const recipientMember = useMemo(() => {
    if (!event.recipientUid) return null;
    const match = roomAudience.find((m) => m.uid === event.recipientUid);
    return {
      uid: event.recipientUid,
      displayName: event.recipientName || match?.displayName || 'الفائز',
      avatarUrl: match?.avatarUrl || '',
    };
  }, [event.recipientName, event.recipientUid, roomAudience]);

  const openedHistory = useMemo(
    () =>
      event.boxes
        .filter((b) => b.opened)
        .sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0)),
    [event.boxes]
  );

  // Visual auto-reveal ONLY — never auto-sends gifts
  useEffect(() => {
    if (!autoRevealing || !canOpenBox || !onOpenBox || event.status !== 'playing') return;
    const nextClosed = event.boxes.find((b) => !b.opened);
    if (!nextClosed) {
      setAutoRevealing(false);
      return;
    }
    autoTimerRef.current = window.setTimeout(async () => {
      if (busy) return;
      setBusy(true);
      const res = await onOpenBox(nextClosed.index);
      setBusy(false);
      if (!res.ok) {
        setAutoRevealing(false);
        if (res.error) setErrMsg(res.error);
      } else if (res.foundGift) {
        setAutoRevealing(false);
        gameSoundFx.playVictory?.();
      }
    }, 700);
    return () => {
      if (autoTimerRef.current !== null) {
        window.clearTimeout(autoTimerRef.current);
        autoTimerRef.current = null;
      }
    };
  }, [autoRevealing, canOpenBox, onOpenBox, event.boxes, event.status, busy]);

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
      setAutoRevealing(false);
      gameSoundFx.playVictory?.();
    }
  };

  const handleSendGiftManual = async () => {
    const targetUid = selectedWinnerUid || event.recipientUid || '';
    if (!targetUid || !onAwardGift || busy) return;
    setBusy(true);
    setErrMsg('');
    const res = await onAwardGift(targetUid);
    setBusy(false);
    if (!res.ok && res.error) setErrMsg(res.error);
  };

  const handleClear = async () => {
    if (!canManage || !onClear || busy) return;
    setAutoRevealing(false);
    setBusy(true);
    setErrMsg('');
    const res = await onClear();
    setBusy(false);
    if (!res.ok && res.error) setErrMsg(res.error);
  };

  return (
    <motion.div
      data-testid="royal-boxes-stage"
      initial={{ scale: 0.92, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ scale: 0.92, opacity: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className={
        isOverlay
          ? 'pointer-events-auto relative mx-auto flex w-full max-w-[306px] flex-col items-center select-none'
          : 'relative mx-auto flex w-full max-w-[356px] flex-col items-center select-none'
      }
    >
      <div className={`relative w-full ${isOverlay ? 'pt-7' : 'pt-9'}`}>
        {/* Top Golden Crown Ribbon Header matching user asset sheet */}
        <div className="pointer-events-none absolute top-0 left-1/2 z-20 flex w-[258px] -translate-x-1/2 items-center justify-center sm:w-[274px]">
          <img
            src="/assets/boxes/ribbon_gold.png"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="h-auto w-full object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.85)]"
          />
          <span className="absolute top-[47%] left-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap font-display text-[15px] font-black text-[#3b1c02] drop-shadow-[0_1px_0_rgba(255,246,196,0.9)]">
            صناديق الهدايا
          </span>
        </div>

        {/* Main Ornate Royal Velvet Purple Frame */}
        <div
          className={`relative overflow-visible rounded-[22px] border-[2px] border-[#e2b64e] bg-[radial-gradient(circle_at_50%_18%,rgba(115,52,175,0.45)_0%,rgba(44,21,82,0.96)_48%,rgba(25,11,50,0.98)_100%)] shadow-[0_0_34px_rgba(147,51,234,0.34),0_18px_38px_rgba(5,2,14,0.9),inset_0_1px_0_rgba(255,243,190,0.3)] ${
            isOverlay ? 'px-2.5 pt-9 pb-2.5' : 'px-3 pt-10 pb-3'
          }`}
        >
          <CornerFlourish className="absolute -top-1 -left-1" />
          <CornerFlourish className="absolute -top-1 -right-1 scale-x-[-1]" />
          <CornerFlourish className="absolute -bottom-1 -left-1 scale-y-[-1]" />
          <CornerFlourish className="absolute -bottom-1 -right-1 scale-[-1]" />

          {/* Top Controls Row matching reference: Gift Pill + Counter Pill, then Hide & Clear */}
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5 rounded-full border border-[#e2b64e]/75 bg-[#200d42]/90 px-2.5 py-1 shadow-[inset_0_1px_0_rgba(255,242,188,0.2)]">
              <GiftSvg
                giftId={event.giftId}
                imageUrl={giftMedia ?? undefined}
                alt={event.giftName}
                className="h-4 w-4 shrink-0"
              />
              <span className="truncate text-[10.5px] font-black text-amber-100">
                الهدية: {event.giftName}
              </span>
              <span
                className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-[1px] font-mono-num text-[9px] font-black ${
                  giftCurrency === 'gems'
                    ? 'bg-sky-500/20 text-sky-200'
                    : 'bg-amber-400/20 text-amber-200'
                }`}
              >
                {giftCurrency === 'gems' ? (
                  <Gem className="h-2.5 w-2.5" aria-hidden="true" />
                ) : (
                  <Coins className="h-2.5 w-2.5" aria-hidden="true" />
                )}
                {event.giftPrice.toLocaleString('en-US')}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1 rounded-full border border-[#e2b64e]/80 bg-[#2a1352]/95 px-2.5 py-1 font-mono-num text-[11px] font-black text-[#ffe694] shadow-[0_0_12px_rgba(245,196,81,0.28)]">
              <Gift className="h-3 w-3 text-amber-300" aria-hidden="true" />
              <span>
                {event.status === 'finished' ? '✓' : `${remainingCount}/${event.totalBoxes}`}
              </span>
            </div>
          </div>

          {(canManage || onHide) && (
            <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
              {onHide ? (
                <button
                  type="button"
                  data-testid="hide-boxes-overlay-btn"
                  aria-label="إخفاء الصناديق مؤقتاً"
                  onClick={onHide}
                  className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#1b0b36]/85 px-2.5 py-0.5 text-[10px] font-bold text-amber-100 hover:bg-[#2c1257]"
                >
                  <EyeOff className="h-3 w-3 text-amber-300" aria-hidden="true" />
                  <span>إخفاء</span>
                </button>
              ) : (
                <span />
              )}

              {canManage && onClear ? (
                <button
                  type="button"
                  disabled={busy}
                  data-testid="clear-room-event-btn"
                  onClick={() => void handleClear()}
                  className="inline-flex items-center gap-1 rounded-full border border-rose-300/35 bg-[#2a0c2c]/85 px-2.5 py-0.5 text-[10px] font-bold text-rose-200 hover:bg-rose-900/65 disabled:opacity-50"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  <span>تنظيف</span>
                </button>
              ) : (
                <span />
              )}
            </div>
          )}

          {/* 4×4 (or 3×3) 3D Treasure Chests Grid */}
          <div className={`grid ${gridCols} gap-1.5`} data-testid="royal-boxes-grid">
            {event.boxes.map((box) => {
              const isHit = box.opened && box.hasGift;
              const isEmpty = box.opened && !box.hasGift;
              const spriteSrc = isHit
                ? '/assets/boxes/chest_open.png'
                : isEmpty
                  ? '/assets/boxes/chest_opening.png'
                  : '/assets/boxes/chest_closed.png';
              return (
                <motion.button
                  key={box.index}
                  type="button"
                  whileTap={canOpenBox && !box.opened ? { scale: 0.9 } : undefined}
                  disabled={busy || box.opened || !canOpenBox}
                  data-testid={`mystery-box-${box.index}`}
                  onClick={() => void handleBoxTap(box.index)}
                  className={`group relative flex ${isOverlay ? 'aspect-[1.02/1]' : 'aspect-square'} items-center justify-center rounded-xl p-0.5 transition-transform ${
                    canOpenBox && !box.opened
                      ? 'cursor-pointer hover:-translate-y-0.5 hover:brightness-110'
                      : 'cursor-default'
                  }`}
                >
                  <img
                    src={spriteSrc}
                    alt={`صندوق ${box.index + 1}`}
                    draggable={false}
                    className={`h-full w-full object-contain transition-all ${
                      isHit
                        ? 'scale-105 drop-shadow-[0_0_16px_rgba(254,240,138,0.9)]'
                        : isEmpty
                          ? 'opacity-45 grayscale-[45%]'
                          : canOpenBox
                            ? 'drop-shadow-[0_4px_10px_rgba(245,196,81,0.32)] group-hover:drop-shadow-[0_0_14px_rgba(254,240,138,0.75)]'
                            : 'drop-shadow-[0_4px_8px_rgba(0,0,0,0.6)]'
                    }`}
                  />

                  {/* Gold-bordered Number Plate matching reference */}
                  <span
                    className={`pointer-events-none absolute -bottom-0.5 left-1/2 -translate-x-1/2 rounded-md border px-2 py-[0.5px] font-mono-num text-[10px] font-black leading-tight shadow ${
                      isHit
                        ? 'border-amber-200 bg-amber-500 text-[#281202]'
                        : isEmpty
                          ? 'border-white/20 bg-black/80 text-slate-300'
                          : 'border-[#e6b84f] bg-[#2a104c]/95 text-[#ffe696]'
                    }`}
                  >
                    {box.index + 1}
                  </span>

                  {/* Rising Gift Reveal over Winning Chest */}
                  {isHit && (
                    <motion.div
                      initial={{ scale: 0.2, y: 10, opacity: 0 }}
                      animate={{ scale: 1, y: -14, opacity: 1 }}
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
                    <span className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 rounded-full bg-black/75 px-1.5 py-[1px] text-[8px] font-bold text-slate-300">
                      فارغ
                    </span>
                  )}
                </motion.button>
              );
            })}
          </div>

          {/* Winners Plaque with Silver Ribbon Header («الفائزون») */}
          <div className={`relative ${isOverlay ? 'mt-3 pt-3.5' : 'mt-4 pt-4'}`}>
            <div className="pointer-events-none absolute top-0 left-1/2 z-10 flex w-[132px] -translate-x-1/2 items-center justify-center">
              <img
                src="/assets/boxes/ribbon_silver.png"
                alt=""
                aria-hidden="true"
                draggable={false}
                className="h-auto w-full object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.65)]"
              />
              <span className="absolute top-[46%] left-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-[10.5px] font-black text-[#1d1130]">
                الفائزون
              </span>
            </div>

            <div className="rounded-xl border border-[#e2b64e]/55 bg-[#1b0b36]/90 px-2.5 pt-3 pb-2 shadow-[inset_0_0_14px_rgba(0,0,0,0.45)]">
              {event.giftDelivered && recipientMember ? (
                <div className="flex items-center justify-center gap-2.5">
                  <div className="relative h-9 w-9 shrink-0 rounded-full border-2 border-amber-300 bg-[#230e44]">
                    <div className="h-full w-full overflow-hidden rounded-full">
                      <PortraitImg
                        src={recipientMember.avatarUrl}
                        name={recipientMember.displayName}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-amber-100 bg-amber-400 text-[#261102]">
                      <Trophy className="h-2.5 w-2.5" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="min-w-0 text-right">
                    <p className="truncate text-[11px] font-black text-amber-100">
                      {recipientMember.displayName}
                    </p>
                    <p className="flex items-center gap-1 text-[9.5px] font-bold text-emerald-300">
                      <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        استلم «{event.giftName}»
                        {event.deliveredByName ? ` من ${event.deliveredByName}` : ''}
                      </span>
                    </p>
                  </div>
                </div>
              ) : event.status === 'finished' ? (
                <div className="w-full space-y-1.5">
                  <p className="text-center text-[10px] font-bold text-amber-200">
                    ظهر الصندوق رقم {(event.winningBoxIndex ?? 0) + 1} («{event.giftName}») — أرسل الهدية يدوياً:
                  </p>
                  {roomAudience.length > 0 && (
                    <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                      {roomAudience.map((member) => {
                        const active = (selectedWinnerUid || event.recipientUid) === member.uid;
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
                  )}
                  {onAwardGift && (
                    <button
                      type="button"
                      disabled={busy || !(selectedWinnerUid || event.recipientUid)}
                      data-testid="boxes-award-gift-btn"
                      onClick={() => void handleSendGiftManual()}
                      className="luxe-gold-btn flex min-h-[32px] w-full items-center justify-center gap-1.5 rounded-full text-[10.5px] font-black disabled:opacity-50"
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <>
                          <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            إرسال الهدية ({event.giftPrice.toLocaleString('en-US')}{' '}
                            {giftCurrency === 'gems' ? 'جوهرة' : 'ذهب'})
                          </span>
                        </>
                      )}
                    </button>
                  )}
                </div>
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

          {/* Footer Action Pills matching reference: «فتح تلقائي» & «سجل الجوائز» */}
          <div className="mt-2 flex items-center justify-center gap-2">
            {canOpenBox && event.status === 'playing' && (
              <button
                type="button"
                onClick={() => setAutoRevealing((v) => !v)}
                className={`inline-flex min-h-[30px] items-center justify-center rounded-full border px-4 text-[10.5px] font-black transition-all active:scale-95 ${
                  autoRevealing
                    ? 'border-amber-200 bg-amber-400 text-[#281202] shadow-[0_0_14px_rgba(251,191,36,0.5)]'
                    : 'border-[#fff1bc]/80 bg-gradient-to-b from-[#ffe797] via-[#e8b443] to-[#be8116] text-[#281202] shadow-[0_4px_12px_rgba(234,179,62,0.32)]'
                }`}
              >
                {autoRevealing ? 'إيقاف الفتح' : 'فتح تلقائي'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowLog((v) => !v)}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-white/20 bg-[#251047]/90 px-3.5 text-[10.5px] font-bold text-amber-100 hover:border-amber-300/50"
            >
              <History className="h-3 w-3 text-amber-300" aria-hidden="true" />
              <span>سجل الجوائز</span>
            </button>
          </div>

          {/* Collapsible Prize Log */}
          <AnimatePresence>
            {showLog && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-2 overflow-hidden rounded-xl border border-amber-300/25 bg-[#120628]/95"
              >
                <div className="flex items-center justify-between border-b border-white/10 px-2.5 py-1.5 text-[10px] font-black text-amber-200">
                  <span>سجل الصناديق المفتوحة ({openedHistory.length})</span>
                  <button
                    type="button"
                    onClick={() => setShowLog(false)}
                    className="text-slate-400 hover:text-white"
                    aria-label="إغلاق السجل"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                {openedHistory.length === 0 ? (
                  <p className="px-2.5 py-2.5 text-center text-[10px] text-purple-200/70">
                    لم يتم فتح أي صندوق بعد.
                  </p>
                ) : (
                  <div className="max-h-24 space-y-1 overflow-y-auto px-2.5 py-1.5 text-[10px]">
                    {openedHistory.map((item) => (
                      <div key={item.index} className="flex items-center justify-between">
                        <span className="font-bold text-purple-100">
                          صندوق #{item.index + 1}
                        </span>
                        <span
                          className={`font-black ${
                            item.hasGift ? 'text-amber-300' : 'text-slate-400'
                          }`}
                        >
                          {item.hasGift
                            ? `🎁 ${event.giftName}${event.giftDelivered ? ' (مُرسلة)' : ' (بانتظار الإرسال)'}`
                            : 'فارغ'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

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
