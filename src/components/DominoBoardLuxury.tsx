import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Coins,
  Crown,
  Flag,
  Gift,
  LogOut,
  MessageCircle,
  Mic,
  MicOff,
  RotateCcw,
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
  isForfeited: boolean;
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
  currentTurnLabel?: string;
  hand: DominoTileData[];
  chain?: DominoChainTileData[];
  openEnds?: { left?: PipValue | null; right?: PipValue | null };
  boneyardCount?: number;
  canDraw?: boolean;
  canPass?: boolean;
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
  lastEventText?: string;
  reactionsOpen?: boolean;
  chatOpen?: boolean;
  unreadChatCount?: number;
  latestChatPreview?: GameChatMessage | null;
  hasChatHandler?: boolean;
  micActive?: boolean;
  micEnabled?: boolean;
  canGift?: boolean;
  onPlayTile?: (tileId: string) => void;
  onDropSide?: (side: 'left' | 'right') => void;
  onDrawTile?: () => void;
  onPassTurn?: () => void;
  onExit?: () => void;
  onTogglePopover?: (tab: 'ranks' | 'players' | 'settings') => void;
  onClosePopover?: () => void;
  onPlayerClick?: (player: RoomGamePlayer, isSelf: boolean) => void;
  onToggleSfx?: () => void;
  onToggleAuto?: () => void;
  onForfeit?: () => void;
  onToggleReactions?: () => void;
  onPickReaction?: (emoji: string) => void;
  onToggleChat?: () => void;
  onToggleMic?: () => void;
  onOpenGift?: () => void;
  roundSummary?: DominoRoundSummaryData | null;
  onNextRound?: () => void;
}

