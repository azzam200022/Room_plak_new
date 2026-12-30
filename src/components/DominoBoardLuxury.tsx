import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Crown,
  Flag,
  LogOut,
  MessageCircle,
  Mic,
  MicOff,
  Settings,
  Smile,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { DominoMatchMode, GameChatMessage, RoomGamePlayer } from '../types';
import { findCosmeticItem } from '../data/cosmeticsRegistry';
import { Avatar } from './Avatar';

export type PipValue = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface DominoTileData {
  id: string;
  left: PipValue;
  right: PipValue;
  playable?: boolean;
  selected?: boolean;
}

export interface DominoChainTileData {
  id: string;
  leftVal: PipValue;
  rightVal: PipValue;
  isDouble?: boolean;
  isNewest?: boolean;
}

export interface DominoPlayerCardData {
  player: RoomGamePlayer;
  level: number;
  coinsText: string;
  tilesLeft: number;
  playedPoints: number;
  isSelf: boolean;
  isTurn: boolean;
  isAuto?: boolean;
  isForfeited: boolean;
  justPassed?: boolean;
}

export interface DominoRoundSummaryPlayerData {
  uid: string;
  displayName: string;
  avatarUrl: string;
  avatarFrame?: string;
  remainingTiles: Array<{ id: string; a: number; b: number }>;
  pipTotal: number;
  totalScore: number;
  isWinner: boolean;
}

export interface DominoRoundSummaryData {
  roundNumber: number;
  winnerUid: string;
  winnerName: string;
  pointsAwarded: number;
  reason: 'domino' | 'blocked';
  targetScore: number;
  endsAt?: number;
  players: DominoRoundSummaryPlayerData[];
}

export interface DominoBoardLuxuryProps {
  roomTitle?: string;
  modeLabel?: string;
  matchMode?: DominoMatchMode;
  roundNumber?: number;
  targetScore?: number;
  scoreText?: string;
  isMyTurn?: boolean;
  turnProgress?: number; // 1 = full 30s remaining, 0 = expired
  hand: DominoTileData[];
  newlyDrawnTileId?: string | null;
  chain?: DominoChainTileData[];
  openEnds?: { left?: PipValue | null; right?: PipValue | null };
  boneyardCount?: number;
  isAutoPassing?: boolean;
  busy?: boolean;
  amInGame?: boolean;
  isViewerForfeited?: boolean;
  isExitForfeit?: boolean;
  wsReady?: boolean;
  errorMsg?: string;
  rejectedTileId?: string | null;
  selectedTile?: DominoTileData | null;
  selectedSides?: Array<'left' | 'right'>;
  players?: DominoPlayerCardData[];
  activePopover?: 'none' | 'ranks' | 'players' | 'settings';
  spectatorCount?: number;
  sfxMuted?: boolean;
  isAutoPlay?: boolean;
  reactionsOpen?: boolean;
  chatOpen?: boolean;
  unreadChatCount?: number;
  latestChatPreview?: GameChatMessage | null;
  hasChatHandler?: boolean;
  micActive?: boolean;
  micEnabled?: boolean;
  onPlayTile?: (tileId: string) => void;
  onDropSide?: (side: 'left' | 'right') => void;
  onExit?: () => void;
  onTogglePopover?: (tab: 'ranks' | 'players' | 'settings') => void;
  onClosePopover?: () => void;
  onPlayerClick?: (player: RoomGamePlayer, isSelf: boolean) => void;
  onToggleSfx?: () => void;
  onToggleAuto?: () => void;
  onResumeManual?: () => void;
  onForfeit?: () => void;
  onToggleReactions?: () => void;
  onPickReaction?: (emoji: string) => void;
  onToggleChat?: () => void;
  onToggleMic?: () => void;
  roundSummary?: DominoRoundSummaryData | null;
  onNextRound?: () => void;
}

const PIP_POSITIONS: Record<PipValue, Array<[number, number]>> = {
  0: [],
  1: [[50, 50]],
  2: [
    [27, 27],
    [73, 73],
  ],
  3: [
    [24, 24],
    [50, 50],
    [76, 76],
  ],
  4: [
    [27, 27],
    [73, 27],
    [27, 73],
    [73, 73],
  ],
  5: [
    [27, 27],
    [73, 27],
    [50, 50],
    [27, 73],
    [73, 73],
  ],
  6: [
    [28, 22],
    [72, 22],
    [28, 50],
    [72, 50],
    [28, 78],
    [72, 78],
  ],
};

function clampPip(val: number | undefined | null): PipValue {
  if (typeof val !== 'number' || Number.isNaN(val)) return 0;
  return Math.max(0, Math.min(6, Math.round(val))) as PipValue;
}

function PipFace({
  value,
  variant = 'board',
}: {
  value: PipValue;
  variant?: 'board' | 'hand' | 'mini';
}) {
  const sizeClass =
    variant === 'mini'
      ? 'h-[6px] w-[6px]'
      : variant === 'hand'
        ? 'h-[9.5px] w-[9.5px] sm:h-[11px] sm:w-[11px]'
        : 'h-[8px] w-[8px]';
  return (
    <div className="relative h-full w-full">
      {PIP_POSITIONS[value].map(([x, y], idx) => (
        <span
          key={idx}
          style={{ left: `${x}%`, top: `${y}%` }}
          className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_35%_32%,#3b3f4d_0%,#11131a_52%,#000000_100%)] shadow-[inset_0_1.5px_2px_rgba(0,0,0,0.98),0_0.75px_0.75px_rgba(255,255,255,0.95)] ${sizeClass}`}
        />
      ))}
    </div>
  );
}

function BoardChainTile({
  firstPip,
  secondPip,
  orientation,
  highlightNew = false,
  width,
  height,
}: {
  firstPip: PipValue;
  secondPip: PipValue;
  orientation: 'horizontal' | 'vertical';
  highlightNew?: boolean;
  width: number;
  height: number;
}) {
  const isHoriz = orientation === 'horizontal';
  return (
    <div
      style={{ width: `${width}px`, height: `${height}px` }}
      aria-label={`قطعة على الطاولة ${firstPip} و ${secondPip}`}
      className={[
        'relative flex shrink-0 items-center justify-between overflow-hidden rounded-[10px] border border-[#fffdf5]',
        isHoriz ? 'flex-row' : 'flex-col',
        'bg-[linear-gradient(158deg,#ffffff_0%,#fbf5e7_44%,#efe3ca_80%,#e0cea9_100%)]',
        'shadow-[0_3px_0_#b79d70,0_5px_0_#7d6338,0_10px_18px_rgba(5,1,16,0.72),inset_0_1.5px_1px_rgba(255,255,255,0.98),inset_0_-2px_4px_rgba(128,96,42,0.3)]',
        highlightNew
          ? 'ring-2 ring-[#ffe394] shadow-[0_3px_0_#b79d70,0_5px_0_#7d6338,0_0_24px_rgba(243,201,91,0.88)]'
          : '',
      ].join(' ')}
    >
      <div className={isHoriz ? 'relative h-full w-1/2 p-[4px]' : 'relative h-1/2 w-full p-[4px]'}>
        <PipFace value={firstPip} variant="board" />
      </div>
      <div
        className={
          isHoriz
            ? 'relative flex h-full items-center justify-center'
            : 'relative flex w-full items-center justify-center'
        }
      >
        <div
          className={
            isHoriz
              ? 'h-[80%] w-[2.5px] rounded-full bg-gradient-to-b from-[#9c7015] via-[#ffe89e] to-[#8a5f0f]'
              : 'h-[2.5px] w-[80%] rounded-full bg-gradient-to-r from-[#9c7015] via-[#ffe89e] to-[#8a5f0f]'
          }
        />
        <span className="absolute h-2 w-2 rounded-full border border-[#6e4a08] bg-[radial-gradient(circle_at_32%_30%,#fff9d2_0%,#f4ca54_48%,#a97614_88%)] shadow-[0_1px_2px_rgba(0,0,0,0.6)]" />
      </div>
      <div className={isHoriz ? 'relative h-full w-1/2 p-[4px]' : 'relative h-1/2 w-full p-[4px]'}>
        <PipFace value={secondPip} variant="board" />
      </div>
    </div>
  );
}

