import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Coins,
  Crown,
  Film,
  Gift,
  Send,
  Sparkles,
  Star,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type { GiftItem, GiftPreferences, RoomSeat, UserProfile } from '../types';
import { resolveGiftConfig } from '../data/giftRegistry';
import { GIFT_CATALOG } from '../data/seedData';
import {
  GIFT_SECTIONS,
  GIFTS_PER_HORIZONTAL_PAGE,
  type GiftSectionKey,
  filterGiftsBySection,
  paginateGiftsHorizontal,
  resolveGiftSectionByValue,
} from '../utils/giftCatalogUtils';
import { Avatar } from './Avatar';
import { GiftSvg } from './GiftArtwork';

interface GiftDrawerModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserUid: string;
  currentUserCoins: number;
  currentUserHasUnlimitedCoins?: boolean;
  speakers: RoomSeat[];
  listeners?: UserProfile[];
  giftCatalog?: GiftItem[];
  initialRecipientUid?: string;
  giftPreferences: GiftPreferences;
  onToggleSfxMute: () => void;
  onSendGift: (
    gift: GiftItem,
    recipientUid: string,
    recipientName: string,
    quantity: number,
    recipientAvatar?: string
  ) =>
    | Promise<{ ok: boolean; error?: string; deductedAmount?: number; remainingCoins?: number }>
    | { ok: boolean; error?: string; deductedAmount?: number; remainingCoins?: number };
  onPreviewGift?: (
    gift: GiftItem,
    recipientUid: string,
    recipientName: string,
    quantity: number,
    recipientAvatar?: string
  ) => void;
}

const QUANTITIES = [1, 5, 10, 66];

const SECTION_ICON: Record<GiftSectionKey, typeof Gift> = {
  classic: Gift,
  featured: Star,
  royal: Crown,
};

