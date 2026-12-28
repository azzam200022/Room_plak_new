import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Eye,
  Gem,
  Loader2,
  Play,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { gameSoundFx } from '../three/soundFx';
import type {
  DominoMatchMode,
  OnlineGameInvite,
  RoomGameState,
  RoomGameType,
  UserProfile,
} from '../types';
import { Avatar } from './Avatar';
import {
  GameDetailsModal,
  type GameLaunchConfig,
  type HubGameMeta,
} from './GameDetailsModal';
import { MatchVotingView } from './MatchVotingView';
import matchVotingIcon from '../assets/images/match_voting_icon_1798364514178.jpg';

interface GamesHubOngoingRoomMatch {
  game: RoomGameState;
  roomId: string;
  roomTitle: string;
  spectatorCount: number;
}

interface GamesHubViewProps {
  currentUser: UserProfile;
  friends: UserProfile[];
  myOnlineGames: RoomGameState[];
  openOnlineGames: RoomGameState[];
  friendGames?: RoomGameState[];
  ongoingRoomGames?: GamesHubOngoingRoomMatch[];
  onlineInvites: OnlineGameInvite[];
  onMatchmake: (
    gameType: RoomGameType,
    maxPlayers?: 2 | 4,
    matchConfig?: {
      matchMode?: DominoMatchMode;
      targetPoints?: number;
      stakeCurrency?: 'coins' | 'gems';
      entryFee?: number;
    }
  ) => Promise<void>;
  onStartPractice: (
    gameType: RoomGameType,
    maxPlayers?: 2 | 4,
    matchConfig?: { matchMode?: DominoMatchMode; targetPoints?: number }
  ) => Promise<void>;
  onChallengeFriend: (
    gameType: RoomGameType,
    friendUid: string,
    maxPlayers?: 2 | 4,
    matchConfig?: {
      matchMode?: DominoMatchMode;
      targetPoints?: number;
      stakeCurrency?: 'coins' | 'gems';
      entryFee?: number;
    }
  ) => Promise<void>;
  onJoinOnlineGame: (gameId: string) => Promise<void>;
  onOpenOnlineGame: (gameId: string) => void;
  onSpectateGame?: (gameId: string) => Promise<void> | void;
  onRespondInvite: (inviteId: string, decision: 'accepted' | 'declined') => Promise<void>;
  onUserUpdated?: (user: UserProfile) => void;
  matchVotingRefreshTick?: number;
  openMatchVotingTick?: number;
}

const HUB_UI_ASSETS = {
  cardFrame: '/assets/games-hub/ui/card_frame.webp',
  badgeRibbon: '/assets/games-hub/ui/badge_players_ribbon.webp',
  btnGoldPill: '/assets/games-hub/ui/btn_gold_pill.webp',
} as const;

export const HUB_GAMES: HubGameMeta[] = [
  {
    type: 'domino',
    title: 'الدومينو 3D',
    shortDesc: 'طقم 28 حجر دبل ستة كلاسيكي على طاولة لباد ثلاثية الأبعاد.',
    iconUrl: '/assets/games-hub/icons/domino.webp',
    playersBadge: '2–4 لاعبين',
    supportsFour: true,
  },
  {
    type: 'snakes_ladders',
    title: 'الحية والدرج 3D',
    shortDesc: 'رقعة 100 خانة بسلالم وثعابين منحوتة ونرد ثلاثي الأبعاد.',
    iconUrl: '/assets/games-hub/icons/snakes_ladders.webp',
    playersBadge: '2–4 لاعبين',
    supportsFour: true,
  },
  {
    type: 'chess',
    title: 'الشطرنج 3D',
    shortDesc: 'قطع ملكية عاجية وسوداء مذهّبة بقوانين كاملة ووقت حقيقي.',
    iconUrl: '/assets/games-hub/icons/chess.webp',
    playersBadge: 'لاعبان',
    supportsFour: false,
  },
  {
    type: 'uno',
    title: 'أونو • صوتنا',
    shortDesc: '108 بطاقات بأجواء ملكية مع +2 و+4 وتغيير الاتجاه وصيحة أونو.',
    iconUrl: '/assets/games-hub/icons/uno.webp',
    playersBadge: '2–4 لاعبين',
    supportsFour: true,
  },
];