function HandIvoryTile({
  tile,
  onClick,
  disabled = false,
  rejected = false,
  newlyDrawn = false,
}: {
  tile: DominoTileData;
  onClick?: () => void;
  disabled?: boolean;
  rejected?: boolean;
  newlyDrawn?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      data-testid={`domino-hand-tile-${tile.id}`}
      data-playable={tile.playable ? 'true' : 'false'}
      aria-label={`قطعة دومينو ${tile.left} و ${tile.right}`}
      className={[
        'group relative flex h-[86px] w-[46px] shrink-0 flex-col justify-between overflow-hidden rounded-[13px] border border-[#fffdf5] sm:h-[98px] sm:w-[52px]',
        'bg-[linear-gradient(158deg,#ffffff_0%,#fbf5e7_44%,#efe3ca_80%,#dfccaa_100%)]',
        'shadow-[0_3.5px_0_#b79d70,0_6px_0_#7f653b,0_12px_20px_rgba(6,2,18,0.72),inset_0_1.5px_1px_rgba(255,255,255,0.98),inset_0_-3px_5px_rgba(128,96,42,0.34)]',
        'transition-all duration-200 active:scale-95',
        newlyDrawn ? 'animate-bounce ring-2 ring-emerald-300 shadow-[0_0_24px_rgba(52,211,153,0.85)]' : '',
        rejected
          ? 'animate-domino-shake ring-2 ring-rose-500 shadow-[0_3.5px_0_#b79d70,0_6px_0_#7f653b,0_0_22px_rgba(244,63,94,0.8)]'
          : tile.selected
            ? '-translate-y-3 scale-[1.07] ring-2 ring-[#ffe394] shadow-[0_3.5px_0_#b79d70,0_6px_0_#7f653b,0_0_26px_rgba(243,201,91,0.92),0_16px_24px_rgba(0,0,0,0.6)]'
            : tile.playable
              ? 'ring-2 ring-[#f3c95b] shadow-[0_3.5px_0_#b79d70,0_6px_0_#7f653b,0_0_18px_rgba(243,201,91,0.62)] hover:-translate-y-1.5 cursor-pointer'
              : 'opacity-70 saturate-75',
      ].join(' ')}
    >
      <div className="relative h-1/2 w-full p-[4px]">
        <PipFace value={tile.left} variant="hand" />
      </div>
      <div className="relative flex w-full items-center justify-center">
        <div className="h-[2.5px] w-[82%] rounded-full bg-gradient-to-r from-[#9c7015] via-[#ffe89e] to-[#8a5f0f]" />
        <span className="absolute h-2.5 w-2.5 rounded-full border border-[#6e4a08] bg-[radial-gradient(circle_at_32%_30%,#fff9d2_0%,#f4ca54_48%,#a97614_88%)] shadow-[0_1.5px_2.5px_rgba(24,14,2,0.6)]" />
      </div>
      <div className="relative h-1/2 w-full p-[4px]">
        <PipFace value={tile.right} variant="hand" />
      </div>
    </button>
  );
}

function SmallCrown() {
  return (
    <svg viewBox="0 0 36 22" className="h-3 w-5" aria-hidden="true">
      <path
        d="M3 19 L6 7 L13 12 L18 3 L23 12 L30 7 L33 19 Z"
        fill="#f59e0b"
        stroke="#fef3c7"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <rect x="4" y="18" width="28" height="3" rx="1.2" fill="#d97706" />
    </svg>
  );
}

export interface PlacedSerpentineTile {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  orientation: 'horizontal' | 'vertical';
  firstPip: PipValue;
  secondPip: PipValue;
  highlightNew: boolean;
}

export interface DropSlotLayout {
  side: 'left' | 'right';
  x: number;
  y: number;
  w: number;
  h: number;
  value: PipValue;
}

export interface SerpentineLayoutResult {
  tiles: PlacedSerpentineTile[];
  dropSlots: DropSlotLayout[];
  connectors: string[];
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
}

/**
 * Vertical-first serpentine U-turn geometry calculator for placed Domino chains.
 * Starts flowing vertically (Top -> Bottom) then U-turns into alternating columns
 * so the chain looks natural on portrait screens and never overlaps tiles or slots.
 */
