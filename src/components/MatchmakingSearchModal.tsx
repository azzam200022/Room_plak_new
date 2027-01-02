import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Crown,
  Loader2,
  Play,
  Send,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { RoomGameState, RoomGameType, UserProfile } from '../types';
import { Avatar } from './Avatar';
import { gameSoundFx } from '../three/soundFx';

interface MatchmakingSearchModalProps {
  game: RoomGameState;
  currentUser: UserProfile;
  friends: UserProfile[];
  onCancelSearch: (gameId: string) => Promise<void> | void;
  onQuickStartBot: (gameId: string) => Promise<void> | void;
  onStartNow?: (gameId: string) => Promise<void> | void;
  onInviteFriend?: (gameId: string, friendUid: string) => Promise<void> | void;
  onChangeVisibility?: (
    gameId: string,
    visibility: 'public' | 'friends'
  ) => Promise<void> | void;
  onContinueSearch?: (gameId: string) => Promise<void> | void;
}

const GAME_TITLES: Record<RoomGameType, string> = {
  snakes_ladders: 'الحية والدرج 3D',
  domino: 'الدومينو 3D',
  chess: 'الشطرنج 3D',
  uno: 'أونو 3D',
  tuk_tuk_shove: 'دفرة التكتك',
};

const GAME_DIFFICULTY: Record<RoomGameType, string> = {
  snakes_ladders: 'متوسط',
  domino: 'متوسط',
  chess: 'متقدم',
  uno: 'متوسط',
  tuk_tuk_shove: 'سريع وحماسي',
};

const SEAT_DOT_CLASSES = [
  'bg-rose-400',
  'bg-emerald-400',
  'bg-amber-400',
  'bg-sky-400',
];