function getGameTitle(type: RoomGameType): string {
  return HUB_GAMES.find((g) => g.type === type)?.title ?? 'لعبة 3D';
}

const GAME_PREFETCH_URLS: Partial<Record<RoomGameType, string[]>> = {
  uno: [
    '/assets/uno/ui_v3/table_royal_v3.webp',
    '/assets/uno/ui_v3/color_ring_v3.png',
    '/assets/uno/ui_v3/deck_stack_v3.png',
    '/assets/uno/ui_v3/frame_crown_v3.png',
    '/assets/uno/ui_v3/frame_normal_v3.png',
    '/assets/uno/ui_v3/btn_uno_v3.png',
    '/assets/uno/ui_v3/btn_draw_v3.png',
    '/assets/uno/cards/card_back.png',
    '/assets/uno/cards/blank_red.png',
    '/assets/uno/cards/blank_blue.png',
    '/assets/uno/cards/blank_green.png',
    '/assets/uno/cards/blank_yellow.png',
  ],
  chess: [
    '/assets/chess/pieces/wK.png',
    '/assets/chess/pieces/wQ.png',
    '/assets/chess/pieces/wR.png',
    '/assets/chess/pieces/wB.png',
    '/assets/chess/pieces/wN.png',
    '/assets/chess/pieces/wP.png',
    '/assets/chess/pieces/bK.png',
    '/assets/chess/pieces/bQ.png',
    '/assets/chess/pieces/bR.png',
    '/assets/chess/pieces/bB.png',
    '/assets/chess/pieces/bN.png',
    '/assets/chess/pieces/bP.png',
  ],
};

function prefetchGameImages(gameType: RoomGameType, doneSet: Set<RoomGameType>): void {
  if (typeof window === 'undefined' || doneSet.has(gameType)) return;
  const urls = GAME_PREFETCH_URLS[gameType];
  if (!urls || urls.length === 0) return;
  doneSet.add(gameType);
  for (const url of urls) {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
  }
}