export function computeSerpentineDominoLayout(
  chain: DominoChainTileData[],
  openEnds: { left?: PipValue | null; right?: PipValue | null },
  _stageWidth: number,
  stageHeight?: number
): SerpentineLayoutResult {
  const V_W = 40;
  const V_H = 74;
  const H_W = 74;
  const H_H = 40;
  const GAP = 6;
  const SLOT_W = 44;
  const SLOT_H = 42;
  const COL_STEP = 96; // max tile width 74 -> guaranteed >=22px clearance between adjacent columns

  // Column height before wrapping into a vertical U-turn
  const colBudget = Math.max(250, Math.min(520, Math.round((stageHeight ?? 360) - 36)));
  const minYBound = 0;
  const maxYBound = colBudget;

  const tiles: PlacedSerpentineTile[] = [];
  const dropSlots: DropSlotLayout[] = [];
  const connectors: string[] = [];

  if (chain.length === 0) {
    return { tiles, dropSlots, connectors, width: 1, height: 1, offsetX: 0, offsetY: 0 };
  }

  let dir: 1 | -1 = 1; // +1 = Top->Bottom, -1 = Bottom->Top
  let colCenterX = 0;
  let cursorY = 0;

  // First open end (left/start) sits cleanly ABOVE the very first vertical tile
  if (openEnds.left !== null && openEnds.left !== undefined) {
    dropSlots.push({
      side: 'left',
      x: colCenterX - SLOT_W / 2,
      y: -SLOT_H - 8,
      w: SLOT_W,
      h: SLOT_H,
      value: clampPip(openEnds.left),
    });
  }

  let prevAnchorX = colCenterX;
  let prevAnchorY = 0;

  for (let idx = 0; idx < chain.length; idx++) {
    const placed = chain[idx];
    const isDouble = placed.isDouble ?? placed.leftVal === placed.rightVal;
    const isNewest = placed.isNewest ?? idx === chain.length - 1;
    const lv = clampPip(placed.leftVal);
    const rv = clampPip(placed.rightVal);

    if (idx === 0) {
      // Starting piece is vertical (unless double, which sits crosswise horizontally)
      const w = isDouble ? H_W : V_W;
      const h = isDouble ? H_H : V_H;
      const x = colCenterX - w / 2;
      const y = 0;
      tiles.push({
        id: placed.id,
        x,
        y,
        w,
        h,
        orientation: isDouble ? 'horizontal' : 'vertical',
        firstPip: lv,
        secondPip: rv,
        highlightNew: isNewest,
      });
      cursorY = y + h + GAP;
      prevAnchorX = colCenterX;
      prevAnchorY = y + h;
      continue;
    }

    const tileW = isDouble ? H_W : V_W;
    const tileH = isDouble ? H_H : V_H;
    const wouldOverflowBottom = dir === 1 && cursorY + tileH > maxYBound;
    const wouldOverflowTop = dir === -1 && cursorY - tileH < minYBound;

    if (wouldOverflowBottom || wouldOverflowTop) {
      // Horizontal U-turn corner bridge placed strictly beyond prevAnchorY (zero Y overlap with either column)
      const cornerW = H_W;
      const cornerH = H_H;
      const cornerCenterX = colCenterX + COL_STEP / 2;
      const cornerX = cornerCenterX - cornerW / 2;
      const cornerY = dir === 1 ? prevAnchorY + GAP : prevAnchorY - GAP - cornerH;
      const cornerCenterY = cornerY + cornerH / 2;
      const nextColCenterX = colCenterX + COL_STEP;

      tiles.push({
        id: placed.id,
        x: cornerX,
        y: cornerY,
        w: cornerW,
        h: cornerH,
        orientation: 'horizontal',
        firstPip: lv,
        secondPip: rv,
        highlightNew: isNewest,
      });

      const nextColEntryY = dir === 1 ? cornerY - GAP : cornerY + cornerH + GAP;
      connectors.push(
        `M ${prevAnchorX} ${prevAnchorY} Q ${prevAnchorX} ${cornerCenterY}, ${cornerCenterX} ${cornerCenterY} Q ${nextColCenterX} ${cornerCenterY}, ${nextColCenterX} ${nextColEntryY}`
      );

      colCenterX = nextColCenterX;
      dir = dir === 1 ? -1 : 1;
      if (dir === -1) {
        cursorY = cornerY - GAP;
        prevAnchorY = cornerY;
      } else {
        cursorY = cornerY + cornerH + GAP;
        prevAnchorY = cornerY + cornerH;
      }
      prevAnchorX = colCenterX;
      continue;
    }

    const x = colCenterX - tileW / 2;
    const y = dir === 1 ? cursorY : cursorY - tileH;
    const orientation: 'horizontal' | 'vertical' = isDouble ? 'horizontal' : 'vertical';
    // Flip vertical tile halves on Bottom->Top columns so connecting pips visually touch
    const firstPip = orientation === 'vertical' && dir === -1 ? rv : lv;
    const secondPip = orientation === 'vertical' && dir === -1 ? lv : rv;

    tiles.push({
      id: placed.id,
      x,
      y,
      w: tileW,
      h: tileH,
      orientation,
      firstPip,
      secondPip,
      highlightNew: isNewest,
    });

    if (dir === 1) {
      cursorY = y + tileH + GAP;
      prevAnchorY = y + tileH;
    } else {
      cursorY = y - GAP;
      prevAnchorY = y;
    }
    prevAnchorX = colCenterX;
  }

  // Second open end (right/tail) sits straight past the active vertical end of the chain
  if (openEnds.right !== null && openEnds.right !== undefined) {
    const slotY = dir === 1 ? prevAnchorY + 8 : prevAnchorY - SLOT_H - 8;
    dropSlots.push({
      side: 'right',
      x: colCenterX - SLOT_W / 2,
      y: slotY,
      w: SLOT_W,
      h: SLOT_H,
      value: clampPip(openEnds.right),
    });
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const t of tiles) {
    minX = Math.min(minX, t.x);
    minY = Math.min(minY, t.y);
    maxX = Math.max(maxX, t.x + t.w);
    maxY = Math.max(maxY, t.y + t.h);
  }
  for (const s of dropSlots) {
    minX = Math.min(minX, s.x);
    minY = Math.min(minY, s.y);
    maxX = Math.max(maxX, s.x + s.w);
    maxY = Math.max(maxY, s.y + s.h);
  }

  const pad = 8;
  return {
    tiles,
    dropSlots,
    connectors,
    width: Math.max(1, maxX - minX + pad * 2),
    height: Math.max(1, maxY - minY + pad * 2),
    offsetX: -minX + pad,
    offsetY: -minY + pad,
  };
}

/**
 * Pure avatar seat: shows ONLY the player's photo + frame,
 * with a soft translucent green circular 30s countdown overlay during their turn
 * and a gray bot icon overlay (no text!) when in auto-play mode.
 */
function DominoAvatarSeat({
  item,
  turnProgress,
  size = 'md',
  onClick,
}: {
  item: DominoPlayerCardData;
  turnProgress: number;
  size?: 'sm' | 'md';
  onClick?: () => void;
}) {
  const { player, isSelf, isTurn, isAuto, isForfeited, justPassed } = item;
  const customFrame = findCosmeticItem(player.avatarFrame);
  const hasCustomFrame = Boolean(customFrame && customFrame.category === 'avatar_frame');
  const clampedProgress = Math.max(0, Math.min(1, turnProgress));
  const deg = Math.round(clampedProgress * 360);
  const showGreenTimer = isTurn && !isAuto && !isForfeited;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
      data-testid={isSelf ? `game-player-self-${player.uid}` : `game-player-avatar-${player.uid}`}
      aria-label={`ملف اللاعب ${player.displayName}`}
      className={`group relative flex shrink-0 items-center justify-center rounded-full transition-transform active:scale-95 ${
        isForfeited ? 'opacity-50 grayscale' : ''
      }`}
    >
      {/* Avatar + Frame */}
      <div className={`relative flex items-center justify-center rounded-full ${isAuto ? 'grayscale brightness-90' : ''}`}>
        {hasCustomFrame ? (
          <Avatar
            src={player.avatarUrl}
            name={player.displayName}
            size={size === 'sm' ? 'sm' : 'md'}
            avatarFrameId={player.avatarFrame}
          />
        ) : (
          <div
            className={`rounded-full p-[2.5px] shadow-[0_6px_16px_rgba(0,0,0,0.65)] ${
              showGreenTimer
                ? 'bg-gradient-to-b from-emerald-300/90 via-emerald-500/80 to-emerald-700/85'
                : 'bg-gradient-to-b from-[#fce694]/90 via-[#d8a73a]/85 to-[#8e6312]/90'
            }`}
          >
            <div className="rounded-full bg-[#1a0a38] p-[1.5px]">
              <Avatar
                src={player.avatarUrl}
                name={player.displayName}
                size={size === 'sm' ? 'sm' : 'md'}
              />
            </div>
          </div>
        )}

        {/* Soft translucent green radial overlay that gradually disappears clockwise over 30s */}
        {showGreenTimer && (
          <div
            aria-hidden="true"
            data-testid="domino-avatar-green-timer"
            style={{
              background: `conic-gradient(rgba(52, 211, 153, 0.36) ${deg}deg, transparent ${deg}deg)`,
            }}
            className="pointer-events-none absolute inset-[2px] z-20 rounded-full ring-2 ring-emerald-300/70 transition-[background] duration-100 ease-linear"
          />
        )}

        {/* Auto-play state: gray bot icon only (NO text) */}
        {isAuto && !isForfeited && (
          <span
            aria-label="لعب تلقائي"
            data-testid={`domino-auto-bot-badge-${player.uid}`}
            className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center rounded-full bg-slate-900/45"
          >
            <Bot className="h-5 w-5 text-slate-300 drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]" aria-hidden="true" />
          </span>
        )}
      </div>

      {/* Brief "مرر" indicator when player auto-passes */}
      {justPassed && (
        <span
          data-testid="domino-pass-badge"
          className="pointer-events-none absolute -bottom-2.5 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#ffe28a]/80 bg-[#2d125a]/95 px-2 py-0.5 text-[10px] font-black text-[#ffe394] shadow-lg"
        >
          مرر
        </span>
      )}
    </button>
  );
}

