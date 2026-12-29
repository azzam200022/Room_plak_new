import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Crown,
  Eye,
  Loader2,
  Medal,
  Play,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { gameSoundFx } from '../three/soundFx';
import type {
  DominoMatchMode,
  GameLeagueSnapshot,
  OnlineGameInvite,
  RoomGameState,
  RoomGameType,
  UserProfile,
} from '../types';
import { fetchGameLeaguesApi } from '../services/apiClient';
import { formatLeagueCountdownAr } from '../utils/roomLeagueTime';
import { Avatar } from './Avatar';
import { GameEmblemSvg } from './GameEmblemSvg';
import { GameLeagueModal } from './GameLeagueModal';
import { RoyalTheaterGameCard } from './RoyalTheaterGameCard';
import {
  GameDetailsModal,
  type GameLaunchConfig,
  type HubGameMeta,
} from './GameDetailsModal';
import { MatchVotingView } from './MatchVotingView';

type LobbyFilterMode = 'all' | 'solo' | 'multi' | 'vip';

interface GamesHubOngoingRoomMatch {
  game: RoomGameState;
  roomId: string;
  roomTitle: string;
  spectatorCount: number;
}

interface GamesHubViewProps {
  currentUser: UserProfile;
  friends: UserProfile[];
  communityUsers?: UserProfile[];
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
  onOpenQuests?: () => void;
  onUserUpdated?: (user: UserProfile) => void;
  matchVotingRefreshTick?: number;
  gameLeagueRefreshTick?: number;
  openMatchVotingTick?: number;
}

export const HUB_GAMES: HubGameMeta[] = [
  {
    type: 'uno',
    title: 'أونو • صوتنا',
    shortDesc: '108 بطاقات بأجواء ملكية مع +2 و+4 وتغيير الاتجاه وصيحة أونو.',
    iconUrl: '/assets/games-hub/royal/uno.webp',
    playersBadge: '2–4 لاعبين',
    supportsFour: true,
  },
  {
    type: 'domino',
    title: 'الدومينو 3D',
    shortDesc: 'طقم 28 حجر دبل ستة كلاسيكي على طاولة لباد ثلاثية الأبعاد.',
    iconUrl: '/assets/games-hub/royal/domino.webp',
    playersBadge: '2–4 لاعبين',
    supportsFour: true,
  },
  {
    type: 'snakes_ladders',
    title: 'الحية والدرج 3D',
    shortDesc: 'رقعة 100 خانة بسلالم وثعابين منحوتة ونرد ثلاثي الأبعاد.',
    iconUrl: '/assets/games-hub/royal/snakes_ladders.webp',
    playersBadge: '2–4 لاعبين',
    supportsFour: true,
  },
  {
    type: 'chess',
    title: 'الشطرنج 3D',
    shortDesc: 'قطع ملكية عاجية وسوداء مذهّبة بقوانين كاملة ووقت حقيقي.',
    iconUrl: '/assets/games-hub/royal/chess.webp',
    playersBadge: 'لاعبان',
    supportsFour: false,
  },
  {
    type: 'shadow_threads',
    title: 'خيوط الظل',
    shortDesc: '5 حلقات ذهبية وجسور تضيق نحو الملاذ الأخير مع حركة عكس عقارب الساعة.',
    iconUrl: '/assets/aistudio/1798537081562_b137482d.jpg',
    playersBadge: '2–4 لاعبين',
    supportsFour: true,
  },
];

const GAME_MODE_META: Record<
  RoomGameType,
  { solo: boolean; multi: boolean; vip: boolean }
> = {
  uno: { solo: true, multi: true, vip: true },
  domino: { solo: true, multi: true, vip: true },
  snakes_ladders: { solo: true, multi: true, vip: false },
  chess: { solo: true, multi: false, vip: true },
  shadow_threads: { solo: true, multi: true, vip: true },
};