export function GamesHubView({
  currentUser,
  friends,
  myOnlineGames,
  openOnlineGames,
  friendGames = [],
  ongoingRoomGames = [],
  onlineInvites,
  onMatchmake,
  onStartPractice,
  onChallengeFriend,
  onJoinOnlineGame,
  onOpenOnlineGame,
  onSpectateGame,
  onRespondInvite,
  onUserUpdated,
  matchVotingRefreshTick = 0,
  openMatchVotingTick = 0,
}: GamesHubViewProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [selectedGameType, setSelectedGameType] = useState<RoomGameType | null>(null);
  const [showMatchVoting, setShowMatchVoting] = useState(false);

  useEffect(() => {
    if (openMatchVotingTick > 0) {
      setShowMatchVoting(true);
    }
  }, [openMatchVotingTick]);
  const [modalBusyAction, setModalBusyAction] = useState<'matchmake' | 'practice' | null>(null);
  const [challengeContext, setChallengeContext] = useState<{
    gameType: RoomGameType;
    config: GameLaunchConfig;
  } | null>(null);

  const friendUidSet = useMemo(() => new Set(friends.map((f) => f.uid)), [friends]);
  const incomingInvites = useMemo(
    () => onlineInvites.filter((inv) => inv.toUid === currentUser.uid),
    [onlineInvites, currentUser.uid]
  );

  // Honest active player counts per game derived from real active/open/friend matches
  const activePlayersByGame = useMemo(() => {
    const counts: Record<RoomGameType, number> = {
      domino: 0,
      snakes_ladders: 0,
      chess: 0,
      uno: 0,
    };
    const seen = new Set<string>();
    for (const g of [
      ...myOnlineGames,
      ...openOnlineGames,
      ...friendGames,
      ...ongoingRoomGames.map((r) => r.game),
    ]) {
      if (seen.has(g.id)) continue;
      seen.add(g.id);
      if (g.gameType in counts) {
        counts[g.gameType] += g.players.length;
      }
    }
    return counts;
  }, [myOnlineGames, openOnlineGames, friendGames, ongoingRoomGames]);

  const selectedGame = useMemo(
    () => HUB_GAMES.find((g) => g.type === selectedGameType) ?? null,
    [selectedGameType]
  );

  const prefetchedRef = useRef<Set<RoomGameType>>(new Set());

  // Gently prewarm Uno & Chess sprites when idle inside Games Hub so entering a game feels instant
  useEffect(() => {
    const warm = () => {
      prefetchGameImages('uno', prefetchedRef.current);
      prefetchGameImages('chess', prefetchedRef.current);
    };
    const win = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(warm, { timeout: 1200 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warm, 500);
    return () => window.clearTimeout(timer);
  }, []);

  const openDetails = (gameType: RoomGameType) => {
    prefetchGameImages(gameType, prefetchedRef.current);
    gameSoundFx.unlock();
    gameSoundFx.playUiTap();
    setSelectedGameType(gameType);
  };

  const hasSecondarySections =
    incomingInvites.length > 0 ||
    myOnlineGames.length > 0 ||
    ongoingRoomGames.length > 0 ||
    openOnlineGames.length > 0 ||
    (friendGames.length > 0 && Boolean(onSpectateGame));

  return (
    <div
      className="mx-auto flex h-full w-full flex-1 flex-col gap-3 overflow-x-hidden"
      data-testid="games-hub-view"
      dir="rtl"
    >
      {/* Real Football Match Voting Banner (Gems Only · 0% House Fee) */}
      <button
        type="button"
        data-testid="open-match-voting-card"
        onClick={() => {
          gameSoundFx.unlock();
          gameSoundFx.playUiTap();
          setShowMatchVoting(true);
        }}
        className="group relative flex w-full shrink-0 items-center justify-between gap-3 overflow-hidden rounded-[22px] border border-teal-300/45 bg-gradient-to-l from-[#103843] via-[#1c1042] to-[#2e1455] p-3 text-right shadow-[0_10px_28px_rgba(4,20,30,0.55)] transition-transform active:scale-[0.99]"
      >
        <div className="flex min-w-0 items-center gap-3">
          <img
            src={matchVotingIcon}
            alt="صوّت لفريقك المفضل"
            className="h-14 w-14 shrink-0 rounded-2xl object-cover ring-2 ring-teal-300/45 shadow-lg transition-transform duration-200 group-hover:scale-105"
            draggable={false}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Trophy className="h-4 w-4 shrink-0 text-amber-300" />
              <h2 className="truncate font-display text-base font-black text-amber-200">
                صوّت لفريقك المفضل
              </h2>
            </div>
            <p className="mt-0.5 truncate text-[11px] font-bold text-teal-100/85">
              مباريات حقيقية · شجّع فريقك واربح الجوائز
            </p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-teal-200/50 bg-teal-400/20 px-3 py-2 text-xs font-black text-teal-100">
          <Gem className="h-3.5 w-3.5 text-teal-300" />
          <span>ادخل</span>
        </span>
      </button>

      {/* Main 2x2 Royal Purple & Gold Games Grid filling the full phone screen between header and bottom nav */}
      <section
        aria-label="الألعاب المتاحة"
        className={`grid w-full grid-cols-2 grid-rows-2 gap-3 ${
          hasSecondarySections
            ? 'min-h-[calc(100dvh-230px)] shrink-0 md:min-h-[600px]'
            : 'min-h-0 flex-1'
        }`}
        data-testid="games-hub-grid-2x2"
      >
        {HUB_GAMES.map((g) => {
          const liveCount = activePlayersByGame[g.type] ?? 0;
          const badgeLabel = liveCount > 0 ? `${liveCount} يلعبون` : g.playersBadge;

          return (
            <div
              key={g.type}
              role="button"
              tabIndex={0}
              data-testid={`game-card-${g.type}`}
              onPointerEnter={() => prefetchGameImages(g.type, prefetchedRef.current)}
              onFocus={() => prefetchGameImages(g.type, prefetchedRef.current)}
              onClick={() => openDetails(g.type)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openDetails(g.type);
                }
              }}
              className="group relative flex h-full min-h-[235px] w-full cursor-pointer flex-col items-center justify-between overflow-visible rounded-[24px] px-2.5 pt-10 pb-4 text-center transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.985] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              style={{
                backgroundImage: `url(${HUB_UI_ASSETS.cardFrame})`,
                backgroundSize: '100% 100%',
                backgroundRepeat: 'no-repeat',
                filter: 'drop-shadow(0 16px 28px rgba(6, 2, 18, 0.78))',
              }}
            >
              {/* Soft royal inner spotlight behind oversized 3D icon */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-3 top-10 bottom-24 rounded-full bg-[radial-gradient(circle,rgba(168,85,247,0.34)_0%,rgba(251,191,36,0.14)_48%,transparent_76%)] blur-lg"
              />

              {/* Gold Ribbon Player Count Badge wrapped on top-left corner (matching mockup) */}
              <div
                dir="ltr"
                data-testid={`game-badge-${g.type}`}
                className="pointer-events-none absolute -left-[3px] top-4 z-10 flex h-[28px] min-w-[88px] items-center justify-start gap-1.5 pl-3 pr-4"
                style={{
                  backgroundImage: `url(${HUB_UI_ASSETS.badgeRibbon})`,
                  backgroundSize: '100% 100%',
                  backgroundRepeat: 'no-repeat',
                  filter: 'drop-shadow(0 3px 6px rgba(0,0,0,0.45))',
                }}
              >
                <Users className="h-3.5 w-3.5 shrink-0 text-[#3b1c05]" aria-hidden="true" />
                <span className="whitespace-nowrap font-mono-num text-[10.5px] font-black leading-none text-[#2f1503]">
                  {badgeLabel}
                </span>
              </div>

              {/* Oversized 3D Game Icon */}
              <div className="relative z-10 flex min-h-0 w-full flex-1 items-center justify-center px-1 py-1">
                <img
                  src={g.iconUrl}
                  alt={g.title}
                  loading="eager"
                  decoding="async"
                  fetchPriority="high"
                  className="max-h-[168px] h-full w-full max-w-[94%] object-contain drop-shadow-[0_14px_20px_rgba(4,2,14,0.82)] transition-transform duration-200 group-hover:scale-105"
                  draggable={false}
                />
              </div>

              {/* Game Title + Wide Clean Gold Play Button */}
              <div className="relative z-10 mt-1.5 flex w-full shrink-0 flex-col items-center gap-2.5">
                <h2 className="w-full truncate font-display text-[17px] font-black leading-tight text-amber-200 drop-shadow-[0_2px_6px_rgba(0,0,0,0.92)]">
                  {g.title}
                </h2>

                <button
                  type="button"
                  data-testid={`game-play-btn-${g.type}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    openDetails(g.type);
                  }}
                  className="relative flex h-[40px] w-[82%] max-w-[148px] items-center justify-center text-[14px] font-black text-[#2a1203] transition-transform active:scale-95"
                  style={{
                    backgroundImage: `url(${HUB_UI_ASSETS.btnGoldPill})`,
                    backgroundSize: '100% 100%',
                    backgroundRepeat: 'no-repeat',
                    filter: 'drop-shadow(0 5px 12px rgba(0,0,0,0.55))',
                  }}
                >
                  <span>العب</span>
                </button>
              </div>
            </div>
          );
        })}
      </section>

      {/* Incoming Friend Challenges */}
      {incomingInvites.length > 0 && (
        <section className="space-y-2" data-testid="online-game-invites">
          <h2 className="flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>دعوات تحدي واردة ({incomingInvites.length})</span>
          </h2>
          {incomingInvites.map((inv) => (
            <div
              key={inv.id}
              className="studio-card flex items-center justify-between gap-2.5 rounded-2xl border border-amber-300/35 p-3"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Avatar src={inv.fromAvatar} name={inv.fromName} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-extrabold text-white">
                    تحدي {getGameTitle(inv.gameType)} من {inv.fromName}
                  </p>
                  <p className="text-[11px] text-amber-200/80">مباراة أونلاين فورية</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={busyKey === inv.id}
                  onClick={() =>
                    void (async () => {
                      setBusyKey(inv.id);
                      await onRespondInvite(inv.id, 'accepted');
                      setBusyKey(null);
                    })()
                  }
                  className="luxe-gold-btn inline-flex min-h-[34px] items-center gap-1 rounded-xl px-3 text-xs font-extrabold"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>قبول</span>
                </button>
                <button
                  type="button"
                  disabled={busyKey === inv.id}
                  onClick={() =>
                    void (async () => {
                      setBusyKey(inv.id);
                      await onRespondInvite(inv.id, 'declined');
                      setBusyKey(null);
                    })()
                  }
                  aria-label="رفض الدعوة"
                  className="inline-flex min-h-[34px] w-9 items-center justify-center rounded-xl bg-rose-500/20 text-rose-200 hover:bg-rose-500/30"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Your Active Online Matches */}
      {myOnlineGames.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-extrabold text-emerald-300">
            مبارياتك الحالية ({myOnlineGames.length})
          </h2>
          {myOnlineGames.map((game) => (
            <div
              key={game.id}
              className="studio-card flex items-center justify-between gap-3 rounded-2xl border border-emerald-400/30 p-3"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-white">
                  {getGameTitle(game.gameType)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-300">
                  <Users className="ml-1 inline h-3 w-3 text-emerald-300" aria-hidden="true" />
                  <span className="font-mono-num">{game.players.length}</span> لاعبين ·{' '}
                  {game.status === 'waiting'
                    ? 'في الانتظار'
                    : game.currentTurnUid === currentUser.uid
                      ? 'دورك الآن!'
                      : 'جارية الآن'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenOnlineGame(game.id)}
                className="luxe-gold-btn inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl px-3.5 text-xs font-extrabold"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>دخول</span>
              </button>
            </div>
          ))}
        </section>
      )}

      {/* Open Public Online Tables */}
      {openOnlineGames.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-extrabold text-amber-300">
            طاولات بانتظار منافسين ({openOnlineGames.length})
          </h2>
          {openOnlineGames.map((game) => (
            <div
              key={game.id}
              className="studio-card flex items-center justify-between gap-3 rounded-2xl p-3"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-white">
                  {getGameTitle(game.gameType)} · {game.players[0]?.displayName}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  <Users className="ml-1 inline h-3 w-3 text-amber-300" aria-hidden="true" />
                  <span className="font-mono-num">
                    {game.players.length}/{game.gameType === 'chess' ? 2 : (game.maxPlayers ?? 4)}
                  </span>{' '}
                  لاعبين · انضمام فوري
                </p>
              </div>
              <button
                type="button"
                disabled={busyKey === game.id}
                onClick={() =>
                  void (async () => {
                    setBusyKey(game.id);
                    await onJoinOnlineGame(game.id);
                    setBusyKey(null);
                  })()
                }
                className="luxe-violet-btn min-h-[36px] shrink-0 rounded-xl px-3.5 text-xs font-extrabold text-white"
              >
                {busyKey === game.id ? <Loader2 className="h-4 w-4 animate-spin" /> : 'منافسة'}
              </button>
            </div>
          ))}
        </section>
      )}

      {/* Ongoing Room Matches (مباريات جارية) */}
      {ongoingRoomGames.length > 0 && onSpectateGame && (
        <section className="space-y-2" data-testid="ongoing-room-matches-section">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
              <Eye className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              <span>مباريات جارية ({ongoingRoomGames.length})</span>
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" aria-hidden="true" />
              <span>مباشر</span>
            </span>
          </div>
          {ongoingRoomGames.map(({ game, roomTitle, spectatorCount }) => {
            const amInGame = game.players.some((p) => p.uid === currentUser.uid);
            return (
              <div
                key={game.id}
                data-testid={`ongoing-room-match-${game.id}`}
                className="studio-card flex items-center justify-between gap-3 rounded-2xl border border-amber-300/35 p-3"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex -space-x-2 space-x-reverse shrink-0">
                    {game.players.slice(0, 3).map((p) => (
                      <span
                        key={p.uid}
                        className="inline-flex rounded-full ring-1 ring-amber-300/45"
                      >
                        <Avatar
                          src={p.avatarUrl}
                          name={p.displayName}
                          size="xs"
                          avatarFrameId={p.avatarFrame}
                        />
                      </span>
                    ))}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-white">
                      {getGameTitle(game.gameType)} · {roomTitle}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-300">
                      <span className="font-mono-num">{game.players.length}</span> لاعبين ·{' '}
                      {game.status === 'playing' ? 'مباشرة الآن' : 'في الانتظار'}
                      {spectatorCount > 0 ? ` · ${spectatorCount} مشاهد` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyKey === `watch_room_${game.id}`}
                  data-testid={`watch-ongoing-room-game-${game.id}`}
                  onClick={() =>
                    void (async () => {
                      setBusyKey(`watch_room_${game.id}`);
                      await onSpectateGame(game.id);
                      setBusyKey(null);
                    })()
                  }
                  className={
                    amInGame
                      ? 'luxe-gold-btn inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold'
                      : 'inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-xl border border-amber-300/45 bg-amber-500/20 px-3 text-xs font-extrabold text-amber-100 hover:bg-amber-500/30 disabled:opacity-50'
                  }
                >
                  {busyKey === `watch_room_${game.id}` ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : amInGame ? (
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  )}
                  <span>{amInGame ? 'عودة للعب' : 'مشاهدة'}</span>
                </button>
              </div>
            );
          })}
        </section>
      )}

      {/* Friends' Active Matches (Spectator Mode) */}
      {friendGames.length > 0 && onSpectateGame && (
        <section className="space-y-2" data-testid="friend-live-matches-section">
          <h2 className="flex items-center gap-1.5 text-xs font-extrabold text-sky-300">
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>مباريات الأصدقاء المباشرة ({friendGames.length})</span>
          </h2>
          {friendGames.map((game) => {
            const friendPlayer =
              game.players.find((p) => friendUidSet.has(p.uid)) ?? game.players[0];
            return (
              <div
                key={game.id}
                className="studio-card flex items-center justify-between gap-3 rounded-2xl border border-sky-400/30 p-3"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {friendPlayer && (
                    <Avatar
                      src={friendPlayer.avatarUrl}
                      name={friendPlayer.displayName}
                      size="sm"
                      isOnline
                    />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-white">
                      {getGameTitle(game.gameType)} · {friendPlayer?.displayName || 'صديق'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-300">
                      <span className="font-mono-num">{game.players.length}</span> لاعبين ·{' '}
                      {game.status === 'playing' ? 'مباشرة الآن' : 'في الانتظار'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyKey === `watch_${game.id}`}
                  data-testid={`watch-friend-game-${game.id}`}
                  onClick={() =>
                    void (async () => {
                      setBusyKey(`watch_${game.id}`);
                      await onSpectateGame(game.id);
                      setBusyKey(null);
                    })()
                  }
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-xl border border-sky-300/45 bg-sky-500/20 px-3 text-xs font-extrabold text-sky-100 hover:bg-sky-500/30 disabled:opacity-50"
                >
                  {busyKey === `watch_${game.id}` ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                  )}
                  <span>مشاهدة</span>
                </button>
              </div>
            );
          })}
        </section>
      )}

      {/* Game Details Bottom Sheet / Modal */}
      <GameDetailsModal
        game={selectedGame}
        currentUser={currentUser}
        busyAction={modalBusyAction}
        onClose={() => {
          if (!modalBusyAction) setSelectedGameType(null);
        }}
        onMatchmake={async (cfg) => {
          if (!selectedGame) return;
          setModalBusyAction('matchmake');
          try {
            await onMatchmake(selectedGame.type, cfg.maxPlayers, {
              ...(selectedGame.type === 'domino'
                ? { matchMode: cfg.matchMode, targetPoints: cfg.targetPoints }
                : {}),
              stakeCurrency: cfg.stakeCurrency,
              entryFee: cfg.entryFee,
            });
            setSelectedGameType(null);
          } finally {
            setModalBusyAction(null);
          }
        }}
        onChallengeFriend={(cfg) => {
          if (!selectedGame) return;
          setSelectedGameType(null);
          setChallengeContext({ gameType: selectedGame.type, config: cfg });
        }}
        onStartPractice={async (cfg) => {
          if (!selectedGame) return;
          setModalBusyAction('practice');
          try {
            await onStartPractice(
              selectedGame.type,
              cfg.maxPlayers,
              selectedGame.type === 'domino'
                ? { matchMode: cfg.matchMode, targetPoints: cfg.targetPoints }
                : undefined
            );
            setSelectedGameType(null);
          } finally {
            setModalBusyAction(null);
          }
        }}
      />

      {/* Friend Challenge Picker Modal */}
      {challengeContext && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="اختر صديقاً للتحدي"
          onClick={() => setChallengeContext(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] rounded-t-[28px] border-2 border-amber-300/50 bg-gradient-to-b from-[#2f1457] via-[#1b0938] to-[#0e0420] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[28px]"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-black text-amber-200">
                  تحدي صديق في {getGameTitle(challengeContext.gameType)}
                </h2>
                <p className="text-[11px] text-purple-100/80">
                  تُرسل دعوة فورية وتبدأ المباراة عند قبوله
                </p>
              </div>
              <button
                type="button"
                onClick={() => setChallengeContext(null)}
                aria-label="إغلاق"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 max-h-72 space-y-2 overflow-y-auto">
              {friends.length === 0 ? (
                <p className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-center text-xs text-purple-100/80">
                  لا توجد لديك صداقات مضافة حالياً. أضف أصدقاء من تبويب الأصدقاء لتحديهم مباشرة.
                </p>
              ) : (
                friends.map((friend) => (
                  <div
                    key={friend.uid}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-amber-300/20 bg-[#120626]/85 p-3"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar src={friend.avatarUrl} name={friend.displayName} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-white">
                          {friend.displayName}
                        </p>
                        <p className="text-[11px] text-purple-200/75">
                          {friend.isOnline ? 'متصل الآن' : 'غير متصل'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyKey === `ch_${friend.uid}`}
                      onClick={() =>
                        void (async () => {
                          const { gameType, config } = challengeContext;
                          setBusyKey(`ch_${friend.uid}`);
                          await onChallengeFriend(
                            gameType,
                            friend.uid,
                            config.maxPlayers,
                            {
                              ...(gameType === 'domino'
                                ? { matchMode: config.matchMode, targetPoints: config.targetPoints }
                                : {}),
                              stakeCurrency: config.stakeCurrency,
                              entryFee: config.entryFee,
                            }
                          );
                          setBusyKey(null);
                          setChallengeContext(null);
                        })()
                      }
                      className="luxe-gold-btn min-h-[36px] shrink-0 rounded-xl px-3.5 text-xs font-extrabold"
                    >
                      {busyKey === `ch_${friend.uid}` ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        'إرسال تحدي'
                      )}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {showMatchVoting && (
        <MatchVotingView
          currentUser={currentUser}
          onClose={() => setShowMatchVoting(false)}
          onUserUpdated={onUserUpdated}
          refreshSignal={matchVotingRefreshTick}
        />
      )}
    </div>
  );
}
