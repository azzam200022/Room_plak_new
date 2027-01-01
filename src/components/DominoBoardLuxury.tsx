import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Crown,
  Flag,
  LogOut,
  Mic,
  Settings,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  CosmeticItem,
  DominoMatchMode,
  GameChatMessage,
  GameSpectatorInfo,
  RoomGamePlayer,
} from '../types';
import { findCosmeticItem } from '../data/cosmeticsRegistry';
import { Avatar } from './Avatar';
import { GamePlayerAvatarCard } from './GamePlayerAvatarCard';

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
  spectators?: GameSpectatorInfo[];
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
  boardCoverId?: string;
}

const PIP_POSITIONS: Record<PipValue, Array<[number, number]>> = {
  0: [],
  1: [[50, 50]],
  2: [
    [25, 25],
    [75, 75],
  ],
  3: [
    [24, 24],
    [50, 50],
    [76, 76],
  ],
  4: [
    [26, 26],
    [74, 26],
    [26, 74],
    [74, 74],
  ],
  5: [
    [25, 25],
    [75, 25],
    [50, 50],
    [25, 75],
    [75, 75],
  ],
  6: [
    [27, 21],
    [73, 21],
    [27, 50],
    [73, 50],
    [27, 79],
    [73, 79],
  ],
};

function clampPip(val: number | undefined | null): PipValue {
  if (typeof val !== 'number' || Number.isNaN(val)) return 0;
  return Math.max(0, Math.min(6, Math.round(val))) as PipValue;
}

/**
 * Pure vector SVG pip renderer matching the luxury ivory asset sheet:
 * zero blur/box-shadow smudging, razor sharp at every screen DPR and scale.
 */
