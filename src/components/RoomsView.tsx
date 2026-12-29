import { useState } from 'react';
import {
  ChevronLeft,
  Crown,
  Flame,
  Gamepad2,
  Gem,
  Gift,
  Globe,
  Headphones,
  Lock,
  Mic,
  Music,
  Plus,
  Radio,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { RoomCategory, RoomLanguage, RoomLeagueSnapshot, RoomPrivacy, VoiceRoom } from '../types';
import { sanitizeDisplayMediaUrl } from '../utils/giftMediaLayout';
import { formatLeagueCountdownAr } from '../utils/roomLeagueTime';

interface RoomsViewProps {
  currentUserUid: string;
  rooms: VoiceRoom[];
  allRooms: VoiceRoom[];
  categories: Exclude<RoomCategory, 'الكل'>[];
  selectedCategory: RoomCategory;
  onSelectCategory: (cat: RoomCategory) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  privacyFilter: 'all' | RoomPrivacy;
  onPrivacyFilterChange: (p: 'all' | RoomPrivacy) => void;
  languageFilter: 'all' | RoomLanguage;
  onLanguageFilterChange: (l: 'all' | RoomLanguage) => void;
  favoriteRoomIds: string[];
  onToggleFavoriteRoom: (roomId: string) => void;
  onEnterRoom: (roomId: string) => void;
  onReopenRoom: (roomId: string) => Promise<void>;
  onOpenCreateRoom: () => void;
  canCreateRoom: boolean;
  activeRoomId: string | null;
  roomLeague?: RoomLeagueSnapshot | null;
}

type ShowcaseSection = 'all' | 'featured' | 'live' | 'active' | 'new' | 'games' | 'music';

const SECTIONS: { id: ShowcaseSection; label: string; Icon: typeof Sparkles }[] = [
  { id: 'all', label: 'الكل', Icon: Radio },
  { id: 'featured', label: 'مميزة', Icon: Crown },
  { id: 'live', label: 'مباشرة', Icon: Sparkles },
  { id: 'active', label: 'نشطة', Icon: Flame },
  { id: 'new', label: 'جديدة', Icon: Plus },
  { id: 'games', label: 'الألعاب', Icon: Gamepad2 },
  { id: 'music', label: 'الموسيقى', Icon: Music },
];

export function RoomsView({
  currentUserUid,
  rooms,
  allRooms,
  categories,
  selectedCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  privacyFilter,
  onPrivacyFilterChange,
  languageFilter,
  onLanguageFilterChange,
  onEnterRoom,
  onReopenRoom,
  onOpenCreateRoom,
  canCreateRoom,
  activeRoomId,
  roomLeague,
}: RoomsViewProps) {
  const [section, setSection] = useState<ShowcaseSection>('all');
  const [showFilters, setShowFilters] = useState(false);
  const [showLeagueModal, setShowLeagueModal] = useState(false);

  const myOwnedRooms = allRooms.filter((r) => r.hostId === currentUserUid);
  const myOwnedIds = new Set(myOwnedRooms.map((r) => r.id));

  const hasActiveFilters =
    section !== 'all' ||
    selectedCategory !== 'الكل' ||
    privacyFilter !== 'all' ||
    languageFilter !== 'all';

  const sectionRooms = (() => {
    const base = rooms.filter((r) => !myOwnedIds.has(r.id));
    switch (section) {
      case 'featured':
        return base.filter((r) => r.isFeatured);
      case 'live':
        return base.filter((r) => r.isLiveBroadcast);
      case 'active':
        return [...base].sort((a, b) => b.listenerCount - a.listenerCount);
      case 'new':
        return [...base].sort((a, b) => b.createdAt - a.createdAt);
      case 'games':
        return base.filter((r) => r.category === 'ألعاب' || r.category === 'ألعاب وسوالف');
      case 'music':
        return base.filter((r) => r.category === 'موسيقى وطرب');
      default:
        return base;
    }
  })();

  return (
    <div className="space-y-4">
      {/* Top Search Bar + Collapsible Filter Trigger */}
      <section aria-label="البحث والفلترة" className="space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <label htmlFor="rooms-search-input" className="sr-only">
              ابحث عن غرفة صوتية أو مضيف أو رقم غرفة
            </label>
            <Search
              className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-300/75"
              aria-hidden="true"
            />
            <input
              id="rooms-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="ابحث باسم الغرفة أو الرقم..."
              className="min-h-[44px] w-full rounded-2xl border border-violet-400/25 bg-[#120B26] pr-10 pl-3 text-xs text-white placeholder:text-slate-400 focus:border-amber-400/60 focus:outline-none"
            />
          </div>

          <button
            type="button"
            data-testid="toggle-rooms-filter-btn"
            aria-expanded={showFilters}
            onClick={() => setShowFilters((v) => !v)}
            className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-2xl border px-3.5 text-xs font-bold transition-colors ${
              showFilters || hasActiveFilters
                ? 'border-amber-400/65 bg-amber-500/18 text-amber-200'
                : 'border-violet-400/25 bg-[#120B26] text-slate-200 hover:border-amber-300/45'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <span>فلترة</span>
            {hasActiveFilters && (
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
              />
            )}
          </button>

          {canCreateRoom && (
            <button
              type="button"
              data-testid="open-create-room-btn"
              onClick={onOpenCreateRoom}
              aria-label="إنشاء روم"
              title="إنشاء روم"
              className="luxe-gold-btn inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-2xl px-3.5 text-xs font-extrabold shadow-[0_6px_16px_rgba(234,179,62,0.35)] transition-transform active:scale-95"
            >
              <Plus className="h-4 w-4 stroke-[2.8]" aria-hidden="true" />
              <span>إنشاء روم</span>
            </button>
          )}
        </div>

        {/* Collapsible Filter Panel (Shown only when user taps فلترة) */}
        {showFilters && (
          <div
            data-testid="rooms-filter-panel"
            className="studio-panel space-y-3 rounded-2xl border-amber-300/20 p-3.5"
          >
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-amber-200/90">أقسام الغرف</p>
              <div className="flex flex-wrap items-center gap-1.5">
                {SECTIONS.map(({ id, label, Icon }) => {
                  const active = section === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSection(id)}
                      className={`inline-flex min-h-[34px] items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-bold transition-all whitespace-nowrap ${
                        active
                          ? 'luxe-violet-btn text-white'
                          : 'border border-white/10 bg-[#140D2A] text-slate-300 hover:text-white'
                      }`}
                    >
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-amber-200/90">التصنيف</p>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['الكل', ...categories] as RoomCategory[]).map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => onSelectCategory(cat)}
                      className={`min-h-[34px] rounded-xl px-2.5 py-1 text-[11px] font-bold transition-all whitespace-nowrap ${
                        active
                          ? 'luxe-gold-btn'
                          : 'border border-white/10 bg-[#140D2A] text-slate-300 hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-[11px]">
              <div className="inline-flex items-center gap-1 rounded-xl border border-violet-300/15 bg-[#120B26] p-1">
                <Lock className="h-3 w-3 text-amber-300 mr-1" aria-hidden="true" />
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'public', label: 'عامة' },
                    { id: 'private', label: 'خاصة' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onPrivacyFilterChange(opt.id)}
                    className={`rounded-lg px-2 py-1 font-semibold transition-colors ${
                      privacyFilter === opt.id
                        ? 'bg-violet-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center gap-1 rounded-xl border border-violet-300/15 bg-[#120B26] p-1">
                <Globe className="h-3 w-3 text-violet-300 mr-1" aria-hidden="true" />
                {(
                  [
                    { id: 'all', label: 'كل اللغات' },
                    { id: 'ar', label: 'عربي' },
                    { id: 'en', label: 'EN' },
                    { id: 'mixed', label: 'مختلط' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onLanguageFilterChange(opt.id)}
                    className={`rounded-lg px-2 py-1 font-semibold transition-colors ${
                      languageFilter === opt.id
                        ? 'bg-amber-400 text-[#090612]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Room League: Top 3 Gifted Rooms Podium (tap card to view Top 20) */}
      {roomLeague && roomLeague.standings.length > 0 && (
        <section
          aria-label="دوري الغرف"
          data-testid="room-league-card"
          onClick={() => setShowLeagueModal(true)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setShowLeagueModal(true);
            }
          }}
          className="studio-panel relative cursor-pointer overflow-hidden rounded-3xl border border-amber-300/35 p-3.5 text-right transition-colors hover:border-amber-300/60"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_10%,rgba(251,191,36,0.18),transparent_55%),radial-gradient(circle_at_10%_90%,rgba(45,212,191,0.16),transparent_55%)]"
          />
          <div className="relative flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-300/45 bg-amber-500/20 text-amber-300">
                <Trophy className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate font-display text-sm font-extrabold text-white">
                  {roomLeague.config.title}
                </h2>
                <p className="text-[10px] text-amber-200/85">
                  الجولة{' '}
                  <span className="font-mono-num font-bold">{roomLeague.config.roundNumber}</span>
                  {' · ينتهي الجمعة 12:00 ص'}
                  {formatLeagueCountdownAr(roomLeague.config.roundEndsAt)
                    ? ` (${formatLeagueCountdownAr(roomLeague.config.roundEndsAt)})`
                    : ''}
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-teal-300/40 bg-teal-500/15 px-2 py-0.5 text-[10px] font-bold text-teal-200">
              <Gem className="h-3 w-3 text-teal-300" aria-hidden="true" />
              <span>أفضل 20</span>
              <ChevronLeft className="h-3 w-3" aria-hidden="true" />
            </span>
          </div>

          <div className="relative grid grid-cols-3 gap-2">
            {[
              roomLeague.standings.find((s) => s.rank === 2),
              roomLeague.standings.find((s) => s.rank === 1),
              roomLeague.standings.find((s) => s.rank === 3),
            ]
              .filter((e): e is NonNullable<typeof e> => Boolean(e))
              .map((entry) => {
                const isFirst = entry.rank === 1;
                const isSecond = entry.rank === 2;
                const borderClass = isFirst
                  ? 'border-amber-300/75 bg-gradient-to-b from-amber-500/20 via-[#1b1033] to-[#120922] shadow-[0_0_20px_rgba(251,191,36,0.2)]'
                  : isSecond
                    ? 'border-slate-300/45 bg-gradient-to-b from-slate-300/15 via-[#18102d] to-[#110820]'
                    : 'border-orange-400/45 bg-gradient-to-b from-orange-500/15 via-[#18102d] to-[#110820]';
                const badgeClass = isFirst
                  ? 'bg-amber-400 text-[#0b0614]'
                  : isSecond
                    ? 'bg-slate-200 text-[#0b0614]'
                    : 'bg-orange-400 text-[#0b0614]';
                const cover = sanitizeDisplayMediaUrl(entry.coverImage);
                return (
                  <button
                    key={entry.roomId}
                    type="button"
                    data-testid={`room-league-entry-${entry.rank}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onEnterRoom(entry.roomId);
                    }}
                    className={`flex flex-col items-center rounded-2xl border p-2 text-center transition-transform active:scale-[0.98] ${borderClass} ${
                      isFirst ? '-mt-1 pb-2.5' : 'mt-1.5'
                    }`}
                  >
                    <div className="relative mb-1.5">
                      <div
                        className={`overflow-hidden rounded-full border-2 ${
                          isFirst
                            ? 'h-12 w-12 border-amber-300'
                            : 'h-10 w-10 border-white/30'
                        } bg-[#0e071c]`}
                      >
                        {cover ? (
                          <img
                            src={cover}
                            alt={entry.roomTitle}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Radio className="h-4 w-4 text-amber-300/80" aria-hidden="true" />
                          </div>
                        )}
                      </div>
                      <span
                        className={`absolute -bottom-1 left-1/2 -translate-x-1/2 inline-flex min-w-[20px] items-center justify-center rounded-full px-1 text-[9.5px] font-black font-mono-num ${badgeClass}`}
                      >
                        #{entry.rank}
                      </span>
                    </div>

                    <p className="w-full truncate text-[10.5px] font-extrabold text-white leading-tight">
                      {entry.roomTitle}
                    </p>
                    <p className="mt-0.5 inline-flex items-center gap-0.5 font-mono-num text-[9.5px] font-bold text-amber-200/90">
                      <Gift className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                      {entry.points.toLocaleString('en-US')}
                    </p>
                    <span className="mt-1 inline-flex items-center gap-0.5 rounded-lg bg-teal-500/20 border border-teal-300/35 px-1.5 py-0.5 font-mono-num text-[9.5px] font-extrabold text-teal-200">
                      <Gem className="h-2.5 w-2.5 shrink-0 text-teal-300" aria-hidden="true" />
                      {entry.prizeGems.toLocaleString('en-US')}
                    </span>
                  </button>
                );
              })}
          </div>
        </section>
      )}

      {/* Top Standalone Full-Width Rectangle for User's Own Permanent Room */}
      {myOwnedRooms.length > 0 && (
        <section
          aria-label="غرفتي الخاصة"
          data-testid="my-saved-rooms-section"
          className="space-y-2"
        >
          {myOwnedRooms.map((myRoom) => {
            const isCurrent = activeRoomId === myRoom.id;
            return (
              <div
                key={myRoom.id}
                data-testid={`my-room-card-${myRoom.id}`}
                className="royal-room-sheen royal-room-card-featured group relative h-28 w-full overflow-hidden rounded-2xl border bg-[#140D2A]"
              >
                {sanitizeDisplayMediaUrl(myRoom.coverImage) ? (
                  <img
                    src={sanitizeDisplayMediaUrl(myRoom.coverImage) || ''}
                    alt={myRoom.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                ) : (
                  <div className="h-full w-full bg-gradient-to-l from-violet-900/50 via-[#150E2D] to-amber-600/25" />
                )}
                <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(8,5,18,0.88)_0%,rgba(10,7,24,0.68)_50%,rgba(8,5,18,0.92)_100%)]" />

                <div className="absolute inset-0 z-10 flex items-center justify-between gap-3 px-4">
                  <div className="min-w-0 space-y-1">
                    <span className="royal-badge-sheen royal-vip-pill inline-flex items-center gap-1 rounded-full border bg-[#140A28]/90 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
                      <Crown className="royal-crest-glow h-3 w-3 text-amber-300" aria-hidden="true" />
                      <span>غرفتي الخاصة</span>
                    </span>
                    <h2 className="truncate font-display text-sm font-extrabold text-white">
                      {myRoom.title}
                    </h2>
                    <div className="flex items-center gap-1.5 text-[11px] text-amber-200">
                      <Users className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                      <span className="font-mono-num font-bold">
                        {myRoom.listenerCount}
                      </span>
                      <span className="text-slate-300">مشاهد</span>
                    </div>
                  </div>

                  {myRoom.status === 'live' ? (
                    <button
                      type="button"
                      data-testid={`enter-my-room-${myRoom.id}`}
                      onClick={() => onEnterRoom(myRoom.id)}
                      className="luxe-gold-btn inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold"
                    >
                      <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isCurrent ? 'العودة لغرفتي' : 'دخول غرفتي'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid={`reopen-my-room-${myRoom.id}`}
                      onClick={() => void onReopenRoom(myRoom.id)}
                      className="luxe-violet-btn inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold text-white"
                    >
                      <span>إعادة فتح</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* 2-Column Grid of Other Rooms (Image + Name & Viewer Count Inside Only) */}
      <section aria-label="قائمة الغرف الصوتية">
        {sectionRooms.length === 0 ? (
          <div className="studio-panel flex flex-col items-center justify-center rounded-3xl px-5 py-12 text-center">
            <Mic className="h-9 w-9 text-amber-300/60" aria-hidden="true" />
            <h3 className="mt-3 font-display text-base font-semibold text-white">
              لا توجد غرف مطابقة لخيارات التصفية
            </h3>
            <p className="mt-1.5 text-xs text-slate-400">
              {canCreateRoom
                ? 'جرب إعادة ضبط الفلاتر أو أنشئ غرفتك الخاصة الآن.'
                : 'جرب إعادة ضبط الفلاتر لعرض جميع الغرف المتاحة.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSection('all');
                  onSelectCategory('الكل');
                  onPrivacyFilterChange('all');
                  onLanguageFilterChange('all');
                  onSearchChange('');
                }}
                className="min-h-[42px] rounded-xl border border-white/15 bg-[#1B1236] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
              >
                إعادة ضبط الفلاتر
              </button>
              {canCreateRoom && (
                <button
                  type="button"
                  onClick={onOpenCreateRoom}
                  className="luxe-gold-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>إنشاء غرفة جديدة</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div
            data-testid="rooms-two-column-grid"
            className="grid grid-cols-2 gap-3"
          >
            {sectionRooms.map((room) => {
              const isCurrent = activeRoomId === room.id;
              const isRoyalRoom = Boolean(room.isFeatured || isCurrent || (room.roomLevel ?? 1) >= 3);
              return (
                <button
                  key={room.id}
                  type="button"
                  data-testid={`room-card-${room.id}`}
                  onClick={() => onEnterRoom(room.id)}
                  className={`group relative aspect-[4/4.4] w-full overflow-hidden rounded-2xl border bg-[#140D2A] text-right transition-all duration-200 ${
                    isRoyalRoom
                      ? 'royal-room-sheen royal-room-card-featured'
                      : 'border-white/10 hover:border-amber-400/60 hover:shadow-[0_12px_28px_-14px_rgba(245,158,11,0.45)]'
                  }`}
                >
                  {sanitizeDisplayMediaUrl(room.coverImage) ? (
                    <img
                      src={sanitizeDisplayMediaUrl(room.coverImage) || ''}
                      alt={room.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-700/40 via-amber-500/20 to-[#120A26]">
                      <Radio className="h-8 w-8 text-amber-300 opacity-70" aria-hidden="true" />
                    </div>
                  )}

                  <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,6,18,0.08)_0%,rgba(8,6,18,0.35)_48%,rgba(6,4,14,0.92)_100%)]" />

                  {isRoyalRoom && (
                    <span
                      aria-label={isCurrent ? 'غرفتك الحالية' : 'غرفة ملكية مميزة'}
                      title={isCurrent ? 'غرفتك الحالية' : 'غرفة ملكية مميزة'}
                      className="royal-badge-sheen royal-vip-pill absolute top-2 left-2 z-10 inline-flex h-7 w-7 items-center justify-center rounded-full border bg-[#140728]/88 backdrop-blur-sm"
                    >
                      <Crown className="royal-crest-glow h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                    </span>
                  )}

                  <div className="absolute inset-x-2.5 bottom-2.5 z-10 space-y-1">
                    <div className="room-title-marquee-wrap w-full overflow-hidden">
                      <h3 className="sr-only">{room.title}</h3>
                      <div
                        aria-hidden="true"
                        className="room-title-marquee-track font-display text-xs font-extrabold leading-snug text-white drop-shadow"
                      >
                        <span className="whitespace-nowrap pl-6">{room.title}</span>
                        <span className="whitespace-nowrap pl-6">{room.title}</span>
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-bold text-amber-200 backdrop-blur-sm">
                      <Users className="h-3 w-3 text-amber-300" aria-hidden="true" />
                      <span className="font-mono-num">{room.listenerCount}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Top 20 Room League Modal */}
      {showLeagueModal && roomLeague && (
        <div
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="تصنيف دوري الغرف — أفضل 20 غرفة"
          data-testid="room-league-top20-modal"
          className="fixed inset-0 z-[100] flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center"
          onClick={() => setShowLeagueModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[84vh] w-full max-w-[440px] flex-col overflow-hidden rounded-3xl border border-amber-300/35 bg-[#150b29] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#1e0f3a] px-4 py-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/45 bg-amber-500/20 text-amber-300">
                  <Trophy className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-sm font-extrabold text-white">
                    {roomLeague.config.title} — أفضل 20 غرفة
                  </h2>
                  <p className="text-[10.5px] text-amber-200/80">
                    الجولة{' '}
                    <span className="font-mono-num font-bold">{roomLeague.config.roundNumber}</span>
                    {' · يتجدد تلقائياً كل جمعة 12:00 ص'}
                    {formatLeagueCountdownAr(roomLeague.config.roundEndsAt)
                      ? ` · متبقي ${formatLeagueCountdownAr(roomLeague.config.roundEndsAt)}`
                      : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="إغلاق"
                onClick={() => setShowLeagueModal(false)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-200 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {roomLeague.standings.slice(0, 20).map((entry) => {
                const isTop1 = entry.rank === 1;
                const isTop2 = entry.rank === 2;
                const isTop3 = entry.rank === 3;
                const cover = sanitizeDisplayMediaUrl(entry.coverImage);
                const rankBg = isTop1
                  ? 'bg-amber-400 text-[#0b0614]'
                  : isTop2
                    ? 'bg-slate-200 text-[#0b0614]'
                    : isTop3
                      ? 'bg-orange-400 text-[#0b0614]'
                      : 'border border-white/15 bg-[#0e071c] text-slate-200';
                const rowBorder = isTop1
                  ? 'border-amber-300/60 bg-amber-500/12'
                  : isTop2
                    ? 'border-slate-300/35 bg-slate-300/8'
                    : isTop3
                      ? 'border-orange-400/40 bg-orange-500/10'
                      : 'border-white/10 bg-[#120922]';
                return (
                  <button
                    key={entry.roomId}
                    type="button"
                    data-testid={`room-league-modal-row-${entry.rank}`}
                    onClick={() => {
                      setShowLeagueModal(false);
                      onEnterRoom(entry.roomId);
                    }}
                    className={`flex w-full items-center justify-between gap-2.5 rounded-2xl border p-2.5 text-right transition-colors hover:border-amber-300/55 ${rowBorder}`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-7 min-w-[28px] shrink-0 items-center justify-center rounded-lg px-1 font-mono-num text-[11px] font-black ${rankBg}`}
                      >
                        #{entry.rank}
                      </span>
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-[#0e071c]">
                        {cover ? (
                          <img
                            src={cover}
                            alt={entry.roomTitle}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Radio className="h-4 w-4 text-amber-300/75" aria-hidden="true" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-white">
                          {entry.roomTitle}
                        </p>
                        <p className="truncate text-[10px] text-slate-300">
                          {entry.hostName}
                          {entry.roomCode ? ` · ${entry.roomCode}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-left">
                      <p className="flex items-center justify-end gap-1 font-mono-num text-[11px] font-bold text-amber-200">
                        <Gift className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{entry.points.toLocaleString('en-US')}</span>
                      </p>
                      {entry.prizeGems > 0 && (
                        <p className="mt-0.5 inline-flex items-center gap-0.5 rounded-md border border-teal-300/35 bg-teal-500/20 px-1.5 py-0.5 font-mono-num text-[9.5px] font-extrabold text-teal-200">
                          <Gem className="h-2.5 w-2.5 text-teal-300" aria-hidden="true" />
                          <span>{entry.prizeGems.toLocaleString('en-US')}</span>
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