function formatElapsedWait(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/* Sculpted Royal Golden Crown + Laurel Leaves Crest SVG */
function RoyalCrownCrestSvg({ className = 'h-20 w-44' }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 112" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="mmGoldBright" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="42%" stopColor="#fbbf24" />
          <stop offset="82%" stopColor="#d97706" />
          <stop offset="100%" stopColor="#92400e" />
        </linearGradient>
        <linearGradient id="mmGoldRim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <radialGradient id="mmVioletDome" cx="50%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#9333ea" />
          <stop offset="55%" stopColor="#581c87" />
          <stop offset="100%" stopColor="#2e1065" />
        </radialGradient>
        <radialGradient id="mmCrownAura" cx="50%" cy="62%" r="50%">
          <stop offset="0%" stopColor="#fde68a" stopOpacity="0.6" />
          <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft Royal Aura */}
      <ellipse cx="110" cy="64" rx="92" ry="44" fill="url(#mmCrownAura)" />

      {/* Left Golden Laurel Branch */}
      <g fill="url(#mmGoldRim)" stroke="#fef3c7" strokeWidth="0.65">
        <path d="M96 96 C66 94 46 76 42 40" fill="none" stroke="url(#mmGoldBright)" strokeWidth="2.4" strokeLinecap="round" />
        <ellipse cx="44" cy="40" rx="5.2" ry="10.5" transform="rotate(-18 44 40)" />
        <ellipse cx="43" cy="54" rx="5.5" ry="11" transform="rotate(-34 43 54)" />
        <ellipse cx="48" cy="68" rx="5.5" ry="11" transform="rotate(-48 48 68)" />
        <ellipse cx="58" cy="80" rx="5.4" ry="10.5" transform="rotate(-62 58 80)" />
        <ellipse cx="72" cy="90" rx="5" ry="9.8" transform="rotate(-74 72 90)" />
        <ellipse cx="87" cy="96" rx="4.5" ry="8.5" transform="rotate(-84 87 96)" />
        <ellipse cx="53" cy="47" rx="4.2" ry="8.5" transform="rotate(14 53 47)" />
        <ellipse cx="56" cy="61" rx="4.4" ry="8.8" transform="rotate(-2 56 61)" />
        <ellipse cx="64" cy="74" rx="4.3" ry="8.5" transform="rotate(-18 64 74)" />
      </g>

      {/* Right Golden Laurel Branch */}
      <g fill="url(#mmGoldRim)" stroke="#fef3c7" strokeWidth="0.65">
        <path d="M124 96 C154 94 174 76 178 40" fill="none" stroke="url(#mmGoldBright)" strokeWidth="2.4" strokeLinecap="round" />
        <ellipse cx="176" cy="40" rx="5.2" ry="10.5" transform="rotate(18 176 40)" />
        <ellipse cx="177" cy="54" rx="5.5" ry="11" transform="rotate(34 177 54)" />
        <ellipse cx="172" cy="68" rx="5.5" ry="11" transform="rotate(48 172 68)" />
        <ellipse cx="162" cy="80" rx="5.4" ry="10.5" transform="rotate(62 162 80)" />
        <ellipse cx="148" cy="90" rx="5" ry="9.8" transform="rotate(74 148 90)" />
        <ellipse cx="133" cy="96" rx="4.5" ry="8.5" transform="rotate(84 133 96)" />
        <ellipse cx="167" cy="47" rx="4.2" ry="8.5" transform="rotate(-14 167 47)" />
        <ellipse cx="164" cy="61" rx="4.4" ry="8.8" transform="rotate(2 164 61)" />
        <ellipse cx="156" cy="74" rx="4.3" ry="8.5" transform="rotate(18 156 74)" />
      </g>

      {/* Purple Velvet Crown Cap */}
      <path d="M68 74 C66 44 82 32 110 32 C138 32 154 44 152 74 Z" fill="url(#mmVioletDome)" stroke="#f59e0b" strokeWidth="1.2" />

      {/* Center Cross / Orb Top */}
      <path d="M107 15 H113 V21 H118 V26 H113 V33 H107 V26 H102 V21 H107 Z" fill="url(#mmGoldBright)" stroke="#fef9c3" strokeWidth="0.8" />

      {/* Sculpted Golden Crown Body */}
      <path
        d="M66 78 L54 39 L84 57 L110 29 L136 57 L166 39 L154 78 Z"
        fill="url(#mmGoldBright)"
        stroke="#fef9c3"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      {/* Crown Rim Base */}
      <rect x="65" y="76" width="90" height="11" rx="5.5" fill="url(#mmGoldRim)" stroke="#fef3c7" strokeWidth="1.2" />

      {/* Crown Peak Jewels */}
      <circle cx="53" cy="37" r="4.2" fill="#fef08a" stroke="#b45309" strokeWidth="1" />
      <circle cx="167" cy="37" r="4.2" fill="#fef08a" stroke="#b45309" strokeWidth="1" />
      <circle cx="110" cy="27" r="4.5" fill="#fef08a" stroke="#b45309" strokeWidth="1" />
      <circle cx="84" cy="56" r="3" fill="#fde047" />
      <circle cx="136" cy="56" r="3" fill="#fde047" />

      {/* Center Royal Amethyst Gem */}
      <polygon points="110,49 117,60 110,70 103,60" fill="#a855f7" stroke="#fef08a" strokeWidth="1.3" />
      <polygon points="110,52 114,60 110,66 106,60" fill="#d8b4fe" opacity="0.55" />

      {/* Rim Stud Gems */}
      <circle cx="82" cy="81.5" r="2.3" fill="#fef9c3" />
      <circle cx="110" cy="81.5" r="2.8" fill="#c084fc" stroke="#fef08a" strokeWidth="0.9" />
      <circle cx="138" cy="81.5" r="2.3" fill="#fef9c3" />
    </svg>
  );
}