function PipFace({
  value,
  variant = 'board',
}: {
  value: PipValue;
  variant?: 'board' | 'hand' | 'mini';
}) {
  const r = variant === 'mini' ? 12 : variant === 'hand' ? 10.6 : 10.4;
  return (
    <svg
      viewBox="0 0 100 100"
      className="block h-full w-full"
      aria-hidden="true"
      shapeRendering="geometricPrecision"
    >
      {PIP_POSITIONS[value].map(([cx, cy], idx) => (
        <g key={idx}>
          <circle cx={cx} cy={cy} r={r} fill="#1C1814" />
          <circle cx={cx} cy={cy} r={r - 1.4} fill="#110E0B" />
          <circle cx={cx - r * 0.24} cy={cy - r * 0.26} r={r * 0.2} fill="#3E3932" opacity="0.5" />
        </g>
      ))}
    </svg>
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
  const isDouble = firstPip === secondPip;
  return (
    <div
      style={{ width: `${width}px`, height: `${height}px` }}
      aria-label={`قطعة على الطاولة ${firstPip} و ${secondPip}`}
      className={[
        'relative flex shrink-0 items-center justify-between overflow-hidden rounded-[6px]',
        isHoriz ? 'flex-row' : 'flex-col',
        isDouble
          ? 'border-[1.5px] border-[#d6ab4d] shadow-[0_2px_0_#a68443,0_4px_9px_rgba(6,2,16,0.68),0_0_10px_rgba(229,182,66,0.34),inset_0_1px_0_#ffffff]'
          : 'border border-[#ccb17e] shadow-[0_2px_0_#a98d5c,0_4px_9px_rgba(6,2,16,0.66),inset_0_1px_0_#ffffff]',
        'bg-[linear-gradient(158deg,#fffdf6_0%,#f7eed9_48%,#ecddc0_100%)]',
        highlightNew
          ? 'z-10 ring-2 ring-[#ffe394] shadow-[0_2px_0_#a68443,0_0_20px_rgba(243,201,91,0.88)]'
          : '',
      ].join(' ')}
    >
      <div className={isHoriz ? 'relative h-full w-1/2 p-[3px]' : 'relative h-1/2 w-full p-[3px]'}>
        <PipFace value={firstPip} variant="board" />
      </div>
      <div
        className={
          isHoriz
            ? 'relative flex h-full w-[2px] shrink-0 items-center justify-center'
            : 'relative flex h-[2px] w-full shrink-0 items-center justify-center'
        }
      >
        <div
          className={
            isHoriz
              ? 'h-[78%] w-[1.5px] rounded-full bg-gradient-to-b from-[#a87e23] via-[#e9c462] to-[#986e18]'
              : 'h-[1.5px] w-[78%] rounded-full bg-gradient-to-r from-[#a87e23] via-[#e9c462] to-[#986e18]'
          }
        />
        <span className="absolute h-[6px] w-[6px] rounded-full border border-[#7c560d] bg-[radial-gradient(circle_at_32%_30%,#fff9d2_0%,#efc14a_50%,#a17014_92%)]" />
      </div>
      <div className={isHoriz ? 'relative h-full w-1/2 p-[3px]' : 'relative h-1/2 w-full p-[3px]'}>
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
  const isDouble = tile.left === tile.right;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      data-testid={`domino-hand-tile-${tile.id}`}
      data-playable={tile.playable ? 'true' : 'false'}
      aria-label={`قطعة دومينو ${tile.left} و ${tile.right}`}
      className={[
        'group relative flex h-[84px] w-[42px] shrink-0 flex-col justify-between overflow-hidden rounded-[10px] sm:h-[94px] sm:w-[47px]',
        'bg-[linear-gradient(158deg,#fffdf6_0%,#f7eed9_48%,#ebd9b8_100%)]',
        isDouble
          ? 'border-[1.5px] border-[#d6ab4d] shadow-[0_3px_0_#a68443,0_5px_0_#6f5321,0_10px_18px_rgba(6,2,18,0.68),inset_0_1px_0_#ffffff]'
          : 'border border-[#d8c196] shadow-[0_3px_0_#a98d5c,0_5px_0_#725729,0_10px_18px_rgba(6,2,18,0.68),inset_0_1px_0_#ffffff]',
        'transition-transform duration-150 active:scale-95',
        newlyDrawn && !tile.selected
          ? 'animate-bounce ring-2 ring-emerald-300 shadow-[0_0_20px_rgba(52,211,153,0.85)]'
          : '',
        rejected
          ? 'animate-domino-shake ring-2 ring-rose-500 shadow-[0_0_20px_rgba(244,63,94,0.85)]'
          : tile.selected
            ? 'animate-bounce ring-2 ring-[#ffe394] shadow-[0_3px_0_#a68443,0_0_22px_rgba(243,201,91,0.95)]'
            : tile.playable
              ? 'ring-2 ring-[#f3c95b]/90 shadow-[0_3px_0_#a68443,0_0_14px_rgba(243,201,91,0.52)] hover:-translate-y-1 cursor-pointer'
              : 'opacity-72 saturate-[0.82]',
      ].join(' ')}
    >
      <div className="relative flex h-[calc(50%-1px)] w-full items-center justify-center p-[3px]">
        <PipFace value={tile.left} variant="hand" />
      </div>
      <div className="relative flex h-[2px] w-full shrink-0 items-center justify-center">
        <div className="h-[1.8px] w-[80%] rounded-full bg-gradient-to-r from-[#a87e23] via-[#f0cb66] to-[#986e18]" />
        <span className="absolute h-[8px] w-[8px] rounded-full border border-[#7c560d] bg-[radial-gradient(circle_at_32%_30%,#fff9d2_0%,#efc14a_50%,#a17014_92%)] shadow-[0_1px_2px_rgba(24,14,2,0.5)]" />
      </div>
      <div className="relative flex h-[calc(50%-1px)] w-full items-center justify-center p-[3px]">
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
 * Authentic flush-connected serpentine Domino layout.
 * Adjacent tiles kiss edge-to-edge (0px gap) with matching pips touching,
 * horizontal rows connected by crisp 90-degree vertical turn columns,
 * and perpendicular doubles centered squarely on horizontal runs.
 * Guaranteed zero bounding-box overlap for any sequence of tiles/doubles.
 */
export function computeSerpentineDominoLayout(
  chain: DominoChainTileData[],
  openEnds: { left?: PipValue | null; right?: PipValue | null },
  stageWidth: number,
  stageHeight?: number
): SerpentineLayoutResult {
  const L = 68; // long side (exact 2:1 domino geometry)
  const S = 34; // short side
  const SLOT_LEN = 38;
  const SLOT_GAP = 4;

  const tiles: PlacedSerpentineTile[] = [];
  const dropSlots: DropSlotLayout[] = [];
  const connectors: string[] = [];

  if (chain.length === 0) {
    return { tiles, dropSlots, connectors, width: 1, height: 1, offsetX: 0, offsetY: 0 };
  }

  // Choose horizontal row target width so the chain folds cleanly into a balanced connected snake
  // rather than staying as one long straight line.
  const portraitStage = (stageHeight ?? 360) >= stageWidth;
  const baseTilesPerRow =
    stageWidth < 340
      ? 3
      : portraitStage && chain.length >= 4
        ? 3
        : stageWidth < 460
          ? 4
          : 5;
  const rowWidthBudget = baseTilesPerRow * L;

  const pushConnector = (x1: number, y1: number, x2: number, y2: number) => {
    if (Math.abs(x1 - x2) < 1 && Math.abs(y1 - y2) < 1) return;
    connectors.push(`M ${x1} ${y1} L ${x2} ${y2}`);
  };

  type Phase = 'right' | 'turn_right_1' | 'turn_right_2' | 'left' | 'turn_left_1' | 'turn_left_2';
  let phase: Phase = 'right';
  let rowCenterY = 0;
  let cursorX = 0; // next flush attachment X when moving horizontally
  let rowStartX = 0;
  let rowUsedWidth = 0;
  let turnAnchorX = 0; // left X of the vertical turn column
  let turnBottomY = 0;
  let prevCenterX = 0;
  let prevCenterY = 0;

  // Left open-end slot attaches flush to the left face of chain[0]
  if (openEnds.left !== null && openEnds.left !== undefined) {
    dropSlots.push({
      side: 'left',
      x: -SLOT_LEN - SLOT_GAP,
      y: -S / 2,
      w: SLOT_LEN,
      h: S,
      value: clampPip(openEnds.left),
    });
  }

  for (let idx = 0; idx < chain.length; idx++) {
    const placed = chain[idx];
    const isNewest = placed.isNewest ?? idx === chain.length - 1;
    const lv = clampPip(placed.leftVal);
    const rv = clampPip(placed.rightVal);
    const isDouble = Boolean(placed.isDouble) || lv === rv;

    let x = 0;
    let y = 0;
    let w = L;
    let h = S;
    let orientation: 'horizontal' | 'vertical' = 'horizontal';
    let firstPip: PipValue = lv;
    let secondPip: PipValue = rv;

    if (phase === 'right') {
      if (rowUsedWidth >= rowWidthBudget && idx > 0) {
        // 90° L-turn DOWN attached flush to the right edge of the last horizontal tile;
        // its middle dividing line aligns dead-center with rowCenterY of the preceding tile.
        orientation = 'vertical';
        w = S;
        h = L;
        turnAnchorX = cursorX;
        x = turnAnchorX;
        y = rowCenterY - L / 2;
        firstPip = lv;
        secondPip = rv;
        turnBottomY = y + h;
        phase = 'turn_right_1';
      } else {
        const usePerpendicularDouble = isDouble && chain.length > 1;
        if (usePerpendicularDouble) {
          orientation = 'vertical';
          w = S;
          h = L;
          x = cursorX;
          y = rowCenterY - L / 2;
          firstPip = lv;
          secondPip = rv;
          cursorX += S;
          rowUsedWidth += S;
        } else {
          orientation = 'horizontal';
          w = L;
          h = S;
          x = cursorX;
          y = rowCenterY - S / 2;
          firstPip = lv;
          secondPip = rv;
          cursorX += L;
          rowUsedWidth += L;
        }
      }
    } else if (phase === 'turn_right_1') {
      // Second vertical link going flush downward to clear perpendicular doubles cleanly
      orientation = 'vertical';
      w = S;
      h = L;
      x = turnAnchorX;
      y = turnBottomY;
      firstPip = lv;
      secondPip = rv;
      turnBottomY = y + h;
      phase = 'turn_right_2';
    } else if (phase === 'turn_right_2') {
      // Start next row heading LEFT, attached flush to left side of turn_right_2's bottom half
      rowCenterY = turnBottomY - S / 2;
      cursorX = turnAnchorX;
      rowStartX = cursorX;
      rowUsedWidth = 0;
      phase = 'left';

      const usePerpendicularDouble = isDouble;
      if (usePerpendicularDouble) {
        orientation = 'vertical';
        w = S;
        h = L;
        x = cursorX - S;
        y = rowCenterY - L / 2;
        firstPip = lv;
        secondPip = rv;
        cursorX -= S;
        rowUsedWidth += S;
      } else {
        orientation = 'horizontal';
        w = L;
        h = S;
        x = cursorX - L;
        y = rowCenterY - S / 2;
        firstPip = rv; // outer left face
        secondPip = lv; // right face touching previous tile
        cursorX -= L;
        rowUsedWidth += L;
      }
    } else if (phase === 'left') {
      if (rowUsedWidth >= rowWidthBudget) {
        // 90° L-turn DOWN attached flush to the left edge of the last horizontal tile;
        // its middle dividing line aligns dead-center with rowCenterY of the preceding tile.
        orientation = 'vertical';
        w = S;
        h = L;
        turnAnchorX = cursorX - S;
        x = turnAnchorX;
        y = rowCenterY - L / 2;
        firstPip = lv;
        secondPip = rv;
        turnBottomY = y + h;
        phase = 'turn_left_1';
      } else {
        const usePerpendicularDouble = isDouble;
        if (usePerpendicularDouble) {
          orientation = 'vertical';
          w = S;
          h = L;
          x = cursorX - S;
          y = rowCenterY - L / 2;
          firstPip = lv;
          secondPip = rv;
          cursorX -= S;
          rowUsedWidth += S;
        } else {
          orientation = 'horizontal';
          w = L;
          h = S;
          x = cursorX - L;
          y = rowCenterY - S / 2;
          firstPip = rv;
          secondPip = lv;
          cursorX -= L;
          rowUsedWidth += L;
        }
      }
    } else if (phase === 'turn_left_1') {
      // Second vertical link going flush downward on the left edge
      orientation = 'vertical';
      w = S;
      h = L;
      x = turnAnchorX;
      y = turnBottomY;
      firstPip = lv;
      secondPip = rv;
      turnBottomY = y + h;
      phase = 'turn_left_2';
    } else {
      // turn_left_2 -> Start next row heading RIGHT, attached flush to right side of turn_left_2's bottom half
      rowCenterY = turnBottomY - S / 2;
      cursorX = turnAnchorX + S;
      rowStartX = cursorX;
      rowUsedWidth = 0;
      phase = 'right';

      const usePerpendicularDouble = isDouble;
      if (usePerpendicularDouble) {
        orientation = 'vertical';
        w = S;
        h = L;
        x = cursorX;
        y = rowCenterY - L / 2;
        firstPip = lv;
        secondPip = rv;
        cursorX += S;
        rowUsedWidth += S;
      } else {
        orientation = 'horizontal';
        w = L;
        h = S;
        x = cursorX;
        y = rowCenterY - S / 2;
        firstPip = lv;
        secondPip = rv;
        cursorX += L;
        rowUsedWidth += L;
      }
    }

    const cx = x + w / 2;
    const cy = y + h / 2;
    if (idx > 0) {
      pushConnector(prevCenterX, prevCenterY, cx, cy);
    }
    prevCenterX = cx;
    prevCenterY = cy;

    tiles.push({
      id: placed.id,
      x,
      y,
      w,
      h,
      orientation,
      firstPip,
      secondPip,
      highlightNew: isNewest,
    });
  }

  // Silence unused tracking var warning while keeping row origin clarity
  void rowStartX;

  // Right open-end slot sits flush immediately past the active tail face
  if (openEnds.right !== null && openEnds.right !== undefined) {
    const last = tiles[tiles.length - 1];
    let sx = 0;
    let sy = 0;
    let sw = SLOT_LEN;
    let sh = S;

    if (phase === 'right') {
      if (rowUsedWidth >= rowWidthBudget && tiles.length > 0) {
        // Next tile will turn downward on the right
        sx = cursorX + SLOT_GAP;
        sy = rowCenterY - S / 2;
        sw = SLOT_LEN;
        sh = S;
      } else {
        sx = cursorX + SLOT_GAP;
        sy = rowCenterY - S / 2;
        sw = SLOT_LEN;
        sh = S;
      }
    } else if (phase === 'left') {
      sx = cursorX - SLOT_LEN - SLOT_GAP;
      sy = rowCenterY - S / 2;
      sw = SLOT_LEN;
      sh = S;
    } else {
      // Currently mid-turn going downward: slot sits flush directly below the bottom tile
      sx = last.x;
      sy = last.y + last.h + SLOT_GAP;
      sw = S;
      sh = SLOT_LEN;
    }

    dropSlots.push({
      side: 'right',
      x: sx,
      y: sy,
      w: sw,
      h: sh,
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

  const pad = 12;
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

  return (
    <GamePlayerAvatarCard
      uid={player.uid}
      displayName={player.displayName}
      avatarUrl={player.avatarUrl}
      avatarFrameId={player.avatarFrame}
      isSelf={isSelf}
      isTurn={isTurn}
      turnProgress={turnProgress}
      isAuto={isAuto}
      isForfeited={isForfeited}
      size={size}
      onClick={onClick}
      nameMaxWidthClass={size === 'sm' ? 'max-w-[66px]' : 'max-w-[78px]'}
      belowContent={
        justPassed ? (
          <span
            data-testid="domino-pass-badge"
            className="pointer-events-none -mt-0.5 whitespace-nowrap rounded-full border border-[#ffe28a]/80 bg-[#2d125a]/95 px-2 py-0.5 text-[9.5px] font-black text-[#ffe394] shadow-lg"
          >
            مرر
          </span>
        ) : undefined
      }
    />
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
  spectators = [],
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
  boardCoverId,
}) => {
  const boardCoverItem: CosmeticItem | undefined = useMemo(() => {
    if (!boardCoverId) return undefined;
    const found = findCosmeticItem(boardCoverId);
    return found?.category === 'domino_board' ? found : undefined;
  }, [boardCoverId]);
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
    const scaleX = (stageSize.width - 10) / layout.width;
    const scaleY = (stageSize.height - 10) / layout.height;
    return Math.max(0.36, Math.min(1.24, Math.min(scaleX, scaleY)));
  }, [chain.length, layout.width, layout.height, stageSize.width, stageSize.height]);

  // Visible flying domino tiles drawn from boneyard to player hand or opponent rack
  type FlyingDominoTile = {
    id: string;
    startX: number;
    startY: number;
    endX: number;
    endY: number;
    rotate: number;
    isSelf: boolean;
    launched: boolean;
  };
  const [flyingTiles, setFlyingTiles] = useState<FlyingDominoTile[]>([]);
  const prevBoneyardRef = useRef<number>(boneyardCount);
  const prevHandIdsRef = useRef<string[]>(hand.map((t) => t.id));
  const prevPlayerCountsRef = useRef<Record<string, number>>({});
  const rootRef = useRef<HTMLDivElement | null>(null);
  const handRackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const prevBone = prevBoneyardRef.current;
    const prevIds = prevHandIdsRef.current;
    const prevCounts = prevPlayerCountsRef.current;
    const nextIds = hand.map((t) => t.id);
    const nextCounts: Record<string, number> = {};
    for (const p of players) {
      nextCounts[p.player.uid] = p.tilesLeft;
    }

    const drewFromBoneyard = boneyardCount < prevBone;
    if (drewFromBoneyard) {
      const rootRect = rootRef.current?.getBoundingClientRect();
      const boneyardEl = rootRef.current?.querySelector('[data-testid="domino-boneyard-counter"]');
      const boneyardRect = boneyardEl?.getBoundingClientRect();
      const startX = boneyardRect && rootRect
        ? boneyardRect.left - rootRect.left + boneyardRect.width / 2
        : (rootRect?.width ?? 360) * 0.14;
      const startY = boneyardRect && rootRect
        ? boneyardRect.top - rootRect.top + boneyardRect.height / 2
        : 92;

      const addedToSelf = nextIds.filter((id) => !prevIds.includes(id));
      const newFlights: FlyingDominoTile[] = [];

      const selfSeat = players.find((p) => p.isSelf);
      if (addedToSelf.length > 0 && handRackRef.current && rootRect) {
        const handRect = handRackRef.current.getBoundingClientRect();
        const endX = handRect.left - rootRect.left + handRect.width / 2;
        const endY = handRect.top - rootRect.top + handRect.height / 2;
        addedToSelf.slice(0, 4).forEach((tid, idx) => {
          newFlights.push({
            id: `fly_self_${tid}_${Date.now()}_${idx}`,
            startX,
            startY,
            endX: endX + (idx - (addedToSelf.length - 1) / 2) * 18,
            endY,
            rotate: idx % 2 === 0 ? -8 : 8,
            isSelf: true,
            launched: false,
          });
        });
      } else {
        // Check opponents whose tile count increased
        const localIsOneVsOne = players.length === 2;
        const localSelf = selfSeat ?? players[0] ?? null;
        const opps = players.filter((p) => p !== localSelf);
        const oppMap: Array<{ p: (typeof players)[number] | null; selector: string }> = localIsOneVsOne
          ? [{ p: opps[0] ?? null, selector: '[data-testid="domino-seat-top-right"]' }]
          : [
              { p: opps.length === 3 ? opps[1] : opps[0] ?? null, selector: '[data-testid="domino-seat-top"]' },
              { p: opps.length === 3 ? opps[0] : opps[1] ?? null, selector: '[data-testid="domino-seat-right"]' },
              { p: opps.length === 3 ? opps[2] : opps[2] ?? null, selector: '[data-testid="domino-seat-left"]' },
            ];
        for (const entry of oppMap) {
          if (!entry.p || entry.p.isSelf) continue;
          const prevC = prevCounts[entry.p.player.uid] ?? entry.p.tilesLeft;
          const delta = entry.p.tilesLeft - prevC;
          if (delta > 0 && rootRect) {
            const seatEl = rootRef.current?.querySelector(entry.selector);
            const seatRect = seatEl?.getBoundingClientRect();
            const endX = seatRect ? seatRect.left - rootRect.left + seatRect.width / 2 : rootRect.width / 2;
            const endY = seatRect ? seatRect.top - rootRect.top + seatRect.height / 2 : 120;
            const burst = Math.min(3, delta);
            for (let i = 0; i < burst; i++) {
              newFlights.push({
                id: `fly_opp_${entry.p.player.uid}_${Date.now()}_${i}`,
                startX,
                startY,
                endX,
                endY,
                rotate: i % 2 === 0 ? 12 : -12,
                isSelf: false,
                launched: false,
              });
            }
          }
        }
      }

      if (newFlights.length > 0) {
        setFlyingTiles((prev) => [...prev.slice(-6), ...newFlights]);
        const ids = new Set(newFlights.map((f) => f.id));
        const raf = window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            setFlyingTiles((prev) =>
              prev.map((f) => (ids.has(f.id) ? { ...f, launched: true } : f))
            );
          });
        });
        const cleanup = window.setTimeout(() => {
          setFlyingTiles((prev) => prev.filter((f) => !ids.has(f.id)));
        }, 760);
        prevBoneyardRef.current = boneyardCount;
        prevHandIdsRef.current = nextIds;
        prevPlayerCountsRef.current = nextCounts;
        return () => {
          window.cancelAnimationFrame(raf);
          window.clearTimeout(cleanup);
        };
      }
    }

    prevBoneyardRef.current = boneyardCount;
    prevHandIdsRef.current = nextIds;
    prevPlayerCountsRef.current = nextCounts;
  }, [boneyardCount, hand, players]);

  // Flipped (face-down) Domino tile racks showing each opponent's equipped Store tile-back skin (no pips visible)
  const renderFaceDownRack = (
    count: number,
    orientation: 'horizontal' | 'vertical',
    tileBackId?: string,
    sideDirection: 'down' | 'up' = 'down'
  ) => {
    const safeCount = Math.max(0, Math.floor(count));
    if (safeCount === 0) return null;
    const backItem = tileBackId ? findCosmeticItem(tileBackId) : undefined;
    const validBack = backItem?.category === 'domino_back' ? backItem : undefined;
    const maxVisible = orientation === 'vertical' ? 7 : 9;
    const visibleCount = Math.min(safeCount, maxVisible);
    const overflow = safeCount - visibleCount;

    const tileStyle: React.CSSProperties | undefined = validBack?.ringCss
      ? { background: validBack.ringCss }
      : undefined;

    if (orientation === 'vertical') {
      const isUp = sideDirection === 'up';
      return (
        <div
          aria-label={`${safeCount} قطع دومينو مقلوبة`}
          data-testid={`domino-rack-${isUp ? 'left-up' : 'right-down'}`}
          className={`flex items-center gap-[3.5px] ${
            isUp ? 'flex-col-reverse' : 'flex-col'
          }`}
        >
          {Array.from({ length: visibleCount }, (_, i) => (
            <span
              key={i}
              aria-hidden="true"
              style={tileStyle}
              className={`relative flex h-[17px] w-[34px] items-center justify-center overflow-hidden rounded-[5px] border border-[#f0c857]/90 sm:h-[20px] sm:w-[40px] ${
                isUp
                  ? '-rotate-[4deg] bg-[linear-gradient(20deg,#472185_0%,#281054_55%,#15072f_100%)] shadow-[0_-2px_0_#0b031a,2px_-3px_7px_rgba(0,0,0,0.7)]'
                  : 'rotate-[4deg] bg-[linear-gradient(160deg,#472185_0%,#281054_55%,#15072f_100%)] shadow-[0_2px_0_#0b031a,-2px_3px_7px_rgba(0,0,0,0.7)]'
              }`}
            >
              {validBack?.imageUrl ? (
                <img
                  src={validBack.imageUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className={`h-full w-full scale-[1.9] object-cover ${
                    isUp ? 'rotate-90' : '-rotate-90'
                  }`}
                />
              ) : (
                <>
                  <span className="h-[72%] w-[1.2px] bg-[#f5c542]/70" />
                  <span
                    className={`absolute h-0 w-0 border-x-[4px] border-x-transparent ${
                      isUp
                        ? 'top-[2px] border-b-[5px] border-b-[#ffe394]/95'
                        : 'bottom-[2px] border-t-[5px] border-t-[#ffe394]/95'
                    }`}
                  />
                </>
              )}
            </span>
          ))}
          {overflow > 0 && (
            <span className="rounded border border-[#e3b94b]/50 bg-[#1a0936]/90 px-1 font-mono-num text-[9px] font-black text-amber-200">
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
            style={tileStyle}
            className="relative flex h-[36px] w-[18px] items-center justify-center overflow-hidden rounded-[5px] border border-[#f0c857]/90 bg-[linear-gradient(160deg,#472185_0%,#281054_55%,#15072f_100%)] shadow-[0_3px_0_#0b031a,0_5px_9px_rgba(0,0,0,0.7)] sm:h-[42px] sm:w-[21px]"
          >
            {validBack?.imageUrl ? (
              <img
                src={validBack.imageUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <>
                <span className="h-[1.2px] w-[72%] bg-[#f5c542]/70" />
                <span className="absolute h-[4px] w-[4px] rotate-45 bg-[#ffe394]/90" />
              </>
            )}
          </span>
        ))}
        {overflow > 0 && (
          <span className="rounded border border-[#e3b94b]/50 bg-[#1a0936]/90 px-1.5 font-mono-num text-[9.5px] font-black text-amber-200">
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

  // Controls next to viewer's avatar matching Uno V4 dock icons (Chat, Mic, Emoji — NO gift icon!)
  const renderAvatarControls = () => (
    <div dir="ltr" className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
      {hasChatHandler && onToggleChat && (
        <div className="relative">
          {latestChatPreview && !chatOpen && (
            <div
              key={latestChatPreview.id}
              data-testid="domino-latest-chat-pill"
              dir="rtl"
              className="anim-chat-pill-in pointer-events-none absolute bottom-[44px] left-0 z-40 flex max-w-[190px] items-center gap-1.5 rounded-xl border border-amber-300/55 bg-[#1b0b36]/96 px-2.5 py-1 text-[10.5px] font-bold text-amber-50 shadow-[0_6px_18px_rgba(0,0,0,0.75)]"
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
            className={`relative flex h-[40px] w-[40px] shrink-0 items-center justify-center transition-transform active:scale-95 hover:brightness-110 ${
              chatOpen ? 'brightness-125' : ''
            }`}
          >
            <img
              src="/assets/uno/ui_v4/dock_chat_v4.png"
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              draggable={false}
              className="h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.72)]"
            />
            {unreadChatCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 font-mono-num text-[9px] font-black text-white shadow">
                {unreadChatCount}
              </span>
            )}
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={onToggleMic}
        disabled={!micEnabled}
        aria-label="كتم المايك"
        className={`relative flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-full transition-transform active:scale-95 hover:brightness-110 ${
          !micEnabled ? 'opacity-50' : ''
        }`}
      >
        {micActive && micEnabled ? (
          <span className="flex h-[36px] w-[36px] items-center justify-center rounded-full border-[2.5px] border-[#F2C34E] bg-gradient-to-b from-[#6d28d9] via-[#4c1d95] to-[#2e1065] shadow-[0_0_16px_rgba(52,211,153,0.75),0_6px_12px_rgba(0,0,0,0.72)]">
            <Mic className="h-4 w-4 text-emerald-300 drop-shadow" aria-hidden="true" />
          </span>
        ) : (
          <img
            src="/assets/uno/ui_v4/dock_mic_off_v4.png"
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.72)]"
          />
        )}
      </button>

      {onToggleReactions && (
        <button
          type="button"
          onClick={onToggleReactions}
          aria-label="الرموز التعبيرية"
          className={`flex h-[40px] w-[40px] shrink-0 items-center justify-center transition-transform active:scale-95 hover:brightness-110 ${
            reactionsOpen ? 'brightness-125' : ''
          }`}
        >
          <img
            src="/assets/uno/ui_v4/dock_emoji_v4.png"
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(0,0,0,0.72)]"
          />
        </button>
      )}
    </div>
  );

  return (
    <div
      ref={rootRef}
      dir="rtl"
      data-testid="domino-luxury-arena"
      onClick={() => {
        if (isAutoPlay && amInGame && !isViewerForfeited) {
          onResumeManual?.();
        }
      }}
      className="relative h-[100dvh] w-full overflow-hidden bg-[radial-gradient(circle_at_50%_42%,#552e9c_0%,#2d1659_60%,#160930_100%)] text-[#f8f3e6] select-none touch-manipulation"
    >
      {/* LAYER 0: طاولة اللعب الكاملة على امتداد الشاشة بالكامل (مع غلاف المتجر المفعّل إن وجد) */}
      <section
        aria-label="طاولة الدومينو الكاملة"
        style={boardCoverItem?.wallpaperCss ? { background: boardCoverItem.wallpaperCss } : undefined}
        className="absolute inset-0 overflow-hidden shadow-[inset_0_0_48px_rgba(255,222,128,0.18)]"
      >
        {boardCoverItem?.imageUrl && (
          <>
            <img
              src={boardCoverItem.imageUrl}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(0,0,0,0.08)_0%,rgba(0,0,0,0.38)_100%)]"
            />
          </>
        )}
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

        {/* Padded Safe Measurement Box inside Full-Screen Felt maximizing vertical & horizontal board area */}
        <div
          className={`absolute inset-0 flex items-center justify-center ${
            isOneVsOne
              ? 'pt-[92px] pb-[206px] px-2.5 sm:pt-[100px] sm:pb-[220px]'
              : 'pt-[96px] pb-[206px] px-[52px] sm:pt-[104px] sm:pb-[220px] sm:px-[60px]'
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
                      className={`absolute flex items-center justify-center rounded-[7px] border-2 border-dashed px-1 text-[12px] font-black transition-all ${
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

          {/* Empty spacer instead of player-names/title bar to keep the top of the board open */}
          <div className="flex-1" />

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
                  aria-label="المشاهدون"
                  className={`relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border backdrop-blur-sm transition-all sm:h-9 sm:w-9 ${
                    activePopover === 'players'
                      ? 'border-amber-200 bg-amber-400/25 text-amber-200'
                      : 'border-[#e3b94b]/65 bg-[#1b0a38]/82 text-amber-300'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  {spectatorCount > 0 && (
                    <span className="font-mono-num absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 text-[9px] font-black text-[#1c0738] shadow">
                      {spectatorCount > 99 ? '99+' : spectatorCount}
                    </span>
                  )}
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
                    المشاهدون ({spectators.length > 0 ? spectators.length : spectatorCount})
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
                {spectators.length === 0 ? (
                  <p className="py-2 text-center text-[11px] font-semibold text-purple-200/75">
                    {spectatorCount > 0
                      ? `يوجد ${spectatorCount} مشاهد يتابع المباراة الآن`
                      : 'لا يوجد مشاهدون حالياً'}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {spectators.map((spec) => (
                      <div
                        key={spec.uid}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-bold text-white"
                      >
                        <Avatar
                          src={spec.avatarUrl}
                          name={spec.displayName}
                          size="xs"
                          avatarFrameId={spec.avatarFrame}
                        />
                        <span>{spec.displayName}</span>
                      </div>
                    ))}
                  </div>
                )}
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
              {renderFaceDownRack(
                topOpponent.tilesLeft,
                'horizontal',
                topOpponent.player.dominoTileBack
              )}
            </div>
          )}

          {topOpponent && !isOneVsOne && (
            <div
              data-testid="domino-seat-top"
              className="pointer-events-auto flex flex-row items-center gap-2"
            >
              <DominoAvatarSeat
                item={topOpponent}
                turnProgress={turnProgress}
                size="sm"
                onClick={() => onPlayerClick?.(topOpponent.player, topOpponent.isSelf)}
              />
              {renderFaceDownRack(
                topOpponent.tilesLeft,
                'horizontal',
                topOpponent.player.dominoTileBack
              )}
            </div>
          )}

          {!isOneVsOne && <div className="w-[44px] shrink-0" />}
        </div>
      </header>

      {/* LAYER 2: مقاعد اليمين واليسار في 4 لاعبين — القطع بجانب الصورة بمحاذاة الحافة لعدم أخذ مساحة اللوحة */}
      {!isOneVsOne && rightOpponent && (
        <div
          data-testid="domino-seat-right"
          className="pointer-events-none absolute right-1.5 top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-1.5"
        >
          <div className="pointer-events-auto">
            <DominoAvatarSeat
              item={rightOpponent}
              turnProgress={turnProgress}
              size="sm"
              onClick={() => onPlayerClick?.(rightOpponent.player, rightOpponent.isSelf)}
            />
          </div>
          {renderFaceDownRack(
            rightOpponent.tilesLeft,
            'vertical',
            rightOpponent.player.dominoTileBack,
            'down'
          )}
        </div>
      )}

      {!isOneVsOne && leftOpponent && (
        <div
          data-testid="domino-seat-left"
          className="pointer-events-none absolute left-1.5 top-1/2 z-20 flex -translate-y-1/2 flex-col-reverse items-center gap-1.5"
        >
          <div className="pointer-events-auto">
            <DominoAvatarSeat
              item={leftOpponent}
              turnProgress={turnProgress}
              size="sm"
              onClick={() => onPlayerClick?.(leftOpponent.player, leftOpponent.isSelf)}
            />
          </div>
          {renderFaceDownRack(
            leftOpponent.tilesLeft,
            'vertical',
            leftOpponent.player.dominoTileBack,
            'up'
          )}
        </div>
      )}

      {/* LAYER 3: تنبيهات عائمة فوق اللوحة (خطأ أو «مرر» — بدون نص اختيار مكان الحجر) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[206px] z-30 flex flex-col items-center gap-1.5 px-3 sm:bottom-[220px]">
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

        {/* Viewer Avatar pinned strictly to FAR LEFT edge + Mute / Chat / Smileys directly beside it */}
        {selfCard && (
          <div dir="ltr" className="flex w-full justify-start px-0.5">
            <div
              data-testid={isOneVsOne ? 'domino-seat-bottom-left' : 'domino-seat-bottom'}
              className="pointer-events-auto flex w-fit items-center gap-2"
            >
              <DominoAvatarSeat
                item={selfCard}
                turnProgress={turnProgress}
                size="md"
                onClick={() => onPlayerClick?.(selfCard.player, selfCard.isSelf)}
              />
              {renderAvatarControls()}
            </div>
          </div>
        )}

        {/* حامل القطع الذهبي العائم مباشرة فوق طاولة اللعب (بمساحة علوية كافية لمنع قص القطعة المحددة) */}
        <div
          ref={handRackRef}
          data-testid="domino-my-hand-rack"
          onClick={(e) => e.stopPropagation()}
          className="pointer-events-auto rounded-2xl border border-[#dfb449]/60 bg-[#1e0e3d]/62 px-2 pb-1.5 pt-1.5 backdrop-blur-[4px] shadow-[inset_0_1px_8px_rgba(255,230,150,0.2),0_10px_24px_rgba(0,0,0,0.48)]"
        >
          <div className="flex items-end justify-center gap-1.5 overflow-x-auto pb-1 pt-7 sm:gap-2">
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

      {/* طبقة قطع الدومينو الطائرة عند السحب من الساحة إلى يد اللاعب أو الخصم */}
      {flyingTiles.length > 0 && (
        <div
          aria-hidden="true"
          data-testid="domino-flying-tiles-layer"
          className="pointer-events-none fixed inset-0 z-[75] overflow-hidden"
        >
          {flyingTiles.map((ft) => (
            <div
              key={ft.id}
              style={{
                left: 0,
                top: 0,
                transform: ft.launched
                  ? `translate3d(${ft.endX - 18}px, ${ft.endY - 30}px, 0) scale(${ft.isSelf ? 1.05 : 0.72}) rotate(${ft.rotate}deg)`
                  : `translate3d(${ft.startX - 14}px, ${ft.startY - 22}px, 0) scale(0.75) rotate(0deg)`,
                opacity: ft.launched ? 0.92 : 1,
                transition: 'transform 620ms cubic-bezier(0.22, 1, 0.36, 1), opacity 620ms ease-out',
              }}
              className="absolute flex h-[54px] w-[32px] flex-col items-center justify-center rounded-[7px] border-2 border-[#ffe28a] bg-[linear-gradient(155deg,#fffdf8_0%,#f2e5cb_68%,#dac49c_100%)] shadow-[0_0_24px_rgba(251,191,36,0.75),0_10px_22px_rgba(0,0,0,0.65)]"
            >
              <span className="h-[1.5px] w-[72%] bg-[#8f7443]/75" />
              <span className="absolute h-[5px] w-[5px] rotate-45 bg-[#d99b1e]" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
