import { useEffect, useState } from 'react';
import { Crown, Gem, History, Loader2, Trophy, X } from 'lucide-react';
import type { GameLeagueSnapshot, RoomGameType, UserProfile } from '../types';
import { formatLeagueCountdownAr } from '../utils/roomLeagueTime';
import { Avatar } from './Avatar';
import { GameEmblemSvg } from './GameEmblemSvg';

interface GameLeagueModalProps {
  isOpen: boolean;
  initialGameType: RoomGameType;
  leagues: Partial<Record<RoomGameType, GameLeagueSnapshot>> | null;
  loading?: boolean;
  currentUser: UserProfile;
  onClose: () => void;
  onOpenQuests?: () => void;
}

const GAME_TABS: ReadonlyArray<{ type: RoomGameType; label: string; iconUrl: string }> = [
  { type: 'uno', label: 'أونو', iconUrl: '/assets/games-hub/royal/uno.webp' },
  { type: 'domino', label: 'الدومينو', iconUrl: '/assets/games-hub/royal/domino.webp' },
  { type: 'snakes_ladders', label: 'الحية والدرج', iconUrl: '/assets/games-hub/royal/snakes_ladders.webp' },
  { type: 'chess', label: 'الشطرنج', iconUrl: '/assets/games-hub/royal/chess.webp' },
  { type: 'shadow_threads', label: 'خيوط الظل', iconUrl: '/assets/aistudio/1798537081562_b137482d.jpg' },
];

