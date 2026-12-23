import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Check,
  Gift,
  Loader2,
  Lock,
  Package,
  PackageOpen,
  Plus,
  RotateCw,
  Shield,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  GiftItem,
  RoomBoxesEvent,
  RoomEventState,
  UserProfile,
  VoiceRoom,
} from '../types';
import { Avatar } from './Avatar';
import { GiftSvg } from './GiftArtwork';
import { RoyalRouletteStage } from './RoyalRouletteStage';
import { gameSoundFx } from '../three/soundFx';
import { hasUserUnlimitedCoins } from '../utils/ownerPrivileges';
import { sanitizeDisplayMediaUrl } from '../utils/giftMediaLayout';

interface FreeEntryDraft {
  uid?: string;
  displayName: string;
  avatarUrl?: string;
}

interface RoomEventModalProps {
  isOpen: boolean;
  onClose: () => void;
  room: VoiceRoom;
  currentUser: UserProfile;
  giftCatalog: GiftItem[];
  activeEvent: RoomEventState | null;
  canManageEvents: boolean;
  onCreateEvent: (payload: {
    type: 'wheel' | 'boxes';
    wheelMode?: 'elimination_4' | 'free_draw';
    fundingMode?: 'host_prize' | 'entry_fee' | 'free';
    amount?: number;
    freeEntries?: FreeEntryDraft[];
    totalBoxes?: number;
    giftId?: string;
    recipientUid?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onJoinWheel: () => Promise<{ ok: boolean; error?: string }>;
  onSpinWheel: () => Promise<{ ok: boolean; error?: string }>;
  onOpenBox: (boxIndex: number) => Promise<{ ok: boolean; foundGift?: boolean; error?: string }>;
  onAwardBoxGift: (recipientUid: string) => Promise<{ ok: boolean; error?: string }>;
  onClearEvent: () => Promise<{ ok: boolean; error?: string }>;
}

const ENTRY_FEE_PRESETS = [50, 100, 250, 500, 1000, 2500];
const BOX_COUNT_PRESETS = [9, 12, 16];
const MAX_FREE_DRAW_ENTRIES = 24;

export function RoomEventModal({
  isOpen,
  onClose,
  room,
  currentUser,
  giftCatalog,
  activeEvent,
  canManageEvents,
  onCreateEvent,
  onJoinWheel,
  onSpinWheel,
  onOpenBox,
  onAwardBoxGift,
  onClearEvent,
}: RoomEventModalProps) {
  const [createTab, setCreateTab] = useState<'elim4' | 'free' | 'boxes'>('elim4');
  const [wheelAmount, setWheelAmount] = useState<number>(250);
  const [wheelAmountText, setWheelAmountText] = useState<string>('250');
  const [freeEntryInput, setFreeEntryInput] = useState<string>('');
  const [freeEntries, setFreeEntries] = useState<FreeEntryDraft[]>([]);
  const [boxCount, setBoxCount] = useState<number>(12);
  const [selectedGiftId, setSelectedGiftId] = useState<string>('');
  const [preselectedRecipientUid, setPreselectedRecipientUid] = useState<string>('');
  const [awardRecipientUid, setAwardRecipientUid] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const enabledGifts = useMemo(
    () => giftCatalog.filter((g) => g.enabled !== false).sort((a, b) => a.price - b.price),
    [giftCatalog]
  );

  useEffect(() => {
    if (!selectedGiftId && enabledGifts.length > 0) {
      setSelectedGiftId(enabledGifts[0].id);
    }
  }, [enabledGifts, selectedGiftId]);

  const roomAudience = useMemo(() => {
    const map = new Map<string, { uid: string; displayName: string; avatarUrl: string; avatarFrame?: string }>();
    for (const s of room.seats) {
      if (s.occupiedByUid) {
        map.set(s.occupiedByUid, {
          uid: s.occupiedByUid,
          displayName: s.displayName || 'متحدث',
          avatarUrl: s.avatarUrl || '',
          avatarFrame: s.avatarFrame,
        });
      }
    }
    for (const m of room.listeners ?? []) {
      if (!map.has(m.uid)) {
        map.set(m.uid, {
          uid: m.uid,
          displayName: m.displayName,
          avatarUrl: m.avatarUrl,
          avatarFrame: m.equippedAvatarFrame,
        });
      }
    }
    return Array.from(map.values());
  }, [room.seats, room.listeners]);

  if (!isOpen) return null;

  const isUnlimited = hasUserUnlimitedCoins(currentUser);
  const selectedGift = enabledGifts.find((g) => g.id === selectedGiftId) ?? enabledGifts[0];

  // Live payout preview for 4-player paid elimination roulette
  const safeEntryFee = Math.max(10, Math.floor(Number.isFinite(wheelAmount) ? wheelAmount : 0));
  const totalPotPreview = safeEntryFee * 4;
  const appFeePreview = Math.floor(totalPotPreview * 0.1);
  const hostFeePreview = Math.floor(totalPotPreview * 0.05);
  const winnerPrizePreview = Math.max(0, totalPotPreview - appFeePreview - hostFeePreview);

  const handleAddFreeEntryText = () => {
    const rawParts = freeEntryInput
      .split(/[\n,،]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (rawParts.length === 0) return;
    setErrorMsg('');
    setFreeEntries((prev) => {
      const next = [...prev];
      for (const name of rawParts) {
        if (next.length >= MAX_FREE_DRAW_ENTRIES) break;
        const clean = name.slice(0, 28);
        if (!next.some((e) => e.displayName.toLowerCase() === clean.toLowerCase())) {
          next.push({ displayName: clean });
        }
      }
      return next;
    });
    setFreeEntryInput('');
  };

  const handleToggleRoomMemberInFree = (member: {
    uid: string;
    displayName: string;
    avatarUrl: string;
  }) => {
    setErrorMsg('');
    setFreeEntries((prev) => {
      const existsIdx = prev.findIndex(
        (e) =>
          (e.uid && e.uid === member.uid) ||
          e.displayName.toLowerCase() === member.displayName.toLowerCase()
      );
      if (existsIdx >= 0) {
        return prev.filter((_, i) => i !== existsIdx);
      }
      if (prev.length >= MAX_FREE_DRAW_ENTRIES) return prev;
      return [
        ...prev,
        {
          uid: member.uid,
          displayName: member.displayName,
          avatarUrl: member.avatarUrl,
        },
      ];
    });
  };

  const handleStartElim4Wheel = async () => {
    if (safeEntryFee < 10) {
      setErrorMsg('الحد الأدنى لرسوم الدخول 10 عملات.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    const res = await onCreateEvent({
      type: 'wheel',
      wheelMode: 'elimination_4',
      fundingMode: 'entry_fee',
      amount: safeEntryFee,
    });
    setBusy(false);
    if (!res.ok && res.error) setErrorMsg(res.error);
  };

  const handleStartFreeWheel = async () => {
    if (freeEntries.length < 2) {
      setErrorMsg('أضف اسمين على الأقل لبدء الروليت الحر.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    const res = await onCreateEvent({
      type: 'wheel',
      wheelMode: 'free_draw',
      fundingMode: 'free',
      freeEntries,
    });
    setBusy(false);
    if (!res.ok && res.error) setErrorMsg(res.error);
  };

  const handleStartBoxes = async () => {
    if (!selectedGift) {
      setErrorMsg('يرجى اختيار هدية للفعالية.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    const res = await onCreateEvent({
      type: 'boxes',
      totalBoxes: boxCount,
      giftId: selectedGift.id,
      recipientUid: preselectedRecipientUid || undefined,
    });
    setBusy(false);
    if (!res.ok && res.error) setErrorMsg(res.error);
  };

  const handleClear = async () => {
    setBusy(true);
    setErrorMsg('');
    const res = await onClearEvent();
    setBusy(false);
    if (!res.ok && res.error) setErrorMsg(res.error);
  };

  const renderBoxesView = (ev: RoomBoxesEvent) => {
    const canOpenBox =
      ev.status === 'playing' && (currentUser.uid === ev.hostUid || canManageEvents);
    const openedCount = ev.boxes.filter((b) => b.opened).length;
    const remainingCount = ev.totalBoxes - openedCount;
    const giftMedia = sanitizeDisplayMediaUrl(ev.giftImageUrl);
    const gridCols = ev.totalBoxes === 9 ? 'grid-cols-3' : 'grid-cols-4';

    return (
      <div className="space-y-3" data-testid="room-boxes-event-view">
        {/* Prize Gift Header */}
        <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-amber-300/40 bg-gradient-to-l from-[#26114d] to-[#170933] p-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-300/40 bg-black/35 p-1">
              <GiftSvg
                giftId={ev.giftId}
                imageUrl={giftMedia ?? undefined}
                alt={ev.giftName}
                className="h-8 w-8"
              />
            </div>
            <div className="min-w-0">
              <p className="truncate font-display text-xs font-black text-amber-100">
                الهدية المخفية: {ev.giftName}
              </p>
              <p className="text-[10.5px] text-purple-200/80">
                بواسطة {ev.hostName} · المتبقي:{' '}
                <span className="font-mono-num font-bold text-amber-300">{remainingCount}</span> /{' '}
                <span className="font-mono-num">{ev.totalBoxes}</span>
              </p>
            </div>
          </div>

          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 text-[10px] font-black text-amber-200">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span>{ev.status === 'finished' ? 'تم العثور!' : 'جارٍ الفتح'}</span>
          </span>
        </div>

        {!canOpenBox && ev.status === 'playing' && (
          <p className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-center text-[11px] font-semibold text-purple-200/85">
            <Lock className="ml-1 inline h-3 w-3 text-amber-300" aria-hidden="true" />
            يفتح الصناديق بادئ الفعالية ({ev.hostName}) حتى تظهر الهدية.
          </p>
        )}

        {/* 12 Mystery Boxes Grid */}
        <div className={`grid ${gridCols} gap-2`}>
          {ev.boxes.map((box) => {
            const isHit = box.opened && box.hasGift;
            const isEmpty = box.opened && !box.hasGift;
            return (
              <motion.button
                key={box.index}
                type="button"
                layout
                whileTap={canOpenBox && !box.opened ? { scale: 0.92 } : undefined}
                disabled={busy || box.opened || !canOpenBox}
                data-testid={`mystery-box-${box.index}`}
                onClick={() =>
                  void (async () => {
                    gameSoundFx.unlock();
                    gameSoundFx.playUiTap();
                    setBusy(true);
                    setErrorMsg('');
                    const res = await onOpenBox(box.index);
                    setBusy(false);
                    if (!res.ok && res.error) {
                      setErrorMsg(res.error);
                    } else if (res.foundGift) {
                      gameSoundFx.playVictory?.();
                    }
                  })()
                }
                className={`relative flex aspect-square flex-col items-center justify-center rounded-2xl border p-1.5 transition-all ${
                  isHit
                    ? 'border-amber-200 bg-[radial-gradient(circle_at_center,#f59e0b_0%,#78350f_70%,#2a1004_100%)] shadow-[0_0_24px_rgba(251,191,36,0.75)]'
                    : isEmpty
                      ? 'border-white/10 bg-black/40 text-slate-400 opacity-65'
                      : canOpenBox
                        ? 'border-amber-300/60 bg-[linear-gradient(155deg,#3b1a72_0%,#210d47_60%,#160731_100%)] shadow-[0_6px_14px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,245,190,0.28)] hover:border-amber-200 hover:brightness-110'
                        : 'border-purple-300/25 bg-[linear-gradient(155deg,#2a1352_0%,#190a36_100%)] opacity-90'
                }`}
              >
                {isHit ? (
                  <motion.div
                    initial={{ scale: 0.4, rotate: -10 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 14 }}
                    className="flex flex-col items-center"
                  >
                    <GiftSvg
                      giftId={ev.giftId}
                      imageUrl={giftMedia ?? undefined}
                      alt={ev.giftName}
                      className="h-9 w-9 drop-shadow-[0_2px_8px_rgba(255,240,180,0.8)]"
                    />
                    <span className="mt-0.5 text-[9.5px] font-black text-amber-100">الهدية!</span>
                  </motion.div>
                ) : isEmpty ? (
                  <div className="flex flex-col items-center gap-0.5">
                    <PackageOpen className="h-5 w-5 text-slate-500" aria-hidden="true" />
                    <span className="text-[9.5px] font-bold text-slate-400">فارغ</span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-0.5">
                    <Package className="h-6 w-6 text-amber-300 drop-shadow-[0_2px_6px_rgba(251,191,36,0.4)]" aria-hidden="true" />
                    <span className="font-mono-num text-[11px] font-black text-amber-100">
                      {box.index + 1}
                    </span>
                  </div>
                )}
              </motion.button>
            );
          })}
        </div>

        {/* Gift Found Banner + Optional Award Recipient Picker */}
        <AnimatePresence>
          {ev.status === 'finished' && (
            <motion.div
              initial={{ y: 8, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              className="space-y-2 rounded-2xl border border-amber-300/60 bg-gradient-to-b from-amber-500/20 to-purple-950/50 p-3"
            >
              <p className="text-center font-display text-xs font-black text-amber-100">
                ظهر الصندوق الذهبي رقم {(ev.winningBoxIndex ?? 0) + 1} وبداخله هدية «{ev.giftName}»!
              </p>
              {ev.giftDelivered ? (
                <p className="flex items-center justify-center gap-1 text-[11px] font-bold text-emerald-300">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>تم تسليم الهدية إلى {ev.recipientName || 'الفائز'}</span>
                </p>
              ) : canManageEvents ? (
                <div className="space-y-2">
                  <p className="text-center text-[10.5px] font-semibold text-purple-200/85">
                    اختر العضو الفائز لتسليمه الهدية في الغرفة:
                  </p>
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {roomAudience.map((member) => {
                      const active = awardRecipientUid === member.uid;
                      return (
                        <button
                          key={member.uid}
                          type="button"
                          onClick={() => setAwardRecipientUid(member.uid)}
                          className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-1 text-[10.5px] font-bold transition-all ${
                            active
                              ? 'border-amber-300 bg-amber-400/25 text-amber-100'
                              : 'border-white/15 bg-white/[0.05] text-slate-200'
                          }`}
                        >
                          <Avatar
                            src={member.avatarUrl}
                            name={member.displayName}
                            size="xs"
                            avatarFrameId={member.avatarFrame}
                          />
                          <span className="max-w-[78px] truncate">{member.displayName}</span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    disabled={busy || !awardRecipientUid}
                    data-testid="boxes-award-gift-btn"
                    onClick={() =>
                      void (async () => {
                        setBusy(true);
                        setErrorMsg('');
                        const res = await onAwardBoxGift(awardRecipientUid);
                        setBusy(false);
                        if (!res.ok && res.error) setErrorMsg(res.error);
                      })()
                    }
                    className="luxe-gold-btn flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-black disabled:opacity-50"
                  >
                    <Gift className="h-4 w-4" aria-hidden="true" />
                    <span>إرسال الهدية للفائز</span>
                  </button>
                </div>
              ) : null}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="فعاليات الغرفة"
    >
      <div className="studio-panel relative max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-amber-300/30 p-4 shadow-2xl sm:rounded-3xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-amber-300/40 bg-gradient-to-br from-fuchsia-600/35 to-amber-500/25 text-amber-300">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-base font-black text-white">فعاليات الغرفة</h2>
              <p className="text-[10.5px] text-purple-200/80">
                ينظمها ويديرها مالك الغرفة والمشرفون المعينون
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-slate-200 hover:bg-white/20"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {errorMsg && (
          <p className="mt-3 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200">
            {errorMsg}
          </p>
        )}

        <div className="mt-3">
          {activeEvent ? (
            <>
              {activeEvent.type === 'wheel' ? (
                <div className="py-1" data-testid="room-wheel-event-view">
                  <RoyalRouletteStage
                    event={activeEvent}
                    currentUserUid={currentUser.uid}
                    canManage={canManageEvents}
                    variant="modal"
                    onJoin={onJoinWheel}
                    onSpin={onSpinWheel}
                    onClear={onClearEvent}
                  />
                </div>
              ) : (
                <>
                  {renderBoxesView(activeEvent)}
                  {canManageEvents && (
                    <button
                      type="button"
                      disabled={busy}
                      data-testid="clear-room-event-btn"
                      onClick={() => void handleClear()}
                      className="mt-3 flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 text-xs font-extrabold text-rose-200 transition-colors hover:bg-rose-500/25 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {activeEvent.status === 'finished'
                          ? 'تنظيف الفعالية وبدء فعالية جديدة'
                          : 'تنظيف وإلغاء الفعالية (مالك/مشرف)'}
                      </span>
                    </button>
                  )}
                </>
              )}
            </>
          ) : !canManageEvents ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-[#170931]/90 p-6 text-center">
              <Shield className="h-8 w-8 text-amber-300/80" aria-hidden="true" />
              <p className="font-display text-sm font-black text-white">لا توجد فعالية حالياً</p>
              <p className="max-w-[260px] text-xs leading-relaxed text-purple-200/80">
                إنشاء وتنظيم وتنظيف فعاليات الغرفة (عجلة الإقصاء والصناديق) متاح فقط لمالك الغرفة والمشرفين المعينين.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* 3-Mode Creator Switcher */}
              <div className="grid grid-cols-3 gap-1 rounded-2xl border border-white/10 bg-black/35 p-1">
                <button
                  type="button"
                  data-testid="event-tab-wheel-elim4"
                  onClick={() => {
                    setErrorMsg('');
                    setCreateTab('elim4');
                  }}
                  className={`flex min-h-[38px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10.5px] font-black transition-all ${
                    createTab === 'elim4'
                      ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-[#1b0a36] shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>إقصاء (4)</span>
                </button>
                <button
                  type="button"
                  data-testid="event-tab-wheel-free"
                  onClick={() => {
                    setErrorMsg('');
                    setCreateTab('free');
                  }}
                  className={`flex min-h-[38px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10.5px] font-black transition-all ${
                    createTab === 'free'
                      ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-[#1b0a36] shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>روليت حر</span>
                </button>
                <button
                  type="button"
                  data-testid="event-tab-boxes"
                  onClick={() => {
                    setErrorMsg('');
                    setCreateTab('boxes');
                  }}
                  className={`flex min-h-[38px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10.5px] font-black transition-all ${
                    createTab === 'boxes'
                      ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-[#1b0a36] shadow'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Package className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>الصناديق (12)</span>
                </button>
              </div>

              {createTab === 'elim4' ? (
                <div className="space-y-3 rounded-2xl border border-amber-300/25 bg-[#170931]/90 p-3.5">
                  <p className="text-xs leading-relaxed text-purple-100/90">
                    ينضم 4 لاعبين ويدفع كل مشترك قيمة الدخول. تدور العجلة 3 مرات تلقائياً ويُقصى لاعب بجمجمة في كل جولة حتى يبقى الفائز الأخير.
                  </p>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-amber-200">رسوم الدخول لكل مشترك (×4)</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {ENTRY_FEE_PRESETS.map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => {
                            setWheelAmount(amt);
                            setWheelAmountText(String(amt));
                          }}
                          className={`min-h-[32px] rounded-lg border font-mono-num text-[11px] font-black transition-all ${
                            wheelAmount === amt
                              ? 'border-amber-300 bg-amber-400/25 text-amber-100'
                              : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/25'
                          }`}
                        >
                          {amt.toLocaleString()}
                        </button>
                      ))}
                    </div>
                    <input
                      type="number"
                      min={10}
                      max={1000000}
                      inputMode="numeric"
                      data-testid="wheel-entry-fee-input"
                      value={wheelAmountText}
                      onChange={(e) => {
                        setWheelAmountText(e.target.value);
                        const parsed = Number.parseInt(e.target.value, 10);
                        if (Number.isFinite(parsed) && parsed > 0) setWheelAmount(parsed);
                      }}
                      placeholder="أدخل مبلغاً مخصصاً"
                      className="min-h-[38px] w-full rounded-xl border border-white/15 bg-[#0e0620] px-3 font-mono-num text-xs font-bold text-amber-100 placeholder:text-slate-500 focus:border-amber-300/60 focus:outline-none"
                    />
                  </div>

                  {/* Live Payout Breakdown */}
                  <div
                    data-testid="wheel-payout-preview"
                    className="space-y-1.5 rounded-xl border border-amber-300/25 bg-black/35 p-2.5 text-[11px]"
                  >
                    <div className="flex items-center justify-between text-purple-100/90">
                      <span>إجمالي المجمع ({safeEntryFee.toLocaleString()} × 4)</span>
                      <span className="font-mono-num font-black text-white">
                        {totalPotPreview.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-emerald-300">
                      <span>جائزة الفائز (85%)</span>
                      <span className="font-mono-num font-black">
                        {winnerPrizePreview.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-amber-300">
                      <span>حصة مدير الروم (5%)</span>
                      <span className="font-mono-num font-black">
                        {hostFeePreview.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-300/85">
                      <span>عمولة التطبيق (10%)</span>
                      <span className="font-mono-num font-bold">
                        {appFeePreview.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busy || safeEntryFee < 10}
                    data-testid="start-wheel-event-btn"
                    onClick={() => void handleStartElim4Wheel()}
                    className="luxe-gold-btn flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-black disabled:opacity-50"
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <RotateCw className="h-4 w-4" aria-hidden="true" />
                        <span>إظهار روليت الإقصاء في الغرفة</span>
                      </>
                    )}
                  </button>
                </div>
              ) : createTab === 'free' ? (
                <div className="space-y-3 rounded-2xl border border-purple-300/25 bg-[#170931]/90 p-3.5">
                  <p className="text-xs leading-relaxed text-purple-100/90">
                    أضف العدد الذي تريده من المشاركين (2 إلى {MAX_FREE_DRAW_ENTRIES}). تدور العجلة فرة واحدة فقط وتُظهر الفائز بدون أي جائزة أو رسوم.
                  </p>

                  {/* Manual Name Input */}
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      data-testid="free-wheel-name-input"
                      value={freeEntryInput}
                      onChange={(e) => setFreeEntryInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddFreeEntryText();
                        }
                      }}
                      placeholder="اكتب اسماً (أو عدة أسماء بفاصلة)"
                      className="min-h-[38px] min-w-0 flex-1 rounded-xl border border-white/15 bg-[#0e0620] px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-300/60 focus:outline-none"
                    />
                    <button
                      type="button"
                      data-testid="free-wheel-add-btn"
                      onClick={handleAddFreeEntryText}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-amber-300/50 bg-amber-400/20 px-3 text-xs font-black text-amber-100 hover:bg-amber-400/30"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>إضافة</span>
                    </button>
                  </div>

                  {/* Quick-tap Room Members */}
                  {roomAudience.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[10.5px] font-bold text-amber-200">
                        إضافة سريعة من المتواجدين في الغرفة:
                      </p>
                      <div className="flex max-h-[82px] flex-wrap gap-1.5 overflow-y-auto">
                        {roomAudience.map((member) => {
                          const selected = freeEntries.some(
                            (e) =>
                              (e.uid && e.uid === member.uid) ||
                              e.displayName.toLowerCase() === member.displayName.toLowerCase()
                          );
                          return (
                            <button
                              key={member.uid}
                              type="button"
                              onClick={() => handleToggleRoomMemberInFree(member)}
                              className={`flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10.5px] font-bold transition-all ${
                                selected
                                  ? 'border-amber-300 bg-amber-400/25 text-amber-100'
                                  : 'border-white/15 bg-white/[0.04] text-slate-200 hover:border-white/30'
                              }`}
                            >
                              <Avatar
                                src={member.avatarUrl}
                                name={member.displayName}
                                size="xs"
                                avatarFrameId={member.avatarFrame}
                              />
                              <span className="max-w-[88px] truncate">{member.displayName}</span>
                              {selected && <Check className="h-3 w-3 text-amber-300" aria-hidden="true" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Added Entries List */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10.5px] font-bold">
                      <span className="text-purple-200">
                        المضافون ({freeEntries.length}/{MAX_FREE_DRAW_ENTRIES})
                      </span>
                      {freeEntries.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setFreeEntries([])}
                          className="text-rose-300 hover:text-rose-200"
                        >
                          مسح الكل
                        </button>
                      )}
                    </div>
                    {freeEntries.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-3 py-2.5 text-center text-[11px] text-slate-400">
                        لم تضف أي مشارك بعد. أضف اسمين على الأقل.
                      </p>
                    ) : (
                      <div className="flex max-h-[96px] flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-white/10 bg-black/25 p-2">
                        {freeEntries.map((entry, idx) => (
                          <span
                            key={`${entry.uid ?? entry.displayName}-${idx}`}
                            className="inline-flex items-center gap-1 rounded-full border border-purple-300/35 bg-purple-900/45 px-2.5 py-0.5 text-[11px] font-bold text-white"
                          >
                            <span className="max-w-[110px] truncate">{entry.displayName}</span>
                            <button
                              type="button"
                              aria-label={`إزالة ${entry.displayName}`}
                              onClick={() =>
                                setFreeEntries((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="text-rose-300 hover:text-rose-100"
                            >
                              <X className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={busy || freeEntries.length < 2}
                    data-testid="start-free-wheel-btn"
                    onClick={() => void handleStartFreeWheel()}
                    className="luxe-gold-btn flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-black disabled:opacity-50"
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <RotateCw className="h-4 w-4" aria-hidden="true" />
                        <span>إظهار الروليت الحر ({freeEntries.length})</span>
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="space-y-3 rounded-2xl border border-purple-300/20 bg-[#170931]/90 p-3.5">
                  <p className="text-xs leading-relaxed text-purple-100/90">
                    اخفِ هدية واحدة عشوائياً داخل صناديق الحظ وافتحها واحداً تلو الآخر حتى يظهر الصندوق الذهبي.
                  </p>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-amber-200">عدد الصناديق</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {BOX_COUNT_PRESETS.map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setBoxCount(cnt)}
                          className={`min-h-[34px] rounded-xl border text-xs font-black transition-all ${
                            boxCount === cnt
                              ? 'border-amber-300 bg-amber-400/25 text-amber-100'
                              : 'border-white/10 bg-white/[0.04] text-slate-300'
                          }`}
                        >
                          {cnt} صندوقاً
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-amber-200">اختر الهدية المخفية</p>
                    <div className="grid max-h-[148px] grid-cols-3 gap-1.5 overflow-y-auto pr-0.5">
                      {enabledGifts.slice(0, 18).map((g) => {
                        const active = selectedGift?.id === g.id;
                        const mediaUrl = sanitizeDisplayMediaUrl(g.imageUrl);
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => setSelectedGiftId(g.id)}
                            className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-center transition-all ${
                              active
                                ? 'border-amber-300 bg-amber-400/20 shadow-[0_0_10px_rgba(251,191,36,0.25)]'
                                : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                            }`}
                          >
                            <GiftSvg
                              giftId={g.id}
                              imageUrl={mediaUrl ?? undefined}
                              alt={g.name}
                              className="h-8 w-8"
                            />
                            <span className="max-w-full truncate text-[10px] font-bold text-white">
                              {g.name}
                            </span>
                            <span className="font-mono-num text-[9.5px] font-extrabold text-amber-300">
                              {g.price.toLocaleString()}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {roomAudience.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[10.5px] font-bold text-purple-200/85">
                        مستلم الهدية (اختياري — يمكنك اختياره بعد الكشف)
                      </p>
                      <select
                        value={preselectedRecipientUid}
                        onChange={(e) => setPreselectedRecipientUid(e.target.value)}
                        className="min-h-[36px] w-full rounded-xl border border-white/15 bg-[#0e0620] px-2.5 text-xs text-white focus:border-amber-300/60 focus:outline-none"
                      >
                        <option value="">تحديد المستلم بعد فتح الصندوق الفائز</option>
                        {roomAudience.map((m) => (
                          <option key={m.uid} value={m.uid}>
                            {m.displayName}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={
                      busy ||
                      !selectedGift ||
                      (!isUnlimited && currentUser.coins < (selectedGift?.price ?? 0))
                    }
                    data-testid="start-boxes-event-btn"
                    onClick={() => void handleStartBoxes()}
                    className="luxe-gold-btn flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-black disabled:opacity-50"
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <Package className="h-4 w-4" aria-hidden="true" />
                        <span>إطلاق فعالية الصناديق ({boxCount})</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
