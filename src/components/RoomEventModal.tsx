import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Gift,
  Loader2,
  Package,
  Plus,
  RotateCw,
  Shield,
  Sparkles,
  Swords,
  Users,
  X,
} from 'lucide-react';
import type {
  GiftItem,
  RoomEventState,
  UserProfile,
  VoiceRoom,
} from '../types';
import { Avatar } from './Avatar';
import { GiftSvg } from './GiftArtwork';
import { RoyalRouletteStage } from './RoyalRouletteStage';
import { RoyalBoxesStage } from './RoyalBoxesStage';
import { RoyalPkBattleBar } from './RoyalPkBattleBar';
import { hasUserUnlimitedCoins } from '../utils/ownerPrivileges';
import { sanitizeDisplayMediaUrl } from '../utils/giftMediaLayout';

interface FreeEntryDraft {
  uid?: string;
  displayName: string;
  avatarUrl?: string;
}

type EventPickerView = 'picker' | 'elim4' | 'free' | 'boxes' | 'pk';

interface RoomEventModalProps {
  isOpen: boolean;
  onClose: () => void;
  room: VoiceRoom;
  currentUser: UserProfile;
  giftCatalog: GiftItem[];
  activeEvent: RoomEventState | null;
  canManageEvents: boolean;
  onCreateEvent: (payload: {
    type: 'wheel' | 'boxes' | 'pk';
    wheelMode?: 'elimination_4' | 'free_draw';
    fundingMode?: 'host_prize' | 'entry_fee' | 'free';
    amount?: number;
    freeEntries?: FreeEntryDraft[];
    totalBoxes?: number;
    giftId?: string;
    recipientUid?: string;
    competitorAUid?: string;
    competitorBUid?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onJoinWheel: () => Promise<{ ok: boolean; error?: string }>;
  onSpinWheel: () => Promise<{ ok: boolean; error?: string }>;
  onOpenBox: (boxIndex: number) => Promise<{ ok: boolean; foundGift?: boolean; error?: string }>;
  onAwardBoxGift: (recipientUid: string) => Promise<{ ok: boolean; error?: string }>;
  onClearEvent: () => Promise<{ ok: boolean; error?: string }>;
  onGiftUser?: (uid: string) => void;
}

const ENTRY_FEE_PRESETS = [50, 100, 250, 500, 1000, 2500];
const BOX_COUNT_PRESETS = [9, 12, 16];
const MAX_FREE_DRAW_ENTRIES = 24;

/** Illustrated preview artwork for the 4-player Elimination Roulette card */
function RouletteElimPreviewArt() {
  return (
    <div className="relative flex h-[108px] w-full items-center justify-center overflow-hidden rounded-xl bg-[radial-gradient(circle_at_50%_48%,rgba(168,85,247,0.52)_0%,rgba(45,16,88,0.92)_58%,#14062b_100%)]">
      {/* Subtle golden aura */}
      <div className="absolute h-20 w-20 rounded-full bg-amber-400/25 blur-xl" />
      <svg viewBox="0 0 110 110" className="relative h-[94px] w-[94px] drop-shadow-[0_6px_14px_rgba(0,0,0,0.75)]" aria-hidden="true">
        <defs>
          <linearGradient id="prevGoldRing" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fff3b0" />
            <stop offset="50%" stopColor="#e5a934" />
            <stop offset="100%" stopColor="#945b0b" />
          </linearGradient>
        </defs>
        {/* Outer gold rim */}
        <circle cx="55" cy="56" r="46" fill="#2b0f54" stroke="url(#prevGoldRing)" strokeWidth="5.5" />
        {/* 4 slices */}
        <path d="M55 56 L55 12 A44 44 0 0 1 99 56 Z" fill="#5e24ab" stroke="#facc15" strokeWidth="1.6" />
        <path d="M55 56 L99 56 A44 44 0 0 1 55 100 Z" fill="#3a136f" stroke="#facc15" strokeWidth="1.6" />
        <path d="M55 56 L55 100 A44 44 0 0 1 11 56 Z" fill="#5e24ab" stroke="#facc15" strokeWidth="1.6" />
        <path d="M55 56 L11 56 A44 44 0 0 1 55 12 Z" fill="#280d4f" stroke="#facc15" strokeWidth="1.6" />
        {/* 4 portrait frames */}
        <rect x="46" y="18" width="18" height="18" rx="4" fill="#4c1d95" stroke="#fef08a" strokeWidth="1.5" />
        <rect x="74" y="47" width="18" height="18" rx="4" fill="#4c1d95" stroke="#fef08a" strokeWidth="1.5" />
        <rect x="46" y="76" width="18" height="18" rx="4" fill="#1e1b2e" stroke="#94a3b8" strokeWidth="1.3" opacity="0.7" />
        <rect x="18" y="47" width="18" height="18" rx="4" fill="#4c1d95" stroke="#fef08a" strokeWidth="1.5" />
        {/* Center SPIN hub */}
        <circle cx="55" cy="56" r="15.5" fill="#6d28d9" stroke="#fef08a" strokeWidth="2.5" />
        <text x="55" y="59" textAnchor="middle" fill="#fef08a" fontSize="8" fontWeight="900" fontFamily="sans-serif">
          SPIN
        </text>
        {/* Top pointer */}
        <path d="M55 17 L45 2 Q55 0 65 2 Z" fill="url(#prevGoldRing)" stroke="#fffbeb" strokeWidth="1.2" />
      </svg>
      <span className="absolute bottom-1.5 right-2 rounded-full border border-amber-300/60 bg-black/65 px-2 py-0.5 text-[9.5px] font-black text-amber-200">
        4 لاعبين · جوائز
      </span>
    </div>
  );
}

/** Illustrated preview artwork for the Unlimited Free Draw Roulette card */
function RouletteFreePreviewArt() {
  return (
    <div className="relative flex h-[108px] w-full items-center justify-center overflow-hidden rounded-xl bg-[radial-gradient(circle_at_50%_48%,rgba(192,38,211,0.45)_0%,rgba(45,16,88,0.92)_58%,#14062b_100%)]">
      <div className="absolute h-20 w-20 rounded-full bg-fuchsia-400/25 blur-xl" />
      <svg viewBox="0 0 110 110" className="relative h-[94px] w-[94px] drop-shadow-[0_6px_14px_rgba(0,0,0,0.75)]" aria-hidden="true">
        <defs>
          <linearGradient id="prevFreeGold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="50%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#92400e" />
          </linearGradient>
        </defs>
        <circle cx="55" cy="56" r="46" fill="#2b0f54" stroke="url(#prevFreeGold)" strokeWidth="5.5" />
        {[
          { d: 'M55 56 L55 12 A44 44 0 0 1 86 25 Z', c: '#6d28d9' },
          { d: 'M55 56 L86 25 A44 44 0 0 1 99 56 Z', c: '#9d174d' },
          { d: 'M55 56 L99 56 A44 44 0 0 1 86 87 Z', c: '#4c1d95' },
          { d: 'M55 56 L86 87 A44 44 0 0 1 55 100 Z', c: '#701a75' },
          { d: 'M55 56 L55 100 A44 44 0 0 1 24 87 Z', c: '#5b21b6' },
          { d: 'M55 56 L24 87 A44 44 0 0 1 11 56 Z', c: '#86198f' },
          { d: 'M55 56 L11 56 A44 44 0 0 1 24 25 Z', c: '#3b0764' },
          { d: 'M55 56 L24 25 A44 44 0 0 1 55 12 Z', c: '#a21caf' },
        ].map((s, idx) => (
          <path key={idx} d={s.d} fill={s.c} stroke="#fde68a" strokeWidth="1.2" />
        ))}
        <circle cx="55" cy="56" r="14.5" fill="#5b21b6" stroke="#fef08a" strokeWidth="2.4" />
        <text x="55" y="59" textAnchor="middle" fill="#fef08a" fontSize="7.5" fontWeight="900" fontFamily="sans-serif">
          SPIN
        </text>
        <path d="M55 17 L45 2 Q55 0 65 2 Z" fill="url(#prevFreeGold)" stroke="#fffbeb" strokeWidth="1.2" />
      </svg>
      <span className="absolute bottom-1.5 right-2 rounded-full border border-fuchsia-300/60 bg-black/65 px-2 py-0.5 text-[9.5px] font-black text-fuchsia-100">
        فرة واحدة · مجاني
      </span>
    </div>
  );
}

/** Illustrated preview artwork for the 12 Royal Mystery Boxes card (matches screenshot!) */
function MysteryBoxesPreviewArt() {
  return (
    <div className="relative flex h-[108px] w-full flex-col items-center justify-center overflow-hidden rounded-xl border border-[#d4a23c]/45 bg-[linear-gradient(180deg,#441b7c_0%,#250b4d_65%,#160530_100%)] px-3 py-2">
      <div className="absolute top-1 left-1/2 h-14 w-36 -translate-x-1/2 rounded-full bg-amber-400/20 blur-xl" />
      {/* Mini Golden Crown + Title Ribbon */}
      <div className="relative z-10 mb-1 flex flex-col items-center">
        <svg viewBox="0 0 36 22" className="-mb-1 h-4 w-7" aria-hidden="true">
          <path
            d="M4 18 L2 6 L11 12 L18 3 L25 12 L34 6 L32 18 Z"
            fill="#f5b836"
            stroke="#fef9c3"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
        <span className="rounded-full border border-amber-300/80 bg-[#5b1da6] px-3 py-[1px] text-[9px] font-black text-[#fef08a] shadow">
          صناديق الهدايا
        </span>
      </div>
      {/* Mini 4×2 glowing chests showcase */}
      <div className="relative z-10 grid grid-cols-4 gap-1.5">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
          const isOpen = n === 3;
          return (
            <svg key={n} viewBox="0 0 42 36" className="h-[27px] w-[32px] overflow-visible" aria-hidden="true">
              {isOpen && <circle cx="21" cy="14" r="16" fill="rgba(254,240,138,0.55)" />}
              <path
                d={isOpen ? 'M6 14 Q21 0 36 14 L34 10 Q21 2 8 10 Z' : 'M6 17 Q8 6 21 6 Q34 6 36 17 Z'}
                fill="#7e22ce"
                stroke="#f4c754"
                strokeWidth="2.2"
              />
              <rect
                x="6"
                y="17"
                width="30"
                height="16"
                rx="2"
                fill="#4c1d95"
                stroke="#f4c754"
                strokeWidth="2.2"
              />
              <rect x="15" y="19" width="12" height="11" rx="2" fill="#230a45" stroke="#fde047" strokeWidth="1.4" />
              <text x="21" y="25.5" textAnchor="middle" dominantBaseline="middle" fill="#fef08a" fontSize="8" fontWeight="900">
                {n}
              </text>
            </svg>
          );
        })}
      </div>
      <span className="absolute bottom-1.5 left-2 rounded-full border border-amber-300/60 bg-black/65 px-2 py-0.5 text-[9.5px] font-black text-amber-200">
        12 صندوق · هدية واحدة
      </span>
    </div>
  );
}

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
  onGiftUser,
}: RoomEventModalProps) {
  const [selectedView, setSelectedView] = useState<EventPickerView>('picker');
  const [wheelAmount, setWheelAmount] = useState<number>(250);
  const [wheelAmountText, setWheelAmountText] = useState<string>('250');
  const [freeEntryInput, setFreeEntryInput] = useState<string>('');
  const [freeEntries, setFreeEntries] = useState<FreeEntryDraft[]>([]);
  const [boxCount, setBoxCount] = useState<number>(12);
  const [selectedGiftId, setSelectedGiftId] = useState<string>('');
  const [preselectedRecipientUid, setPreselectedRecipientUid] = useState<string>('');
  const [pkSelectedUids, setPkSelectedUids] = useState<string[]>([]);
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

  // Always return to the event cards gallery when reopening the modal with no active event
  useEffect(() => {
    if (!isOpen) {
      setSelectedView('picker');
      setPkSelectedUids([]);
      setErrorMsg('');
    }
  }, [isOpen]);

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
      setErrorMsg('الحد الأدنى لرسوم الدخول 10 ذهب.');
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

  const handleTogglePkCandidate = (uid: string) => {
    setErrorMsg('');
    setPkSelectedUids((prev) => {
      if (prev.includes(uid)) return prev.filter((id) => id !== uid);
      if (prev.length >= 2) return [prev[1], uid];
      return [...prev, uid];
    });
  };

  const handleStartPkBattle = async () => {
    if (pkSelectedUids.length !== 2) {
      setErrorMsg('يرجى اختيار عضوين اثنين لبدء جولة المنافسة.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    const res = await onCreateEvent({
      type: 'pk',
      competitorAUid: pkSelectedUids[0],
      competitorBUid: pkSelectedUids[1],
    });
    setBusy(false);
    if (!res.ok && res.error) setErrorMsg(res.error);
  };

  const headerTitle = activeEvent
    ? activeEvent.type === 'wheel'
      ? activeEvent.wheelMode === 'free_draw'
        ? 'الروليت الحر'
        : 'روليت الإقصاء (4)'
      : activeEvent.type === 'pk'
        ? 'منافسة الهدايا (PK)'
        : 'صناديق الهدايا'
    : selectedView === 'elim4'
      ? 'إعدادات روليت الإقصاء (4)'
      : selectedView === 'free'
        ? 'إعدادات الروليت الحر'
        : selectedView === 'boxes'
          ? 'إعدادات صناديق الهدايا'
          : selectedView === 'pk'
            ? 'إعداد منافسة الهدايا (دقيقتان)'
            : 'فعاليات الغرفة';

  const headerSubtitle = activeEvent
    ? 'فعالية نشطة الآن داخل الغرفة'
    : selectedView === 'picker'
      ? 'اضغط على صورة الفعالية لضبط إعداداتها وإطلاقها للمستخدمين'
      : 'اضبط الإعدادات ثم افتح الفعالية مباشرة داخل الغرفة';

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
          <div className="flex min-w-0 items-center gap-2.5">
            {!activeEvent && canManageEvents && selectedView !== 'picker' ? (
              <button
                type="button"
                data-testid="event-back-to-picker-btn"
                aria-label="رجوع إلى صور الفعاليات"
                onClick={() => {
                  setErrorMsg('');
                  setSelectedView('picker');
                }}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-amber-300/40 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25"
              >
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
            ) : (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-amber-300/40 bg-gradient-to-br from-fuchsia-600/35 to-amber-500/25 text-amber-300">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0">
              <h2 className="truncate font-display text-base font-black text-white">{headerTitle}</h2>
              <p className="truncate text-[10.5px] text-purple-200/80">{headerSubtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-slate-200 hover:bg-white/20"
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
            activeEvent.type === 'wheel' ? (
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
            ) : activeEvent.type === 'pk' ? (
              <div className="py-1" data-testid="room-pk-event-view">
                <RoyalPkBattleBar
                  event={activeEvent}
                  canManage={canManageEvents}
                  variant="modal"
                  onGiftCompetitor={(uid) => {
                    onClose();
                    onGiftUser?.(uid);
                  }}
                  onClear={onClearEvent}
                />
              </div>
            ) : (
              <div className="py-1" data-testid="room-boxes-event-view">
                <RoyalBoxesStage
                  event={activeEvent}
                  currentUserUid={currentUser.uid}
                  canManage={canManageEvents}
                  roomAudience={roomAudience}
                  variant="modal"
                  onOpenBox={onOpenBox}
                  onAwardGift={onAwardBoxGift}
                  onClear={onClearEvent}
                />
              </div>
            )
          ) : !canManageEvents ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-[#170931]/90 p-6 text-center">
              <Shield className="h-8 w-8 text-amber-300/80" aria-hidden="true" />
              <p className="font-display text-sm font-black text-white">لا توجد فعالية حالياً</p>
              <p className="max-w-[260px] text-xs leading-relaxed text-purple-200/80">
                إنشاء وتنظيم وتنظيف فعاليات الغرفة (الروليت وصناديق الهدايا) متاح فقط لمالك الغرفة والمشرفين المعينين.
              </p>
            </div>
          ) : selectedView === 'picker' ? (
            /* Step 1: Visual Event Cards Gallery (tap image card to open its settings!) */
            <div className="space-y-2.5" data-testid="event-cards-gallery">
              {/* Featured Top Card: 2-Member Gift PK Battle (2 Minutes) */}
              <button
                type="button"
                data-testid="event-card-pk"
                onClick={() => {
                  setErrorMsg('');
                  setSelectedView('pk');
                }}
                className="group w-full overflow-hidden rounded-2xl border border-rose-300/45 bg-[linear-gradient(135deg,#5e1232_0%,#250b46_55%,#3b1152_100%)] p-3 text-right shadow-[0_8px_22px_rgba(0,0,0,0.45)] transition-all hover:border-amber-200 hover:brightness-110 active:scale-[0.985]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber-300/55 bg-amber-400/20 text-amber-200 shadow-inner">
                      <Swords className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-black text-amber-100">
                        منافسة الهدايا (PK · دقيقتان)
                      </p>
                      <p className="truncate text-[10.5px] font-semibold text-rose-100/85">
                        اختر عضوين — أكثر من يجمع نقاط من الهدايا يفوز
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full border border-amber-300/60 bg-amber-400/20 px-3 py-1 text-[10.5px] font-black text-amber-100">
                    إعداد
                  </span>
                </div>
              </button>

              {/* Featured Card: Mystery Gift Boxes (12) */}
              <button
                type="button"
                data-testid="event-card-boxes"
                onClick={() => {
                  setErrorMsg('');
                  setSelectedView('boxes');
                }}
                className="group w-full overflow-hidden rounded-2xl border border-amber-300/45 bg-[linear-gradient(155deg,#2c1256_0%,#190836_100%)] p-2 text-right shadow-[0_8px_22px_rgba(0,0,0,0.45)] transition-all hover:border-amber-200 hover:brightness-110 active:scale-[0.985]"
              >
                <MysteryBoxesPreviewArt />
                <div className="mt-2 flex items-center justify-between gap-2 px-1 pb-0.5">
                  <div className="min-w-0">
                    <p className="truncate font-display text-sm font-black text-amber-100">
                      صناديق الهدايا
                    </p>
                    <p className="truncate text-[10.5px] font-semibold text-purple-200/85">
                      اخفِ هدية واحدة داخل 12 صندوقاً وافتحها حتى تظهر
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full border border-amber-300/60 bg-amber-400/20 px-3 py-1 text-[10.5px] font-black text-amber-100">
                    إعداد
                  </span>
                </div>
              </button>

              {/* Bottom 2-Column Roulette Cards */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="event-card-wheel-elim4"
                  onClick={() => {
                    setErrorMsg('');
                    setSelectedView('elim4');
                  }}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-amber-300/40 bg-[linear-gradient(155deg,#291052_0%,#170731_100%)] p-1.5 text-right shadow-[0_6px_18px_rgba(0,0,0,0.4)] transition-all hover:border-amber-200 hover:brightness-110 active:scale-[0.98]"
                >
                  <RouletteElimPreviewArt />
                  <div className="mt-1.5 px-1 pb-0.5">
                    <p className="truncate font-display text-xs font-black text-amber-100">
                      روليت الإقصاء (4)
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[9.5px] leading-snug text-purple-200/85">
                      دخول مدفوع ×4 · 85% للفائز · 5% لمدير الروم
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="event-card-wheel-free"
                  onClick={() => {
                    setErrorMsg('');
                    setSelectedView('free');
                  }}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-fuchsia-300/40 bg-[linear-gradient(155deg,#2d1157_0%,#190734_100%)] p-1.5 text-right shadow-[0_6px_18px_rgba(0,0,0,0.4)] transition-all hover:border-fuchsia-200 hover:brightness-110 active:scale-[0.98]"
                >
                  <RouletteFreePreviewArt />
                  <div className="mt-1.5 px-1 pb-0.5">
                    <p className="truncate font-display text-xs font-black text-fuchsia-100">
                      الروليت الحر
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[9.5px] leading-snug text-purple-200/85">
                      عدد مفتوح · فرة واحدة بدون جائزة
                    </p>
                  </div>
                </button>
              </div>
            </div>
          ) : selectedView === 'elim4' ? (
            /* Step 2A: Settings for 4-player Paid Elimination Roulette */
            <div className="space-y-3 rounded-2xl border border-amber-300/25 bg-[#170931]/90 p-3.5">
              <RouletteElimPreviewArt />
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
                    <span>فتح الروليت للمستخدمين في الغرفة</span>
                  </>
                )}
              </button>
            </div>
          ) : selectedView === 'free' ? (
            /* Step 2B: Settings for Unlimited Free Single-Spin Roulette */
            <div className="space-y-3 rounded-2xl border border-purple-300/25 bg-[#170931]/90 p-3.5">
              <RouletteFreePreviewArt />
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
                    <Users className="h-4 w-4" aria-hidden="true" />
                    <span>فتح الروليت الحر للمستخدمين ({freeEntries.length})</span>
                  </>
                )}
              </button>
            </div>
          ) : selectedView === 'boxes' ? (
            /* Step 2C: Settings for Mystery Gift Boxes (up to 16) */
            <div className="space-y-3 rounded-2xl border border-amber-300/25 bg-[#170931]/90 p-3.5">
              <MysteryBoxesPreviewArt />
              <p className="text-xs leading-relaxed text-purple-100/90">
                اختر أي هدية لإخفائها داخل الصناديق. عند ظهور الصندوق الفائز تُرسل الهدية يدوياً من صاحب الفعالية أو أي عضو في الغرفة.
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
                <p className="text-[11px] font-bold text-amber-200">
                  اختر أي هدية ({enabledGifts.length})
                </p>
                <div className="grid max-h-[188px] grid-cols-3 gap-1.5 overflow-y-auto pr-0.5">
                  {enabledGifts.map((g) => {
                    const active = selectedGift?.id === g.id;
                    const mediaUrl = sanitizeDisplayMediaUrl(g.imageUrl);
                    const isGems = g.currency === 'gems';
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
                        <span
                          className={`font-mono-num text-[9.5px] font-extrabold ${
                            isGems ? 'text-sky-300' : 'text-amber-300'
                          }`}
                        >
                          {g.price.toLocaleString()} {isGems ? 'جوهرة' : 'ذهب'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {roomAudience.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[10.5px] font-bold text-purple-200/85">
                    مستلم مقترح (اختياري — تُرسل الهدية يدوياً بعد الكشف)
                  </p>
                  <select
                    value={preselectedRecipientUid}
                    onChange={(e) => setPreselectedRecipientUid(e.target.value)}
                    className="min-h-[36px] w-full rounded-xl border border-white/15 bg-[#0e0620] px-2.5 text-xs text-white focus:border-amber-300/60 focus:outline-none"
                  >
                    <option value="">تحديد الفائز بعد فتح الصندوق الفائز</option>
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
                disabled={busy || !selectedGift}
                data-testid="start-boxes-event-btn"
                onClick={() => void handleStartBoxes()}
                className="luxe-gold-btn flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-black disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Gift className="h-4 w-4" aria-hidden="true" />
                    <span>بدء صناديق الهدايا ({boxCount})</span>
                  </>
                )}
              </button>
            </div>
          ) : selectedView === 'pk' ? (
            <div className="space-y-3 rounded-2xl border border-rose-300/25 bg-[#170931]/90 p-3.5" data-testid="pk-setup-view">
              <p className="text-xs leading-relaxed text-purple-100/90">
                اختر عضوين اثنين من الغرفة لبدء جولة مدتها دقيقتان. تُحسب النقاط تلقائياً من قيمة الهدايا المرسلة لكل متنافس، والأكثر نقاطاً عند انتهاء الوقت يفوز.
              </p>

              {/* Selected Pair Preview */}
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-300/25 bg-[#0e0620] p-3">
                {[0, 1].map((slotIdx) => {
                  const chosen = roomAudience.find((m) => m.uid === pkSelectedUids[slotIdx]);
                  return (
                    <div key={slotIdx} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
                      {chosen ? (
                        <>
                          <Avatar
                            src={chosen.avatarUrl}
                            name={chosen.displayName}
                            size="sm"
                            avatarFrameId={chosen.avatarFrame}
                          />
                          <span className="max-w-[100px] truncate text-[11px] font-bold text-white">
                            {chosen.displayName}
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-dashed border-amber-300/40 text-xs font-bold text-amber-200/70">
                            {slotIdx + 1}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {slotIdx === 0 ? 'المتنافس الأول' : 'المتنافس الثاني'}
                          </span>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Room Members Selector */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-amber-200">
                  اختر عضوين من الحاضرين ({pkSelectedUids.length}/2)
                </p>
                {roomAudience.length < 2 ? (
                  <p className="rounded-xl border border-white/10 bg-black/25 p-3 text-center text-[11px] text-slate-300">
                    يجب تواجد عضوين على الأقل داخل الغرفة لبدء المنافسة.
                  </p>
                ) : (
                  <div className="max-h-48 space-y-1.5 overflow-y-auto pl-0.5">
                    {roomAudience.map((member) => {
                      const slotIndex = pkSelectedUids.indexOf(member.uid);
                      const isPicked = slotIndex >= 0;
                      return (
                        <button
                          key={member.uid}
                          type="button"
                          onClick={() => handleTogglePkCandidate(member.uid)}
                          className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-right transition-colors ${
                            isPicked
                              ? 'border-amber-300 bg-amber-400/20 text-white'
                              : 'border-white/10 bg-white/[0.04] text-slate-200 hover:border-white/25'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <Avatar
                              src={member.avatarUrl}
                              name={member.displayName}
                              size="xs"
                              avatarFrameId={member.avatarFrame}
                            />
                            <span className="truncate text-xs font-bold">{member.displayName}</span>
                          </div>
                          {isPicked ? (
                            <span className="inline-flex h-5 items-center gap-1 rounded-full bg-amber-400 px-2 text-[10px] font-black text-[#1d1202]">
                              <Check className="h-3 w-3" aria-hidden="true" />
                              #{slotIndex + 1}
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-400">اختيار</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={busy || pkSelectedUids.length !== 2}
                data-testid="start-pk-event-btn"
                onClick={() => void handleStartPkBattle()}
                className="luxe-gold-btn flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-black disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Swords className="h-4 w-4" aria-hidden="true" />
                    <span>ابدأ الجولة (دقيقتان)</span>
                  </>
                )}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