const PIP_POSITIONS: Record<PipValue, Array<[number, number]>> = {
  0: [],
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [25, 25],
    [50, 50],
    [75, 75],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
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

function clampPip(val: number | undefined | null): PipValue {
  if (typeof val !== 'number' || Number.isNaN(val)) return 0;
  return Math.max(0, Math.min(6, Math.round(val))) as PipValue;
}

function PipFace({ value, small = false }: { value: PipValue; small?: boolean }) {
  return (
    <div className="relative h-full w-full">
      {PIP_POSITIONS[value].map(([x, y], idx) => (
        <span
          key={idx}
          style={{ left: `${x}%`, top: `${y}%` }}
          className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_60%_65%,#2b2e3a_0%,#111319_56%,#050608_100%)] shadow-[inset_0_1.5px_2px_rgba(0,0,0,0.95),0_1px_0.5px_rgba(255,255,255,0.86)] ${
            small ? 'h-1.5 w-1.5' : 'h-2 w-2'
          }`}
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
        'relative flex shrink-0 items-center justify-between overflow-hidden rounded-[9px] border border-[#fffaf0]/90',
        isHoriz ? 'flex-row' : 'flex-col',
        'bg-[linear-gradient(155deg,#fffdf8_0%,#f7efde_42%,#ebe0c6_78%,#dccaa7_100%)]',
        'shadow-[0_2.5px_0_#baa379,0_4px_0_#846b42,0_8px_14px_rgba(8,2,22,0.68),inset_0_1.5px_1px_rgba(255,255,255,0.96),inset_1px_0_1px_rgba(255,250,235,0.65),inset_0_-2px_4px_rgba(128,96,42,0.34)]',
        highlightNew ? 'ring-2 ring-[#ffe394] shadow-[0_2.5px_0_#baa379,0_4px_0_#846b42,0_0_20px_rgba(243,201,91,0.78)]' : '',
      ].join(' ')}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-[1.5px] rounded-[7px] bg-[radial-gradient(circle_at_24%_18%,rgba(255,255,255,0.65),transparent_58%)]"
      />
      <div className={isHoriz ? 'relative h-full w-1/2 p-1' : 'relative h-1/2 w-full p-1'}>
        <PipFace value={firstPip} small />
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
              ? 'h-[78%] w-[2.5px] rounded-full bg-gradient-to-b from-[#9c7015] via-[#ffe89e] to-[#8a5f0f] shadow-[0_0_2px_rgba(68,42,6,0.45)]'
              : 'h-[2.5px] w-[78%] rounded-full bg-gradient-to-r from-[#9c7015] via-[#ffe89e] to-[#8a5f0f] shadow-[0_1px_1.5px_rgba(68,42,6,0.45)]'
          }
        />
        <span className="absolute h-2 w-2 rounded-full border border-[#744f09] bg-[radial-gradient(circle_at_32%_30%,#fff7cb_0%,#f4ca54_44%,#b37f16_84%,#664407_100%)] shadow-[0_1px_2px_rgba(24,14,2,0.6),inset_0_0.5px_1px_rgba(255,255,255,0.92)]" />
      </div>
      <div className={isHoriz ? 'relative h-full w-1/2 p-1' : 'relative h-1/2 w-full p-1'}>
        <PipFace value={secondPip} small />
      </div>
    </div>
  );
}

function HandIvoryTile({
  tile,
  onClick,
  compact = false,
  disabled = false,
  rejected = false,
}: {
  tile: DominoTileData;
  onClick?: () => void;
  compact?: boolean;
  disabled?: boolean;
  rejected?: boolean;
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
        'group relative flex shrink-0 flex-col justify-between overflow-hidden rounded-[13px] border border-[#fffaf0]/90',
        'bg-[linear-gradient(158deg,#fffdf8_0%,#f7efde_42%,#ebe0c6_78%,#dbc9a4_100%)]',
        'shadow-[0_3px_0_#bca47a,0_5.5px_0_#866d43,0_11px_18px_rgba(6,2,18,0.65),inset_0_1.5px_1px_rgba(255,255,255,0.96),inset_1px_0_1px_rgba(255,250,235,0.68),inset_0_-3px_5px_rgba(128,96,42,0.35)]',
        'transition-transform duration-150 active:scale-95',
        compact ? 'h-[74px] w-10 sm:h-24 sm:w-12' : 'h-24 w-12 sm:h-28 sm:w-14',
        rejected
          ? 'animate-domino-shake ring-2 ring-rose-500 shadow-[0_3px_0_#bca47a,0_5.5px_0_#866d43,0_0_22px_rgba(244,63,94,0.8)]'
          : tile.selected
            ? '-translate-y-2.5 scale-[1.06] ring-2 ring-[#ffe394] shadow-[0_3px_0_#bca47a,0_5.5px_0_#866d43,0_0_24px_rgba(243,201,91,0.88),0_14px_22px_rgba(0,0,0,0.55)]'
            : tile.playable
              ? 'ring-2 ring-[#f3c95b] shadow-[0_3px_0_#bca47a,0_5.5px_0_#866d43,0_0_18px_rgba(243,201,91,0.6),0_11px_18px_rgba(0,0,0,0.52)] hover:-translate-y-1.5 cursor-pointer'
              : 'opacity-65 saturate-75',
      ].join(' ')}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-[2px] rounded-[11px] bg-[radial-gradient(circle_at_24%_16%,rgba(255,255,255,0.68),transparent_58%)]"
      />
      <div className="relative h-1/2 w-full p-1">
        <PipFace value={tile.left} small={compact} />
      </div>
      <div className="relative flex w-full items-center justify-center">
        <div className="h-[2.5px] w-[82%] rounded-full bg-gradient-to-r from-[#9c7015] via-[#ffe89e] to-[#8a5f0f] shadow-[0_1px_1.5px_rgba(68,42,6,0.45)]" />
        <span className="absolute h-2.5 w-2.5 rounded-full border border-[#744f09] bg-[radial-gradient(circle_at_32%_30%,#fff7cb_0%,#f4ca54_44%,#b37f16_84%,#664407_100%)] shadow-[0_1.5px_2.5px_rgba(24,14,2,0.6),inset_0_1px_1px_rgba(255,255,255,0.92)]" />
      </div>
      <div className="relative h-1/2 w-full p-1">
        <PipFace value={tile.right} small={compact} />
      </div>
    </button>
  );
}

function SmallCrown() {
  return (
    <svg viewBox="0 0 36 22" className="h-3.5 w-6" aria-hidden="true">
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
 * Pure serpentine U-turn geometry calculator for placed Domino chains.
 * Alternates row direction (Left->Right on even rows, Right->Left on odd rows)
 * with vertical U-turn corner tiles so connecting pips visually touch and never clip.
 */
export function computeSerpentineDominoLayout(
  chain: DominoChainTileData[],
  openEnds: { left?: PipValue | null; right?: PipValue | null },
  stageWidth: number
): SerpentineLayoutResult {
  const H_W = 62;
  const H_H = 34;
  const V_W = 34;
  const V_H = 62;
  const GAP = 6;
  const SLOT_W = 66;
  const SLOT_H = 36;
  const ROW_STEP = 76;

  // Logical row width fits cleanly on mobile & desktop before wrapping into a U-turn
  const rowBudget = Math.max(255, Math.min(390, Math.round(stageWidth * 0.84)));
  const minXBound = 0;
  const maxXBound = rowBudget;

  const tiles: PlacedSerpentineTile[] = [];
  const dropSlots: DropSlotLayout[] = [];
  const connectors: string[] = [];

  if (chain.length === 0) {
    return { tiles, dropSlots, connectors, width: 1, height: 1, offsetX: 0, offsetY: 0 };
  }

  let dir: 1 | -1 = 1; // +1 = Left->Right, -1 = Right->Left
  let rowBaselineY = 0;
  let cursorX = 0;

  // Left Drop Slot sits just before chain[0] on Row 0 (extending leftward)
  if (openEnds.left !== null && openEnds.left !== undefined) {
    dropSlots.push({
      side: 'left',
      x: -SLOT_W - 8,
      y: rowBaselineY - SLOT_H / 2,
      w: SLOT_W,
      h: SLOT_H,
      value: clampPip(openEnds.left),
    });
  }

  let prevAnchorX = 0;
  let prevAnchorY = rowBaselineY;

  for (let idx = 0; idx < chain.length; idx++) {
    const placed = chain[idx];
    const isDouble = placed.isDouble ?? placed.leftVal === placed.rightVal;
    const isNewest = placed.isNewest ?? idx === chain.length - 1;
    const lv = clampPip(placed.leftVal);
    const rv = clampPip(placed.rightVal);

    if (idx === 0) {
      const w = isDouble ? V_W : H_W;
      const h = isDouble ? V_H : H_H;
      const x = 0;
      const y = rowBaselineY - h / 2;
      tiles.push({
        id: placed.id,
        x,
        y,
        w,
        h,
        orientation: isDouble ? 'vertical' : 'horizontal',
        firstPip: lv,
        secondPip: rv,
        highlightNew: isNewest,
      });
      cursorX = x + w + GAP;
      prevAnchorX = x + w;
      prevAnchorY = rowBaselineY;
      continue;
    }

    const tileW = isDouble ? V_W : H_W;
    const tileH = isDouble ? V_H : H_H;
    const wouldOverflowRight = dir === 1 && cursorX + tileW > maxXBound;
    const wouldOverflowLeft = dir === -1 && cursorX - tileW < minXBound;

    if (wouldOverflowRight || wouldOverflowLeft) {
      // Place vertical U-turn corner tile strictly outside prevAnchorX so it never overlaps adjacent row pieces
      const cornerW = V_W;
      const cornerH = V_H;
      const cornerX = dir === 1 ? prevAnchorX + GAP : prevAnchorX - GAP - cornerW;
      const cornerCenterY = rowBaselineY + ROW_STEP / 2;
      const cornerY = cornerCenterY - cornerH / 2;
      const cornerCenterX = cornerX + cornerW / 2;
      const nextBaselineY = rowBaselineY + ROW_STEP;

      // Vertical corner flows top -> bottom: top pip connects to previous row, bottom pip exits to next row
      tiles.push({
        id: placed.id,
        x: cornerX,
        y: cornerY,
        w: cornerW,
        h: cornerH,
        orientation: 'vertical',
        firstPip: lv,
        secondPip: rv,
        highlightNew: isNewest,
      });

      const nextRowEntryX = dir === 1 ? cornerX - GAP : cornerX + cornerW + GAP;
      connectors.push(
        `M ${prevAnchorX} ${prevAnchorY} Q ${cornerCenterX} ${prevAnchorY}, ${cornerCenterX} ${cornerCenterY} Q ${cornerCenterX} ${nextBaselineY}, ${nextRowEntryX} ${nextBaselineY}`
      );

      rowBaselineY = nextBaselineY;
      dir = dir === 1 ? -1 : 1;
      if (dir === -1) {
        cursorX = cornerX - GAP;
        prevAnchorX = cornerX;
      } else {
        cursorX = cornerX + cornerW + GAP;
        prevAnchorX = cornerX + cornerW;
      }
      prevAnchorY = rowBaselineY;
      continue;
    }

    // Normal horizontal (or double) placement along active row direction
    const x = dir === 1 ? cursorX : cursorX - tileW;
    const y = rowBaselineY - tileH / 2;
    const orientation: 'horizontal' | 'vertical' = isDouble ? 'vertical' : 'horizontal';
    // In Right->Left rows, visually flip horizontal tile halves so connecting pips touch!
    const firstPip = orientation === 'horizontal' && dir === -1 ? rv : lv;
    const secondPip = orientation === 'horizontal' && dir === -1 ? lv : rv;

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
      cursorX = x + tileW + GAP;
      prevAnchorX = x + tileW;
    } else {
      cursorX = x - GAP;
      prevAnchorX = x;
    }
    prevAnchorY = rowBaselineY;
  }

  // Right Drop Slot sits right at the active tail of the chain in the current row direction
  if (openEnds.right !== null && openEnds.right !== undefined) {
    const slotX = dir === 1 ? prevAnchorX + 8 : prevAnchorX - SLOT_W - 8;
    dropSlots.push({
      side: 'right',
      x: slotX,
      y: rowBaselineY - SLOT_H / 2,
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

  const pad = 6;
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

export const DominoBoardLuxury: React.FC<DominoBoardLuxuryProps> = ({
  roomTitle = 'لعبة الدومنة',
  modeLabel = 'جولة حماسية • 1 ضد 1',
  matchMode = 'points',
  roundNumber = 1,
  targetScore = 101,
  scoreText = '0 — 0',
  isMyTurn = true,
  currentTurnLabel,
  hand,
  chain = [],
  openEnds = { left: null, right: null },
  boneyardCount = 0,
  canDraw = false,
  canPass = false,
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
  lastEventText = '',
  reactionsOpen = false,
  chatOpen = false,
  unreadChatCount = 0,
  latestChatPreview = null,
  hasChatHandler = false,
  micActive = false,
  micEnabled = false,
  canGift = false,
  onPlayTile,
  onDropSide,
  onDrawTile,
  onPassTurn,
  onExit,
  onTogglePopover,
  onClosePopover,
  onPlayerClick,
  onToggleSfx,
  onToggleAuto,
  onForfeit,
  onToggleReactions,
  onPickReaction,
  onToggleChat,
  onToggleMic,
  onOpenGift,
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

  // Measure felt chain viewport so the serpentine chain auto-scales inside the golden border
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 340,
    height: 240,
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
    () => computeSerpentineDominoLayout(chain, openEnds, stageSize.width),
    [chain, openEnds, stageSize.width]
  );

  const fitScale = useMemo(() => {
    if (chain.length === 0) return 1;
    const scaleX = (stageSize.width - 8) / layout.width;
    const scaleY = (stageSize.height - 8) / layout.height;
    return Math.max(0.36, Math.min(1.06, Math.min(scaleX, scaleY)));
  }, [chain.length, layout.width, layout.height, stageSize.width, stageSize.height]);

  const drawDisabled = busy || !canDraw || boneyardCount <= 0;
  const passHighlighted = isMyTurn && canPass && !busy;

  // Render flipped (face-down) Domino tiles in front of each opponent so pips are never visible
  const renderFaceDownRack = (
    count: number,
    orientation: 'horizontal' | 'vertical',
    compact = false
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
          className="flex flex-col items-center gap-[3px]"
        >
          {Array.from({ length: visibleCount }, (_, i) => (
            <span
              key={i}
              aria-hidden="true"
              className={`relative flex items-center justify-center rounded-[4px] border border-[#e3b94b]/80 bg-[linear-gradient(160deg,#3d1a75_0%,#240e4a_55%,#14072b_100%)] shadow-[0_2px_0_#0b031a,0_3px_6px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,232,163,0.28)] ${
                compact ? 'h-[11px] w-[22px]' : 'h-[13px] w-[26px]'
              }`}
            >
              <span className="h-[70%] w-[1px] bg-[#f5c542]/55" />
              <span className="absolute h-[3px] w-[3px] rotate-45 bg-[#ffe394]/85" />
            </span>
          ))}
          {overflow > 0 && (
            <span className="rounded bg-[#1a0936]/90 px-1 font-mono-num text-[8px] font-black text-amber-200 border border-[#e3b94b]/45">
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
        className="flex items-center justify-center gap-[3px]"
      >
        {Array.from({ length: visibleCount }, (_, i) => (
          <span
            key={i}
            aria-hidden="true"
            className={`relative flex items-center justify-center rounded-[4px] border border-[#e3b94b]/80 bg-[linear-gradient(160deg,#3d1a75_0%,#240e4a_55%,#14072b_100%)] shadow-[0_2.5px_0_#0b031a,0_4px_7px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,232,163,0.28)] ${
              compact ? 'h-[22px] w-[12px]' : 'h-[26px] w-[14px]'
            }`}
          >
            <span className="h-[1px] w-[70%] bg-[#f5c542]/55" />
            <span className="absolute h-[3px] w-[3px] rotate-45 bg-[#ffe394]/85" />
          </span>
        ))}
        {overflow > 0 && (
          <span className="rounded bg-[#1a0936]/90 px-1 font-mono-num text-[8.5px] font-black text-amber-200 border border-[#e3b94b]/45">
            +{overflow}
          </span>
        )}
      </div>
    );
  };

  // Compact vertical seat card for Left/Right opponents in 4-player Domino
  const renderSideSeatCard = (item: DominoPlayerCardData) => {
    const { player, level, tilesLeft, isSelf, isTurn, isForfeited } = item;
    const customFrame = findCosmeticItem(player.avatarFrame);
    const hasCustomFrame = Boolean(customFrame && customFrame.category === 'avatar_frame');
    return (
      <button
        key={player.uid}
        type="button"
        onClick={() => onPlayerClick?.(player, isSelf)}
        data-testid={isSelf ? `game-player-self-${player.uid}` : `game-player-avatar-${player.uid}`}
        aria-label={`ملف اللاعب ${player.displayName}`}
        className={`relative flex w-[50px] shrink-0 flex-col items-center gap-0.5 rounded-2xl border px-1 py-1.5 text-center transition-all active:scale-95 ${
          isForfeited
            ? 'border-rose-400/35 bg-rose-950/55 opacity-75'
            : isTurn
              ? 'border-amber-300 bg-[#2e125c]/95 ring-1 ring-amber-300/65 shadow-[0_0_16px_rgba(251,191,36,0.52)]'
              : 'border-[#e3b94b]/45 bg-[#190a36]/92 shadow-[0_4px_12px_rgba(5,2,14,0.68)]'
        }`}
      >
        <div className="relative flex shrink-0 items-center justify-center">
          {hasCustomFrame ? (
            <Avatar
              src={player.avatarUrl}
              name={player.displayName}
              size="xs"
              avatarFrameId={player.avatarFrame}
            />
          ) : (
            <div
              className={`rounded-full p-[1.5px] ${
                isTurn
                  ? 'bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600'
                  : 'bg-gradient-to-b from-amber-300/75 to-amber-700'
              }`}
            >
              <div className="rounded-full bg-[#1a0a38] p-[1px]">
                <Avatar src={player.avatarUrl} name={player.displayName} size="xs" />
              </div>
            </div>
          )}
          <span className="font-mono-num absolute -bottom-1 left-1/2 -translate-x-1/2 rounded border border-amber-200/80 bg-[#240d4b] px-1 text-[7.5px] font-black leading-none text-amber-200">
            {level}
          </span>
        </div>
        <span className="mt-1 w-full truncate text-[8.5px] font-black leading-tight text-white">
          {player.displayName}
        </span>
        <span className="font-mono-num rounded-full border border-sky-400/35 bg-[#1b2266]/90 px-1.5 text-[8px] font-extrabold text-sky-200">
          {isForfeited ? 'انسحب' : `${tilesLeft}`}
        </span>
      </button>
    );
  };

  // Relative seat assignments:
  // - 1v1: Opponent at top-right (أعلى اليمين) with face-down tiles, Self at bottom-left (أقصى يسار الأسفل)
  // - 3–4p: Self at bottom, opponents at top / right / left, each with face-down domino tiles facing inward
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

  const renderPlayerCard = (item: DominoPlayerCardData, compact = false) => {
    const { player, level, coinsText, tilesLeft, isSelf, isTurn, isForfeited } = item;
    return (
      <button
        key={player.uid}
        type="button"
        onClick={() => onPlayerClick?.(player, isSelf)}
        data-testid={isSelf ? `game-player-self-${player.uid}` : `game-player-avatar-${player.uid}`}
        aria-label={`ملف اللاعب ${player.displayName}`}
        className={`group relative flex min-w-0 items-center text-right transition-transform active:scale-[0.985] ${
          compact ? 'w-auto max-w-[162px]' : 'w-full max-w-[186px]'
        }`}
      >
        <div className="relative z-10 flex shrink-0 items-center justify-center">
          {(() => {
            const customFrame = findCosmeticItem(player.avatarFrame);
            const hasCustomFrame = Boolean(customFrame && customFrame.category === 'avatar_frame');
            return hasCustomFrame ? (
              <Avatar
                src={player.avatarUrl}
                name={player.displayName}
                size="sm"
                avatarFrameId={player.avatarFrame}
              />
            ) : (
              <>
                <div className="pointer-events-none absolute -top-2.5 left-1/2 z-20 -translate-x-1/2 drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)]">
                  <SmallCrown />
                </div>
                <div
                  className={`relative rounded-full p-[2px] shadow-md ${
                    isTurn
                      ? 'bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 shadow-[0_0_16px_rgba(251,191,36,0.75)]'
                      : 'bg-gradient-to-b from-amber-300/80 via-amber-500/75 to-amber-700'
                  }`}
                >
                  <div className="rounded-full bg-[#1a0a38] p-0.5">
                    <Avatar src={player.avatarUrl} name={player.displayName} size="sm" />
                  </div>
                </div>
              </>
            );
          })()}
          <span className="absolute -bottom-1.5 left-1/2 z-20 inline-flex min-w-[20px] -translate-x-1/2 items-center justify-center rounded-b-md rounded-t-sm border border-amber-200 bg-gradient-to-b from-[#3b1575] to-[#1d083d] px-1 font-mono-num text-[9px] font-black leading-tight text-amber-200 shadow">
            {level}
          </span>
        </div>

        <div
          className={`-ms-3.5 flex min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-e-2xl rounded-s-lg border ps-4.5 pe-2 py-1.5 transition-all ${
            isForfeited
              ? 'border-rose-400/35 bg-rose-950/50 opacity-75'
              : isTurn
                ? 'border-amber-300 bg-gradient-to-r from-[#2c115c]/96 via-[#3a1675]/96 to-[#210c46]/96 ring-1 ring-amber-300/65 shadow-[inset_0_1px_0_rgba(254,240,138,0.28),0_0_18px_rgba(251,191,36,0.48)]'
                : 'border-[#e3b94b]/45 bg-gradient-to-r from-[#1a0b38]/95 via-[#230e48]/95 to-[#15082d]/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_6px_14px_rgba(5,2,14,0.72)]'
          }`}
        >
          <div className="flex items-center gap-1 min-w-0">
            <span className="truncate text-[11px] font-black text-white">{player.displayName}</span>
            {isSelf && <Crown className="h-3 w-3 shrink-0 text-amber-300" aria-hidden="true" />}
          </div>
          <div className="flex items-center justify-between gap-1 min-w-0">
            <span className="inline-flex items-center gap-0.5 font-mono-num text-[10px] font-black text-amber-300">
              <Coins className="h-3 w-3 shrink-0 text-amber-400" aria-hidden="true" />
              <span className="truncate">{coinsText}</span>
            </span>
            <span className="inline-flex items-center rounded-full border border-sky-400/35 bg-[#1b2266]/90 px-1.5 py-0.5 font-mono-num text-[9px] font-extrabold text-sky-200">
              {isForfeited ? 'منسحب' : `${tilesLeft} ح`}
            </span>
          </div>
        </div>
      </button>
    );
  };

  return (
    <div
      dir="rtl"
      data-testid="domino-luxury-arena"
      className="mx-auto flex h-[100dvh] w-full flex-col justify-between overflow-hidden bg-[radial-gradient(circle_at_50%_18%,#3a1d6e_0%,#190d33_58%,#0d071b_100%)] px-2.5 pt-[max(0.45rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] text-[#f8f3e6] select-none touch-manipulation sm:px-4"
    >
      {/* 1. الشريط العلوي */}
      <header className="mx-auto flex w-full max-w-2xl shrink-0 flex-col gap-1">
        {!wsReady && (
          <div className="mx-auto rounded-xl border border-amber-300/40 bg-[#1B1638]/95 px-3 py-0.5 text-[11px] font-bold text-amber-200 shadow-lg">
            جاري إعادة مزامنة الاتصال اللحظي...
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-0.5">
          {onExit ? (
            <button
              type="button"
              onClick={onExit}
              data-testid="close-3d-arena-btn"
              aria-label="مغادرة اللعبة"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#e3b94b]/65 bg-gradient-to-b from-[#2b1352] to-[#170933] px-3 text-xs font-extrabold text-amber-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_6px_18px_rgba(8,3,20,0.65)] transition-transform hover:border-amber-200 active:scale-95 sm:h-10 sm:px-3.5"
            >
              <LogOut className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              <span>{isExitForfeit ? 'مغادرة' : 'إغلاق'}</span>
            </button>
          ) : (
            <div className="w-9 shrink-0" />
          )}

          <div className="relative flex min-w-0 flex-col items-center">
            <div className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 drop-shadow-[0_2px_6px_rgba(251,191,36,0.6)]">
              <SmallCrown />
            </div>
            <div className="rounded-full border border-[#e3b94b]/80 bg-[#241246]/95 px-4 py-1 text-center shadow-[0_0_20px_rgba(227,185,75,0.28)]">
              <div className="truncate font-display text-xs font-black text-[#ffe394] sm:text-sm">
                {roomTitle}
              </div>
              <div className="truncate text-[10px] font-bold text-[#d6c7f2]">{modeLabel}</div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {onTogglePopover && (
              <>
                <button
                  type="button"
                  onClick={() => onTogglePopover('ranks')}
                  aria-label="الترتيب والنقاط"
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-all sm:h-10 sm:w-10 ${
                    activePopover === 'ranks'
                      ? 'border-amber-200 bg-amber-400/25 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.5)]'
                      : 'border-[#e3b94b]/65 bg-gradient-to-b from-[#2b1352] to-[#170933] text-amber-300 hover:border-amber-200'
                  }`}
                >
                  <Trophy className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onTogglePopover('players')}
                  aria-label="قائمة اللاعبين والمشاهدين"
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-all sm:h-10 sm:w-10 ${
                    activePopover === 'players'
                      ? 'border-amber-200 bg-amber-400/25 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.5)]'
                      : 'border-[#e3b94b]/65 bg-gradient-to-b from-[#2b1352] to-[#170933] text-amber-300 hover:border-amber-200'
                  }`}
                >
                  <Users className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onTogglePopover('settings')}
                  aria-label="إعدادات الصوت واللعب"
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-all sm:h-10 sm:w-10 ${
                    activePopover === 'settings'
                      ? 'border-amber-200 bg-amber-400/25 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.5)]'
                      : 'border-[#e3b94b]/65 bg-gradient-to-b from-[#2b1352] to-[#170933] text-amber-300 hover:border-amber-200'
                  }`}
                >
                  <Settings className="h-4 w-4" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Utility Popover */}
        {activePopover !== 'none' && (
          <div className="rounded-2xl border border-[#e3b94b]/45 bg-[#190935]/96 p-3 text-xs shadow-[0_18px_42px_rgba(6,2,16,0.88)]">
            {activePopover === 'ranks' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-amber-200">ترتيب القطع والنقاط</span>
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
                      <span>{isAutoPlay ? 'تلقائي مفعل' : 'تفعيل التلقائي'}</span>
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

        {/* 2. المنطقة العلوية: الخصم في أعلى اليمين (1 ضد 1) أو أعلى الوسط (4 لاعبين) مع قطع دومينو مقلوبة أمامه */}
        {players.length > 0 && (
          <div className="pt-0.5">
            {isOneVsOne ? (
              <div dir="ltr" className="flex items-start justify-between gap-2">
                {/* Turn indicator opposite top-right opponent */}
                <div className="flex flex-1 items-center justify-start pt-1.5">
                  <div
                    data-testid="domino-turn-indicator"
                    className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border-2 px-3 py-1 text-[10.5px] font-black shadow-lg ${
                      isMyTurn
                        ? 'border-amber-200 bg-gradient-to-b from-[#451a88] via-[#2b0f5c] to-[#1a073a] text-amber-100 shadow-[0_0_20px_rgba(251,191,36,0.65)]'
                        : 'border-purple-300/50 bg-[#1c093d]/95 text-purple-100 shadow-[0_0_12px_rgba(168,85,247,0.35)]'
                    }`}
                  >
                    <Sparkles className="h-3 w-3 text-amber-300" aria-hidden="true" />
                    <span>{currentTurnLabel || (isMyTurn ? 'دورك الآن' : 'بانتظار المنافس')}</span>
                  </div>
                </div>

                {/* Top-Right Opponent + Face-Down Domino Rack right in front of them */}
                {topOpponent && (
                  <div
                    data-testid="domino-seat-top-right"
                    className="flex flex-col items-end gap-1"
                  >
                    {renderPlayerCard(topOpponent, true)}
                    <div className="pr-1">
                      {renderFaceDownRack(topOpponent.tilesLeft, 'horizontal', false)}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1">
                <div dir="ltr" className="flex w-full items-center justify-between gap-2">
                  <div className="flex flex-1 justify-start">
                    <div
                      data-testid="domino-turn-indicator"
                      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border-2 px-2.5 py-0.5 text-[10px] font-black shadow-lg ${
                        isMyTurn
                          ? 'border-amber-200 bg-gradient-to-b from-[#451a88] via-[#2b0f5c] to-[#1a073a] text-amber-100 shadow-[0_0_20px_rgba(251,191,36,0.65)]'
                          : 'border-purple-300/50 bg-[#1c093d]/95 text-purple-100'
                      }`}
                    >
                      <Sparkles className="h-3 w-3 text-amber-300" aria-hidden="true" />
                      <span>{currentTurnLabel || (isMyTurn ? 'دورك الآن' : 'بانتظار المنافس')}</span>
                    </div>
                  </div>
                  {topOpponent && (
                    <div
                      data-testid="domino-seat-top"
                      className="flex flex-col items-center gap-0.5"
                    >
                      {renderPlayerCard(topOpponent, true)}
                      {renderFaceDownRack(topOpponent.tilesLeft, 'horizontal', true)}
                    </div>
                  )}
                  <div className="hidden flex-1 sm:block" />
                </div>
              </div>
            )}
          </div>
        )}
      </header>

      {/* 3. رقعة اللعب الذهبية الوسطى + مقاعد اليمين واليسار في 4 لاعبين مع قطع مقلوبة أمام كل لاعب */}
      <div className="relative mx-auto my-1.5 flex w-full max-w-2xl flex-1 min-h-0 items-center gap-1">
        {/* Right Opponent Flank (4-player mode, RTL right side) */}
        {!isOneVsOne && rightOpponent && (
          <div
            data-testid="domino-seat-right"
            className="flex shrink-0 items-center gap-1"
          >
            {renderSideSeatCard(rightOpponent)}
            {renderFaceDownRack(rightOpponent.tilesLeft, 'vertical', true)}
          </div>
        )}

        <section className="relative flex h-full min-w-0 flex-1 flex-col justify-between overflow-hidden rounded-[24px] border-2 border-[#e2b84a]/85 bg-[radial-gradient(circle_at_50%_45%,#4b2988_0%,#2b1554_70%,#1d0d3d_100%)] p-2.5 shadow-[0_18px_40px_rgba(0,0,0,0.6),inset_0_0_28px_rgba(255,222,128,0.16)] sm:p-3.5">
        {/* Ornate Golden Corner L-Brackets */}
        <span aria-hidden="true" className="pointer-events-none absolute top-2 right-2 h-4 w-4 rounded-tr-lg border-t-2 border-r-2 border-[#ffe28a]/70" />
        <span aria-hidden="true" className="pointer-events-none absolute top-2 left-2 h-4 w-4 rounded-tl-lg border-t-2 border-l-2 border-[#ffe28a]/70" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-2 right-2 h-4 w-4 rounded-br-lg border-b-2 border-r-2 border-[#ffe28a]/70" />
        <span aria-hidden="true" className="pointer-events-none absolute bottom-2 left-2 h-4 w-4 rounded-bl-lg border-b-2 border-l-2 border-[#ffe28a]/70" />

        {/* Board Top Bar: Round/Goal/Score Box + Synced Left/Right Active Ends */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 text-xs text-[#f5dc95]">
          <div
            data-testid="domino-score-box"
            className="rounded-xl border border-[#d6ad46]/45 bg-[#1a0d34]/85 px-2.5 py-1 shadow"
          >
            <div className="text-[10.5px] font-bold text-[#e9dff8]">
              {matchMode === 'single_round' ? (
                <span>جولة واحدة حاسمة</span>
              ) : (
                <>
                  الجولة <span className="font-mono-num text-[#ffe394]">{roundNumber}</span> · الهدف:{' '}
                  <span className="font-mono-num text-[#ffe394]">{targetScore} نقطة</span>
                </>
              )}
            </div>
            <div className="font-mono-num text-[11px] font-black text-[#f3c95b]">
              النقاط: {scoreText}
            </div>
          </div>

          <div className="flex items-center gap-1.5" dir="ltr">
            <span
              data-testid="domino-open-end-left"
              className="rounded-full border border-dashed border-[#f3c95b]/80 bg-[#f3c95b]/10 px-2.5 py-1 text-[10.5px] font-bold"
            >
              اليسار [{hasLeftEnd ? openEnds.left : '-'}]
            </span>
            <span
              data-testid="domino-open-end-right"
              className="rounded-full border border-dashed border-[#f3c95b]/80 bg-[#f3c95b]/10 px-2.5 py-1 text-[10.5px] font-bold"
            >
              اليمين [{hasRightEnd ? openEnds.right : '-'}]
            </span>
          </div>
        </div>

        {/* Mismatch / Pass Banner inside Board */}
        {errorMsg ? (
          <div
            data-testid="domino-mismatch-alert"
            className="mx-auto mt-1 flex shrink-0 items-center gap-1.5 rounded-full border border-rose-400/75 bg-rose-950/90 px-3.5 py-1 text-center text-[11px] font-black text-rose-100 shadow-[0_0_16px_rgba(244,63,94,0.45)]"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-300" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        ) : passHighlighted ? (
          <div className="mx-auto mt-1 shrink-0 rounded-full border border-[#ffe28a]/70 bg-[#321863]/90 px-3.5 py-0.5 text-center text-[10.5px] font-extrabold text-[#ffe394] shadow">
            لا توجد قطع صالحة ولا أوراق سحب — اضغط «تمرير»
          </div>
        ) : null}

        {/* Placement Prompt when a Tile is Selected */}
        {selectedTile && !isBoardEmpty && selectedSides.length >= 1 && (
          <div className="mt-1 flex shrink-0 items-center justify-center gap-2">
            {selectedSides.includes('left') && (
              <button
                type="button"
                disabled={busy}
                data-testid="domino-place-left-btn"
                onClick={() => onDropSide?.('left')}
                className="rounded-full border-2 border-amber-200 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 px-3.5 py-1 text-[11px] font-black text-[#240a44] shadow-[0_0_16px_rgba(251,191,36,0.6)] active:scale-95"
              >
                ضع في اليسار ({openEnds.left})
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
                ضع في اليمين ({openEnds.right})
              </button>
            )}
          </div>
        )}

        {/* Serpentine U-Turn Auto-Fit Domino Stage */}
        <div
          ref={stageRef}
          data-testid="domino-serpentine-stage"
          className="relative my-auto flex flex-1 min-h-0 w-full items-center justify-center overflow-hidden"
        >
          {isBoardEmpty ? (
            <button
              type="button"
              data-testid="domino-drop-center"
              disabled={!selectedTile || !isMyTurn || busy}
              onClick={() => onDropSide?.('right')}
              className={`flex h-20 w-56 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed px-4 text-center transition-all ${
                selectedTile && isMyTurn
                  ? 'border-[#ffe28a] bg-[#f3c95b]/25 text-[#fff3cc] shadow-[0_0_22px_rgba(243,201,91,0.5)] animate-pulse cursor-pointer hover:scale-105'
                  : 'border-[#f3c95b]/65 bg-[#f3c95b]/10 text-[#ffe394]'
              }`}
            >
              <span className="text-xs font-black">
                {selectedTile && isMyTurn
                  ? `اضغط هنا لوضع [${selectedTile.left} | ${selectedTile.right}]`
                  : 'طاولة فارغة · إسقاط أول قطعة'}
              </span>
              <span className="text-[10.5px] font-semibold text-[#e2d5f5]">
                {selectedTile && isMyTurn
                  ? 'تم تحديد القطعة — اختر مكانها على الطاولة'
                  : isMyTurn
                    ? 'اضغط على قطعة بالأسفل ثم حدد مكانها هنا'
                    : 'بانتظار اللاعب الأول لإنزال أول قطعة'}
              </span>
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
              {/* Subtle golden dotted U-turn flow connectors */}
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
                      strokeWidth="2"
                      strokeDasharray="4 4"
                    />
                  ))}
                </svg>
              )}

              {/* Placed Ivory Tiles along Serpentine Path */}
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

              {/* Active Left & Right Drop Targets Synced with Chain Ends */}
              {layout.dropSlots.map((slot) => {
                const active =
                  isMyTurn && (slot.side === 'left' ? canHighlightLeft : canHighlightRight);
                return (
                  <button
                    key={slot.side}
                    type="button"
                    dir="rtl"
                    disabled={!isMyTurn || busy || !active}
                    onClick={() => onDropSide?.(slot.side)}
                    data-testid={`domino-drop-${slot.side}`}
                    style={{
                      left: `${slot.x + layout.offsetX}px`,
                      top: `${slot.y + layout.offsetY}px`,
                      width: `${slot.w}px`,
                      height: `${slot.h}px`,
                    }}
                    className={`absolute flex items-center justify-center rounded-xl border-2 border-dashed px-1.5 text-[10px] font-black transition-all ${
                      active
                        ? 'border-[#ffe28a] bg-[#f3c95b]/30 text-[#fff6d6] shadow-[0_0_18px_rgba(243,201,91,0.55)] animate-pulse hover:scale-105 cursor-pointer'
                        : 'border-[#f3c95b]/55 bg-[#f3c95b]/10 text-[#ffe394]/85'
                    }`}
                  >
                    {slot.side === 'left' ? `اليسار [${slot.value}]` : `اليمين [${slot.value}]`}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

        {/* Left Opponent Flank (4-player mode, RTL left side) */}
        {!isOneVsOne && leftOpponent && (
          <div
            data-testid="domino-seat-left"
            className="flex shrink-0 items-center gap-1"
          >
            {renderFaceDownRack(leftOpponent.tilesLeft, 'vertical', true)}
            {renderSideSeatCard(leftOpponent)}
          </div>
        )}
      </div>

      {/* 4. بطاقة اللاعب (أقصى يسار الأسفل في 1 ضد 1، أو بالأسفل في 4 لاعبين) + حامل القطع + الأزرار */}
      <footer className="mx-auto w-full max-w-2xl shrink-0 space-y-1.5">
        {selfCard && (
          <div
            dir="ltr"
            data-testid={isOneVsOne ? 'domino-seat-bottom-left' : 'domino-seat-bottom'}
            className={`flex items-center px-0.5 ${isOneVsOne ? 'justify-start' : 'justify-center'}`}
          >
            {renderPlayerCard(selfCard, true)}
          </div>
        )}

        {/* Floating Reactions Picker Popover */}
        {reactionsOpen && onPickReaction && (
          <div className="mx-auto flex w-fit items-center gap-1.5 rounded-full border border-[#e3b94b]/55 bg-[#200b44]/95 px-2.5 py-1 shadow-[0_12px_30px_rgba(6,2,18,0.85)]">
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

        {/* حامل القطع الذهبي */}
        <div className="rounded-2xl border border-[#dfb449]/65 bg-gradient-to-b from-[#3b216b] to-[#1e103b] px-2 py-1.5 shadow-[inset_0_2px_8px_rgba(255,230,150,0.22),0_10px_24px_rgba(0,0,0,0.5)]">
          <div className="flex items-end justify-center gap-1.5 overflow-x-auto pb-0.5 pt-1 sm:gap-2">
            {hand.map((tile) => (
              <HandIvoryTile
                key={tile.id}
                tile={tile}
                compact
                disabled={busy || !isMyTurn}
                rejected={rejectedTileId === tile.id}
                onClick={() => onPlayTile?.(tile.id)}
              />
            ))}
            {hand.length === 0 && (
              <p className="py-3.5 text-xs font-bold text-amber-200/85">اكتملت قطع يدك!</p>
            )}
          </div>
        </div>

        {/* سحب قطعة و تمرير */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy || !canPass}
            data-testid="domino-pass-btn"
            onClick={onPassTurn}
            className={`rounded-xl border py-2 text-xs font-bold transition-all active:scale-95 sm:text-sm ${
              passHighlighted
                ? 'border-[#ffe28a] bg-gradient-to-b from-[#6b3dc4] to-[#3b1c78] text-white ring-2 ring-[#ffe28a]/65 shadow-[0_0_22px_rgba(243,201,91,0.55)] animate-pulse cursor-pointer hover:brightness-110'
                : 'border-[#9f7aea]/35 bg-gradient-to-b from-[#492885] to-[#27134d] text-[#f5ecff]/55 opacity-55 cursor-not-allowed'
            }`}
          >
            تمرير
          </button>

          <button
            type="button"
            disabled={drawDisabled}
            data-testid="domino-draw-btn"
            onClick={onDrawTile}
            className={`rounded-xl border py-2 text-xs font-bold transition-all active:scale-95 sm:text-sm ${
              !drawDisabled
                ? 'border-[#ffe296]/85 bg-gradient-to-b from-[#f5ca5c] to-[#b5811c] text-[#1b1103] shadow-[0_0_20px_rgba(240,196,82,0.5)] cursor-pointer hover:brightness-105'
                : 'border-[#ffe296]/25 bg-gradient-to-b from-[#5e4716] to-[#382909] text-[#fff6dc]/45 opacity-45 grayscale cursor-not-allowed'
            }`}
          >
            سحب قطعة ({boneyardCount})
          </button>
        </div>

        {/* شريط اللعب التلقائي + أدوات الغرفة الصوتية */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1.5">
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

            {hasChatHandler && onToggleChat && (
              <div className="relative">
                {latestChatPreview && !chatOpen && (
                  <div
                    key={latestChatPreview.id}
                    data-testid="domino-latest-chat-pill"
                    dir="rtl"
                    className="anim-chat-pill-in pointer-events-none absolute bottom-11 right-0 z-40 flex max-w-[190px] items-center gap-1.5 rounded-xl border border-amber-300/55 bg-[#1b0b36]/96 px-2.5 py-1 text-[10.5px] font-bold text-amber-50 shadow-[0_6px_18px_rgba(0,0,0,0.75)]"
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

            <button
              type="button"
              onClick={onToggleMic}
              disabled={!micEnabled}
              aria-label="المايك"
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
          </div>

          {amInGame && !isViewerForfeited && onToggleAuto && (
            <button
              type="button"
              disabled={busy}
              data-testid="domino-toggle-auto-btn"
              onClick={onToggleAuto}
              className={`inline-flex min-w-0 flex-1 items-center justify-center gap-1 rounded-full border px-2.5 py-1.5 text-[10px] font-extrabold transition-colors ${
                isAutoPlay
                  ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                  : 'border-[#e3b94b]/30 bg-[#190935]/90 text-purple-100/85 hover:border-[#e3b94b]/55'
              }`}
            >
              <RotateCcw className="h-3 w-3 shrink-0 text-emerald-300" aria-hidden="true" />
              <span className="truncate">
                {isAutoPlay
                  ? 'التلقائي مفعل · اضغط لليدوي'
                  : lastEventText
                    ? `${lastEventText} · تلقائي`
                    : 'تفعيل اللعب التلقائي'}
              </span>
            </button>
          )}

          <button
            type="button"
            disabled={!canGift}
            onClick={onOpenGift}
            data-testid="domino-gift-btn"
            aria-label="إرسال هدية"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e3b94b]/70 bg-gradient-to-b from-[#3b176e] to-[#1a0736] text-amber-300 shadow-[0_6px_16px_rgba(5,2,14,0.7)] transition-all hover:border-amber-200 active:scale-95 disabled:opacity-45"
          >
            <Gift className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </footer>

      {/* Domino Round-End Summary Overlay (shows remaining tiles + earned points before next round toward 101) */}
      {roundSummary && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="domino-round-summary-overlay"
          dir="rtl"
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

            {/* Round Winner Banner */}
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

            {/* Per-player remaining tiles & score progress */}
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

                    {/* Progress bar toward target score (e.g., 101) */}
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

                    {/* Remaining Ivory Domino Tiles */}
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
                            className="flex h-[26px] w-[46px] shrink-0 items-center justify-between overflow-hidden rounded-[6px] border border-[#fffaf0]/90 bg-[linear-gradient(155deg,#fffdf8_0%,#f1e4cb_75%,#dccaa7_100%)] shadow-[0_2px_0_#9b8255,0_4px_8px_rgba(0,0,0,0.45)]"
                          >
                            <div className="h-full w-1/2 p-[2px]">
                              <PipFace value={clampPip(tile.a)} small />
                            </div>
                            <span className="h-[76%] w-px bg-[#8f7443]/60" />
                            <div className="h-full w-1/2 p-[2px]">
                              <PipFace value={clampPip(tile.b)} small />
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
