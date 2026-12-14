import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Award, Coins, Gift, Play, Sparkles } from 'lucide-react';
import type { GiftEvent, GiftItem, UserProfile, WalletTransaction } from '../types';
import { GIFT_CATALOG } from '../data/seedData';
import { computeSupporterLeaderboard } from '../utils/roomLogic';
import { formatUserCoins, isUserPrimaryOwner } from '../utils/ownerPrivileges';
import { Avatar } from './Avatar';
import { GiftSvg, GiftTierLabel } from './GiftArtwork';
import { OwnerEmblem } from './OwnerEmblem';

interface LeaderboardViewProps {
  giftEvents: GiftEvent[];
  communityUsers: UserProfile[];
  currentUser: UserProfile;
}

export function LeaderboardView({ communityUsers, currentUser }: LeaderboardViewProps) {
  const [boardType, setBoardType] = useState<'senders' | 'receivers'>('senders');

  const allProfiles = [
    currentUser,
    ...communityUsers.filter((u) => u.uid !== currentUser.uid),
  ];
  const { topSenders, topReceivers } = computeSupporterLeaderboard([], allProfiles);
  const entries = boardType === 'senders' ? topSenders : topReceivers;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-white">قائمة المتصدرين والدعم</h1>
          <p className="mt-1 text-sm text-slate-400">
            تصنيف الداعمين والمضيفين الأكثر تفاعلاً وتبادلاً للهدايا عبر غرف سَمَر
          </p>
        </div>

        <div className="studio-card flex items-center gap-1 rounded-xl p-1">
          <button
            type="button"
            onClick={() => setBoardType('senders')}
            className={`min-h-[38px] rounded-lg px-4 py-1.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              boardType === 'senders'
                ? 'bg-amber-500 text-[#07080D] font-bold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            كبار الداعمين
          </button>
          <button
            type="button"
            onClick={() => setBoardType('receivers')}
            className={`min-h-[38px] rounded-lg px-4 py-1.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              boardType === 'receivers'
                ? 'bg-amber-500 text-[#07080D] font-bold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            أشهر المضيفين
          </button>
        </div>
      </div>

      {/* Top 3 Podium Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {entries.slice(0, 3).map((entry, idx) => (
          <div
            key={entry.uid}
            className={`studio-card flex items-center gap-4 rounded-2xl p-5 ${
              idx === 0 ? 'border-amber-500/45 shadow-[0_12px_30px_-18px_rgba(245,158,11,0.5)]' : ''
            }`}
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 font-mono-num text-base font-bold text-amber-400">
              #{idx + 1}
            </div>
            <Avatar
              src={entry.avatarUrl}
              name={entry.displayName}
              size="md"
              isPrimaryOwner={isUserPrimaryOwner(entry)}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className="truncate text-sm font-bold text-white">{entry.displayName}</h2>
                {isUserPrimaryOwner(entry) && <OwnerEmblem variant="icon" />}
              </div>
              <p className="mt-0.5 font-mono-num text-xs text-amber-400 font-semibold">
                {entry.coins.toLocaleString('en-US')} عملة
              </p>
            </div>
            <Award
              className={`h-5 w-5 shrink-0 ${idx === 0 ? 'text-amber-400' : 'text-slate-500'}`}
              aria-hidden="true"
            />
          </div>
        ))}
      </div>

      {/* Full Tabular Ranking Table */}
      <div className="studio-panel overflow-hidden rounded-3xl">
        <table className="w-full text-right text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs text-slate-400">
              <th className="px-5 py-3.5 font-medium">الترتيب</th>
              <th className="px-5 py-3.5 font-medium">العضو</th>
              <th className="px-5 py-3.5 font-medium">المستوى</th>
              <th className="px-5 py-3.5 font-medium text-left">إجمالي الدعم</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {entries.map((entry, index) => (
              <tr key={entry.uid} className="hover:bg-white/[0.02] transition-colors">
                <td className="px-5 py-3.5 font-mono-num text-slate-300 font-semibold">
                  {index + 1}
                </td>
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <Avatar
                      src={entry.avatarUrl}
                      name={entry.displayName}
                      size="sm"
                      isPrimaryOwner={isUserPrimaryOwner(entry)}
                    />
                    <span className="font-semibold text-white">{entry.displayName}</span>
                    {isUserPrimaryOwner(entry) && <OwnerEmblem variant="mark" />}
                  </div>
                </td>
                <td className="px-5 py-3.5 font-mono-num text-slate-400">Lv.{entry.level}</td>
                <td className="px-5 py-3.5 text-left font-mono-num font-semibold text-amber-400">
                  {entry.coins.toLocaleString('en-US')} عملة
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface WalletViewProps {
  currentUser: UserProfile;
  transactions: WalletTransaction[];
  dailyClaimed: boolean;
  onClaimDailyReward: () => void;
  onPreviewGift?: (gift: GiftItem) => void;
}

export function WalletView({
  currentUser,
  transactions,
  dailyClaimed,
  onClaimDailyReward,
  onPreviewGift,
}: WalletViewProps) {
  return (
    <div className="space-y-8">
      {/* Wallet Hero Summary */}
      <section className="grid grid-cols-1 gap-6">
        <div className="studio-panel flex flex-col justify-between rounded-3xl border-amber-500/30 p-6">
          <div>
            {isUserPrimaryOwner(currentUser) && (
              <OwnerEmblem variant="seal" className="mb-4" />
            )}
            <p className="text-xs font-semibold text-amber-400">رصيد محفظتك الحالي</p>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span
                className="font-mono-num text-4xl font-bold text-white"
                data-testid="wallet-coins-balance"
              >
                {formatUserCoins(currentUser, { withLabel: true })}
              </span>
              {!isUserPrimaryOwner(currentUser) && (
                <span className="text-sm text-slate-400">عملة صَوتنا</span>
              )}
            </div>
            <p className="mt-3 text-xs text-slate-400 leading-relaxed">
              تُستخدم العملات لإرسال الهدايا داخل الغرف الصوتية ودعم المضيفين والأصدقاء، مع إمكانية جمع المكافأة اليومية.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/10 pt-4">
            <button
              type="button"
              disabled={dailyClaimed}
              onClick={onClaimDailyReward}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-colors ${
                dailyClaimed
                  ? 'bg-emerald-500/15 text-emerald-300 cursor-default'
                  : 'bg-amber-500 text-[#07080D] hover:bg-amber-400'
              }`}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{dailyClaimed ? 'تم استلام المكافأة اليومية' : 'استلم 300 عملة يومية مجاناً'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Gift Catalog Showcase */}
      <section className="studio-panel rounded-3xl p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gift className="h-5 w-5 text-amber-400" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-white">كتالوج الهدايا الحصرية</h2>
          </div>
          <span className="text-xs text-slate-400">اضغط للمعاينة السينمائية</span>
        </div>
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
          {GIFT_CATALOG.map((gift) => (
            <div
              key={gift.id}
              className="studio-card flex flex-col items-center justify-between rounded-2xl p-4 text-center"
            >
              <div className="flex w-full flex-col items-center">
                {gift.imageUrl ? (
                  <div className="h-24 w-full overflow-hidden rounded-xl bg-black/25">
                    <GiftSvg
                      giftId={gift.id}
                      imageUrl={gift.imageUrl}
                      alt={gift.name}
                      fillMode="cover"
                      className="h-full w-full"
                    />
                  </div>
                ) : (
                  <GiftSvg giftId={gift.id} imageUrl={gift.imageUrl} alt={gift.name} className="h-20 w-20" />
                )}
                <h3 className="mt-3 text-sm font-bold text-white">{gift.name}</h3>
                <p className="mt-0.5 text-xs text-slate-400">{gift.subtitle}</p>
                <p className="mt-2.5 font-mono-num text-xs font-semibold text-amber-400">
                  {GiftTierLabel(gift.tier)} · {gift.price.toLocaleString('en-US')} عملة
                </p>
              </div>

              {onPreviewGift && (
                <button
                  type="button"
                  onClick={() => onPreviewGift(gift)}
                  className="mt-3 inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#181D2B] px-3 py-1 text-[11px] font-semibold text-slate-200 hover:border-amber-500/40 hover:text-amber-300"
                >
                  <Play className="h-3 w-3 text-amber-400" aria-hidden="true" />
                  <span>معاينة سينمائية</span>
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Wallet Transactions Ledger */}
      <section className="studio-panel overflow-hidden rounded-3xl">
        <div className="border-b border-white/10 px-6 py-4">
          <h2 className="font-display text-lg font-bold text-white">سجل العمليات المالية</h2>
        </div>
        <div className="divide-y divide-white/5">
          {transactions.map((tx) => {
            const isPositive = tx.amount > 0;
            return (
              <div key={tx.id} className="flex items-center justify-between gap-4 px-6 py-3.5">
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                      isPositive
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-rose-500/15 text-rose-400'
                    }`}
                  >
                    {isPositive ? (
                      <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    )}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">{tx.title}</p>
                    <p className="text-xs text-slate-400">
                      {tx.counterpartyName ? `مع ${tx.counterpartyName}` : 'عملية محفظة'}
                    </p>
                  </div>
                </div>
                <span
                  className={`font-mono-num text-sm font-semibold ${
                    isPositive ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {isPositive ? `+${tx.amount.toLocaleString('en-US')}` : tx.amount.toLocaleString('en-US')}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
