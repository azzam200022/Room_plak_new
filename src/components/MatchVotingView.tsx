import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Gem,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { UserProfile, VotingMatchOutcome, VotingMatchWithMyVote } from '../types';
import { fetchMatchVotingApi, placeMatchVoteApi } from '../services/apiClient';
import { gameSoundFx } from '../three/soundFx';
import footballStadiumBg from '../assets/images/football_voting_stadium_bg_1798801783797.jpg';
import footballTrophyCrest from '../assets/images/match_voting_icon_1798364514178.jpg';

interface MatchVotingViewProps {
  currentUser: UserProfile;
  onClose: () => void;
  onUserUpdated?: (user: UserProfile) => void;
  refreshSignal?: number;
}

type FilterKey = 'all' | 'today' | 'upcoming' | 'mine' | 'finished';

const QUICK_STAKES = [50, 100, 250, 500] as const;

function formatKickoffAr(ts: number): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

function formatCountdown(kickoffAt: number, now: number): string {
  const diff = kickoffAt - now;
  if (diff <= 0) return 'أُغلق التصويت';
  const totalMins = Math.floor(diff / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `يغلق بعد ${days} ي و ${hours} س`;
  if (hours > 0) return `يغلق بعد ${hours} س و ${mins} د`;
  return `يغلق بعد ${Math.max(1, mins)} د`;
}

function isSameDay(a: number, b: number): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

const TeamCrest: React.FC<{ name: string; logo?: string }> = ({ name, logo }) => {
  const [failed, setFailed] = useState(false);
  const initials = useMemo(() => {
    const clean = name.trim();
    if (!clean) return 'FC';
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  }, [name]);

  if (logo && !failed) {
    return (
      <img
        src={logo}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-11 w-11 shrink-0 rounded-full bg-white/10 object-contain p-1 ring-1 ring-white/15"
      />
    );
  }
  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-500/35 to-purple-700/45 text-xs font-black text-amber-100 ring-1 ring-teal-300/30">
      {initials}
    </div>
  );
};

