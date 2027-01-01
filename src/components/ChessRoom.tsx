import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Crown,
  Gift,
  Headphones,
  MessageCircle,
  Mic,
  MicOff,
  RotateCcw,
  Smile,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { GameChatMessage, PinnedThrowState, RoomGamePlayer, RoomGameState, RoomSeat, UserProfile } from '../types';
import { findCosmeticItem } from '../data/cosmeticsRegistry';
import { AnimatedAvatarFrameOverlay } from './CosmeticVisuals';
import { GamePlayerAvatarCard } from './GamePlayerAvatarCard';
import {
  computeExactLegalChessMoves,
  type ChessBoardSnapshot,
} from '../utils/chessLegalMoves';
import {
  CHESS_BOARD_ASSETS,
  CHESS_UI_ASSETS,
  getChessPieceAsset,
} from '../utils/chessAssets';
import { gameSoundFx } from '../three/soundFx';
import { unoAudioManager } from '../audioManager';
import { PinnedThrowBadge, ThrowableActionBar } from './ThrowableStageOverlay';

interface ChessRoomProps {
  game: RoomGameState;
  currentUser: UserProfile;
  contextTitle?: string;
  mySeat?: RoomSeat | null;
  matchChatMessages: GameChatMessage[];
  latestChatPreview?: GameChatMessage | null;
  wsReady: boolean;
  isSpectating?: boolean;
  agoraHasActiveSpeaker?: boolean;
  activeSpeakerUids?: string[];
  activeAvatarStickers?: Record<string, { url: string; id: string }>;
  pinnedThrowsByUid?: Record<string, PinnedThrowState>;
  sfxMuted: boolean;
  selectedSquare: [number, number] | null;
  busy: boolean;
  errorMsg?: string;
  onSelectSquare: (sq: [number, number] | null) => void;
  onToggleSfx: () => void;
  onToggleMic?: () => void;
  onOpenChat: () => void;
  onOpenGifts?: () => void;
  onSendThrow?: (payload: {
    actionId: string;
    targetUid: string;
    targetName: string;
  }) => void;
  onSelectPlayer?: (player: RoomGamePlayer) => void;
  onPerformMove: (from: [number, number], to: [number, number]) => void;
  onRequestPromotion: (from: [number, number], to: [number, number]) => void;
  onRequestExitOrForfeit: () => void;
}

const FILES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const CHESS_TURN_SECONDS = 30; // 30 seconds per move

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  return `${clamped}ث`;
}

function getInitials(name: string): string {
  const clean = (name || '').trim();
  if (!clean) return '؟';
  return clean.slice(0, 1).toUpperCase();
}