export function GameLeagueModal({
  isOpen,
  initialGameType,
  leagues,
  loading = false,
  currentUser,
  onClose,
  onOpenQuests,
}: GameLeagueModalProps) {
  const [activeGameType, setActiveGameType] = useState<RoomGameType>(initialGameType);
  const [activeTab, setActiveTab] = useState<'standings' | 'history'>('standings');

  useEffect(() => {
    if (isOpen) {
      setActiveGameType(initialGameType);
      setActiveTab('standings');
    }
  }, [isOpen, initialGameType]);

  const effectiveGameType = activeGameType;
  const snapshot = leagues?.[effectiveGameType] ?? null;
  const countdown = formatLeagueCountdownAr(snapshot?.config.roundEndsAt);

  if (!isOpen) return null;

  const prizes = snapshot?.config.prizesGems ?? [0, 0, 0];
  const standings = snapshot?.standings ?? [];
  const history = snapshot?.history ?? [];
  const myEntry = snapshot?.myEntry ?? null;
  const activeTabMeta = GAME_TABS.find((t) => t.type === effectiveGameType) ?? GAME_TABS[0];

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end justify-center bg-black/78 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={snapshot?.config.title ?? `دوري ${activeTabMeta.label}`}
      data-testid="game-league-modal"
      dir="rtl"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-[28px] border-2 border-[#d4af37]/65 bg-gradient-to-b from-[#3b185f] via-[#210b3e] to-[#0f0420] shadow-[0_24px_60px_rgba(0,0,0,0.85)] sm:rounded-[28px]"
      >
        {/* Header */}
        <div className="shrink-0 border-b border-[#d4af37]/25 px-4 pt-4 pb-3">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#f5d576]/55 bg-[#190831] p-1 shadow-inner">
                {effectiveGameType === 'shadow_threads' ? (
                  <GameEmblemSvg type="shadow_threads" className="h-9 w-9" />
                ) : (
                  <img
                    src={activeTabMeta.iconUrl}
                    alt={activeTabMeta.label}
                    draggable={false}
                    className="h-9 w-9 object-contain"
                  />
                )}
              </div>
              <div className="min-w-0">
                <h2
                  data-testid="game-league-modal-title"
                  className="truncate font-display text-base font-black text-[#fae292]"
                >
                  {snapshot?.config.title ?? `دوري ${activeTabMeta.label}`}
                </h2>
                <p className="mt-0.5 text-[11px] font-bold text-purple-100/80">
                  الجولة{' '}
                  <span className="font-mono-num text-amber-200">
                    {snapshot?.config.roundNumber ?? 1}
                  </span>
                  {countdown ? ` • ينتهي خلال ${countdown}` : ' • يتجدد كل جمعة 12:00 ص'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* 5-Game League Switcher */}
          <div className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {GAME_TABS.map((gt) => {
              const active = gt.type === effectiveGameType;
              return (
                <button
                  key={gt.type}
                  type="button"
                  data-testid={`league-modal-tab-${gt.type}`}
                  onClick={() => setActiveGameType(gt.type)}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-black transition-all ${
                    active
                      ? 'border-[#fff1b8]/80 bg-[linear-gradient(180deg,#fae291_0%,#dca937_100%)] text-[#2a1202] shadow'
                      : 'border-white/12 bg-[#16072b]/80 text-purple-100/85 hover:border-[#d4af37]/45'
                  }`}
                >
                  {gt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {/* Top-3 Gem Prizes Banner */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { rank: 2 as const, label: 'المركز 2', prize: prizes[1], style: 'border-slate-300/40 bg-slate-300/10 text-slate-100' },
              { rank: 1 as const, label: 'المركز 1', prize: prizes[0], style: 'border-[#f5d576]/75 bg-amber-400/18 text-[#fae292] shadow-[0_6px_18px_rgba(212,175,55,0.22)]' },
              { rank: 3 as const, label: 'المركز 3', prize: prizes[2], style: 'border-orange-400/45 bg-orange-500/12 text-orange-100' },
            ].map((p) => {
              const holder = standings.find((s) => s.rank === p.rank);
              return (
                <div
                  key={p.rank}
                  className={`flex flex-col items-center justify-between gap-1 rounded-2xl border p-2 text-center ${p.style}`}
                >
                  <div className="flex items-center gap-1 text-[10px] font-black">
                    {p.rank === 1 && <Crown className="h-3.5 w-3.5 text-[#f7d469]" aria-hidden="true" />}
                    <span>{p.label}</span>
                  </div>
                  <p className="truncate w-full text-[11px] font-extrabold text-white">
                    {holder ? holder.displayName : 'شاغر'}
                  </p>
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-black/35 px-2 py-0.5 font-mono-num text-[10px] font-black text-teal-200 tabular-nums">
                    <Gem className="h-2.5 w-2.5 text-teal-300" aria-hidden="true" />
                    {Number(p.prize || 0).toLocaleString('en-US')}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Points Legend */}
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#120624]/75 px-3 py-1.5 text-[10.5px] font-bold text-purple-100/85">
            <span>الفوز: <strong className="font-mono-num text-emerald-300">+30</strong> نقطة</span>
            <span className="text-white/25">•</span>
            <span>التعادل: <strong className="font-mono-num text-amber-200">+10</strong></span>
            <span className="text-white/25">•</span>
            <span>المشاركة: <strong className="font-mono-num text-sky-200">+5</strong></span>
          </div>

          {/* Standings vs History Sub-tabs */}
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-[#120624]/80 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('standings')}
              className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg text-xs font-black transition-all ${
                activeTab === 'standings'
                  ? 'bg-[#4f2180] text-[#fae292] shadow'
                  : 'text-purple-100/70 hover:text-white'
              }`}
            >
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>الترتيب ({standings.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg text-xs font-black transition-all ${
                activeTab === 'history'
                  ? 'bg-[#4f2180] text-[#fae292] shadow'
                  : 'text-purple-100/70 hover:text-white'
              }`}
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              <span>السجل ({history.length})</span>
            </button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-8 text-amber-200">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : activeTab === 'standings' ? (
            standings.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#d4af37]/35 bg-[#120624]/70 px-4 py-7 text-center">
                <Trophy className="mx-auto mb-2 h-7 w-7 text-[#d4af37]/65" aria-hidden="true" />
                <p className="text-xs font-extrabold text-[#fae292]">
                  لا توجد نتائج في هذه الجولة بعد
                </p>
                <p className="mt-1 text-[11px] text-purple-100/75">
                  العب مباراة أونلاين أو داخل غرفة في {activeTabMeta.label} لتتصدر الدوري وتربح الجواهر!
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {standings.map((entry) => {
                  const isMe = entry.uid === currentUser.uid;
                  return (
                    <div
                      key={entry.uid}
                      data-testid={`game-league-row-${entry.rank}`}
                      className={`flex items-center justify-between gap-2.5 rounded-2xl border p-2.5 ${
                        isMe
                          ? 'border-[#f5d576]/75 bg-[#d4af37]/16'
                          : 'border-white/10 bg-[#120624]/82'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`font-mono-num flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-black ${
                            entry.rank === 1
                              ? 'bg-amber-400 text-[#2a1202]'
                              : entry.rank === 2
                                ? 'bg-slate-200 text-slate-900'
                                : entry.rank === 3
                                  ? 'bg-amber-700 text-amber-50'
                                  : 'bg-white/10 text-purple-100'
                          }`}
                        >
                          {entry.rank}
                        </span>
                        <Avatar
                          src={entry.avatarUrl}
                          name={entry.displayName}
                          size="sm"
                          avatarFrameId={entry.avatarFrame}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-extrabold text-white">
                            {entry.displayName}
                            {isMe ? ' (أنت)' : ''}
                          </p>
                          <p className="text-[10.5px] font-bold text-purple-100/75">
                            ف: <span className="font-mono-num text-emerald-300">{entry.wins}</span> · خ:{' '}
                            <span className="font-mono-num text-rose-300">{entry.losses}</span>
                            {entry.draws > 0 ? (
                              <>
                                {' '}· ت: <span className="font-mono-num text-amber-200">{entry.draws}</span>
                              </>
                            ) : null}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono-num shrink-0 rounded-full border border-[#d4af37]/40 bg-black/35 px-2.5 py-1 text-[11px] font-black text-[#fae292] tabular-nums">
                        {entry.points.toLocaleString('en-US')} ن
                      </span>
                    </div>
                  );
                })}
              </div>
            )
          ) : history.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#120624]/70 px-4 py-6 text-center text-xs font-bold text-purple-100/75">
              لا توجد جولات سابقة مسجلة لهذا الدوري بعد.
            </div>
          ) : (
            <div className="space-y-2">
              {history.map((h) => (
                <div
                  key={h.id}
                  className="rounded-2xl border border-white/12 bg-[#120624]/82 p-3 text-[11px]"
                >
                  <div className="flex items-center justify-between gap-2 font-black text-[#fae292]">
                    <span>الجولة {h.roundNumber}</span>
                    <span className="font-mono-num text-[10px] text-purple-200/75">
                      {new Date(h.distributedAt).toLocaleDateString('ar-EG')}
                    </span>
                  </div>
                  <div className="mt-2 space-y-1">
                    {h.winners.map((w) => (
                      <div key={`${h.id}-${w.rank}`} className="flex items-center justify-between gap-2 text-slate-100">
                        <span className="truncate">
                          #{w.rank} {w.displayName} ({w.points.toLocaleString('en-US')} نقطة)
                        </span>
                        <span className="font-mono-num shrink-0 font-bold text-teal-300">
                          +{w.prizeGems.toLocaleString('en-US')} جوهرة
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* My standing footer */}
          {myEntry ? (
            <div className="rounded-2xl border border-[#f5d576]/45 bg-[#d4af37]/12 px-3 py-2 text-center text-[11px] font-extrabold text-[#fae292]">
              ترتيبك الحالي في {activeTabMeta.label}:{' '}
              <span className="font-mono-num">#{myEntry.rank}</span> •{' '}
              <span className="font-mono-num">{myEntry.points.toLocaleString('en-US')}</span> نقطة
            </div>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-[#120624]/70 px-3 py-2 text-center text-[11px] font-bold text-purple-100/75">
              لم تدخل ترتيب {activeTabMeta.label} بعد — العب مباراة حقيقية لبدء جمع النقاط.
            </div>
          )}

          {onOpenQuests && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenQuests();
              }}
              className="luxe-gold-btn inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-2xl text-xs font-black"
            >
              <Trophy className="h-4 w-4" aria-hidden="true" />
              <span>المهام والإنجازات</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