export const MatchVotingView: React.FC<MatchVotingViewProps> = ({
  currentUser,
  onClose,
  onUserUpdated,
  refreshSignal = 0,
}) => {
  const [matches, setMatches] = useState<VotingMatchWithMyVote[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [nowTs, setNowTs] = useState(() => Date.now());

  // Stake bottom sheet state
  const [sheetMatch, setSheetMatch] = useState<VotingMatchWithMyVote | null>(null);
  const [sheetChoice, setSheetChoice] = useState<VotingMatchOutcome>('home');
  const [stakeInput, setStakeInput] = useState<string>('100');
  const [submitting, setSubmitting] = useState(false);

  const loadMatches = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      try {
        const snap = await fetchMatchVotingApi(currentUser.uid);
        setMatches(snap.matches ?? []);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذر تحميل المباريات حالياً.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [currentUser.uid]
  );

  useEffect(() => {
    void loadMatches(false);
  }, [loadMatches]);

  useEffect(() => {
    if (refreshSignal > 0) void loadMatches(true);
  }, [refreshSignal, loadMatches]);

  useEffect(() => {
    const id = window.setInterval(() => setNowTs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const userGems = Math.max(0, Math.floor(Number(currentUser.gems) || 0));

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      if (filter === 'all') return true;
      if (filter === 'today') return isSameDay(m.kickoffAt, nowTs);
      if (filter === 'upcoming') return m.status === 'upcoming' && nowTs < m.kickoffAt;
      if (filter === 'mine') return Boolean(m.myVote);
      if (filter === 'finished') return m.status === 'finished' || m.status === 'cancelled';
      return true;
    });
  }, [matches, filter, nowTs]);

  const openVoteSheet = (match: VotingMatchWithMyVote, choice: VotingMatchOutcome) => {
    if (match.status !== 'upcoming' || nowTs >= match.kickoffAt) return;
    if (match.myVote && match.myVote.choice !== choice) {
      setToast('لقد صوّت مسبقاً على خيار آخر في هذه المباراة، يمكنك زيادة الجواهر على نفس اختيارك فقط.');
      return;
    }
    gameSoundFx.unlock();
    gameSoundFx.playUiTap();
    setSheetMatch(match);
    setSheetChoice(choice);
    setStakeInput('100');
  };

  const stakeValue = Math.max(0, Math.floor(Number(stakeInput) || 0));
  const projectedPayout = useMemo(() => {
    if (!sheetMatch || stakeValue < 10) return 0;
    const currentChoicePool =
      sheetChoice === 'home'
        ? sheetMatch.poolHomeGems
        : sheetChoice === 'draw'
          ? sheetMatch.poolDrawGems
          : sheetMatch.poolAwayGems;
    const nextTotal = sheetMatch.totalPoolGems + stakeValue;
    const nextChoice = currentChoicePool + stakeValue;
    const totalMyStake =
      (sheetMatch.myVote && sheetMatch.myVote.choice === sheetChoice
        ? sheetMatch.myVote.amountGems
        : 0) + stakeValue;
    if (nextChoice <= 0) return totalMyStake;
    const distributable = Math.max(0, nextTotal - Math.floor(nextTotal * 0.1));
    return Math.floor((totalMyStake / nextChoice) * distributable);
  }, [sheetMatch, sheetChoice, stakeValue]);

  const handleConfirmVote = async () => {
    if (!sheetMatch || submitting) return;
    if (stakeValue < 10) {
      setToast('الحد الأدنى للتصويت هو 10 جواهر.');
      return;
    }
    if (stakeValue > userGems) {
      setToast('رصيدك من الجواهر غير كافٍ لإتمام التصويت.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await placeMatchVoteApi(
        currentUser.uid,
        sheetMatch.id,
        sheetChoice,
        stakeValue
      );
      setMatches((prev) => prev.map((m) => (m.id === res.match.id ? res.match : m)));
      if (res.user && onUserUpdated) onUserUpdated(res.user);
      setSheetMatch(null);
      setToast(`تم تسجيل تصويتك بـ ${stakeValue.toLocaleString('en-US')} جوهرة بنجاح!`);
      gameSoundFx.playUiTap();
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'تعذر تسجيل التصويت.');
    } finally {
      setSubmitting(false);
    }
  };

  const filters: ReadonlyArray<{ key: FilterKey; label: string }> = [
    { key: 'all', label: 'الكل' },
    { key: 'today', label: 'اليوم' },
    { key: 'upcoming', label: 'القادمة' },
    { key: 'mine', label: 'تصويتاتي' },
    { key: 'finished', label: 'المنتهية' },
  ];

  const choiceText = (m: VotingMatchWithMyVote, c: VotingMatchOutcome) =>
    c === 'home' ? `فوز ${m.homeTeam}` : c === 'away' ? `فوز ${m.awayTeam}` : 'تعادل';

  return (
    <div
      dir="rtl"
      data-testid="match-voting-view"
      className="fixed inset-0 z-[72] flex flex-col bg-[#0c041b] text-white"
    >
      {/* Clean Football Broadcast RTL Header */}
      <header className="relative flex shrink-0 items-center justify-between gap-3 overflow-hidden border-b border-[#F0B53D]/35 bg-[#1B0B33] px-3 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <img
          src={footballStadiumBg}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-left opacity-55"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-l from-[#1B0B33]/95 via-[#1B0B33]/75 to-[#1B0B33]/35"
        />
        <div className="relative z-10 flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            aria-label="رجوع"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-[#1B0B33]/75 text-amber-100 backdrop-blur-sm active:scale-95"
          >
            <ArrowRight className="h-5 w-5" />
          </button>
          <img
            src={footballTrophyCrest}
            alt="تصويت كرة القدم"
            className="h-10 w-10 shrink-0 rounded-xl border border-[#F0B53D]/70 object-cover shadow"
          />
          <div className="min-w-0">
            <h1 className="truncate font-display text-base font-black text-[#ffe599]">
              تصويت فرق كرة القدم
            </h1>
            <p className="truncate text-[11px] font-bold text-emerald-300">
              مباريات حقيقية يومية
            </p>
          </div>
        </div>

        <div className="relative z-10 flex shrink-0 items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-[#48C6EF]/45 bg-[#0f2438]/85 px-2.5 py-1.5 font-mono-num text-xs font-black text-[#c7f2ff] tabular-nums backdrop-blur-sm">
            <Gem className="h-3.5 w-3.5 text-[#48C6EF]" />
            <span>{userGems.toLocaleString('en-US')}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadMatches(true)}
            disabled={refreshing}
            aria-label="تحديث"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-[#1B0B33]/75 text-amber-100 backdrop-blur-sm active:scale-95 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      {/* Filter Strip */}
      <div className="flex shrink-0 items-center gap-2 overflow-x-auto border-b border-white/10 bg-[#120627] px-3 py-2.5 no-scrollbar">
        {filters.map((f) => {
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`min-h-[38px] shrink-0 rounded-xl border px-3.5 text-xs font-black transition-all ${
                active
                  ? 'border-teal-300/70 bg-teal-400/20 text-teal-100'
                  : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Zero House Cut Info Line */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/5 bg-gradient-to-l from-teal-950/60 to-purple-950/40 px-4 py-2 text-[11px] text-teal-100/90">
        <span className="inline-flex items-center gap-1.5 font-bold">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-teal-300" />
          صوّت قبل صافرة البداية · الجوائز تتوزع على أصحاب التوقع الصحيح
        </span>
      </div>

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-[90] w-[92%] max-w-sm -translate-x-1/2 rounded-2xl border border-teal-300/50 bg-[#132c33]/95 px-4 py-3 text-center text-xs font-bold text-teal-100 shadow-2xl backdrop-blur"
        >
          {toast}
        </div>
      )}

      {/* Match List */}
      <main className="flex-1 overflow-y-auto px-3 py-3 pb-[max(2rem,env(safe-area-inset-bottom))]">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-20 text-purple-200/80">
            <Loader2 className="h-8 w-8 animate-spin text-teal-300" />
            <p className="text-xs font-bold">جاري تحميل المباريات الفعلية...</p>
          </div>
        ) : error ? (
          <div className="mx-auto mt-10 max-w-sm rounded-2xl border border-rose-400/35 bg-rose-500/10 p-5 text-center">
            <p className="text-xs font-bold text-rose-200">{error}</p>
            <button
              type="button"
              onClick={() => void loadMatches(false)}
              className="mt-3 min-h-[42px] rounded-xl bg-rose-500/25 px-4 text-xs font-black text-rose-100"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : filteredMatches.length === 0 ? (
          <div className="mx-auto mt-12 max-w-sm rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center">
            <Trophy className="mx-auto h-9 w-9 text-amber-300/70" />
            <p className="mt-2 text-sm font-black text-amber-100">لا توجد مباريات في هذا القسم حالياً</p>
            <p className="mt-1 text-[11px] text-slate-300/80">
              يتم تحديث المباريات الفعلية للأيام السبعة القادمة تلقائياً.
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-2xl space-y-3">
            {filteredMatches.map((m) => {
              const locked = m.status !== 'upcoming' || nowTs >= m.kickoffAt;
              const pool = Math.max(0, m.totalPoolGems);
              const distributablePool = Math.max(0, pool - Math.floor(pool * 0.1));
              const pct = (val: number) => (pool > 0 ? Math.round((val / pool) * 100) : 0);
              const mult = (val: number) =>
                distributablePool > 0 && val > 0 ? `×${(distributablePool / val).toFixed(2)}` : '—';

              const statusLabel =
                m.status === 'cancelled'
                  ? 'ملغاة · أُرجعت الجواهر'
                  : m.status === 'finished'
                    ? `انتهت · ${m.result ? choiceText(m, m.result) : '—'}`
                    : locked
                      ? 'مباشر / أُغلق التصويت'
                      : formatCountdown(m.kickoffAt, nowTs);

              return (
                <article
                  key={m.id}
                  data-testid={`voting-match-card-${m.id}`}
                  className="rounded-3xl border border-amber-300/25 bg-gradient-to-b from-[#210f41] to-[#130728] p-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
                >
                  {/* Top metadata line (zero-pill separators) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-extrabold text-amber-200/95">{m.leagueName}</span>
                    <span
                      className={`inline-flex items-center gap-1 font-bold tabular-nums ${
                        m.status === 'cancelled'
                          ? 'text-slate-300'
                          : m.status === 'finished'
                            ? 'text-emerald-300'
                            : locked
                              ? 'text-rose-300'
                              : 'text-teal-300'
                      }`}
                    >
                      {locked ? (
                        <Lock className="h-3 w-3" />
                      ) : (
                        <CalendarClock className="h-3 w-3" />
                      )}
                      <span>{statusLabel}</span>
                    </span>
                  </div>

                  {/* Teams Row */}
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center">
                      <TeamCrest name={m.homeTeam} logo={m.homeLogo} />
                      <span className="line-clamp-2 text-xs font-black text-white">
                        {m.homeTeam}
                      </span>
                    </div>

                    <div className="flex shrink-0 flex-col items-center gap-1 px-2 text-center">
                      {typeof m.scoreHome === 'number' && typeof m.scoreAway === 'number' && locked ? (
                        <span className="font-mono-num text-xl font-black tracking-wider text-amber-300 tabular-nums">
                          {m.scoreHome} - {m.scoreAway}
                        </span>
                      ) : (
                        <span className="font-display text-sm font-black text-amber-200/80">VS</span>
                      )}
                      <span className="font-mono-num text-[10px] font-bold text-slate-300/85 tabular-nums">
                        {formatKickoffAr(m.kickoffAt)}
                      </span>
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center">
                      <TeamCrest name={m.awayTeam} logo={m.awayLogo} />
                      <span className="line-clamp-2 text-xs font-black text-white">
                        {m.awayTeam}
                      </span>
                    </div>
                  </div>

                  {/* Pool Summary Bar */}
                  <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5 text-[11px] text-purple-100/85">
                    <span className="inline-flex items-center gap-1 font-bold tabular-nums">
                      <Gem className="h-3.5 w-3.5 text-teal-300" />
                      <span>مجموع الصندوق:</span>
                      <strong className="font-mono-num text-teal-200">
                        {pool.toLocaleString('en-US')}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono-num font-bold text-slate-300 tabular-nums">
                      <Users className="h-3.5 w-3.5 text-amber-300/80" />
                      <span>{m.votersCount} مصوّت</span>
                    </span>
                  </div>

                  {/* 3 Choice Buttons */}
                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    {(
                      [
                        { key: 'home' as const, label: 'فوز الأول', poolVal: m.poolHomeGems },
                        { key: 'draw' as const, label: 'تعادل', poolVal: m.poolDrawGems },
                        { key: 'away' as const, label: 'فوز الثاني', poolVal: m.poolAwayGems },
                      ] as const
                    ).map((opt) => {
                      const isMyChoice = m.myVote?.choice === opt.key;
                      const isWinner = m.status === 'finished' && m.result === opt.key;
                      const sharePct = pct(opt.poolVal);
                      const disabled = locked || (Boolean(m.myVote) && !isMyChoice);

                      return (
                        <button
                          key={opt.key}
                          type="button"
                          disabled={disabled}
                          data-testid={`vote-btn-${m.id}-${opt.key}`}
                          onClick={() => openVoteSheet(m, opt.key)}
                          className={`relative flex min-h-[60px] flex-col items-center justify-center overflow-hidden rounded-2xl border px-1.5 py-2 text-center transition-all active:scale-95 ${
                            isWinner
                              ? 'border-emerald-300 bg-emerald-500/25 text-emerald-100'
                              : isMyChoice
                                ? 'border-teal-300 bg-teal-500/25 text-teal-100'
                                : locked
                                  ? 'cursor-not-allowed border-white/10 bg-white/[0.03] text-slate-400'
                                  : 'border-amber-200/25 bg-white/[0.06] text-white hover:border-teal-300/60 hover:bg-teal-500/10'
                          } ${Boolean(m.myVote) && !isMyChoice && !locked ? 'opacity-45' : ''}`}
                        >
                          {/* Subtle pool percentage fill */}
                          <span
                            aria-hidden="true"
                            style={{ width: `${sharePct}%` }}
                            className={`pointer-events-none absolute inset-y-0 right-0 ${
                              isWinner
                                ? 'bg-emerald-400/20'
                                : isMyChoice
                                  ? 'bg-teal-400/20'
                                  : 'bg-amber-300/10'
                            }`}
                          />
                          <span className="relative text-[11px] font-black">{opt.label}</span>
                          <span className="relative mt-0.5 font-mono-num text-[10px] font-bold text-amber-200/90 tabular-nums">
                            {sharePct}% · {mult(opt.poolVal)}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* My vote status line */}
                  {m.myVote && (
                    <div
                      className={`mt-2.5 flex items-center justify-between rounded-xl border px-3 py-2 text-[11px] font-bold ${
                        m.myVote.status === 'won'
                          ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100'
                          : m.myVote.status === 'lost'
                            ? 'border-rose-400/35 bg-rose-500/10 text-rose-200'
                            : m.myVote.status === 'refunded'
                              ? 'border-slate-300/35 bg-white/10 text-slate-200'
                              : 'border-teal-300/35 bg-teal-500/15 text-teal-100'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          اختيارك: {choiceText(m, m.myVote.choice)} ({m.myVote.amountGems.toLocaleString('en-US')} جوهرة)
                        </span>
                      </span>
                      <span className="font-mono-num font-black tabular-nums">
                        {m.myVote.status === 'won'
                          ? `ربحت +${m.myVote.payoutGems.toLocaleString('en-US')}`
                          : m.myVote.status === 'refunded'
                            ? 'تم الاسترجاع'
                            : m.myVote.status === 'lost'
                              ? 'لم يصب التوقع'
                              : 'قيد الانتظار'}
                      </span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Vote Stake Bottom Sheet */}
      {sheetMatch && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !submitting && setSheetMatch(null)}
          className="fixed inset-0 z-[85] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] rounded-t-[28px] border-2 border-teal-300/50 bg-gradient-to-b from-[#231044] to-[#0f0521] p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-white shadow-2xl sm:rounded-[28px]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-teal-300">{sheetMatch.leagueName}</p>
                <h2 className="mt-0.5 truncate text-base font-black text-white">
                  {choiceText(sheetMatch, sheetChoice)}
                </h2>
                <p className="text-[11px] text-purple-200/80">
                  {sheetMatch.homeTeam} × {sheetMatch.awayTeam}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !submitting && setSheetMatch(null)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-amber-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between text-xs font-bold">
                <span className="text-amber-100">مبلغ التصويت</span>
                <span className="font-mono-num text-teal-300 tabular-nums">
                  متاح: {userGems.toLocaleString('en-US')}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {QUICK_STAKES.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setStakeInput(String(amt))}
                    className={`min-h-[42px] rounded-xl border font-mono-num text-xs font-black tabular-nums ${
                      stakeValue === amt
                        ? 'border-teal-200 bg-teal-400 text-[#062426]'
                        : 'border-white/15 bg-white/[0.05] text-teal-100'
                    }`}
                  >
                    {amt}
                  </button>
                ))}
              </div>

              <input
                type="number"
                min={10}
                step={10}
                value={stakeInput}
                onChange={(e) => setStakeInput(e.target.value)}
                placeholder="مبلغ مخصص (الحد الأدنى 10)"
                className="mt-2.5 min-h-[46px] w-full rounded-2xl border border-white/15 bg-black/35 px-4 font-mono-num text-sm font-bold text-white outline-none focus:border-teal-300"
              />
            </div>

            <div className="mt-3 rounded-2xl border border-teal-300/30 bg-teal-500/10 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-teal-100/90">الربح المتوقع حالياً (قابل للتغير)</span>
                <span className="font-mono-num text-sm font-black text-teal-300 tabular-nums">
                  {projectedPayout.toLocaleString('en-US')} جوهرة
                </span>
              </div>
              <p className="mt-1.5 text-[10.5px] leading-relaxed text-purple-100/75">
                إذا أُلغيت المباراة تعود الجواهر لأصحابها. وإذا انتهت ولم يصوّت أحد على النتيجة الصحيحة يخسر المصوّتون جواهرهم.
              </p>
            </div>

            <button
              type="button"
              disabled={submitting || stakeValue < 10}
              data-testid="confirm-match-vote-btn"
              onClick={() => void handleConfirmVote()}
              className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-teal-400 to-emerald-400 text-sm font-black text-[#052325] shadow-lg active:scale-95 disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gem className="h-4 w-4" />}
              <span>تأكيد التصويت بـ {stakeValue.toLocaleString('en-US')} جوهرة</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