function CircularPlayerAvatar({
  src,
  name,
  isSpeaking,
  sizeClass = 'h-11 w-11',
  isMicOn,
  showBadges = true,
  avatarFrameId,
  throwTargetUid,
  activeSticker,
  pinnedThrow,
}: {
  src?: string;
  name: string;
  isSpeaking?: boolean;
  sizeClass?: string;
  isMicOn?: boolean;
  showBadges?: boolean;
  avatarFrameId?: string;
  throwTargetUid?: string;
  activeSticker?: { url: string; id: string } | null;
  pinnedThrow?: PinnedThrowState | null;
}) {
  const frameItem = findCosmeticItem(avatarFrameId);
  const hasFrame = Boolean(frameItem && frameItem.category === 'avatar_frame');
  return (
    <div className="relative shrink-0" data-throw-target-uid={throwTargetUid}>
      <div
        className={`relative flex aspect-square ${sizeClass} items-center justify-center rounded-full ${
          hasFrame && frameItem!.ringCss
            ? 'p-[2px]'
            : `border-2 ${
                isSpeaking
                  ? 'border-emerald-300 shadow-[0_0_16px_rgba(52,211,153,0.75)]'
                  : 'border-amber-300/90 shadow-[0_0_10px_rgba(251,191,36,0.3)]'
              }`
        } bg-gradient-to-b from-[#3d295c] to-[#1a0f2e] transition-shadow duration-200`}
        style={
          hasFrame && frameItem!.ringCss
            ? {
                background: frameItem!.ringCss,
                boxShadow: isSpeaking
                  ? '0 0 16px rgba(52,211,153,0.75)'
                  : frameItem!.glowCss,
              }
            : undefined
        }
      >
        <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[#1a0f2e]">
          {src ? (
            <img
              src={src}
              alt={name}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
              draggable={false}
            />
          ) : (
            <span className="font-display text-sm font-black text-amber-100">
              {getInitials(name)}
            </span>
          )}
        </div>
      </div>
      {hasFrame && (
        <AnimatedAvatarFrameOverlay
          frameItem={frameItem}
          sizePercent={132}
          centerClass="left-1/2 top-1/2"
          zIndexClass="z-[5]"
        />
      )}
      {activeSticker && (
        <img
          key={`chess-stk-${activeSticker.id}`}
          src={activeSticker.url}
          alt="ملصق"
          data-testid="chess-avatar-sticker-overlay"
          decoding="async"
          className="anim-seat-sticker pointer-events-none absolute left-1/2 top-1/2 z-30 h-[142%] w-[142%] max-w-none object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.72)]"
        />
      )}
      {showBadges && (
        <PinnedThrowBadge
          pinned={pinnedThrow}
          size="sm"
          className="-left-2.5 top-1/2 -translate-y-1/2"
        />
      )}

      {showBadges && (
        <>
          {/* Tiny speaking wave indicator (left bottom) */}
          <span
            aria-hidden="true"
            className={`absolute -bottom-0.5 -left-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-amber-200/70 shadow ${
              isSpeaking
                ? 'bg-emerald-500 text-white'
                : 'bg-[#201238] text-amber-200/80'
            }`}
          >
            <svg viewBox="0 0 16 16" className="h-2.5 w-2.5" fill="currentColor">
              <rect x="2" y="6" width="2" height="4" rx="1" />
              <rect x="7" y="3" width="2" height="10" rx="1" />
              <rect x="12" y="6" width="2" height="4" rx="1" />
            </svg>
          </span>
          {/* Tiny mic status badge (right bottom) */}
          <span
            aria-hidden="true"
            className={`absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border shadow ${
              isMicOn
                ? 'border-emerald-300/80 bg-emerald-600 text-white'
                : 'border-white/25 bg-[#201238] text-slate-300'
            }`}
          >
            {isMicOn ? (
              <Mic className="h-2.5 w-2.5" />
            ) : (
              <MicOff className="h-2.5 w-2.5" />
            )}
          </span>
        </>
      )}
    </div>
  );
}

export const ChessRoom: React.FC<ChessRoomProps> = ({
  game,
  currentUser,
  contextTitle,
  mySeat,
  matchChatMessages,
  latestChatPreview = null,
  wsReady,
  isSpectating = false,
  agoraHasActiveSpeaker = false,
  activeSpeakerUids = [],
  activeAvatarStickers = {},
  pinnedThrowsByUid = {},
  sfxMuted,
  selectedSquare,
  busy,
  errorMsg,
  onSelectSquare,
  onToggleSfx,
  onToggleMic,
  onOpenChat,
  onOpenGifts,
  onSendThrow,
  onSelectPlayer,
  onPerformMove,
  onRequestPromotion,
  onRequestExitOrForfeit,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [throwPickerOpen, setThrowPickerOpen] = useState(false);
  const [hintCollapsed, setHintCollapsed] = useState(false);
  const [is3DTilt, setIs3DTilt] = useState(true);
  const [audioSnap, setAudioSnap] = useState(() => unoAudioManager.getSnapshot());
  const [turnSecondsLeft, setTurnSecondsLeft] = useState<number>(CHESS_TURN_SECONDS);

  const chessState = game.state as unknown as ChessBoardSnapshot & {
    inCheck?: 'w' | 'b' | null;
    lastMove?: { from: [number, number]; to: [number, number] } | null;
    moveHistory?: string[];
    capturedByWhite?: string[];
    capturedByBlack?: string[];
    turnStartsAt?: number;
    turnDurationMs?: number;
    turnDeadlineAt?: number;
    outcome?: 'ongoing' | 'checkmate' | 'stalemate' | 'resigned' | 'timeout';
  };

  const board = chessState.board ?? [];
  const turnColor: 'w' | 'b' = chessState.turnColor === 'b' ? 'b' : 'w';
  const lastMove = chessState.lastMove ?? null;
  const inCheck = chessState.inCheck ?? null;
  const moveHistoryCount = chessState.moveHistory?.length ?? 0;

  const amInGame = useMemo(
    () => game.players.some((p) => p.uid === currentUser.uid) && !isSpectating,
    [game.players, currentUser.uid, isSpectating]
  );
  const mePlayer = useMemo(
    () => game.players.find((p) => p.uid === currentUser.uid) ?? game.players[0] ?? null,
    [game.players, currentUser.uid]
  );
  const opponentPlayer = useMemo(
    () => game.players.find((p) => p.uid !== mePlayer?.uid) ?? null,
    [game.players, mePlayer]
  );

  const myColor: 'w' | 'b' = mePlayer?.color === 'black' ? 'b' : 'w';
  const oppColor: 'w' | 'b' = myColor === 'w' ? 'b' : 'w';
  const isFlipped = myColor === 'b';
  const isMyTurn = amInGame && game.status === 'playing' && turnColor === myColor;
  const isPractice = Boolean(
    game.players.some((p) => p.uid.startsWith('bot_practice_'))
  );
  const isMyMicOn = Boolean(mySeat && !mySeat.isMuted);
  const bgmMuted = audioSnap.bgmMuted;

  // Subscribe to local audio manager & start royal BGM loop gently after board paints (never sent over Agora)
  useEffect(() => {
    const unsub = unoAudioManager.subscribe(setAudioSnap);
    const startTimer = window.setTimeout(() => {
      unoAudioManager.preloadAll();
      unoAudioManager.startBgm();
    }, 250);
    return () => {
      window.clearTimeout(startTimer);
      unsub();
      unoAudioManager.stopBgm();
    };
  }, []);

  // Auto-duck BGM automatically whenever any Agora speaker is talking
  useEffect(() => {
    unoAudioManager.setAgoraSpeaking(agoraHasActiveSpeaker);
  }, [agoraHasActiveSpeaker]);

  // Sync local mic mute state badge inside audio manager
  useEffect(() => {
    unoAudioManager.setMicMuted(!isMyMicOn);
  }, [isMyMicOn]);

  // 30-second per-turn countdown synced with server turnDeadlineAt (resets every move)
  useEffect(() => {
    if (game.status !== 'playing') {
      setTurnSecondsLeft(0);
      return;
    }
    const durationMs =
      chessState.turnDurationMs && chessState.turnDurationMs >= 1000
        ? chessState.turnDurationMs
        : CHESS_TURN_SECONDS * 1000;
    const serverRefNow = game.updatedAt || Date.now();
    const rawRemMs = chessState.turnDeadlineAt
      ? Math.max(0, chessState.turnDeadlineAt - serverRefNow)
      : durationMs;
    const startPerf = performance.now();
    const deadlinePerf = startPerf + Math.min(durationMs, rawRemMs);

    const tick = () => {
      const rem = Math.max(0, (deadlinePerf - performance.now()) / 1000);
      setTurnSecondsLeft(Math.ceil(rem));
    };
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [game.id, game.status, game.updatedAt, turnColor, moveHistoryCount, chessState.turnDeadlineAt, chessState.turnDurationMs]);

  // Legal target squares for currently selected piece
  const legalTargets = useMemo(() => {
    if (!selectedSquare || !isMyTurn || game.status !== 'playing') return [];
    return computeExactLegalChessMoves(chessState, selectedSquare[0], selectedSquare[1]);
  }, [chessState, selectedSquare, isMyTurn, game.status]);

  const legalTargetSet = useMemo(() => {
    const set = new Set<string>();
    for (const [r, c] of legalTargets) set.add(`${r},${c}`);
    return set;
  }, [legalTargets]);

  const handleSquarePress = (r: number, c: number) => {
    gameSoundFx.unlock();
    if (busy || game.status !== 'playing' || !isMyTurn) return;

    const clickedPiece = board[r]?.[c] ?? null;

    if (selectedSquare) {
      if (selectedSquare[0] === r && selectedSquare[1] === c) {
        onSelectSquare(null);
        return;
      }
      if (legalTargetSet.has(`${r},${c}`)) {
        const movingPiece = board[selectedSquare[0]]?.[selectedSquare[1]];
        const isPromotion =
          movingPiece &&
          movingPiece[1] === 'P' &&
          ((movingPiece[0] === 'w' && r === 0) || (movingPiece[0] === 'b' && r === 7));
        if (isPromotion) {
          gameSoundFx.playPieceSelect();
          onRequestPromotion(selectedSquare, [r, c]);
        } else {
          onPerformMove(selectedSquare, [r, c]);
        }
        onSelectSquare(null);
        return;
      }
    }

    if (clickedPiece && clickedPiece[0] === myColor) {
      gameSoundFx.playPieceSelect();
      onSelectSquare([r, c]);
    } else {
      onSelectSquare(null);
    }
  };

  // Visual row/col ordering respecting player's color perspective
  const rowIndices = useMemo(
    () => (isFlipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7]),
    [isFlipped]
  );
  const colIndices = useMemo(
    () => (isFlipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7]),
    [isFlipped]
  );

  // Turn badge label
  const turnBadgeText =
    game.status === 'finished'
      ? 'انتهت!'
      : inCheck && inCheck === myColor
        ? 'كش ملك!'
        : isMyTurn
          ? 'دورك الآن!'
          : 'دور الخصم';

  const turnIsAlert = Boolean(inCheck && inCheck === myColor && game.status === 'playing');

  const hintText =
    game.status === 'finished'
      ? 'انتهت الجولة — يمكنك مراجعة الرقعة أو العودة'
      : inCheck && inCheck === myColor
        ? 'ملكك تحت التهديد — انقل قطعة لإزالة الكش'
        : selectedSquare
          ? 'اختر المربع المضيء لتحريك القطعة المختارة'
          : isMyTurn
            ? 'المس أي قطعة على الرقعة 3D لتحريكها'
            : `بانتظار نقلة ${opponentPlayer?.displayName ?? 'الخصم'}...`;

  const trimmedContext = (contextTitle ?? '').trim();
  const useShortContext =
    trimmedContext.length > 0 &&
    trimmedContext.length <= 8 &&
    !trimmedContext.includes('الألعاب') &&
    !trimmedContext.includes('الأونلاين');
  const roomHeaderTitle = useShortContext
    ? `${trimmedContext} — الشطرنج 3D`
    : 'الشطرنج 3D';
  const roomSubtitle = isPractice
    ? 'جولة تجريبية • ضد البوت 3D'
    : 'مواجهة مباشرة • صوتنا';

  const speakerSet = useMemo(() => new Set(activeSpeakerUids), [activeSpeakerUids]);
  const meSpeaking = Boolean(mePlayer && speakerSet.has(mePlayer.uid));
  const oppSpeaking = Boolean(opponentPlayer && speakerSet.has(opponentPlayer.uid));
  const myTimeStr =
    game.status === 'playing' && turnColor === myColor ? formatClock(turnSecondsLeft) : `${CHESS_TURN_SECONDS}ث`;
  const oppTimeStr =
    game.status === 'playing' && turnColor === oppColor ? formatClock(turnSecondsLeft) : `${CHESS_TURN_SECONDS}ث`;
  const myCaptured = myColor === 'w' ? chessState.capturedByWhite ?? [] : chessState.capturedByBlack ?? [];
  const oppCaptured = oppColor === 'w' ? chessState.capturedByWhite ?? [] : chessState.capturedByBlack ?? [];

  const handleToggleBgm = () => {
    gameSoundFx.unlock();
    unoAudioManager.toggleBgmMute();
  };

  const dockAvatars = game.players.slice(0, 3);

  return (
    <div
      data-testid="chess-room-royal"
      dir="rtl"
      className="relative flex h-[100dvh] w-full justify-center overflow-hidden bg-[#0c031b] text-white select-none"
      style={{
        backgroundColor: '#1b0936',
        backgroundImage:
          'radial-gradient(ellipse at 50% 48%, rgba(88, 32, 148, 0.72) 0%, rgba(36, 12, 68, 0.96) 58%, rgba(13, 4, 28, 1) 100%)',
      }}
    >
      {/* Full-Bleed Portrait 9:16 Royal Purple Velvet Shell */}
      <div className="relative flex h-full w-full max-w-[460px] flex-col justify-between overflow-x-hidden overflow-y-hidden pt-[max(0.35rem,env(safe-area-inset-top))] pb-[max(0.4rem,env(safe-area-inset-bottom))]">
        {/* Deep silky purple velvet base matching exact mockup tone */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 48%, #471c7c 0%, #2a0f52 46%, #180732 82%, #0f0422 100%)',
          }}
        />

        {/* Exact Grand Royal Purple Velvet & Gold Filigree Drape framing the chessboard (undistorted 1:1 proportions) */}
        <div
          aria-hidden="true"
          data-testid="chess-velvet-mockup-bg"
          className="pointer-events-none absolute left-1/2 top-[51%] aspect-square w-[108%] max-w-[520px] -translate-x-1/2 -translate-y-1/2"
          style={{
            backgroundImage: `url(${CHESS_UI_ASSETS.bgVelvetFiligree})`,
            backgroundRepeat: 'no-repeat',
            backgroundSize: '100% 100%',
            backgroundPosition: 'center center',
            maskImage:
              'linear-gradient(to bottom, transparent 0%, black 12%, black 88%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 0%, black 12%, black 88%, transparent 100%)',
          }}
        />
        {/* Extra matching side & corner filigree glow extending above and below on tall 9:16 screens */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-[9%] h-[22%] opacity-45"
          style={{
            backgroundImage: `url(${CHESS_UI_ASSETS.bgVelvetFiligree})`,
            backgroundRepeat: 'no-repeat',
            backgroundSize: '108% auto',
            backgroundPosition: 'center bottom',
            maskImage:
              'linear-gradient(to bottom, transparent 0%, black 45%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 0%, black 45%, transparent 100%)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-[10%] h-[20%] opacity-45"
          style={{
            backgroundImage: `url(${CHESS_UI_ASSETS.bgVelvetFiligree})`,
            backgroundRepeat: 'no-repeat',
            backgroundSize: '108% auto',
            backgroundPosition: 'center top',
            maskImage:
              'linear-gradient(to top, transparent 0%, black 45%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to top, transparent 0%, black 45%, transparent 100%)',
          }}
        />

        {/* Soft ambient warm gold halo behind chessboard */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-[51%] h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-55 blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(251,191,36,0.3) 0%, rgba(139,92,246,0.16) 46%, transparent 74%)',
          }}
        />

        {/* ===================== TOP HEADER SECTION ===================== */}
        <div className="relative z-20 flex flex-col gap-1 px-2.5">
          {/* 1) Top Bar */}
          <header
            className="relative flex min-h-[54px] items-center justify-between gap-3 px-3.5 py-1.5"
            style={{
              backgroundImage: `url(${CHESS_UI_ASSETS.topBarFrame})`,
              backgroundSize: '100% 100%',
              backgroundRepeat: 'no-repeat',
            }}
          >
            {/* Right (RTL Start): Title & Subtitle with safe margin away from icons */}
            <div className="flex min-w-0 flex-1 items-center gap-1.5 pl-1 pr-1.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h1 className="truncate font-display text-[13.5px] font-black leading-tight text-amber-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] sm:text-[14.5px]">
                    {roomHeaderTitle}
                  </h1>
                  {/* Gold voice wave icon */}
                  <span
                    aria-hidden="true"
                    className={`inline-flex h-3.5 shrink-0 items-end gap-[2px] ${
                      agoraHasActiveSpeaker ? 'text-emerald-300' : 'text-amber-300/85'
                    }`}
                  >
                    <span className="h-1.5 w-[2px] rounded-full bg-current" />
                    <span className="h-3 w-[2px] rounded-full bg-current" />
                    <span className="h-2 w-[2px] rounded-full bg-current" />
                    <span className="h-2.5 w-[2px] rounded-full bg-current" />
                  </span>
                </div>
                <p className="truncate text-[10px] font-semibold text-amber-100/80">
                  {roomSubtitle}
                </p>
              </div>
            </div>

            {/* Left (RTL End): Ornate Circular Gold-Rimmed Control Buttons */}
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  gameSoundFx.unlock();
                  setSettingsOpen((v) => !v);
                }}
                aria-label="الإعدادات والصوتيات"
                data-testid="chess-menu-btn"
                className="relative flex h-8 w-8 items-center justify-center rounded-full transition-transform active:scale-90"
              >
                <img
                  src={CHESS_UI_ASSETS.btnMenu}
                  alt=""
                  className="h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]"
                  draggable={false}
                />
              </button>

              <button
                type="button"
                onClick={handleToggleBgm}
                aria-label={bgmMuted ? 'تشغيل الموسيقى' : 'كتم الموسيقى'}
                data-testid="chess-bgm-btn"
                className="relative flex h-8 w-8 items-center justify-center rounded-full transition-transform active:scale-90"
              >
                <img
                  src={CHESS_UI_ASSETS.btnHeadphone}
                  alt=""
                  className={`h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)] ${
                    bgmMuted ? 'opacity-50' : ''
                  }`}
                  draggable={false}
                />
                {bgmMuted && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute h-[2px] w-6 rotate-[-45deg] rounded-full bg-rose-400 shadow"
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  gameSoundFx.unlock();
                  onToggleMic?.();
                }}
                aria-label={isMyMicOn ? 'كتم المايك' : 'فتح المايك'}
                data-testid="chess-top-mic-btn"
                className="relative flex h-8 w-8 items-center justify-center rounded-full transition-transform active:scale-90"
              >
                <img
                  src={CHESS_UI_ASSETS.btnMic}
                  alt=""
                  className={`h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)] ${
                    !isMyMicOn ? 'opacity-65' : ''
                  }`}
                  draggable={false}
                />
                {!isMyMicOn && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute h-[2px] w-6 rotate-[-45deg] rounded-full bg-rose-400 shadow"
                  />
                )}
                {isMyMicOn && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-emerald-400/80"
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  gameSoundFx.unlock();
                  onToggleSfx();
                }}
                aria-label={sfxMuted ? 'تشغيل المؤثرات' : 'كتم المؤثرات'}
                data-testid="chess-top-sfx-btn"
                className="relative flex h-8 w-8 items-center justify-center rounded-full transition-transform active:scale-90"
              >
                <img
                  src={CHESS_UI_ASSETS.btnSound}
                  alt=""
                  className={`h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)] ${
                    sfxMuted ? 'opacity-50' : ''
                  }`}
                  draggable={false}
                />
                {sfxMuted && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute h-[2px] w-6 rotate-[-45deg] rounded-full bg-rose-400 shadow"
                  />
                )}
              </button>

              <button
                type="button"
                onClick={onRequestExitOrForfeit}
                aria-label="إغلاق أو انسحاب"
                data-testid="chess-close-btn"
                className="relative flex h-8 w-8 items-center justify-center rounded-full transition-transform active:scale-90"
              >
                <img
                  src={CHESS_UI_ASSETS.btnClose}
                  alt=""
                  className="h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]"
                  draggable={false}
                />
              </button>
            </div>
          </header>

          {/* Compact Audio & View Settings Popover (Independent SFX / BGM / Mic toggles) */}
          {settingsOpen && (
            <div
              role="dialog"
              aria-label="إعدادات الصوت والعرض"
              data-testid="chess-settings-popover"
              className="absolute left-3 top-[60px] z-40 w-[238px] rounded-2xl border border-amber-300/45 bg-gradient-to-b from-[#2f1458]/98 to-[#130628]/98 p-3 text-white shadow-[0_18px_48px_rgba(0,0,0,0.85)] backdrop-blur-md"
            >
              <div className="mb-2 flex items-center justify-between border-b border-amber-300/20 pb-1.5">
                <span className="text-xs font-black text-amber-200">إعدادات الطاولة</span>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  aria-label="إغلاق"
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-slate-200 hover:bg-white/20"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="space-y-2 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={onToggleSfx}
                  className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-2 hover:bg-white/10"
                >
                  <span className="flex items-center gap-1.5">
                    {sfxMuted ? (
                      <VolumeX className="h-3.5 w-3.5 text-rose-300" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5 text-amber-300" />
                    )}
                    <span>مؤثرات اللعب (SFX)</span>
                  </span>
                  <span className={sfxMuted ? 'text-rose-300' : 'text-emerald-300'}>
                    {sfxMuted ? 'مكتوم' : 'مفعل'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleBgm}
                  className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-2 hover:bg-white/10"
                >
                  <span className="flex items-center gap-1.5">
                    <Headphones
                      className={`h-3.5 w-3.5 ${bgmMuted ? 'text-rose-300' : 'text-amber-300'}`}
                    />
                    <span>الموسيقى الملكية</span>
                  </span>
                  <span className={bgmMuted ? 'text-rose-300' : 'text-emerald-300'}>
                    {bgmMuted ? 'مكتوم' : 'مفعل'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleMic?.()}
                  className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-2 hover:bg-white/10"
                >
                  <span className="flex items-center gap-1.5">
                    {isMyMicOn ? (
                      <Mic className="h-3.5 w-3.5 text-emerald-300" />
                    ) : (
                      <MicOff className="h-3.5 w-3.5 text-rose-300" />
                    )}
                    <span>المايكروفون (Agora)</span>
                  </span>
                  <span className={isMyMicOn ? 'text-emerald-300' : 'text-rose-300'}>
                    {isMyMicOn ? 'مفتوح' : 'مكتوم'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setIs3DTilt((v) => !v)}
                  className="flex w-full items-center justify-between rounded-xl border border-amber-300/25 bg-amber-400/10 px-2.5 py-2 text-amber-100 hover:bg-amber-400/20"
                >
                  <span className="flex items-center gap-1.5">
                    <RotateCcw className="h-3.5 w-3.5 text-amber-300" />
                    <span>منظور الرقعة</span>
                  </span>
                  <span className="text-amber-300">{is3DTilt ? '3D ملكي' : 'علوي 2D'}</span>
                </button>
              </div>
              <p className="mt-2 text-center text-[9.5px] leading-snug text-purple-200/75">
                تنخفض الموسيقى تلقائياً عند التحدث في المايك
              </p>
            </div>
          )}

          {/* 2) Reconnect warning (only when needed) */}
          {!wsReady && (
            <div className="mx-auto rounded-full border border-amber-300/45 bg-[#1b0a33]/90 px-3 py-0.5 text-[10px] font-bold text-amber-200 backdrop-blur-sm">
              جاري مزامنة الرقعة...
            </div>
          )}

          {/* 3) Top Bar: Turn Badge (left) + Opponent Card & Timer (top-right) */}
          <div dir="ltr" className="relative flex items-start justify-between gap-2 pt-0.5 pb-1">
            {/* Left: Green Crowned Turn Badge */}
            <div className="relative z-10 flex shrink-0 flex-col items-start justify-center">
              <div
                className={`relative flex h-[44px] w-[94px] items-center justify-center sm:h-[48px] sm:w-[104px] ${
                  turnIsAlert ? 'animate-pulse' : ''
                }`}
              >
                <img
                  src={CHESS_UI_ASSETS.badgeTurnGreen}
                  alt=""
                  className={`h-full w-full object-contain drop-shadow-[0_4px_12px_rgba(16,185,129,0.55)] ${
                    turnIsAlert
                      ? 'hue-rotate-[125deg] saturate-150'
                      : !isMyTurn && game.status === 'playing'
                        ? 'saturate-50 brightness-90'
                        : ''
                  }`}
                  draggable={false}
                />
                <span className="pointer-events-none absolute inset-x-1 top-[53%] -translate-y-1/2 text-center font-display text-[10px] font-black leading-none text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] sm:text-[11px]">
                  {turnBadgeText}
                </span>
              </div>
            </div>

            {/* Top-Right: OPPONENT Domino-style Avatar Card + Username + Timer */}
            <div
              data-testid="chess-seat-top-right"
              className="relative flex shrink-0 flex-col items-center pb-1"
            >
              <GamePlayerAvatarCard
                uid={opponentPlayer?.uid ?? 'waiting_opp'}
                displayName={opponentPlayer?.displayName ?? 'بانتظار منافس'}
                avatarUrl={opponentPlayer?.avatarUrl}
                avatarFrameId={opponentPlayer?.avatarFrame}
                isTurn={turnColor === oppColor && game.status === 'playing'}
                turnProgress={1}
                isSpeaking={oppSpeaking}
                size="sm"
                nameMaxWidthClass="max-w-[80px]"
                onClick={
                  opponentPlayer && onSelectPlayer
                    ? () => onSelectPlayer(opponentPlayer)
                    : undefined
                }
                avatarOverlay={
                  <>
                    {opponentPlayer?.uid && activeAvatarStickers[opponentPlayer.uid] && (
                      <img
                        key={`chess-stk-${activeAvatarStickers[opponentPlayer.uid].id}`}
                        src={activeAvatarStickers[opponentPlayer.uid].url}
                        alt="ملصق"
                        data-testid="chess-avatar-sticker-overlay"
                        decoding="async"
                        className="anim-seat-sticker pointer-events-none absolute left-1/2 top-1/2 z-30 h-[142%] w-[142%] max-w-none object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.72)]"
                      />
                    )}
                    <PinnedThrowBadge
                      pinned={
                        opponentPlayer?.uid
                          ? pinnedThrowsByUid[opponentPlayer.uid] ?? null
                          : null
                      }
                      size="sm"
                      className="-left-2.5 top-1/2 -translate-y-1/2"
                    />
                  </>
                }
                belowContent={
                  <div className="pointer-events-none -mt-0.5 flex h-[20px] w-[66px] items-center justify-center">
                    <img
                      src={
                        turnColor === oppColor && game.status === 'playing'
                          ? CHESS_UI_ASSETS.pillTimerGold
                          : CHESS_UI_ASSETS.pillTimerDark
                      }
                      alt=""
                      className="h-full w-full object-fill drop-shadow-[0_3px_6px_rgba(0,0,0,0.65)]"
                      draggable={false}
                    />
                    <span
                      data-testid="chess-opp-timer"
                      className={`relative z-10 font-mono-num text-[10px] font-black tracking-wider ${
                        turnColor === oppColor && game.status === 'playing'
                          ? 'text-amber-100'
                          : 'text-slate-200'
                      }`}
                    >
                      {oppTimeStr}
                    </span>
                  </div>
                }
              />
            </div>
          </div>
        </div>

        {/* ===================== CENTER 3D WALNUT & GOLD CHESSBOARD ===================== */}
        <main className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-0.5 py-0.5 sm:px-1">
          {/* Tiny subtle error toast if an invalid move occurs */}
          {errorMsg && (
            <div className="mb-1.5 rounded-full border border-rose-400/50 bg-[#2a0c1f]/90 px-3 py-1 text-[10.5px] font-bold text-rose-200 shadow-lg backdrop-blur-sm">
              {errorMsg}
            </div>
          )}

          {/* 3D Perspective Stage (Enlarged to fill ~97% width cleanly at front edge) */}
          <div
            className="relative flex w-full max-w-[458px] items-center justify-center"
            style={{
              perspective: is3DTilt ? '780px' : 'none',
            }}
          >
            {/* Subtle walnut wood board base reflection */}
            <div
              className={`relative transition-transform duration-500 ease-out ${
                is3DTilt ? 'w-[91%] max-w-[422px]' : 'w-[96%] max-w-[440px]'
              }`}
              style={{
                transformStyle: 'preserve-3d',
                transform: is3DTilt
                  ? 'rotateX(22deg) translateY(0px) scale(1.03)'
                  : 'rotateX(0deg) translateY(0px) scale(1.0)',
              }}
            >
              {/* Board Outer Walnut & Gold Plinth */}
              <div
                className="relative mx-auto rounded-[10px] px-[12px] pt-[10px] pb-[14px] sm:px-[14px] sm:pt-[12px] sm:pb-[16px]"
                style={{
                  background:
                    'linear-gradient(155deg, #5d381e 0%, #3d2111 45%, #2a1409 100%)',
                  boxShadow:
                    '0 24px 52px rgba(0,0,0,0.86), 0 0 0 2px #d4a84f, 0 0 0 4px #4d2c15, inset 0 1px 0 rgba(255,228,163,0.45)',
                  transformStyle: 'preserve-3d',
                }}
              >
                {/* Thin subtle inner gold hairline molding around the 8x8 grid */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-[5px] rounded-[6px] border border-amber-300/65"
                />

                {/* Subtle walnut wood asset sheen underneath */}
                <img
                  src={CHESS_BOARD_ASSETS.boardWalnutGold}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full rounded-[10px] object-cover opacity-[0.14] mix-blend-overlay"
                  draggable={false}
                />

                {/* Left Rank Coordinates (1-8) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-[15px] left-[2px] top-[12px] flex w-[12px] flex-col items-center justify-around sm:bottom-[17px] sm:top-[14px] sm:w-[14px]"
                >
                  {rowIndices.map((r) => (
                    <span
                      key={`rl-${r}`}
                      className="font-mono-num text-[9.5px] font-bold leading-none text-amber-200/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.92)]"
                    >
                      {8 - r}
                    </span>
                  ))}
                </div>

                {/* Right Rank Coordinates (1-8) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-[15px] right-[2px] top-[12px] flex w-[12px] flex-col items-center justify-around sm:bottom-[17px] sm:top-[14px] sm:w-[14px]"
                >
                  {rowIndices.map((r) => (
                    <span
                      key={`rr-${r}`}
                      className="font-mono-num text-[9.5px] font-bold leading-none text-amber-200/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.92)]"
                    >
                      {8 - r}
                    </span>
                  ))}
                </div>

                {/* Bottom File Coordinates (A-H) */}
                <div
                  aria-hidden="true"
                  dir="ltr"
                  className="pointer-events-none absolute bottom-[2px] left-[14px] right-[14px] flex h-[12px] items-center justify-around sm:bottom-[3px] sm:left-[16px] sm:right-[16px]"
                >
                  {colIndices.map((c) => (
                    <span
                      key={`fb-${c}`}
                      className="font-mono-num text-[9.5px] font-extrabold leading-none tracking-wide text-amber-200/95 drop-shadow-[0_1px_2px_rgba(0,0,0,0.92)]"
                    >
                      {FILES[c]}
                    </span>
                  ))}
                </div>

                {/* Interactive 8x8 Board Grid (always LTR so A-H runs left->right cleanly) */}
                <div
                  dir="ltr"
                  data-testid="chess-board-grid"
                  className="relative grid aspect-square w-full grid-cols-8 grid-rows-8 border-2 border-[#b98c38]/90 shadow-[inset_0_2px_8px_rgba(0,0,0,0.45)]"
                  style={{
                    transformStyle: 'preserve-3d',
                  }}
                >
                  {rowIndices.map((r) =>
                    colIndices.map((c) => {
                      const isLight = (r + c) % 2 === 0;
                      const piece = board[r]?.[c] ?? null;
                      const pieceSrc = getChessPieceAsset(piece);
                      const isSelected = Boolean(
                        selectedSquare && selectedSquare[0] === r && selectedSquare[1] === c
                      );
                      const isLastMoveFrom = Boolean(
                        lastMove && lastMove.from[0] === r && lastMove.from[1] === c
                      );
                      const isLastMoveTo = Boolean(
                        lastMove && lastMove.to[0] === r && lastMove.to[1] === c
                      );
                      const isLegal = legalTargetSet.has(`${r},${c}`);
                      const isCapture = isLegal && Boolean(piece);
                      const isCheckKing = Boolean(
                        inCheck && piece === `${inCheck}K`
                      );
                      const squareLabel = `${FILES[c]}${8 - r}`;

                      return (
                        <button
                          key={`${r}-${c}`}
                          type="button"
                          onClick={() => handleSquarePress(r, c)}
                          aria-label={squareLabel}
                          data-square={squareLabel}
                          className="relative flex items-center justify-center focus:outline-none"
                          style={{
                            background: isLight
                              ? 'linear-gradient(145deg, #efe2c9 0%, #dec9a5 100%)'
                              : 'linear-gradient(145deg, #744729 0%, #523018 100%)',
                            boxShadow: 'inset 0 0 0 0.5px rgba(45,20,6,0.22)',
                            transformStyle: 'preserve-3d',
                          }}
                        >
                          {/* Last-move or selected golden glowing tile overlay (high contrast on both light & dark squares) */}
                          {(isSelected || isLastMoveTo || isLastMoveFrom) && (
                            <span
                              aria-hidden="true"
                              data-last-move={isLastMoveTo ? 'to' : isLastMoveFrom ? 'from' : undefined}
                              className="pointer-events-none absolute inset-0"
                              style={{
                                background: isSelected
                                  ? 'linear-gradient(145deg, rgba(253, 224, 71, 0.56) 0%, rgba(245, 158, 11, 0.42) 100%)'
                                  : isLastMoveTo
                                    ? 'linear-gradient(145deg, rgba(251, 191, 36, 0.52) 0%, rgba(217, 119, 6, 0.36) 100%)'
                                    : 'linear-gradient(145deg, rgba(251, 191, 36, 0.38) 0%, rgba(180, 83, 9, 0.28) 100%)',
                                boxShadow: isSelected
                                  ? 'inset 0 0 0 2.5px rgba(254, 240, 138, 0.98)'
                                  : isLastMoveTo
                                    ? 'inset 0 0 0 2.5px rgba(251, 191, 36, 0.96)'
                                    : 'inset 0 0 0 2px rgba(245, 158, 11, 0.85)',
                              }}
                            >
                              <img
                                src={CHESS_BOARD_ASSETS.highlightTileGold}
                                alt=""
                                className={`h-full w-full object-fill ${
                                  isSelected ? 'opacity-95' : isLastMoveTo ? 'opacity-85' : 'opacity-65'
                                }`}
                                draggable={false}
                              />
                            </span>
                          )}

                          {/* Luminous gold ring around last move / selected piece base */}
                          {(isSelected || isLastMoveTo) && (
                            <span
                              aria-hidden="true"
                              className={`pointer-events-none absolute inset-[5%] rounded-full border-2 ${
                                isSelected
                                  ? 'border-amber-100 shadow-[0_0_16px_rgba(253,224,71,0.95)]'
                                  : 'border-amber-200 shadow-[0_0_14px_rgba(251,191,36,0.9)]'
                              }`}
                            />
                          )}

                          {/* In-check warning crimson halo */}
                          {isCheckKing && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 animate-pulse rounded-sm bg-[radial-gradient(circle,rgba(244,63,94,0.85)_0%,rgba(225,29,72,0.25)_70%,transparent_100%)]"
                            />
                          )}

                          {/* Legal move indicator dot (empty square) */}
                          {isLegal && !isCapture && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none relative z-10 h-[30%] w-[30%] rounded-full border border-amber-100/90 bg-amber-400/85 shadow-[0_0_10px_rgba(251,191,36,0.9)]"
                            />
                          )}

                          {/* Legal capture ring */}
                          {isCapture && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-[6%] z-10 rounded-full border-[3px] border-rose-400 shadow-[0_0_12px_rgba(244,63,94,0.85)]"
                            />
                          )}

                          {/* Grounded 3D Staunton Piece (counter-tilted upright!) */}
                          {pieceSrc && (
                            <span
                              className="pointer-events-none absolute inset-0 z-20 flex items-end justify-center"
                              style={{
                                transformStyle: 'preserve-3d',
                                transformOrigin: 'center 84%',
                                backfaceVisibility: 'hidden',
                                transform: is3DTilt
                                  ? `rotateX(-18deg) translateY(${isSelected ? '-18%' : '-3%'}) scale(${isSelected ? 1.15 : 1.04})`
                                  : `translateY(${isSelected ? '-9%' : '-1%'}) scale(${isSelected ? 1.1 : 1.0})`,
                                transition: 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
                                willChange: 'transform',
                              }}
                            >
                              {/* Soft grounded contact shadow */}
                              <span
                                aria-hidden="true"
                                className="absolute bottom-[5%] h-[18%] w-[64%] rounded-full bg-black/50"
                                style={{
                                  background:
                                    'radial-gradient(ellipse at center, rgba(0,0,0,0.58) 0%, rgba(0,0,0,0.22) 55%, transparent 78%)',
                                }}
                              />
                              <img
                                src={pieceSrc}
                                alt={piece ?? ''}
                                decoding="async"
                                className="relative h-[132%] w-[104%] max-w-none object-contain object-bottom drop-shadow-[0_3px_4px_rgba(0,0,0,0.5)]"
                                draggable={false}
                              />
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Front 3D Stepped Walnut & Gold Plinth Edge (only in 3D tilt mode) */}
                {is3DTilt && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-[-2px] -bottom-[14px] h-[16px] rounded-b-[9px]"
                    style={{
                      background:
                        'linear-gradient(180deg, #4b2b15 0%, #2d170b 48%, #d4a84f 52%, #6d461d 70%, #1c0d06 100%)',
                      boxShadow:
                        '0 12px 24px rgba(0,0,0,0.85), inset 0 1px 0 rgba(255,220,145,0.45)',
                    }}
                  >
                    {/* Tiny gold corner foot trim */}
                    <span className="absolute bottom-0 left-3 h-[3px] w-7 rounded-t bg-amber-300/80" />
                    <span className="absolute bottom-0 right-3 h-[3px] w-7 rounded-t bg-amber-300/80" />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Unified Anchored Captured Pieces Tray Bar (never floating awkwardly) */}
          {(myCaptured.length > 0 || oppCaptured.length > 0) && (
            <div
              data-testid="chess-captured-tray"
              className="mt-5 flex w-full max-w-[392px] items-center justify-between gap-2 rounded-2xl border border-amber-300/40 bg-gradient-to-b from-[#2b1350]/90 to-[#14072b]/92 px-3 py-1.5 shadow-[0_8px_20px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(253,224,71,0.18)] backdrop-blur-md"
            >
              {/* My captures (pieces I took) */}
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <span className="shrink-0 rounded-md bg-amber-400/15 px-1.5 py-0.5 text-[9.5px] font-extrabold text-amber-200">
                  أَسْرَك{myCaptured.length > 0 ? ` ${myCaptured.length}` : ''}
                </span>
                {myCaptured.length > 0 ? (
                  <div className="flex items-center -space-x-1.5 space-x-reverse overflow-hidden">
                    {myCaptured.slice(-8).map((pc, idx) => {
                      const src = getChessPieceAsset(pc);
                      return src ? (
                        <img
                          key={`mc-${idx}-${pc}`}
                          src={src}
                          alt=""
                          className="h-5 w-5 shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]"
                          draggable={false}
                        />
                      ) : null;
                    })}
                  </div>
                ) : (
                  <span className="text-[10px] text-purple-200/50">—</span>
                )}
              </div>

              <span aria-hidden="true" className="h-4 w-[1px] shrink-0 bg-amber-300/25" />

              {/* Opponent captures (pieces lost) */}
              <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5">
                {oppCaptured.length > 0 ? (
                  <div className="flex items-center -space-x-1.5 space-x-reverse overflow-hidden">
                    {oppCaptured.slice(-8).map((pc, idx) => {
                      const src = getChessPieceAsset(pc);
                      return src ? (
                        <img
                          key={`oc-${idx}-${pc}`}
                          src={src}
                          alt=""
                          className="h-5 w-5 shrink-0 object-contain opacity-85 drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]"
                          draggable={false}
                        />
                      ) : null;
                    })}
                  </div>
                ) : (
                  <span className="text-[10px] text-purple-200/50">—</span>
                )}
                <span className="shrink-0 rounded-md bg-rose-500/15 px-1.5 py-0.5 text-[9.5px] font-extrabold text-rose-200">
                  الخصم{oppCaptured.length > 0 ? ` ${oppCaptured.length}` : ''}
                </span>
              </div>
            </div>
          )}
        </main>

        {/* ===================== BOTTOM PLAYER (LEFT) + HINT & DOCK SECTION ===================== */}
        <footer className="relative z-20 flex flex-col gap-1.5 px-2.5">
          {/* Bottom-Left: YOU Domino-style Avatar Card + Username + Timer */}
          <div dir="ltr" className="flex w-full items-end justify-start">
            <div
              data-testid="chess-seat-bottom-left"
              className="relative flex shrink-0 flex-col items-center"
            >
              <GamePlayerAvatarCard
                uid={mePlayer?.uid ?? currentUser.uid}
                displayName={mePlayer?.displayName ?? currentUser.displayName}
                avatarUrl={mePlayer?.avatarUrl}
                avatarFrameId={
                  mePlayer?.uid === currentUser.uid
                    ? currentUser.equippedAvatarFrame
                    : mePlayer?.avatarFrame
                }
                isSelf
                isTurn={turnColor === myColor && game.status === 'playing'}
                turnProgress={1}
                isSpeaking={meSpeaking}
                size="md"
                nameMaxWidthClass="max-w-[82px]"
                onClick={
                  mePlayer && onSelectPlayer ? () => onSelectPlayer(mePlayer) : undefined
                }
                avatarOverlay={
                  <>
                    {mePlayer?.uid && activeAvatarStickers[mePlayer.uid] && (
                      <img
                        key={`chess-stk-${activeAvatarStickers[mePlayer.uid].id}`}
                        src={activeAvatarStickers[mePlayer.uid].url}
                        alt="ملصق"
                        data-testid="chess-avatar-sticker-overlay"
                        decoding="async"
                        className="anim-seat-sticker pointer-events-none absolute left-1/2 top-1/2 z-30 h-[142%] w-[142%] max-w-none object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.72)]"
                      />
                    )}
                    <PinnedThrowBadge
                      pinned={pinnedThrowsByUid[mePlayer?.uid ?? currentUser.uid] ?? null}
                      size="sm"
                      className="-right-2.5 top-1/2 -translate-y-1/2"
                    />
                  </>
                }
                belowContent={
                  <div className="pointer-events-none -mt-0.5 flex h-[20px] w-[66px] items-center justify-center">
                    <img
                      src={
                        turnColor === myColor && game.status === 'playing'
                          ? CHESS_UI_ASSETS.pillTimerGold
                          : CHESS_UI_ASSETS.pillTimerDark
                      }
                      alt=""
                      className="h-full w-full object-fill drop-shadow-[0_3px_6px_rgba(0,0,0,0.65)]"
                      draggable={false}
                    />
                    <span
                      data-testid="chess-my-timer"
                      className={`relative z-10 font-mono-num text-[10px] font-black tracking-wider ${
                        turnColor === myColor && game.status === 'playing'
                          ? 'text-amber-100'
                          : 'text-slate-200'
                      }`}
                    >
                      {myTimeStr}
                    </span>
                  </div>
                }
              />
            </div>
          </div>

          {/* Instruction Hint Card (matching target mockup) */}
          <div
            className={`relative flex items-center justify-between gap-2 rounded-2xl border border-amber-300/45 bg-gradient-to-b from-[#2f1557]/88 via-[#1e0c3b]/92 to-[#14072b]/95 px-3 shadow-[0_8px_22px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(253,224,71,0.2)] backdrop-blur-md transition-all ${
              hintCollapsed ? 'py-1.5' : 'py-2'
            }`}
          >
            {/* Right (RTL Start): Hint Text + You play as Color */}
            <div className="min-w-0 flex-1 text-right">
              <p className="truncate text-[11px] font-bold text-amber-200 sm:text-[11.5px]">
                {hintText}
              </p>
              {!hintCollapsed && (
                <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-white/95">
                  <Crown className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                  <span>
                    أنت تلعب بـ{' '}
                    <strong className="font-black text-amber-200">
                      {myColor === 'w' ? 'الأبيض' : 'الأسود'}
                    </strong>
                  </span>
                </p>
              )}
            </div>

            {/* Left (RTL End): Collapse chevron */}
            <button
              type="button"
              onClick={() => setHintCollapsed((v) => !v)}
              aria-label={hintCollapsed ? 'إظهار التلميح' : 'طي التلميح'}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-amber-100 hover:bg-white/20"
            >
              {hintCollapsed ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Bottom Action Dock */}
          <div className="relative flex min-h-[54px] items-center justify-between gap-1.5 rounded-2xl border border-amber-300/50 bg-gradient-to-b from-[#2c1252]/95 via-[#1b0a37]/96 to-[#110524]/98 px-2 py-1.5 shadow-[0_10px_28px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(253,224,71,0.22)]">
            {/* Right (RTL Start): Red Forfeit Button with Flag */}
            <button
              type="button"
              disabled={busy}
              data-testid="chess-forfeit-btn"
              onClick={onRequestExitOrForfeit}
              className="relative flex h-[38px] shrink-0 items-center justify-center overflow-hidden rounded-xl border border-amber-300/65 bg-gradient-to-b from-[#9c1d2e] to-[#63101d] px-3 text-[11.5px] font-black text-white shadow-[0_4px_12px_rgba(156,29,46,0.45),inset_0_1px_0_rgba(255,255,255,0.25)] transition-transform active:scale-95 disabled:opacity-50"
            >
              <span className="flex items-center gap-1.5">
                <svg
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5 fill-current"
                  aria-hidden="true"
                >
                  <path d="M5 3a1 1 0 0 1 1 1v1h11.5a1 1 0 0 1 .8 1.6L16 9.5l2.3 2.9a1 1 0 0 1-.8 1.6H6v6a1 1 0 1 1-2 0V4a1 1 0 0 1 1-1Z" />
                </svg>
                <span>انسحاب</span>
              </span>
            </button>

            {/* Center: Mic / Sound / Chat / Gift round buttons */}
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  gameSoundFx.unlock();
                  onToggleMic?.();
                }}
                aria-label={isMyMicOn ? 'كتم المايك' : 'فتح المايك'}
                data-testid="chess-dock-mic-btn"
                className={`flex h-9 w-9 items-center justify-center rounded-full border transition-transform active:scale-90 ${
                  isMyMicOn
                    ? 'border-emerald-300 bg-emerald-500/30 text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.55)]'
                    : 'border-white/20 bg-white/10 text-slate-200'
                }`}
              >
                {isMyMicOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  gameSoundFx.unlock();
                  onToggleSfx();
                }}
                aria-label={sfxMuted ? 'تشغيل المؤثرات' : 'كتم المؤثرات'}
                className={`flex h-9 w-9 items-center justify-center rounded-full border transition-transform active:scale-90 ${
                  sfxMuted
                    ? 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                    : 'border-white/20 bg-white/10 text-amber-100'
                }`}
              >
                {sfxMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>

              <div className="relative">
                {latestChatPreview && (
                  <div
                    key={latestChatPreview.id}
                    data-testid="chess-latest-chat-pill"
                    dir="rtl"
                    className="anim-chat-pill-in pointer-events-none absolute bottom-11 left-1/2 z-40 flex max-w-[180px] -translate-x-1/2 items-center gap-1.5 rounded-xl border border-amber-300/55 bg-[#1b0b36]/96 px-2.5 py-1 text-[10.5px] font-bold text-amber-50 shadow-[0_6px_18px_rgba(0,0,0,0.75)]"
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
                  onClick={onOpenChat}
                  aria-label="الدردشة"
                  data-testid="chess-dock-chat-btn"
                  className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-amber-100 transition-transform active:scale-90"
                >
                  <MessageCircle className="h-4 w-4" />
                  {matchChatMessages.length > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-400 ring-1 ring-[#1b0a37]"
                    />
                  )}
                </button>
              </div>

              {onSendThrow && opponentPlayer && (
                <div className="relative">
                  {throwPickerOpen && (
                    <div
                      dir="rtl"
                      data-testid="chess-throw-popover"
                      className="absolute bottom-12 left-1/2 z-40 w-[268px] -translate-x-1/2 rounded-2xl border border-amber-300/50 bg-[#180830]/96 p-2 shadow-[0_14px_34px_rgba(0,0,0,0.8)] backdrop-blur-md"
                    >
                      <ThrowableActionBar
                        title={`إرسال حركة إلى ${opponentPlayer.displayName}`}
                        compact
                        onSelectAction={(actionId) => {
                          onSendThrow({
                            actionId,
                            targetUid: opponentPlayer.uid,
                            targetName: opponentPlayer.displayName,
                          });
                          setThrowPickerOpen(false);
                        }}
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setThrowPickerOpen((v) => !v)}
                    aria-label="إرسال حركة للخصم"
                    data-testid="chess-dock-throw-btn"
                    className={`flex h-9 w-9 items-center justify-center rounded-full border transition-transform active:scale-90 ${
                      throwPickerOpen
                        ? 'border-amber-300 bg-amber-400/25 text-amber-100'
                        : 'border-white/20 bg-white/10 text-amber-200'
                    }`}
                  >
                    <Smile className="h-4 w-4" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => onOpenGifts?.()}
                disabled={!onOpenGifts}
                aria-label="الهدايا"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-amber-200 transition-transform active:scale-90 disabled:opacity-45"
              >
                <Gift className="h-4 w-4" />
              </button>
            </div>

            {/* Left (RTL End): Voice Waveform + Live Player Avatars Pill */}
            <div className="flex h-[36px] shrink-0 items-center gap-1.5 rounded-full border border-amber-300/35 bg-[#120624]/80 px-2">
              <div className="flex -space-x-2 space-x-reverse">
                {dockAvatars.map((p) => (
                  <CircularPlayerAvatar
                    key={p.uid}
                    src={p.avatarUrl}
                    name={p.displayName}
                    isSpeaking={speakerSet.has(p.uid)}
                    sizeClass="h-6 w-6"
                    showBadges={false}
                    avatarFrameId={
                      p.uid === currentUser.uid
                        ? currentUser.equippedAvatarFrame
                        : p.avatarFrame
                    }
                  />
                ))}
              </div>
              <span
                aria-hidden="true"
                className={`inline-flex h-4 items-center gap-[2px] ${
                  agoraHasActiveSpeaker ? 'text-emerald-300' : 'text-amber-300/80'
                }`}
              >
                <span className="h-1.5 w-[2px] rounded-full bg-current" />
                <span className="h-3.5 w-[2px] rounded-full bg-current" />
                <span className="h-2.5 w-[2px] rounded-full bg-current" />
                <span className="h-1.5 w-[2px] rounded-full bg-current" />
              </span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