const FILTER_OPTIONS: Array<{ id: LobbyFilterMode; label: string; isVip?: boolean }> = [
  { id: 'all', label: 'الكل' },
  { id: 'solo', label: 'فردي' },
  { id: 'multi', label: 'جماعي' },
  { id: 'vip', label: 'VIP', isVip: true },
];

function getGameTitle(type: RoomGameType): string {
  return HUB_GAMES.find((g) => g.type === type)?.title ?? 'لعبة';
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

function TheaterCurtainsAndPodiumSvg({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative w-full overflow-hidden rounded-[26px] border border-[#d4af37]/40 bg-[radial-gradient(ellipse_at_50%_20%,rgba(98,38,158,0.52)_0%,rgba(51,18,86,0.95)_52%,rgba(19,6,34,0.99)_100%)] pt-9 pb-5 shadow-[0_18px_42px_rgba(4,1,16,0.78),inset_0_1px_0_rgba(255,235,168,0.22)]">
      {/* Real Illustrated Royal Theater Stage Backdrop (Curtains + Golden Trim + Circular Podium) */}
      <img
        src="/assets/games-hub/royal/stage.webp"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover object-bottom opacity-95"
      />

      {/* Soft dark vignette around outer edges to keep focus strictly on the center */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(ellipse_at_50%_46%,transparent_34%,rgba(16,5,30,0.48)_100%)]"
      />

      {/* Warm Central Spotlight Cones Behind the Active Card ONLY */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 mx-auto h-[88%] w-[240px] sm:w-[270px] bg-[radial-gradient(ellipse_at_50%_42%,rgba(255,232,148,0.26)_0%,rgba(212,175,55,0.08)_46%,transparent_76%)] blur-xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-3 left-1/2 z-10 h-[78%] w-[160px] -translate-x-1/2 bg-[conic-gradient(from_180deg_at_50%_0%,transparent_152deg,rgba(255,238,176,0.18)_176deg,rgba(255,246,204,0.28)_180deg,rgba(255,238,176,0.18)_184deg,transparent_208deg)] blur-md"
      />

      {/* Main Horizontal Cards Carousel Layer */}
      <div className="relative z-20 w-full">
        {children}
      </div>
    </div>
  );
}

export function GamesHubView({
  currentUser,
  friends,
  communityUsers = [],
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
  onOpenQuests,
  onUserUpdated,
  matchVotingRefreshTick = 0,
  gameLeagueRefreshTick = 0,
  openMatchVotingTick = 0,
}: GamesHubViewProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [selectedGameType, setSelectedGameType] = useState<RoomGameType | null>(null);
  const [showMatchVoting, setShowMatchVoting] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [filterMode, setFilterMode] = useState<LobbyFilterMode>('all');
  const [featuredGameType, setFeaturedGameType] = useState<RoomGameType>('uno');
  const [gameLeagues, setGameLeagues] = useState<Partial<Record<RoomGameType, GameLeagueSnapshot>> | null>(null);
  const [leaguesLoading, setLeaguesLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLeaguesLoading(true);
    fetchGameLeaguesApi(currentUser.uid)
      .then((res) => {
        if (!cancelled && res.gameLeagues) {
          setGameLeagues(res.gameLeagues);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLeaguesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentUser.uid, gameLeagueRefreshTick]);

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
      shadow_threads: 0,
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

  // Honest real-time player rankings computed from communityUsers + currentUser
  const leaderboard = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const u of communityUsers) {
      if (u?.uid) map.set(u.uid, u);
    }
    map.set(currentUser.uid, currentUser);
    return Array.from(map.values())
      .sort((a, b) => {
        const scoreA = (a.level ?? 1) * 10000 + (a.userXp ?? 0);
        const scoreB = (b.level ?? 1) * 10000 + (b.userXp ?? 0);
        return scoreB - scoreA;
      });
  }, [communityUsers, currentUser]);

  const myRank = useMemo(() => {
    const idx = leaderboard.findIndex((u) => u.uid === currentUser.uid);
    return idx >= 0 ? idx + 1 : 1;
  }, [leaderboard, currentUser.uid]);

  const filteredGames = useMemo(() => {
    if (filterMode === 'all') return HUB_GAMES;
    return HUB_GAMES.filter((g) => GAME_MODE_META[g.type][filterMode]);
  }, [filterMode]);

  // Ensure featuredGameType stays inside the filtered list
  useEffect(() => {
    if (!filteredGames.some((g) => g.type === featuredGameType) && filteredGames.length > 0) {
      setFeaturedGameType(filteredGames[0].type);
    }
  }, [filteredGames, featuredGameType]);

  const featuredIndex = useMemo(() => {
    const i = filteredGames.findIndex((g) => g.type === featuredGameType);
    return i >= 0 ? i : 0;
  }, [filteredGames, featuredGameType]);

  const heroGame = filteredGames[featuredIndex] ?? filteredGames[0] ?? HUB_GAMES[0];
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const scrollRafRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  }>({ active: false, startX: 0, startScrollLeft: 0, moved: false });

  const scrollToGame = (gameType: RoomGameType, behavior: ScrollBehavior = 'smooth') => {
    setFeaturedGameType(gameType);
    const container = carouselRef.current;
    const el = cardRefs.current[gameType];
    if (!container || !el) return;
    const cRect = container.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    const delta = eRect.left + eRect.width / 2 - (cRect.left + cRect.width / 2);
    container.scrollBy({ left: delta, behavior });
  };

  // Re-center active game whenever filter changes
  useEffect(() => {
    const first = filteredGames[0];
    if (!first) return;
    const targetType = filteredGames.some((g) => g.type === featuredGameType)
      ? featuredGameType
      : first.type;
    if (targetType !== featuredGameType) {
      setFeaturedGameType(targetType);
    }
    const id = window.requestAnimationFrame(() => {
      const container = carouselRef.current;
      const el = cardRefs.current[targetType];
      if (!container || !el) return;
      const cRect = container.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      const delta = eRect.left + eRect.width / 2 - (cRect.left + cRect.width / 2);
      container.scrollBy({ left: delta, behavior: 'auto' });
    });
    return () => window.cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterMode, filteredGames.length]);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  const handleCarouselScroll = () => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const container = carouselRef.current;
      if (!container || filteredGames.length === 0) return;
      const cRect = container.getBoundingClientRect();
      const centerX = cRect.left + cRect.width / 2;
      let closestType: RoomGameType | null = null;
      let minDist = Infinity;
      for (const g of filteredGames) {
        const el = cardRefs.current[g.type];
        if (!el) continue;
        const r = el.getBoundingClientRect();
        const dist = Math.abs(r.left + r.width / 2 - centerX);
        if (dist < minDist) {
          minDist = dist;
          closestType = g.type;
        }
      }
      if (closestType && closestType !== featuredGameType) {
        setFeaturedGameType(closestType);
      }
    });
  };

  const wheelLockRef = useRef<number>(0);

  const handleCarouselPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: 0,
      moved: false,
    };
  };

  const handleCarouselPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active || e.pointerType !== 'mouse') return;
    const dx = e.clientX - dragStateRef.current.startX;
    if (Math.abs(dx) > 10) {
      dragStateRef.current.moved = true;
    }
  };

  const handleCarouselPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const didMove = dragStateRef.current.moved;
    dragStateRef.current.active = false;
    if (didMove) {
      if (Math.abs(dx) >= 36 && filteredGames.length > 1) {
        // In RTL: dragging left (dx < 0) advances to next card (+1); dragging right (dx > 0) goes back (-1)
        const delta = dx < 0 ? 1 : -1;
        const targetIdx = Math.max(
          0,
          Math.min(filteredGames.length - 1, featuredIndex + delta)
        );
        if (targetIdx !== featuredIndex) {
          gameSoundFx.playUiTap();
          scrollToGame(filteredGames[targetIdx].type);
        }
      }
      window.setTimeout(() => {
        dragStateRef.current.moved = false;
      }, 60);
    }
  };

  const featuredIndexRef = useRef(featuredIndex);
  featuredIndexRef.current = featuredIndex;
  const filteredGamesRef = useRef(filteredGames);
  filteredGamesRef.current = filteredGames;

  useEffect(() => {
    const container = carouselRef.current;
    if (!container) return;
    const onWheel = (e: WheelEvent) => {
      const list = filteredGamesRef.current;
      if (list.length <= 1) return;
      const horizontalDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : 0;
      if (Math.abs(horizontalDelta) < 16) return;
      e.preventDefault();
      const now = Date.now();
      if (now < wheelLockRef.current) return;
      wheelLockRef.current = now + 380;
      const delta = horizontalDelta < 0 ? 1 : -1;
      const curIdx = featuredIndexRef.current;
      const targetIdx = Math.max(0, Math.min(list.length - 1, curIdx + delta));
      if (targetIdx !== curIdx) {
        gameSoundFx.playUiTap();
        scrollToGame(list[targetIdx].type);
      }
    };
    container.addEventListener('wheel', onWheel, { passive: false });
    return () => container.removeEventListener('wheel', onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stepCarousel = (delta: -1 | 1) => {
    if (filteredGames.length <= 1) return;
    const nextIdx =
      (featuredIndex + delta + filteredGames.length) % filteredGames.length;
    gameSoundFx.playUiTap();
    scrollToGame(filteredGames[nextIdx].type);
  };

  const selectedGame = useMemo(
    () => HUB_GAMES.find((g) => g.type === selectedGameType) ?? null,
    [selectedGameType]
  );

  const prefetchedRef = useRef<Set<RoomGameType>>(new Set());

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

  const getBadgeProps = (g: HubGameMeta) => {
    const liveCount = activePlayersByGame[g.type] ?? 0;
    const modeFallback =
      filterMode === 'solo'
        ? '1 ضد 1'
        : filterMode === 'multi' && g.supportsFour
          ? '2 ضد 2'
          : g.playersBadge;
    return {
      badgeText: liveCount > 0 ? `${liveCount} يلعبون` : modeFallback,
      isLiveCount: liveCount > 0,
      isVip: filterMode === 'vip' || g.type === 'shadow_threads',
    };
  };

  const heroBadge = getBadgeProps(heroGame);
  const heroModeTag =
    filterMode === 'solo' || !heroGame.supportsFour
      ? '1 ضد 1'
      : filterMode === 'multi'
        ? '2 ضد 2'
        : null;

  return (
    <div
      className="relative mx-auto flex min-h-full w-full flex-1 flex-col gap-3 overflow-x-hidden pb-2"
      data-testid="games-hub-view"
      dir="rtl"
    >
      {/* Subtle brushed-gold side frame accents matching the Royal Theater brief */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-y-[56px] left-1.5 z-0 w-[1px] bg-gradient-to-b from-transparent via-[#d4af37]/30 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-y-[56px] right-1.5 z-0 w-[1px] bg-gradient-to-b from-transparent via-[#d4af37]/30 to-transparent"
      />

      {/* 1. Slim Seasonal Voting Banner */}
      <button
        type="button"
        data-testid="open-match-voting-card"
        onClick={() => {
          gameSoundFx.unlock();
          gameSoundFx.playUiTap();
          setShowMatchVoting(true);
        }}
        className="group relative flex w-full shrink-0 items-center justify-between gap-3 overflow-hidden rounded-2xl border-[1.5px] border-[#d4af37]/75 bg-[linear-gradient(135deg,#3f1b68_0%,#291049_55%,#1d0a37_100%)] px-3.5 py-2.5 text-right shadow-[0_10px_24px_rgba(4,1,16,0.55),inset_0_1px_0_rgba(255,235,168,0.28)] transition-transform active:scale-[0.99]"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#f5d576]/60 bg-[linear-gradient(180deg,#5d2b91_0%,#2c104c_100%)] shadow-inner">
            <Trophy className="h-5 w-5 text-[#fae088] drop-shadow-[0_2px_6px_rgba(245,198,84,0.55)]" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate font-display text-[15px] font-black text-[#f8de8d]">
              تصويت الموسم
            </h2>
            <p className="truncate text-[10.5px] font-bold text-purple-100/80">
              شجّع فريقك المفضل واربح الجواهر
            </p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#f5d576]/55 bg-[#1b0a33]/80 px-3 py-1.5 text-xs font-black text-[#fde69e] transition-colors group-hover:bg-[#d4af37]/20">
          <span>ادخل</span>
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </button>

      {/* 2. Compact Per-Game League Strip (updates dynamically with the centered game) */}
      {(() => {
        const activeLeague = gameLeagues?.[heroGame.type] ?? null;
        const activeCountdown = formatLeagueCountdownAr(activeLeague?.config.roundEndsAt);
        const myLeagueRank = activeLeague?.myEntry?.rank ?? null;
        const leagueTitle = activeLeague?.config.title ?? `دوري ${heroGame.title}`;
        return (
          <div className="flex w-full shrink-0 items-center justify-center">
            <button
              type="button"
              data-testid="open-games-leaderboard-btn"
              onClick={() => {
                gameSoundFx.unlock();
                gameSoundFx.playUiTap();
                setShowLeaderboard(true);
              }}
              className="inline-flex max-w-full items-center gap-2 rounded-full border border-[#d4af37]/65 bg-[linear-gradient(180deg,#44206e_0%,#281047_100%)] px-4 py-1.5 text-xs font-extrabold text-[#fae39a] shadow-[0_6px_16px_rgba(4,1,16,0.5)] transition-transform hover:border-[#f5d882] active:scale-95"
            >
              <Medal className="h-4 w-4 shrink-0 text-[#f5c84c]" aria-hidden="true" />
              <span className="truncate">{leagueTitle}</span>
              <span className="text-[#d4af37]/60">•</span>
              <span className="font-mono-num shrink-0 tabular-nums text-amber-100">
                {myLeagueRank ? `ترتيبك #${myLeagueRank}` : 'انضم'}
              </span>
              {activeCountdown && (
                <>
                  <span className="hidden text-[#d4af37]/60 sm:inline">•</span>
                  <span className="hidden shrink-0 text-[10.5px] font-bold text-purple-100/80 sm:inline">
                    {activeCountdown}
                  </span>
                </>
              )}
              <ChevronLeft className="h-3.5 w-3.5 shrink-0 text-[#f5d576]" aria-hidden="true" />
            </button>
          </div>
        );
      })()}

      {/* 3. Main Royal Theater Stage (Horizontal Scrollable Deck + Podium) */}
      <section aria-label="المسرح الملكي للألعاب" data-testid="games-hub-royal-stage">
        <TheaterCurtainsAndPodiumSvg>
          <div className="flex w-full items-center gap-1 px-1 sm:gap-2 sm:px-2">
            {/* Outer-edge previous button (RTL right edge) */}
            {filteredGames.length > 1 && (
              <button
                type="button"
                aria-label="اللعبة السابقة"
                data-testid="carousel-prev-btn"
                onClick={() => stepCarousel(-1)}
                className="z-30 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#d4af37]/60 bg-[#1b0933]/90 text-[#f8de8c] shadow-lg backdrop-blur-sm transition-transform hover:border-[#f8de8c] active:scale-90 sm:h-9 sm:w-9"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            {/* Horizontal Scroll-Snap Cards Track (stops strictly on next/prev card) */}
            <div
              ref={carouselRef}
              onScroll={handleCarouselScroll}
              onPointerDown={handleCarouselPointerDown}
              onPointerMove={handleCarouselPointerMove}
              onPointerUp={handleCarouselPointerUp}
              onPointerLeave={handleCarouselPointerUp}
              data-testid="games-horizontal-carousel"
              className="no-scrollbar flex min-w-0 flex-1 cursor-grab snap-x snap-mandatory items-center gap-1 overflow-x-auto overflow-y-visible overscroll-x-contain px-[calc(50%-101px)] py-2 active:cursor-grabbing sm:gap-2 sm:px-[calc(50%-108px)]"
            >
              {filteredGames.map((g) => {
                const isActive = g.type === heroGame.type;
                return (
                  <div
                    key={g.type}
                    ref={(el) => {
                      cardRefs.current[g.type] = el;
                    }}
                    className="shrink-0 snap-center snap-always"
                  >
                    <RoyalTheaterGameCard
                      gameType={g.type}
                      title={g.title}
                      iconUrl={g.iconUrl}
                      {...getBadgeProps(g)}
                      variant="hero"
                      isActive={isActive}
                      onHoverPrefetch={() => prefetchGameImages(g.type, prefetchedRef.current)}
                      onCardClick={() => {
                        if (dragStateRef.current.moved) return;
                        if (isActive) {
                          openDetails(g.type);
                        } else {
                          gameSoundFx.playUiTap();
                          scrollToGame(g.type);
                        }
                      }}
                      onPlayClick={() => {
                        if (dragStateRef.current.moved) return;
                        if (!isActive) {
                          scrollToGame(g.type);
                        }
                        openDetails(g.type);
                      }}
                    />
                  </div>
                );
              })}
            </div>

            {/* Outer-edge next button (RTL left edge) */}
            {filteredGames.length > 1 && (
              <button
                type="button"
                aria-label="اللعبة التالية"
                data-testid="carousel-next-btn"
                onClick={() => stepCarousel(1)}
                className="z-30 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#d4af37]/60 bg-[#1b0933]/90 text-[#f8de8c] shadow-lg backdrop-blur-sm transition-transform hover:border-[#f8de8c] active:scale-90 sm:h-9 sm:w-9"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </TheaterCurtainsAndPodiumSvg>

        {/* Active / Stopped-On Game Strip */}
        <div
          data-testid="active-game-strip"
          className="mt-2.5 flex w-full flex-col gap-2 rounded-2xl border-[1.5px] border-[#d4af37]/75 bg-[linear-gradient(135deg,#3f1b68_0%,#291049_58%,#190831_100%)] p-3 shadow-[0_10px_26px_rgba(4,1,16,0.6),inset_0_1px_0_rgba(255,235,168,0.25)]"
        >
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#f5d576]/45 bg-[#190831]/90 p-1 shadow-inner">
                {heroGame.type === 'shadow_threads' ? (
                  <GameEmblemSvg type="shadow_threads" className="h-10 w-10" />
                ) : (
                  <img
                    src={heroGame.iconUrl}
                    alt={heroGame.title}
                    draggable={false}
                    className="h-10 w-10 object-contain"
                  />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3
                    data-testid="active-game-strip-title"
                    className="truncate font-display text-[15px] font-black leading-none text-[#fae292]"
                  >
                    {heroGame.title}
                  </h3>
                  {heroModeTag && (
                    <span
                      data-testid="active-game-strip-mode"
                      className="inline-flex shrink-0 items-center rounded-full border border-[#f5d576]/55 bg-amber-500/20 px-2 py-0.5 text-[10px] font-black text-[#fff0b8]"
                    >
                      {heroModeTag}
                    </span>
                  )}
                </div>
                <p className="mt-1 line-clamp-1 text-[11px] font-bold text-purple-100/80">
                  {heroGame.shortDesc}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                aria-label="عرض دوري اللعبة"
                data-testid="active-game-strip-league-btn"
                onClick={() => {
                  gameSoundFx.unlock();
                  gameSoundFx.playUiTap();
                  setShowLeaderboard(true);
                }}
                className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-[#d4af37]/55 bg-[#1b0933]/90 px-2.5 text-[11px] font-black text-[#fae292] transition-colors hover:border-[#fae292] active:scale-95"
              >
                <Trophy className="h-3.5 w-3.5 text-[#f5c84c]" aria-hidden="true" />
                <span className="font-mono-num tabular-nums">
                  {gameLeagues?.[heroGame.type]?.myEntry?.rank
                    ? `#${gameLeagues[heroGame.type]!.myEntry!.rank}`
                    : 'دوري'}
                </span>
              </button>
              <button
                type="button"
                data-testid="active-game-strip-play-btn"
                onClick={() => openDetails(heroGame.type)}
                className="inline-flex min-h-[40px] min-w-[70px] shrink-0 items-center justify-center rounded-xl border border-[#fff2bd]/80 bg-[linear-gradient(180deg,#fce694_0%,#e2b444_52%,#b87d1a_100%)] px-3.5 text-xs font-black text-[#2a1302] shadow-[0_6px_14px_rgba(0,0,0,0.48),inset_0_1px_0_rgba(255,255,255,0.6)] transition-transform hover:brightness-105 active:scale-95"
              >
                العب
              </button>
            </div>
          </div>

          {/* Position indicator dots + counter */}
          {filteredGames.length > 1 && (
            <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2">
              <div className="flex items-center gap-1.5">
                {filteredGames.map((g) => {
                  const active = g.type === heroGame.type;
                  return (
                    <button
                      key={g.type}
                      type="button"
                      aria-label={g.title}
                      onClick={() => {
                        gameSoundFx.playUiTap();
                        scrollToGame(g.type);
                      }}
                      className={`h-1.5 rounded-full transition-all ${
                        active ? 'w-6 bg-[#f2cd6d]' : 'w-2 bg-white/25 hover:bg-white/45'
                      }`}
                    />
                  );
                })}
              </div>
              <span
                dir="ltr"
                data-testid="active-game-strip-counter"
                className="font-mono-num text-[10.5px] font-extrabold text-[#fae292]/90 tabular-nums [unicode-bidi:isolate]"
              >
                {featuredIndex + 1} / {filteredGames.length}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* 5. Quick Filter Bar (الكل • فردي • جماعي • VIP) */}
      <nav
        aria-label="تصفية الألعاب"
        data-testid="games-hub-filter-bar"
        className="mt-auto flex w-full shrink-0 items-center justify-between gap-1 rounded-full border-[1.5px] border-[#d4af37]/60 bg-[#1e0b38]/92 p-1 shadow-[0_8px_20px_rgba(4,1,16,0.6),inset_0_1px_0_rgba(255,235,168,0.16)]"
      >
        {FILTER_OPTIONS.map((opt) => {
          const active = filterMode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              data-testid={`games-filter-${opt.id}`}
              onClick={() => {
                gameSoundFx.playUiTap();
                setFilterMode(opt.id);
              }}
              className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-full px-2 text-xs font-black transition-all active:scale-95 ${
                active
                  ? 'border border-[#fff3c2]/90 bg-[linear-gradient(180deg,#fff0b3_0%,#eac359_42%,#c99224_100%)] text-[#2a1202] shadow-[0_4px_14px_rgba(212,175,55,0.45),inset_0_1px_0_rgba(255,255,255,0.75)]'
                  : 'text-purple-100/82 hover:text-amber-200'
              }`}
            >
              {opt.isVip && <Crown className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{opt.label}</span>
            </button>
          );
        })}
      </nav>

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

      {/* Independent Per-Game League Modal */}
      <GameLeagueModal
        isOpen={showLeaderboard}
        initialGameType={heroGame.type}
        leagues={gameLeagues}
        loading={leaguesLoading}
        currentUser={currentUser}
        onClose={() => setShowLeaderboard(false)}
        onOpenQuests={onOpenQuests}
      />

      {/* Game Details Bottom Sheet / Modal */}
      <GameDetailsModal
        game={selectedGame}
        currentUser={currentUser}
        busyAction={modalBusyAction}
        preferredPlayers={
          filterMode === 'multi' && selectedGame?.supportsFour ? 4 : 2
        }
        modeLabelHint={
          filterMode === 'solo' || filterMode === 'multi' ? filterMode : undefined
        }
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
