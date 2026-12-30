import { Component, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Crown,
  Dices,
  Eye,
  Flag,
  Gift,
  Headphones,
  Home,
  Hourglass,
  Loader2,
  LogOut,
  MessageCircle,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Send,
  Settings,
  Smile,
  Sparkles,
  Trophy,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import type {
  DominoMatchMode,
  DominoRoundRecord,
  FriendshipRecord,
  GameChatMessage,
  GiftItem,
  PinnedThrowState,
  PublicUserProfile,
  RoomGamePlayer,
  RoomGameState,
  RoomGameType,
  RoomSeat,
  ThrowablePlayEvent,
  UserProfile,
} from '../types';
import { fetchPublicProfileApi } from '../services/apiClient';
import { gameSoundFx } from '../three/soundFx';
import { UnoRoom } from './UnoRoom';
import { ChessRoom } from './ChessRoom';
import { ShadowThreadsBoard } from '../../games/shadow_threads/ShadowThreadsBoard';
import { GameStickerPicker } from './GameStickerPicker';
import { PinnedThrowBadge, ThrowableActionBar, ThrowableStageOverlay } from './ThrowableStageOverlay';
import { isEmojiOnlyReaction } from './CosmeticVisuals';
import { getChessPieceAsset } from '../utils/chessAssets';
import {
  computeExactLegalChessMoves,
  type ChessBoardSnapshot,
} from '../utils/chessLegalMoves';
import { formatUserCoins } from '../utils/ownerPrivileges';
import { Avatar } from './Avatar';
import {
  DominoBoardLuxury,
  type DominoPlayerCardData,
  type DominoTileData,
  type PipValue,
} from './DominoBoardLuxury';
import { GameEmblemSvg } from './GameEmblemSvg';
import { GiftSvg } from './GiftArtwork';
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
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#190836] bg-[linear-gradient(180deg,#250d4d_0%,#170733_52%,#110528_100%)] p-6 text-center">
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
  communityUsers?: UserProfile[];
  friendships?: FriendshipRecord[];
  giftCatalog?: GiftItem[];
  matchChatMessages?: GameChatMessage[];
  spectatorCount?: number;
  isSpectating?: boolean;
  wsReady?: boolean;
  agoraHasActiveSpeaker?: boolean;
  activeSpeakerUids?: string[];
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
  onPlayAgain?: (finishedGame: RoomGameState) => Promise<void> | void;
  onInviteFriendToMatch?: (
    gameId: string,
    friendUid: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onSendMatchChat?: (
    gameId: string,
    text: string,
    stickerUrl?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  latestThrowEvent?: ThrowablePlayEvent | null;
  pinnedThrowsByUid?: Record<string, PinnedThrowState>;
  onThrowImpact?: (event: ThrowablePlayEvent) => void;
  onSendThrow?: (payload: {
    gameId: string;
    actionId: string;
    targetUid: string;
    targetName: string;
  }) => void;
  onSendFriendRequest?: (user: UserProfile) => Promise<void> | void;
  onRespondFriendRequest?: (
    friendshipId: string,
    decision: 'accepted' | 'declined'
  ) => Promise<void> | void;
  onSendMatchGift?: (
    gameId: string,
    gift: GiftItem,
    recipientUid: string,
    recipientName: string,
    quantity: number
  ) => Promise<{ ok: boolean; error?: string; deductedAmount?: number; remainingCoins?: number }>;
  onReportUser?: (payload: {
    targetType: 'user';
    targetId: string;
    targetLabel?: string;
    roomId?: string;
    reason: string;
  }) => Promise<void> | void;
}

const GAME_TITLES: Record<RoomGameType, string> = {
  domino: 'الدومينو 3D',
  snakes_ladders: 'الحية والدرج 3D',
  chess: 'الشطرنج 3D',
  uno: 'أونو 3D',
  shadow_threads: 'خيوط الظل',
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
  {
    dot: string;
    ring: string;
    badge: string;
    avatarBg: string;
    label: string;
    hex: string;
    hexDark: string;
  }
> = {
  red: {
    dot: 'from-rose-400 to-rose-600',
    ring: 'ring-rose-500',
    badge: 'bg-rose-600 text-white',
    avatarBg: 'bg-rose-500/20',
    label: 'أحمر',
    hex: '#f43f5e',
    hexDark: '#9f1239',
  },
  blue: {
    dot: 'from-sky-400 to-blue-600',
    ring: 'ring-sky-500',
    badge: 'bg-blue-600 text-white',
    avatarBg: 'bg-sky-500/20',
    label: 'أزرق',
    hex: '#38bdf8',
    hexDark: '#1d4ed8',
  },
  green: {
    dot: 'from-emerald-400 to-emerald-600',
    ring: 'ring-emerald-500',
    badge: 'bg-emerald-600 text-white',
    avatarBg: 'bg-emerald-500/20',
    label: 'أخضر',
    hex: '#4ade80',
    hexDark: '#15803d',
  },
  yellow: {
    dot: 'from-amber-300 to-amber-500',
    ring: 'ring-amber-400',
    badge: 'bg-amber-400 text-[#090814]',
    avatarBg: 'bg-amber-400/20',
    label: 'ذهبي',
    hex: '#facc15',
    hexDark: '#a16207',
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

const UNO_CARD_GRADIENTS: Record<'red' | 'yellow' | 'green' | 'blue' | 'wild', string> = {
  red: 'from-rose-500 to-red-700 border-white/90 border-b-red-950 text-red-700',
  yellow: 'from-amber-300 to-amber-500 border-white/90 border-b-amber-800 text-amber-700',
  green: 'from-emerald-400 to-emerald-700 border-white/90 border-b-emerald-950 text-emerald-700',
  blue: 'from-sky-400 to-blue-700 border-white/90 border-b-blue-950 text-blue-700',
  wild: 'from-indigo-900 via-slate-900 to-slate-950 border-amber-200/90 border-b-black text-white',
};

function UnoCardVisual({
  card,
  playable,
  disabled,
  onClick,
}: {
  card: UnoCardItem;
  playable: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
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
  const cls = UNO_CARD_GRADIENTS[card.color] ?? UNO_CARD_GRADIENTS.wild;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={`بطاقة أونو ${UNO_COLOR_STYLES[card.color].label} ${displayVal}`}
      className={`relative flex h-[78px] w-[54px] shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-b-[4px] bg-gradient-to-br transition-all duration-150 ${cls} ${
        playable
          ? '-translate-y-1 shadow-[0_8px_18px_rgba(255,255,255,0.22)] ring-2 ring-amber-300/80 hover:-translate-y-1.5 active:scale-95'
          : 'opacity-45 grayscale-[20%]'
      }`}
    >
      <span className="absolute top-0.5 right-1 text-[9px] font-black text-white drop-shadow">
        {displayVal}
      </span>
      <span className="absolute bottom-0.5 left-1 text-[9px] font-black text-white drop-shadow">
        {displayVal}
      </span>
      {card.color === 'wild' ? (
        <span className="relative flex h-9 w-9 items-center justify-center rounded-full border-2 border-white/90 bg-[conic-gradient(#ef4444_0deg_90deg,#3b82f6_90deg_180deg,#facc15_180deg_270deg,#22c55e_270deg_360deg)] shadow-inner">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-950 text-[10px] font-black text-white">
            {displayVal}
          </span>
        </span>
      ) : (
        <span className="flex h-10 w-8 -rotate-12 items-center justify-center rounded-[999px] bg-white/95 text-base font-black shadow-sm">
          {displayVal}
        </span>
      )}
    </button>
  );
}

function RoyalCrownSvg({ className = 'h-4 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 36" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="snlCrownGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="48%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>
      <path
        d="M8 29 L4 11 L20 19 L32 5 L44 19 L60 11 L56 29 Z"
        fill="url(#snlCrownGrad)"
        stroke="#fef9c3"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <rect x="9" y="29" width="46" height="5" rx="2.5" fill="#d97706" stroke="#fde68a" strokeWidth="1" />
      <circle cx="32" cy="4.5" r="3" fill="#fef08a" />
      <circle cx="4" cy="10" r="2.2" fill="#fde047" />
      <circle cx="60" cy="10" r="2.2" fill="#fde047" />
      <polygon points="32,14 36,20 32,25 28,20" fill="#a855f7" stroke="#fef08a" strokeWidth="1" />
    </svg>
  );
}

function VerifiedRosetteSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 2l2.3 1.7 2.8-.4 1 2.7 2.7 1-.4 2.8L22 12l-1.7 2.3.4 2.8-2.7 1-1 2.7-2.8-.4L12 22l-2.3-1.7-2.8.4-1-2.7-2.7-1 .4-2.8L2 12l1.7-2.3-.4-2.8 2.7-1 1-2.7 2.8.4z"
        fill="#fbbf24"
        stroke="#fef08a"
        strokeWidth="1"
      />
      <path
        d="M8.5 12.2l2.3 2.3 4.8-5"
        fill="none"
        stroke="#2e1065"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function RoyalPawnBadgeSvg({
  colorHex,
  darkHex,
  className = 'h-4 w-4',
}: {
  colorHex: string;
  darkHex: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="6.2" r="3.6" fill={colorHex} stroke="#fef08a" strokeWidth="1.2" />
      <path
        d="M8.6 10.6h6.8l-1.1 4.2 2.9 4.5H6.8l2.9-4.5z"
        fill={colorHex}
        stroke={darkHex}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <rect x="6" y="19" width="12" height="2.6" rx="1.3" fill="#fbbf24" />
    </svg>
  );
}

function DieFaceGraphic({
  value,
  rolling,
  size = 'md',
}: {
  value: number;
  rolling: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const clamped = Math.min(6, Math.max(1, Math.round(value)));
  const [rotX, rotY] = DIE_3D_TARGET_ROT[clamped] ?? [0, 0];
  const cubePx = size === 'xs' ? 24 : size === 'sm' ? 30 : size === 'lg' ? 50 : 42;
  const half = cubePx / 2;
  const radiusClass =
    size === 'xs'
      ? 'rounded-[6px]'
      : size === 'sm'
        ? 'rounded-[8px]'
        : size === 'lg'
          ? 'rounded-[13px]'
          : 'rounded-[11px]';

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

const MATCH_QUICK_CHAT_PHRASES = [
  'بالتوفيق للجميع!',
  'لعبة حلوة 👏',
  'رمية قوية 🔥',
  'أحسنت!',
];

const MATCH_REPORT_PRESETS = [
  'إساءة لفظية أو سلوك غير لائق',
  'غش أو تعمد تعطيل اللعب',
  'اسم أو صورة غير لائقة',
];

export function GamePlayArenaOverlay({
  game,
  currentUser,
  contextTitle,
  mySeat,
  friends = [],
  communityUsers = [],
  friendships = [],
  giftCatalog = [],
  matchChatMessages = [],
  spectatorCount = 0,
  isSpectating = false,
  wsReady = true,
  agoraHasActiveSpeaker = false,
  activeSpeakerUids = [],
  onToggleMic,
  onCloseView,
  onJoinGame,
  onStartGame,
  onStartPractice,
  onPerformAction,
  onCloseGame,
  onPlayAgain,
  onInviteFriendToMatch,
  onSendMatchChat,
  latestThrowEvent = null,
  pinnedThrowsByUid = {},
  onThrowImpact,
  onSendThrow,
  onSendFriendRequest,
  onRespondFriendRequest,
  onSendMatchGift,
  onReportUser,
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

  // Match Chat Drawer state
  const [chatOpen, setChatOpen] = useState(false);
  const [chatStickersOpen, setChatStickersOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [latestChatPreview, setLatestChatPreview] = useState<GameChatMessage | null>(null);
  const prevChatCountRef = useRef(matchChatMessages.length);
  const seenChatIdsRef = useRef<Set<string>>(new Set());
  const chatInitGameRef = useRef<string | null>(null);
  const latestChatTimerRef = useRef<number | null>(null);
  const localReactionEchoRef = useRef<Array<{ key: string; at: number }>>([]);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  // Friend quick-invite dropdown & Snakes & Ladders luxury HUD popovers
  const [snlPopover, setSnlPopover] = useState<'none' | 'ranks' | 'players' | 'settings'>('none');
  const [snlReactionsOpen, setSnlReactionsOpen] = useState(false);
  const [confirmForfeitOpen, setConfirmForfeitOpen] = useState(false);

  // Opponent Profile / Gift / Report Modal state
  const [selectedProfilePlayer, setSelectedProfilePlayer] = useState<RoomGamePlayer | null>(null);
  const [fetchedProfile, setFetchedProfile] = useState<PublicUserProfile | null>(null);
  const [profileViewMode, setProfileViewMode] = useState<'profile' | 'gift' | 'report'>('profile');
  const [profileActionBusy, setProfileActionBusy] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const enabledGifts = useMemo(
    () => giftCatalog.filter((g) => g.enabled !== false),
    [giftCatalog]
  );
  const [selectedGiftId, setSelectedGiftId] = useState<string>('');
  const [giftQty, setGiftQty] = useState<number>(1);
  const [reportReason, setReportReason] = useState('');

  useEffect(() => {
    if (
      !selectedProfilePlayer?.uid ||
      selectedProfilePlayer.uid === currentUser.uid ||
      selectedProfilePlayer.uid.startsWith('bot_practice_')
    ) {
      setFetchedProfile(null);
      return;
    }
    let cancelled = false;
    setFetchedProfile(null);
    fetchPublicProfileApi(currentUser.uid, selectedProfilePlayer.uid)
      .then((res) => {
        if (!cancelled) setFetchedProfile(res.profile);
      })
      .catch(() => {
        // Fallback to live game player & community profile data
      });
    return () => {
      cancelled = true;
    };
  }, [selectedProfilePlayer?.uid, currentUser.uid]);

  useEffect(() => {
    if (enabledGifts.length > 0 && !enabledGifts.some((g) => g.id === selectedGiftId)) {
      setSelectedGiftId(enabledGifts[0].id);
    }
  }, [enabledGifts, selectedGiftId]);

  useEffect(() => {
    setUnreadChatCount(0);
    setLatestChatPreview(null);
    if (latestChatTimerRef.current) {
      window.clearTimeout(latestChatTimerRef.current);
      latestChatTimerRef.current = null;
    }
    prevChatCountRef.current = matchChatMessages.length;
    chatInitGameRef.current = null;
    seenChatIdsRef.current.clear();
    localReactionEchoRef.current = [];
    setChatOpen(false);
    setSnlPopover('none');
    setSnlReactionsOpen(false);
    setConfirmForfeitOpen(false);
    setSelectedProfilePlayer(null);
  }, [game.id]);

  useEffect(() => {
    if (chatInitGameRef.current !== game.id) {
      chatInitGameRef.current = game.id;
      seenChatIdsRef.current.clear();
      for (const m of matchChatMessages) seenChatIdsRef.current.add(m.id);
      prevChatCountRef.current = matchChatMessages.length;
      return;
    }

    const now = Date.now();
    localReactionEchoRef.current = localReactionEchoRef.current.filter((e) => now - e.at < 8000);

    let incomingCount = 0;
    let newestMsg: GameChatMessage | null = null;
    for (const msg of matchChatMessages) {
      if (seenChatIdsRef.current.has(msg.id)) continue;
      seenChatIdsRef.current.add(msg.id);
      newestMsg = msg;
      if (msg.senderUid !== currentUser.uid) {
        incomingCount += 1;
      }

      const isSticker = Boolean(msg.stickerUrl);
      const isEmoji = !isSticker && isEmojiOnlyReaction(msg.text);
      if (isSticker && msg.stickerUrl && msg.senderUid) {
        triggerAvatarSticker(msg.senderUid, msg.stickerUrl, msg.id);
      }
      if (isSticker || isEmoji) {
        const echoKey = isSticker ? `s:${msg.stickerUrl}` : `e:${msg.text.trim()}`;
        const echoIdx =
          msg.senderUid === currentUser.uid
            ? localReactionEchoRef.current.findIndex((e) => e.key === echoKey)
            : -1;
        if (echoIdx >= 0) {
          localReactionEchoRef.current.splice(echoIdx, 1);
        } else {
          const rxId = ++reactionIdRef.current;
          const leftPct = 18 + ((rxId * 19) % 64);
          setFloatingReactions((prev) => [
            ...prev.slice(-8),
            {
              id: rxId,
              emoji: isSticker ? 'ملصق' : msg.text.trim(),
              stickerUrl: msg.stickerUrl,
              senderName: msg.senderName,
              leftPct,
            },
          ]);
          window.setTimeout(() => {
            setFloatingReactions((prev) => prev.filter((item) => item.id !== rxId));
          }, isSticker ? 2400 : 1900);
        }
      }
    }

    if (incomingCount > 0) {
      gameSoundFx.playChatPing();
      if (!chatOpen) {
        setUnreadChatCount((c) => Math.min(99, c + incomingCount));
      }
    }
    if (newestMsg && !chatOpen) {
      setLatestChatPreview(newestMsg);
      if (latestChatTimerRef.current) window.clearTimeout(latestChatTimerRef.current);
      latestChatTimerRef.current = window.setTimeout(() => {
        setLatestChatPreview(null);
        latestChatTimerRef.current = null;
      }, 5000);
    }

    prevChatCountRef.current = matchChatMessages.length;
    if (chatOpen && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [matchChatMessages, chatOpen, currentUser.uid, game.id]);

  useEffect(() => {
    if (chatOpen) {
      setUnreadChatCount(0);
      setLatestChatPreview(null);
      if (latestChatTimerRef.current) {
        window.clearTimeout(latestChatTimerRef.current);
        latestChatTimerRef.current = null;
      }
      window.setTimeout(() => {
        if (chatScrollRef.current) {
          chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
        }
      }, 40);
    }
  }, [chatOpen]);

  useEffect(() => {
    return () => {
      if (latestChatTimerRef.current) {
        window.clearTimeout(latestChatTimerRef.current);
        latestChatTimerRef.current = null;
      }
    };
  }, []);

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

  // Domino local selection & mismatch shake feedback
  const [selectedDominoTile, setSelectedDominoTile] = useState<DominoTileItem | null>(null);
  const [rejectedDominoTileId, setRejectedDominoTileId] = useState<string | null>(null);
  const rejectShakeTimerRef = useRef<number | null>(null);

  // UNO wild color chooser state
  const [pendingWildCard, setPendingWildCard] = useState<UnoCardItem | null>(null);

  // Friend quick-invite dropdown inside online waiting lobby
  const [showInvitePicker, setShowInvitePicker] = useState(false);
  const [invitedSet, setInvitedSet] = useState<Record<string, boolean>>({});
  const [floatingReactions, setFloatingReactions] = useState<
    Array<{ id: number; emoji: string; stickerUrl?: string; senderName?: string; leftPct: number }>
  >([]);
  const reactionIdRef = useRef(0);
  const seenThrowIdsRef = useRef<Set<string>>(new Set());
  const [activeAvatarStickers, setActiveAvatarStickers] = useState<
    Record<string, { url: string; id: string }>
  >({});
  const avatarStickerTimersRef = useRef<Record<string, number>>({});

  const triggerAvatarSticker = (uid: string, url: string, id: string) => {
    if (!uid || !url) return;
    setActiveAvatarStickers((prev) => ({ ...prev, [uid]: { url, id } }));
    if (avatarStickerTimersRef.current[uid]) {
      window.clearTimeout(avatarStickerTimersRef.current[uid]);
    }
    avatarStickerTimersRef.current[uid] = window.setTimeout(() => {
      setActiveAvatarStickers((prev) => {
        if (prev[uid]?.id !== id) return prev;
        const copy = { ...prev };
        delete copy[uid];
        return copy;
      });
      delete avatarStickerTimersRef.current[uid];
    }, 3000);
  };

  useEffect(() => {
    return () => {
      Object.values(avatarStickerTimersRef.current).forEach((t) => window.clearTimeout(t));
      avatarStickerTimersRef.current = {};
    };
  }, []);

  const triggerReaction = (emoji: string, stickerUrl?: string) => {
    gameSoundFx.unlock();
    gameSoundFx.playReactionPop();
    const id = ++reactionIdRef.current;
    const leftPct = 18 + ((id * 19) % 64);
    const echoKey = stickerUrl ? `s:${stickerUrl}` : `e:${emoji.trim()}`;
    localReactionEchoRef.current.push({ key: echoKey, at: Date.now() });
    if (stickerUrl) {
      triggerAvatarSticker(currentUser.uid, stickerUrl, `local_stk_${id}`);
    }
    setFloatingReactions((prev) => [
      ...prev.slice(-8),
      { id, emoji, stickerUrl, senderName: currentUser.displayName, leftPct },
    ]);
    window.setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((item) => item.id !== id));
    }, stickerUrl ? 3000 : 1900);
    if (onSendMatchChat) {
      void onSendMatchChat(game.id, stickerUrl ? '' : emoji, stickerUrl);
    }
  };

  const openPlayerProfile = (player: RoomGamePlayer) => {
    if (!player?.uid) return;
    setSelectedProfilePlayer(player);
    setProfileViewMode('profile');
    setProfileFeedback(null);
    setReportReason('');
    setGiftQty(1);
  };

  const resolveModalProfile = (
    player: RoomGamePlayer,
    defaultBio: string
  ): { profileUser: UserProfile; isBot: boolean; isSelf: boolean } => {
    const isBot = player.uid.startsWith('bot_practice_');
    const isSelf = player.uid === currentUser.uid;
    if (isSelf) {
      return { profileUser: currentUser, isBot: false, isSelf: true };
    }
    const matchedUser =
      communityUsers.find((u) => u.uid === player.uid) ??
      friends.find((f) => f.uid === player.uid);
    const livePub =
      fetchedProfile && fetchedProfile.uid === player.uid ? fetchedProfile : null;
    const profileUser: UserProfile = {
      ...(matchedUser ?? {
        uid: player.uid,
        displayName: player.displayName,
        handle: 'sawtna.player',
        avatarUrl: player.avatarUrl,
        bio: '',
        coins: 0,
        totalGiftsSent: 0,
        totalGiftsReceived: 0,
        level: 5,
        isOnline: true,
      }),
      displayName: livePub?.displayName || matchedUser?.displayName || player.displayName,
      handle: livePub?.handle || matchedUser?.handle || 'sawtna.player',
      avatarUrl: livePub?.avatarUrl || matchedUser?.avatarUrl || player.avatarUrl,
      bio:
        livePub?.bio ||
        player.bio ||
        matchedUser?.bio ||
        (isBot ? 'منافس ذكاء اصطناعي للتدريب السريع' : defaultBio),
      level: livePub?.level || matchedUser?.level || 5,
      isOnline: isBot ? false : livePub?.isOnline ?? matchedUser?.isOnline ?? true,
      isPrimaryOwner: Boolean(livePub?.isPrimaryOwner ?? matchedUser?.isPrimaryOwner),
      equippedAvatarFrame:
        livePub?.equippedAvatarFrame ?? player.avatarFrame ?? matchedUser?.equippedAvatarFrame,
    };
    return { profileUser, isBot, isSelf: false };
  };

  const openPlayerGiftPicker = (player: RoomGamePlayer) => {
    if (!player?.uid || player.uid === currentUser.uid) return;
    setSelectedProfilePlayer(player);
    setProfileViewMode('gift');
    setProfileFeedback(null);
    setReportReason('');
    setGiftQty(1);
  };

  const handleSendChatSubmit = async (textOverride?: string, stickerUrl?: string) => {
    const text = (textOverride ?? chatInput).trim();
    if ((!text && !stickerUrl) || chatSending || !onSendMatchChat) return;
    setChatSending(true);
    setChatError('');
    const res = await onSendMatchChat(game.id, text, stickerUrl);
    setChatSending(false);
    if (!res.ok) {
      setChatError(res.error || 'تعذر إرسال الرسالة.');
      return;
    }
    if (stickerUrl) {
      setChatStickersOpen(false);
    }
    if (!textOverride && !stickerUrl) {
      setChatInput('');
    }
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
  const [dominoTurnProgress, setDominoTurnProgress] = useState<number>(1);
  const [dominoNewlyDrawnTileId, setDominoNewlyDrawnTileId] = useState<string | null>(null);
  const [dominoAutoPassing, setDominoAutoPassing] = useState<boolean>(false);
  const [dominoPassBannerUid, setDominoPassBannerUid] = useState<string | null>(null);
  const prevDominoHandIdsRef = useRef<Set<string> | null>(null);
  const prevDominoGameIdRef = useRef<string | null>(null);
  const prevDominoLastPassedAtRef = useRef<number>(0);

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

  const prevChessCountRef = useRef<number | null>(null);
  const prevUnoCalledCountRef = useRef<number>(0);
  const prevIsMyTurnRef = useRef<boolean>(false);

  // Unlock audio when overlay mounts & notify gently when turn shifts to current user
  const amInGame = game.players.some((p) => p.uid === currentUser.uid);
  const isViewerForfeited = Boolean(game.forfeitedUids?.includes(currentUser.uid));
  const showResultBoard = game.status === 'finished' || isViewerForfeited;
  const spectatorMode = !amInGame && (isSpectating || game.status === 'playing');
  const isPracticeMatch = game.players.some((p) => p.uid.startsWith('bot_practice_'));
  const isMyTurn = amInGame && !isViewerForfeited && game.currentTurnUid === currentUser.uid;
  const canRollSnakes = isMyTurn && !busy && !snakesAnimLocked;
  const playedEndSfxForGameRef = useRef<string | null>(null);

  const handleRequestExitOrForfeit = () => {
    gameSoundFx.unlock();
    gameSoundFx.playUiTap();
    if (amInGame && game.status === 'playing' && !isViewerForfeited) {
      setSnlPopover('none');
      setConfirmForfeitOpen(true);
      return;
    }
    onCloseView();
  };

  useEffect(() => {
    if (game.status === 'playing' && !showResultBoard && isMyTurn && !prevIsMyTurnRef.current) {
      gameSoundFx.playTurnChime();
    }
    prevIsMyTurnRef.current = game.status === 'playing' && !showResultBoard && isMyTurn;
  }, [game.status, showResultBoard, isMyTurn]);

  useEffect(() => {
    if (showResultBoard && playedEndSfxForGameRef.current !== game.id) {
      playedEndSfxForGameRef.current = game.id;
      const iLost =
        isViewerForfeited ||
        (Boolean(game.winnerUid) && amInGame && game.winnerUid !== currentUser.uid);
      if (iLost) {
        gameSoundFx.playDefeat();
      } else {
        gameSoundFx.playVictory();
      }
    } else if (!showResultBoard && playedEndSfxForGameRef.current === game.id) {
      playedEndSfxForGameRef.current = null;
    }
  }, [showResultBoard, isViewerForfeited, game.id, game.winnerUid, amInGame, currentUser.uid]);

  // Play tactile Web Audio sound effects on authoritative state updates
  useEffect(() => {
    if (game.updatedAt === prevUpdatedAtRef.current) return;
    prevUpdatedAtRef.current = game.updatedAt;
    setErrorMsg('');
    setSelectedSquare(null);
    setSelectedDominoTile(null);
    setRejectedDominoTileId(null);

    if (showResultBoard) {
      return;
    }
    if (game.gameType === 'chess') {
      const st = game.state as { board?: (string | null)[][]; inCheck?: string | null };
      let pieceCount = 0;
      for (const row of st.board ?? []) {
        for (const cell of row ?? []) {
          if (cell) pieceCount += 1;
        }
      }
      const prevCount = prevChessCountRef.current;
      prevChessCountRef.current = pieceCount;
      if (st.inCheck) {
        gameSoundFx.playChessCheck();
      } else if (prevCount !== null && pieceCount < prevCount) {
        gameSoundFx.playChessCapture();
      } else {
        gameSoundFx.playChessMove();
      }
    } else if (game.gameType === 'domino') {
      const ev = String((game.state as { lastEvent?: string }).lastEvent ?? '');
      if (ev.includes('سحب')) gameSoundFx.playDominoDraw();
      else gameSoundFx.playDominoPlace();
    } else if (game.gameType === 'uno') {
      const uSt = game.state as {
        topCard?: UnoCardItem | null;
        unoCalledBy?: Record<string, boolean>;
        lastEvent?: string;
      };
      const unoCnt = Object.values(uSt.unoCalledBy ?? {}).filter(Boolean).length;
      if (unoCnt > prevUnoCalledCountRef.current) {
        prevUnoCalledCountRef.current = unoCnt;
        gameSoundFx.playUnoShout();
      } else if ((uSt.lastEvent ?? '').includes('سحب')) {
        gameSoundFx.playCardDraw();
      } else if (
        uSt.topCard &&
        ['skip', 'reverse', 'draw2', 'wild', 'wild4'].includes(uSt.topCard.value)
      ) {
        gameSoundFx.playSpecialCard();
      } else {
        gameSoundFx.playCardSnap();
      }
      prevUnoCalledCountRef.current = unoCnt;
    } else if (game.gameType === 'snakes_ladders') {
      const lm = (game.state as { lastMove?: { transitionType?: string; timestamp?: number } | null }).lastMove;
      const moveTs = lm?.timestamp ?? 0;
      if (moveTs && moveTs !== lastSnlSfxMoveTsRef.current) {
        lastSnlSfxMoveTsRef.current = moveTs;
        gameSoundFx.playDiceRoll();
      }
    }
  }, [game.updatedAt, game.status, game.gameType, game.state, game.winnerUid, game.players, currentUser.uid]);
  const maxPlayers = game.gameType === 'chess' ? 2 : (game.maxPlayers ?? 4);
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
    chain?: Array<{
      id: string;
      a: number;
      b: number;
      leftVal: number;
      rightVal: number;
      ownerUid: string;
    }>;
    roundNumber?: number;
    matchMode?: DominoMatchMode;
    targetPoints?: number;
    roundScores?: Record<string, number>;
    roundsHistory?: DominoRoundRecord[];
    lastEvent?: string;
    pipTotals?: Record<string, number>;
    autoPlayByUid?: Record<string, boolean>;
    phase?: 'playing' | 'round_summary';
    roundSummaryEndsAt?: number;
    pendingRoundWinnerUid?: string;
    turnStartsAt?: number;
    turnDurationMs?: number;
    turnDeadlineAt?: number;
    lastPassedUid?: string;
    lastPassedAt?: number;
  };
  const myDominoHand = dominoSt.hands?.[currentUser.uid] ?? [];
  const isMyDominoAuto = Boolean(dominoSt.autoPlayByUid?.[currentUser.uid]);
  const dominoPlayedPipsByUid = useMemo(() => {
    const map: Record<string, number> = {};
    for (const placed of dominoSt.chain ?? []) {
      map[placed.ownerUid] = (map[placed.ownerUid] ?? 0) + placed.a + placed.b;
    }
    return map;
  }, [dominoSt.chain]);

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

  // Smooth 30-second green circular timer progress for active Domino player
  useEffect(() => {
    if (
      game.gameType !== 'domino' ||
      game.status !== 'playing' ||
      dominoSt.phase === 'round_summary'
    ) {
      setDominoTurnProgress(1);
      return;
    }
    const deadline = dominoSt.turnDeadlineAt;
    const duration = dominoSt.turnDurationMs ?? 30_000;
    if (!deadline || duration <= 0) {
      setDominoTurnProgress(1);
      return;
    }
    const tick = () => {
      const remaining = Math.max(0, deadline - Date.now());
      setDominoTurnProgress(Math.max(0, Math.min(1, remaining / duration)));
    };
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [
    game.gameType,
    game.status,
    dominoSt.phase,
    dominoSt.turnDeadlineAt,
    dominoSt.turnDurationMs,
    game.currentTurnUid,
  ]);

  // Highlight newly drawn Domino tiles visually one by one
  useEffect(() => {
    if (game.gameType !== 'domino' || game.status !== 'playing') {
      prevDominoHandIdsRef.current = null;
      setDominoNewlyDrawnTileId(null);
      return;
    }
    const currentIds = new Set(myDominoHand.map((t) => t.id));
    if (prevDominoGameIdRef.current !== game.id || !prevDominoHandIdsRef.current) {
      prevDominoGameIdRef.current = game.id;
      prevDominoHandIdsRef.current = currentIds;
      return;
    }
    const prevIds = prevDominoHandIdsRef.current;
    prevDominoHandIdsRef.current = currentIds;
    if (currentIds.size > prevIds.size) {
      const added = myDominoHand.find((t) => !prevIds.has(t.id));
      if (added) {
        setDominoNewlyDrawnTileId(added.id);
        const t = window.setTimeout(() => {
          setDominoNewlyDrawnTileId((cur) => (cur === added.id ? null : cur));
        }, 900);
        return () => window.clearTimeout(t);
      }
    }
  }, [game.gameType, game.status, game.id, myDominoHand]);

  // Briefly display "مرر" badge when any player auto-passes
  useEffect(() => {
    if (game.gameType !== 'domino') return;
    const passedAt = dominoSt.lastPassedAt ?? 0;
    const passedUid = dominoSt.lastPassedUid ?? null;
    if (passedAt > 0 && passedUid && passedAt !== prevDominoLastPassedAtRef.current) {
      prevDominoLastPassedAtRef.current = passedAt;
      setDominoPassBannerUid(passedUid);
      const t = window.setTimeout(() => {
        setDominoPassBannerUid(null);
      }, 1500);
      return () => window.clearTimeout(t);
    }
  }, [game.gameType, dominoSt.lastPassedAt, dominoSt.lastPassedUid]);

  // Automatic sequential draw (one tile at a time) & automatic pass when no playable tile exists
  useEffect(() => {
    if (
      game.gameType !== 'domino' ||
      game.status !== 'playing' ||
      dominoSt.phase === 'round_summary' ||
      !isMyTurn ||
      !amInGame ||
      isViewerForfeited ||
      isMyDominoAuto ||
      busy ||
      hasAnyPlayableDomino
    ) {
      setDominoAutoPassing(false);
      return;
    }

    const boneyardLeft = dominoSt.boneyardCount ?? 0;
    if (boneyardLeft > 0) {
      setDominoAutoPassing(false);
      const timer = window.setTimeout(() => {
        if (!inFlightRef.current) {
          void runAction({ type: 'draw' });
        }
      }, 620);
      return () => window.clearTimeout(timer);
    }

    setDominoAutoPassing(true);
    const timer = window.setTimeout(() => {
      if (!inFlightRef.current) {
        void runAction({ type: 'pass' });
      }
    }, 850);
    return () => window.clearTimeout(timer);
  }, [
    game.gameType,
    game.status,
    dominoSt.phase,
    dominoSt.boneyardCount,
    myDominoHand.length,
    isMyTurn,
    amInGame,
    isViewerForfeited,
    isMyDominoAuto,
    busy,
    hasAnyPlayableDomino,
  ]);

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
    gameSoundFx.unlock();
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await onPerformAction(game.id, action);
      if (!res.ok && res.error) {
        setErrorMsg(res.error);
        gameSoundFx.playErrorBuzz();
      }
    } finally {
      inFlightRef.current = false;
      setBusy(false);
    }
  };

  const handleSceneClick = (action: SceneClickAction) => {
    gameSoundFx.unlock();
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
            gameSoundFx.playPieceSelect();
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
        gameSoundFx.playPieceSelect();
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
    gameSoundFx.unlock();
    if (!isMyTurn || busy) return;
    const sides = getDominoPlayableSidesClient(
      tile,
      dominoSt.leftEnd ?? null,
      dominoSt.rightEnd ?? null
    );
    if (sides.length === 0) {
      gameSoundFx.playErrorBuzz();
      setErrorMsg('لا تطابق — هذه القطعة لا تطابق طرفي السلسلة');
      setRejectedDominoTileId(tile.id);
      if (rejectShakeTimerRef.current) {
        window.clearTimeout(rejectShakeTimerRef.current);
      }
      rejectShakeTimerRef.current = window.setTimeout(() => {
        setRejectedDominoTileId(null);
      }, 520);
      return;
    }
    setErrorMsg('');
    setRejectedDominoTileId(null);
    // Always select the tapped tile first so the player explicitly chooses where to place it on the board
    gameSoundFx.playPieceSelect();
    setSelectedDominoTile((prev) => (prev?.id === tile.id ? null : tile));
  };

  const handleUnoCardTap = (card: UnoCardItem) => {
    gameSoundFx.unlock();
    if (!isMyTurn || busy) return;
    const playable =
      (unoSt.phase !== 'drawn_playable' || card.id === unoSt.drawnCardId) &&
      (card.color === 'wild' ||
        card.color === unoSt.activeColor ||
        card.value === unoSt.topCard?.value);
    if (!playable) {
      gameSoundFx.playErrorBuzz();
      setErrorMsg('هذه البطاقة غير مطابقة للون أو الرمز الحالي.');
      return;
    }
    if (card.color === 'wild') {
      gameSoundFx.playPieceSelect();
      setPendingWildCard(card);
      return;
    }
    void runAction({ type: 'play_card', cardId: card.id });
  };

  const cycleCameraPreset = (preset: CameraPreset) => {
    gameSoundFx.unlock();
    gameSoundFx.playUiTap();
    setCameraPreset(preset);
    setPresetVersion((v) => v + 1);
  };

  const handleToggleSfx = () => {
    const next = !sfxMuted;
    setSfxMuted(next);
    gameSoundFx.setMuted(next);
  };

  // Render the dedicated 2D Royal Purple & Gold «خيوط الظل» board
  if (game.gameType === 'shadow_threads' && game.status !== 'waiting') {
    return (
      <div className="fixed inset-0 z-[70]">
        <ShadowThreadsBoard
          game={game}
          currentUser={currentUser}
          isSpectating={spectatorMode}
          wsReady={wsReady}
          busy={busy}
          errorMsg={errorMsg}
          micActive={Boolean(mySeat && !mySeat.isMuted)}
          micEnabled={Boolean(onToggleMic)}
          isDeafened={sfxMuted}
          canToggleDeafen
          activeSpeakerUids={activeSpeakerUids}
          agoraHasActiveSpeaker={agoraHasActiveSpeaker}
          unreadChatCount={unreadChatCount}
          hasChatHandler={Boolean(onSendMatchChat)}
          onPerformAction={onPerformAction}
          onToggleMic={onToggleMic}
          onToggleDeafen={handleToggleSfx}
          onToggleChat={() => setChatOpen((v) => !v)}
          onSelectPlayer={openPlayerProfile}
          onPlayAgain={onPlayAgain}
          onLeaveRoom={handleRequestExitOrForfeit}
        />

        {/* In-Match Live Chat Drawer for Shadow Threads */}
        {chatOpen && onSendMatchChat && (
          <div
            data-testid="shadow-chat-drawer"
            dir="rtl"
            className="pointer-events-auto fixed inset-x-2 bottom-20 z-[82] mx-auto w-full max-w-[380px] rounded-3xl border border-amber-300/40 bg-[#15082e]/97 p-3 shadow-[0_24px_60px_rgba(4,4,16,0.94)] backdrop-blur-md"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
              <div className="flex items-center gap-2">
                <MessageCircle className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <h3 className="font-display text-xs font-extrabold text-white">دردشة خيوط الظل</h3>
              </div>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                aria-label="إغلاق الدردشة"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-slate-300 hover:bg-white/20"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-2 max-h-44 space-y-1.5 overflow-y-auto px-0.5">
              {matchChatMessages.length === 0 ? (
                <p className="py-4 text-center text-[11px] text-purple-200/70">
                  لا توجد رسائل بعد. ألقِ التحية على منافسيك!
                </p>
              ) : (
                matchChatMessages.map((msg) => {
                  const isMine = msg.senderUid === currentUser.uid;
                  return (
                    <div
                      key={msg.id}
                      className={`flex items-start gap-2 ${isMine ? 'flex-row-reverse' : ''}`}
                    >
                      <Avatar
                        src={msg.senderAvatar || ''}
                        name={msg.senderName}
                        size="xs"
                      />
                      <div
                        className={`max-w-[78%] rounded-2xl px-2.5 py-1.5 text-[11.5px] ${
                          isMine
                            ? 'border border-amber-300/30 bg-violet-600/45 text-white'
                            : 'border border-white/10 bg-white/[0.08] text-slate-100'
                        }`}
                      >
                        {!isMine && (
                          <p className="mb-0.5 text-[9.5px] font-extrabold text-amber-300">
                            {msg.senderName}
                          </p>
                        )}
                        {msg.stickerUrl ? (
                          <img
                            src={msg.stickerUrl}
                            alt="ملصق"
                            loading="lazy"
                            decoding="async"
                            className="h-20 w-20 object-contain"
                          />
                        ) : (
                          <p className="break-words leading-snug">{msg.text}</p>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendChatSubmit();
              }}
              className="mt-2 flex items-center gap-1.5"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="اكتب رسالة سريعة..."
                className="min-h-[38px] flex-1 rounded-xl border border-amber-300/25 bg-white/10 px-3 text-xs text-white placeholder:text-purple-200/50 focus:border-amber-300 focus:outline-none"
              />
              <button
                type="submit"
                disabled={chatSending || !chatInput.trim()}
                className="luxe-gold-btn inline-flex min-h-[38px] items-center justify-center rounded-xl px-3.5 text-xs font-extrabold disabled:opacity-45"
              >
                إرسال
              </button>
            </form>
          </div>
        )}
      </div>
    );
  }

  // Render the dedicated Portrait 9:16 «أونو • صوتنا» room for active or finished UNO matches
  if (game.gameType === 'uno' && game.status !== 'waiting') {
    const firstOpponent = game.players.find((p) => p.uid !== currentUser.uid) ?? null;
    return (
      <div className="fixed inset-0 z-[70]">
        <UnoRoom
          game={game}
          currentUser={currentUser}
          mySeat={mySeat}
          matchChatMessages={matchChatMessages}
          wsReady={wsReady}
          isSpectating={spectatorMode}
          agoraHasActiveSpeaker={agoraHasActiveSpeaker}
          activeSpeakerUids={activeSpeakerUids}
          pinnedThrowsByUid={pinnedThrowsByUid}
          onToggleMic={onToggleMic}
          onOpenGifts={
            firstOpponent ? () => openPlayerGiftPicker(firstOpponent) : undefined
          }
          onSelectPlayer={openPlayerProfile}
          onPerformAction={onPerformAction}
          onSendMatchChat={onSendMatchChat}
          onPlayAgain={onPlayAgain}
          onLeaveRoom={handleRequestExitOrForfeit}
        />

        <ThrowableStageOverlay
          latestEvent={latestThrowEvent}
          sfxMuted={sfxMuted}
          seenIdsRef={seenThrowIdsRef}
          onImpactComplete={onThrowImpact}
        />

        {selectedProfilePlayer && (() => {
          const { profileUser, isBot, isSelf } = resolveModalProfile(
            selectedProfilePlayer,
            'لاعب في أونو • صوتنا'
          );
          const chosenGift =
            enabledGifts.find((g) => g.id === selectedGiftId) ?? enabledGifts[0] ?? null;

          return (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`ملف ${profileUser.displayName}`}
              data-testid="uno-opponent-profile-modal"
              onClick={() => setSelectedProfilePlayer(null)}
              className="fixed inset-0 z-[85] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
              dir="rtl"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[340px] rounded-3xl border border-amber-300/35 bg-gradient-to-b from-[#2b1354] to-[#120729] p-4 text-white shadow-2xl"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={profileUser.avatarUrl}
                      name={profileUser.displayName}
                      size="md"
                      isOnline={isBot ? false : profileUser.isOnline}
                      isPrimaryOwner={Boolean(profileUser.isPrimaryOwner)}
                      avatarFrameId={profileUser.equippedAvatarFrame}
                    />
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-sm font-extrabold text-amber-100">
                        {profileUser.displayName}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-amber-300/85">
                        {isBot ? 'بوت تدريبي آلي' : `@${profileUser.handle} · Lv.${profileUser.level}`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedProfilePlayer(null)}
                    aria-label="إغلاق"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-200 hover:bg-white/20"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {/* النبذة التعريفية */}
                <div className="mt-3 rounded-2xl border border-amber-300/20 bg-[#140729]/80 px-3 py-2">
                  <p className="text-[10px] font-bold text-amber-300/90">نبذة تعريفية</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-purple-50/90">
                    {profileUser.bio || 'لا توجد نبذة تعريفية بعد.'}
                  </p>
                </div>

                {onSendThrow && !isSelf && (
                  <div className="mt-3">
                    <ThrowableActionBar
                      title={`إرسال حركة إلى ${profileUser.displayName}`}
                      compact
                      onSelectAction={(actionId) => {
                        onSendThrow({
                          gameId: game.id,
                          actionId,
                          targetUid: selectedProfilePlayer.uid,
                          targetName: profileUser.displayName,
                        });
                        setSelectedProfilePlayer(null);
                      }}
                    />
                  </div>
                )}

                {profileFeedback && (
                  <div
                    className={`mt-3 rounded-2xl border px-3 py-2 text-[11px] font-bold ${
                      profileFeedback.type === 'ok'
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                        : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                    }`}
                  >
                    {profileFeedback.text}
                  </div>
                )}

                {isSelf ? (
                  <div className="mt-3 rounded-2xl border border-amber-300/25 bg-white/5 px-3 py-2 text-center text-[11px] text-amber-100/85">
                    ملفك الشخصي وإطارك المفعّل يظهران للجميع داخل اللعبة.
                  </div>
                ) : isBot ? (
                  <div className="mt-3 rounded-2xl border border-amber-300/25 bg-white/5 p-3 text-center text-xs text-purple-100">
                    هذا منافس ذكاء اصطناعي للتدريب. الهدايا متاحة مع اللاعبين الحقيقيين داخل الغرفة.
                  </div>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-amber-200">
                        إرسال هدية إلى {profileUser.displayName}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-num text-amber-300">
                        <Coins className="h-3 w-3" aria-hidden="true" />
                        {formatUserCoins(currentUser)}
                      </span>
                    </div>

                    {enabledGifts.length === 0 ? (
                      <p className="rounded-xl bg-white/5 py-4 text-center text-xs text-purple-200/75">
                        لا توجد هدايا متاحة حالياً.
                      </p>
                    ) : (
                      <>
                        <div className="grid max-h-44 grid-cols-3 gap-1.5 overflow-y-auto">
                          {enabledGifts.map((g) => {
                            const selected = chosenGift?.id === g.id;
                            return (
                              <button
                                key={g.id}
                                type="button"
                                onClick={() => setSelectedGiftId(g.id)}
                                className={`flex flex-col items-center gap-1 rounded-2xl border p-2 text-center transition-all ${
                                  selected
                                    ? 'border-amber-300 bg-amber-400/20 ring-1 ring-amber-300'
                                    : 'border-white/10 bg-white/[0.04] hover:bg-white/10'
                                }`}
                              >
                                <GiftSvg
                                  giftId={g.id}
                                  imageUrl={g.imageUrl}
                                  alt={g.name}
                                  className="h-9 w-9"
                                />
                                <span className="line-clamp-1 text-[10px] font-bold text-white">
                                  {g.name}
                                </span>
                                <span className="font-mono-num text-[9.5px] font-extrabold text-amber-300">
                                  {g.price}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            {[1, 5, 10].map((q) => (
                              <button
                                key={q}
                                type="button"
                                onClick={() => setGiftQty(q)}
                                className={`min-h-[30px] rounded-lg px-2.5 font-mono-num text-[11px] font-extrabold ${
                                  giftQty === q
                                    ? 'bg-amber-400 text-[#090814]'
                                    : 'border border-white/12 bg-white/[0.06] text-slate-200'
                                }`}
                              >
                                ×{q}
                              </button>
                            ))}
                          </div>
                          {chosenGift && (
                            <span className="font-mono-num text-[11px] font-extrabold text-amber-200">
                              {(chosenGift.price * giftQty).toLocaleString('en-US')}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={profileActionBusy || !chosenGift || !onSendMatchGift}
                          onClick={() =>
                            void (async () => {
                              if (!chosenGift || !onSendMatchGift) return;
                              setProfileActionBusy(true);
                              const res = await onSendMatchGift(
                                game.id,
                                chosenGift,
                                profileUser.uid,
                                profileUser.displayName,
                                giftQty
                              );
                              setProfileActionBusy(false);
                              if (res.ok) {
                                setProfileFeedback({
                                  type: 'ok',
                                  text: `تم إرسال ${chosenGift.name} بنجاح!`,
                                });
                                setSelectedProfilePlayer(null);
                              } else {
                                setProfileFeedback({
                                  type: 'err',
                                  text: res.error || 'تعذر إرسال الهدية.',
                                });
                              }
                            })()
                          }
                          className="luxe-gold-btn inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold disabled:opacity-50"
                        >
                          {profileActionBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <>
                              <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>إرسال الهدية</span>
                            </>
                          )}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {confirmForfeitOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="تأكيد الخروج والانسحاب"
            data-testid="forfeit-confirm-modal"
            className="pointer-events-auto fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            dir="rtl"
          >
            <div className="w-full max-w-sm rounded-3xl border-2 border-rose-400/55 bg-gradient-to-b from-[#2b1046] via-[#1b0933] to-[#110524] p-5 text-center text-white shadow-[0_24px_70px_rgba(4,2,14,0.92)]">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-rose-400/55 bg-rose-500/20 text-rose-300 shadow-[0_0_24px_rgba(244,63,94,0.3)]">
                <AlertTriangle className="h-7 w-7" aria-hidden="true" />
              </div>

              <h3 className="mt-3 font-display text-base font-black text-rose-100">
                تنبيه: ستخسر هذه الجولة
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-200">
                في حال الخروج أو الانسحاب الآن ستُحتسب هذه الجولة خسارة عليك ولن تحصل على مكافأة الفوز، وستظهر لك نتيجة المباراة مباشرة.
              </p>
              {game.players.length > 2 && (
                <p className="mt-1.5 rounded-xl border border-amber-300/25 bg-amber-400/10 px-3 py-1.5 text-[11px] font-bold text-amber-200">
                  سيستمر باقي اللاعبين في إكمال هذه الجولة تلقائياً.
                </p>
              )}

              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={busy}
                  data-testid="confirm-forfeit-btn"
                  onClick={() =>
                    void (async () => {
                      await runAction({ type: 'forfeit' });
                      setConfirmForfeitOpen(false);
                    })()
                  }
                  className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-rose-300/60 bg-gradient-to-b from-rose-500 to-rose-700 px-3 text-xs font-black text-white shadow-lg transition-transform active:scale-95 disabled:opacity-50"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Flag className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>تأكيد الانسحاب (خسارة)</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  data-testid="cancel-forfeit-btn"
                  onClick={() => {
                    gameSoundFx.playUiTap();
                    setConfirmForfeitOpen(false);
                  }}
                  className="inline-flex min-h-[46px] items-center justify-center rounded-2xl border border-white/20 bg-white/10 px-3 text-xs font-extrabold text-white transition-colors hover:bg-white/20 disabled:opacity-50"
                >
                  متابعة اللعب
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Render the dedicated Portrait 9:16 Royal Purple & Gold «الشطرنج 3D» room
  if (game.gameType === 'chess' && game.status !== 'waiting') {
    const firstOpponent = game.players.find((p) => p.uid !== currentUser.uid) ?? null;
    const myChessColor: 'w' | 'b' =
      game.players.find((p) => p.uid === currentUser.uid)?.color === 'black' ? 'b' : 'w';
    const isFinished = game.status === 'finished';
    const isWinner = isFinished && game.winnerUid === currentUser.uid;
    const isDraw = isFinished && !game.winnerUid;
    const chessOutcome = (game.state as { outcome?: string })?.outcome;

    return (
      <div className="fixed inset-0 z-[70]">
        <ChessRoom
          game={game}
          currentUser={currentUser}
          contextTitle={contextTitle}
          mySeat={mySeat}
          matchChatMessages={matchChatMessages}
          latestChatPreview={chatOpen ? null : latestChatPreview}
          wsReady={wsReady}
          isSpectating={spectatorMode}
          agoraHasActiveSpeaker={agoraHasActiveSpeaker}
          activeSpeakerUids={activeSpeakerUids}
          activeAvatarStickers={activeAvatarStickers}
          sfxMuted={sfxMuted}
          selectedSquare={selectedSquare}
          busy={busy}
          errorMsg={errorMsg}
          onSelectSquare={setSelectedSquare}
          onToggleSfx={handleToggleSfx}
          onToggleMic={onToggleMic}
          onOpenChat={() => setChatOpen((v) => !v)}
          onOpenGifts={
            firstOpponent ? () => openPlayerGiftPicker(firstOpponent) : undefined
          }
          onSendThrow={
            onSendThrow
              ? (payload) =>
                  onSendThrow({
                    gameId: game.id,
                    actionId: payload.actionId,
                    targetUid: payload.targetUid,
                    targetName: payload.targetName,
                  })
              : undefined
          }
          onSelectPlayer={openPlayerProfile}
          onPerformMove={(from, to) => {
            void runAction({ type: 'move', from, to });
          }}
          onRequestPromotion={(from, to) => {
            setPendingPromotionMove({ from, to });
          }}
          onRequestExitOrForfeit={handleRequestExitOrForfeit}
          pinnedThrowsByUid={pinnedThrowsByUid}
        />

        <ThrowableStageOverlay
          latestEvent={latestThrowEvent}
          sfxMuted={sfxMuted}
          seenIdsRef={seenThrowIdsRef}
          onImpactComplete={onThrowImpact}
        />

        {/* Floating Reactions & Stickers Layer for Chess (synced across all players) */}
        {floatingReactions.length > 0 && (
          <div className="pointer-events-none fixed inset-x-0 bottom-28 z-[84] h-48 overflow-hidden">
            {floatingReactions.map((r) => (
              <div
                key={r.id}
                style={{ left: `${r.leftPct}%` }}
                className="animate-float-reaction absolute bottom-0 flex -translate-x-1/2 flex-col items-center"
              >
                {r.stickerUrl ? (
                  <img
                    src={r.stickerUrl}
                    alt="ملصق"
                    decoding="async"
                    className="h-20 w-20 object-contain drop-shadow-[0_8px_18px_rgba(0,0,0,0.7)]"
                  />
                ) : (
                  <span className="text-4xl drop-shadow-lg">{r.emoji}</span>
                )}
                {r.senderName && (
                  <span className="rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-bold text-amber-200 whitespace-nowrap">
                    {r.senderName}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Chess Promotion Chooser Modal (using carved gold/ivory or black/gold sprites) */}
        {pendingPromotionMove && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="اختر قطعة الترقية"
            className="fixed inset-0 z-[85] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            dir="rtl"
          >
            <div className="w-full max-w-[320px] rounded-3xl border border-amber-300/50 bg-gradient-to-b from-[#2f1557] to-[#130626] p-4 text-center shadow-2xl">
              <h3 className="font-display text-sm font-black text-amber-200">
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
                ).map(([code, label]) => {
                  const asset = getChessPieceAsset(`${myChessColor}${code}`);
                  return (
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
                      className="flex min-h-[74px] flex-col items-center justify-center gap-1 rounded-2xl border border-amber-300/45 bg-amber-400/10 p-1.5 text-[11px] font-black text-amber-100 transition-transform hover:bg-amber-400/20 active:scale-95"
                    >
                      {asset && (
                        <img
                          src={asset}
                          alt={label}
                          className="h-10 w-10 object-contain drop-shadow"
                          draggable={false}
                        />
                      )}
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* In-Match Live Chat Drawer */}
        {chatOpen && onSendMatchChat && (
          <div
            data-testid="match-chat-drawer"
            dir="rtl"
            className="pointer-events-auto fixed inset-x-2 bottom-20 z-[82] mx-auto w-full max-w-[380px] rounded-3xl border border-amber-300/35 bg-[#15082e]/97 p-3 shadow-[0_24px_60px_rgba(4,4,16,0.94)] backdrop-blur-md"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
              <div className="flex items-center gap-2">
                <MessageCircle className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <h3 className="font-display text-xs font-extrabold text-white">دردشة الشطرنج</h3>
              </div>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                aria-label="إغلاق الدردشة"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-slate-300 hover:bg-white/20"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-2 max-h-44 space-y-1.5 overflow-y-auto px-0.5">
              {matchChatMessages.length === 0 ? (
                <p className="py-5 text-center text-[11px] text-purple-200/70">
                  لا توجد رسائل بعد. ألقِ التحية على منافسك!
                </p>
              ) : (
                matchChatMessages.map((msg) => {
                  const isMine = msg.senderUid === currentUser.uid;
                  return (
                    <div
                      key={msg.id}
                      className={`flex items-start gap-2 ${isMine ? 'flex-row-reverse' : ''}`}
                    >
                      <Avatar
                        src={msg.senderAvatar || ''}
                        name={msg.senderName}
                        size="xs"
                        avatarFrameId={
                          game.players.find((gp) => gp.uid === msg.senderUid)?.avatarFrame ||
                          (msg.senderUid === currentUser.uid ? currentUser.equippedAvatarFrame : undefined)
                        }
                      />
                      <div
                        className={`max-w-[78%] rounded-2xl px-2.5 py-1.5 text-[11.5px] ${
                          isMine
                            ? 'border border-amber-300/30 bg-violet-600/45 text-white'
                            : 'border border-white/10 bg-white/[0.08] text-slate-100'
                        }`}
                      >
                        {!isMine && (
                          <p className="mb-0.5 text-[9.5px] font-extrabold text-amber-300">
                            {msg.senderName}
                          </p>
                        )}
                        {msg.stickerUrl ? (
                          <img
                            src={msg.stickerUrl}
                            alt="ملصق"
                            loading="lazy"
                            decoding="async"
                            className="h-20 w-20 object-contain"
                          />
                        ) : (
                          <p className="break-words leading-snug">{msg.text}</p>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-1">
              {MATCH_QUICK_CHAT_PHRASES.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  disabled={chatSending}
                  onClick={() => void handleSendChatSubmit(phrase)}
                  className="shrink-0 rounded-full border border-white/12 bg-white/[0.06] px-2.5 py-1 text-[10px] font-bold text-amber-100 hover:border-amber-300/40"
                >
                  {phrase}
                </button>
              ))}
            </div>

            {chatStickersOpen && (
              <div className="mt-2">
                <GameStickerPicker
                  currentUser={currentUser}
                  disabled={chatSending}
                  onSelectSticker={(url) => void handleSendChatSubmit('', url)}
                />
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendChatSubmit();
              }}
              className="mt-1.5 flex items-center gap-1.5"
            >
              <button
                type="button"
                onClick={() => setChatStickersOpen((prev) => !prev)}
                aria-label="ملصقاتي"
                data-testid="chess-chat-stickers-toggle"
                className={`inline-flex h-[38px] w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  chatStickersOpen
                    ? 'border-amber-400 bg-amber-400/25 text-amber-200'
                    : 'border-white/15 bg-[#0a0418] text-amber-200 hover:bg-white/10'
                }`}
              >
                <Smile className="h-4 w-4" aria-hidden="true" />
              </button>
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                maxLength={300}
                placeholder="اكتب رسالة..."
                className="min-h-[38px] flex-1 rounded-xl border border-white/15 bg-[#0a0418] px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/55 focus:outline-none"
              />
              <button
                type="submit"
                disabled={chatSending || !chatInput.trim()}
                aria-label="إرسال"
                className="luxe-gold-btn inline-flex h-[38px] w-10 shrink-0 items-center justify-center rounded-xl disabled:opacity-45"
              >
                {chatSending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </form>
          </div>
        )}

        {/* Opponent Profile / Gift Modal */}
        {selectedProfilePlayer && (() => {
          const { profileUser, isBot, isSelf } = resolveModalProfile(
            selectedProfilePlayer,
            'لاعب في الشطرنج • صوتنا'
          );
          const chosenGift =
            enabledGifts.find((g) => g.id === selectedGiftId) ?? enabledGifts[0] ?? null;

          return (
            <div
              role="dialog"
              aria-modal="true"
              onClick={() => setSelectedProfilePlayer(null)}
              className="fixed inset-0 z-[86] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
              dir="rtl"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[340px] rounded-3xl border border-amber-300/40 bg-gradient-to-b from-[#2b1354] to-[#120729] p-4 text-white shadow-2xl"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar
                      src={profileUser.avatarUrl}
                      name={profileUser.displayName}
                      size="md"
                      isOnline={isBot ? false : profileUser.isOnline}
                      isPrimaryOwner={Boolean(profileUser.isPrimaryOwner)}
                      avatarFrameId={profileUser.equippedAvatarFrame}
                    />
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-sm font-extrabold text-amber-100">
                        {profileUser.displayName}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-amber-300/85">
                        {isBot ? 'بوت تدريبي آلي' : `@${profileUser.handle} · Lv.${profileUser.level}`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedProfilePlayer(null)}
                    aria-label="إغلاق"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-200 hover:bg-white/20"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {/* النبذة التعريفية */}
                <div className="mt-3 rounded-2xl border border-amber-300/20 bg-[#140729]/80 px-3 py-2">
                  <p className="text-[10px] font-bold text-amber-300/90">نبذة تعريفية</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-purple-50/90">
                    {profileUser.bio || 'لا توجد نبذة تعريفية بعد.'}
                  </p>
                </div>

                {onSendThrow && !isSelf && (
                  <div className="mt-3">
                    <ThrowableActionBar
                      title={`إرسال حركة إلى ${profileUser.displayName}`}
                      compact
                      onSelectAction={(actionId) => {
                        onSendThrow({
                          gameId: game.id,
                          actionId,
                          targetUid: selectedProfilePlayer.uid,
                          targetName: profileUser.displayName,
                        });
                        setSelectedProfilePlayer(null);
                      }}
                    />
                  </div>
                )}

                {profileFeedback && (
                  <div
                    className={`mt-3 rounded-2xl border px-3 py-2 text-[11px] font-bold ${
                      profileFeedback.type === 'ok'
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                        : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                    }`}
                  >
                    {profileFeedback.text}
                  </div>
                )}

                {isSelf ? (
                  <div className="mt-3 rounded-2xl border border-amber-300/25 bg-white/5 px-3 py-2 text-center text-[11px] text-amber-100/85">
                    ملفك الشخصي وإطارك المفعّل يظهران للجميع داخل اللعبة.
                  </div>
                ) : isBot ? (
                  <div className="mt-3 rounded-2xl border border-amber-300/25 bg-white/5 p-3 text-center text-xs text-purple-100">
                    هذا منافس ذكاء اصطناعي للتدريب. الهدايا متاحة مع اللاعبين الحقيقيين داخل الغرفة.
                  </div>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-amber-200">
                        إرسال هدية إلى {profileUser.displayName}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-num text-amber-300">
                        <Coins className="h-3 w-3" aria-hidden="true" />
                        {formatUserCoins(currentUser)}
                      </span>
                    </div>
                    {enabledGifts.length > 0 && (
                      <>
                        <div className="grid max-h-40 grid-cols-3 gap-1.5 overflow-y-auto">
                          {enabledGifts.map((g) => (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => setSelectedGiftId(g.id)}
                              className={`flex flex-col items-center gap-1 rounded-2xl border p-2 text-center ${
                                chosenGift?.id === g.id
                                  ? 'border-amber-300 bg-amber-400/20'
                                  : 'border-white/10 bg-white/[0.04]'
                              }`}
                            >
                              <GiftSvg giftId={g.id} imageUrl={g.imageUrl} alt={g.name} className="h-8 w-8" />
                              <span className="line-clamp-1 text-[10px] font-bold">{g.name}</span>
                              <span className="font-mono-num text-[9.5px] font-extrabold text-amber-300">{g.price}</span>
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          disabled={profileActionBusy || !chosenGift || !onSendMatchGift}
                          onClick={() =>
                            void (async () => {
                              if (!chosenGift || !onSendMatchGift) return;
                              setProfileActionBusy(true);
                              const res = await onSendMatchGift(
                                game.id,
                                chosenGift,
                                profileUser.uid,
                                profileUser.displayName,
                                giftQty
                              );
                              setProfileActionBusy(false);
                              if (res.ok) {
                                setProfileFeedback({
                                  type: 'ok',
                                  text: `تم إرسال ${chosenGift.name} بنجاح!`,
                                });
                                setSelectedProfilePlayer(null);
                              } else {
                                setProfileFeedback({
                                  type: 'err',
                                  text: res.error || 'تعذر إرسال الهدية.',
                                });
                              }
                            })()
                          }
                          className="luxe-gold-btn inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold disabled:opacity-50"
                        >
                          {profileActionBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <span>إرسال الهدية</span>}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* Forfeit Confirm Modal */}
        {confirmForfeitOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="تأكيد الخروج والانسحاب"
            data-testid="forfeit-confirm-modal"
            className="pointer-events-auto fixed inset-0 z-[84] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            dir="rtl"
          >
            <div className="w-full max-w-sm rounded-3xl border-2 border-rose-400/55 bg-gradient-to-b from-[#2b1046] via-[#1b0933] to-[#110524] p-5 text-center text-white shadow-[0_24px_70px_rgba(4,2,14,0.92)]">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-rose-400/55 bg-rose-500/20 text-rose-300">
                <AlertTriangle className="h-7 w-7" aria-hidden="true" />
              </div>
              <h3 className="mt-3 font-display text-base font-black text-rose-100">
                تنبيه: ستخسر هذه الجولة
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-200">
                في حال الانسحاب الآن ستُحتسب مباراة الشطرنج خسارة عليك.
              </p>
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={busy}
                  data-testid="confirm-forfeit-btn"
                  onClick={() =>
                    void (async () => {
                      await runAction({ type: 'forfeit' });
                      setConfirmForfeitOpen(false);
                    })()
                  }
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-rose-300/60 bg-gradient-to-b from-rose-500 to-rose-700 px-3 text-xs font-black text-white shadow-lg"
                >
                  <Flag className="h-4 w-4" aria-hidden="true" />
                  <span>تأكيد الانسحاب</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  data-testid="cancel-forfeit-btn"
                  onClick={() => {
                    gameSoundFx.playUiTap();
                    setConfirmForfeitOpen(false);
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-2xl border border-white/20 bg-white/10 px-3 text-xs font-extrabold text-white"
                >
                  متابعة اللعب
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Finished Match Royal Result Modal */}
        {isFinished && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="نتيجة مباراة الشطرنج"
            data-testid="chess-result-modal"
            className="fixed inset-0 z-[83] flex items-center justify-center bg-black/72 p-4 backdrop-blur-sm"
            dir="rtl"
          >
            <div className="w-full max-w-[330px] rounded-3xl border-2 border-amber-300/60 bg-gradient-to-b from-[#331460] via-[#1c0938] to-[#0f0422] p-5 text-center shadow-[0_24px_70px_rgba(0,0,0,0.85)]">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 border-amber-300/80 bg-amber-400/15 shadow-[0_0_24px_rgba(251,191,36,0.4)]">
                <Trophy className="h-8 w-8 text-amber-300" aria-hidden="true" />
              </div>
              <h3 className="mt-3 font-display text-lg font-black text-amber-200">
                {isDraw ? 'تعادل متكافئ!' : isWinner ? 'مبروك! فزت بالمباراة' : 'انتهت الجولة'}
              </h3>
              <p className="mt-1.5 text-xs text-purple-100/90">
                {chessOutcome === 'checkmate'
                  ? 'كش مات حاسمة على الرقعة الملكية.'
                  : chessOutcome === 'resigned'
                    ? 'انتهت المباراة بالانسحاب.'
                    : chessOutcome === 'stalemate'
                      ? 'تعادل بسبب عدم توفر نقلات قانونية.'
                      : 'مواجهة شطرنج رائعة!'}
              </p>
              <div className="mt-4 flex flex-col gap-2">
                {onPlayAgain && (
                  <button
                    type="button"
                    onClick={() => void onPlayAgain(game)}
                    className="luxe-gold-btn min-h-[44px] w-full rounded-2xl text-xs font-black"
                  >
                    جولة جديدة
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCloseView}
                  className="min-h-[42px] w-full rounded-2xl border border-white/20 bg-white/10 text-xs font-bold text-white hover:bg-white/20"
                >
                  العودة للغرفة
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const snlSelfPlayer =
    game.players.find((p) => p.uid === currentUser.uid) ?? game.players[0];
  const snlOpponents = snlSelfPlayer
    ? game.players.filter((p) => p.uid !== snlSelfPlayer.uid)
    : [];
  const snlIsOneVsOne = game.players.length === 2;
  const snlSeats = {
    self: snlSelfPlayer ?? null,
    topRight: snlIsOneVsOne ? snlOpponents[0] ?? null : null,
    top:
      game.players.length === 3
        ? snlOpponents[0] ?? null
        : game.players.length >= 4
          ? snlOpponents[1] ?? null
          : null,
    right: game.players.length >= 4 ? snlOpponents[0] ?? null : null,
    left:
      game.players.length === 3
        ? snlOpponents[1] ?? null
        : game.players.length >= 4
          ? snlOpponents[2] ?? null
          : null,
  };

  const renderSnlPlayerCard = (
    p: RoomGameState['players'][number],
    variant: 'full' | 'side' = 'full'
  ) => {
    const isTurn = p.uid === game.currentTurnUid && game.status === 'playing';
    const isSelf = p.uid === currentUser.uid;
    const isBot = p.uid.startsWith('bot_practice_');
    const matchedProfile = isSelf
      ? currentUser
      : communityUsers.find((u) => u.uid === p.uid) ??
        friends.find((f) => f.uid === p.uid);
    const playerLevel = isBot ? 18 : matchedProfile?.level ?? 12;
    const playerCoinsText = isBot
      ? '8,450'
      : matchedProfile
        ? formatUserCoins(matchedProfile)
        : '1,200';
    const pColor = p.color ?? 'red';
    const clrStyle = SNL_PLAYER_STYLES[pColor] ?? SNL_PLAYER_STYLES.red;
    const sqPos = snlSt.positions?.[p.uid] ?? 0;
    const isOnlineFlag = isBot ? true : matchedProfile?.isOnline ?? true;
    const isForfeited = (game.forfeitedUids ?? []).includes(p.uid);

    const handleCardClick = () => {
      if (!isSelf) {
        openPlayerProfile(p);
      } else {
        setSnlPopover((prev) => (prev === 'ranks' ? 'none' : 'ranks'));
      }
    };

    if (variant === 'side') {
      return (
        <button
          key={p.uid}
          type="button"
          onClick={handleCardClick}
          data-testid={isSelf ? `game-player-self-${p.uid}` : `game-player-avatar-${p.uid}`}
          aria-label={`ملف اللاعب ${p.displayName}`}
          className={`pointer-events-auto relative flex w-[62px] flex-col items-center gap-1 rounded-2xl border px-1 py-2 text-center shadow-[0_8px_20px_rgba(4,2,14,0.78)] transition-all active:scale-95 ${
            isTurn
              ? 'border-amber-300 bg-gradient-to-b from-[#341668]/95 via-[#240e4a]/95 to-[#180834]/96 ring-2 ring-amber-400/55 shadow-[0_0_20px_rgba(251,191,36,0.45)]'
              : 'border-amber-400/45 bg-gradient-to-b from-[#1e0c40]/92 via-[#180933]/94 to-[#120626]/95'
          }`}
        >
          {isTurn && (
            <span className="absolute -top-3 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border border-fuchsia-300/75 bg-[#2a1154] px-1.5 py-0.5 text-[8.5px] font-black text-fuchsia-100 shadow">
              {!snakesAnimLocked && !isTurnPlayerAuto && snlSecondsLeft !== null
                ? `${snlSecondsLeft}ث`
                : 'دوره'}
            </span>
          )}
          <div className="relative shrink-0">
            <RoyalCrownSvg className="pointer-events-none absolute -top-2.5 left-1/2 z-20 h-3 w-5 -translate-x-1/2" />
            <div
              data-throw-target-uid={p.uid}
              className={`relative rounded-full p-[2px] ${
                isTurn
                  ? 'bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600'
                  : 'bg-gradient-to-b from-amber-300/80 via-amber-500/75 to-amber-700'
              }`}
            >
              <div className="flex aspect-square items-center justify-center rounded-full bg-[#1a0a38] p-0.5">
                <Avatar
                  src={p.avatarUrl}
                  name={p.displayName}
                  size="xs"
                  avatarFrameId={p.uid === currentUser.uid ? currentUser.equippedAvatarFrame : p.avatarFrame}
                />
              </div>
              <PinnedThrowBadge
                pinned={pinnedThrowsByUid[p.uid] ?? null}
                size="sm"
                className="-left-2 top-1/2 -translate-y-1/2"
              />
            </div>
            <span className="absolute -bottom-1 left-1/2 z-20 inline-flex min-w-[16px] -translate-x-1/2 items-center justify-center rounded border border-amber-200 bg-[#2d1058] px-0.5 font-mono-num text-[7.5px] font-black leading-tight text-amber-200">
              {playerLevel}
            </span>
          </div>
          <span className="mt-0.5 w-full truncate text-[9.5px] font-black leading-tight text-white">
            {p.displayName.split(' ')[0]}
          </span>
          <div className="flex items-center justify-center gap-0.5">
            <RoyalPawnBadgeSvg
              colorHex={clrStyle.hex}
              darkHex={clrStyle.hexDark}
              className="h-2.5 w-2.5 shrink-0"
            />
            <span className="rounded-full border border-sky-400/35 bg-[#1b2266]/90 px-1 py-0.5 font-mono-num text-[8px] font-extrabold leading-none text-sky-200">
              {isForfeited ? 'انسحب' : sqPos > 0 ? `خ${sqPos}` : 'بداية'}
            </span>
          </div>
        </button>
      );
    }

    return (
      <button
        key={p.uid}
        type="button"
        onClick={handleCardClick}
        data-testid={isSelf ? `game-player-self-${p.uid}` : `game-player-avatar-${p.uid}`}
        aria-label={`ملف اللاعب ${p.displayName}`}
        className="pointer-events-auto group relative flex w-full min-w-0 items-center text-right transition-transform active:scale-[0.985]"
      >
        {/* Floating "دورك الآن" / Active Turn Tab */}
        {isTurn && (
          <div
            className={`absolute -top-3.5 left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-black shadow-lg ${
              isSelf
                ? 'border-amber-200 bg-gradient-to-r from-[#3a166e] via-[#532098] to-[#3a166e] text-amber-100 shadow-[0_0_16px_rgba(251,191,36,0.6)]'
                : 'border-fuchsia-300/75 bg-[#2a1154] text-fuchsia-100 shadow-[0_0_12px_rgba(192,132,252,0.45)]'
            }`}
          >
            <Dices className="h-3 w-3 text-amber-300" aria-hidden="true" />
            <span>{isSelf ? 'دورك الآن' : `دور ${p.displayName}`}</span>
            {!snakesAnimLocked && !isTurnPlayerAuto && snlSecondsLeft !== null && (
              <span
                className={`font-mono-num text-[9.5px] ${
                  snlSecondsLeft <= 4 ? 'text-rose-300' : 'text-emerald-300'
                }`}
              >
                · {snlSecondsLeft}ث
              </span>
            )}
          </div>
        )}

        {/* Ornate Crowned + Laurel Avatar Medallion + Level Shield */}
        <div className="relative z-10 flex shrink-0 items-center justify-center">
          <RoyalCrownSvg className="pointer-events-none absolute -top-3 left-1/2 z-20 h-3.5 w-6 -translate-x-1/2 drop-shadow-[0_2px_4px_rgba(0,0,0,0.7)]" />
          <svg
            viewBox="0 0 64 56"
            className="pointer-events-none absolute -inset-1 z-10 h-[calc(100%+8px)] w-[calc(100%+8px)]"
            aria-hidden="true"
          >
            <path
              d="M14 44 C7 36, 6 24, 11 16 M11 40 C6 33, 6 23, 9 19"
              fill="none"
              stroke="#fbbf24"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d="M50 44 C57 36, 58 24, 53 16 M53 40 C58 33, 58 23, 55 19"
              fill="none"
              stroke="#fbbf24"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
          <div
            data-throw-target-uid={p.uid}
            className={`relative rounded-full p-[2.5px] shadow-md ${
              isTurn
                ? 'bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 shadow-[0_0_16px_rgba(251,191,36,0.7)]'
                : 'bg-gradient-to-b from-amber-300/85 via-amber-500/80 to-amber-700'
            }`}
          >
            <div className="flex aspect-square items-center justify-center rounded-full bg-[#1a0a38] p-0.5">
              <Avatar
                src={p.avatarUrl}
                name={p.displayName}
                size="sm"
                avatarFrameId={p.uid === currentUser.uid ? currentUser.equippedAvatarFrame : p.avatarFrame}
              />
            </div>
            <PinnedThrowBadge
              pinned={pinnedThrowsByUid[p.uid] ?? null}
              size="sm"
              className="-left-2.5 top-1/2 -translate-y-1/2"
            />
          </div>
          <span
            className="absolute -bottom-1.5 left-1/2 z-20 inline-flex min-w-[20px] -translate-x-1/2 items-center justify-center rounded-b-md rounded-t-sm border border-amber-200 bg-gradient-to-b from-[#3b1575] to-[#1d083d] px-1 font-mono-num text-[9px] font-black leading-tight text-amber-200 shadow"
          >
            {playerLevel}
          </span>
        </div>

        {/* Slim Horizontal Royal Purple-Gold Player Bar */}
        <div
          className={`-ms-4 flex min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-e-2xl rounded-s-lg border ps-5 pe-2 py-1.5 transition-all ${
            isTurn
              ? 'border-amber-300 bg-gradient-to-r from-[#281054]/96 via-[#35156d]/96 to-[#210c46]/96 ring-2 ring-amber-400/55 shadow-[inset_0_1px_0_rgba(254,240,138,0.28),0_0_24px_rgba(251,191,36,0.52),0_0_32px_rgba(168,85,247,0.4)]'
              : 'border-amber-400/45 bg-gradient-to-r from-[#1a0b38]/95 via-[#230e48]/95 to-[#15082d]/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_6px_16px_rgba(5,2,14,0.72)]'
          }`}
        >
          <div className="flex items-center justify-between gap-1 min-w-0">
            <div className="flex items-center gap-1 min-w-0">
              <span className="truncate text-[11px] sm:text-xs font-black text-white">
                {p.displayName}
              </span>
              <VerifiedRosetteSvg className="h-3.5 w-3.5 shrink-0" />
            </div>

            <span
              title={`لون الحجر: ${clrStyle.label}`}
              className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-white/15 bg-black/35 px-1.5 py-0.5 text-[9px] font-extrabold text-white"
            >
              <RoyalPawnBadgeSvg
                colorHex={clrStyle.hex}
                darkHex={clrStyle.hexDark}
                className="h-3 w-3 shrink-0"
              />
              <span className="hidden sm:inline">{clrStyle.label}</span>
            </span>
          </div>

          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="inline-flex items-center gap-0.5 font-mono-num text-[10px] font-black text-amber-300">
                <Coins className="h-3 w-3 shrink-0 text-amber-400" aria-hidden="true" />
                <span className="truncate">{playerCoinsText}</span>
              </span>

              <span className="inline-flex items-center gap-0.5 rounded-full border border-sky-400/35 bg-[#1b2266]/90 px-1.5 py-0.5 font-mono-num text-[9px] font-extrabold text-sky-200">
                {isForfeited ? 'منسحب' : sqPos > 0 ? `خ ${sqPos}` : 'البداية'}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <span
                className={`h-2 w-2 rounded-full ${
                  isOnlineFlag
                    ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]'
                    : 'bg-slate-500'
                }`}
              />
              {isBot ? (
                <Bot className="h-3 w-3 text-emerald-300" aria-hidden="true" />
              ) : (
                <Wifi className="h-3 w-3 text-slate-200/85" aria-hidden="true" />
              )}
            </div>
          </div>
        </div>
      </button>
    );
  };

  return (
    <div
      data-testid="game-play-arena-3d"
      className="fixed inset-0 z-[70] flex h-[100dvh] w-full flex-col overflow-hidden bg-[#190836] bg-[linear-gradient(180deg,#250d4d_0%,#170733_52%,#110528_100%)] text-white"
    >
      {/* Full-Viewport Interactive Arena */}
      <div className="relative flex-1 min-h-0">
        {game.gameType === 'domino' ? (() => {
          const orderedPlayers = amInGame
            ? [
                ...game.players.filter((p) => p.uid === currentUser.uid),
                ...game.players.filter((p) => p.uid !== currentUser.uid),
              ]
            : game.players;
          const selfUid = orderedPlayers[0]?.uid ?? currentUser.uid;
          const oppUid = orderedPlayers[1]?.uid ?? '';
          const activeMatchMode: DominoMatchMode =
            dominoSt.matchMode ?? game.matchMode ?? 'points';
          const activeTargetPoints =
            dominoSt.targetPoints ?? game.targetPoints ?? 101;
          const activeRoundNumber = dominoSt.roundNumber ?? 1;
          const roundScoresMap = dominoSt.roundScores ?? {};
          const myScore = roundScoresMap[selfUid] ?? 0;
          const oppScore = roundScoresMap[oppUid] ?? 0;
          const scoreSummaryText =
            orderedPlayers.length <= 2
              ? `${myScore} — ${oppScore}`
              : orderedPlayers
                  .map((p) => `${p.displayName.split(' ')[0]}: ${roundScoresMap[p.uid] ?? 0}`)
                  .join(' · ');

          const playerCards: DominoPlayerCardData[] = orderedPlayers.map((p) => {
            const pForfeited = (game.forfeitedUids ?? []).includes(p.uid);
            const isTurn = !pForfeited && p.uid === game.currentTurnUid && game.status === 'playing';
            const isSelf = p.uid === currentUser.uid;
            const isBot = p.uid.startsWith('bot_practice_');
            const isAuto = isBot || Boolean(dominoSt.autoPlayByUid?.[p.uid]);
            const matchedProfile = isSelf
              ? currentUser
              : communityUsers.find((u) => u.uid === p.uid) ??
                friends.find((f) => f.uid === p.uid);
            return {
              player: {
                ...p,
                avatarFrame: isSelf
                  ? currentUser.equippedAvatarFrame
                  : matchedProfile?.equippedAvatarFrame ?? p.avatarFrame,
                bio: isSelf ? currentUser.bio : p.bio ?? matchedProfile?.bio,
              },
              level: isBot ? 18 : matchedProfile?.level ?? 12,
              coinsText: isBot
                ? '8,450'
                : matchedProfile
                  ? formatUserCoins(matchedProfile)
                  : '1,200',
              tilesLeft: dominoSt.handCounts?.[p.uid] ?? dominoSt.hands?.[p.uid]?.length ?? 7,
              playedPoints: roundScoresMap[p.uid] ?? dominoPlayedPipsByUid[p.uid] ?? 0,
              isSelf,
              isTurn,
              isAuto,
              isForfeited: pForfeited,
              justPassed: dominoPassBannerUid === p.uid,
            };
          });

          const handTiles: DominoTileData[] = myDominoHand.map((t) => {
            const sides = getDominoPlayableSidesClient(
              t,
              dominoSt.leftEnd ?? null,
              dominoSt.rightEnd ?? null
            );
            return {
              id: t.id,
              left: t.a as PipValue,
              right: t.b as PipValue,
              playable: isMyTurn && sides.length > 0,
              selected: selectedDominoTile?.id === t.id,
            };
          });

          const chainData = (dominoSt.chain ?? []).map((c, idx, arr) => ({
            id: c.id,
            leftVal: c.leftVal as PipValue,
            rightVal: c.rightVal as PipValue,
            isDouble: c.leftVal === c.rightVal,
            isNewest: idx === arr.length - 1,
          }));

          const selectedTileData: DominoTileData | null = selectedDominoTile
            ? {
                id: selectedDominoTile.id,
                left: selectedDominoTile.a as PipValue,
                right: selectedDominoTile.b as PipValue,
                playable: true,
                selected: true,
              }
            : null;

          const subModeSuffix =
            activeMatchMode === 'single_round'
              ? 'جولة واحدة'
              : `حتى ${activeTargetPoints} نقطة`;

          const modeLabel = spectatorMode
            ? `مشاهدة مباشرة${spectatorCount > 0 ? ` · ${spectatorCount} مشاهد` : ''}`
            : isPracticeMatch
              ? `ضد البوت • ${subModeSuffix}`
              : maxPlayers === 2
                ? `1 ضد 1 • ${subModeSuffix}`
                : `${maxPlayers} لاعبين • ${subModeSuffix}`;

          const isRoundSummary = dominoSt.phase === 'round_summary';
          const latestRoundRec =
            dominoSt.roundsHistory && dominoSt.roundsHistory.length > 0
              ? dominoSt.roundsHistory[dominoSt.roundsHistory.length - 1]
              : null;
          const dominoRoundSummary =
            isRoundSummary && latestRoundRec
              ? {
                  roundNumber: latestRoundRec.roundNumber,
                  winnerUid: latestRoundRec.winnerUid,
                  winnerName: latestRoundRec.winnerName,
                  pointsAwarded: latestRoundRec.pointsAwarded,
                  reason: latestRoundRec.reason,
                  targetScore: activeTargetPoints,
                  endsAt: dominoSt.roundSummaryEndsAt,
                  players: orderedPlayers.map((p) => {
                    const matchedProfile =
                      p.uid === currentUser.uid
                        ? currentUser
                        : communityUsers.find((u) => u.uid === p.uid) ??
                          friends.find((f) => f.uid === p.uid);
                    const tiles =
                      dominoSt.hands?.[p.uid] ??
                      latestRoundRec.handsSnapshot?.[p.uid] ??
                      [];
                    const pipTotal =
                      dominoSt.pipTotals?.[p.uid] ??
                      latestRoundRec.pipTotals?.[p.uid] ??
                      tiles.reduce((sum, t) => sum + t.a + t.b, 0);
                    return {
                      uid: p.uid,
                      displayName: p.displayName,
                      avatarUrl: p.avatarUrl,
                      avatarFrame:
                        p.uid === currentUser.uid
                          ? currentUser.equippedAvatarFrame
                          : matchedProfile?.equippedAvatarFrame ?? p.avatarFrame,
                      remainingTiles: tiles,
                      pipTotal,
                      totalScore:
                        roundScoresMap[p.uid] ??
                        latestRoundRec.scoresSnapshot?.[p.uid] ??
                        0,
                      isWinner: p.uid === latestRoundRec.winnerUid,
                    };
                  }),
                }
              : null;

          return (
            <DominoBoardLuxury
              roomTitle="لعبة الدومنة"
              modeLabel={modeLabel}
              matchMode={activeMatchMode}
              roundNumber={activeRoundNumber}
              targetScore={activeTargetPoints}
              scoreText={scoreSummaryText}
              isMyTurn={isMyTurn && !isRoundSummary}
              turnProgress={dominoTurnProgress}
              hand={handTiles}
              newlyDrawnTileId={dominoNewlyDrawnTileId}
              chain={chainData}
              openEnds={{
                left: (dominoSt.leftEnd ?? null) as PipValue | null,
                right: (dominoSt.rightEnd ?? null) as PipValue | null,
              }}
              boneyardCount={dominoSt.boneyardCount ?? 0}
              isAutoPassing={dominoAutoPassing || Boolean(dominoPassBannerUid)}
              busy={busy}
              amInGame={amInGame}
              isViewerForfeited={isViewerForfeited}
              isExitForfeit={amInGame && game.status === 'playing' && !isViewerForfeited}
              wsReady={wsReady}
              errorMsg={errorMsg}
              rejectedTileId={rejectedDominoTileId}
              selectedTile={selectedTileData}
              selectedSides={selectedDominoSides}
              players={playerCards}
              activePopover={snlPopover}
              spectatorCount={spectatorCount}
              sfxMuted={sfxMuted}
              isAutoPlay={isMyDominoAuto}
              reactionsOpen={snlReactionsOpen}
              chatOpen={chatOpen}
              unreadChatCount={unreadChatCount}
              latestChatPreview={chatOpen ? null : latestChatPreview}
              hasChatHandler={Boolean(onSendMatchChat)}
              micActive={Boolean(mySeat && !mySeat.isMuted)}
              micEnabled={Boolean(onToggleMic)}
              onPlayTile={(tileId) => {
                const found = myDominoHand.find((item) => item.id === tileId);
                if (found) handleDominoTileTap(found);
              }}
              onDropSide={(side) => {
                if (!selectedDominoTile) return;
                void runAction({
                  type: 'play_tile',
                  tileId: selectedDominoTile.id,
                  side,
                });
                setSelectedDominoTile(null);
              }}
              onExit={handleRequestExitOrForfeit}
              onTogglePopover={(tab) => setSnlPopover((p) => (p === tab ? 'none' : tab))}
              onClosePopover={() => setSnlPopover('none')}
              onPlayerClick={(player, isSelf) => {
                if (!isSelf) {
                  openPlayerProfile(player);
                } else {
                  setSnlPopover((p) => (p === 'ranks' ? 'none' : 'ranks'));
                }
              }}
              onToggleSfx={handleToggleSfx}
              onToggleAuto={() => void runAction({ type: 'toggle_auto' })}
              onResumeManual={() => {
                if (isMyDominoAuto && !busy) {
                  void runAction({ type: 'toggle_auto', enabled: false });
                }
              }}
              onForfeit={handleRequestExitOrForfeit}
              onToggleReactions={() => setSnlReactionsOpen((v) => !v)}
              onPickReaction={(emoji) => {
                triggerReaction(emoji);
                setSnlReactionsOpen(false);
              }}
              onToggleChat={() => setChatOpen((v) => !v)}
              onToggleMic={() => onToggleMic?.()}
              roundSummary={dominoRoundSummary}
              onNextRound={() => void runAction({ type: 'next_round' })}
            />
          );
        })() : (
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
              onSnakesPawnHop={() => gameSoundFx.playPawnHop()}
              onSnakesSpecialTransition={(kind) => {
                if (kind === 'ladder') {
                  gameSoundFx.playLadderBoost();
                } else {
                  gameSoundFx.playSnakeSlide();
                }
              }}
              onSnakesAnimationComplete={() => {
                setDieVisualSpinning(false);
                setSnakesAnimLocked(false);
              }}
            />
          </WebGLSafeBoundary>
        )}

        {/* Floating Quick Reactions & Stickers (synced across all players) */}
        {floatingReactions.length > 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-36 z-40 h-48 overflow-hidden">
            {floatingReactions.map((r) => (
              <div
                key={r.id}
                style={{ left: `${r.leftPct}%` }}
                className="animate-float-reaction absolute bottom-0 flex -translate-x-1/2 flex-col items-center"
              >
                {r.stickerUrl ? (
                  <img
                    src={r.stickerUrl}
                    alt="ملصق"
                    decoding="async"
                    className="h-20 w-20 object-contain drop-shadow-[0_8px_18px_rgba(0,0,0,0.7)]"
                  />
                ) : (
                  <span className="text-4xl drop-shadow-lg">{r.emoji}</span>
                )}
                {r.senderName && (
                  <span className="rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-bold text-amber-200 whitespace-nowrap">
                    {r.senderName}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Top Translucent Compact HUD (3D Stage Games) */}
        {game.gameType !== 'domino' && (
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
              {/* Royal Top Bar: Exit ("مغادرة") + Center Crown Title + 3 Circular Gold-Rimmed Utility Buttons */}
              <div className="pointer-events-auto mx-auto flex w-full max-w-2xl items-center justify-between gap-2 px-0.5 pt-0.5">
                <button
                  type="button"
                  onClick={handleRequestExitOrForfeit}
                  data-testid="close-3d-arena-btn"
                  aria-label="مغادرة اللعبة"
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-amber-300/65 bg-gradient-to-b from-[#2b1352] to-[#170933] px-3.5 text-xs font-extrabold text-amber-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_6px_18px_rgba(8,3,20,0.65)] transition-transform hover:border-amber-200 active:scale-95"
                >
                  <LogOut className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  <span>{amInGame && game.status === 'playing' && !isViewerForfeited ? 'مغادرة' : 'إغلاق'}</span>
                </button>

                <div className="relative flex min-w-0 flex-col items-center">
                  <div className="relative flex items-center justify-center">
                    <RoyalCrownSvg className="pointer-events-none absolute -top-3.5 left-1/2 h-4 w-7 -translate-x-1/2 drop-shadow-[0_2px_6px_rgba(251,191,36,0.55)]" />
                    <div className="flex items-center gap-1.5 rounded-full border border-amber-300/75 bg-gradient-to-b from-[#331764] via-[#220d47] to-[#160731] px-4 py-1 shadow-[inset_0_1px_0_rgba(254,240,138,0.28),0_6px_22px_rgba(8,3,20,0.75)]">
                      <Sparkles className="h-3 w-3 shrink-0 text-amber-300" aria-hidden="true" />
                      <p className="truncate font-display text-xs sm:text-sm font-black text-amber-100">
                        لعبة الحية والدرج
                      </p>
                      <Sparkles className="h-3 w-3 shrink-0 text-amber-300" aria-hidden="true" />
                    </div>
                  </div>
                  <p className="mt-0.5 truncate text-[10px] font-bold text-amber-200/80">
                    {spectatorMode
                      ? `مشاهدة مباشرة${spectatorCount > 0 ? ` · ${spectatorCount} مشاهد` : ''}`
                      : isPracticeMatch
                        ? 'جولة تجريبية ضد البوت'
                        : game.scope === 'room'
                          ? contextTitle || 'ساحة الغرفة الصوتية'
                          : `ساحة الألعاب الملكية${spectatorCount > 0 ? ` · ${spectatorCount} مشاهد` : ''}`}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSnlPopover((p) => (p === 'ranks' ? 'none' : 'ranks'))}
                    aria-label="الترتيب والمربعات"
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-all ${
                      snlPopover === 'ranks'
                        ? 'border-amber-200 bg-amber-400/25 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.5)]'
                        : 'border-amber-300/65 bg-gradient-to-b from-[#2b1352] to-[#170933] text-amber-300 hover:border-amber-200'
                    }`}
                  >
                    <Trophy className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setSnlPopover((p) => (p === 'players' ? 'none' : 'players'))}
                    aria-label="قائمة اللاعبين والمشاهدين"
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-all ${
                      snlPopover === 'players'
                        ? 'border-amber-200 bg-amber-400/25 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.5)]'
                        : 'border-amber-300/65 bg-gradient-to-b from-[#2b1352] to-[#170933] text-amber-300 hover:border-amber-200'
                    }`}
                  >
                    <Users className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setSnlPopover((p) => (p === 'settings' ? 'none' : 'settings'))}
                    aria-label="إعدادات الكاميرا والصوت"
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-all ${
                      snlPopover === 'settings'
                        ? 'border-amber-200 bg-amber-400/25 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.5)]'
                        : 'border-amber-300/65 bg-gradient-to-b from-[#2b1352] to-[#170933] text-amber-300 hover:border-amber-200'
                    }`}
                  >
                    <Settings className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Quick Header Utility Popovers */}
              {snlPopover !== 'none' && (
                <div className="pointer-events-auto mx-auto w-full max-w-2xl rounded-2xl border border-amber-300/45 bg-[#190935]/96 p-3 text-xs shadow-[0_18px_42px_rgba(6,2,16,0.88)]">
                  {snlPopover === 'ranks' && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-amber-200">الترتيب المباشر على الرقعة</span>
                        <button
                          type="button"
                          onClick={() => setSnlPopover('none')}
                          className="text-slate-400 hover:text-white"
                          aria-label="إغلاق"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {game.players.map((p) => {
                          const clr = SNL_PLAYER_STYLES[p.color ?? 'red'] ?? SNL_PLAYER_STYLES.red;
                          const sq = snlSt.positions?.[p.uid] ?? 0;
                          const rank = snlRankByUid[p.uid] ?? 1;
                          return (
                            <div
                              key={p.uid}
                              className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-1.5"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <RoyalPawnBadgeSvg colorHex={clr.hex} darkHex={clr.hexDark} className="h-4 w-4 shrink-0" />
                                <span className="truncate font-bold text-white">{p.displayName}</span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 text-[11px]">
                                <span className="font-mono-num font-bold text-sky-200">
                                  {sq > 0 ? `خانة ${sq}` : 'الانطلاق'}
                                </span>
                                <span className="font-bold text-amber-300">#{rank}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {snlPopover === 'players' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-amber-200">
                          المتنافسون ({game.players.length}) · المشاهدون ({spectatorCount})
                        </span>
                        <button
                          type="button"
                          onClick={() => setSnlPopover('none')}
                          className="text-slate-400 hover:text-white"
                          aria-label="إغلاق"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {game.players.map((p) => (
                          <button
                            key={p.uid}
                            type="button"
                            disabled={p.uid === currentUser.uid}
                            onClick={() => {
                              setSnlPopover('none');
                              openPlayerProfile(p);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-bold text-white disabled:opacity-75"
                          >
                            <Avatar
                              src={p.avatarUrl}
                              name={p.displayName}
                              size="xs"
                              avatarFrameId={p.uid === currentUser.uid ? currentUser.equippedAvatarFrame : p.avatarFrame}
                            />
                            <span>{p.displayName}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {snlPopover === 'settings' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-amber-200">إعدادات العرض والصوت</span>
                        <button
                          type="button"
                          onClick={() => setSnlPopover('none')}
                          className="text-slate-400 hover:text-white"
                          aria-label="إغلاق"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          {(['angled', 'top', 'close'] as const).map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => cycleCameraPreset(preset)}
                              className={`min-h-[32px] rounded-xl px-2.5 text-[11px] font-bold transition-colors ${
                                cameraPreset === preset
                                  ? 'bg-amber-400 text-[#120624]'
                                  : 'border border-white/15 bg-white/[0.06] text-slate-200'
                              }`}
                            >
                              {preset === 'angled' ? 'مائل' : preset === 'top' ? 'علوي' : 'مقرب'}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleToggleSfx}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-white/15 bg-white/[0.06] px-2.5 text-[11px] font-bold text-white"
                          >
                            {sfxMuted ? (
                              <VolumeX className="h-3.5 w-3.5 text-rose-300" />
                            ) : (
                              <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
                            )}
                            <span>{sfxMuted ? 'الصوت مكتوم' : 'الصوت مفعل'}</span>
                          </button>
                          {amInGame && game.status === 'playing' && !isViewerForfeited && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  void runAction({ type: 'toggle_auto', enabled: !isMySnakesAuto });
                                  setSnlPopover('none');
                                }}
                                className={`inline-flex min-h-[32px] items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold ${
                                  isMySnakesAuto
                                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                                    : 'border-white/15 bg-white/[0.06] text-slate-200'
                                }`}
                              >
                                <Bot className="h-3.5 w-3.5" />
                                <span>{isMySnakesAuto ? 'تلقائي مفعل' : 'تفعيل التلقائي'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                data-testid="snl-forfeit-btn"
                                onClick={handleRequestExitOrForfeit}
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-xl border border-rose-400/45 bg-rose-500/20 px-2.5 text-[11px] font-bold text-rose-100 hover:bg-rose-500/30"
                              >
                                <Flag className="h-3.5 w-3.5" />
                                <span>انسحاب</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Top Opponent Seat: Top-Right for 1v1, Top-Center for 3–4 players */}
              {game.status !== 'waiting' && (snlIsOneVsOne ? snlSeats.topRight : snlSeats.top) && (
                <div
                  dir="ltr"
                  data-testid={snlIsOneVsOne ? 'snl-seat-top-right' : 'snl-seat-top'}
                  className={`pointer-events-none mx-auto flex w-full max-w-2xl pt-2.5 ${
                    snlIsOneVsOne ? 'justify-end pe-1' : 'justify-center'
                  }`}
                >
                  <div dir="rtl" className="w-[196px] max-w-[66%] sm:w-[220px]">
                    {renderSnlPlayerCard(
                      (snlIsOneVsOne ? snlSeats.topRight : snlSeats.top)!,
                      'full'
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-2xl border border-white/15 bg-[#0D0B1D]/94 px-3 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.09),0_12px_28px_rgba(4,4,16,0.62)]">
                <div className="flex items-center gap-2 min-w-0">
                  <GameEmblemSvg
                    type={game.gameType}
                    className="h-9 w-9 shrink-0 drop-shadow-[0_4px_10px_rgba(4,4,16,0.55)]"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-extrabold text-white">
                        {GAME_TITLES[game.gameType]}
                      </p>
                      {spectatorMode && (
                        <span className="inline-flex items-center gap-0.5 rounded-full border border-sky-400/40 bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-extrabold text-sky-200">
                          <Eye className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>مشاهدة</span>
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[10px] text-amber-200/85">
                      {spectatorMode
                        ? `وضع المشاهدة المباشرة${spectatorCount > 0 ? ` · ${spectatorCount} مشاهد` : ''}`
                        : isPracticeMatch
                          ? 'جولة تجريبية ضد البوت 3D'
                          : game.scope === 'room'
                            ? contextTitle || 'داخل الغرفة الصوتية'
                            : `مباراة أونلاين مستقلة 3D${spectatorCount > 0 ? ` · ${spectatorCount} مشاهد` : ''}`}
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

                  {onSendMatchChat && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setChatOpen((v) => !v)}
                        data-testid="toggle-match-chat-btn"
                        aria-label="دردشة المباراة"
                        className={`relative inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                          chatOpen
                            ? 'border-amber-300/60 bg-amber-400/20 text-amber-200'
                            : 'border-white/15 bg-white/10 text-slate-200 hover:bg-white/20'
                        }`}
                      >
                        <MessageCircle className="h-4 w-4" aria-hidden="true" />
                        {unreadChatCount > 0 && (
                          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 font-mono-num text-[9px] font-black text-white">
                            {unreadChatCount}
                          </span>
                        )}
                      </button>
                      {latestChatPreview && !chatOpen && (
                        <div
                          key={latestChatPreview.id}
                          dir="rtl"
                          className="anim-chat-pill-in pointer-events-none absolute top-11 left-1/2 z-40 flex max-w-[180px] -translate-x-1/2 items-center gap-1.5 rounded-xl border border-amber-300/55 bg-[#1b0b36]/96 px-2.5 py-1 text-[10.5px] font-bold text-amber-50 shadow-[0_6px_18px_rgba(0,0,0,0.75)]"
                        >
                          <span className="shrink-0 text-amber-300">{latestChatPreview.senderName}:</span>
                          {latestChatPreview.stickerUrl ? (
                            <img
                              src={latestChatPreview.stickerUrl}
                              alt="ملصق"
                              className="h-5 w-5 shrink-0 object-contain"
                            />
                          ) : (
                            <span className="truncate">{latestChatPreview.text}</span>
                          )}
                        </div>
                      )}
                    </div>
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
                      aria-label="التحكم بالمايك"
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
                    onClick={handleRequestExitOrForfeit}
                    data-testid="close-3d-arena-btn"
                    aria-label={amInGame && game.status === 'playing' && !isViewerForfeited ? 'مغادرة أو انسحاب من المباراة' : 'إغلاق شاشة اللعب'}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-slate-200 hover:bg-white/20"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Competitor Strip: Avatar on top, separated Name below avatar, and match metric */}
              {game.status !== 'waiting' && (
                <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/12 bg-[#0D0B1D]/92 px-2.5 py-1.5 text-[11px] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                  <div className="flex items-stretch gap-2 overflow-x-auto">
                    {game.players.map((p) => {
                      const pForfeited = (game.forfeitedUids ?? []).includes(p.uid);
                      const isTurn = !pForfeited && p.uid === game.currentTurnUid && game.status === 'playing';
                      const isSelf = p.uid === currentUser.uid;
                      const extraMetric = pForfeited
                        ? 'منسحب'
                        : game.gameType === 'domino'
                          ? `${dominoSt.handCounts?.[p.uid] ?? 0} قطع`
                          : game.gameType === 'uno'
                            ? `${unoSt.handCounts?.[p.uid] ?? 0} بطاقة`
                            : p.color === 'white'
                              ? 'أبيض'
                              : 'أسود';
                      const cardCls = `inline-flex items-center gap-2 rounded-xl border px-2.5 py-1 whitespace-nowrap transition-all ${
                        pForfeited
                          ? 'border-rose-400/25 bg-rose-950/35 text-rose-200/75 opacity-70'
                          : isTurn
                            ? 'border-amber-400/75 bg-amber-400/16 text-amber-100 shadow-[0_0_14px_rgba(245,158,11,0.2)]'
                            : 'border-white/10 bg-white/[0.04] text-slate-300'
                      }`;
                      const innerContent = (
                        <>
                          <div className="flex flex-col items-center gap-0.5 text-center">
                            <div className="relative" data-throw-target-uid={p.uid}>
                              <Avatar
                                src={p.avatarUrl}
                                name={p.displayName}
                                size="xs"
                                avatarFrameId={p.uid === currentUser.uid ? currentUser.equippedAvatarFrame : p.avatarFrame}
                              />
                              <PinnedThrowBadge
                                pinned={pinnedThrowsByUid[p.uid] ?? null}
                                size="xs"
                                className="-left-2 top-1/2 -translate-y-1/2"
                              />
                            </div>
                            <span className="max-w-[74px] truncate rounded bg-black/45 px-1.5 py-0.5 text-[9.5px] font-extrabold leading-none text-white">
                              {p.displayName}
                            </span>
                          </div>
                          <span className="rounded-lg border border-white/10 bg-[#15122b] px-2 py-1 font-mono-num text-[10px] font-bold text-amber-200">
                            {extraMetric}
                          </span>
                        </>
                      );
                      if (isSelf) {
                        return (
                          <div key={p.uid} className={cardCls}>
                            {innerContent}
                          </div>
                        );
                      }
                      return (
                        <button
                          key={p.uid}
                          type="button"
                          onClick={() => openPlayerProfile(p)}
                          data-testid={`game-player-avatar-${p.uid}`}
                          aria-label={`ملف ${p.displayName}`}
                          className={`${cardCls} cursor-pointer hover:border-amber-300/50 hover:bg-white/10`}
                        >
                          {innerContent}
                        </button>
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
        )}

        {/* Snakes & Ladders Floating Relative Seats (Bottom-Left for 1v1; Bottom + Right + Left for 3–4p) */}
        {game.gameType === 'snakes_ladders' &&
          game.status === 'playing' &&
          !showResultBoard && (
            <>
              {!snlIsOneVsOne && snlSeats.right && (
                <div
                  data-testid="snl-seat-right"
                  className="pointer-events-none absolute right-1.5 top-1/2 z-20 -translate-y-1/2 sm:right-2.5"
                >
                  {renderSnlPlayerCard(snlSeats.right, 'side')}
                </div>
              )}

              {!snlIsOneVsOne && snlSeats.left && (
                <div
                  data-testid="snl-seat-left"
                  className="pointer-events-none absolute left-1.5 top-1/2 z-20 -translate-y-1/2 sm:left-2.5"
                >
                  {renderSnlPlayerCard(snlSeats.left, 'side')}
                </div>
              )}

              {snlSeats.self && (
                <div
                  dir="ltr"
                  data-testid={snlIsOneVsOne ? 'snl-seat-bottom-left' : 'snl-seat-bottom'}
                  className={`pointer-events-none absolute inset-x-0 bottom-[112px] z-20 flex px-2.5 sm:bottom-[120px] sm:px-3.5 ${
                    snlIsOneVsOne ? 'justify-start' : 'justify-center'
                  }`}
                >
                  <div dir="rtl" className="w-[196px] max-w-[66%] sm:w-[220px]">
                    {renderSnlPlayerCard(snlSeats.self, 'full')}
                  </div>
                </div>
              )}
            </>
          )}

        {/* Waiting Room Lobby Card (floating over live 3D board) */}
        {game.status === 'waiting' && (
          <div className="pointer-events-none absolute inset-x-0 top-20 z-20 flex justify-center px-3">
            <div className="pointer-events-auto w-full max-w-md rounded-3xl border border-amber-300/30 bg-[#120F28]/95 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.09),0_24px_60px_rgba(4,4,16,0.8)]">
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <GameEmblemSvg
                    type={game.gameType}
                    className="h-11 w-11 shrink-0 drop-shadow-[0_6px_12px_rgba(4,4,16,0.65)]"
                  />
                  <div className="min-w-0">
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
                </div>
                {!isSpectating && (game.hostUid === currentUser.uid || game.scope === 'online') && amInGame && (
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
                {game.players.map((p) => {
                  const isSelf = p.uid === currentUser.uid;
                  return (
                    <button
                      key={p.uid}
                      type="button"
                      disabled={isSelf}
                      onClick={() => openPlayerProfile(p)}
                      className={`flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] px-2.5 py-2 text-right ${
                        isSelf ? 'cursor-default' : 'hover:border-amber-300/45 hover:bg-white/10'
                      }`}
                    >
                      <div className="relative shrink-0" data-throw-target-uid={p.uid}>
                        <Avatar
                          src={p.avatarUrl}
                          name={p.displayName}
                          size="sm"
                          avatarFrameId={p.uid === currentUser.uid ? currentUser.equippedAvatarFrame : p.avatarFrame}
                        />
                        <PinnedThrowBadge
                          pinned={pinnedThrowsByUid[p.uid] ?? null}
                          size="xs"
                          className="-left-2 top-1/2 -translate-y-1/2"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-white">{p.displayName}</p>
                        <p className="text-[10px] text-amber-300">
                          {p.uid === game.hostUid ? 'المنشئ' : `اللاعب ${p.seat + 1}`}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {errorMsg && (
                <p className="mt-2 rounded-xl bg-rose-500/20 px-3 py-1.5 text-[11px] text-rose-200">
                  {errorMsg}
                </p>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                {!amInGame && !isSpectating && (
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

                {isSpectating && !amInGame && (
                  <div className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-sky-400/30 bg-sky-500/15 px-3 py-2.5 text-xs font-bold text-sky-100">
                    <Eye className="h-4 w-4 text-sky-300" aria-hidden="true" />
                    <span>تشاهد الطاولة مباشرة · بانتظار بدء المباراة</span>
                  </div>
                )}

                {onSendMatchChat && (
                  <button
                    type="button"
                    onClick={() => setChatOpen((v) => !v)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/10 px-3.5 text-xs font-bold text-white hover:bg-white/15"
                  >
                    <MessageCircle className="h-4 w-4 text-amber-300" aria-hidden="true" />
                    <span>دردشة</span>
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
                          <Avatar
                            src={friend.avatarUrl}
                            name={friend.displayName}
                            size="xs"
                            avatarFrameId={friend.equippedAvatarFrame}
                          />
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

        {/* End-of-Match Royal Tournament Podium Board */}
        {showResultBoard && (() => {
          const personalForfeitSummary =
            isViewerForfeited && game.status !== 'finished'
              ? game.forfeitResults?.[currentUser.uid]
              : undefined;
          const summary = personalForfeitSummary ?? game.matchResult;
          const isDraw = !isViewerForfeited && !game.winnerUid && game.status === 'finished';
          const forfeitedSet = new Set(game.forfeitedUids ?? []);
          const fallbackSorted = [...game.players].sort((a, b) => {
            const aForf = forfeitedSet.has(a.uid);
            const bForf = forfeitedSet.has(b.uid);
            if (aForf !== bForf) return aForf ? 1 : -1;
            if (game.winnerUid && a.uid === game.winnerUid) return -1;
            if (game.winnerUid && b.uid === game.winnerUid) return 1;
            if (game.gameType === 'snakes_ladders') {
              const diff = (snlSt.positions?.[b.uid] ?? 0) - (snlSt.positions?.[a.uid] ?? 0);
              if (diff !== 0) return diff;
            } else if (game.gameType === 'domino') {
              const diff =
                (dominoSt.handCounts?.[a.uid] ?? dominoSt.hands?.[a.uid]?.length ?? 7) -
                (dominoSt.handCounts?.[b.uid] ?? dominoSt.hands?.[b.uid]?.length ?? 7);
              if (diff !== 0) return diff;
            } else if (game.gameType === 'uno') {
              const diff =
                (unoSt.handCounts?.[a.uid] ?? unoSt.hands?.[a.uid]?.length ?? 7) -
                (unoSt.handCounts?.[b.uid] ?? unoSt.hands?.[b.uid]?.length ?? 7);
              if (diff !== 0) return diff;
            }
            return a.seat - b.seat;
          });

          const isMultiTable = game.players.length > 2;
          const fallbackOutcomes = fallbackSorted.map((p, idx) => {
            const rank = idx + 1;
            const pForfeited = forfeitedSet.has(p.uid);
            const resType: 'winner' | 'loser' | 'draw' = pForfeited
              ? 'loser'
              : isDraw
                ? 'draw'
                : p.uid === game.winnerUid || (game.status !== 'finished' && rank === 1)
                  ? 'winner'
                  : 'loser';
            const fallbackWin = isPracticeMatch ? 60 : game.gameType === 'chess' ? 300 : 250;
            const fallbackLose = isPracticeMatch ? 10 : game.gameType === 'chess' ? 30 : 25;
            const fallbackDraw = isPracticeMatch ? 25 : game.gameType === 'chess' ? 120 : 100;
            const isBot = p.uid.startsWith('bot_practice_');
            const coinsDelta =
              isBot || pForfeited || game.status !== 'finished'
                ? 0
                : resType === 'winner'
                  ? fallbackWin
                  : resType === 'draw'
                    ? fallbackDraw
                    : isMultiTable
                      ? rank === 2
                        ? isPracticeMatch
                          ? 25
                          : 75
                        : rank === 3
                          ? isPracticeMatch
                            ? 15
                            : 45
                          : isPracticeMatch
                            ? 10
                            : 25
                      : fallbackLose;
            return {
              uid: p.uid,
              displayName: p.displayName,
              avatarUrl: p.avatarUrl,
              result: resType,
              rank,
              coinsDelta,
              message: pForfeited
                ? 'انسحبت من هذه الجولة وتُحتسب خسارة عليك.'
                : game.status !== 'finished'
                  ? 'يستمر باقي اللاعبين لإكمال هذه الجولة.'
                  : resType === 'winner'
                    ? 'مبروك الفوز المستحق! لقد حسمت المباراة ببراعة.'
                    : resType === 'draw'
                      ? 'تعادل متكافئ وممتع — أحسنتما الأداء!'
                      : rank === 2 && isMultiTable
                        ? 'مركز وصافة مميز — كنت قريباً جداً من القمة!'
                        : 'حظاً أوفر في الجولة القادمة — قدّمت منافسة قوية!',
            };
          });

          const rawOutcomes = summary?.outcomes?.length ? summary.outcomes : fallbackOutcomes;
          const rankedOutcomes = [...rawOutcomes]
            .map((o, idx) => ({ ...o, rank: o.rank ?? idx + 1 }))
            .sort((a, b) => a.rank - b.rank);

          // Visual tournament podium placement left-to-right:
          // 4 players => [2nd, 1st, 3rd, 4th]
          // 3 players => [2nd, 1st, 3rd]
          // 2 players => [2nd, 1st]
          const podiumOrder =
            rankedOutcomes.length >= 4
              ? [rankedOutcomes[1], rankedOutcomes[0], rankedOutcomes[2], rankedOutcomes[3]]
              : rankedOutcomes.length === 3
                ? [rankedOutcomes[1], rankedOutcomes[0], rankedOutcomes[2]]
                : rankedOutcomes.length === 2
                  ? [rankedOutcomes[1], rankedOutcomes[0]]
                  : rankedOutcomes;

          const myOutcome = rankedOutcomes.find((o) => o.uid === currentUser.uid);
          const winnerOutcome = rankedOutcomes.find((o) => o.result === 'winner') ?? rankedOutcomes[0];

          const RANK_META: Record<
            number,
            {
              label: string;
              ringGrad: string;
              crownColor: string;
              laurelColor: string;
              ribbonBg: string;
              ribbonText: string;
              pedestalBg: string;
              pedestalBorder: string;
              heightCls: string;
              numColor: string;
              cardBg: string;
            }
          > = {
            1: {
              label: isDraw ? 'تعادل' : 'المركز الأول',
              ringGrad: 'from-amber-100 via-amber-400 to-amber-700',
              crownColor: '#fbbf24',
              laurelColor: '#fbbf24',
              ribbonBg: 'from-amber-200 via-amber-400 to-amber-600 border-amber-100',
              ribbonText: 'text-[#280a4e]',
              pedestalBg: 'from-amber-300 via-amber-500 to-[#78350f]',
              pedestalBorder: 'border-amber-200/90',
              heightCls: 'h-[78px] sm:h-[88px]',
              numColor: 'text-amber-50',
              cardBg: 'from-[#42197a]/95 via-[#2c1056]/96 to-[#1d093b]',
            },
            2: {
              label: isDraw ? 'تعادل' : 'المركز الثاني',
              ringGrad: 'from-slate-100 via-indigo-200 to-indigo-500',
              crownColor: '#e2e8f0',
              laurelColor: '#cbd5e1',
              ribbonBg: 'from-slate-100 via-indigo-300 to-indigo-500 border-slate-100',
              ribbonText: 'text-[#1b1046]',
              pedestalBg: 'from-slate-300/85 via-indigo-400/80 to-[#251f58]',
              pedestalBorder: 'border-indigo-200/75',
              heightCls: 'h-[62px] sm:h-[70px]',
              numColor: 'text-slate-100',
              cardBg: 'from-[#2e1a66]/92 via-[#21124c]/95 to-[#160a38]',
            },
            3: {
              label: 'المركز الثالث',
              ringGrad: 'from-amber-200 via-orange-400 to-amber-800',
              crownColor: '#fb923c',
              laurelColor: '#f59e0b',
              ribbonBg: 'from-amber-300 via-orange-500 to-amber-800 border-amber-200',
              ribbonText: 'text-[#240a05]',
              pedestalBg: 'from-amber-500/85 via-orange-800/90 to-[#3c180c]',
              pedestalBorder: 'border-amber-400/70',
              heightCls: 'h-[52px] sm:h-[60px]',
              numColor: 'text-amber-100',
              cardBg: 'from-[#3a1a35]/92 via-[#29102c]/95 to-[#1b0824]',
            },
            4: {
              label: 'المركز الرابع',
              ringGrad: 'from-fuchsia-200 via-purple-400 to-purple-800',
              crownColor: '#e879f9',
              laurelColor: '#c084fc',
              ribbonBg: 'from-fuchsia-400 via-purple-600 to-purple-900 border-fuchsia-200/80',
              ribbonText: 'text-white',
              pedestalBg: 'from-fuchsia-500/75 via-purple-800/95 to-[#220744]',
              pedestalBorder: 'border-fuchsia-300/60',
              heightCls: 'h-[44px] sm:h-[50px]',
              numColor: 'text-fuchsia-100',
              cardBg: 'from-[#2d0f56]/92 via-[#1f0a3d]/95 to-[#15062b]',
            },
          };

          return (
            <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#090316]/75 px-2.5 py-4 backdrop-blur-sm">
              <div
                data-testid="match-result-board"
                className="relative w-full max-w-[500px] max-h-[92vh] overflow-y-auto pt-12 pb-2"
              >
                {/* Floating Golden Confetti & Radiant Top Crest */}
                <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col items-center">
                  {/* Radiant Glow */}
                  <div
                    aria-hidden="true"
                    className="h-24 w-48 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.52)_0%,rgba(168,85,247,0.2)_50%,transparent_75%)] blur-xl"
                  />
                </div>

                {/* Trophy + 3D Dice + Curved "انتهت المباراة" Ribbon Crest */}
                <div className="relative z-30 -mb-6 flex flex-col items-center">
                  <div className="relative flex items-end justify-center gap-2">
                    {/* Left 3D Tilted Ivory-Gold Die */}
                    <svg
                      viewBox="0 0 64 64"
                      className="h-10 w-10 -rotate-12 drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)] sm:h-11 sm:w-11"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="podiumDieL" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#fffdf7" />
                          <stop offset="100%" stopColor="#e6d6bc" />
                        </linearGradient>
                      </defs>
                      <rect
                        x="6"
                        y="6"
                        width="52"
                        height="52"
                        rx="12"
                        fill="url(#podiumDieL)"
                        stroke="#fbbf24"
                        strokeWidth="2.5"
                      />
                      {[
                        [20, 20],
                        [44, 20],
                        [20, 32],
                        [44, 32],
                        [20, 44],
                        [44, 44],
                      ].map(([cx, cy], i) => (
                        <circle key={i} cx={cx} cy={cy} r="4.3" fill="#d97706" />
                      ))}
                    </svg>

                    {/* Sculpted Golden Trophy with Laurel Sprigs */}
                    <svg
                      viewBox="0 0 140 110"
                      className="h-20 w-28 drop-shadow-[0_8px_20px_rgba(245,158,11,0.55)] sm:h-24 sm:w-32"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="trophyGold" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#fef08a" />
                          <stop offset="45%" stopColor="#fbbf24" />
                          <stop offset="100%" stopColor="#b45309" />
                        </linearGradient>
                      </defs>
                      {/* Left & Right Laurel Sprigs */}
                      <path
                        d="M38 96 C22 82, 18 58, 28 38 M32 82 C20 74, 18 62, 24 52 M36 70 C27 64, 25 54, 30 46"
                        fill="none"
                        stroke="url(#trophyGold)"
                        strokeWidth="4.2"
                        strokeLinecap="round"
                      />
                      <path
                        d="M102 96 C118 82, 122 58, 112 38 M108 82 C120 74, 122 62, 116 52 M104 70 C113 64, 115 54, 110 46"
                        fill="none"
                        stroke="url(#trophyGold)"
                        strokeWidth="4.2"
                        strokeLinecap="round"
                      />
                      {/* Trophy Handles */}
                      <path
                        d="M46 28 C28 28, 26 52, 46 58"
                        fill="none"
                        stroke="url(#trophyGold)"
                        strokeWidth="5"
                        strokeLinecap="round"
                      />
                      <path
                        d="M94 28 C112 28, 114 52, 94 58"
                        fill="none"
                        stroke="url(#trophyGold)"
                        strokeWidth="5"
                        strokeLinecap="round"
                      />
                      {/* Cup Body */}
                      <path
                        d="M42 18 H98 L90 58 C88 70, 78 76, 70 76 C62 76, 52 70, 50 58 Z"
                        fill="url(#trophyGold)"
                        stroke="#fef9c3"
                        strokeWidth="1.5"
                      />
                      {/* Crown Inside Cup */}
                      <path
                        d="M57 49 L60 36 L66 42 L70 33 L74 42 L80 36 L83 49 Z"
                        fill="#78350f"
                        opacity="0.72"
                      />
                      {/* Stem & Base */}
                      <rect x="64" y="75" width="12" height="14" rx="2" fill="url(#trophyGold)" />
                      <rect
                        x="48"
                        y="88"
                        width="44"
                        height="11"
                        rx="4"
                        fill="url(#trophyGold)"
                        stroke="#fef08a"
                        strokeWidth="1.2"
                      />
                    </svg>

                    {/* Right 3D Tilted Ivory-Gold Die */}
                    <svg
                      viewBox="0 0 64 64"
                      className="h-10 w-10 rotate-12 drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)] sm:h-11 sm:w-11"
                      aria-hidden="true"
                    >
                      <rect
                        x="6"
                        y="6"
                        width="52"
                        height="52"
                        rx="12"
                        fill="url(#podiumDieL)"
                        stroke="#fbbf24"
                        strokeWidth="2.5"
                      />
                      {[
                        [20, 20],
                        [44, 20],
                        [32, 32],
                        [20, 44],
                        [44, 44],
                      ].map(([cx, cy], i) => (
                        <circle key={i} cx={cx} cy={cy} r="4.5" fill="#d97706" />
                      ))}
                    </svg>
                  </div>

                  {/* Royal Purple & Gold Ribbon Banner: "انتهت المباراة" */}
                  <div className="relative -mt-2 flex items-center justify-center">
                    <span
                      aria-hidden="true"
                      className="h-6 w-6 -me-2 rotate-12 rounded-s-md border border-amber-300/70 bg-gradient-to-b from-[#4c1d95] to-[#2e1065]"
                    />
                    <div className="relative rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-[#3b1278] via-[#6d28d9] to-[#3b1278] px-7 py-1.5 shadow-[0_10px_26px_rgba(17,5,40,0.85),inset_0_1px_0_rgba(254,240,138,0.5)]">
                      <h3 className="font-display text-lg font-black tracking-wide text-amber-200 drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)] sm:text-xl">
                        انتهت المباراة
                      </h3>
                    </div>
                    <span
                      aria-hidden="true"
                      className="h-6 w-6 -ms-2 -rotate-12 rounded-e-md border border-amber-300/70 bg-gradient-to-b from-[#4c1d95] to-[#2e1065]"
                    />
                  </div>
                </div>

                {/* Arched Royal Violet-and-Gold Frame */}
                <div className="relative overflow-hidden rounded-t-[36px] rounded-b-[28px] border-2 border-amber-300/85 bg-gradient-to-b from-[#441982] via-[#280e52] to-[#170733] px-2.5 pt-9 pb-4 shadow-[0_28px_75px_rgba(4,2,14,0.95),inset_0_1px_0_rgba(254,240,138,0.35)] sm:px-4">
                  {/* Subtle Gold Sparkle Stars inside top corners */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-4 left-4 text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.8)]"
                  >
                    ★
                  </span>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-4 right-4 text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.8)]"
                  >
                    ★
                  </span>

                  {/* Compact Game & Reason Line */}
                  <p className="text-center text-[11px] font-bold text-amber-100/90">
                    {GAME_TITLES[game.gameType]}
                    {summary?.reasonText ? ` · ${summary.reasonText}` : ''}
                  </p>

                  {/* Ranked Podium Columns (1st–4th) */}
                  <div
                    dir="ltr"
                    className={`mt-4 grid items-end gap-1.5 sm:gap-2 ${
                      podiumOrder.length >= 4
                        ? 'grid-cols-4'
                        : podiumOrder.length === 3
                          ? 'mx-auto max-w-[380px] grid-cols-3'
                          : 'mx-auto max-w-[290px] grid-cols-2'
                    }`}
                  >
                    {podiumOrder.map((o) => {
                      const rank = Math.min(4, Math.max(1, o.rank || 1));
                      const meta = RANK_META[rank] ?? RANK_META[4];
                      const isWinnerCard = !isDraw && o.result === 'winner';
                      const isBot = o.uid.startsWith('bot_practice_');

                      return (
                        <div
                          key={o.uid}
                          data-testid={
                            isWinnerCard ? 'match-winner-card' : `match-loser-card-${o.uid}`
                          }
                          className={`relative flex min-w-0 flex-col items-center ${
                            rank === 1 ? 'z-10' : 'z-0'
                          }`}
                        >
                          {/* Crown + Laurel Avatar Medallion */}
                          <div className="relative flex flex-col items-center">
                            <svg
                              viewBox="0 0 40 24"
                              className="-mb-1.5 z-20 h-4 w-7 drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)] sm:h-5 sm:w-8"
                              aria-hidden="true"
                            >
                              <path
                                d="M4 20 L7 7 L14 13 L20 3 L26 13 L33 7 L36 20 Z"
                                fill={meta.crownColor}
                                stroke="#fff7ed"
                                strokeWidth="1.2"
                              />
                            </svg>

                            <div className="relative flex items-center justify-center">
                              {/* Laurel Frame around Avatar */}
                              <svg
                                viewBox="0 0 72 64"
                                className="pointer-events-none absolute -inset-1.5 z-10 h-[calc(100%+12px)] w-[calc(100%+12px)]"
                                aria-hidden="true"
                              >
                                <path
                                  d="M15 50 C7 41, 6 26, 12 16 M11 45 C6 37, 6 26, 10 20"
                                  fill="none"
                                  stroke={meta.laurelColor}
                                  strokeWidth="2.8"
                                  strokeLinecap="round"
                                />
                                <path
                                  d="M57 50 C65 41, 66 26, 60 16 M61 45 C66 37, 66 26, 62 20"
                                  fill="none"
                                  stroke={meta.laurelColor}
                                  strokeWidth="2.8"
                                  strokeLinecap="round"
                                />
                              </svg>

                              <div
                                className={`rounded-full bg-gradient-to-b p-[2.5px] shadow-lg ${meta.ringGrad} ${
                                  rank === 1 ? 'shadow-[0_0_20px_rgba(251,191,36,0.55)]' : ''
                                }`}
                              >
                                <div className="rounded-full bg-[#1a0938] p-0.5">
                                  <Avatar
                                    src={o.avatarUrl}
                                    name={o.displayName}
                                    size={rank === 1 ? 'md' : 'sm'}
                                  />
                                </div>
                              </div>
                            </div>

                            {/* Curved Rank Title Ribbon */}
                            <div
                              className={`relative z-20 -mt-2.5 rounded-lg border bg-gradient-to-r px-2 py-0.5 text-center shadow-md ${meta.ribbonBg}`}
                            >
                              <span
                                className={`block whitespace-nowrap text-[9.5px] font-black leading-tight sm:text-[10.5px] ${meta.ribbonText}`}
                              >
                                {meta.label}
                              </span>
                            </div>
                          </div>

                          {/* Pedestal Upper Body: Player Name + Coin Reward Pill */}
                          <div
                            dir="rtl"
                            className={`-mt-2 flex w-full flex-col items-center rounded-t-xl border-x border-t border-amber-300/30 bg-gradient-to-b px-1.5 pt-3.5 pb-2 shadow-inner ${meta.cardBg}`}
                          >
                            <p className="w-full truncate text-center text-[11px] font-black text-white sm:text-xs">
                              {o.displayName}
                            </p>

                            <div className="mt-1.5 inline-flex max-w-full items-center gap-1 rounded-full border border-amber-300/35 bg-[#0f0624]/90 px-2 py-0.5 shadow">
                              <Coins className="h-3 w-3 shrink-0 text-amber-400" aria-hidden="true" />
                              <span className="truncate font-mono-num text-[10px] font-black text-amber-200 sm:text-[11px]">
                                {isBot && o.coinsDelta === 0
                                  ? 'بوت'
                                  : `+${o.coinsDelta.toLocaleString('en-US')}`}
                              </span>
                            </div>
                          </div>

                          {/* Metallic Ranked Pedestal Base with Laurel-Framed Number */}
                          <div
                            className={`relative flex w-full items-center justify-center rounded-b-lg border-x border-t border-b-2 bg-gradient-to-b shadow-[0_8px_18px_rgba(0,0,0,0.65)] ${meta.pedestalBg} ${meta.pedestalBorder} ${meta.heightCls}`}
                          >
                            <svg
                              viewBox="0 0 80 56"
                              className="pointer-events-none absolute inset-1 h-[calc(100%-8px)] w-[calc(100%-8px)] opacity-90"
                              aria-hidden="true"
                            >
                              <path
                                d="M24 46 C13 38, 12 22, 20 12 M19 41 C13 34, 13 24, 17 17"
                                fill="none"
                                stroke="#fef3c7"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                              />
                              <path
                                d="M56 46 C67 38, 68 22, 60 12 M61 41 C67 34, 67 24, 63 17"
                                fill="none"
                                stroke="#fef3c7"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                              />
                            </svg>
                            <span
                              className={`relative font-mono-num text-2xl font-black drop-shadow-[0_3px_6px_rgba(0,0,0,0.7)] sm:text-3xl ${meta.numColor}`}
                            >
                              {rank}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Winner & Personal Outcome Message */}
                  <div className="mt-3 rounded-2xl border border-amber-300/25 bg-[#150830]/85 px-3 py-2 text-center">
                    <p className="text-[11.5px] font-bold leading-snug text-amber-100">
                      {amInGame && myOutcome
                        ? myOutcome.message
                        : winnerOutcome
                          ? `${winnerOutcome.displayName}: ${winnerOutcome.message}`
                          : 'انتهت المباراة!'}
                    </p>
                    {!isDraw && winnerOutcome && myOutcome && myOutcome.uid !== winnerOutcome.uid && (
                      <p className="mt-0.5 text-[10.5px] font-semibold text-amber-300/85">
                        الفائز: {winnerOutcome.displayName} (+
                        {winnerOutcome.coinsDelta.toLocaleString('en-US')}{' '}
                        {game.matchResult?.currency === 'gems' ? 'جوهرة' : 'ذهب'}
                        )
                      </p>
                    )}
                    {typeof game.matchResult?.commissionAmount === 'number' &&
                      game.matchResult.commissionAmount > 0 && (
                        <p className="mt-0.5 text-[10px] font-semibold text-rose-200/85 tabular-nums">
                          المجموع: {(game.matchResult.prizePoolCoins ?? 0).toLocaleString('en-US')} · رسوم الطاولة (10%): -{game.matchResult.commissionAmount.toLocaleString('en-US')} · صافي الفائز: {(game.matchResult.netPrizePool ?? 0).toLocaleString('en-US')}{' '}
                          {game.matchResult.currency === 'gems' ? 'جوهرة' : 'ذهب'}
                        </p>
                      )}
                    {game.gameType === 'domino' && (
                      <div className="mt-2 space-y-2 text-right">
                        {/* Cumulative Match Scores & Remaining Pips */}
                        <div className="flex flex-wrap justify-center gap-1.5">
                          {game.players.map((p) => {
                            const totalPts = dominoSt.roundScores?.[p.uid] ?? 0;
                            const remPips = dominoSt.pipTotals?.[p.uid];
                            return (
                              <span
                                key={p.uid}
                                className="rounded-lg border border-amber-300/25 bg-white/10 px-2 py-0.5 font-mono-num text-[10px] font-bold text-slate-100"
                              >
                                {p.displayName}: {totalPts} نقطة
                                {typeof remPips === 'number' ? ` (متبقي ${remPips})` : ''}
                              </span>
                            );
                          })}
                        </div>

                        {/* Round-by-Round Breakdown */}
                        {dominoSt.roundsHistory && dominoSt.roundsHistory.length > 0 && (
                          <div
                            data-testid="domino-rounds-history"
                            className="max-h-28 space-y-1 overflow-y-auto rounded-xl border border-amber-300/20 bg-black/30 p-2"
                          >
                            <p className="text-center text-[10px] font-extrabold text-amber-300">
                              تفصيل الجولات ({dominoSt.roundsHistory.length})
                            </p>
                            {dominoSt.roundsHistory.map((r) => {
                              const remText = Object.entries(r.pipTotals ?? {})
                                .filter(([uid]) => uid !== r.winnerUid)
                                .map(([, pts]) => `${pts}`)
                                .join(' + ');
                              return (
                                <div
                                  key={r.roundNumber}
                                  className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.06] px-2 py-1 text-[10px]"
                                >
                                  <span className="font-bold text-purple-200">
                                    جولة {r.roundNumber} ·{' '}
                                    {r.reason === 'domino' ? 'إنهاء القطع' : 'إغلاق'}
                                  </span>
                                  <span className="truncate font-extrabold text-white">
                                    {r.winnerName}
                                    {remText ? (
                                      <span className="mr-1 font-normal text-purple-200/75">
                                        ({remText})
                                      </span>
                                    ) : null}
                                  </span>
                                  <span className="shrink-0 font-mono-num font-black text-amber-300">
                                    +{r.pointsAwarded} ن
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Bottom Dual Action Buttons: "اللعب مجدداً" + "العودة للغرفة" */}
                  <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                    {amInGame && onPlayAgain ? (
                      <button
                        type="button"
                        data-testid="match-play-again-btn"
                        disabled={busy}
                        onClick={() =>
                          void (async () => {
                            gameSoundFx.unlock();
                            gameSoundFx.playUiTap();
                            setBusy(true);
                            await onPlayAgain(game);
                            setBusy(false);
                          })()
                        }
                        className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border-2 border-amber-200 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-600 px-3 text-xs font-black text-[#260a47] shadow-[0_6px_18px_rgba(245,158,11,0.45),inset_0_1px_0_rgba(255,255,255,0.6)] transition-transform active:scale-95 disabled:opacity-50 sm:text-sm"
                      >
                        {busy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>اللعب مجدداً</span>
                      </button>
                    ) : null}

                    <button
                      type="button"
                      data-testid="match-return-btn"
                      onClick={() => {
                        gameSoundFx.unlock();
                        gameSoundFx.playUiTap();
                        if (amInGame && !(isViewerForfeited && game.status !== 'finished')) {
                          void onCloseGame(game.id).finally(() => {
                            onCloseView();
                          });
                        } else {
                          onCloseView();
                        }
                      }}
                      className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border-2 border-fuchsia-300/75 bg-gradient-to-b from-[#6d28d9] via-[#5b21b6] to-[#3b0764] px-3 text-xs font-black text-white shadow-[0_6px_18px_rgba(91,33,182,0.5),inset_0_1px_0_rgba(255,255,255,0.3)] transition-transform active:scale-95 sm:text-sm ${
                        !(amInGame && onPlayAgain) ? 'col-span-2' : ''
                      }`}
                    >
                      <Home className="h-4 w-4 text-fuchsia-200" aria-hidden="true" />
                      <span>
                        {!amInGame
                          ? 'إغلاق المشاهدة'
                          : game.scope === 'room'
                            ? 'العودة للغرفة'
                            : 'العودة للساحة'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Bottom Collapsible Tactile Controls Dock (3D Stage Games) */}
        {game.gameType !== 'domino' && game.status === 'playing' && !showResultBoard && (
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
              <div className="pointer-events-auto relative flex w-full max-w-2xl flex-col items-center gap-1.5">
                {/* Auto-play banner OR compact 1-line last roll note */}
                {isMySnakesAuto ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runAction({ type: 'toggle_auto', enabled: false })}
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/55 bg-emerald-500/20 px-3 py-0.5 text-[10.5px] font-extrabold text-emerald-100 shadow-lg hover:bg-emerald-500/30"
                  >
                    <Bot className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                    <span>اللعب التلقائي مفعل · اضغط للعودة للعب اليدوي</span>
                  </button>
                ) : snlSt.lastEvent ? (
                  <p className="max-w-full truncate rounded-full border border-amber-300/25 bg-[#190935]/85 px-3 py-0.5 text-[10.5px] font-bold text-amber-100/90 shadow">
                    {snlSt.lastEvent}
                  </p>
                ) : null}

                {/* Floating Reactions Picker Popover */}
                {snlReactionsOpen && (
                  <div className="flex items-center gap-1.5 rounded-full border border-amber-300/55 bg-[#200b44]/95 px-2.5 py-1 shadow-[0_12px_30px_rgba(6,2,18,0.85)]">
                    {(['😂', '👍', '🔥', '👏', '😮'] as const).map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => {
                          triggerReaction(emoji);
                          setSnlReactionsOpen(false);
                        }}
                        aria-label={`تفاعل ${emoji}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full text-xl transition-transform hover:scale-125 active:scale-95"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}

                {/* Bottom Royal Bar: Reaction / Chat / Mic Buttons + Glowing Center 3D Die Pedestal + Roll Button */}
                <div className="flex w-full items-center justify-between gap-2 px-1">
                  {/* Circular Interaction Buttons Cluster */}
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <button
                      type="button"
                      onClick={() => setSnlReactionsOpen((v) => !v)}
                      aria-label="التفاعلات السريعة"
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-full border transition-all active:scale-95 ${
                        snlReactionsOpen
                          ? 'border-amber-200 bg-amber-400 text-[#1a0936] shadow-[0_0_16px_rgba(251,191,36,0.65)]'
                          : 'border-amber-300/65 bg-gradient-to-b from-[#2f145c] to-[#170834] text-amber-300 shadow-[0_6px_16px_rgba(5,2,14,0.65)] hover:border-amber-200'
                      }`}
                    >
                      <Smile className="h-5 w-5" aria-hidden="true" />
                    </button>

                    {onSendMatchChat && (
                      <div className="relative">
                        {latestChatPreview && !chatOpen && (
                          <div
                            key={latestChatPreview.id}
                            data-testid="snl-latest-chat-pill"
                            dir="rtl"
                            className="anim-chat-pill-in pointer-events-none absolute bottom-12 right-0 z-40 flex max-w-[190px] items-center gap-1.5 rounded-xl border border-amber-300/55 bg-[#1b0b36]/96 px-2.5 py-1 text-[10.5px] font-bold text-amber-50 shadow-[0_6px_18px_rgba(0,0,0,0.75)]"
                          >
                            <span className="shrink-0 text-amber-300">{latestChatPreview.senderName}:</span>
                            {latestChatPreview.stickerUrl ? (
                              <img
                                src={latestChatPreview.stickerUrl}
                                alt="ملصق"
                                className="h-5 w-5 shrink-0 object-contain"
                              />
                            ) : (
                              <span className="truncate">{latestChatPreview.text}</span>
                            )}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setChatOpen((v) => !v)}
                          data-testid="toggle-match-chat-btn"
                          aria-label="دردشة المباراة"
                          className={`relative inline-flex h-11 w-11 items-center justify-center rounded-full border transition-all active:scale-95 ${
                            chatOpen
                              ? 'border-amber-200 bg-amber-400/25 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.45)]'
                              : 'border-amber-300/65 bg-gradient-to-b from-[#2f145c] to-[#170834] text-slate-100 shadow-[0_6px_16px_rgba(5,2,14,0.65)] hover:border-amber-200'
                          }`}
                        >
                          <MessageCircle className="h-4.5 w-4.5" aria-hidden="true" />
                          {unreadChatCount > 0 && (
                            <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 font-mono-num text-[9px] font-black text-white">
                              {unreadChatCount}
                            </span>
                          )}
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => onToggleMic?.()}
                      disabled={!onToggleMic}
                      aria-label="التحكم بالمايك"
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-full border transition-all active:scale-95 ${
                        !onToggleMic
                          ? 'border-amber-300/35 bg-[#1b0b38]/80 text-slate-400'
                          : mySeat && !mySeat.isMuted
                            ? 'border-emerald-300/75 bg-emerald-500/20 text-emerald-200 shadow-[0_0_14px_rgba(16,185,129,0.4)]'
                            : 'border-rose-400/65 bg-gradient-to-b from-[#331345] to-[#1c0829] text-rose-200'
                      }`}
                    >
                      {mySeat && !mySeat.isMuted ? (
                        <Mic className="h-4.5 w-4.5" aria-hidden="true" />
                      ) : (
                        <MicOff className="h-4.5 w-4.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {/* Center Illuminated Golden Stage Pedestal + Large Interactive 3D Die */}
                  <button
                    type="button"
                    disabled={!canRollSnakes}
                    onClick={() => void runAction({ type: 'roll' })}
                    aria-label="مكعب النرد التفاعلي"
                    className="group relative flex h-[76px] w-[112px] shrink-0 items-center justify-center focus:outline-none disabled:cursor-default"
                  >
                    {/* Glowing Elliptical Golden Pedestal Disc */}
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute bottom-0.5 h-8 w-[104px] rounded-[999px] border transition-all ${
                        canRollSnakes
                          ? 'border-amber-200/90 bg-gradient-to-b from-amber-300/35 via-[#43187a]/90 to-[#180733] shadow-[0_0_26px_rgba(251,191,36,0.75)]'
                          : 'border-amber-400/45 bg-gradient-to-b from-amber-400/15 via-[#2a1154]/90 to-[#120526] shadow-[0_4px_16px_rgba(6,2,18,0.85)]'
                      }`}
                    />

                    {/* Countdown Arc Ring around Die when active */}
                    <svg
                      viewBox="0 0 80 80"
                      className="pointer-events-none absolute -top-0.5 h-[72px] w-[72px] -rotate-90 opacity-90"
                      aria-hidden="true"
                    >
                      <circle
                        cx="40"
                        cy="40"
                        r="35"
                        fill="none"
                        stroke="rgba(251, 191, 36, 0.16)"
                        strokeWidth="3"
                      />
                      <circle
                        cx="40"
                        cy="40"
                        r="35"
                        fill="none"
                        stroke={
                          snlSecondsLeft !== null &&
                          snlSecondsLeft <= 4 &&
                          !isTurnPlayerAuto &&
                          !snakesAnimLocked
                            ? '#fb7185'
                            : '#fbbf24'
                        }
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeDasharray={219.91}
                        strokeDashoffset={
                          219.91 *
                          (1 - (snakesAnimLocked ? 1 : isTurnPlayerAuto ? 1 : snlTimerProgress))
                        }
                      />
                    </svg>

                    <div
                      className={`relative -translate-y-1 transition-transform ${
                        canRollSnakes ? 'group-hover:scale-105 group-active:scale-95' : ''
                      }`}
                    >
                      <DieFaceGraphic
                        value={
                          (snlLastMove?.uid
                            ? snlRollByUid[snlLastMove.uid] ?? snlSt.lastRoll
                            : snlSt.lastRoll) ?? 5
                        }
                        rolling={busy || dieVisualSpinning}
                        size="lg"
                      />
                    </div>

                    {!snakesAnimLocked && !isTurnPlayerAuto && snlSecondsLeft !== null && (
                      <span
                        className={`pointer-events-none absolute -top-1.5 right-2 rounded-full border px-1.5 py-0.5 font-mono-num text-[9px] font-black leading-none shadow ${
                          snlSecondsLeft <= 4
                            ? 'border-rose-300 bg-rose-600 text-white'
                            : 'border-amber-200/80 bg-[#240d4a] text-amber-200'
                        }`}
                      >
                        {snlSecondsLeft}ث
                      </span>
                    )}
                  </button>

                  {/* Primary Royal "رمي النرد" Button */}
                  <button
                    type="button"
                    disabled={!canRollSnakes}
                    data-testid="snakes-roll-btn"
                    onClick={() => void runAction({ type: 'roll' })}
                    aria-label="رمي النرد"
                    className={`relative inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-full border-2 px-4 sm:px-5 text-xs sm:text-sm font-black transition-all ${
                      canRollSnakes
                        ? 'border-amber-300 bg-gradient-to-b from-[#451d82] via-[#2b0f59] to-[#1a073a] text-amber-100 shadow-[inset_0_1px_0_rgba(254,240,138,0.4),0_0_24px_rgba(251,191,36,0.58)] hover:border-amber-200 hover:brightness-110 active:scale-95'
                        : 'border-amber-400/35 bg-[#1b0b38]/90 text-slate-300/80 opacity-85'
                    }`}
                  >
                    <Dices
                      className={`h-4.5 w-4.5 ${canRollSnakes ? 'text-amber-300' : 'text-slate-400'}`}
                      aria-hidden="true"
                    />
                    <span className="whitespace-nowrap">
                      {snakesAnimLocked
                        ? 'جاري التحرك...'
                        : isMyTurn
                          ? 'رمي النرد'
                          : `دور ${currentTurnPlayer?.displayName ?? 'المنافس'}`}
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="pointer-events-auto w-full max-w-2xl rounded-3xl border border-white/15 bg-[#0D0B1D]/88 p-2.5 shadow-2xl">
              {/* Dock header / event line + collapse toggle */}
              <div className="flex items-center justify-between gap-2 px-1 pb-1.5">
                <p className="truncate text-[11px] text-amber-200/90">
                  {game.gameType === 'uno'
                    ? unoSt.lastEvent || 'العب ورقة مطابقة للون أو الرقم'
                    : ((game.state as { inCheck?: string | null }).inCheck
                        ? '⚠️ كش ملك! حرّك الملك أو غطِّ التهديد'
                        : 'المس أي قطعة على الرقعة 3D لتحريكها')}
                </p>
                <div className="flex items-center gap-1 shrink-0">
                  {amInGame && game.gameType !== 'chess' && !isViewerForfeited && (
                    <button
                      type="button"
                      disabled={busy}
                      data-testid="dock-forfeit-btn"
                      onClick={handleRequestExitOrForfeit}
                      aria-label="الانسحاب من الجولة"
                      className="inline-flex h-8 items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-500/20 px-2.5 text-[11px] font-bold text-rose-100 hover:bg-rose-500/30"
                    >
                      <Flag className="h-3 w-3" aria-hidden="true" />
                      <span>انسحاب</span>
                    </button>
                  )}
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

                      {amInGame && !isViewerForfeited && (
                        <button
                          type="button"
                          disabled={busy}
                          data-testid="chess-forfeit-btn"
                          onClick={handleRequestExitOrForfeit}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-rose-400/35 bg-rose-500/20 px-4 text-xs font-bold text-rose-200 hover:bg-rose-500/30"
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

                      <div className="flex items-center gap-2 overflow-x-auto pt-2 pb-1">
                        {myUnoHand.map((card) => {
                          const playable =
                            isMyTurn &&
                            (unoSt.phase !== 'drawn_playable' || card.id === unoSt.drawnCardId) &&
                            (card.color === 'wild' ||
                              card.color === unoSt.activeColor ||
                              card.value === unoSt.topCard?.value);
                          return (
                            <UnoCardVisual
                              key={card.id}
                              card={card}
                              playable={playable}
                              disabled={!playable || busy}
                              onClick={() => handleUnoCardTap(card)}
                            />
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

        {/* Withdrawal / Exit Loss Confirmation Modal */}
        {confirmForfeitOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="تأكيد الخروج والانسحاب"
            data-testid="forfeit-confirm-modal"
            className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <div className="w-full max-w-sm rounded-3xl border-2 border-rose-400/55 bg-gradient-to-b from-[#2b1046] via-[#1b0933] to-[#110524] p-5 text-center text-white shadow-[0_24px_70px_rgba(4,2,14,0.92)]">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-rose-400/55 bg-rose-500/20 text-rose-300 shadow-[0_0_24px_rgba(244,63,94,0.3)]">
                <AlertTriangle className="h-7 w-7" aria-hidden="true" />
              </div>

              <h3 className="mt-3 font-display text-base font-black text-rose-100">
                تنبيه: ستخسر هذه الجولة
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-200">
                في حال الخروج أو الانسحاب الآن ستُحتسب هذه الجولة خسارة عليك ولن تحصل على مكافأة الفوز، وستظهر لك نتيجة المباراة مباشرة.
              </p>
              {game.players.length > 2 && (
                <p className="mt-1.5 rounded-xl border border-amber-300/25 bg-amber-400/10 px-3 py-1.5 text-[11px] font-bold text-amber-200">
                  سيستمر باقي اللاعبين في إكمال هذه الجولة تلقائياً.
                </p>
              )}

              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={busy}
                  data-testid="confirm-forfeit-btn"
                  onClick={() =>
                    void (async () => {
                      await runAction({ type: 'forfeit' });
                      setConfirmForfeitOpen(false);
                    })()
                  }
                  className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-rose-300/60 bg-gradient-to-b from-rose-500 to-rose-700 px-3 text-xs font-black text-white shadow-lg transition-transform active:scale-95 disabled:opacity-50"
                >
                  {busy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Flag className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>تأكيد الانسحاب (خسارة)</span>
                </button>

                <button
                  type="button"
                  disabled={busy}
                  data-testid="cancel-forfeit-btn"
                  onClick={() => {
                    gameSoundFx.playUiTap();
                    setConfirmForfeitOpen(false);
                  }}
                  className="inline-flex min-h-[46px] items-center justify-center rounded-2xl border border-white/20 bg-white/10 px-3 text-xs font-extrabold text-white transition-colors hover:bg-white/20 disabled:opacity-50"
                >
                  متابعة اللعب
                </button>
              </div>
            </div>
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

        {/* In-Match Live Chat Drawer */}
        {chatOpen && onSendMatchChat && (
          <div
            data-testid="match-chat-drawer"
            className="pointer-events-auto absolute inset-x-2 bottom-24 z-40 mx-auto w-full max-w-md rounded-3xl border border-indigo-300/30 bg-[#100D24]/97 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_24px_60px_rgba(4,4,16,0.94)]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
              <div className="flex items-center gap-2">
                <MessageCircle className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <h3 className="font-display text-xs font-extrabold text-white">دردشة المباراة</h3>
                {spectatorCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                    <Eye className="h-2.5 w-2.5" aria-hidden="true" />
                    <span>{spectatorCount}</span>
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                aria-label="إغلاق الدردشة"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-slate-300 hover:bg-white/20"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div
              ref={chatScrollRef}
              className="mt-2 max-h-48 space-y-1.5 overflow-y-auto px-0.5"
            >
              {matchChatMessages.length === 0 ? (
                <p className="py-6 text-center text-[11px] text-slate-400">
                  لا توجد رسائل بعد. ابدأ التحية مع اللاعبين والمشاهدين!
                </p>
              ) : (
                matchChatMessages.map((msg) => {
                  const isMine = msg.senderUid === currentUser.uid;
                  const canOpenSender =
                    msg.senderUid !== currentUser.uid && msg.senderUid !== 'system';
                  if (msg.type === 'gift') {
                    return (
                      <div
                        key={msg.id}
                        className="flex items-center gap-2 rounded-2xl border border-amber-400/35 bg-gradient-to-l from-amber-500/20 to-violet-500/15 px-2.5 py-1.5 text-[11px]"
                      >
                        <Gift className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                        <p className="text-amber-100">
                          <span className="font-extrabold text-amber-300">{msg.senderName}</span>{' '}
                          {msg.text}
                        </p>
                      </div>
                    );
                  }
                  return (
                    <div
                      key={msg.id}
                      className={`flex items-start gap-2 ${isMine ? 'flex-row-reverse' : ''}`}
                    >
                      <button
                        type="button"
                        disabled={!canOpenSender}
                        onClick={() =>
                          canOpenSender &&
                          openPlayerProfile({
                            uid: msg.senderUid,
                            displayName: msg.senderName,
                            avatarUrl: msg.senderAvatar || '',
                            seat: 0,
                          })
                        }
                        className={canOpenSender ? 'shrink-0 cursor-pointer' : 'shrink-0 cursor-default'}
                      >
                        <Avatar
                          src={msg.senderAvatar || ''}
                          name={msg.senderName}
                          size="xs"
                          avatarFrameId={
                            game.players.find((gp) => gp.uid === msg.senderUid)?.avatarFrame ||
                            (msg.senderUid === currentUser.uid ? currentUser.equippedAvatarFrame : undefined)
                          }
                        />
                      </button>
                      <div
                        className={`max-w-[78%] rounded-2xl px-2.5 py-1.5 text-[11.5px] ${
                          isMine
                            ? 'bg-violet-600/45 border border-violet-300/30 text-white'
                            : 'bg-white/[0.08] border border-white/10 text-slate-100'
                        }`}
                      >
                        {!isMine && (
                          <p className="text-[9.5px] font-extrabold text-amber-300 mb-0.5">
                            {msg.senderName}
                          </p>
                        )}
                        {msg.stickerUrl ? (
                          <img
                            src={msg.stickerUrl}
                            alt="ملصق"
                            loading="lazy"
                            decoding="async"
                            className="h-20 w-20 object-contain"
                          />
                        ) : (
                          <p className="break-words leading-snug">{msg.text}</p>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-1">
              {MATCH_QUICK_CHAT_PHRASES.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  disabled={chatSending}
                  onClick={() => void handleSendChatSubmit(phrase)}
                  className="shrink-0 rounded-full border border-white/12 bg-white/[0.06] px-2.5 py-1 text-[10px] font-bold text-indigo-100 hover:border-amber-300/40 hover:bg-white/12"
                >
                  {phrase}
                </button>
              ))}
            </div>

            {chatError && (
              <p className="mt-1 text-[10.5px] font-semibold text-rose-300">{chatError}</p>
            )}

            {chatStickersOpen && (
              <div className="mt-2">
                <GameStickerPicker
                  currentUser={currentUser}
                  disabled={chatSending}
                  onSelectSticker={(url) => void handleSendChatSubmit('', url)}
                />
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendChatSubmit();
              }}
              className="mt-1.5 flex items-center gap-1.5"
            >
              <button
                type="button"
                onClick={() => setChatStickersOpen((prev) => !prev)}
                aria-label="ملصقاتي"
                data-testid="match-chat-stickers-toggle"
                className={`inline-flex h-[38px] w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                  chatStickersOpen
                    ? 'border-amber-400 bg-amber-400/25 text-amber-200'
                    : 'border-white/15 bg-[#090714] text-amber-200 hover:bg-white/10'
                }`}
              >
                <Smile className="h-4 w-4" aria-hidden="true" />
              </button>
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                maxLength={300}
                placeholder="اكتب رسالة داخل المباراة..."
                data-testid="match-chat-input"
                className="min-h-[38px] flex-1 rounded-xl border border-white/15 bg-[#090714] px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/55 focus:outline-none"
              />
              <button
                type="submit"
                disabled={chatSending || !chatInput.trim()}
                data-testid="match-chat-send-btn"
                aria-label="إرسال"
                className="luxe-gold-btn inline-flex h-[38px] w-10 shrink-0 items-center justify-center rounded-xl disabled:opacity-45"
              >
                {chatSending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </form>
          </div>
        )}

        {/* Opponent Profile Card Modal (Add Friend, Send Gift, Report) */}
        {selectedProfilePlayer && (() => {
          const { profileUser, isBot, isSelf } = resolveModalProfile(
            selectedProfilePlayer,
            'لاعب في ساحة ألعاب صَوتنا 3D'
          );

          const friendship = friendships.find(
            (f) =>
              f.status !== 'declined' &&
              f.participants.includes(currentUser.uid) &&
              f.participants.includes(profileUser.uid)
          );
          const friendStatus = !friendship
            ? 'none'
            : friendship.status === 'accepted'
              ? 'accepted'
              : friendship.recipientId === currentUser.uid
                ? 'incoming'
                : 'outgoing';

          const chosenGift =
            enabledGifts.find((g) => g.id === selectedGiftId) ?? enabledGifts[0] ?? null;

          return (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`ملف ${profileUser.displayName}`}
              data-testid="opponent-profile-modal"
              onClick={() => setSelectedProfilePlayer(null)}
              className="fixed inset-0 z-[85] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[350px] rounded-3xl border border-amber-300/30 bg-[#120F28]/98 p-4 text-white shadow-[0_24px_70px_rgba(4,4,18,0.95)]"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={profileUser.avatarUrl}
                      name={profileUser.displayName}
                      size="lg"
                      isOnline={isBot ? false : profileUser.isOnline}
                      isPrimaryOwner={Boolean(profileUser.isPrimaryOwner)}
                      avatarFrameId={profileUser.equippedAvatarFrame}
                    />
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-sm font-extrabold text-white">
                        {profileUser.displayName}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-amber-300/90">
                        {isBot ? 'بوت تدريبي آلي' : `@${profileUser.handle} · Lv.${profileUser.level}`}
                      </p>
                      <p className="mt-1 line-clamp-2 text-[11px] text-slate-300">
                        {profileUser.bio || 'لا توجد نبذة تعريفية بعد.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedProfilePlayer(null)}
                    aria-label="إغلاق الملف الشخصي"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-300 hover:bg-white/20"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                {isSelf && (
                  <div className="mt-3 rounded-2xl border border-amber-300/25 bg-white/5 px-3 py-2 text-center text-[11px] text-amber-100/85">
                    ملفك الشخصي وإطارك المفعّل يظهران للجميع داخل اللعبة.
                  </div>
                )}

                {profileFeedback && (
                  <div
                    className={`mt-3 rounded-2xl border px-3 py-2 text-[11px] font-bold ${
                      profileFeedback.type === 'ok'
                        ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                        : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                    }`}
                  >
                    {profileFeedback.text}
                  </div>
                )}

                {onSendThrow && !isSelf && (
                  <div className="mt-3">
                    <ThrowableActionBar
                      title={`إرسال حركة إلى ${profileUser.displayName}`}
                      compact
                      onSelectAction={(actionId) => {
                        onSendThrow({
                          gameId: game.id,
                          actionId,
                          targetUid: selectedProfilePlayer.uid,
                          targetName: profileUser.displayName,
                        });
                        setSelectedProfilePlayer(null);
                      }}
                    />
                  </div>
                )}

                {isSelf ? null : isBot ? (
                  <div className="mt-4 rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-center text-xs text-emerald-100">
                    <Bot className="mx-auto mb-1.5 h-5 w-5 text-emerald-300" aria-hidden="true" />
                    هذا منافس ذكاء اصطناعي للتدريب. خيارات الصداقة والهدايا والبلاغ متاحة مع اللاعبين الحقيقيين فقط.
                  </div>
                ) : profileViewMode === 'profile' ? (
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    {/* 1. Add Friend */}
                    {friendStatus === 'accepted' ? (
                      <div className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border border-emerald-400/35 bg-emerald-500/15 px-2 py-2 text-[11px] font-extrabold text-emerald-200">
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>صديقك</span>
                      </div>
                    ) : friendStatus === 'outgoing' ? (
                      <div className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border border-white/12 bg-white/[0.05] px-2 py-2 text-[10.5px] font-bold text-slate-300">
                        <UserPlus className="h-4 w-4 text-amber-300" aria-hidden="true" />
                        <span>تم الطلب</span>
                      </div>
                    ) : friendStatus === 'incoming' && friendship && onRespondFriendRequest ? (
                      <button
                        type="button"
                        disabled={profileActionBusy}
                        onClick={() =>
                          void (async () => {
                            setProfileActionBusy(true);
                            await onRespondFriendRequest(friendship.id, 'accepted');
                            setProfileActionBusy(false);
                            setProfileFeedback({ type: 'ok', text: 'تم قبول طلب الصداقة!' });
                          })()
                        }
                        data-testid="profile-accept-friend-btn"
                        className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border border-emerald-400/45 bg-emerald-500/20 px-2 py-2 text-[11px] font-extrabold text-emerald-100 hover:bg-emerald-500/30"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>قبول الصداقة</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={profileActionBusy || !onSendFriendRequest}
                        onClick={() =>
                          void (async () => {
                            if (!onSendFriendRequest) return;
                            setProfileActionBusy(true);
                            await onSendFriendRequest(profileUser);
                            setProfileActionBusy(false);
                            setProfileFeedback({ type: 'ok', text: `تم إرسال طلب صداقة إلى ${profileUser.displayName}` });
                          })()
                        }
                        data-testid="profile-add-friend-btn"
                        className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border border-sky-400/35 bg-sky-500/15 px-2 py-2 text-[11px] font-extrabold text-sky-100 hover:bg-sky-500/25 disabled:opacity-50"
                      >
                        <UserPlus className="h-4 w-4 text-sky-300" aria-hidden="true" />
                        <span>إضافة صديق</span>
                      </button>
                    )}

                    {/* 2. Send Gift */}
                    <button
                      type="button"
                      disabled={!onSendMatchGift || enabledGifts.length === 0}
                      onClick={() => {
                        setProfileFeedback(null);
                        setProfileViewMode('gift');
                      }}
                      data-testid="profile-send-gift-btn"
                      className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border border-amber-300/45 bg-amber-400/18 px-2 py-2 text-[11px] font-extrabold text-amber-100 hover:bg-amber-400/28 disabled:opacity-45"
                    >
                      <Gift className="h-4 w-4 text-amber-300" aria-hidden="true" />
                      <span>إرسال هدية</span>
                    </button>

                    {/* 3. Report */}
                    <button
                      type="button"
                      disabled={!onReportUser}
                      onClick={() => {
                        setProfileFeedback(null);
                        setProfileViewMode('report');
                      }}
                      data-testid="profile-report-btn"
                      className="flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border border-rose-400/35 bg-rose-500/15 px-2 py-2 text-[11px] font-extrabold text-rose-200 hover:bg-rose-500/25 disabled:opacity-45"
                    >
                      <Flag className="h-4 w-4 text-rose-300" aria-hidden="true" />
                      <span>إبلاغ</span>
                    </button>
                  </div>
                ) : profileViewMode === 'gift' ? (
                  <div className="mt-3 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-amber-200">اختر هدية لـ {profileUser.displayName}</span>
                      <span className="inline-flex items-center gap-1 font-mono-num text-amber-300">
                        <Coins className="h-3 w-3" aria-hidden="true" />
                        {formatUserCoins(currentUser)}
                      </span>
                    </div>

                    <div className="grid max-h-44 grid-cols-3 gap-1.5 overflow-y-auto pr-0.5">
                      {enabledGifts.map((g) => {
                        const selected = chosenGift?.id === g.id;
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => setSelectedGiftId(g.id)}
                            className={`flex flex-col items-center gap-1 rounded-2xl border p-2 text-center transition-all ${
                              selected
                                ? 'border-amber-300 bg-amber-400/20 ring-1 ring-amber-300'
                                : 'border-white/10 bg-white/[0.04] hover:bg-white/10'
                            }`}
                          >
                            <GiftSvg giftId={g.id} imageUrl={g.imageUrl} alt={g.name} className="h-9 w-9" />
                            <span className="line-clamp-1 text-[10px] font-bold text-white">{g.name}</span>
                            <span className="font-mono-num text-[9.5px] font-extrabold text-amber-300">
                              {g.price}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        {[1, 5, 10].map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => setGiftQty(q)}
                            className={`min-h-[30px] rounded-lg px-2.5 font-mono-num text-[11px] font-extrabold ${
                              giftQty === q
                                ? 'bg-amber-400 text-[#090814]'
                                : 'border border-white/12 bg-white/[0.06] text-slate-200'
                            }`}
                          >
                            ×{q}
                          </button>
                        ))}
                      </div>
                      {chosenGift && (
                        <span className="font-mono-num text-[11px] font-extrabold text-amber-200">
                          الإجمالي: {(chosenGift.price * giftQty).toLocaleString('en-US')}
                        </span>
                      )}
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={profileActionBusy || !chosenGift || !onSendMatchGift}
                        onClick={() =>
                          void (async () => {
                            if (!chosenGift || !onSendMatchGift) return;
                            setProfileActionBusy(true);
                            const res = await onSendMatchGift(
                              game.id,
                              chosenGift,
                              profileUser.uid,
                              profileUser.displayName,
                              giftQty
                            );
                            setProfileActionBusy(false);
                            if (res.ok) {
                              setProfileFeedback({
                                type: 'ok',
                                text: `تم إرسال ${chosenGift.name} بنجاح!`,
                              });
                              setProfileViewMode('profile');
                              setSelectedProfilePlayer(null);
                            } else {
                              setProfileFeedback({
                                type: 'err',
                                text: res.error || 'تعذر إرسال الهدية.',
                              });
                            }
                          })()
                        }
                        data-testid="confirm-match-gift-btn"
                        className="luxe-gold-btn inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl text-xs font-extrabold disabled:opacity-50"
                      >
                        {profileActionBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <>
                            <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>إرسال الهدية</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setProfileViewMode('profile')}
                        className="min-h-[38px] rounded-xl border border-white/15 px-3 text-xs text-slate-300"
                      >
                        رجوع
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    <p className="text-xs font-bold text-rose-200">
                      الإبلاغ عن {profileUser.displayName}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {MATCH_REPORT_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setReportReason(preset)}
                          className={`rounded-full border px-2.5 py-1 text-[10px] font-bold transition-colors ${
                            reportReason === preset
                              ? 'border-rose-400 bg-rose-500/25 text-white'
                              : 'border-white/12 bg-white/[0.05] text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={2}
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      placeholder="اذكر سبب البلاغ بوضوح..."
                      className="w-full rounded-xl border border-white/12 bg-[#090714] p-2.5 text-xs text-white placeholder:text-slate-500 focus:border-rose-400/50 focus:outline-none"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={profileActionBusy || reportReason.trim().length < 2 || !onReportUser}
                        onClick={() =>
                          void (async () => {
                            if (!onReportUser || reportReason.trim().length < 2) return;
                            setProfileActionBusy(true);
                            await onReportUser({
                              targetType: 'user',
                              targetId: profileUser.uid,
                              targetLabel: profileUser.displayName,
                              roomId: game.roomId,
                              reason: reportReason.trim(),
                            });
                            setProfileActionBusy(false);
                            setProfileFeedback({
                              type: 'ok',
                              text: 'تم رفع البلاغ للإدارة بنجاح.',
                            });
                            setProfileViewMode('profile');
                          })()
                        }
                        data-testid="confirm-match-report-btn"
                        className="min-h-[38px] flex-1 rounded-xl bg-rose-500 px-3 text-xs font-extrabold text-white hover:bg-rose-400 disabled:opacity-50"
                      >
                        {profileActionBusy ? 'جاري الإرسال...' : 'إرسال البلاغ'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setProfileViewMode('profile')}
                        className="min-h-[38px] rounded-xl border border-white/15 px-3 text-xs text-slate-300"
                      >
                        رجوع
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })()}
        <ThrowableStageOverlay
          latestEvent={latestThrowEvent}
          sfxMuted={sfxMuted}
          seenIdsRef={seenThrowIdsRef}
          onImpactComplete={onThrowImpact}
        />
      </div>
    </div>
  );
}
