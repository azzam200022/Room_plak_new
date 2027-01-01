import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Coins,
  Gem,
  Loader2,
  Swords,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { CurrencyType, DominoMatchMode, RoomGameType, UserProfile } from '../types';
import { formatUserCoins, hasUserUnlimitedCoins } from '../utils/ownerPrivileges';
import { gameSoundFx } from '../three/soundFx';

export interface HubGameMeta {
  type: RoomGameType;
  title: string;
  shortDesc: string;
  iconUrl: string;
  playersBadge: string;
  supportsFour: boolean;
}

export interface GameLaunchConfig {
  maxPlayers: 2 | 4;
  teamMode: 'solo' | 'teams';
  modeKey: string;
  matchMode?: DominoMatchMode;
  targetPoints?: number;
  stakeCurrency: CurrencyType;
  entryFee: 50 | 100 | 500 | 1000;
}

interface GameDetailsModalProps {
  game: HubGameMeta | null;
  currentUser: UserProfile;
  busyAction: 'matchmake' | 'practice' | null;
  preferredPlayers?: 2 | 4;
  onClose: () => void;
  onMatchmake: (config: GameLaunchConfig) => Promise<void>;
  onChallengeFriend: (config: GameLaunchConfig) => void;
  onStartPractice: (config: GameLaunchConfig) => Promise<void>;
}

const ENTRY_FEE_OPTIONS: ReadonlyArray<{ value: 50 | 100 | 500 | 1000; label: string }> = [
  { value: 50, label: '50' },
  { value: 100, label: '100' },
  { value: 500, label: '500' },
  { value: 1000, label: '1,000' },
];

export const GAME_MODE_OPTIONS: Record<
  RoomGameType,
  ReadonlyArray<{ key: string; label: string; matchMode?: DominoMatchMode; targetPoints?: number }>
> = {
  domino: [
    { key: 'single_round', label: 'جولة واحدة', matchMode: 'single_round' },
    { key: 'points_101', label: '101 نقطة', matchMode: 'points', targetPoints: 101 },
    { key: 'points_201', label: '201 نقطة', matchMode: 'points', targetPoints: 201 },
  ],
  chess: [
    { key: 'turn_30', label: '30 ثانية لكل دور' },
  ],
  uno: [
    { key: 'classic', label: 'كلاسيكي' },
    { key: 'fast', label: 'سريع' },
  ],
  snakes_ladders: [
    { key: 'classic', label: 'كلاسيكي' },
    { key: 'fast', label: 'سريع' },
  ],
  shadow_threads: [
    { key: 'classic', label: 'كلاسيكي' },
    { key: 'shadow', label: 'تكتيكي' },
  ],
};

export function calculateWinnerPrize(entryFee: number, maxPlayers: 2 | 4): number {
  const pot = Math.round(entryFee * maxPlayers);
  const commission = Math.floor(pot * 0.1);
  return Math.max(0, pot - commission);
}

export function calculateMatchFeeBreakdown(entryFee: number, maxPlayers: 2 | 4) {
  const pot = Math.round(entryFee * maxPlayers);
  const commission = Math.floor(pot * 0.1);
  return { pot, commission, netPrize: Math.max(0, pot - commission) };
}