export const DominoBoardLuxury: React.FC<DominoBoardLuxuryProps> = ({
  roomTitle = 'لعبة الدومنة',
  matchMode = 'points',
  roundNumber = 1,
  targetScore = 101,
  scoreText = '0 — 0',
  isMyTurn = true,
  turnProgress = 1,
  hand,
  newlyDrawnTileId = null,
  chain = [],
  openEnds = { left: null, right: null },
  boneyardCount = 0,
  isAutoPassing = false,
  busy = false,
  amInGame = true,
  isViewerForfeited = false,
  isExitForfeit = false,
  wsReady = true,
  errorMsg = '',
  rejectedTileId = null,
  selectedTile = null,
  selectedSides = [],
  players = [],
  activePopover = 'none',
  spectatorCount = 0,
  sfxMuted = false,
  isAutoPlay = false,
  reactionsOpen = false,
  chatOpen = false,
  unreadChatCount = 0,
  latestChatPreview = null,
  hasChatHandler = false,
  micActive = false,
  micEnabled = false,
  onPlayTile,
  onDropSide,
  onExit,
  onTogglePopover,
  onClosePopover,
  onPlayerClick,
  onToggleSfx,
  onToggleAuto,
  onResumeManual,
  onForfeit,
  onToggleReactions,
  onPickReaction,
  onToggleChat,
  onToggleMic,
  roundSummary = null,
  onNextRound,
}) => {
  const [summarySecLeft, setSummarySecLeft] = useState<number>(8);
  useEffect(() => {
    if (!roundSummary?.endsAt) {
      setSummarySecLeft(8);
      return;
    }
    const update = () => {
      setSummarySecLeft(Math.max(0, Math.ceil((roundSummary.endsAt! - Date.now()) / 1000)));
    };
    update();
    const id = window.setInterval(update, 300);
    return () => window.clearInterval(id);
  }, [roundSummary?.roundNumber, roundSummary?.endsAt]);

  const hasLeftEnd = openEnds.left !== null && openEnds.left !== undefined;
  const hasRightEnd = openEnds.right !== null && openEnds.right !== undefined;
  const isBoardEmpty = chain.length === 0;
  const canHighlightLeft = Boolean(selectedTile && selectedSides.includes('left'));
  const canHighlightRight = Boolean(selectedTile && selectedSides.includes('right'));

  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 360,
    height: 300,
  });

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        setStageSize((prev) =>
          Math.abs(prev.width - rect.width) < 2 && Math.abs(prev.height - rect.height) < 2
            ? prev
            : { width: rect.width, height: rect.height }
        );
      }
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const layout = useMemo(
    () => computeSerpentineDominoLayout(chain, openEnds, stageSize.width, stageSize.height),
    [chain, openEnds, stageSize.width, stageSize.height]
  );

  const fitScale = useMemo(() => {
    if (chain.length === 0) return 1;
    const scaleX = (stageSize.width - 12) / layout.width;
    const scaleY = (stageSize.height - 12) / layout.height;
    return Math.max(0.45, Math.min(1.26, Math.min(scaleX, scaleY)));
  }, [chain.length, layout.width, layout.height, stageSize.width, stageSize.height]);

  // Larger flipped (face-down) Domino tile racks in front of each opponent (no pips visible)
  const renderFaceDownRack = (
    count: number,
    orientation: 'horizontal' | 'vertical'
  ) => {
    const safeCount = Math.max(0, Math.floor(count));
    if (safeCount === 0) return null;
    const maxVisible = orientation === 'vertical' ? 7 : 9;
    const visibleCount = Math.min(safeCount, maxVisible);
    const overflow = safeCount - visibleCount;

    if (orientation === 'vertical') {
      return (
        <div
          aria-label={`${safeCount} قطع دومينو مقلوبة`}
          className="flex flex-col items-center gap-[3.5px]"
        >
          {Array.from({ length: visibleCount }, (_, i) => (
            <span
              key={i}
              aria-hidden="true"
              className="relative flex h-[17px] w-[32px] items-center justify-center rounded-[5px] border border-[#f0c857]/85 bg-[linear-gradient(160deg,#472185_0%,#281054_55%,#15072f_100%)] shadow-[0_2px_0_#0b031a,0_3px_7px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,232,163,0.34)] sm:h-[20px] sm:w-[38px]"
            >
              <span className="h-[72%] w-[1.2px] bg-[#f5c542]/65" />
              <span className="absolute h-[4px] w-[4px] rotate-45 bg-[#ffe394]/90" />
            </span>
          ))}
          {overflow > 0 && (
            <span className="rounded bg-[#1a0936]/90 px-1 font-mono-num text-[9px] font-black text-amber-200 border border-[#e3b94b]/50">
              +{overflow}
            </span>
          )}
        </div>
      );
    }

    return (
      <div
        dir="ltr"
        aria-label={`${safeCount} قطع دومينو مقلوبة`}
        className="flex items-center justify-center gap-[3.5px]"
      >
        {Array.from({ length: visibleCount }, (_, i) => (
          <span
            key={i}
            aria-hidden="true"
            className="relative flex h-[34px] w-[18px] items-center justify-center rounded-[5px] border border-[#f0c857]/85 bg-[linear-gradient(160deg,#472185_0%,#281054_55%,#15072f_100%)] shadow-[0_3px_0_#0b031a,0_5px_9px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,232,163,0.34)] sm:h-[40px] sm:w-[21px]"
          >
            <span className="h-[1.2px] w-[72%] bg-[#f5c542]/65" />
            <span className="absolute h-[4px] w-[4px] rotate-45 bg-[#ffe394]/90" />
          </span>
        ))}
        {overflow > 0 && (
          <span className="rounded bg-[#1a0936]/90 px-1.5 font-mono-num text-[9.5px] font-black text-amber-200 border border-[#e3b94b]/50">
            +{overflow}
          </span>
        )}
      </div>
    );
  };

  // Relative seat assignments:
  // - 1v1: Opponent at top-right, Self at bottom-left
  // - 3–4p: Self at bottom, opponents at top / right / left
  const selfCard = players.find((p) => p.isSelf) ?? players[0] ?? null;
  const opponentsList = players.filter((p) => p !== selfCard);
  const isOneVsOne = players.length === 2;
  const topOpponent = isOneVsOne
    ? opponentsList[0] ?? null
    : opponentsList.length === 3
      ? opponentsList[1]
      : opponentsList[0] ?? null;
  const rightOpponent = isOneVsOne
    ? null
    : opponentsList.length === 3
      ? opponentsList[0]
      : opponentsList[1] ?? null;
  const leftOpponent = isOneVsOne
    ? null
    : opponentsList.length === 3
      ? opponentsList[2]
      : opponentsList[2] ?? null;

  // Controls next to viewer's avatar: Mute, Chat, Smileys (NO gift icon!)
  const renderAvatarControls = () => (
    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={onToggleMic}
        disabled={!micEnabled}
        aria-label="كتم المايك"
        className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition-all active:scale-95 ${
          !micEnabled
            ? 'border-[#e3b94b]/30 bg-[#1b0b38]/80 text-slate-400'
            : micActive
              ? 'border-emerald-300/75 bg-emerald-500/20 text-emerald-200'
              : 'border-rose-400/60 bg-gradient-to-b from-[#331345] to-[#1c0829] text-rose-200'
        }`}
      >
        {micActive ? (
          <Mic className="h-4 w-4" aria-hidden="true" />
        ) : (
          <MicOff className="h-4 w-4" aria-hidden="true" />
        )}
      </button>

      {hasChatHandler && onToggleChat && (
        <div className="relative">
          {latestChatPreview && !chatOpen && (
            <div
              key={latestChatPreview.id}
              data-testid="domino-latest-chat-pill"
              dir="rtl"
              className="anim-chat-pill-in pointer-events-none absolute bottom-11 left-0 z-40 flex max-w-[190px] items-center gap-1.5 rounded-xl border border-amber-300/55 bg-[#1b0b36]/96 px-2.5 py-1 text-[10.5px] font-bold text-amber-50 shadow-[0_6px_18px_rgba(0,0,0,0.75)]"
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
            onClick={onToggleChat}
            data-testid="toggle-match-chat-btn"
            aria-label="المحادثة"
            className={`relative inline-flex h-9 w-9 items-center justify-center rounded-full border transition-all active:scale-95 ${
              chatOpen
                ? 'border-amber-200 bg-amber-400/25 text-amber-200'
                : 'border-[#e3b94b]/60 bg-gradient-to-b from-[#2f145c] to-[#170834] text-slate-100'
            }`}
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            {unreadChatCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 font-mono-num text-[9px] font-black text-white">
                {unreadChatCount}
              </span>
            )}
          </button>
        </div>
      )}

      {onToggleReactions && (
        <button
          type="button"
          onClick={onToggleReactions}
          aria-label="الرموز التعبيرية"
          className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition-all active:scale-95 ${
            reactionsOpen
              ? 'border-amber-200 bg-amber-400 text-[#1a0936]'
              : 'border-[#e3b94b]/60 bg-gradient-to-b from-[#2f145c] to-[#170834] text-amber-300'
          }`}
        >
          <Smile className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );

  return (
    <div
      dir="rtl"
      data-testid="domino-luxury-arena"
      onClick={() => {
        if (isAutoPlay && amInGame && !isViewerForfeited) {
          onResumeManual?.();
        }
      }}
      className="relative h-[100dvh] w-full overflow-hidden bg-[radial-gradient(circle_at_50%_42%,#552e9c_0%,#2d1659_60%,#160930_100%)] text-[#f8f3e6] select-none touch-manipulation"
    >
      {/* LAYER 0: طاولة اللعب الكاملة على امتداد الشاشة بالكامل */}
      <section
        aria-label="طاولة الدومينو الكاملة"
        className="absolute inset-0 overflow-hidden shadow-[inset_0_0_48px_rgba(255,222,128,0.18)]"
      >
        {/* Subtle full-screen felt inner gold trim & corner L-brackets */}
        <span aria-hidden="true" className="pointer-events-none absolute inset-1.5 rounded-[18px] border border-[#e2b84a]/45 sm:inset-2" />
        <span aria-hidden="true" className="pointer-events-none absolute top-2 right-2 h-5 w-5 rounded-tr-xl border-t-2 border-r-2 border-[#ffe28a]/75 sm:top-2.5 sm:right-2.5" />
        <span aria-hidden="true" className="pointer-events-none absolute top-2 left-2 h-5 w-5 rounded-tl-xl border-t-2 border-l-2 border-[#ffe28a]/75 sm:top-2.5 sm:left-2.5" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-2 right-2 h-5 w-5 rounded-br-xl border-b-2 border-r-2 border-[#ffe28a]/75 sm:bottom-2.5 sm:right-2.5" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-2 left-2 h-5 w-5 rounded-bl-xl border-b-2 border-l-2 border-[#ffe28a]/75 sm:bottom-2.5 sm:left-2.5" />

        {/* Subtle decorative center glow ring on the felt */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 h-[62%] w-[78%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(245,204,96,0.09)_0%,transparent_72%)]"
        />

        {/* Padded Safe Measurement Box inside Full-Screen Felt so Vertical Chain sits clearly between overlaid seats */}
        <div
          className={`absolute inset-0 flex items-center justify-center ${
            isOneVsOne
              ? 'pt-[112px] pb-[166px] px-3 sm:pt-[122px] sm:pb-[180px]'
              : 'pt-[128px] pb-[166px] px-[86px] sm:pt-[138px] sm:pb-[180px] sm:px-[104px]'
          }`}
        >
          <div
            ref={stageRef}
            data-testid="domino-serpentine-stage"
            className="relative flex h-full w-full items-center justify-center overflow-hidden"
          >
            {isBoardEmpty ? (
              <button
                type="button"
                data-testid="domino-drop-center"
                disabled={!selectedTile || !isMyTurn || busy}
                onClick={(e) => {
                  e.stopPropagation();
                  onDropSide?.('right');
                }}
                className={`flex h-36 w-20 flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed px-2 text-center transition-all ${
                  selectedTile && isMyTurn
                    ? 'border-[#ffe28a] bg-[#f3c95b]/25 text-[#fff3cc] shadow-[0_0_26px_rgba(243,201,91,0.58)] animate-pulse cursor-pointer hover:scale-105'
                    : 'border-[#f3c95b]/55 bg-[#f3c95b]/10 text-[#ffe394]'
                }`}
              >
                {selectedTile && isMyTurn ? (
                  <span className="flex flex-col items-center font-mono-num text-sm font-black leading-tight">
                    <span>{selectedTile.left}</span>
                    <span className="my-0.5 h-px w-6 bg-[#ffe28a]/70" />
                    <span>{selectedTile.right}</span>
                  </span>
                ) : (
                  <span className="flex flex-col items-center text-xs font-black leading-snug">
                    <span>أول</span>
                    <span>قطعة</span>
                  </span>
                )}
              </button>
            ) : (
              <div
                dir="ltr"
                data-testid="domino-chain-scaled-canvas"
                style={{
                  width: `${layout.width}px`,
                  height: `${layout.height}px`,
                  transform: `scale(${fitScale})`,
                  transformOrigin: 'center center',
                }}
                className="relative shrink-0 transition-transform duration-300 ease-out"
              >
                {layout.connectors.length > 0 && (
                  <svg
                    width={layout.width}
                    height={layout.height}
                    className="pointer-events-none absolute inset-0 opacity-65"
                    aria-hidden="true"
                  >
                    {layout.connectors.map((d, i) => (
                      <path
                        key={i}
                        d={d}
                        transform={`translate(${layout.offsetX}, ${layout.offsetY})`}
                        fill="none"
                        stroke="#f3c95b"
                        strokeWidth="2.2"
                        strokeDasharray="4 4"
                      />
                    ))}
                  </svg>
                )}

                {layout.tiles.map((pt) => (
                  <div
                    key={pt.id}
                    style={{
                      left: `${pt.x + layout.offsetX}px`,
                      top: `${pt.y + layout.offsetY}px`,
                    }}
                    className="absolute"
                  >
                    <BoardChainTile
                      firstPip={pt.firstPip}
                      secondPip={pt.secondPip}
                      orientation={pt.orientation}
                      highlightNew={pt.highlightNew}
                      width={pt.w}
                      height={pt.h}
                    />
                  </div>
                ))}

                {layout.dropSlots.map((slot) => {
                  const active =
                    isMyTurn && (slot.side === 'left' ? canHighlightLeft : canHighlightRight);
                  return (
                    <button
                      key={slot.side}
                      type="button"
                      dir="rtl"
                      disabled={!isMyTurn || busy || !active}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDropSide?.(slot.side);
                      }}
                      data-testid={`domino-drop-${slot.side}`}
                      style={{
                        left: `${slot.x + layout.offsetX}px`,
                        top: `${slot.y + layout.offsetY}px`,
                        width: `${slot.w}px`,
                        height: `${slot.h}px`,
                      }}
                      className={`absolute flex items-center justify-center rounded-xl border-2 border-dashed px-1 text-[12px] font-black transition-all ${
                        active
                          ? 'border-[#ffe28a] bg-[#f3c95b]/30 text-[#fff6d6] shadow-[0_0_20px_rgba(243,201,91,0.6)] animate-pulse hover:scale-105 cursor-pointer'
                          : 'border-[#f3c95b]/50 bg-[#f3c95b]/10 text-[#ffe394]/85'
                      }`}
                    >
                      {slot.value}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* LAYER 1: شريط علوي شفاف + صورة الخصم وقطعه المقلوبة فوق اللوحة مباشرة */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col gap-1.5 px-2.5 pt-[max(0.45rem,env(safe-area-inset-top))] sm:px-3.5">
        {!wsReady && (
          <div className="pointer-events-auto mx-auto rounded-xl border border-amber-300/40 bg-[#1B1638]/95 px-3 py-0.5 text-[10.5px] font-bold text-amber-200 shadow-lg">
            جاري إعادة مزامنة الاتصال اللحظي...
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          {onExit ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onExit();
              }}
              data-testid="close-3d-arena-btn"
              aria-label="مغادرة اللعبة"
              className="pointer-events-auto inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-[#e3b94b]/65 bg-[#1b0a38]/82 px-2.5 text-[11px] font-extrabold text-amber-100 backdrop-blur-sm shadow transition-transform active:scale-95 sm:h-9 sm:px-3"
            >
              <LogOut className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              <span>{isExitForfeit ? 'مغادرة' : 'إغلاق'}</span>
            </button>
          ) : (
            <div className="w-8 shrink-0" />
          )}

          {/* Compact Crown Title + Score floating over felt */}
          <div className="pointer-events-none relative flex min-w-0 items-center gap-2 rounded-full border border-[#e3b94b]/65 bg-[#1d0c3b]/78 px-3 py-0.5 backdrop-blur-sm shadow-[0_4px_16px_rgba(0,0,0,0.45)]">
            <SmallCrown />
            <span className="truncate font-display text-[11px] font-black text-[#ffe394] sm:text-xs">
              {roomTitle}
            </span>
            <span
              data-testid="domino-score-box"
              className="font-mono-num shrink-0 rounded-full border border-[#d6ad46]/40 bg-[#120626]/85 px-2 py-0.5 text-[10px] font-black text-[#f3c95b]"
            >
              {scoreText}
            </span>
          </div>

          <div
            className="pointer-events-auto flex shrink-0 items-center gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            {onTogglePopover && (
              <>
                <button
                  type="button"
                  onClick={() => onTogglePopover('ranks')}
                  aria-label="الترتيب والنقاط"
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border backdrop-blur-sm transition-all sm:h-9 sm:w-9 ${
                    activePopover === 'ranks'
                      ? 'border-amber-200 bg-amber-400/25 text-amber-200'
                      : 'border-[#e3b94b]/65 bg-[#1b0a38]/82 text-amber-300'
                  }`}
                >
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onTogglePopover('players')}
                  aria-label="قائمة اللاعبين والمشاهدين"
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border backdrop-blur-sm transition-all sm:h-9 sm:w-9 ${
                    activePopover === 'players'
                      ? 'border-amber-200 bg-amber-400/25 text-amber-200'
                      : 'border-[#e3b94b]/65 bg-[#1b0a38]/82 text-amber-300'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onTogglePopover('settings')}
                  aria-label="إعدادات الصوت واللعب"
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border backdrop-blur-sm transition-all sm:h-9 sm:w-9 ${
                    activePopover === 'settings'
                      ? 'border-amber-200 bg-amber-400/25 text-amber-200'
                      : 'border-[#e3b94b]/65 bg-[#1b0a38]/82 text-amber-300'
                  }`}
                >
                  <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Utility Popover */}
        {activePopover !== 'none' && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="pointer-events-auto mx-auto w-full max-w-lg rounded-2xl border border-[#e3b94b]/45 bg-[#190935]/96 p-3 text-xs shadow-[0_18px_42px_rgba(6,2,16,0.88)]"
          >
            {activePopover === 'ranks' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-amber-200">
                    {matchMode === 'single_round'
                      ? 'ترتيب القطع والنقاط'
                      : `الجولة ${roundNumber} · الهدف ${targetScore}`}
                  </span>
                  <button
                    type="button"
                    onClick={onClosePopover}
                    className="text-slate-400 hover:text-white"
                    aria-label="إغلاق"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {players.map((item) => (
                    <div
                      key={item.player.uid}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.05] px-2.5 py-1.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar
                          src={item.player.avatarUrl}
                          name={item.player.displayName}
                          size="xs"
                          avatarFrameId={item.player.avatarFrame}
                        />
                        <span className="truncate font-bold text-white">{item.player.displayName}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-[11px]">
                        <span className="font-mono-num font-bold text-amber-200">
                          {item.playedPoints} نقطة
                        </span>
                        <span className="font-mono-num font-bold text-sky-200">
                          {item.tilesLeft} قطع
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activePopover === 'players' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-amber-200">
                    المتنافسون ({players.length}) · المشاهدون ({spectatorCount})
                  </span>
                  <button
                    type="button"
                    onClick={onClosePopover}
                    className="text-slate-400 hover:text-white"
                    aria-label="إغلاق"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {players.map((item) => (
                    <button
                      key={item.player.uid}
                      type="button"
                      disabled={item.isSelf}
                      onClick={() => {
                        onClosePopover?.();
                        onPlayerClick?.(item.player, item.isSelf);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-bold text-white disabled:opacity-75"
                    >
                      <Avatar
                        src={item.player.avatarUrl}
                        name={item.player.displayName}
                        size="xs"
                        avatarFrameId={item.player.avatarFrame}
                      />
                      <span>{item.player.displayName}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activePopover === 'settings' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-amber-200">إعدادات الصوت واللعب</span>
                  <button
                    type="button"
                    onClick={onClosePopover}
                    className="text-slate-400 hover:text-white"
                    aria-label="إغلاق"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onToggleSfx && (
                    <button
                      type="button"
                      onClick={onToggleSfx}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 text-[11px] font-bold text-white"
                    >
                      {sfxMuted ? (
                        <VolumeX className="h-3.5 w-3.5 text-rose-300" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
                      )}
                      <span>{sfxMuted ? 'الصوت مكتوم' : 'الصوت مفعل'}</span>
                    </button>
                  )}
                  {amInGame && !isViewerForfeited && onToggleAuto && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        onToggleAuto();
                        onClosePopover?.();
                      }}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-3 text-[11px] font-bold ${
                        isAutoPlay
                          ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                          : 'border-white/15 bg-white/[0.06] text-slate-200'
                      }`}
                    >
                      <Bot className="h-3.5 w-3.5" />
                      <span>{isAutoPlay ? 'إيقاف التلقائي' : 'تفعيل التلقائي'}</span>
                    </button>
                  )}
                  {amInGame && !isViewerForfeited && onForfeit && (
                    <button
                      type="button"
                      disabled={busy}
                      data-testid="dock-forfeit-btn"
                      onClick={onForfeit}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-500/20 px-3 text-[11px] font-bold text-rose-100 hover:bg-rose-500/30"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      <span>انسحاب</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Top row overlaid on felt: Open-Ends + Boneyard Counter (left) & Top-Right Opponent + Face-Down Rack */}
        <div dir="ltr" className="flex w-full items-start justify-between gap-2 px-0.5">
          {/* Tiny Floating Open-Ends + Boneyard Stack Counter */}
          <div className="pointer-events-none flex flex-col items-start gap-1 pt-0.5">
            <div className="flex items-center gap-1 rounded-full border border-[#f3c95b]/55 bg-[#16082e]/78 px-2 py-0.5 font-mono-num text-[10px] font-black text-[#ffe394] backdrop-blur-sm">
              <span data-testid="domino-open-end-left">{hasLeftEnd ? openEnds.left : '-'}</span>
              <span className="text-[#d8c4f6]/65">:</span>
              <span data-testid="domino-open-end-right">{hasRightEnd ? openEnds.right : '-'}</span>
            </div>
            <div
              aria-label={`القطع المتبقية في الساحة ${boneyardCount}`}
              data-testid="domino-boneyard-counter"
              className="flex items-center gap-1 rounded-full border border-[#e3b94b]/55 bg-[#16082e]/78 px-2 py-0.5 font-mono-num text-[10px] font-black text-[#ffe394] backdrop-blur-sm"
            >
              <span className="inline-block h-3 w-2 rounded-[2px] border border-[#f0c857] bg-[#3b1c78]" />
              <span>{boneyardCount}</span>
            </div>
          </div>

          {/* Floating Opponent Avatar + Face-Down Rack directly over the felt board */}
          {topOpponent && isOneVsOne && (
            <div
              data-testid="domino-seat-top-right"
              className="pointer-events-auto flex flex-row-reverse items-center gap-2.5"
            >
              <DominoAvatarSeat
                item={topOpponent}
                turnProgress={turnProgress}
                size="md"
                onClick={() => onPlayerClick?.(topOpponent.player, topOpponent.isSelf)}
              />
              {renderFaceDownRack(topOpponent.tilesLeft, 'horizontal')}
            </div>
          )}

          {topOpponent && !isOneVsOne && (
            <div
              data-testid="domino-seat-top"
              className="pointer-events-auto flex flex-col items-center gap-1"
            >
              <DominoAvatarSeat
                item={topOpponent}
                turnProgress={turnProgress}
                size="md"
                onClick={() => onPlayerClick?.(topOpponent.player, topOpponent.isSelf)}
              />
              {renderFaceDownRack(topOpponent.tilesLeft, 'horizontal')}
            </div>
          )}

          {!isOneVsOne && <div className="w-[52px] shrink-0" />}
        </div>
      </header>

      {/* LAYER 2: مقاعد اليمين واليسار في 4 لاعبين تطفو فوق حواف اللوحة */}
      {!isOneVsOne && rightOpponent && (
        <div
          data-testid="domino-seat-right"
          className="pointer-events-none absolute right-2 top-1/2 z-20 flex -translate-y-1/2 items-center gap-1.5"
        >
          <div className="pointer-events-auto">
            <DominoAvatarSeat
              item={rightOpponent}
              turnProgress={turnProgress}
              size="sm"
              onClick={() => onPlayerClick?.(rightOpponent.player, rightOpponent.isSelf)}
            />
          </div>
          {renderFaceDownRack(rightOpponent.tilesLeft, 'vertical')}
        </div>
      )}

      {!isOneVsOne && leftOpponent && (
        <div
          data-testid="domino-seat-left"
          className="pointer-events-none absolute left-2 top-1/2 z-20 flex -translate-y-1/2 items-center gap-1.5"
        >
          {renderFaceDownRack(leftOpponent.tilesLeft, 'vertical')}
          <div className="pointer-events-auto">
            <DominoAvatarSeat
              item={leftOpponent}
              turnProgress={turnProgress}
              size="sm"
              onClick={() => onPlayerClick?.(leftOpponent.player, leftOpponent.isSelf)}
            />
          </div>
        </div>
      )}

      {/* LAYER 3: تنبيهات عائمة فوق اللوحة (خطأ، «مرر»، أو أزرار تحديد الطرفين أعلى/أسفل) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[162px] z-30 flex flex-col items-center gap-1.5 px-3 sm:bottom-[178px]">
        {errorMsg ? (
          <div
            data-testid="domino-mismatch-alert"
            className="flex items-center gap-1 rounded-full border border-rose-400/75 bg-rose-950/92 px-3 py-0.5 text-center text-[10.5px] font-black text-rose-100 shadow-lg"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-300" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        ) : isAutoPassing ? (
          <div
            data-testid="domino-auto-pass-pill"
            className="animate-pulse rounded-full border border-[#ffe28a]/80 bg-[#321863]/95 px-4 py-0.5 text-center text-xs font-black text-[#ffe394] shadow-lg"
          >
            مرر
          </div>
        ) : null}

        {selectedTile && !isBoardEmpty && selectedSides.length >= 1 && (
          <div
            className="pointer-events-auto flex items-center justify-center gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            {selectedSides.includes('left') && (
              <button
                type="button"
                disabled={busy}
                data-testid="domino-place-left-btn"
                onClick={() => onDropSide?.('left')}
                className="rounded-full border-2 border-amber-200 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 px-3.5 py-1 text-[11px] font-black text-[#240a44] shadow-[0_0_16px_rgba(251,191,36,0.6)] active:scale-95"
              >
                أعلى ({openEnds.left})
              </button>
            )}
            {selectedSides.includes('right') && (
              <button
                type="button"
                disabled={busy}
                data-testid="domino-place-right-btn"
                onClick={() => onDropSide?.('right')}
                className="rounded-full border-2 border-amber-200 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 px-3.5 py-1 text-[11px] font-black text-[#240a44] shadow-[0_0_16px_rgba(251,191,36,0.6)] active:scale-95"
              >
                أسفل ({openEnds.right})
              </button>
            )}
          </div>
        )}
      </div>

      {/* LAYER 4: الأسفل العائم فوق اللوحة (صورة اللاعب + إطاره + كتم ودردشة وسمايلات + قطع الدومينو) */}
      <footer className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col gap-1.5 px-2 pb-[max(0.45rem,env(safe-area-inset-bottom))] sm:px-3">
        {/* Floating Reactions Picker Popover */}
        {reactionsOpen && onPickReaction && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="pointer-events-auto mx-auto flex w-fit items-center gap-1.5 rounded-full border border-[#e3b94b]/55 bg-[#200b44]/95 px-2.5 py-1 shadow-[0_12px_30px_rgba(6,2,18,0.85)]"
          >
            {(['😂', '👍', '🔥', '👏', '😮'] as const).map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => onPickReaction(emoji)}
                aria-label={`تفاعل ${emoji}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-lg transition-transform hover:scale-125 active:scale-95"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        {/* Viewer Avatar + Frame + Mute / Chat / Smileys directly beside it over the felt */}
        {selfCard && (
          <div
            dir="ltr"
            data-testid={isOneVsOne ? 'domino-seat-bottom-left' : 'domino-seat-bottom'}
            className={`pointer-events-auto flex w-fit items-center gap-2.5 px-1 ${
              isOneVsOne ? 'self-start' : 'self-center'
            }`}
          >
            <DominoAvatarSeat
              item={selfCard}
              turnProgress={turnProgress}
              size="md"
              onClick={() => onPlayerClick?.(selfCard.player, selfCard.isSelf)}
            />
            {renderAvatarControls()}
          </div>
        )}

        {/* حامل القطع الذهبي العائم مباشرة فوق طاولة اللعب */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto rounded-2xl border border-[#dfb449]/60 bg-[#1e0e3d]/62 px-2 py-1.5 backdrop-blur-[4px] shadow-[inset_0_1px_8px_rgba(255,230,150,0.2),0_10px_24px_rgba(0,0,0,0.48)]"
        >
          <div className="flex items-end justify-center gap-1.5 overflow-x-auto pb-0.5 pt-1 sm:gap-2">
            {hand.map((tile) => (
              <HandIvoryTile
                key={tile.id}
                tile={tile}
                newlyDrawn={newlyDrawnTileId === tile.id}
                disabled={busy || !isMyTurn}
                rejected={rejectedTileId === tile.id}
                onClick={() => onPlayTile?.(tile.id)}
              />
            ))}
            {hand.length === 0 && (
              <p className="py-4 text-xs font-bold text-amber-200/85">اكتملت قطع يدك!</p>
            )}
          </div>
        </div>
      </footer>

      {/* Domino Round-End Summary Overlay */}
      {roundSummary && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="domino-round-summary-overlay"
          dir="rtl"
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#090314]/82 p-3 backdrop-blur-sm"
        >
          <div className="relative flex max-h-[88dvh] w-full max-w-[390px] flex-col overflow-hidden rounded-[26px] border-2 border-[#f2c95f]/75 bg-[linear-gradient(170deg,#2d1254_0%,#190935_55%,#100422_100%)] p-4 text-right shadow-[0_24px_60px_rgba(0,0,0,0.88),0_0_32px_rgba(242,201,95,0.22)]">
            <div className="flex items-start justify-between gap-2 border-b border-[#f2c95f]/25 pb-2.5">
              <div>
                <p className="flex items-center gap-1.5 font-display text-base font-black text-[#ffe49c]">
                  <Trophy className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <span>نهاية الجولة {roundSummary.roundNumber}</span>
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-purple-200/90">
                  {roundSummary.reason === 'domino'
                    ? 'إنهاء جميع القطع (دومينو)'
                    : 'إغلاق السلسلة — أقل مجموع نقاط'}
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-amber-300/45 bg-amber-500/20 px-2.5 py-1 font-mono-num text-[11px] font-black text-amber-200">
                الهدف {roundSummary.targetScore}
              </span>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-amber-300/50 bg-[linear-gradient(90deg,rgba(245,158,11,0.22)_0%,rgba(124,58,237,0.22)_100%)] px-3 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <Crown className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                <span className="truncate text-xs font-extrabold text-white">
                  فاز بالجولة: {roundSummary.winnerName}
                </span>
              </div>
              <span className="shrink-0 rounded-full bg-amber-400 px-2.5 py-0.5 font-mono-num text-xs font-black text-[#1c0c02] shadow">
                +{roundSummary.pointsAwarded} نقطة
              </span>
            </div>

            <div className="mt-3 space-y-2.5 overflow-y-auto pr-0.5">
              {roundSummary.players.map((p) => {
                const progressPct = Math.min(
                  100,
                  roundSummary.targetScore > 0
                    ? Math.round((p.totalScore / roundSummary.targetScore) * 100)
                    : 0
                );
                return (
                  <div
                    key={p.uid}
                    data-testid={`domino-round-player-${p.uid}`}
                    className={`rounded-2xl border p-2.5 ${
                      p.isWinner
                        ? 'border-amber-300/60 bg-amber-500/10'
                        : 'border-white/12 bg-black/28'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Avatar
                          src={p.avatarUrl}
                          name={p.displayName}
                          size="xs"
                          avatarFrameId={p.avatarFrame}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-extrabold text-white">
                            {p.displayName}
                            {p.isWinner ? ' 👑' : ''}
                          </p>
                          <p className="text-[10px] text-purple-200/80">
                            المتبقي: <span className="font-mono-num font-bold text-amber-200">{p.pipTotal}</span> نقطة ({p.remainingTiles.length} قطعة)
                          </p>
                        </div>
                      </div>
                      <div className="text-left">
                        <span className="font-mono-num text-sm font-black text-amber-300">
                          {p.totalScore}
                        </span>
                        <span className="font-mono-num text-[10px] text-purple-200/75">
                          {' '}
                          / {roundSummary.targetScore}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          p.isWinner
                            ? 'bg-gradient-to-l from-amber-300 to-yellow-500'
                            : 'bg-gradient-to-l from-violet-400 to-purple-500'
                        }`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {p.remainingTiles.length === 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          أنهى جميع قطعه!
                        </span>
                      ) : (
                        p.remainingTiles.map((tile) => (
                          <div
                            key={tile.id}
                            aria-label={`قطعة ${tile.a} و ${tile.b}`}
                            className="flex h-[28px] w-[50px] shrink-0 items-center justify-between overflow-hidden rounded-[6px] border border-[#fffaf0]/90 bg-[linear-gradient(155deg,#fffdf8_0%,#f1e4cb_75%,#dccaa7_100%)] shadow-[0_2px_0_#9b8255,0_4px_8px_rgba(0,0,0,0.45)]"
                          >
                            <div className="h-full w-1/2 p-[2px]">
                              <PipFace value={clampPip(tile.a)} variant="mini" />
                            </div>
                            <span className="h-[76%] w-px bg-[#8f7443]/60" />
                            <div className="h-full w-1/2 p-[2px]">
                              <PipFace value={clampPip(tile.b)} variant="mini" />
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              data-testid="domino-next-round-btn"
              disabled={busy}
              onClick={onNextRound}
              className="mt-3.5 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-2xl border border-[#fff2b8]/80 bg-[linear-gradient(180deg,#fce694_0%,#e4ab38_60%,#bd8017_100%)] text-sm font-black text-[#1f1002] shadow-[0_0_20px_rgba(245,180,50,0.4)] transition-all hover:brightness-105 active:scale-95 disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>
                بدء الجولة التالية {summarySecLeft > 0 ? `(${summarySecLeft}ث)` : ''}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
