import { Component, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Camera,
  ChevronDown,
  ChevronUp,
  Coins,
  Crown,
  Dices,
  Flag,
  Headphones,
  Hourglass,
  Loader2,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { RoomGameState, RoomGameType, RoomSeat, UserProfile } from '../types';
import { gameSoundFx } from '../three/soundFx';
import {
  computeExactLegalChessMoves,
  type ChessBoardSnapshot,
} from '../utils/chessLegalMoves';
import { formatUserCoins } from '../utils/ownerPrivileges';
import { Avatar } from './Avatar';
import {
  ThreeGameStage,
  type CameraPreset,
  type SceneClickAction,
} from './ThreeGameStage';

class WebGLSafeBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; resetKey: number }
> {
  state = { hasError: false, resetKey: 0 };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    // Prevent 3D scene runtime errors from crashing the game controls
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#090814] p-6 text-center">
          <p className="text-sm font-bold text-amber-200">
            تعذر عرض المشهد ثلاثي الأبعاد على هذا المتصفح حالياً
          </p>
          <button
            type="button"
            onClick={() => this.setState((s) => ({ hasError: false, resetKey: s.resetKey + 1 }))}
            className="luxe-gold-btn min-h-[42px] rounded-xl px-5 text-xs font-extrabold"
          >
            إعادة المحاولة
          </button>
        </div>
      );
    }
    return <div key={this.state.resetKey} className="h-full w-full">{this.props.children}</div>;
  }
}

interface DominoTileItem {
  id: string;
  a: number;
  b: number;
}

interface UnoCardItem {
  id: string;
  color: 'red' | 'yellow' | 'green' | 'blue' | 'wild';
  value: string;
}

export interface GamePlayArenaOverlayProps {
  game: RoomGameState;
  currentUser: UserProfile;
  contextTitle?: string;
  mySeat?: RoomSeat | null;
  friends?: UserProfile[];
  wsReady?: boolean;
  onToggleMic?: () => void;
  onCloseView: () => void;
  onJoinGame: (gameId: string) => Promise<{ ok: boolean; error?: string }>;
  onStartGame: (gameId: string) => Promise<{ ok: boolean; error?: string }>;
  onStartPractice?: (gameId: string) => Promise<{ ok: boolean; error?: string }>;
  onPerformAction: (
    gameId: string,
    action: Record<string, unknown>
  ) => Promise<{ ok: boolean; error?: string }>;
  onCloseGame: (gameId: string) => Promise<void>;
  onInviteFriendToMatch?: (
    gameId: string,
    friendUid: string
  ) => Promise<{ ok: boolean; error?: string }>;
}

const GAME_TITLES: Record<RoomGameType, string> = {
  domino: 'الدومينو 3D',
  snakes_ladders: 'الحية والدرج 3D',
  chess: 'الشطرنج 3D',
  uno: 'أونو 3D',
};

const UNO_COLOR_STYLES: Record<
  'red' | 'yellow' | 'green' | 'blue' | 'wild',
  { bg: string; label: string }
> = {
  red: { bg: 'bg-rose-600 border-rose-300 text-white', label: 'أحمر' },
  yellow: { bg: 'bg-amber-400 border-amber-200 text-slate-950', label: 'أصفر' },
  green: { bg: 'bg-emerald-600 border-emerald-300 text-white', label: 'أخضر' },
  blue: { bg: 'bg-sky-600 border-sky-300 text-white', label: 'أزرق' },
  wild: {
    bg: 'bg-gradient-to-br from-rose-600 via-amber-500 to-sky-600 border-white/60 text-white',
    label: 'جوكر',
  },
};

const SNL_PLAYER_STYLES: Record<
  string,
  { dot: string; ring: string; badge: string; avatarBg: string }
> = {
  red: {
    dot: 'from-rose-400 to-rose-600',
    ring: 'ring-rose-500',
    badge: 'bg-rose-600 text-white',
    avatarBg: 'bg-rose-500/20',
  },
  blue: {
    dot: 'from-sky-400 to-blue-600',
    ring: 'ring-sky-500',
    badge: 'bg-blue-600 text-white',
    avatarBg: 'bg-sky-500/20',
  },
  green: {
    dot: 'from-emerald-400 to-emerald-600',
    ring: 'ring-emerald-500',
    badge: 'bg-emerald-600 text-white',
    avatarBg: 'bg-emerald-500/20',
  },
  yellow: {
    dot: 'from-amber-300 to-amber-500',
    ring: 'ring-amber-400',
    badge: 'bg-amber-400 text-[#090814]',
    avatarBg: 'bg-amber-400/20',
  },
};

const SNL_PIP_COORDS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [26, 26],
    [50, 50],
    [74, 74],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [26, 26],
    [74, 26],
    [50, 50],
    [26, 74],
    [74, 74],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

const DIE_3D_TARGET_ROT: Record<number, [number, number]> = {
  1: [0, 0],
  2: [-90, 0],
  3: [0, -90],
  4: [0, 90],
  5: [90, 0],
  6: [0, 180],
};