export const GameDetailsModal: React.FC<GameDetailsModalProps> = ({
  game,
  currentUser,
  busyAction,
  preferredPlayers,
  onClose,
  onMatchmake,
  onChallengeFriend,
  onStartPractice,
}) => {
  const [maxPlayers, setMaxPlayers] = useState<2 | 4>(2);
  const [teamMode, setTeamMode] = useState<'solo' | 'teams'>('solo');
  const [modeKey, setModeKey] = useState<string>('classic');
  const [stakeCurrency, setStakeCurrency] = useState<CurrencyType>('coins');
  const [entryFee, setEntryFee] = useState<50 | 100 | 500 | 1000>(100);

  // Reset options cleanly whenever the selected game or lobby mode changes
  useEffect(() => {
    if (!game) return;
    if (!game.supportsFour) {
      setMaxPlayers(2);
      setTeamMode('solo');
    } else if (preferredPlayers === 4) {
      setMaxPlayers(4);
      setTeamMode('teams');
    } else {
      setMaxPlayers(2);
      setTeamMode('solo');
    }
    const defaultMode =
      game.type === 'domino'
        ? 'points_101'
        : GAME_MODE_OPTIONS[game.type][0]?.key ?? 'classic';
    setModeKey(defaultMode);
    setStakeCurrency('coins');
    setEntryFee(100);
  }, [game, preferredPlayers]);

  const isUnlimited = hasUserUnlimitedCoins(currentUser);
  const currentCoins = Number.isFinite(currentUser.coins) ? currentUser.coins : 0;
  const currentGems = Math.max(0, Math.floor(Number(currentUser.gems) || 0));
  const activeBalance = stakeCurrency === 'gems' ? currentGems : currentCoins;
  const currencyLabel = stakeCurrency === 'gems' ? 'جوهرة' : 'ذهب';
  const hasInsufficientBalance =
    (stakeCurrency === 'gems' || !isUnlimited) && activeBalance < entryFee;
  const effectivePlayers: 2 | 4 = game?.supportsFour ? maxPlayers : 2;
  const feeBreakdown = useMemo(
    () => calculateMatchFeeBreakdown(entryFee, effectivePlayers),
    [entryFee, effectivePlayers]
  );

  if (!game) return null;

  const modeOptions = GAME_MODE_OPTIONS[game.type];
  const selectedModeObj = modeOptions.find((m) => m.key === modeKey) ?? modeOptions[0];

  const effectiveTeamMode: 'solo' | 'teams' =
    effectivePlayers === 4 && teamMode === 'teams' ? 'teams' : 'solo';

  const currentConfig: GameLaunchConfig = {
    maxPlayers: effectivePlayers,
    teamMode: effectiveTeamMode,
    modeKey: selectedModeObj.key,
    matchMode: selectedModeObj.matchMode,
    targetPoints: selectedModeObj.targetPoints,
    stakeCurrency,
    entryFee,
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`تفاصيل لعبة ${game.title}`}
      data-testid="game-details-modal"
      dir="rtl"
      onClick={onClose}
      className="fixed inset-0 z-[75] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[440px] max-h-[92dvh] overflow-y-auto overflow-x-hidden rounded-t-[28px] border-2 border-amber-300/60 bg-gradient-to-b from-[#2f1457] via-[#1c0a3a] to-[#0e0420] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-white shadow-[0_-12px_48px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(253,224,71,0.3)] sm:rounded-[28px]"
      >
        {/* Subtle handle bar on mobile */}
        <div
          aria-hidden="true"
          className="mx-auto mb-3 h-1 w-12 rounded-full bg-amber-300/35 sm:hidden"
        />

        {/* Header: Icon + Name + 1-line Description + Close */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-amber-300/45 bg-gradient-to-b from-[#451d7a]/70 to-[#1a0836]/90 p-1.5 shadow-[0_8px_20px_rgba(0,0,0,0.5)]">
              <img
                src={game.iconUrl}
                alt={game.title}
                className="h-full w-full object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.6)]"
                draggable={false}
              />
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-display text-lg font-black text-amber-200">
                {game.title}
              </h2>
              <p className="mt-0.5 line-clamp-1 text-xs text-purple-100/85">
                {game.shortDesc}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            data-testid="game-details-close-btn"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-amber-300/35 bg-white/10 text-amber-100 transition-colors hover:bg-white/20"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* 1) Player Count Selection (always available for 2–4 player games) */}
        {game.supportsFour && (
          <div className="mt-4 rounded-2xl border border-amber-300/25 bg-[#120626]/80 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-200">
                <Users className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <span>اختر نظام المواجهة</span>
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                data-testid="modal-players-2"
                onClick={() => {
                  gameSoundFx.unlock();
                  gameSoundFx.playUiTap();
                  setMaxPlayers(2);
                  setTeamMode('solo');
                }}
                className={`min-h-[40px] rounded-xl border px-1.5 text-[11px] font-black transition-all ${
                  effectivePlayers === 2
                    ? 'border-amber-200 bg-gradient-to-b from-amber-300 to-amber-500 text-[#1b0936] shadow-[0_4px_14px_rgba(245,158,11,0.35)]'
                    : 'border-white/15 bg-white/[0.05] text-purple-100 hover:bg-white/10'
                }`}
              >
                لاعب ضد لاعب
              </button>

              <button
                type="button"
                data-testid="modal-players-4-teams"
                onClick={() => {
                  gameSoundFx.unlock();
                  gameSoundFx.playUiTap();
                  setMaxPlayers(4);
                  setTeamMode('teams');
                }}
                className={`inline-flex min-h-[40px] items-center justify-center rounded-xl border px-1.5 text-[11px] font-black transition-all ${
                  effectivePlayers === 4 && effectiveTeamMode === 'teams'
                    ? 'border-amber-200 bg-gradient-to-b from-amber-300 to-amber-500 text-[#1b0936] shadow-[0_4px_14px_rgba(245,158,11,0.35)]'
                    : 'border-white/15 bg-white/[0.05] text-purple-100 hover:bg-white/10'
                }`}
              >
                2 ضد 2 (فرق)
              </button>

              <button
                type="button"
                data-testid="modal-players-4-solo"
                onClick={() => {
                  gameSoundFx.unlock();
                  gameSoundFx.playUiTap();
                  setMaxPlayers(4);
                  setTeamMode('solo');
                }}
                className={`inline-flex min-h-[40px] items-center justify-center rounded-xl border px-1.5 text-[11px] font-black transition-all ${
                  effectivePlayers === 4 && effectiveTeamMode === 'solo'
                    ? 'border-amber-200 bg-gradient-to-b from-amber-300 to-amber-500 text-[#1b0936] shadow-[0_4px_14px_rgba(245,158,11,0.35)]'
                    : 'border-white/15 bg-white/[0.05] text-purple-100 hover:bg-white/10'
                }`}
              >
                4 لاعبين (فردي)
              </button>
            </div>
            {effectivePlayers === 4 && (
              <p className="mt-2 text-center text-[10.5px] font-semibold text-purple-200/85">
                {effectiveTeamMode === 'teams'
                  ? 'كل لاعبين متقابلين يشكلان فريقاً واحداً يتشاركان الفوز والجائزة.'
                  : 'منافسة فردية بين 4 لاعبين بدون فرق — الفائز واحد فقط.'}
              </p>
            )}
          </div>
        )}

        {/* 2) Game Mode Selection */}
        <div className="mt-3 rounded-2xl border border-amber-300/25 bg-[#120626]/80 p-3">
          <p className="mb-2 text-xs font-extrabold text-amber-200">نظام اللعب</p>
          <div
            className={`grid gap-2 ${
              modeOptions.length === 1
                ? 'grid-cols-1'
                : modeOptions.length === 3
                  ? 'grid-cols-3'
                  : 'grid-cols-2'
            }`}
          >
            {modeOptions.map((opt) => {
              const active = selectedModeObj.key === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  data-testid={`modal-mode-${opt.key}`}
                  onClick={() => {
                    gameSoundFx.unlock();
                    gameSoundFx.playUiTap();
                    setModeKey(opt.key);
                  }}
                  className={`min-h-[38px] rounded-xl border px-2 text-[11px] font-black transition-all ${
                    active
                      ? 'border-amber-200 bg-gradient-to-b from-purple-500 to-purple-800 text-amber-100 shadow-[0_4px_12px_rgba(147,51,234,0.38)]'
                      : 'border-white/12 bg-white/[0.05] text-purple-100/85 hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3) Currency & Entry Fee & Winner Prize Calculator */}
        <div className="mt-3 rounded-2xl border border-amber-300/30 bg-[#120626]/85 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-200">
              {stakeCurrency === 'gems' ? (
                <Gem className="h-4 w-4 text-teal-300" aria-hidden="true" />
              ) : (
                <Coins className="h-4 w-4 text-amber-300" aria-hidden="true" />
              )}
              <span>عملة وتكلفة الدخول</span>
            </span>
            <span
              data-testid="modal-user-balance"
              className="font-mono-num text-[11px] font-bold text-purple-100/90"
            >
              رصيدك:{' '}
              <strong className={stakeCurrency === 'gems' ? 'text-teal-300' : 'text-amber-300'}>
                {stakeCurrency === 'gems'
                  ? currentGems.toLocaleString('en-US')
                  : formatUserCoins(currentUser)}
              </strong>{' '}
              {stakeCurrency === 'gems' ? 'جوهرة' : isUnlimited ? '' : 'ذهب'}
            </span>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="modal-currency-coins"
              onClick={() => {
                gameSoundFx.unlock();
                gameSoundFx.playUiTap();
                setStakeCurrency('coins');
              }}
              className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border text-[11px] font-black transition-all ${
                stakeCurrency === 'coins'
                  ? 'border-amber-200 bg-amber-400/25 text-amber-100'
                  : 'border-white/10 bg-white/[0.04] text-slate-300'
              }`}
            >
              <Coins className="h-3.5 w-3.5 text-amber-300" /> لعب بذهب
            </button>
            <button
              type="button"
              data-testid="modal-currency-gems"
              onClick={() => {
                gameSoundFx.unlock();
                gameSoundFx.playUiTap();
                setStakeCurrency('gems');
              }}
              className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border text-[11px] font-black transition-all ${
                stakeCurrency === 'gems'
                  ? 'border-teal-300 bg-teal-500/25 text-teal-100'
                  : 'border-white/10 bg-white/[0.04] text-slate-300'
              }`}
            >
              <Gem className="h-3.5 w-3.5 text-teal-300" /> لعب بجواهر
            </button>
          </div>

          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {ENTRY_FEE_OPTIONS.map((fee) => {
              const active = entryFee === fee.value;
              return (
                <button
                  key={fee.value}
                  type="button"
                  data-testid={`modal-fee-${fee.value}`}
                  onClick={() => {
                    gameSoundFx.unlock();
                    gameSoundFx.playUiTap();
                    setEntryFee(fee.value);
                  }}
                  className={`min-h-[40px] rounded-xl border font-mono-num text-xs font-black transition-all ${
                    active
                      ? stakeCurrency === 'gems'
                        ? 'border-teal-200 bg-gradient-to-b from-teal-300 to-teal-500 text-[#072627] shadow'
                        : 'border-amber-200 bg-gradient-to-b from-amber-300 to-amber-500 text-[#1b0936] shadow'
                      : 'border-white/12 bg-white/[0.05] text-amber-100/90 hover:bg-white/10'
                  }`}
                >
                  {fee.label}
                </button>
              );
            })}
          </div>

          {/* Transparent Pot / 10% Commission / Winner Net Prize Breakdown */}
          <div
            className={`mt-2.5 space-y-1.5 rounded-xl border px-3 py-2.5 ${
              stakeCurrency === 'gems'
                ? 'border-teal-300/30 bg-gradient-to-l from-teal-400/15 to-purple-500/10'
                : 'border-amber-300/25 bg-gradient-to-l from-amber-400/15 to-purple-500/10'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] text-purple-100/80">
              <span>إجمالي الجائزة ({effectivePlayers} × {entryFee.toLocaleString('en-US')})</span>
              <span className="font-mono-num font-bold tabular-nums">
                {feeBreakdown.pot.toLocaleString('en-US')} {currencyLabel}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-rose-200/90">
              <span>رسوم الطاولة (10%)</span>
              <span className="font-mono-num font-bold tabular-nums">
                -{feeBreakdown.commission.toLocaleString('en-US')} {currencyLabel}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-white/10 pt-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-100">
                <Trophy
                  className={`h-4 w-4 ${stakeCurrency === 'gems' ? 'text-teal-300' : 'text-amber-300'}`}
                  aria-hidden="true"
                />
                <span>صافي جائزة الفائز</span>
              </span>
              <span
                data-testid="modal-winner-prize"
                className={`font-mono-num text-sm font-black tabular-nums ${stakeCurrency === 'gems' ? 'text-teal-300' : 'text-amber-300'}`}
              >
                {feeBreakdown.netPrize.toLocaleString('en-US')} {currencyLabel}
              </span>
            </div>
          </div>

          {/* Insufficient Balance Warning */}
          {hasInsufficientBalance && (
            <div
              role="alert"
              data-testid="modal-insufficient-balance-warning"
              className="mt-2 flex items-center gap-2 rounded-xl border border-rose-400/50 bg-rose-500/15 px-3 py-2 text-[11px] font-bold text-rose-200"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
              <span>
                رصيدك من {stakeCurrency === 'gems' ? 'الجواهر' : 'الذهب'} غير كافٍ. لا يوجد دخول مجاني للتنافس، يمكنك التدريب ضد البوت مجاناً.
              </span>
            </div>
          )}
        </div>

        {/* 4) Start Action Buttons */}
        <div className="mt-4 space-y-2">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={Boolean(busyAction) || hasInsufficientBalance}
              data-testid={`online-matchmake-${game.type}`}
              onClick={() => {
                gameSoundFx.unlock();
                gameSoundFx.playUiTap();
                void onMatchmake(currentConfig);
              }}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-amber-200/80 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 px-3 text-xs font-black text-[#1b0936] shadow-[0_6px_18px_rgba(245,158,11,0.38)] transition-transform active:scale-95 disabled:opacity-45"
            >
              {busyAction === 'matchmake' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Swords className="h-4 w-4" aria-hidden="true" />
              )}
              <span>مطابقة أونلاين</span>
            </button>

            <button
              type="button"
              disabled={Boolean(busyAction) || hasInsufficientBalance}
              data-testid={`challenge-friend-${game.type}`}
              onClick={() => {
                gameSoundFx.unlock();
                gameSoundFx.playUiTap();
                onChallengeFriend(currentConfig);
              }}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-purple-300/60 bg-gradient-to-b from-purple-600 to-purple-800 px-3 text-xs font-black text-white shadow-[0_6px_18px_rgba(126,34,206,0.42)] transition-transform active:scale-95 disabled:opacity-45"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>تحدي صديق</span>
            </button>
          </div>

          <button
            type="button"
            disabled={Boolean(busyAction)}
            data-testid={`practice-game-${game.type}`}
            onClick={() => {
              gameSoundFx.unlock();
              gameSoundFx.playUiTap();
              void onStartPractice(currentConfig);
            }}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-emerald-400/50 bg-gradient-to-b from-emerald-700/90 to-emerald-900/95 px-3 text-xs font-black text-emerald-100 shadow-[0_6px_16px_rgba(5,150,105,0.3)] transition-transform active:scale-95 disabled:opacity-50"
          >
            {busyAction === 'practice' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Bot className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            )}
            <span>لعب تجريبي ضد البوت</span>
          </button>
        </div>
      </div>
    </div>
  );
};