export function GiftDrawerModal({
  isOpen,
  onClose,
  currentUserUid,
  currentUserCoins,
  currentUserHasUnlimitedCoins = false,
  speakers,
  listeners = [],
  giftCatalog,
  initialRecipientUid,
  giftPreferences,
  onToggleSfxMute,
  onSendGift,
  onPreviewGift,
}: GiftDrawerModalProps) {
  const catalog = useMemo(
    () =>
      (giftCatalog && giftCatalog.length > 0 ? giftCatalog : GIFT_CATALOG).filter(
        (g) => g.enabled !== false
      ),
    [giftCatalog]
  );

  const occupiedSpeakers = useMemo(
    () => speakers.filter((s) => Boolean(s.occupiedByUid) && s.occupiedByUid !== currentUserUid),
    [speakers, currentUserUid]
  );

  // Strictly only users currently present inside the room (seated or listening) can receive a gift
  const recipients = useMemo(() => {
    const map = new Map<string, { uid: string; name: string; avatarUrl: string }>();
    for (const s of occupiedSpeakers) {
      map.set(s.occupiedByUid, {
        uid: s.occupiedByUid,
        name: s.displayName,
        avatarUrl: s.avatarUrl,
      });
    }
    for (const l of listeners) {
      if (l.uid && l.uid !== currentUserUid && !map.has(l.uid)) {
        map.set(l.uid, {
          uid: l.uid,
          name: l.displayName,
          avatarUrl: l.avatarUrl,
        });
      }
    }
    return Array.from(map.values());
  }, [occupiedSpeakers, listeners, currentUserUid]);

  const [selectedRecipientUid, setSelectedRecipientUid] = useState(
    initialRecipientUid && recipients.some((r) => r.uid === initialRecipientUid)
      ? initialRecipientUid
      : recipients[0]?.uid ?? ''
  );
  const [selectedSection, setSelectedSection] = useState<GiftSectionKey>('classic');
  const [activePage, setActivePage] = useState(0);
  const [selectedGift, setSelectedGift] = useState<GiftItem>(
    catalog.find((g) => resolveGiftSectionByValue(g.price) === 'classic') ?? catalog[0]
  );
  const [quantity, setQuantity] = useState(1);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [comboBurstCount, setComboBurstCount] = useState(0);
  const [sending, setSending] = useState(false);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    if (isOpen) {
      if (initialRecipientUid && recipients.some((r) => r.uid === initialRecipientUid)) {
        setSelectedRecipientUid(initialRecipientUid);
      } else if (
        selectedRecipientUid !== 'all_speakers' &&
        !recipients.some((r) => r.uid === selectedRecipientUid)
      ) {
        setSelectedRecipientUid(recipients[0]?.uid ?? '');
      } else if (selectedRecipientUid === 'all_speakers' && occupiedSpeakers.length === 0) {
        setSelectedRecipientUid(recipients[0]?.uid ?? '');
      }
    } else {
      setComboBurstCount(0);
      setErrorMsg('');
      setSuccessMsg('');
      setSending(false);
    }
  }, [isOpen, initialRecipientUid, recipients, occupiedSpeakers.length, selectedRecipientUid]);

  const sectionGifts = useMemo(
    () => filterGiftsBySection(catalog, selectedSection),
    [catalog, selectedSection]
  );

  const giftPages = useMemo(
    () => paginateGiftsHorizontal(sectionGifts, GIFTS_PER_HORIZONTAL_PAGE),
    [sectionGifts]
  );

  useEffect(() => {
    setSelectedGift((prev) => {
      const fresh = catalog.find((g) => g.id === prev.id);
      if (fresh) {
        return fresh;
      }
      return sectionGifts[0] ?? catalog[0] ?? prev;
    });
  }, [catalog, sectionGifts]);

  useEffect(() => {
    setActivePage(0);
    pageRefs.current = [];
    if (trackRef.current) {
      trackRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
    if (sectionGifts.length > 0 && resolveGiftSectionByValue(selectedGift.price) !== selectedSection) {
      setSelectedGift(sectionGifts[0]);
    }
  }, [selectedSection, sectionGifts]);

  const scrollToPage = (pageIdx: number) => {
    const clamped = Math.max(0, Math.min(giftPages.length - 1, pageIdx));
    setActivePage(clamped);
    const target = pageRefs.current[clamped];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
    }
  };

  const handleTrackScroll = () => {
    const track = trackRef.current;
    if (!track || giftPages.length <= 1) return;
    const trackRect = track.getBoundingClientRect();
    let bestIdx = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < giftPages.length; i++) {
      const pageEl = pageRefs.current[i];
      if (!pageEl) continue;
      const dist = Math.abs(pageEl.getBoundingClientRect().left - trackRect.left);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    if (bestIdx !== activePage) {
      setActivePage(bestIdx);
    }
  };

  if (!isOpen) return null;

  const isAllSpeakers = selectedRecipientUid === 'all_speakers' && occupiedSpeakers.length > 0;
  const activeRecipient = isAllSpeakers
    ? {
        uid: 'all_speakers',
        name: `جميع المتحدثين (${occupiedSpeakers.length})`,
        avatarUrl: '',
      }
    : recipients.find((r) => r.uid === selectedRecipientUid) ?? recipients[0] ?? null;

  const multiplierCount = isAllSpeakers ? occupiedSpeakers.length : 1;
  const totalCost = selectedGift.price * quantity * multiplierCount;
  const canAfford = currentUserHasUnlimitedCoins || currentUserCoins >= totalCost;
  const remainingAfterSend = currentUserHasUnlimitedCoins
    ? null
    : Math.max(0, currentUserCoins - totalCost);
  const resolvedConfig = resolveGiftConfig(selectedGift, quantity);

  const handleConfirm = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    if (!activeRecipient) {
      setErrorMsg('لا يوجد شخص متواجد داخل الغرفة حالياً لاستلام الهدية.');
      return;
    }
    if (!canAfford) {
      setErrorMsg(
        `رصيدك غير كافٍ. المطلوب ${totalCost.toLocaleString('en-US')} عملة والمتاح ${Math.max(0, currentUserCoins).toLocaleString('en-US')} عملة.`
      );
      return;
    }
    if (sending) return;
    setSending(true);
    try {
      const res = await onSendGift(
        selectedGift,
        activeRecipient.uid,
        activeRecipient.name,
        quantity,
        activeRecipient.avatarUrl
      );
      if (!res.ok) {
        setErrorMsg(res.error || 'تعذر إرسال الهدية.');
        return;
      }
      const remValue =
        typeof res.remainingCoins === 'number'
          ? res.remainingCoins
          : Math.max(0, currentUserCoins - totalCost);
      const deductedValue =
        typeof res.deductedAmount === 'number' ? res.deductedAmount : totalCost;
      setSuccessMsg(
        currentUserHasUnlimitedCoins
          ? `تم إرسال ${selectedGift.name} ×${quantity} · رصيد المالك: ∞ بلا حدود`
          : `تم خصم ${deductedValue.toLocaleString('en-US')} عملة · المتبقي: ${remValue.toLocaleString('en-US')} عملة`
      );
      if (resolvedConfig.displayMode === 'combo_banner' && !isAllSpeakers) {
        setComboBurstCount((c) => c + quantity);
        return;
      }
      setComboBurstCount(0);
      onClose();
    } finally {
      setSending(false);
    }
  };

  const handlePreview = () => {
    if (!onPreviewGift) return;
    const previewTarget = activeRecipient
      ? {
          uid: isAllSpeakers ? occupiedSpeakers[0].occupiedByUid : activeRecipient.uid,
          name: isAllSpeakers ? 'جميع المتحدثين' : activeRecipient.name,
          avatarUrl: activeRecipient.avatarUrl,
        }
      : {
          uid: currentUserUid,
          name: 'معاينة العرض',
          avatarUrl: '',
        };
    onClose();
    onPreviewGift(
      selectedGift,
      previewTarget.uid,
      previewTarget.name,
      quantity,
      previewTarget.avatarUrl
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="صندوق الهدايا"
      data-testid="gift-drawer-backdrop"
      className="fixed inset-0 m-auto z-50 flex h-full w-full max-w-[430px] items-end justify-center bg-transparent md:h-[min(860px,calc(100dvh-2rem))] md:overflow-hidden md:rounded-[2.25rem]"
      onClick={onClose}
    >
      <div
        data-testid="gift-drawer-sheet"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full rounded-t-[28px] border-t border-purple-400/35 bg-gradient-to-b from-[#1A0D36]/96 via-[#100822]/98 to-[#090413] px-3 pt-3 pb-3.5 shadow-[0_-18px_46px_rgba(88,28,135,0.42)] backdrop-blur-xl"
      >
        {selectedGift.videoUrl && (
          <video
            key={selectedGift.videoUrl}
            src={selectedGift.videoUrl}
            preload="auto"
            muted
            playsInline
            aria-hidden="true"
            className="hidden"
          />
        )}
        {/* Curved Top Collapse Notch */}
        <button
          type="button"
          onClick={onClose}
          aria-label="طي نافذة الهدايا"
          className="absolute -top-3.5 left-1/2 flex h-6 w-14 -translate-x-1/2 items-center justify-center rounded-t-full border border-b-0 border-purple-400/35 bg-[#1B0E38] text-slate-200 hover:text-amber-300"
        >
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Row 1: 3 Minimal Gift Category Tabs + Coin Balance Capsule */}
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] pb-1.5">
          <div role="tablist" aria-label="تصنيفات الهدايا" className="flex items-center gap-3.5">
            {GIFT_SECTIONS.map((sec) => {
              const active = selectedSection === sec.id;
              const Icon = SECTION_ICON[sec.id];
              return (
                <button
                  key={sec.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`gift-section-tab-${sec.id}`}
                  onClick={() => setSelectedSection(sec.id)}
                  className={`relative inline-flex min-h-[34px] items-center gap-1.5 pb-1 text-xs font-bold transition-colors whitespace-nowrap ${
                    active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${active ? 'text-amber-400' : 'text-slate-400'}`}
                    aria-hidden="true"
                  />
                  <span>{sec.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[7px] h-[2px] rounded-full bg-gradient-to-l from-amber-300 via-amber-400 to-amber-500 shadow-[0_0_8px_rgba(251,191,36,0.75)]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="inline-flex h-8 items-center gap-1.5 rounded-full border border-purple-300/20 bg-[#1B1035]/90 px-2.5 text-[11px] font-bold text-white shrink-0">
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[#120A22]">
              <Coins className="h-2.5 w-2.5" aria-hidden="true" />
            </span>
            <span className="font-mono-num tabular-nums" data-testid="gift-drawer-balance">
              {currentUserHasUnlimitedCoins ? '∞ بلا حدود' : currentUserCoins.toLocaleString('en-US')}
            </span>
          </div>
        </div>

        {/* Row 2: Whisper-Quiet Present Recipient Strip & Quantity Selector */}
        <div className="mt-2 flex items-center justify-between gap-2">
          {recipients.length === 0 ? (
            <p
              data-testid="gift-no-present-recipients"
              className="text-[11px] text-amber-200/80 truncate"
            >
              لا يوجد مشاركون متواجدون داخل الغرفة حالياً
            </p>
          ) : (
            <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pl-2 [mask-image:linear-gradient(to_right,transparent_0%,black_12%,black_100%)]">
              {recipients.map((rec) => {
                const active = !isAllSpeakers && activeRecipient?.uid === rec.uid;
                return (
                  <button
                    key={rec.uid}
                    type="button"
                    onClick={() => {
                      setSelectedRecipientUid(rec.uid);
                      setComboBurstCount(0);
                    }}
                    className={`inline-flex h-6 items-center gap-1 rounded-full px-1.5 text-[10px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border border-amber-400/70 bg-amber-400/15 text-amber-200 font-bold'
                        : 'border border-white/8 bg-white/[0.04] text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <Avatar src={rec.avatarUrl} name={rec.name} size="xs" />
                    <span className="max-w-[64px] truncate">{rec.name}</span>
                  </button>
                );
              })}
              {occupiedSpeakers.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRecipientUid('all_speakers');
                    setComboBurstCount(0);
                  }}
                  data-testid="gift-recipient-all"
                  className={`inline-flex h-6 items-center gap-1 rounded-full px-2 text-[10px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                    isAllSpeakers
                      ? 'border border-amber-400/70 bg-amber-400/15 text-amber-200'
                      : 'border border-white/8 bg-white/[0.04] text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <Users className="h-2.5 w-2.5" aria-hidden="true" />
                  <span>الكل</span>
                </button>
              )}
            </div>
          )}

          <div className="flex items-center gap-1 shrink-0">
            {QUANTITIES.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setQuantity(q)}
                className={`h-6 rounded-full px-1.5 font-mono-num text-[10px] font-bold transition-colors ${
                  quantity === q
                    ? 'bg-amber-400 text-[#120A22]'
                    : 'text-slate-400 hover:bg-white/10 hover:text-slate-200'
                }`}
              >
                ×{q}
              </button>
            ))}
            <button
              type="button"
              onClick={onToggleSfxMute}
              aria-label={giftPreferences.sfxMuted ? 'تفعيل صوت الهدايا' : 'كتم صوت الهدايا'}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-300 hover:bg-white/10"
            >
              {giftPreferences.sfxMuted ? (
                <VolumeX className="h-3 w-3 text-rose-400" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3 w-3 text-amber-300" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Row 3: 4x2 Horizontal Paged Gift Grid (2 rows of 4 large clear gifts) */}
        <div
          ref={trackRef}
          onScroll={handleTrackScroll}
          data-testid="gift-horizontal-track"
          className="mt-2.5 flex w-full snap-x snap-mandatory overflow-x-auto scroll-smooth"
        >
          {giftPages.length === 0 ? (
            <div className="flex h-[200px] w-full shrink-0 items-center justify-center text-xs text-slate-400">
              لا توجد هدايا مفعّلة في هذا التصنيف حالياً
            </div>
          ) : (
            giftPages.map((pageGifts, pageIdx) => (
              <div
                key={`${selectedSection}_page_${pageIdx}`}
                ref={(el) => {
                  pageRefs.current[pageIdx] = el;
                }}
                data-testid={`gift-tray-page-${pageIdx}`}
                className="grid w-full shrink-0 snap-center grid-cols-4 content-start gap-2"
              >
                {pageGifts.map((gift) => {
                  const active = selectedGift.id === gift.id;
                  return (
                    <button
                      key={gift.id}
                      type="button"
                      data-testid={`gift-card-${gift.id}`}
                      onClick={() => {
                        setSelectedGift(gift);
                        setErrorMsg('');
                        setComboBurstCount(0);
                      }}
                      className={`group relative flex h-[112px] flex-col items-center justify-between overflow-hidden rounded-2xl border text-center transition-all ${
                        gift.imageUrl ? 'p-0 pb-1.5' : 'px-1 py-1.5'
                      } ${
                        active
                          ? 'border-amber-400/90 bg-gradient-to-b from-amber-500/22 via-violet-500/18 to-[#160D2E] shadow-[0_0_16px_rgba(245,158,11,0.34)]'
                          : 'border-purple-300/15 bg-white/[0.04] hover:border-purple-300/35 hover:bg-white/[0.08]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-2 h-12 w-12 rounded-full blur-md opacity-35 transition-opacity group-hover:opacity-60"
                        style={{ backgroundColor: gift.accentHex }}
                      />
                      {gift.videoUrl && (
                        <span
                          title="تتضمن فيديو احتفالي"
                          className="absolute top-1.5 left-1.5 z-20 flex h-4 w-4 items-center justify-center rounded-full bg-black/55 text-amber-300 backdrop-blur-sm"
                        >
                          <Film className="h-2.5 w-2.5" aria-hidden="true" />
                        </span>
                      )}
                      {gift.imageUrl ? (
                        <div className="relative z-10 h-[72px] w-full shrink-0 overflow-hidden bg-black/25">
                          <GiftSvg
                            giftId={gift.id}
                            imageUrl={gift.imageUrl}
                            alt={gift.name}
                            fillMode="cover"
                            className="h-full w-full transition-transform duration-200 group-hover:scale-105"
                          />
                        </div>
                      ) : (
                        <GiftSvg
                          giftId={gift.id}
                          imageUrl={gift.imageUrl}
                          alt={gift.name}
                          className="relative z-10 h-[64px] w-[64px] shrink-0 drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)] transition-transform duration-150 group-hover:scale-110"
                        />
                      )}
                      <div className={`relative z-10 flex w-full flex-col items-center ${gift.imageUrl ? 'px-1.5 pt-0.5' : ''}`}>
                        <span className="w-full truncate text-[10.5px] font-bold leading-tight text-slate-100">
                          {gift.name}
                        </span>
                        <span className="mt-0.5 inline-flex items-center gap-0.5 font-mono-num text-[10px] font-extrabold leading-none text-amber-300 tabular-nums">
                          <Coins className="h-2.5 w-2.5 text-amber-400" aria-hidden="true" />
                          {gift.price.toLocaleString('en-US')}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Quiet Minimal Page Indicator Dots */}
        {giftPages.length > 1 && (
          <div className="mt-1.5 flex items-center justify-center gap-2">
            <button
              type="button"
              data-testid="gift-page-prev"
              onClick={() => scrollToPage(activePage - 1)}
              disabled={activePage === 0}
              aria-label="الصفحة السابقة من الهدايا"
              className="inline-flex h-5 w-5 items-center justify-center rounded-full text-slate-300 hover:bg-white/10 disabled:opacity-30"
            >
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-1.5" role="tablist" aria-label="صفحات الهدايا">
              {giftPages.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  data-testid={`gift-page-dot-${idx}`}
                  aria-label={`صفحة الهدايا ${idx + 1}`}
                  aria-selected={activePage === idx}
                  onClick={() => scrollToPage(idx)}
                  className={`h-1.5 rounded-full transition-all ${
                    activePage === idx ? 'w-4 bg-amber-400' : 'w-1.5 bg-white/25 hover:bg-white/45'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              data-testid="gift-page-next"
              onClick={() => scrollToPage(activePage + 1)}
              disabled={activePage >= giftPages.length - 1}
              aria-label="الصفحة التالية من الهدايا"
              className="inline-flex h-5 w-5 items-center justify-center rounded-full text-slate-300 hover:bg-white/10 disabled:opacity-30"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <span className="sr-only" data-testid="gift-page-indicator">
              صفحة {activePage + 1} من {Math.max(1, giftPages.length)}
            </span>
          </div>
        )}

        {comboBurstCount > 0 && resolvedConfig.displayMode === 'combo_banner' && (
          <div className="mt-1.5 flex items-center justify-between gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-[10.5px] text-emerald-200">
            <span className="inline-flex items-center gap-1 font-semibold">
              <Zap className="h-3 w-3 text-amber-300" aria-hidden="true" />
              <span>تم الإرسال (×{comboBurstCount})</span>
            </span>
            <button
              type="button"
              onClick={onClose}
              className="font-bold text-white underline hover:text-amber-300"
            >
              متابعة
            </button>
          </div>
        )}

        {errorMsg && (
          <p className="mt-1.5 text-center text-[11px] font-medium text-rose-300">{errorMsg}</p>
        )}

        {successMsg && !errorMsg && (
          <p
            data-testid="gift-drawer-remaining-msg"
            className="mt-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 text-center text-[10.5px] font-bold text-emerald-200"
          >
            {successMsg}
          </p>
        )}

        {/* Live post-deduction balance preview & equal 3-way split note */}
        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-amber-300/15 bg-[#150a2c]/85 px-2.5 py-1.5 text-[10px]">
          <span className="truncate text-slate-300">
            تقسيم متساوٍ ÷3: المستلم · صاحب الغرفة · الإدارة
          </span>
          <span
            data-testid="gift-remaining-preview"
            className={`shrink-0 font-mono-num font-extrabold ${
              canAfford ? 'text-amber-200' : 'text-rose-300'
            }`}
          >
            {currentUserHasUnlimitedCoins
              ? 'المتبقي: ∞ بلا حدود'
              : canAfford
                ? `المتبقي بعد الإرسال: ${(remainingAfterSend ?? 0).toLocaleString('en-US')}`
                : 'الرصيد غير كافٍ'}
          </span>
        </div>

        {/* Row 4: Sleek 3-Button Footer */}
        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الهدايا"
            data-testid="gift-drawer-close-btn"
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-purple-300/20 bg-[#1B1035]/90 px-4 text-xs font-semibold text-slate-200 hover:bg-white/10 whitespace-nowrap shrink-0"
          >
            <X className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
            <span>إغلاق</span>
          </button>

          <button
            type="button"
            disabled={sending || !activeRecipient || !canAfford}
            data-testid="send-gift-confirm-btn"
            title="تقسيم متساوٍ على 3: المستلم، صاحب الغرفة (عند تواجده)، ومدير التطبيق"
            onClick={() => void handleConfirm()}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-l from-amber-500 via-amber-400 to-yellow-300 px-4 text-xs font-extrabold text-[#120A22] shadow-[0_6px_22px_rgba(245,158,11,0.42)] hover:brightness-105 active:scale-[0.98] transition-all whitespace-nowrap disabled:opacity-45"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{sending ? 'جاري الإرسال...' : 'إرسال الهدية'}</span>
            <span className="font-mono-num text-[11px] opacity-85">
              ({totalCost.toLocaleString('en-US')})
            </span>
          </button>

          {onPreviewGift && (
            <button
              type="button"
              onClick={handlePreview}
              data-testid="gift-drawer-preview-btn"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-purple-300/20 bg-[#1B1035]/90 px-4 text-xs font-semibold text-slate-200 hover:bg-white/10 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              <span>معاينة</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