function DieFaceGraphic({
  value,
  rolling,
  size = 'md',
}: {
  value: number;
  rolling: boolean;
  size?: 'xs' | 'sm' | 'md';
}) {
  const clamped = Math.min(6, Math.max(1, Math.round(value)));
  const [rotX, rotY] = DIE_3D_TARGET_ROT[clamped] ?? [0, 0];
  const cubePx = size === 'xs' ? 24 : size === 'sm' ? 30 : 42;
  const half = cubePx / 2;
  const radiusClass = size === 'xs' ? 'rounded-[6px]' : size === 'sm' ? 'rounded-[8px]' : 'rounded-[11px]';

  const faces: Array<{ faceVal: number; transform: string; bg: string }> = [
    {
      faceVal: 1,
      transform: `rotateY(0deg) translateZ(${half}px)`,
      bg: 'linear-gradient(145deg, #ffffff 0%, #f4edff 100%)',
    },
    {
      faceVal: 6,
      transform: `rotateY(180deg) translateZ(${half}px)`,
      bg: 'linear-gradient(145deg, #f8f3ff 0%, #e6d7fa 100%)',
    },
    {
      faceVal: 3,
      transform: `rotateY(90deg) translateZ(${half}px)`,
      bg: 'linear-gradient(145deg, #efe6ff 0%, #d4bff6 100%)',
    },
    {
      faceVal: 4,
      transform: `rotateY(-90deg) translateZ(${half}px)`,
      bg: 'linear-gradient(145deg, #f3ebff 0%, #dbc8f8 100%)',
    },
    {
      faceVal: 2,
      transform: `rotateX(90deg) translateZ(${half}px)`,
      bg: 'linear-gradient(145deg, #ffffff 0%, #ede2ff 100%)',
    },
    {
      faceVal: 5,
      transform: `rotateX(-90deg) translateZ(${half}px)`,
      bg: 'linear-gradient(145deg, #e7dafc 0%, #c8b0f0 100%)',
    },
  ];

  return (
    <div
      style={{
        width: `${cubePx}px`,
        height: `${cubePx}px`,
        perspective: `${cubePx * 5.5}px`,
      }}
      className="relative flex shrink-0 items-center justify-center select-none"
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          transformStyle: 'preserve-3d',
          transform: 'rotateX(-18deg) rotateY(22deg)',
        }}
      >
        <div
          className={rolling ? 'animate-die-3d' : ''}
          style={{
            width: '100%',
            height: '100%',
            transformStyle: 'preserve-3d',
          }}
        >
          <div
            style={{
              width: '100%',
              height: '100%',
              transformStyle: 'preserve-3d',
              transform: `rotateX(${rotX}deg) rotateY(${rotY}deg)`,
              transition: 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {faces.map(({ faceVal, transform, bg }) => {
              const pips = SNL_PIP_COORDS[faceVal] ?? SNL_PIP_COORDS[6];
              return (
                <div
                  key={faceVal}
                  style={{
                    transform,
                    background: bg,
                    backfaceVisibility: 'hidden',
                  }}
                  className={`absolute inset-0 ${radiusClass} border border-amber-300/65 p-[12%] shadow-[inset_0_0_6px_rgba(88,28,135,0.22)]`}
                >
                  <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
                    {pips.map(([cx, cy], idx) => (
                      <circle
                        key={idx}
                        cx={cx}
                        cy={cy}
                        r={faceVal === 1 ? 14 : 11}
                        fill={faceVal === 1 ? '#e11d48' : '#d97706'}
                      />
                    ))}
                  </svg>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

// Exact legal chess moves imported from ../utils/chessLegalMoves

function getDominoPlayableSidesClient(
  tile: DominoTileItem,
  leftEnd: number | null,
  rightEnd: number | null
): Array<'left' | 'right'> {
  if (leftEnd === null || rightEnd === null) return ['right'];
  const sides: Array<'left' | 'right'> = [];
  if (tile.a === leftEnd || tile.b === leftEnd) sides.push('left');
  if (tile.a === rightEnd || tile.b === rightEnd) sides.push('right');
  return sides;
}

export function GamePlayArenaOverlay({
  game,
  currentUser,
  contextTitle,
  mySeat,
  friends = [],
  wsReady = true,
  onToggleMic,
  onCloseView,
  onJoinGame,
  onStartGame,
  onStartPractice,
  onPerformAction,
  onCloseGame,
  onInviteFriendToMatch,
}: GamePlayArenaOverlayProps) {
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('angled');
  const [presetVersion, setPresetVersion] = useState(0);
  const [sfxMuted, setSfxMuted] = useState(() => gameSoundFx.isMuted());
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [hudInsets, setHudInsets] = useState<{ top: number; bottom: number }>({
    top: 112,
    bottom: 104,
  });
  const topHudRef = useRef<HTMLElement | null>(null);
  const bottomDockRef = useRef<HTMLDivElement | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    const measure = () => {
      const topH = topHudRef.current?.getBoundingClientRect().height ?? 0;
      const bottomH = bottomDockRef.current?.getBoundingClientRect().height ?? 0;
      setHudInsets((prev) => {
        const nextTop = Math.round(topH);
        const nextBottom = Math.round(bottomH);
        if (prev.top === nextTop && prev.bottom === nextBottom) return prev;
        return { top: nextTop, bottom: nextBottom };
      });
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    if (topHudRef.current) ro.observe(topHudRef.current);
    if (bottomDockRef.current) ro.observe(bottomDockRef.current);
    return () => ro.disconnect();
  }, [game.status, game.gameType, dockCollapsed, errorMsg]);

  // Chess local interaction state
  const [selectedSquare, setSelectedSquare] = useState<[number, number] | null>(null);
  const [pendingPromotionMove, setPendingPromotionMove] = useState<{
    from: [number, number];
    to: [number, number];
  } | null>(null);

  // Domino local selection state (when a tile matches both ends)
  const [selectedDominoTile, setSelectedDominoTile] = useState<DominoTileItem | null>(null);

  // UNO wild color chooser state
  const [pendingWildCard, setPendingWildCard] = useState<UnoCardItem | null>(null);

  // Friend quick-invite dropdown inside online waiting lobby
  const [showInvitePicker, setShowInvitePicker] = useState(false);
  const [invitedSet, setInvitedSet] = useState<Record<string, boolean>>({});
  const [floatingReactions, setFloatingReactions] = useState<
    Array<{ id: number; emoji: string; leftPct: number }>
  >([]);
  const reactionIdRef = useRef(0);

  const triggerReaction = (emoji: string) => {
    const id = ++reactionIdRef.current;
    const leftPct = 18 + ((id * 19) % 64);
    setFloatingReactions((prev) => [...prev.slice(-8), { id, emoji, leftPct }]);
    window.setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((item) => item.id !== id));
    }, 1800);
  };

  const prevUpdatedAtRef = useRef<number>(game.updatedAt);
  const lastSnlMoveTsRef = useRef<number>(
    (game.state as { lastMove?: { timestamp?: number } | null })?.lastMove?.timestamp ?? 0
  );
  const lastSnlSfxMoveTsRef = useRef<number>(
    (game.state as { lastMove?: { timestamp?: number } | null })?.lastMove?.timestamp ?? 0
  );
  const [snakesAnimLocked, setSnakesAnimLocked] = useState(false);
  const [dieVisualSpinning, setDieVisualSpinning] = useState(false);
  const [snlSecondsLeft, setSnlSecondsLeft] = useState<number | null>(null);
  const [snlTimerProgress, setSnlTimerProgress] = useState<number>(1);
  const [snlRollByUid, setSnlRollByUid] = useState<Record<string, number>>({});

  const snlLastMove = (
    game.state as {
      lastMove?: { uid?: string; roll?: number; timestamp?: number } | null;
    }
  )?.lastMove;
  const snlMoveTs = snlLastMove?.timestamp ?? 0;

  useEffect(() => {
    setSnlRollByUid({});
  }, [game.id]);

  // Lock Snakes & Ladders turn actions while die is spinning or pawn is stepping square-by-square
  useEffect(() => {
    if (game.gameType !== 'snakes_ladders' || game.status !== 'playing') {
      setSnakesAnimLocked(false);
      setDieVisualSpinning(false);
      return;
    }
    if (snlMoveTs && snlMoveTs !== lastSnlMoveTsRef.current) {
      lastSnlMoveTsRef.current = snlMoveTs;
      if (snlLastMove?.uid && typeof snlLastMove.roll === 'number') {
        const moverUid = snlLastMove.uid;
        const rolledVal = snlLastMove.roll;
        setSnlRollByUid((prev) => ({ ...prev, [moverUid]: rolledVal }));
      }
      setSnakesAnimLocked(true);
      setDieVisualSpinning(true);
      const dieTimer = window.setTimeout(() => setDieVisualSpinning(false), 1150);
      const safetyTimer = window.setTimeout(() => {
        setDieVisualSpinning(false);
        setSnakesAnimLocked(false);
      }, 6800);
      return () => {
        window.clearTimeout(dieTimer);
        window.clearTimeout(safetyTimer);
      };
    }
    return undefined;
  }, [game.gameType, game.status, snlMoveTs, snlLastMove?.uid, snlLastMove?.roll]);

  // Skew-free smooth live countdown display & ring progress for Snakes & Ladders turn timer
  useEffect(() => {
    if (game.gameType !== 'snakes_ladders' || game.status !== 'playing') {
      setSnlSecondsLeft(null);
      setSnlTimerProgress(1);
      return;
    }
    const st = game.state as {
      turnStartsAt?: number;
      turnDurationMs?: number;
      turnDeadlineAt?: number;
    };
    const syncPerf = performance.now();
    const refServerNow = game.updatedAt || Date.now();
    const turnStartsAt = st.turnStartsAt ?? refServerNow;
    const turnDurationMs = Math.max(250, st.turnDurationMs ?? 15000);
    const turnDeadlineAt = st.turnDeadlineAt ?? (turnStartsAt + turnDurationMs);
    const localStartPerf = syncPerf + Math.max(0, turnStartsAt - refServerNow);
    const localDeadlinePerf = syncPerf + Math.max(0, turnDeadlineAt - refServerNow);

    let rafId = 0;
    let lastShownSec: number | null = null;
    const updateTick = () => {
      const perfNow = performance.now();
      if (perfNow < localStartPerf) {
        if (lastShownSec !== Math.ceil(turnDurationMs / 1000)) {
          lastShownSec = Math.ceil(turnDurationMs / 1000);
          setSnlSecondsLeft(lastShownSec);
        }
        setSnlTimerProgress(1);
      } else {
        const remMs = Math.max(0, localDeadlinePerf - perfNow);
        const nextSec = Math.ceil(remMs / 1000);
        if (nextSec !== lastShownSec) {
          lastShownSec = nextSec;
          setSnlSecondsLeft(nextSec);
        }
        setSnlTimerProgress(Math.min(1, remMs / turnDurationMs));
      }
      rafId = window.requestAnimationFrame(updateTick);
    };
    rafId = window.requestAnimationFrame(updateTick);
    return () => window.cancelAnimationFrame(rafId);
  }, [game.gameType, game.status, game.updatedAt, game.currentTurnUid, game.state]);

  // Play tactile Web Audio sound effects on authoritative state updates
  useEffect(() => {
    if (game.updatedAt === prevUpdatedAtRef.current) return;
    prevUpdatedAtRef.current = game.updatedAt;
    setErrorMsg('');
    setSelectedSquare(null);
    setSelectedDominoTile(null);

    if (game.status === 'finished') {
      gameSoundFx.playVictory();
      return;
    }
    if (game.gameType === 'chess') {
      gameSoundFx.playChessMove();
    } else if (game.gameType === 'domino') {
      gameSoundFx.playDominoPlace();
    } else if (game.gameType === 'uno') {
      gameSoundFx.playCardSnap();
    } else if (game.gameType === 'snakes_ladders') {
      const lm = (game.state as { lastMove?: { transitionType?: string; timestamp?: number } | null }).lastMove;
      const moveTs = lm?.timestamp ?? 0;
      if (moveTs && moveTs !== lastSnlSfxMoveTsRef.current) {
        lastSnlSfxMoveTsRef.current = moveTs;
        if (lm?.transitionType === 'ladder') gameSoundFx.playLadderBoost();
        else if (lm?.transitionType === 'snake') gameSoundFx.playSnakeSlide();
        else gameSoundFx.playDiceRoll();
      }
    }
  }, [game.updatedAt, game.status, game.gameType, game.state]);

  const amInGame = game.players.some((p) => p.uid === currentUser.uid);
  const isPracticeMatch = game.players.some((p) => p.uid.startsWith('bot_practice_'));
  const isMyTurn = amInGame && game.currentTurnUid === currentUser.uid;
  const canRollSnakes = isMyTurn && !busy && !snakesAnimLocked;
  const maxPlayers = game.gameType === 'chess' ? 2 : 4;
  const currentTurnPlayer = game.players.find((p) => p.uid === game.currentTurnUid);

  // Chess exact legal targets (includes pin/check filter, en passant, castling)
  const chessLegalTargets = useMemo(() => {
    if (game.gameType !== 'chess' || !selectedSquare || !isMyTurn || game.status !== 'playing') {
      return [];
    }
    const st = game.state as unknown as ChessBoardSnapshot;
    return computeExactLegalChessMoves(st, selectedSquare[0], selectedSquare[1]);
  }, [game, selectedSquare, isMyTurn]);

  // Domino derived values
  const dominoSt = game.state as {
    hands?: Record<string, DominoTileItem[]>;
    handCounts?: Record<string, number>;
    boneyardCount?: number;
    leftEnd?: number | null;
    rightEnd?: number | null;
    lastEvent?: string;
    pipTotals?: Record<string, number>;
  };
  const myDominoHand = dominoSt.hands?.[currentUser.uid] ?? [];
  const selectedDominoSides = useMemo(() => {
    if (!selectedDominoTile) return [];
    return getDominoPlayableSidesClient(
      selectedDominoTile,
      dominoSt.leftEnd ?? null,
      dominoSt.rightEnd ?? null
    );
  }, [selectedDominoTile, dominoSt.leftEnd, dominoSt.rightEnd]);

  const hasAnyPlayableDomino = useMemo(
    () =>
      myDominoHand.some(
        (t) =>
          getDominoPlayableSidesClient(t, dominoSt.leftEnd ?? null, dominoSt.rightEnd ?? null)
            .length > 0
      ),
    [myDominoHand, dominoSt.leftEnd, dominoSt.rightEnd]
  );

  // UNO derived values
  const unoSt = game.state as {
    hands?: Record<string, UnoCardItem[]>;
    handCounts?: Record<string, number>;
    drawPileCount?: number;
    topCard?: UnoCardItem | null;
    activeColor?: 'red' | 'yellow' | 'green' | 'blue';
    direction?: 1 | -1;
    phase?: 'play_or_draw' | 'drawn_playable';
    drawnCardId?: string | null;
    unoCalledBy?: Record<string, boolean>;
    lastEvent?: string;
  };
  const myUnoHand = unoSt.hands?.[currentUser.uid] ?? [];
  const catchableUnoOpponent = useMemo(() => {
    if (game.gameType !== 'uno' || game.status !== 'playing' || !amInGame) return null;
    return (
      game.players.find(
        (p) =>
          p.uid !== currentUser.uid &&
          (unoSt.handCounts?.[p.uid] ?? 0) === 1 &&
          !unoSt.unoCalledBy?.[p.uid]
      ) ?? null
    );
  }, [game.gameType, game.status, game.players, amInGame, currentUser.uid, unoSt.handCounts, unoSt.unoCalledBy]);

  // Snakes & Ladders derived values
  const snlSt = game.state as {
    positions?: Record<string, number>;
    lastRoll?: number | null;
    lastEvent?: string;
    autoPlayByUid?: Record<string, boolean>;
  };
  const isMySnakesAuto = Boolean(snlSt.autoPlayByUid?.[currentUser.uid]);
  const isTurnPlayerAuto = Boolean(
    currentTurnPlayer &&
      (currentTurnPlayer.uid.startsWith('bot_practice_') ||
        snlSt.autoPlayByUid?.[currentTurnPlayer.uid])
  );
  const snlRankByUid = useMemo(() => {
    const pos = snlSt.positions ?? {};
    const ranks: Record<string, number> = {};
    for (const p of game.players) {
      const pSq = pos[p.uid] ?? 0;
      const ahead = game.players.filter((other) => (pos[other.uid] ?? 0) > pSq).length;
      ranks[p.uid] = ahead + 1;
    }
    return ranks;
  }, [game.players, snlSt.positions]);
  const snlBottomPlayer =
    (amInGame ? game.players.find((p) => p.uid === currentUser.uid) : game.players[0]) ??
    game.players[0];
  const snlTopOpponents = game.players
    .filter((p) => p.uid !== snlBottomPlayer?.uid)
    .slice(0, 3);

  const runAction = async (action: Record<string, unknown>) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await onPerformAction(game.id, action);
      if (!res.ok && res.error) setErrorMsg(res.error);
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  };

  const handleSceneClick = (action: SceneClickAction) => {
    if (busy || game.status !== 'playing' || !isMyTurn) return;

    if (action.kind === 'chess_square' && game.gameType === 'chess') {
      const st = game.state as { board: (string | null)[][]; turnColor: 'w' | 'b' };
      const myColor = game.players.find((p) => p.uid === currentUser.uid)?.color === 'black' ? 'b' : 'w';
      if (st.turnColor !== myColor) return;
      const clickedPiece = st.board[action.r]?.[action.c];

      if (selectedSquare) {
        const isLegal = chessLegalTargets.some(([lr, lc]) => lr === action.r && lc === action.c);
        if (isLegal) {
          const movingPiece = st.board[selectedSquare[0]]?.[selectedSquare[1]];
          const isPawnPromo =
            movingPiece &&
            movingPiece[1] === 'P' &&
            ((movingPiece[0] === 'w' && action.r === 0) ||
              (movingPiece[0] === 'b' && action.r === 7));
          if (isPawnPromo) {
            setPendingPromotionMove({ from: selectedSquare, to: [action.r, action.c] });
          } else {
            void runAction({
              type: 'move',
              from: selectedSquare,
              to: [action.r, action.c],
            });
          }
          setSelectedSquare(null);
          return;
        }
      }
      if (clickedPiece && clickedPiece[0] === myColor) {
        setSelectedSquare([action.r, action.c]);
      } else {
        setSelectedSquare(null);
      }
      return;
    }

    if (action.kind === 'domino_side' && game.gameType === 'domino' && selectedDominoTile) {
      void runAction({
        type: 'play_tile',
        tileId: selectedDominoTile.id,
        side: action.side,
      });
      setSelectedDominoTile(null);
      return;
    }

    if (action.kind === 'domino_draw' && game.gameType === 'domino') {
      if (!hasAnyPlayableDomino && (dominoSt.boneyardCount ?? 0) > 0) {
        void runAction({ type: 'draw' });
      }
      return;
    }

    if (action.kind === 'snakes_roll' && game.gameType === 'snakes_ladders') {
      if (snakesAnimLocked) return;
      void runAction({ type: 'roll' });
      return;
    }

    if (action.kind === 'uno_draw' && game.gameType === 'uno') {
      if (unoSt.phase !== 'drawn_playable') {
        void runAction({ type: 'draw_card' });
      }
    }
  };

  const handleDominoTileTap = (tile: DominoTileItem) => {
    if (!isMyTurn || busy) return;
    const sides = getDominoPlayableSidesClient(
      tile,
      dominoSt.leftEnd ?? null,
      dominoSt.rightEnd ?? null
    );
    if (sides.length === 0) {
      setErrorMsg('هذه القطعة لا تطابق طرفي السلسلة حالياً.');
      return;
    }
    if (sides.length === 1 || (dominoSt.leftEnd === null && dominoSt.rightEnd === null)) {
      void runAction({ type: 'play_tile', tileId: tile.id, side: sides[0] });
      setSelectedDominoTile(null);
    } else {
      // Fits both left and right ends — highlight both drop pads in 3D and show left/right quick buttons
      setSelectedDominoTile((prev) => (prev?.id === tile.id ? null : tile));
    }
  };

  const handleUnoCardTap = (card: UnoCardItem) => {
    if (!isMyTurn || busy) return;
    const playable =
      (unoSt.phase !== 'drawn_playable' || card.id === unoSt.drawnCardId) &&
      (card.color === 'wild' ||
        card.color === unoSt.activeColor ||
        card.value === unoSt.topCard?.value);
    if (!playable) {
      setErrorMsg('هذه البطاقة غير مطابقة للون أو الرمز الحالي.');
      return;
    }
    if (card.color === 'wild') {
      setPendingWildCard(card);
      return;
    }
    void runAction({ type: 'play_card', cardId: card.id });
  };

  const cycleCameraPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    setPresetVersion((v) => v + 1);
  };

  const handleToggleSfx = () => {
    const next = !sfxMuted;
    setSfxMuted(next);
    gameSoundFx.setMuted(next);
  };

  return (
    <div
      data-testid="game-play-arena-3d"
      className="fixed inset-0 z-[70] flex flex-col overflow-hidden bg-[#090814] text-white"
    >
      {/* Full-Viewport Interactive 3D WebGL Canvas */}
      <div className="relative flex-1 min-h-0">
        <WebGLSafeBoundary>
          <ThreeGameStage
            game={game}
            viewerUid={currentUser.uid}
            cameraPreset={cameraPreset}
            presetVersion={presetVersion}
            hudTopInset={hudInsets.top}
            hudBottomInset={game.status === 'playing' ? hudInsets.bottom : 0}
            selectedChessSquare={selectedSquare}
            chessLegalTargets={chessLegalTargets}
            selectedDominoTile={selectedDominoTile}
            dominoCanPlayLeft={selectedDominoSides.includes('left')}
            dominoCanPlayRight={selectedDominoSides.includes('right')}
            onSceneAction={handleSceneClick}
            onSnakesAnimationComplete={() => {
              setDieVisualSpinning(false);
              setSnakesAnimLocked(false);
            }}
          />
        </WebGLSafeBoundary>

        {/* Floating Quick Reactions */}
        {floatingReactions.length > 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-36 z-30 h-44 overflow-hidden">
            {floatingReactions.map((r) => (
              <span
                key={r.id}
                style={{ left: `${r.leftPct}%` }}
                className="animate-float-reaction absolute bottom-0 text-3xl drop-shadow-lg"
              >
                {r.emoji}
              </span>
            ))}
          </div>
        )}

        {/* Top Translucent Compact HUD */}
        <header
          ref={topHudRef}
          className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col gap-1.5 p-2 sm:p-2.5"
        >
          {!wsReady && (
            <div className="pointer-events-auto mx-auto rounded-xl border border-amber-300/40 bg-[#1B1638]/95 px-3 py-1 text-[11px] font-bold text-amber-200 shadow-lg">
              جاري إعادة مزامنة الاتصال اللحظي...
            </div>
          )}

          {game.gameType === 'snakes_ladders' ? (
            <>
              <div className="pointer-events-auto mx-auto flex w-full max-w-2xl items-center justify-between gap-2 rounded-2xl border border-white/12 bg-[#121633]/88 px-2.5 py-1.5 shadow-xl backdrop-blur-md">
                <button
                  type="button"
                  onClick={onCloseView}
                  data-testid="close-3d-arena-btn"
                  aria-label="تصغير شاشة اللعب"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-slate-100 transition-colors hover:bg-white/20"
                >
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>

                <div className="min-w-0 text-center">
                  <div className="flex items-center justify-center gap-1.5">
                    <Dices className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                    <p className="truncate font-display text-xs sm:text-sm font-black text-white">
                      لعبة الحية والدرج
                    </p>
                  </div>
                  <p className="truncate text-[9.5px] font-semibold text-indigo-200/80">
                    {isPracticeMatch
                      ? 'جولة تجريبية ضد البوت 3D'
                      : game.scope === 'room'
                        ? contextTitle || 'داخل الغرفة الصوتية'
                        : 'مباراة أونلاين 3D'}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <div
                    aria-label={`رصيد العملات ${formatUserCoins(currentUser)}`}
                    className="inline-flex h-10 w-10 shrink-0 flex-col items-center justify-center gap-0.5 rounded-full border border-amber-300/35 bg-[#1a1f44]/95 text-amber-200 shadow-inner"
                  >
                    <Coins className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                    <span className="max-w-[34px] truncate font-mono-num text-[9px] font-black leading-none">
                      {formatUserCoins(currentUser)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const order: CameraPreset[] = ['angled', 'top', 'close'];
                      const next = order[(order.indexOf(cameraPreset) + 1) % order.length];
                      cycleCameraPreset(next);
                    }}
                    aria-label="تغيير زاوية الكاميرا"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-amber-200 transition-colors hover:bg-white/20"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Slim Clear Top Opponent Strip: ONLY Avatar + Name + 3D Die */}
              {game.status !== 'waiting' && snlTopOpponents.length > 0 && (
                <div className="pointer-events-auto mx-auto flex w-full max-w-2xl items-center gap-2">
                  {snlTopOpponents.map((opp) => {
                    const isTurn = opp.uid === game.currentTurnUid && game.status === 'playing';
                    const pColor = opp.color ?? 'red';
                    const clrStyle = SNL_PLAYER_STYLES[pColor] ?? SNL_PLAYER_STYLES.red;
                    const oppDieVal =
                      snlRollByUid[opp.uid] ?? (isTurn ? (snlSt.lastRoll ?? 6) : 6);
                    const oppSpinning =
                      dieVisualSpinning && snlLastMove?.uid === opp.uid;
                    const singleOpp = snlTopOpponents.length === 1;

                    return (
                      <div
                        key={opp.uid}
                        className={`flex flex-1 min-w-0 items-center justify-between gap-2.5 rounded-2xl border backdrop-blur-md transition-all ${
                          singleOpp ? 'px-3.5 py-2' : 'px-2.5 py-1.5'
                        } ${
                          isTurn
                            ? 'border-emerald-400/85 bg-[#171f4b]/95 shadow-[0_0_20px_rgba(16,185,129,0.38)]'
                            : 'border-indigo-300/30 bg-[#151b40]/94 shadow-[0_6px_20px_rgba(4,6,22,0.68)]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div
                            className={`relative shrink-0 rounded-full p-0.5 ring-2 ${clrStyle.ring} ${clrStyle.avatarBg}`}
                          >
                            <Avatar src={opp.avatarUrl} name={opp.displayName} size="xs" />
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-gradient-to-br ${clrStyle.dot} ring-1 ring-[#151b40]`}
                            />
                          </div>
                          <span className="truncate text-xs font-black text-white drop-shadow-sm">
                            {opp.displayName}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center pl-0.5">
                          <DieFaceGraphic
                            value={oppDieVal}
                            rolling={oppSpinning}
                            size={singleOpp ? 'sm' : 'xs'}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-2xl border border-white/15 bg-[#0D0B1D]/82 px-3 py-2 shadow-xl">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300 border border-amber-300/30">
                    <Trophy className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-white">
                      {GAME_TITLES[game.gameType]}
                    </p>
                    <p className="truncate text-[10px] text-amber-200/85">
                      {isPracticeMatch
                        ? 'جولة تجريبية ضد البوت 3D'
                        : game.scope === 'room'
                          ? contextTitle || 'داخل الغرفة الصوتية'
                          : 'مباراة أونلاين مستقلة 3D'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {game.gameType !== 'chess' && (
                    <>
                      <div className="hidden sm:flex items-center gap-1 rounded-xl border border-white/10 bg-black/35 p-0.5">
                        {(['angled', 'top', 'close'] as const).map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => cycleCameraPreset(preset)}
                            className={`min-h-[30px] rounded-lg px-2 text-[10px] font-bold transition-colors ${
                              cameraPreset === preset
                                ? 'bg-amber-400 text-[#090814]'
                                : 'text-slate-300 hover:text-white'
                            }`}
                          >
                            {preset === 'angled' ? 'مائل' : preset === 'top' ? 'علوي' : 'مقرب'}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const order: CameraPreset[] = ['angled', 'top', 'close'];
                          const next = order[(order.indexOf(cameraPreset) + 1) % order.length];
                          cycleCameraPreset(next);
                        }}
                        aria-label="تغيير زاوية الكاميرا"
                        className="sm:hidden inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-amber-200"
                      >
                        <Camera className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={handleToggleSfx}
                    aria-label={sfxMuted ? 'تشغيل المؤثرات' : 'كتم المؤثرات'}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-slate-200"
                  >
                    {sfxMuted ? (
                      <VolumeX className="h-4 w-4 text-rose-300" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                    )}
                  </button>

                  {game.scope === 'room' && onToggleMic && (
                    <button
                      type="button"
                      onClick={onToggleMic}
                      aria-label="التحكم بمايك الغرفة"
                      className={`inline-flex h-9 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold ${
                        mySeat
                          ? mySeat.isMuted
                            ? 'border-rose-400/40 bg-rose-500/20 text-rose-200'
                            : 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                          : 'border-white/15 bg-white/10 text-slate-200'
                      }`}
                    >
                      {mySeat ? (
                        mySeat.isMuted ? (
                          <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                        )
                      ) : (
                        <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onCloseView}
                    data-testid="close-3d-arena-btn"
                    aria-label="تصغير شاشة اللعب"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Single Compact Turn & Players Strip */}
              {game.status !== 'waiting' && (
                <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#0D0B1D]/78 px-3 py-1.5 text-[11px]">
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {game.players.map((p) => {
                      const isTurn = p.uid === game.currentTurnUid && game.status === 'playing';
                      const extraMetric =
                        game.gameType === 'domino'
                          ? `${dominoSt.handCounts?.[p.uid] ?? 0} قطع`
                          : game.gameType === 'uno'
                            ? `${unoSt.handCounts?.[p.uid] ?? 0} بطاقة`
                            : p.color === 'white'
                              ? 'أبيض'
                              : 'أسود';
                      return (
                        <div
                          key={p.uid}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-2 py-1 whitespace-nowrap ${
                            isTurn
                              ? 'border-amber-400/70 bg-amber-400/20 text-amber-100'
                              : 'border-white/10 bg-white/[0.04] text-slate-300'
                          }`}
                        >
                          <Avatar src={p.avatarUrl} name={p.displayName} size="xs" />
                          <span className="font-bold">{p.displayName}</span>
                          <span className="font-mono-num text-[10px] opacity-85">· {extraMetric}</span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2">
                    {game.status === 'playing' && (
                      <span
                        className={`rounded-lg px-2 py-0.5 text-[10px] font-extrabold ${
                          isMyTurn
                            ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/45'
                            : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        {isMyTurn ? 'دورك الآن!' : `دور ${currentTurnPlayer?.displayName ?? 'المنافس'}`}
                      </span>
                    )}
                    <span className="hidden md:inline text-[10px] text-slate-400">
                      {game.gameType === 'chess'
                        ? 'زاوية علوية ثابتة · المس القطعة لتحريكها'
                        : 'اسحب لتدوير الكاميرا 360° · قرّب بالعجلة'}
                    </span>
                  </div>
                </div>
              )}
            </>
          )}
        </header>

        {/* Waiting Room Lobby Card (floating over live 3D board) */}
        {game.status === 'waiting' && (
          <div className="pointer-events-none absolute inset-x-0 top-20 z-20 flex justify-center px-3">
            <div className="pointer-events-auto w-full max-w-md rounded-3xl border border-amber-300/30 bg-[#120F28]/92 p-4 shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-extrabold text-white">
                    طاولة {GAME_TITLES[game.gameType]}
                  </h2>
                  <p className="mt-0.5 text-[11px] text-amber-200/85">
                    <Users className="inline h-3.5 w-3.5 ml-1" aria-hidden="true" />
                    <span className="font-mono-num">
                      {game.players.length}/{maxPlayers}
                    </span>{' '}
                    {game.gameType === 'chess'
                      ? 'لاعبين جاهزين · رقعة شطرنج ثابتة 3D'
                      : game.gameType === 'snakes_ladders'
                        ? 'لاعبين جاهزين · طاولة ثابتة وتغيير الزاوية من زر الكاميرا'
                        : 'لاعبين جاهزين · اسحب المشهد لتجربة الكاميرا 3D'}
                  </p>
                </div>
                {(game.hostUid === currentUser.uid || game.scope === 'online') && (
                  <button
                    type="button"
                    onClick={() => void onCloseGame(game.id).then(() => onCloseView())}
                    className="min-h-[34px] rounded-xl bg-rose-500/20 px-3 text-[11px] font-bold text-rose-200 hover:bg-rose-500/30"
                  >
                    إلغاء الطاولة
                  </button>
                )}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                {game.players.map((p) => (
                  <div
                    key={p.uid}
                    className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] px-2.5 py-2"
                  >
                    <Avatar src={p.avatarUrl} name={p.displayName} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">{p.displayName}</p>
                      <p className="text-[10px] text-amber-300">
                        {p.uid === game.hostUid ? 'المنشئ' : `اللاعب ${p.seat + 1}`}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {errorMsg && (
                <p className="mt-2 rounded-xl bg-rose-500/20 px-3 py-1.5 text-[11px] text-rose-200">
                  {errorMsg}
                </p>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                {!amInGame && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void (async () => {
                        setBusy(true);
                        const res = await onJoinGame(game.id);
                        setBusy(false);
                        if (!res.ok && res.error) setErrorMsg(res.error);
                      })()
                    }
                    className="luxe-gold-btn min-h-[44px] flex-1 rounded-2xl text-xs font-extrabold"
                  >
                    انضمام للطاولة
                  </button>
                )}

                {game.hostUid === currentUser.uid && (
                  <button
                    type="button"
                    disabled={busy || game.players.length < 2}
                    data-testid="start-3d-game-btn"
                    onClick={() =>
                      void (async () => {
                        setBusy(true);
                        const res = await onStartGame(game.id);
                        setBusy(false);
                        if (!res.ok && res.error) setErrorMsg(res.error);
                      })()
                    }
                    className="luxe-violet-btn inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl text-xs font-extrabold text-white disabled:opacity-45"
                  >
                    {busy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>
                      {game.players.length < 2
                        ? 'بانتظار انضمام منافس...'
                        : 'بدء المباراة الآن'}
                    </span>
                  </button>
                )}

                {game.hostUid === currentUser.uid &&
                  game.players.length < 2 &&
                  onStartPractice && (
                    <button
                      type="button"
                      disabled={busy}
                      data-testid="start-practice-bot-btn"
                      onClick={() =>
                        void (async () => {
                          setBusy(true);
                          const res = await onStartPractice(game.id);
                          setBusy(false);
                          if (!res.ok && res.error) setErrorMsg(res.error);
                        })()
                      }
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-emerald-400/45 bg-emerald-500/20 px-3 text-xs font-extrabold text-emerald-100 hover:bg-emerald-500/30 disabled:opacity-45"
                    >
                      <Bot className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                      <span>لعب تجريبي (ضد البوت)</span>
                    </button>
                  )}

                {game.scope === 'online' &&
                  onInviteFriendToMatch &&
                  friends.length > 0 &&
                  game.players.length < maxPlayers && (
                    <button
                      type="button"
                      onClick={() => setShowInvitePicker((v) => !v)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-amber-300/35 bg-amber-400/15 px-3 text-xs font-bold text-amber-200"
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      <span>دعوة صديق</span>
                    </button>
                  )}
              </div>

              {showInvitePicker && onInviteFriendToMatch && (
                <div className="mt-2.5 max-h-40 space-y-1.5 overflow-y-auto rounded-2xl border border-white/10 bg-black/35 p-2">
                  {friends
                    .filter((f) => !game.players.some((p) => p.uid === f.uid))
                    .map((friend) => (
                      <div
                        key={friend.uid}
                        className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] px-2.5 py-1.5"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar src={friend.avatarUrl} name={friend.displayName} size="xs" />
                          <span className="truncate text-xs font-bold">{friend.displayName}</span>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(invitedSet[friend.uid])}
                          onClick={() =>
                            void (async () => {
                              const r = await onInviteFriendToMatch(game.id, friend.uid);
                              if (r.ok) {
                                setInvitedSet((prev) => ({ ...prev, [friend.uid]: true }));
                              } else if (r.error) {
                                setErrorMsg(r.error);
                              }
                            })()
                          }
                          className="min-h-[30px] rounded-lg bg-amber-400 px-2.5 text-[10px] font-extrabold text-[#090814] disabled:opacity-50"
                        >
                          {invitedSet[friend.uid] ? 'تمت الدعوة' : 'دعوة'}
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Finished Celebration Overlay */}
        {game.status === 'finished' && (
          <div className="pointer-events-none absolute inset-x-0 top-24 z-20 flex justify-center px-3">
            <div className="pointer-events-auto w-full max-w-sm rounded-3xl border border-amber-300/45 bg-[#14102E]/94 p-4 text-center shadow-2xl">
              <Sparkles className="mx-auto h-7 w-7 text-amber-300" aria-hidden="true" />
              <h3 className="mt-1 font-display text-base font-extrabold text-amber-200">
                {game.winnerName ? `فاز ${game.winnerName}!` : 'انتهت المباراة بالتعادل'}
              </h3>
              {game.gameType === 'domino' && dominoSt.pipTotals && (
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  {game.players.map((p) => (
                    <span
                      key={p.uid}
                      className="rounded-xl bg-white/10 px-2.5 py-1 text-[11px] text-slate-200"
                    >
                      {p.displayName}: {dominoSt.pipTotals?.[p.uid] ?? 0} نقطة متبقية
                    </span>
                  ))}
                </div>
              )}
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void onCloseGame(game.id).finally(() => {
                      onCloseView();
                    })
                  }
                  className="luxe-gold-btn min-h-[44px] flex-1 rounded-2xl text-xs font-extrabold"
                >
                  إنهاء والعودة
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Bottom Collapsible Tactile Controls Dock */}
        {game.status === 'playing' && (
          <div
            ref={bottomDockRef}
            className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center px-2.5 pb-2.5 sm:px-3 sm:pb-3"
          >
            {errorMsg && (
              <div className="pointer-events-auto mb-2 rounded-xl border border-rose-400/40 bg-rose-950/90 px-3 py-1.5 text-xs font-semibold text-rose-100">
                {errorMsg}
              </div>
            )}

            {game.gameType === 'snakes_ladders' ? (
              <div className="pointer-events-auto flex w-full max-w-md flex-col items-center gap-1.5">
                {isMySnakesAuto && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runAction({ type: 'toggle_auto', enabled: false })}
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/55 bg-emerald-500/20 px-3 py-0.5 text-[10.5px] font-extrabold text-emerald-100 shadow-lg hover:bg-emerald-500/30"
                  >
                    <Bot className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                    <span>اللعب التلقائي مفعل · اضغط للعودة للعب اليدوي</span>
                  </button>
                )}

                {/* Turn pill + non-overlapping 3D countdown die button + slim player & mic dock */}
                <div className="relative w-full pt-3">
                  <div className="absolute inset-x-0 top-0 z-10 flex justify-center">
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-[#191d3f]/95 px-3 py-0.5 text-[11px] font-extrabold text-white shadow-lg">
                      <Hourglass className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                      <span>
                        {snakesAnimLocked
                          ? 'جاري التحرك...'
                          : isMyTurn
                            ? 'دورك الآن'
                            : `دور ${currentTurnPlayer?.displayName ?? 'المنافس'}`}
                      </span>
                      {!snakesAnimLocked && !isTurnPlayerAuto && snlSecondsLeft !== null && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 font-mono-num text-[10px] font-black ${
                            snlSecondsLeft <= 4
                              ? 'bg-rose-500/30 text-rose-200'
                              : 'bg-emerald-500/25 text-emerald-200'
                          }`}
                        >
                          {snlSecondsLeft}ث
                        </span>
                      )}
                      {isTurnPlayerAuto && (
                        <span className="rounded-full bg-emerald-500/25 px-1.5 py-0.5 text-[9.5px] text-emerald-200">
                          تلقائي
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    className={`rounded-3xl border bg-[#10142f]/92 px-3 pt-4 pb-2.5 backdrop-blur-md transition-all ${
                      canRollSnakes
                        ? 'border-emerald-400/65 shadow-[0_0_26px_rgba(16,185,129,0.28),0_10px_28px_rgba(109,40,217,0.34)]'
                        : 'border-white/15 shadow-[0_10px_28px_rgba(9,8,20,0.45)]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {/* 3D Die Button wrapped inside clean non-overlapping green countdown ring */}
                      <div className="relative flex h-[72px] w-[72px] shrink-0 items-center justify-center">
                        <svg
                          viewBox="0 0 80 80"
                          className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
                          aria-hidden="true"
                        >
                          <circle
                            cx="40"
                            cy="40"
                            r="36"
                            fill="none"
                            stroke="rgba(148, 163, 255, 0.16)"
                            strokeWidth="4"
                          />
                          <circle
                            cx="40"
                            cy="40"
                            r="36"
                            fill="none"
                            stroke={
                              snlSecondsLeft !== null &&
                              snlSecondsLeft <= 4 &&
                              !isTurnPlayerAuto &&
                              !snakesAnimLocked
                                ? '#fb7185'
                                : '#22c55e'
                            }
                            strokeWidth="4.5"
                            strokeLinecap="round"
                            strokeDasharray={226.195}
                            strokeDashoffset={
                              226.195 *
                              (1 - (snakesAnimLocked ? 1 : isTurnPlayerAuto ? 1 : snlTimerProgress))
                            }
                            style={{
                              filter:
                                snlSecondsLeft !== null &&
                                snlSecondsLeft <= 4 &&
                                !isTurnPlayerAuto &&
                                !snakesAnimLocked
                                  ? 'drop-shadow(0 0 6px rgba(251,113,133,0.8))'
                                  : 'drop-shadow(0 0 6px rgba(34,197,94,0.8))',
                            }}
                          />
                        </svg>

                        <button
                          type="button"
                          disabled={!canRollSnakes}
                          data-testid="snakes-roll-btn"
                          onClick={() => void runAction({ type: 'roll' })}
                          aria-label="اضغط على النرد للرمي"
                          className={`relative flex h-13 w-13 items-center justify-center rounded-2xl transition-all ${
                            canRollSnakes
                              ? 'bg-emerald-500/15 ring-2 ring-emerald-300 shadow-[0_0_24px_rgba(16,185,129,0.75)] hover:scale-105 active:scale-95'
                              : 'opacity-85'
                          }`}
                        >
                          <DieFaceGraphic
                            value={
                              (snlBottomPlayer ? snlRollByUid[snlBottomPlayer.uid] : undefined) ??
                              snlSt.lastRoll ??
                              6
                            }
                            rolling={
                              busy ||
                              (dieVisualSpinning &&
                                (!snlLastMove?.uid || snlLastMove.uid === snlBottomPlayer?.uid))
                            }
                            size="md"
                          />
                          {canRollSnakes && (
                            <span className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-emerald-200/70 bg-emerald-400 px-2 py-0.5 text-[9px] font-black leading-none text-[#090814] shadow-[0_0_12px_rgba(52,211,153,0.9)]">
                              ارمِ
                            </span>
                          )}
                        </button>
                      </div>

                      {/* Slim Bottom Player Bar (Avatar + Name + Rank ONLY) & Mic */}
                      <div className="flex flex-1 min-w-0 items-center justify-between gap-2">
                        {snlBottomPlayer && (() => {
                          const myColor = snlBottomPlayer.color ?? 'red';
                          const myStyle = SNL_PLAYER_STYLES[myColor] ?? SNL_PLAYER_STYLES.red;
                          const myRank = snlRankByUid[snlBottomPlayer.uid] ?? 1;
                          return (
                            <div className="flex flex-1 min-w-0 items-center justify-between gap-2 rounded-2xl border border-indigo-300/20 bg-white/[0.06] px-2.5 py-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <div
                                  className={`relative shrink-0 rounded-full p-0.5 ring-2 ${myStyle.ring} ${myStyle.avatarBg}`}
                                >
                                  <Avatar
                                    src={snlBottomPlayer.avatarUrl}
                                    name={snlBottomPlayer.displayName}
                                    size="xs"
                                  />
                                  <span
                                    className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-gradient-to-br ${myStyle.dot} ring-1 ring-[#10142f]`}
                                  />
                                </div>
                                <span className="truncate text-xs font-black text-white">
                                  {snlBottomPlayer.displayName}
                                </span>
                              </div>

                              <span
                                className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-black leading-none ${
                                  myRank === 1
                                    ? 'bg-amber-400/20 text-amber-200'
                                    : 'bg-white/10 text-indigo-200'
                                }`}
                              >
                                {myRank === 1 && (
                                  <Crown className="h-3 w-3 text-amber-300" aria-hidden="true" />
                                )}
                                <span>المركز {myRank}</span>
                              </span>
                            </div>
                          );
                        })()}

                        <button
                          type="button"
                          onClick={() => onToggleMic?.()}
                          disabled={!onToggleMic}
                          aria-label="التحكم بالمايك"
                          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border transition-colors ${
                            !onToggleMic
                              ? 'border-white/10 bg-white/[0.04] text-slate-400'
                              : mySeat && !mySeat.isMuted
                                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                                : 'border-rose-400/45 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                          }`}
                        >
                          {mySeat && !mySeat.isMuted ? (
                            <Mic className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <MicOff className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom utility & quick-reactions row */}
                <div className="flex w-full items-center justify-between gap-2 px-0.5">
                  <div className="flex items-center gap-1.5">
                    {(['😂', '👍', '🔥', '👏', '😮'] as const).map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => triggerReaction(emoji)}
                        aria-label={`تفاعل ${emoji}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#151a38]/85 text-lg transition-transform hover:scale-110 active:scale-95"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">

                    <button
                      type="button"
                      onClick={handleToggleSfx}
                      aria-label={sfxMuted ? 'تشغيل المؤثرات' : 'كتم المؤثرات'}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-[#151a38]/90 text-slate-200"
                    >
                      {sfxMuted ? (
                        <VolumeX className="h-4 w-4 text-rose-300" aria-hidden="true" />
                      ) : (
                        <Volume2 className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => cycleCameraPreset('angled')}
                      aria-label="إعادة ضبط الكاميرا"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-[#151a38]/90 text-slate-200"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="pointer-events-auto w-full max-w-2xl rounded-3xl border border-white/15 bg-[#0D0B1D]/88 p-2.5 shadow-2xl">
              {/* Dock header / event line + collapse toggle */}
              <div className="flex items-center justify-between gap-2 px-1 pb-1.5">
                <p className="truncate text-[11px] text-amber-200/90">
                  {game.gameType === 'domino'
                    ? dominoSt.lastEvent || 'اختر قطعة متوافقة لإنزالها على الطاولة 3D'
                    : game.gameType === 'uno'
                      ? unoSt.lastEvent || 'العب ورقة مطابقة للون أو الرقم'
                      : ((game.state as { inCheck?: string | null }).inCheck
                          ? '⚠️ كش ملك! حرّك الملك أو غطِّ التهديد'
                          : 'المس أي قطعة على الرقعة 3D لتحريكها')}
                </p>
                <div className="flex items-center gap-1 shrink-0">
                  {game.gameType !== 'chess' && (
                    <button
                      type="button"
                      onClick={() => cycleCameraPreset('angled')}
                      aria-label="إعادة ضبط الكاميرا"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-slate-200"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDockCollapsed((v) => !v)}
                    aria-label={dockCollapsed ? 'إظهار لوحة التحكم' : 'طي لوحة التحكم'}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-slate-200"
                  >
                    {dockCollapsed ? (
                      <ChevronUp className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {!dockCollapsed && (
                <div className="pt-1">
                  {/* DOMINO TRAY */}
                  {game.gameType === 'domino' && (
                    <div className="space-y-2">
                      {selectedDominoTile && selectedDominoSides.length === 2 && (
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              void runAction({
                                type: 'play_tile',
                                tileId: selectedDominoTile.id,
                                side: 'left',
                              });
                              setSelectedDominoTile(null);
                            }}
                            className="luxe-gold-btn min-h-[40px] rounded-xl px-4 text-xs font-extrabold"
                          >
                            إنزال في اليسار ({dominoSt.leftEnd})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void runAction({
                                type: 'play_tile',
                                tileId: selectedDominoTile.id,
                                side: 'right',
                              });
                              setSelectedDominoTile(null);
                            }}
                            className="luxe-gold-btn min-h-[40px] rounded-xl px-4 text-xs font-extrabold"
                          >
                            إنزال في اليمين ({dominoSt.rightEnd})
                          </button>
                        </div>
                      )}

                      <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        {myDominoHand.map((tile) => {
                          const sides = getDominoPlayableSidesClient(
                            tile,
                            dominoSt.leftEnd ?? null,
                            dominoSt.rightEnd ?? null
                          );
                          const playable = isMyTurn && sides.length > 0;
                          const isSelected = selectedDominoTile?.id === tile.id;
                          return (
                            <button
                              key={tile.id}
                              type="button"
                              disabled={!playable || busy}
                              onClick={() => handleDominoTileTap(tile)}
                              className={`flex min-h-[54px] min-w-[64px] shrink-0 items-center justify-center gap-1 rounded-xl border-2 px-2 font-mono-num text-sm font-black transition-all ${
                                isSelected
                                  ? 'border-amber-400 bg-amber-100 text-slate-950 -translate-y-1 shadow-lg'
                                  : playable
                                    ? 'border-emerald-400/75 bg-[#faf4e6] text-slate-900 hover:-translate-y-0.5'
                                    : 'border-white/15 bg-white/10 text-slate-400 opacity-60'
                              }`}
                            >
                              <span>{tile.a}</span>
                              <span className="h-6 w-[2px] bg-amber-700/45" />
                              <span>{tile.b}</span>
                            </button>
                          );
                        })}

                        {isMyTurn && !hasAnyPlayableDomino && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void runAction({
                                type: (dominoSt.boneyardCount ?? 0) > 0 ? 'draw' : 'pass',
                              })
                            }
                            className="luxe-violet-btn min-h-[54px] shrink-0 rounded-xl px-4 text-xs font-extrabold text-white"
                          >
                            {(dominoSt.boneyardCount ?? 0) > 0
                              ? `سحب من الساحة (${dominoSt.boneyardCount})`
                              : 'تمرير الدور'}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* CHESS DOCK */}
                  {game.gameType === 'chess' && (
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] px-3 py-2 text-xs">
                        <Crown className="h-4 w-4 text-amber-300" aria-hidden="true" />
                        <span>
                          أنت تلعب بـ{' '}
                          <strong className="text-amber-200">
                            {game.players.find((p) => p.uid === currentUser.uid)?.color === 'black'
                              ? 'الأسود'
                              : 'الأبيض'}
                          </strong>
                        </span>
                      </div>

                      {amInGame && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void runAction({ type: 'resign' })}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-rose-400/35 bg-rose-500/20 px-4 text-xs font-bold text-rose-200"
                        >
                          <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>انسحاب</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* UNO HAND & ACTIONS DOCK */}
                  {game.gameType === 'uno' && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-extrabold ${
                              UNO_COLOR_STYLES[unoSt.activeColor ?? 'red'].bg
                            }`}
                          >
                            اللون: {UNO_COLOR_STYLES[unoSt.activeColor ?? 'red'].label}
                          </span>
                          <span className="text-[11px] text-slate-300">
                            السحب: {unoSt.drawPileCount ?? 0}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {amInGame && myUnoHand.length > 0 && myUnoHand.length <= 2 && !unoSt.unoCalledBy?.[currentUser.uid] && (
                            <button
                              type="button"
                              onClick={() => void runAction({ type: 'call_uno' })}
                              className="min-h-[38px] rounded-xl bg-gradient-to-l from-rose-500 to-amber-500 px-3 text-xs font-black text-white shadow-lg"
                            >
                              أونو!
                            </button>
                          )}

                          {catchableUnoOpponent && (
                            <button
                              type="button"
                              onClick={() =>
                                void runAction({
                                  type: 'catch_uno',
                                  targetUid: catchableUnoOpponent.uid,
                                })
                              }
                              className="min-h-[38px] rounded-xl bg-rose-600 px-3 text-xs font-black text-white"
                            >
                              اكشف {catchableUnoOpponent.displayName}! (+2)
                            </button>
                          )}

                          {isMyTurn && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void runAction({
                                  type: unoSt.phase === 'drawn_playable' ? 'pass_turn' : 'draw_card',
                                })
                              }
                              className="luxe-violet-btn min-h-[38px] rounded-xl px-3 text-xs font-extrabold text-white"
                            >
                              {unoSt.phase === 'drawn_playable' ? 'احتفظ ومرر' : 'سحب ورقة'}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        {myUnoHand.map((card) => {
                          const playable =
                            isMyTurn &&
                            (unoSt.phase !== 'drawn_playable' || card.id === unoSt.drawnCardId) &&
                            (card.color === 'wild' ||
                              card.color === unoSt.activeColor ||
                              card.value === unoSt.topCard?.value);
                          const displayVal =
                            card.value === 'skip'
                              ? '⊘'
                              : card.value === 'reverse'
                                ? '⇄'
                                : card.value === 'draw2'
                                  ? '+2'
                                  : card.value === 'wild4'
                                    ? '+4'
                                    : card.value === 'wild'
                                      ? '★'
                                      : card.value;
                          return (
                            <button
                              key={card.id}
                              type="button"
                              disabled={!playable || busy}
                              onClick={() => handleUnoCardTap(card)}
                              className={`flex h-[68px] w-[48px] shrink-0 flex-col items-center justify-center rounded-xl border-2 font-black text-base transition-all ${
                                UNO_COLOR_STYLES[card.color].bg
                              } ${
                                playable
                                  ? '-translate-y-1 shadow-[0_6px_16px_rgba(255,255,255,0.22)] ring-2 ring-amber-300/70'
                                  : 'opacity-45'
                              }`}
                            >
                              <span>{displayVal}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
              </div>
            )}
          </div>
        )}

        {/* Chess Promotion Chooser Modal */}
        {pendingPromotionMove && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-4">
            <div className="w-full max-w-xs rounded-3xl border border-amber-300/35 bg-[#14102B] p-4 text-center shadow-2xl">
              <h3 className="font-display text-sm font-extrabold text-amber-200">
                اختر قطعة الترقية
              </h3>
              <div className="mt-3 grid grid-cols-4 gap-2">
                {(
                  [
                    ['Q', 'وزير'],
                    ['R', 'قلعة'],
                    ['B', 'فيل'],
                    ['N', 'حصان'],
                  ] as const
                ).map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => {
                      const mv = pendingPromotionMove;
                      setPendingPromotionMove(null);
                      void runAction({
                        type: 'move',
                        from: mv.from,
                        to: mv.to,
                        promotion: code,
                      });
                    }}
                    className="luxe-gold-btn min-h-[48px] rounded-xl text-xs font-extrabold"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* UNO Wild Color Chooser Modal */}
        {pendingWildCard && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-4">
            <div className="w-full max-w-xs rounded-3xl border border-amber-300/35 bg-[#14102B] p-4 text-center shadow-2xl">
              <h3 className="font-display text-sm font-extrabold text-white">
                اختر اللون الجديد للعب
              </h3>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {(['red', 'yellow', 'green', 'blue'] as const).map((clr) => (
                  <button
                    key={clr}
                    type="button"
                    onClick={() => {
                      const card = pendingWildCard;
                      setPendingWildCard(null);
                      void runAction({
                        type: 'play_card',
                        cardId: card.id,
                        chosenColor: clr,
                      });
                    }}
                    className={`min-h-[48px] rounded-2xl border-2 text-xs font-black ${UNO_COLOR_STYLES[clr].bg}`}
                  >
                    {UNO_COLOR_STYLES[clr].label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPendingWildCard(null)}
                className="mt-2.5 text-xs text-slate-300 hover:text-white"
              >
                إلغاء
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