/* Golden Lightning Bolt SVG */
function GoldLightningSvg({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="mmBoltGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="55%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
      </defs>
      <path
        d="M13.5 2L5 13.5h6l-1.5 8.5L19 10.5h-6L13.5 2z"
        fill="url(#mmBoltGrad)"
        stroke="#fef3c7"
        strokeWidth="0.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* Golden Signal Bars SVG for Difficulty */
function GoldSignalBarsSvg({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} aria-hidden="true">
      <rect x="2.5" y="12" width="3.5" height="5.5" rx="1" fill="#fbbf24" />
      <rect x="8.2" y="8" width="3.5" height="9.5" rx="1" fill="#fcd34d" />
      <rect x="14" y="3.5" width="3.5" height="14" rx="1" fill="#f59e0b" opacity="0.55" />
    </svg>
  );
}

/* 3D Golden Globe Emblem for Random Match */
function RandomGlobeSvg({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 48 48" className="h-10 w-10 shrink-0" aria-hidden="true">
      <defs>
        <radialGradient id="mmGlobeSphere" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor={active ? '#fef08a' : '#a855f7'} />
          <stop offset="55%" stopColor={active ? '#d97706' : '#6b21a8'} />
          <stop offset="100%" stopColor={active ? '#451a03' : '#2e1065'} />
        </radialGradient>
      </defs>
      <circle
        cx="24"
        cy="24"
        r="19"
        fill="url(#mmGlobeSphere)"
        stroke={active ? '#fef08a' : '#a78bfa'}
        strokeWidth="1.6"
      />
      <ellipse
        cx="24"
        cy="24"
        rx="9.5"
        ry="19"
        fill="none"
        stroke={active ? '#fef9c3' : '#ddd6fe'}
        strokeWidth="1.2"
        opacity="0.8"
      />
      <path
        d="M6.5 18 H41.5 M6.5 30 H41.5 M24 5 V43"
        stroke={active ? '#fef9c3' : '#ddd6fe'}
        strokeWidth="1.2"
        opacity="0.75"
      />
    </svg>
  );
}

/* 3D Lock + Friends Emblem for Private Match */
function PrivateFriendsLockSvg({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 48 48" className="h-10 w-10 shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id="mmLockGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="55%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#92400e" />
        </linearGradient>
      </defs>
      {/* Subtle flanking friend silhouettes */}
      <circle cx="13.5" cy="20" r="4" fill={active ? '#c084fc' : '#6d28d9'} opacity="0.65" />
      <path d="M7.5 33 C7.5 28 11 25.5 15 25.5" fill="none" stroke={active ? '#c084fc' : '#6d28d9'} strokeWidth="3.2" strokeLinecap="round" opacity="0.65" />
      <circle cx="34.5" cy="20" r="4" fill={active ? '#c084fc' : '#6d28d9'} opacity="0.65" />
      <path d="M40.5 33 C40.5 28 37 25.5 33 25.5" fill="none" stroke={active ? '#c084fc' : '#6d28d9'} strokeWidth="3.2" strokeLinecap="round" opacity="0.65" />

      {/* Center Lock */}
      <path
        d="M17.5 21 V16 C17.5 12 20.5 9.5 24 9.5 C27.5 9.5 30.5 12 30.5 16 V21"
        fill="none"
        stroke={active ? '#fef08a' : '#d8b4fe'}
        strokeWidth="3"
        strokeLinecap="round"
      />
      <rect
        x="14.5"
        y="20.5"
        width="19"
        height="16.5"
        rx="4"
        fill="url(#mmLockGold)"
        stroke="#fef9c3"
        strokeWidth="1.2"
      />
      <circle cx="24" cy="27.5" r="2.1" fill="#2e1065" />
      <path d="M24 29 V32.5" stroke="#2e1065" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

/* Decorative 3D Violet Dice SVG for Ambient Depth */
function AmbientDiceSvg({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="mmDiceBody" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#9333ea" />
          <stop offset="55%" stopColor="#4c1d95" />
          <stop offset="100%" stopColor="#2e1065" />
        </linearGradient>
      </defs>
      <rect x="8" y="8" width="48" height="48" rx="13" fill="url(#mmDiceBody)" stroke="#d8b4fe" strokeWidth="1.5" strokeOpacity="0.45" />
      <circle cx="22" cy="22" r="4" fill="#f5d0fe" opacity="0.8" />
      <circle cx="42" cy="22" r="4" fill="#f5d0fe" opacity="0.8" />
      <circle cx="32" cy="32" r="4" fill="#fde68a" opacity="0.85" />
      <circle cx="22" cy="42" r="4" fill="#f5d0fe" opacity="0.8" />
      <circle cx="42" cy="42" r="4" fill="#f5d0fe" opacity="0.8" />
    </svg>
  );
}

export const MatchmakingSearchModal: React.FC<MatchmakingSearchModalProps> = ({
  game,
  currentUser,
  friends,
  onCancelSearch,
  onQuickStartBot,
  onStartNow,
  onInviteFriend,
  onChangeVisibility,
  onContinueSearch,
}) => {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [busyAction, setBusyAction] = useState<
    'bot' | 'cancel' | 'start' | 'visibility' | 'continue' | null
  >(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invitedUids, setInvitedUids] = useState<Record<string, boolean>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [continuePulse, setContinuePulse] = useState(false);

  const maxPlayers: 2 | 4 = game.gameType === 'chess' ? 2 : game.maxPlayers === 2 ? 2 : 4;
  const joinedCount = game.players.length;
  const isHost = game.hostUid === currentUser.uid;
  const selectedMode: 'public' | 'friends' =
    game.visibility === 'friends' ? 'friends' : 'public';
  const entryFee = typeof game.entryFee === 'number' && game.entryFee > 0 ? game.entryFee : 0;

  useEffect(() => {
    const startAt = game.createdAt || Date.now();
    const updateTimer = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startAt) / 1000)));
    };
    updateTimer();
    const timer = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(timer);
  }, [game.id, game.createdAt]);

  useEffect(() => {
    if (selectedMode === 'friends' && isHost) {
      setInviteOpen(true);
    }
  }, [selectedMode, isHost]);

  const invitableFriends = friends.filter(
    (f) => !game.players.some((p) => p.uid === f.uid)
  );

  const slots = Array.from({ length: maxPlayers }, (_, idx) => game.players[idx] ?? null);

  const handleSelectMode = (nextMode: 'public' | 'friends') => {
    if (busyAction !== null) return;
    gameSoundFx.unlock();
    gameSoundFx.playUiTap();
    setActionError(null);

    if (!isHost) {
      setActionError('منشئ الطاولة فقط يمكنه تبديل نوع المباراة.');
      return;
    }

    if (nextMode === 'friends') {
      setInviteOpen(true);
    }

    if (nextMode === selectedMode || !onChangeVisibility) {
      return;
    }

    setBusyAction('visibility');
    void Promise.resolve(onChangeVisibility(game.id, nextMode))
      .catch((err) => {
        setActionError(err instanceof Error ? err.message : 'تعذر تبديل نوع المباراة.');
      })
      .finally(() => setBusyAction(null));
  };

  const handleContinueClick = () => {
    if (busyAction !== null) return;
    gameSoundFx.unlock();
    gameSoundFx.playUiTap();
    setActionError(null);
    setContinuePulse(true);
    window.setTimeout(() => setContinuePulse(false), 1400);

    if (!onContinueSearch) return;
    setBusyAction('continue');
    void Promise.resolve(onContinueSearch(game.id))
      .catch(() => {
        // Keep search active silently on transient lobby sync hiccup
      })
      .finally(() => setBusyAction(null));
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="جاري البحث عن لاعبين لتبدأ المباراة"
      data-testid="matchmaking-search-modal"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#060112]/90 px-3 py-10 backdrop-blur-md sm:p-6"
    >
      {/* Ambient Royal Violet + Gold Light Field */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute left-1/2 top-1/2 h-[540px] w-[540px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-70 blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(147,51,234,0.28) 0%, rgba(245,158,11,0.14) 38%, rgba(6,1,18,0) 72%)',
          }}
        />
        <AmbientDiceSvg className="absolute right-[7%] top-[11%] h-14 w-14 -rotate-12 opacity-45 animate-pulse sm:h-16 sm:w-16" />
        <AmbientDiceSvg className="absolute bottom-[12%] left-[8%] h-11 w-11 rotate-12 opacity-35 animate-pulse" />
        <span className="absolute left-[10%] top-[15%] text-3xl text-amber-300/20 select-none">♠</span>
        <span className="absolute right-[8%] bottom-[26%] text-2xl text-fuchsia-400/25 select-none">♥</span>
      </div>

      {/* Main Luxury Royal Card */}
      <div className="relative my-auto w-full max-w-[430px] pt-8">
        {/* Protruding Top Golden Crown & Laurel Crest */}
        <div className="pointer-events-none absolute -top-3 left-1/2 z-20 -translate-x-1/2 drop-shadow-[0_6px_22px_rgba(245,158,11,0.65)]">
          <RoyalCrownCrestSvg className="h-[82px] w-[176px] sm:h-[90px] sm:w-[194px]" />
        </div>

        {/* Outer Gold Glow Halo Behind Card */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 top-8 bottom-0 rounded-[30px] bg-gradient-to-b from-amber-400/35 via-purple-600/20 to-amber-400/35 blur-xl"
        />

        <div className="relative overflow-hidden rounded-[28px] border-2 border-amber-300/85 bg-gradient-to-b from-[#2b0f56] via-[#170634] to-[#0c021f] px-4 pb-5 pt-11 text-white shadow-[0_0_42px_rgba(245,158,11,0.28),0_28px_72px_rgba(3,0,12,0.96),inset_0_1px_0_rgba(254,243,199,0.45)] sm:px-5">
          {/* Inner Top & Bottom Specular Gold Highlights */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-10 top-0 h-[2px] bg-gradient-to-r from-transparent via-amber-200 to-transparent opacity-90"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-12 bottom-0 h-[2px] bg-gradient-to-r from-transparent via-amber-300/90 to-transparent opacity-80"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 left-1/2 h-40 w-72 -translate-x-1/2 rounded-full bg-amber-300/10 blur-2xl"
          />

          {/* Top-Left Circular Royal Close Button */}
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => {
              gameSoundFx.unlock();
              gameSoundFx.playUiTap();
              setBusyAction('cancel');
              void Promise.resolve(onCancelSearch(game.id)).finally(() => setBusyAction(null));
            }}
            aria-label="إغلاق وإلغاء البحث"
            className="absolute left-3.5 top-3.5 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-purple-300/50 bg-gradient-to-b from-[#6b21a8]/80 to-[#2e1065]/95 text-amber-200 shadow-[0_0_16px_rgba(168,85,247,0.45),inset_0_1px_0_rgba(255,255,255,0.28)] transition-transform hover:brightness-110 active:scale-95 disabled:opacity-50"
          >
            <X className="h-4.5 w-4.5 stroke-[2.5]" aria-hidden="true" />
          </button>

          {/* Main Header Copy */}
          <div className="relative z-10 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-purple-950/65 px-3 py-0.5 text-[11px] font-bold text-amber-200/90">
              <span>{GAME_TITLES[game.gameType]}{game.teamMode === 'teams' ? ' · 2 ضد 2' : ''}</span>
            </span>

            <h2 className="mt-2 bg-gradient-to-b from-[#fef9c3] via-[#fcd34d] to-[#d97706] bg-clip-text font-display text-xl font-black leading-snug text-transparent drop-shadow-[0_2px_10px_rgba(245,158,11,0.35)] sm:text-[22px]">
              {game.teamMode === 'teams'
                ? game.teamMatchStage === 'searching_opponents'
                  ? 'جاري البحث عن فريق منافس (2 ضد 2)'
                  : 'بانتظار قبول شريكك للفريق'
                : 'جاري البحث عن لاعبين لتبدأ المباراة'}
            </h2>

            <p className="mt-1.5 flex items-center justify-center gap-1.5 text-xs font-semibold text-purple-100/90">
              <GoldLightningSvg className="h-3.5 w-3.5 shrink-0" />
              <span>
                {game.teamMode === 'teams'
                  ? game.teamMatchStage === 'searching_opponents'
                    ? 'فريقك مكتمل (2/2)! نبحث عن ثنائي آخر لتبدأ المواجهة'
                    : 'فور قبول شريكك للدعوة سيبدأ البحث تلقائياً عن فريق منافس'
                  : continuePulse
                    ? 'مستمر في البحث عن أقرب منافسين جاهزين...'
                    : 'الانتظار... قد يستغرق بضع ثوانٍ فقط'}
              </span>
            </p>
          </div>

          {/* Segmented Search Info Bar */}
          <div className="relative z-10 mt-3.5 flex items-center justify-between gap-2 rounded-full border border-amber-300/35 bg-[#0c021c]/80 px-3.5 py-2 text-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
            <div className="flex items-center gap-1.5 text-amber-100">
              <Users className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              <span className="font-mono-num font-black text-amber-200">
                {joinedCount}/{maxPlayers}
              </span>
              <span className="text-[11px] font-bold text-purple-100/90">
                ({maxPlayers} لاعبين)
              </span>
            </div>

            <span className="h-4 w-px bg-amber-300/20" aria-hidden="true" />

            <div className="flex items-center gap-1.5 text-purple-100">
              <GoldSignalBarsSvg className="h-4 w-4 shrink-0" />
              <span className="font-bold">{GAME_DIFFICULTY[game.gameType]}</span>
            </div>

            <span className="h-4 w-px bg-amber-300/20" aria-hidden="true" />

            <div className="flex items-center gap-1.5 text-amber-100">
              <Clock className="h-3.5 w-3.5 shrink-0 text-purple-300" aria-hidden="true" />
              <span className="font-mono-num font-black tracking-wide text-white tabular-nums">
                {formatElapsedWait(elapsedSec)}
              </span>
            </div>
          </div>

          {/* Live Connected vs Waiting Player Seats Strip */}
          <div className="relative z-10 mt-3 grid grid-cols-2 gap-2">
            {slots.map((seatPlayer, idx) => {
              const dotCls =
                game.gameType === 'chess'
                  ? idx === 0
                    ? 'bg-slate-100'
                    : 'bg-slate-900 border border-white/40'
                  : SEAT_DOT_CLASSES[idx % SEAT_DOT_CLASSES.length];

              if (seatPlayer) {
                const isSeatHost = seatPlayer.uid === game.hostUid;
                const isSelf = seatPlayer.uid === currentUser.uid;
                return (
                  <div
                    key={seatPlayer.uid}
                    data-testid={`search-seat-filled-${idx}`}
                    className="flex items-center gap-2 rounded-2xl border border-emerald-400/45 bg-gradient-to-l from-emerald-500/15 to-purple-950/60 px-2.5 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
                  >
                    <div className="relative shrink-0">
                      <Avatar src={seatPlayer.avatarUrl} name={seatPlayer.displayName} size="xs" />
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#170634] ${dotCls}`}
                      />
                    </div>
                    <div className="min-w-0 flex-1 text-right">
                      <p className="truncate text-[11px] font-extrabold text-white">
                        {seatPlayer.displayName}
                      </p>
                      <p className="flex items-center gap-1 text-[10px] font-bold text-emerald-300">
                        {isSeatHost ? (
                          <>
                            <Crown className="h-2.5 w-2.5 text-amber-300" aria-hidden="true" />
                            <span>
                              {game.teamMode === 'teams'
                                ? isSelf
                                  ? 'أنت · فريقك'
                                  : 'القائد · فريقك'
                                : isSelf
                                  ? 'أنت · متصل'
                                  : 'المضيف · متصل'}
                            </span>
                          </>
                        ) : (
                          <>
                            <Check className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>
                              {game.teamMode === 'teams'
                                ? isSelf
                                  ? 'أنت · فريقك'
                                  : 'شريكك · جاهز'
                                : isSelf
                                  ? 'أنت · متصل'
                                  : 'متصل · جاهز'}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                );
              }

              const emptyLabel =
                game.teamMode === 'teams'
                  ? idx === 1
                    ? 'شريكك'
                    : `منافس ${idx - 1}`
                  : `مقعد ${idx + 1}`;
              const emptySub =
                game.teamMode === 'teams'
                  ? idx === 1
                    ? 'بانتظار القبول...'
                    : game.teamMatchStage === 'searching_opponents'
                      ? 'جاري البحث...'
                      : 'بعد اكتمال فريقك'
                  : 'منتظر...';

              return (
                <div
                  key={`empty-seat-${idx}`}
                  data-testid={`search-seat-empty-${idx}`}
                  className="flex items-center gap-2 rounded-2xl border border-dashed border-amber-300/30 bg-white/[0.03] px-2.5 py-2"
                >
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-dashed border-amber-300/45 bg-purple-950/60">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-300/85" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1 text-right">
                    <p className="text-[11px] font-bold text-purple-200/85">{emptyLabel}</p>
                    <p className="text-[10px] font-medium text-amber-200/75">{emptySub}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Match Mode Cards: Random vs Private Friends (hidden for duo-first 2v2 team matchmaking) */}
          {game.teamMode !== 'teams' && (
          <div className="relative z-10 mt-3.5 grid grid-cols-2 gap-2.5">
            {/* Random Match Card */}
            <button
              type="button"
              disabled={busyAction !== null}
              data-testid="search-mode-random"
              onClick={() => handleSelectMode('public')}
              className={`relative flex min-h-[82px] items-center gap-2.5 rounded-2xl p-2.5 text-right transition-all active:scale-[0.98] disabled:opacity-70 ${
                selectedMode === 'public'
                  ? 'border-2 border-amber-300 bg-gradient-to-b from-[#4c1d95]/80 via-[#2a0c58]/90 to-[#180538] shadow-[0_0_24px_rgba(251,191,36,0.34),inset_0_1px_0_rgba(254,240,138,0.4)]'
                  : 'border border-purple-400/25 bg-[#15052d]/85 opacity-85 hover:border-purple-300/45 hover:opacity-100'
              }`}
            >
              {selectedMode === 'public' && (
                <span
                  aria-label="الخيار المحدد"
                  className="absolute -top-2.5 left-2 inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-amber-100 bg-gradient-to-b from-amber-300 to-amber-500 text-[#240a44] shadow-[0_2px_10px_rgba(251,191,36,0.7)]"
                >
                  <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
                </span>
              )}
              <RandomGlobeSvg active={selectedMode === 'public'} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-black text-white">مباراة عشوائية</p>
                <p className="mt-0.5 text-[10px] leading-tight text-purple-200/85">
                  مع لاعبين من جميع أنحاء التطبيق
                </p>
              </div>
            </button>

            {/* Private Friends Match Card */}
            <button
              type="button"
              disabled={busyAction !== null}
              data-testid="search-mode-private"
              onClick={() => handleSelectMode('friends')}
              className={`relative flex min-h-[82px] items-center gap-2.5 rounded-2xl p-2.5 text-right transition-all active:scale-[0.98] disabled:opacity-70 ${
                selectedMode === 'friends'
                  ? 'border-2 border-amber-300 bg-gradient-to-b from-[#4c1d95]/80 via-[#2a0c58]/90 to-[#180538] shadow-[0_0_24px_rgba(251,191,36,0.34),inset_0_1px_0_rgba(254,240,138,0.4)]'
                  : 'border border-purple-400/25 bg-[#15052d]/85 opacity-85 hover:border-purple-300/45 hover:opacity-100'
              }`}
            >
              {selectedMode === 'friends' && (
                <span
                  aria-label="الخيار المحدد"
                  className="absolute -top-2.5 left-2 inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-amber-100 bg-gradient-to-b from-amber-300 to-amber-500 text-[#240a44] shadow-[0_2px_10px_rgba(251,191,36,0.7)]"
                >
                  <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
                </span>
              )}
              <PrivateFriendsLockSvg active={selectedMode === 'friends'} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-black text-white">مباراة خاصة</p>
                <p className="mt-0.5 text-[10px] leading-tight text-purple-200/85">
                  مع الأصدقاء فقط
                </p>
              </div>
            </button>
          </div>
          )}

          {/* Friend Invite Drawer (Always available for host, auto-opened in Private mode) */}
          {isHost && onInviteFriend && invitableFriends.length > 0 && (
            <div className="relative z-10 mt-2.5">
              <button
                type="button"
                onClick={() => setInviteOpen((v) => !v)}
                className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300/25 bg-purple-950/55 px-3 text-[11px] font-bold text-amber-200 transition-colors hover:bg-purple-900/60"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{inviteOpen ? 'إخفاء قائمة الأصدقاء' : 'دعوة صديق للانضمام فوراً'}</span>
              </button>

              {inviteOpen && (
                <div className="mt-2 max-h-28 space-y-1.5 overflow-y-auto rounded-2xl border border-amber-300/20 bg-black/35 p-2">
                  {invitableFriends.map((friend) => {
                    const alreadySent =
                      Boolean(invitedUids[friend.uid]) ||
                      (game.invitedUids ?? []).includes(friend.uid);
                    return (
                      <div
                        key={friend.uid}
                        className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] px-2.5 py-1.5"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <Avatar src={friend.avatarUrl} name={friend.displayName} size="xs" />
                          <span className="truncate text-xs font-bold text-white">
                            {friend.displayName}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={alreadySent}
                          onClick={() => {
                            setInvitedUids((prev) => ({ ...prev, [friend.uid]: true }));
                            void onInviteFriend(game.id, friend.uid);
                          }}
                          className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-lg bg-amber-400/20 px-2.5 text-[11px] font-bold text-amber-200 disabled:opacity-50"
                        >
                          <Send className="h-3 w-3" aria-hidden="true" />
                          <span>{alreadySent ? 'تمت الدعوة' : 'دعوة'}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Entry Fee Display Capsule with Flanking Gold Hairlines */}
          <div className="relative z-10 mt-3.5 flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="h-px flex-1 bg-gradient-to-r from-transparent to-amber-300/65"
            />
            <div
              data-testid="search-entry-fee"
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-[#100324]/95 px-4 py-1.5 text-xs font-extrabold text-purple-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
            >
              <GoldLightningSvg className="h-4 w-4 shrink-0" />
              <span>رسوم دخول المباراة :</span>
              <span className="font-mono-num font-black text-amber-300">
                {entryFee > 0 ? `${entryFee.toLocaleString('en-US')} ذهب` : '0 ذهب (مجانية)'}
              </span>
            </div>
            <span
              aria-hidden="true"
              className="h-px flex-1 bg-gradient-to-l from-transparent to-amber-300/65"
            />
          </div>

          {actionError && (
            <p className="relative z-10 mt-2.5 rounded-xl border border-rose-400/40 bg-rose-950/80 px-3 py-1.5 text-center text-xs font-semibold text-rose-100">
              {actionError}
            </p>
          )}

          {/* Primary Bottom 3D Buttons: Gold Continue + Violet Cancel */}
          <div className="relative z-10 mt-4 grid grid-cols-2 gap-3">
            {/* Golden Continue Searching Button */}
            <button
              type="button"
              disabled={busyAction === 'cancel' || busyAction === 'bot' || busyAction === 'start'}
              data-testid="search-continue-btn"
              onClick={handleContinueClick}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border-2 border-amber-100/90 bg-gradient-to-b from-[#fde047] via-[#f59e0b] to-[#b45309] px-3 text-xs font-black text-[#240a44] shadow-[0_8px_22px_rgba(245,158,11,0.45),inset_0_2px_0_rgba(255,255,255,0.55)] transition-transform duration-150 hover:brightness-105 active:translate-y-0.5 active:scale-[0.97] disabled:opacity-60 sm:text-sm"
            >
              {busyAction === 'continue' ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#240a44]" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4 fill-current text-[#240a44]" aria-hidden="true" />
              )}
              <span>الاستمرار في البحث</span>
            </button>

            {/* Royal Violet Cancel Search Button */}
            <button
              type="button"
              disabled={busyAction !== null}
              data-testid="search-cancel-btn"
              onClick={() => {
                gameSoundFx.unlock();
                gameSoundFx.playUiTap();
                setActionError(null);
                setBusyAction('cancel');
                void Promise.resolve(onCancelSearch(game.id))
                  .catch((err) => {
                    setActionError(err instanceof Error ? err.message : 'تعذر إلغاء البحث.');
                  })
                  .finally(() => setBusyAction(null));
              }}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-purple-300/50 bg-gradient-to-b from-[#7e22ce] via-[#581c87] to-[#3b0764] px-3 text-xs font-black text-white shadow-[0_8px_20px_rgba(88,28,135,0.5),inset_0_1px_0_rgba(233,213,255,0.45)] transition-transform duration-150 hover:brightness-110 active:translate-y-0.5 active:scale-[0.97] disabled:opacity-60 sm:text-sm"
            >
              {busyAction === 'cancel' ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <X className="h-4 w-4 stroke-[2.6]" aria-hidden="true" />
              )}
              <span>إلغاء البحث</span>
            </button>
          </div>

          {/* Subtle Host Quick-Start Options (Instant Bot Fill / Start Now) */}
          {isHost && (
            <div className="relative z-10 mt-2.5 flex flex-wrap items-center justify-center gap-2">
              {onStartNow && game.teamMode !== 'teams' && joinedCount >= 2 && joinedCount < maxPlayers && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  data-testid="search-start-now-btn"
                  onClick={() => {
                    gameSoundFx.unlock();
                    gameSoundFx.playUiTap();
                    setActionError(null);
                    setBusyAction('start');
                    void Promise.resolve(onStartNow(game.id))
                      .catch((err) => {
                        setActionError(err instanceof Error ? err.message : 'تعذر بدء المباراة.');
                      })
                      .finally(() => setBusyAction(null));
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-emerald-300/50 bg-emerald-500/20 px-3.5 text-[11px] font-bold text-emerald-200 transition-transform hover:bg-emerald-500/30 active:scale-95 disabled:opacity-50"
                >
                  {busyAction === 'start' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>بدء المباراة الآن ({joinedCount} لاعبين)</span>
                </button>
              )}

              <button
                type="button"
                disabled={busyAction !== null}
                data-testid="search-quickstart-bot-btn"
                onClick={() => {
                  gameSoundFx.unlock();
                  gameSoundFx.playUiTap();
                  setActionError(null);
                  setBusyAction('bot');
                  void Promise.resolve(onQuickStartBot(game.id))
                    .catch((err) => {
                      setActionError(err instanceof Error ? err.message : 'تعذر بدء اللعب ضد البوت.');
                    })
                    .finally(() => setBusyAction(null));
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-amber-300/30 bg-white/[0.05] px-3.5 text-[11px] font-bold text-amber-200/90 transition-transform hover:bg-white/[0.1] active:scale-95 disabled:opacity-50"
              >
                {busyAction === 'bot' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>البدء السريع ضد البوت</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
