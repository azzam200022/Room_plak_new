import React, { useEffect, useState } from 'react';
import {
  Award,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Gamepad2,
  Gem,
  Gift,
  Heart,
  Loader2,
  MessageCircle,
  Mic,
  Sparkles,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import type {
  AchievementStatus,
  DailyTaskStatus,
  ProgressionSnapshot,
  PublicUserGiftSummary,
  UserProfile,
} from '../types';
import {
  claimAchievementApi,
  claimDailyRewardApi,
  claimDailyTaskApi,
  fetchProgressionApi,
  fetchPublicProfileApi,
  updateEquippedTitlesApi,
} from '../services/apiClient';
import { clampUserXp } from '../utils/userLevels';
import { GiftSvg } from './GiftArtwork';

interface QuestsAchievementsViewProps {
  currentUser: UserProfile;
  initialSnapshot?: ProgressionSnapshot | null;
  dailyClaimed?: boolean;
  onClaimDailyReward?: () => Promise<void> | void;
  receivedGifts?: PublicUserGiftSummary[];
  receivedGiftsLoading?: boolean;
  onUserUpdated?: (user: UserProfile) => void;
  onSnapshotUpdated?: (snapshot: ProgressionSnapshot) => void;
  onNotify?: (text: string) => void;
  isModal?: boolean;
  onClose?: () => void;
}

type SectionTab = 'daily' | 'achievements';

function renderTaskIcon(icon: DailyTaskStatus['icon'] | AchievementStatus['icon']) {
  const cls = 'h-5 w-5';
  switch (icon) {
    case 'checkin':
      return <CheckCircle2 className={cls} />;
    case 'mic':
      return <Mic className={cls} />;
    case 'chat':
      return <MessageCircle className={cls} />;
    case 'camera':
      return <Camera className={cls} />;
    case 'heart':
      return <Heart className={cls} />;
    case 'gift':
      return <Gift className={cls} />;
    case 'gamepad':
      return <Gamepad2 className={cls} />;
    case 'sparkles':
      return <Sparkles className={cls} />;
    case 'crown':
      return <Crown className={cls} />;
    case 'star':
      return <Star className={cls} />;
    case 'trophy':
    default:
      return <Trophy className={cls} />;
  }
}

const TIER_STYLES: Record<
  AchievementStatus['tier'],
  { label: string; badge: string; border: string }
> = {
  bronze: {
    label: 'برونزي',
    badge: 'border-amber-700/60 bg-amber-900/40 text-amber-300',
    border: 'border-amber-700/35',
  },
  silver: {
    label: 'فضي',
    badge: 'border-slate-300/60 bg-slate-600/30 text-slate-200',
    border: 'border-slate-300/30',
  },
  gold: {
    label: 'ذهبي',
    badge: 'border-amber-300/75 bg-amber-500/25 text-amber-200',
    border: 'border-amber-300/40',
  },
  royal: {
    label: 'ملكي',
    badge: 'border-fuchsia-300/75 bg-purple-600/35 text-amber-100',
    border: 'border-fuchsia-400/45',
  },
};

function formatMidnightCountdown(targetTs?: number): string {
  const now = new Date();
  const nextMidnight =
    typeof targetTs === 'number' && Number.isFinite(targetTs) && targetTs > now.getTime()
      ? targetTs
      : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0).getTime();
  const diffSec = Math.max(0, Math.floor((nextMidnight - now.getTime()) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const s = String(diffSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export const QuestsAchievementsView: React.FC<QuestsAchievementsViewProps> = ({
  currentUser,
  initialSnapshot = null,
  dailyClaimed: dailyClaimedProp,
  onClaimDailyReward,
  receivedGifts: receivedGiftsProp,
  receivedGiftsLoading: receivedGiftsLoadingProp,
  onUserUpdated,
  onSnapshotUpdated,
  onNotify,
  isModal = false,
  onClose,
}) => {
  const [section, setSection] = useState<SectionTab>('daily');
  const [snapshot, setSnapshot] = useState<ProgressionSnapshot | null>(initialSnapshot);
  const [loading, setLoading] = useState(!initialSnapshot);
  const [error, setError] = useState<string | null>(null);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [savingTitles, setSavingTitles] = useState(false);
  const [claimingDailyGift, setClaimingDailyGift] = useState(false);
  const [countdown, setCountdown] = useState<string>(() =>
    formatMidnightCountdown(initialSnapshot?.nextResetAt)
  );
  const [localReceivedGifts, setLocalReceivedGifts] = useState<PublicUserGiftSummary[]>([]);
  const [localGiftsLoading, setLocalGiftsLoading] = useState(false);

  const effectiveDailyClaimed =
    typeof snapshot?.dailyGiftClaimed === 'boolean'
      ? snapshot.dailyGiftClaimed || Boolean(dailyClaimedProp)
      : Boolean(dailyClaimedProp);
  const dailyGiftCoins = snapshot?.dailyGiftCoins ?? 150;
  const effectiveReceivedGifts = receivedGiftsProp ?? localReceivedGifts;
  const effectiveGiftsLoading = receivedGiftsLoadingProp ?? localGiftsLoading;

  useEffect(() => {
    const tick = () => setCountdown(formatMidnightCountdown(snapshot?.nextResetAt));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [snapshot?.nextResetAt]);

  useEffect(() => {
    if (receivedGiftsProp !== undefined) return;
    let active = true;
    setLocalGiftsLoading(true);
    fetchPublicProfileApi(currentUser.uid, currentUser.uid)
      .then((res) => {
        if (active) setLocalReceivedGifts(res.profile.recentGiftsReceived ?? []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLocalGiftsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser.uid, receivedGiftsProp]);

  useEffect(() => {
    let active = true;
    setError(null);
    if (!initialSnapshot) setLoading(true);
    fetchProgressionApi(currentUser.uid)
      .then((res) => {
        if (!active) return;
        setSnapshot(res.snapshot);
        onSnapshotUpdated?.(res.snapshot);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'تعذر تحميل المهام والإنجازات.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser.uid]);

  const handleClaimDailyGift = async () => {
    if (claimingDailyGift || effectiveDailyClaimed) return;
    setClaimingDailyGift(true);
    setError(null);
    try {
      if (onClaimDailyReward) {
        await onClaimDailyReward();
      } else {
        const res = await claimDailyRewardApi(currentUser.uid);
        onUserUpdated?.(res.user);
        onNotify?.(`تم استلام ${dailyGiftCoins.toLocaleString('en-US')} ذهب مكافأة يومية!`);
      }
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              dailyGiftClaimed: true,
              unclaimedTotalCount: Math.max(0, prev.unclaimedTotalCount - 1),
            }
          : prev
      );
      const refreshed = await fetchProgressionApi(currentUser.uid).catch(() => null);
      if (refreshed?.snapshot) {
        setSnapshot(refreshed.snapshot);
        onSnapshotUpdated?.(refreshed.snapshot);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تم استلام هدية اليوم مسبقاً.');
    } finally {
      setClaimingDailyGift(false);
    }
  };

  const handleToggleTitle = async (titleId: string) => {
    if (!snapshot || savingTitles) return;
    const currentEquipped = snapshot.equippedTitles ?? currentUser.equippedTitles ?? [];
    const exists = currentEquipped.includes(titleId);
    let nextEquipped: string[];
    if (exists) {
      nextEquipped = currentEquipped.filter((id) => id !== titleId);
    } else {
      if (currentEquipped.length >= 3) {
        onNotify?.('يمكنك اختيار 3 ألقاب بحد أقصى للظهور بجانب اسمك.');
        return;
      }
      nextEquipped = [...currentEquipped, titleId];
    }
    setSavingTitles(true);
    setError(null);
    try {
      const res = await updateEquippedTitlesApi(currentUser.uid, nextEquipped);
      setSnapshot(res.snapshot);
      onSnapshotUpdated?.(res.snapshot);
      onUserUpdated?.(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحديث الألقاب.');
    } finally {
      setSavingTitles(false);
    }
  };

  const handleClaimDaily = async (task: DailyTaskStatus) => {
    if (claimingId || task.claimed || !task.completed) return;
    setClaimingId(task.id);
    setError(null);
    try {
      const res = await claimDailyTaskApi(currentUser.uid, task.id);
      setSnapshot(res.snapshot);
      onSnapshotUpdated?.(res.snapshot);
      onUserUpdated?.(res.user);
      onNotify?.(
        `تم استلام +${res.rewardCoins.toLocaleString('en-US')} ذهب و +${res.rewardXp} خبرة!`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر استلام المكافأة.');
    } finally {
      setClaimingId(null);
    }
  };

  const handleClaimAchievement = async (ach: AchievementStatus) => {
    if (claimingId || ach.claimed || !ach.completed) return;
    setClaimingId(ach.id);
    setError(null);
    try {
      const res = await claimAchievementApi(currentUser.uid, ach.id);
      setSnapshot(res.snapshot);
      onSnapshotUpdated?.(res.snapshot);
      onUserUpdated?.(res.user);
      const currLabel = res.rewardCurrency === 'gems' ? 'جوهرة' : 'ذهب';
      onNotify?.(
        `مبروك! حصلت على +${res.rewardCoins.toLocaleString('en-US')} ${currLabel} و +${res.rewardXp} خبرة!`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر استلام مكافأة الإنجاز.');
    } finally {
      setClaimingId(null);
    }
  };

  const content = (
    <div className={`space-y-3.5 text-right ${isModal ? '' : 'pb-24'}`}>
      {/* Header Card with Steep Personal Level XP Progress */}
      <section className="relative overflow-hidden rounded-[24px] border border-[#f2ca68]/45 bg-[linear-gradient(155deg,rgba(72,26,120,0.92)_0%,rgba(30,10,58,0.96)_60%,rgba(19,6,38,0.98)_100%)] p-4 shadow-[0_14px_30px_-14px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,235,175,0.2)]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-amber-300/50 bg-amber-500/20 text-amber-200"
              >
                <Trophy className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="font-display text-base font-black text-amber-100">
                المهام اليومية والإنجازات
              </h2>
            </div>
            {snapshot && (
              <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-semibold text-purple-200/80">
                <span>
                  المستوى {snapshot.level} ·{' '}
                  <span style={{ color: snapshot.rankColor }}>{snapshot.rankTitle}</span>
                </span>
                <span className="inline-flex items-center gap-1 text-amber-200/90">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  <span>التجديد بعد</span>
                  <span dir="ltr" className="font-mono-num tabular-nums">{countdown}</span>
                  <span>(12:00 ص)</span>
                </span>
              </p>
            )}
          </div>
          {isModal && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق المهام والإنجازات"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-purple-100 hover:bg-white/15"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* XP Bar */}
        {snapshot && (
          <div className="mt-3.5 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-extrabold">
              <span className="font-mono-num whitespace-nowrap text-amber-200 tabular-nums">
                Lv.{snapshot.level} · {clampUserXp(snapshot.xp).toLocaleString('en-US')} XP
              </span>
              <span className="whitespace-nowrap text-purple-200/85 tabular-nums">
                {snapshot.nextLevelXp !== null
                  ? `المتبقي للارتقاء: ${snapshot.xpToNextLevel.toLocaleString('en-US')} XP`
                  : 'وصلت إلى أعلى مستوى!'}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full border border-amber-300/25 bg-[#120624]/90">
              <div
                className="h-full rounded-full bg-gradient-to-l from-[#ffe58f] via-[#f0b43b] to-[#c962e3] transition-all duration-500"
                style={{ width: `${Math.max(2, snapshot.progressPct)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] font-bold text-purple-300/80">
              <span>{snapshot.progressPct}% نحو المستوى التالي</span>
              {snapshot.unclaimedTotalCount > 0 && (
                <span className="text-amber-300">
                  {snapshot.unclaimedTotalCount} مكافأة جاهزة للاستلام
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Switch Tabs */}
      <div className="grid grid-cols-2 gap-1.5 rounded-full border border-amber-300/20 bg-[#170930]/95 p-1">
        <button
          type="button"
          onClick={() => setSection('daily')}
          className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-full text-xs font-black transition-all ${
            section === 'daily'
              ? 'border border-[#fff1bc]/85 bg-gradient-to-b from-[#ffe899] via-[#e8b443] to-[#c18418] text-[#281202] shadow-[0_6px_16px_rgba(234,179,62,0.38)]'
              : 'text-purple-100/80 hover:text-amber-200'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>المهام اليومية</span>
          {snapshot && snapshot.unclaimedDailyCount > 0 && (
            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-black text-white">
              {snapshot.unclaimedDailyCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSection('achievements')}
          className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-full text-xs font-black transition-all ${
            section === 'achievements'
              ? 'border border-[#fff1bc]/85 bg-gradient-to-b from-[#ffe899] via-[#e8b443] to-[#c18418] text-[#281202] shadow-[0_6px_16px_rgba(234,179,62,0.38)]'
              : 'text-purple-100/80 hover:text-amber-200'
          }`}
        >
          <Award className="h-3.5 w-3.5" aria-hidden="true" />
          <span>الألقاب</span>
          {snapshot && snapshot.unclaimedAchievementsCount > 0 && (
            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-black text-white">
              {snapshot.unclaimedAchievementsCount}
            </span>
          )}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-400/40 bg-rose-950/50 px-3 py-2 text-xs font-bold text-rose-200">
          {error}
        </div>
      )}

      {loading && !snapshot ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#1c0b38]/80 py-10 text-purple-200/80">
          <Loader2 className="h-6 w-6 animate-spin text-amber-300" />
          <span className="text-xs font-bold">جارٍ تحميل المهام والإنجازات...</span>
        </div>
      ) : snapshot && section === 'daily' ? (
        <div className="space-y-2.5">
          {/* هدية اليوم (150 ذهب تتجدد بعد 12:00 صباحاً) */}
          <div
            data-testid="quests-daily-gift-card"
            className="rounded-2xl border border-[#f2ca68]/55 bg-[linear-gradient(145deg,rgba(88,42,118,0.92)_0%,rgba(38,15,72,0.96)_100%)] p-3.5 shadow-[0_10px_24px_-10px_rgba(242,202,104,0.28)]"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber-300/70 bg-amber-500/20 text-amber-200">
                  <Gift className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="flex items-center gap-1.5 text-[13px] font-black text-amber-100">
                    <span>هدية اليوم</span>
                    <span className="font-mono-num text-amber-300">
                      {dailyGiftCoins.toLocaleString('en-US')} ذهب
                    </span>
                  </h3>
                  <p className="mt-0.5 text-[10.5px] font-semibold text-purple-200/80">
                    {effectiveDailyClaimed
                      ? `تم الاستلام · تتجدد بعد 12:00 ص (${countdown})`
                      : 'متاحة الآن · تتجدد يومياً الساعة 12:00 صباحاً'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={effectiveDailyClaimed || claimingDailyGift}
                onClick={() => void handleClaimDailyGift()}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full px-4 text-xs font-black transition-transform active:scale-95 ${
                  effectiveDailyClaimed
                    ? 'cursor-default border border-emerald-400/35 bg-emerald-500/20 text-emerald-200'
                    : 'border border-[#fff1bc]/85 bg-gradient-to-b from-[#ffe797] via-[#e8b443] to-[#be8116] text-[#281202] shadow-[0_6px_16px_rgba(234,179,62,0.38)]'
                }`}
              >
                {claimingDailyGift ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : effectiveDailyClaimed ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>تم الاستلام</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>استلام</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {snapshot.dailyTasks.map((task) => {
            const pct = Math.min(100, Math.round((task.current / Math.max(1, task.target)) * 100));
            const isBusy = claimingId === task.id;
            return (
              <div
                key={task.id}
                className={`rounded-2xl border p-3.5 transition-all ${
                  task.completed && !task.claimed
                    ? 'border-amber-300/65 bg-[linear-gradient(180deg,rgba(82,42,102,0.88)_0%,rgba(40,16,74,0.95)_100%)] shadow-[0_8px_22px_rgba(245,196,81,0.16)]'
                    : 'border-white/10 bg-[#1e0b3a]/90'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${
                      task.claimed
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                        : task.completed
                          ? 'border-amber-300/70 bg-amber-500/25 text-amber-200'
                          : 'border-purple-400/30 bg-purple-900/50 text-purple-200'
                    }`}
                  >
                    {renderTaskIcon(task.icon)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="truncate text-[13px] font-black text-white">{task.title}</h3>
                      <span className="shrink-0 text-[11px] font-extrabold text-purple-200/90">
                        {task.current}/{task.target}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-purple-200/75">{task.description}</p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-black/40">
                      <div
                        className={`h-full rounded-full transition-all ${
                          task.claimed
                            ? 'bg-emerald-400'
                            : 'bg-gradient-to-l from-[#ffe58f] to-[#d9911f]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-2 text-[11px] font-extrabold tabular-nums">
                        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-amber-300">
                          <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                          +{task.rewardCoins.toLocaleString('en-US')}
                        </span>
                        <span className="shrink-0 whitespace-nowrap text-fuchsia-300">+{task.rewardXp} XP</span>
                      </div>
                      {task.claimed ? (
                        <span className="inline-flex min-h-[30px] shrink-0 whitespace-nowrap items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 text-[11px] font-black text-emerald-300">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          تم الاستلام
                        </span>
                      ) : task.completed ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleClaimDaily(task)}
                          className="inline-flex min-h-[30px] shrink-0 whitespace-nowrap items-center justify-center gap-1 rounded-full border border-[#fff0b8]/85 bg-gradient-to-b from-[#ffe58f] via-[#e8b342] to-[#be8116] px-4 text-[11px] font-black text-[#261102] shadow-md active:scale-95 disabled:opacity-60"
                        >
                          {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'استلام'}
                        </button>
                      ) : (
                        <span className="inline-flex min-h-[30px] shrink-0 whitespace-nowrap items-center rounded-full border border-white/10 bg-white/5 px-3 text-[11px] font-bold text-purple-200/70">
                          قيد التقدم
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {/* الهدايا المستلمة */}
          <section
            data-testid="quests-received-gifts"
            className="rounded-2xl border border-[#d6a94f]/35 bg-[linear-gradient(180deg,rgba(48,18,88,0.88)_0%,rgba(28,10,56,0.95)_100%)] p-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-black text-amber-100">
                <Gift className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <span>الهدايا المستلمة</span>
              </h3>
              <span className="font-mono-num text-[11px] font-bold text-amber-200/85">
                {effectiveGiftsLoading ? '...' : `${effectiveReceivedGifts.length} نوع`}
              </span>
            </div>
            {effectiveReceivedGifts.length === 0 ? (
              <p className="mt-2.5 py-3 text-center text-[11px] text-purple-200/70">
                {effectiveGiftsLoading ? 'جاري تحميل الهدايا...' : 'لم تستلم هدايا بعد.'}
              </p>
            ) : (
              <div className="mt-2.5 grid grid-cols-4 gap-2">
                {effectiveReceivedGifts.map((g) => (
                  <div
                    key={g.giftId}
                    className="flex flex-col items-center rounded-xl border border-[#d8ab52]/25 bg-[#15062d]/85 px-1.5 py-2 text-center"
                  >
                    <GiftSvg
                      giftId={g.giftId}
                      imageUrl={g.imageUrl}
                      alt={g.giftName}
                      fillMode={g.imageUrl ? 'cover' : 'contain'}
                      className={g.imageUrl ? 'h-10 w-10 rounded-lg' : 'h-9 w-9'}
                    />
                    <span className="mt-1 w-full truncate text-[9.5px] font-bold text-white">
                      {g.giftName}
                    </span>
                    <span className="font-mono-num mt-0.5 text-[10px] font-black text-amber-300">
                      ×{g.count.toLocaleString('en-US')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : snapshot ? (
        <div className="space-y-2.5">
          {/* اختيار الألقاب الظاهرة بجانب الاسم (بحد أقصى 3) */}
          <div
            data-testid="quests-title-picker"
            className="rounded-2xl border border-[#f2ca68]/40 bg-[linear-gradient(155deg,rgba(68,26,112,0.9)_0%,rgba(28,10,56,0.96)_100%)] p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-black text-amber-100">
                <Award className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <span>الألقاب المفعّلة بجانب اسمك</span>
              </h3>
              <span className="font-mono-num rounded-full border border-amber-300/40 bg-amber-500/15 px-2.5 py-0.5 text-[10.5px] font-black text-amber-200">
                {(snapshot.equippedTitles ?? []).length}/3
              </span>
            </div>
            {(snapshot.unlockedTitles ?? []).length === 0 ? (
              <p className="mt-2 text-[11px] text-purple-200/75">
                أكمل أي إنجاز بالأسفل ليُفتح لقبه ويمكنك عرضه بجانب اسمك (حتى 3 ألقاب).
              </p>
            ) : (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {(snapshot.unlockedTitles ?? []).map((t) => {
                  const isEquipped = (snapshot.equippedTitles ?? []).includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={savingTitles}
                      onClick={() => void handleToggleTitle(t.id)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-extrabold transition-all active:scale-95 disabled:opacity-60 ${
                        isEquipped
                          ? 'border-[#fff1bc]/85 bg-gradient-to-b from-[#ffe899] via-[#e8b443] to-[#c18418] text-[#281202] shadow-[0_4px_12px_rgba(234,179,62,0.32)]'
                          : 'border-amber-300/30 bg-[#170930]/80 text-amber-100/85 hover:border-amber-300/60'
                      }`}
                    >
                      {isEquipped ? (
                        <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                      ) : (
                        <Award className="h-3 w-3 shrink-0 text-amber-300/80" aria-hidden="true" />
                      )}
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {snapshot.achievements.map((ach) => {
            const pct = Math.min(100, Math.round((ach.current / Math.max(1, ach.target)) * 100));
            const tier = TIER_STYLES[ach.tier];
            const isBusy = claimingId === ach.id;
            return (
              <div
                key={ach.id}
                className={`rounded-2xl border p-3.5 transition-all ${
                  ach.completed && !ach.claimed
                    ? 'border-amber-300/70 bg-[linear-gradient(180deg,rgba(88,38,110,0.9)_0%,rgba(40,14,76,0.96)_100%)] shadow-[0_8px_22px_rgba(245,196,81,0.18)]'
                    : `${tier.border} bg-[#1e0b3a]/90`
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${
                      ach.claimed
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                        : ach.completed
                          ? 'border-amber-300/75 bg-amber-500/25 text-amber-200'
                          : 'border-white/15 bg-black/25 text-purple-200/80'
                    }`}
                  >
                    {renderTaskIcon(ach.icon)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5 flex-wrap">
                        <h3 className="truncate text-[13px] font-black text-white">{ach.title}</h3>
                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-black ${tier.badge}`}
                        >
                          {ach.stage ? `المرحلة ${ach.stage} · ${tier.label}` : tier.label}
                        </span>
                      </div>
                      <span className="shrink-0 text-[11px] font-extrabold text-purple-200/90 tabular-nums">
                        {ach.current.toLocaleString('en-US')}/{ach.target.toLocaleString('en-US')}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-purple-200/75">{ach.description}</p>
                    {typeof ach.nextTarget === 'number' && (
                      <p className="mt-0.5 text-[10px] font-bold text-amber-200/75">
                        المرحلة التالية: {ach.nextTarget.toLocaleString('en-US')}
                      </p>
                    )}
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-black/40">
                      <div
                        className={`h-full rounded-full transition-all ${
                          ach.claimed
                            ? 'bg-emerald-400'
                            : 'bg-gradient-to-l from-[#ffe58f] via-[#e5a52c] to-[#c45ce0]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-2 text-[11px] font-extrabold tabular-nums">
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap ${
                            ach.rewardCurrency === 'gems' ? 'text-teal-300' : 'text-amber-300'
                          }`}
                        >
                          {ach.rewardCurrency === 'gems' ? (
                            <Gem className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          +{ach.rewardCoins.toLocaleString('en-US')}{' '}
                          {ach.rewardCurrency === 'gems' ? 'جوهرة' : 'ذهب'}
                        </span>
                        <span className="shrink-0 whitespace-nowrap text-fuchsia-300">+{ach.rewardXp} XP</span>
                      </div>
                      {ach.claimed || ach.maxReached ? (
                        <span className="inline-flex min-h-[30px] shrink-0 whitespace-nowrap items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 text-[11px] font-black text-emerald-300">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          {ach.maxReached ? 'الحد الأقصى' : 'مكتمل'}
                        </span>
                      ) : ach.completed ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleClaimAchievement(ach)}
                          className="inline-flex min-h-[30px] shrink-0 whitespace-nowrap items-center justify-center gap-1 rounded-full border border-[#fff0b8]/85 bg-gradient-to-b from-[#ffe58f] via-[#e8b342] to-[#be8116] px-4 text-[11px] font-black text-[#261102] shadow-md active:scale-95 disabled:opacity-60"
                        >
                          {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'استلام'}
                        </button>
                      ) : (
                        <span className="inline-flex min-h-[30px] shrink-0 whitespace-nowrap items-center rounded-full border border-white/10 bg-white/5 px-3 text-[11px] font-bold text-purple-200/70">
                          {pct}%
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );

  if (isModal) {
    return (
      <div
        className="fixed inset-0 z-[72] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose?.();
        }}
      >
        <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[28px] border border-[#f2ca68]/35 bg-[#16082c] p-4 pb-8 shadow-2xl sm:rounded-[28px]">
          {content}
        </div>
      </div>
    );
  }

  return content;
};
