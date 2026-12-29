import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MessageCircle,
  Mic,
  MicOff,
  Settings,
  Users,
  Volume2,
  VolumeX,
  LogOut,
  EyeOff,
  Crown,
  Sparkles,
  Swords,
  X,
  RotateCcw,
} from 'lucide-react';
import mapData from './map.json';
import type {
  ShadowColor,
  ShadowLegalMove,
  ShadowMapBridge,
  ShadowMapDefinition,
  ShadowMapHome,
  ShadowMapNode,
  ShadowPiece,
  ShadowThreadsState,
} from './engine.ts';
import type { RoomGamePlayer, RoomGameState, UserProfile } from '../../src/types';

const MAP = mapData as unknown as ShadowMapDefinition;

const NODE_MAP = new Map<string, ShadowMapNode>();
for (const n of MAP.nodes) {
  NODE_MAP.set(n.id, n);
}

const COLOR_THEME: Record<
  ShadowColor,
  {
    label: string;
    primary: string;
    light: string;
    dark: string;
    border: string;
    glow: string;
    text: string;
    discFill: string;
    discStroke: string;
    homeBg: string;
    homeOuter: string;
    swirl: string;
  }
> = {
  green: {
    label: 'البيت الأخضر',
    primary: '#32964f',
    light: '#74d68c',
    dark: '#184d27',
    border: '#5ec97a',
    glow: 'rgba(74, 222, 128, 0.55)',
    text: '#7ae896',
    discFill: 'url(#stDiscGreen)',
    discStroke: '#a7f3c0',
    homeBg: 'radial-gradient(circle at 32% 28%, #5ac873 0%, #2b8345 55%, #164926 100%)',
    homeOuter: '#3aa85a',
    swirl: '#3aa85a',
  },
  blue: {
    label: 'البيت الأزرق',
    primary: '#2c76b8',
    light: '#74c1ff',
    dark: '#123659',
    border: '#5eb0f5',
    glow: 'rgba(96, 165, 250, 0.55)',
    text: '#7ec8ff',
    discFill: 'url(#stDiscBlue)',
    discStroke: '#bae6fd',
    homeBg: 'radial-gradient(circle at 32% 28%, #63b5f6 0%, #2a6fae 55%, #143b61 100%)',
    homeOuter: '#4396db',
    swirl: '#4396db',
  },
  red: {
    label: 'البيت الأحمر',
    primary: '#bd3b3b',
    light: '#f47b7b',
    dark: '#571515',
    border: '#eb6c6c',
    glow: 'rgba(248, 113, 113, 0.6)',
    text: '#ff8a8a',
    discFill: 'url(#stDiscRed)',
    discStroke: '#fecaca',
    homeBg: 'radial-gradient(circle at 32% 28%, #ef7373 0%, #b53434 55%, #5c1616 100%)',
    homeOuter: '#d95757',
    swirl: '#d95757',
  },
  yellow: {
    label: 'البيت الذهبي',
    primary: '#c99b32',
    light: '#fce086',
    dark: '#5f420e',
    border: '#f0ca63',
    glow: 'rgba(251, 191, 36, 0.6)',
    text: '#f5d273',
    discFill: 'url(#stDiscYellow)',
    discStroke: '#fef3c7',
    homeBg: 'radial-gradient(circle at 32% 28%, #fae08b 0%, #c69732 55%, #654810 100%)',
    homeOuter: '#e0b84f',
    swirl: '#e0b84f',
  },
};

function makeActionId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function getArcPath(
  cx: number,
  cy: number,
  r: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): string {
  const a1 = Math.atan2(y1 - cy, x1 - cx);
  const a2 = Math.atan2(y2 - cy, x2 - cx);
  let delta = a2 - a1;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  const sweepFlag = delta >= 0 ? 1 : 0;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 0 ${sweepFlag} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function buildRingSegments(): Array<{ key: string; ring: number; d: string }> {
  const segments: Array<{ key: string; ring: number; d: string }> = [];
  const seen = new Set<string>();
  const { centerX, centerY } = MAP.viewBox;

  for (const edge of MAP.edges) {
    if (edge.kind !== 'ring') continue;
    const key = edge.from < edge.to ? `${edge.from}|${edge.to}` : `${edge.to}|${edge.from}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const a = NODE_MAP.get(edge.from);
    const b = NODE_MAP.get(edge.to);
    if (!a || !b || a.ring !== b.ring) continue;
    const r = MAP.ringRadii[String(a.ring)];
    if (!r) continue;
    segments.push({
      key,
      ring: a.ring,
      d: getArcPath(centerX, centerY, r, a.x, a.y, b.x, b.y),
    });
  }
  return segments;
}

const RING_SEGMENTS = buildRingSegments();

function getDiePips(val: number): Array<[number, number]> {
  switch (val) {
    case 1:
      return [[50, 50]];
    case 2:
      return [
        [28, 72],
        [72, 28],
      ];
    case 3:
      return [
        [27, 73],
        [50, 50],
        [73, 27],
      ];
    case 4:
      return [
        [28, 28],
        [72, 28],
        [28, 72],
        [72, 72],
      ];
    case 5:
      return [
        [27, 27],
        [73, 27],
        [50, 50],
        [27, 73],
        [73, 73],
      ];
    case 6:
    default:
      return [
        [28, 24],
        [72, 24],
        [28, 50],
        [72, 50],
        [28, 76],
        [72, 76],
      ];
  }
}

function CuteGhostSvg({ className = 'w-6 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 42" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="stGhostBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(255,250,235,0.92)" />
          <stop offset="65%" stopColor="rgba(244,225,180,0.72)" />
          <stop offset="100%" stopColor="rgba(218,184,112,0.38)" />
        </linearGradient>
      </defs>
      <path
        d="M18 3C10.5 3 5 9 5 17.5V35.5C5 37.5 7 38.6 8.6 37.3L11.8 34.8C12.8 34 14.2 34.1 15 35.1L16.7 37.1C17.4 37.9 18.6 37.9 19.3 37.1L21 35.1C21.8 34.1 23.2 34 24.2 34.8L27.4 37.3C29 38.6 31 37.5 31 35.5V17.5C31 9 25.5 3 18 3Z"
        fill="url(#stGhostBody)"
        stroke="rgba(255,248,225,0.85)"
        strokeWidth="1.4"
      />
      <ellipse cx="13.5" cy="17.5" rx="2" ry="2.7" fill="#5e4312" opacity="0.88" />
      <ellipse cx="22.5" cy="17.5" rx="2" ry="2.7" fill="#5e4312" opacity="0.88" />
      <circle cx="14.1" cy="16.6" r="0.65" fill="#fffdf5" />
      <circle cx="23.1" cy="16.6" r="0.65" fill="#fffdf5" />
    </svg>
  );
}

function EyeSigilSvg({ x, y, r = 7.5 }: { x: number; y: number; r?: number }) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <circle r={r + 6} fill="url(#stCloakAura)" opacity="0.85" />
      <circle
        r={r + 1.5}
        fill="#22103f"
        stroke="#c084fc"
        strokeWidth="1.2"
        opacity="0.96"
      />
      <path
        d="M -7.5 0 Q 0 -5.6 7.5 0 Q 0 5.6 -7.5 0 Z"
        fill="#2d1554"
        stroke="#e9d5ff"
        strokeWidth="1.15"
      />
      <circle r="2.7" fill="#d8b4fe" />
      <circle r="1.25" fill="#1e0b3a" />
      <circle cx="-0.9" cy="-0.8" r="0.55" fill="#ffffff" />
    </g>
  );
}

function RoyalDieSvg({
  value,
  rolling,
  canRoll,
}: {
  value: number;
  rolling: boolean;
  canRoll: boolean;
}) {
  const pips = getDiePips(value);
  return (
    <svg
      viewBox="0 0 112 112"
      className={`h-12 w-12 sm:h-[58px] sm:w-[58px] drop-shadow-[0_6px_14px_rgba(0,0,0,0.62)] transition-all duration-300 ${
        rolling
          ? 'scale-110 rotate-[24deg]'
          : canRoll
            ? 'group-hover:scale-105 group-hover:-rotate-3'
            : ''
      }`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="stDieSide" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#c28e2b" />
          <stop offset="55%" stopColor="#8d5e14" />
          <stop offset="100%" stopColor="#593807" />
        </linearGradient>
        <linearGradient id="stDieFace" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff8d6" />
          <stop offset="35%" stopColor="#f8d87b" />
          <stop offset="78%" stopColor="#d99f33" />
          <stop offset="100%" stopColor="#a76e17" />
        </linearGradient>
        <radialGradient id="stDieSpecular" cx="28%" cy="22%" r="60%">
          <stop offset="0%" stopColor="rgba(255,255,255,0.75)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0)" />
        </radialGradient>
        <radialGradient id="stPipGrad" cx="35%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#5c3510" />
          <stop offset="65%" stopColor="#2c1605" />
          <stop offset="100%" stopColor="#140902" />
        </radialGradient>
      </defs>
      {/* 3D bottom extruded thickness */}
      <rect
        x="10"
        y="16"
        width="92"
        height="88"
        rx="20"
        fill="url(#stDieSide)"
        stroke="#633f09"
        strokeWidth="2"
      />
      {/* Main beveled top face */}
      <rect
        x="10"
        y="8"
        width="92"
        height="88"
        rx="20"
        fill="url(#stDieFace)"
        stroke="#fff6cf"
        strokeWidth="3"
      />
      {/* Inner soft recessed frame */}
      <rect
        x="16"
        y="14"
        width="80"
        height="76"
        rx="15"
        fill="none"
        stroke="rgba(255,252,235,0.55)"
        strokeWidth="1.2"
      />
      {/* Glossy top-left sheen */}
      <rect
        x="14"
        y="12"
        width="84"
        height="36"
        rx="16"
        fill="url(#stDieSpecular)"
      />
      {/* Deep recessed royal pips */}
      {pips.map(([px, py], i) => {
        const cx = 10 + (px / 100) * 92;
        const cy = 8 + (py / 100) * 88;
        return (
          <g key={i}>
            <circle cx={cx} cy={cy + 1.2} r="8.4" fill="rgba(255,244,196,0.65)" />
            <circle cx={cx} cy={cy} r="7.8" fill="url(#stPipGrad)" />
            <circle cx={cx - 2.2} cy={cy - 2.2} r="2" fill="rgba(255,232,175,0.35)" />
          </g>
        );
      })}
    </svg>
  );
}

function CenterMandalaSvg({ cx, cy }: { cx: number; cy: number }) {
  const petalAngles = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <g transform={`translate(${cx}, ${cy}) scale(0.88)`}>
      <circle r="48" fill="url(#stCenterGlow)" opacity="0.7" />
      {/* Outer scalloped lotus petals */}
      {petalAngles.map((deg) => (
        <g key={`p-${deg}`} transform={`rotate(${deg})`}>
          <path
            d="M 0 -41 Q 7.5 -32 0 -24 Q -7.5 -32 0 -41 Z"
            fill="rgba(218, 178, 92, 0.28)"
            stroke="#d8ae5e"
            strokeWidth="0.95"
          />
          <circle cx="0" cy="-32" r="1.2" fill="#f7e0a0" opacity="0.8" />
        </g>
      ))}
      {petalAngles.map((deg) => (
        <g key={`s-${deg}`} transform={`rotate(${deg + 15})`}>
          <path
            d="M 0 -36 L 3.8 -28 L 0 -24 L -3.8 -28 Z"
            fill="none"
            stroke="#c89a47"
            strokeWidth="0.85"
            opacity="0.85"
          />
        </g>
      ))}
      {/* Golden Sanctuary Medallion */}
      <circle
        r="27"
        fill="url(#stCenterGold)"
        stroke="#fbe6aa"
        strokeWidth="2.2"
        filter="url(#stGoldDrop)"
      />
      <circle r="23.5" fill="none" stroke="#8a5e18" strokeWidth="0.9" opacity="0.55" />
      <circle r="21.5" fill="none" stroke="#fff2c2" strokeWidth="0.65" opacity="0.7" />
      <text
        y="-3"
        textAnchor="middle"
        fill="#3b2306"
        fontSize="10.2"
        fontWeight="900"
        fontFamily="inherit"
      >
        الملاذ
      </text>
      <text
        y="10.5"
        textAnchor="middle"
        fill="#3b2306"
        fontSize="9.8"
        fontWeight="900"
        fontFamily="inherit"
      >
        الأخير
      </text>
    </g>
  );
}

export interface ShadowThreadsBoardProps {
  game: RoomGameState;
  currentUser: UserProfile;
  isSpectating?: boolean;
  wsReady?: boolean;
  busy?: boolean;
  errorMsg?: string;
  micActive?: boolean;
  micEnabled?: boolean;
  isDeafened?: boolean;
  canToggleDeafen?: boolean;
  activeSpeakerUids?: string[];
  agoraHasActiveSpeaker?: boolean;
  unreadChatCount?: number;
  hasChatHandler?: boolean;
  onPerformAction: (
    gameId: string,
    action: Record<string, unknown>
  ) => Promise<{ ok: boolean; error?: string }>;
  onToggleMic?: () => void;
  onToggleDeafen?: () => void;
  onToggleChat?: () => void;
  onSelectPlayer?: (player: RoomGamePlayer) => void;
  onPlayAgain?: (finishedGame: RoomGameState) => Promise<void> | void;
  onLeaveRoom: () => void;
}

export const ShadowThreadsBoard: React.FC<ShadowThreadsBoardProps> = ({
  game,
  currentUser,
  isSpectating = false,
  wsReady = true,
  busy = false,
  errorMsg = '',
  micActive = false,
  micEnabled = false,
  isDeafened = false,
  canToggleDeafen = false,
  activeSpeakerUids = [],
  agoraHasActiveSpeaker = false,
  unreadChatCount = 0,
  hasChatHandler = false,
  onPerformAction,
  onToggleMic,
  onToggleDeafen,
  onToggleChat,
  onSelectPlayer,
  onPlayAgain,
  onLeaveRoom,
}) => {
  const st = game.state as unknown as ShadowThreadsState;
  const playersMeta = st.playersMeta ?? {};
  const myUid = currentUser.uid;
  const amInGame = !isSpectating && game.players.some((p) => p.uid === myUid);
  const isMyTurn =
    amInGame && game.status === 'playing' && game.currentTurnUid === myUid;

  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [rollingVisual, setRollingVisual] = useState(false);
  const [displayDieValue, setDisplayDieValue] = useState<number>(st.lastRoll ?? 3);
  const [actionBusy, setActionBusy] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(15);
  const [timerProgress, setTimerProgress] = useState<number>(1);
  const [eatBanner, setEatBanner] = useState<{
    id: string;
    nodeId: string;
    text: string;
    brokeCloak: boolean;
  } | null>(null);
  const [cloakToast, setCloakToast] = useState<string | null>(null);
  const lastEatIdRef = useRef<string | null>(st.lastEatEvent?.id ?? null);
  const lastCloakTsRef = useRef<number>(st.lastCloakEvent?.createdAt ?? 0);

  const localInFlightRef = useRef(false);

  const playerByColor = useMemo(() => {
    const map = new Map<ShadowColor, RoomGamePlayer>();
    for (const p of game.players) {
      const c =
        playersMeta[p.uid]?.color ??
        st.playerColors?.[p.uid] ??
        (['green', 'blue', 'red', 'yellow'][p.seat % 4] as ShadowColor);
      map.set(c, p);
    }
    return map;
  }, [game.players, playersMeta, st.playerColors]);

  const legalMoves: ShadowLegalMove[] = useMemo(
    () => (isMyTurn && st.phase === 'awaiting_move' ? st.legalMoves ?? [] : []),
    [isMyTurn, st.phase, st.legalMoves]
  );

  // Auto-select first movable piece when entering awaiting_move
  useEffect(() => {
    if (!isMyTurn || st.phase !== 'awaiting_move' || legalMoves.length === 0) {
      setSelectedPieceId(null);
      return;
    }
    const stillValid = legalMoves.some((m) => m.pieceId === selectedPieceId);
    if (!stillValid) {
      setSelectedPieceId(legalMoves[0].pieceId);
    }
  }, [isMyTurn, st.phase, legalMoves, selectedPieceId]);

  // Skew-free countdown ring synchronized to server turnDeadlineAt
  useEffect(() => {
    if (game.status !== 'playing' || !st.turnDeadlineAt) {
      setSecondsLeft(15);
      setTimerProgress(1);
      return;
    }
    const duration = Math.max(1000, Number(st.turnDurationMs) || 15_000);
    const update = () => {
      const remMs = Math.max(0, st.turnDeadlineAt - Date.now());
      setSecondsLeft(Math.ceil(remMs / 1000));
      setTimerProgress(Math.max(0, Math.min(1, remMs / duration)));
    };
    update();
    const id = window.setInterval(update, 200);
    return () => window.clearInterval(id);
  }, [game.status, st.turnDeadlineAt, st.turnDurationMs, game.currentTurnUid, st.phase]);

  // Flash eat/cloak-break visual alert
  useEffect(() => {
    const evt = st.lastEatEvent;
    if (!evt || evt.id === lastEatIdRef.current) return;
    lastEatIdRef.current = evt.id;
    setEatBanner({
      id: evt.id,
      nodeId: evt.nodeId,
      text: evt.brokeCloak
        ? `تم أكل قطعة ${evt.victimName} وكُسر الاختفاء!`
        : `أكل ${evt.attackerName} قطعة ${evt.victimName}!`,
      brokeCloak: evt.brokeCloak,
    });
    const timer = window.setTimeout(() => setEatBanner(null), 3200);
    return () => window.clearTimeout(timer);
  }, [st.lastEatEvent]);

  // Flash cloak activation toast
  useEffect(() => {
    const ce = st.lastCloakEvent;
    if (!ce || ce.createdAt === lastCloakTsRef.current) return;
    lastCloakTsRef.current = ce.createdAt;
    setCloakToast(`اختفت قطع ${ce.name} الثلاث لمدة ${ce.rolls} رميات!`);
    const timer = window.setTimeout(() => setCloakToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [st.lastCloakEvent]);

  // Trigger brief die tumble & face-cycling animation when a new roll happens
  useEffect(() => {
    if (st.lastRoll == null) {
      setDisplayDieValue(3);
      return;
    }
    setRollingVisual(true);
    let step = 0;
    const cycleId = window.setInterval(() => {
      step += 1;
      setDisplayDieValue(((st.lastRoll! + step * 2) % 6) + 1);
    }, 65);
    const stopId = window.setTimeout(() => {
      window.clearInterval(cycleId);
      setDisplayDieValue(st.lastRoll!);
      setRollingVisual(false);
    }, 360);
    return () => {
      window.clearInterval(cycleId);
      window.clearTimeout(stopId);
    };
  }, [st.lastRoll, st.roundRollCount]);

  const sendShadowAction = async (payload: Record<string, unknown>) => {
    if (localInFlightRef.current || busy || !wsReady) return;
    localInFlightRef.current = true;
    setActionBusy(true);
    try {
      await onPerformAction(game.id, {
        ...payload,
        actionId: makeActionId('st'),
      });
    } finally {
      localInFlightRef.current = false;
      setActionBusy(false);
    }
  };

  const handleRollDice = () => {
    if (!isMyTurn || st.phase !== 'awaiting_roll' || game.status !== 'playing') return;
    void sendShadowAction({ type: 'roll' });
  };

  const handleChooseMove = (move: ShadowLegalMove) => {
    if (!isMyTurn || st.phase !== 'awaiting_move' || game.status !== 'playing') return;
    void sendShadowAction({
      type: 'move',
      pieceId: move.pieceId,
      targetNodeId: move.targetNodeId,
    });
  };

  const myCloakRolls = playersMeta[myUid]?.cloakRollsRemaining ?? st.playerCloakRollsRemaining?.[myUid] ?? 0;
  const currentTurnPlayer = game.players.find((p) => p.uid === game.currentTurnUid) ?? null;
  const winnerPlayer = game.winnerUid
    ? game.players.find((p) => p.uid === game.winnerUid) ?? null
    : null;

  const myLegalMovesForSelected = useMemo(
    () => (selectedPieceId ? legalMoves.filter((m) => m.pieceId === selectedPieceId) : []),
    [legalMoves, selectedPieceId]
  );

  const primaryHighlightMoves = myLegalMovesForSelected.length > 0 ? myLegalMovesForSelected : legalMoves;
  const legalTargetSet = useMemo(
    () => new Set(primaryHighlightMoves.map((m) => m.targetNodeId)),
    [primaryHighlightMoves]
  );
  const movablePieceIds = useMemo(() => new Set(legalMoves.map((m) => m.pieceId)), [legalMoves]);

  // Build glowing path segments (curved arcs along rings, beams across bridges)
  const highlightedPathSegments = useMemo(() => {
    const segs: Array<{
      key: string;
      from: ShadowMapNode;
      to: ShadowMapNode;
      isBridge: boolean;
      d: string;
    }> = [];
    const seen = new Set<string>();
    const pathsToDraw =
      myLegalMovesForSelected.length > 0
        ? myLegalMovesForSelected.map((m) => m.path)
        : st.lastMovePath && game.status === 'playing'
          ? [st.lastMovePath]
          : [];

    for (const path of pathsToDraw) {
      for (let i = 0; i < path.length - 1; i++) {
        const a = NODE_MAP.get(path[i]);
        const b = NODE_MAP.get(path[i + 1]);
        if (!a || !b) continue;
        const key = `${a.id}->${b.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const isBridge = a.ring !== b.ring;
        const r = !isBridge ? MAP.ringRadii[String(a.ring)] : 0;
        const d =
          !isBridge && r
            ? getArcPath(MAP.viewBox.centerX, MAP.viewBox.centerY, r, a.x, a.y, b.x, b.y)
            : `M ${a.x} ${a.y} L ${b.x} ${b.y}`;
        segs.push({ key, from: a, to: b, isBridge, d });
      }
    }
    return segs;
  }, [myLegalMovesForSelected, st.lastMovePath, game.status]);

  // Gather visible on-board pieces grouped by nodeId
  const piecesByNode = useMemo(() => {
    const map = new Map<string, ShadowPiece[]>();
    for (const [uid, pieces] of Object.entries(st.piecesByUid ?? {})) {
      const isCloaked =
        (playersMeta[uid]?.cloakRollsRemaining ?? st.playerCloakRollsRemaining?.[uid] ?? 0) > 0;
      for (const pc of pieces) {
        if (pc.location !== 'onBoard' || !pc.nodeId) continue;
        // Double-safety on client too (server already strips opponents' cloaked nodeId)
        if (isCloaked && uid !== myUid && game.status !== 'finished') continue;
        const list = map.get(pc.nodeId) ?? [];
        list.push(pc);
        map.set(pc.nodeId, list);
      }
    }
    return map;
  }, [st.piecesByUid, playersMeta, st.playerCloakRollsRemaining, myUid, game.status]);

  const cloakNodeSet = useMemo(() => new Set(st.cloakNodeIds ?? []), [st.cloakNodeIds]);

  const statusText = useMemo(() => {
    if (game.status === 'finished') {
      return winnerPlayer
        ? `فاز ${winnerPlayer.displayName} (3/3 في الملاذ الأخير)`
        : 'انتهت المباراة';
    }
    if (isSpectating) {
      return currentTurnPlayer ? `دور ${currentTurnPlayer.displayName} (مشاهدة مباشرة)` : 'مشاهدة مباشرة';
    }
    if (isMyTurn) {
      if (st.phase === 'awaiting_move') {
        return `دورك - اختر قطعة للتحرك (${st.lastRoll ?? ''})`;
      }
      if (myCloakRolls > 0) {
        return `دورك (مختفي ×${myCloakRolls}) - تقدم بحذر`;
      }
      return 'دورك - تقدم بحذر';
    }
    if (currentTurnPlayer) {
      const turnCloak = playersMeta[currentTurnPlayer.uid]?.cloakRollsRemaining ?? 0;
      if (turnCloak > 0) {
        return `دور ${currentTurnPlayer.displayName} • مختفي (${turnCloak})`;
      }
      return `دور ${currentTurnPlayer.displayName} - انتظر`;
    }
    return 'بانتظار اللاعبين';
  }, [game.status, winnerPlayer, isSpectating, isMyTurn, st.phase, st.lastRoll, myCloakRolls, currentTurnPlayer, playersMeta]);

  const badgeNumber = useMemo(() => {
    if (myCloakRolls > 0) return myCloakRolls;
    if (typeof st.lastRoll === 'number' && st.lastRoll > 0) return st.lastRoll;
    return st.roundRollCount > 0 ? st.roundRollCount : 3;
  }, [myCloakRolls, st.lastRoll, st.roundRollCount]);

  const formattedTimer = `0:${String(Math.max(0, secondsLeft)).padStart(2, '0')}`;
  const timerDashOffset = 113.1 * (1 - timerProgress);
  const canRollNow = isMyTurn && st.phase === 'awaiting_roll' && game.status === 'playing' && !busy && !actionBusy;
  const activeSpeakerSet = useMemo(() => new Set(activeSpeakerUids), [activeSpeakerUids]);
  const anySpeaking = activeSpeakerUids.length > 0 || agoraHasActiveSpeaker || micActive;

  const renderHomeMedallion = (color: ShadowColor) => {
    const homeDef: ShadowMapHome = MAP.homes[color];
    const theme = COLOR_THEME[color];
    const player = playerByColor.get(color) ?? null;
    const meta = player ? playersMeta[player.uid] : null;
    const playerPieces = player ? st.piecesByUid?.[player.uid] ?? [] : [];
    const inHomeCount = meta?.inHomeCount ?? playerPieces.filter((p) => p.location === 'inHome').length;
    const finishedCount = meta?.finishedCount ?? playerPieces.filter((p) => p.location === 'finished').length;
    const cloakRolls =
      meta?.cloakRollsRemaining ??
      (player ? st.playerCloakRollsRemaining?.[player.uid] ?? 0 : 0);
    const isCloaked = Boolean(player && cloakRolls > 0 && game.status !== 'finished');
    const isTurnHere = Boolean(player && game.status === 'playing' && game.currentTurnUid === player.uid);

    const movableHomePiece =
      player?.uid === myUid
        ? playerPieces.find((p) => p.location === 'inHome' && movablePieceIds.has(p.id))
        : null;

    const isRight = homeDef.corner === 'top-right' || homeDef.corner === 'bottom-right';
    const isBottom = homeDef.corner === 'bottom-left' || homeDef.corner === 'bottom-right';

    return (
      <div
        key={color}
        data-testid={`shadow-home-${color}`}
        className={`flex flex-col items-center gap-0.5 ${
          isBottom ? 'flex-col-reverse' : ''
        } ${!player ? 'opacity-45' : ''}`}
      >
        <div className="flex items-center gap-1">
          <span
            className="text-[11px] sm:text-xs font-extrabold tracking-tight drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]"
            style={{ color: theme.text }}
          >
            {theme.label}
          </span>
          {player && finishedCount > 0 && (
            <span className="font-mono-num rounded-full border border-amber-300/60 bg-amber-500/20 px-1.5 py-0 text-[9px] font-black text-amber-200">
              {finishedCount}/3
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            if (movableHomePiece) {
              setSelectedPieceId(movableHomePiece.id);
              const moves = legalMoves.filter((m) => m.pieceId === movableHomePiece.id);
              if (moves.length === 1) {
                handleChooseMove(moves[0]);
              }
            } else if (player && onSelectPlayer) {
              onSelectPlayer(player);
            }
          }}
          aria-label={`${theme.label}${player ? ` - ${player.displayName}` : ''}`}
          className={`relative flex h-[52px] w-[52px] sm:h-[60px] sm:w-[60px] items-center justify-center rounded-full transition-transform active:scale-95 ${
            isTurnHere ? 'ring-2 ring-amber-300 ring-offset-2 ring-offset-[#16072d]' : ''
          } ${movableHomePiece ? 'animate-pulse cursor-pointer' : 'cursor-pointer'}`}
          style={{
            background: theme.homeBg,
            boxShadow: isCloaked
              ? `0 0 20px ${theme.glow}, inset 0 2px 6px rgba(255,255,255,0.42)`
              : `0 6px 18px rgba(0,0,0,0.6), inset 0 2px 6px rgba(255,255,255,0.35), 0 0 12px ${
                  isTurnHere ? theme.glow : 'rgba(0,0,0,0)'
                }`,
            border: `2.5px solid ${theme.border}`,
          }}
        >
          {/* Decorative inner ring */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-[4px] rounded-full border border-white/30"
          />

          {/* Decorative corner swirl connector pointer toward board */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-3 w-3 rotate-45 rounded-[2px]"
            style={{
              background: theme.homeOuter,
              opacity: 0.9,
              [isRight ? 'left' : 'right']: '-5px',
              [isBottom ? 'top' : 'bottom']: '-1px',
            }}
          />

          {isCloaked ? (
            <div className="relative z-10 flex flex-col items-center justify-center">
              <div className="flex items-center justify-center -mb-1.5">
                <CuteGhostSvg className="h-[26px] w-[22px] sm:h-[30px] sm:w-[25px] drop-shadow-[0_2px_5px_rgba(0,0,0,0.35)]" />
              </div>
              <div className="flex items-center justify-center gap-0.5">
                <CuteGhostSvg className="h-[24px] w-[20px] sm:h-[28px] sm:w-[23px] drop-shadow-[0_2px_5px_rgba(0,0,0,0.35)]" />
                <CuteGhostSvg className="h-[24px] w-[20px] sm:h-[28px] sm:w-[23px] drop-shadow-[0_2px_5px_rgba(0,0,0,0.35)]" />
              </div>
            </div>
          ) : (
            <div className="relative z-10 flex flex-wrap items-center justify-center gap-1 p-1.5">
              {Array.from({ length: Math.min(3, Math.max(0, player ? inHomeCount : 3)) }, (_, i) => (
                <span
                  key={i}
                  className="h-[14px] w-[14px] sm:h-[17px] sm:w-[17px] rounded-full border border-white/60 shadow-[inset_0_2px_4px_rgba(255,255,255,0.45),0_2px_4px_rgba(0,0,0,0.45)]"
                  style={{
                    background: `radial-gradient(circle at 35% 30%, ${theme.light}, ${theme.primary} 62%, ${theme.dark} 100%)`,
                  }}
                />
              ))}
              {player && inHomeCount === 0 && (
                <span className="text-[10px] font-black text-white/85 drop-shadow">
                  {finishedCount === 3 ? '★ 3/3' : 'بالرقعة'}
                </span>
              )}
            </div>
          )}

          {/* Cloak countdown badge (like "3" on the golden home in the mockup) */}
          {isCloaked && (
            <span
              data-testid={`shadow-cloak-badge-${color}`}
              className="font-mono-num absolute -bottom-1.5 -right-1 z-20 flex h-6 w-6 items-center justify-center rounded-full border border-amber-300/75 bg-[#231040] text-xs font-black text-amber-100 shadow-[0_2px_8px_rgba(0,0,0,0.7)]"
            >
              {cloakRolls}
            </span>
          )}
        </button>

        {/* Subtle seated player name tag */}
        {player && (
          <span className="max-w-[74px] truncate text-[9.5px] font-bold text-purple-100/80">
            {player.displayName}
          </span>
        )}
      </div>
    );
  };

  return (
    <div
      dir="rtl"
      data-testid="shadow-threads-board"
      className="relative flex h-[100dvh] w-full flex-col overflow-hidden select-none text-amber-100"
      style={{
        background:
          'radial-gradient(circle at 50% 42%, #2c1456 0%, #1d0c3a 42%, #130628 76%, #0b031a 100%)',
      }}
    >
      {/* Subtle Cosmic Constellation Background SVG */}
      <svg
        aria-hidden="true"
        viewBox="0 0 400 780"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-45"
      >
        {/* Upper-right constellation */}
        <g stroke="#d8ae5e" strokeWidth="0.45" opacity="0.55">
          <line x1="255" y1="60" x2="310" y2="95" />
          <line x1="310" y1="95" x2="355" y2="70" />
          <line x1="310" y1="95" x2="325" y2="145" />
          <line x1="355" y1="70" x2="388" y2="120" />
          <line x1="280" y1="125" x2="310" y2="95" />
        </g>
        {/* Lower-left constellation */}
        <g stroke="#d8ae5e" strokeWidth="0.45" opacity="0.48">
          <line x1="18" y1="615" x2="72" y2="652" />
          <line x1="72" y1="652" x2="45" y2="708" />
          <line x1="72" y1="652" x2="128" y2="682" />
          <line x1="128" y1="682" x2="96" y2="742" />
        </g>
        {[
          [255, 60, 1.3], [310, 95, 1.8], [355, 70, 1.2], [325, 145, 1.5], [388, 120, 1.1],
          [280, 125, 1.2], [45, 110, 1.1], [82, 85, 0.9], [18, 615, 1.4], [72, 652, 1.9],
          [45, 708, 1.3], [128, 682, 1.4], [96, 742, 1.1], [350, 625, 1.2], [315, 668, 1.0],
          [372, 695, 1.4], [190, 88, 0.8], [225, 64, 1.0], [160, 725, 0.9], [285, 720, 1.2],
        ].map(([cx, cy, r], i) => (
          <circle key={i} cx={cx} cy={cy} r={r} fill="#fde6a4" opacity={0.45 + (i % 3) * 0.2} />
        ))}
      </svg>

      {/* Outer Ornamental Gold Border Frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-2 inset-y-[54px] z-[1] rounded-[2px] border border-amber-300/25"
      >
        <span className="absolute -top-[3px] -right-[3px] h-2 w-2 rotate-45 border border-amber-300/55 bg-[#1b0b36]" />
        <span className="absolute -top-[3px] -left-[3px] h-2 w-2 rotate-45 border border-amber-300/55 bg-[#1b0b36]" />
        <span className="absolute -bottom-[3px] -right-[3px] h-2 w-2 rotate-45 border border-amber-300/55 bg-[#1b0b36]" />
        <span className="absolute -bottom-[3px] -left-[3px] h-2 w-2 rotate-45 border border-amber-300/55 bg-[#1b0b36]" />
      </div>

      {/* Top Bar matching mockup: [صوتنا]  [خيوط الظل]  [players | settings] */}
      <header className="relative z-20 mx-auto flex w-full max-w-[460px] shrink-0 items-center justify-between gap-2 border-b border-amber-300/35 bg-[#1a0a36]/75 px-3 pt-[max(0.55rem,env(safe-area-inset-top))] pb-2 backdrop-blur-sm">
        {/* Player count pill + Settings button */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="إعدادات اللعبة"
            data-testid="shadow-settings-btn"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-amber-300/55 bg-[#2a1252]/90 text-amber-200 shadow-inner transition-transform hover:border-amber-200 active:scale-95"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </button>
          <div className="inline-flex h-9 items-center gap-1.5 rounded-full border border-amber-300/45 bg-[#2a1252]/90 px-2.5 text-xs font-extrabold text-amber-100">
            <Users className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span className="font-mono-num">{game.players.length}</span>
          </div>
        </div>

        {/* Center Gold Ornate Title */}
        <h1
          className="font-display text-[22px] sm:text-[26px] font-black tracking-wide leading-none drop-shadow-[0_2px_10px_rgba(245,198,84,0.35)]"
          style={{
            background: 'linear-gradient(180deg, #fff1ba 0%, #e5b755 58%, #b98229 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}
        >
          خيوط الظل
        </h1>

        {/* Sawtna Soundwave Pill (click to exit/minimize) */}
        <button
          type="button"
          onClick={onLeaveRoom}
          aria-label="العودة إلى صوتنا"
          data-testid="shadow-exit-btn"
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-amber-300/50 bg-[#2a1252]/90 px-3 text-xs font-extrabold text-amber-100 transition-transform hover:border-amber-200 active:scale-95"
        >
          <span>صوتنا</span>
          <span className="flex items-center gap-[2px]" aria-hidden="true">
            <span className="h-2 w-[2px] rounded-full bg-amber-300/75" />
            <span className="h-3.5 w-[2px] rounded-full bg-amber-200" />
            <span className="h-2.5 w-[2px] rounded-full bg-amber-300/90" />
          </span>
        </button>
      </header>

      {/* Main Scroll-Free Vertical Stage */}
      <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-[460px] flex-1 flex-col items-center justify-between px-2.5 pt-2 pb-[max(0.55rem,env(safe-area-inset-bottom))]">
        {/* Turn Status Ribbon */}
        <div className="relative flex w-full flex-col items-center gap-1 shrink-0">
          {!wsReady && (
            <div className="rounded-full border border-amber-400/50 bg-amber-950/90 px-3 py-0.5 text-[10px] font-bold text-amber-200">
              جاري إعادة الاتصال بالمباراة...
            </div>
          )}
          <div
            data-testid="shadow-turn-banner"
            className="flex min-w-[230px] max-w-[92%] items-center justify-center gap-2 border-y border-amber-300/35 bg-gradient-to-r from-transparent via-[#361868]/90 to-transparent px-6 py-1 text-center"
          >
            {myCloakRolls > 0 && isMyTurn && (
              <EyeOff className="h-3.5 w-3.5 shrink-0 text-purple-300" aria-hidden="true" />
            )}
            <span className="truncate text-sm sm:text-[15px] font-extrabold text-amber-100 drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)]">
              {statusText}
            </span>
          </div>

          {/* Eat / Cloak-Break / Error Alert */}
          {(eatBanner || cloakToast || errorMsg) && (
            <div
              data-testid={eatBanner ? 'shadow-eat-banner' : undefined}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[11px] font-extrabold shadow-lg ${
                eatBanner
                  ? eatBanner.brokeCloak
                    ? 'border-rose-300/80 bg-rose-900/90 text-rose-100 animate-pulse'
                    : 'border-amber-300/75 bg-amber-900/90 text-amber-100'
                  : cloakToast
                    ? 'border-purple-300/75 bg-purple-950/95 text-purple-100'
                    : 'border-rose-400/60 bg-rose-950/90 text-rose-200'
              }`}
            >
              {eatBanner ? (
                <Swords className="h-3.5 w-3.5 shrink-0" />
              ) : cloakToast ? (
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-purple-300" />
              ) : null}
              <span className="truncate">
                {eatBanner?.text || cloakToast || errorMsg}
              </span>
            </div>
          )}
        </div>

        {/* Center Board Zone with 4 Corner Homes framing the enlarged 5-ring chain board */}
        <div className="relative flex w-full flex-1 min-h-0 flex-col items-center justify-center">
          <div className="relative flex w-full max-w-[440px] aspect-[1/1.02] flex-col items-center justify-center">
            {/* Top Row Corner Homes: GREEN top-left, BLUE top-right */}
            <div
              dir="ltr"
              className="pointer-events-none absolute inset-x-0 -top-1 z-20 flex items-start justify-between px-0.5"
            >
              <div className="pointer-events-auto">{renderHomeMedallion('green')}</div>
              <div className="pointer-events-auto">{renderHomeMedallion('blue')}</div>
            </div>

            {/* SVG Circular 5-Ring Labyrinth Board (enlarged golden chains) */}
            <svg
              viewBox="0 0 440 440"
              className="relative z-10 h-[97%] w-[97%] max-h-[428px] max-w-[428px] overflow-visible drop-shadow-[0_14px_38px_rgba(0,0,0,0.72)]"
              role="img"
              aria-label="لوحة لعبة خيوط الظل"
            >
              <defs>
                <radialGradient id="stBoardPlate" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#351961" />
                  <stop offset="55%" stopColor="#251047" />
                  <stop offset="100%" stopColor="#160830" />
                </radialGradient>
                <radialGradient id="stNodePurple" cx="35%" cy="28%" r="70%">
                  <stop offset="0%" stopColor="#b07be8" />
                  <stop offset="48%" stopColor="#6c3ca3" />
                  <stop offset="100%" stopColor="#381b5e" />
                </radialGradient>
                <radialGradient id="stCloakAura" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="rgba(216,180,254,0.85)" />
                  <stop offset="50%" stopColor="rgba(168,85,247,0.45)" />
                  <stop offset="100%" stopColor="rgba(126,34,206,0)" />
                </radialGradient>
                <radialGradient id="stCenterGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="rgba(254,230,138,0.85)" />
                  <stop offset="60%" stopColor="rgba(217,164,65,0.3)" />
                  <stop offset="100%" stopColor="rgba(217,164,65,0)" />
                </radialGradient>
                <radialGradient id="stCenterGold" cx="35%" cy="28%" r="72%">
                  <stop offset="0%" stopColor="#fff4c4" />
                  <stop offset="52%" stopColor="#e8bf62" />
                  <stop offset="100%" stopColor="#9e6d1d" />
                </radialGradient>
                <radialGradient id="stDiscGreen" cx="35%" cy="28%" r="70%">
                  <stop offset="0%" stopColor="#86efac" />
                  <stop offset="55%" stopColor="#2f9e4f" />
                  <stop offset="100%" stopColor="#14532d" />
                </radialGradient>
                <radialGradient id="stDiscBlue" cx="35%" cy="28%" r="70%">
                  <stop offset="0%" stopColor="#93c5fd" />
                  <stop offset="55%" stopColor="#2b75b8" />
                  <stop offset="100%" stopColor="#123a63" />
                </radialGradient>
                <radialGradient id="stDiscRed" cx="35%" cy="28%" r="70%">
                  <stop offset="0%" stopColor="#fca5a5" />
                  <stop offset="55%" stopColor="#c73636" />
                  <stop offset="100%" stopColor="#651616" />
                </radialGradient>
                <radialGradient id="stDiscYellow" cx="35%" cy="28%" r="70%">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="55%" stopColor="#d49e2a" />
                  <stop offset="100%" stopColor="#6b480e" />
                </radialGradient>
                <radialGradient id="stDiscGhost" cx="35%" cy="28%" r="70%">
                  <stop offset="0%" stopColor="rgba(255,255,255,0.9)" />
                  <stop offset="55%" stopColor="rgba(216,180,254,0.62)" />
                  <stop offset="100%" stopColor="rgba(88,28,135,0.45)" />
                </radialGradient>
                <linearGradient id="stGoldLine" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fce7a2" />
                  <stop offset="50%" stopColor="#d4a44d" />
                  <stop offset="100%" stopColor="#9b6e24" />
                </linearGradient>
                <filter id="stPathGlow" x="-40%" y="-40%" width="180%" height="180%">
                  <feGaussianBlur stdDeviation="3.8" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <filter id="stGoldDrop" x="-25%" y="-25%" width="150%" height="150%">
                  <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#f5c962" floodOpacity="0.45" />
                </filter>
              </defs>

              {/* Outer Board Disc Plate (5 rings, enlarged) */}
              <circle cx="220" cy="220" r="213" fill="url(#stBoardPlate)" />
              {/* Outer double gold bezel with cardinal diamonds */}
              <circle cx="220" cy="220" r="212" fill="none" stroke="url(#stGoldLine)" strokeWidth="3.6" />
              <circle cx="220" cy="220" r="205.5" fill="none" stroke="#c99b44" strokeWidth="1.2" opacity="0.62" />
              {[
                [220, 8],
                [220, 432],
                [8, 220],
                [432, 220],
              ].map(([dx, dy], idx) => (
                <rect
                  key={idx}
                  x={dx - 4.5}
                  y={dy - 4.5}
                  width="9"
                  height="9"
                  transform={`rotate(45 ${dx} ${dy})`}
                  fill="#241046"
                  stroke="#f3cf7a"
                  strokeWidth="1.4"
                />
              ))}

              {/* Subtle CCW directional chevron indicator at North on outer bezel */}
              <path
                d="M 232 14 L 220 8 L 224 20"
                fill="none"
                stroke="#fde68a"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.72"
              />

              {/* Enlarged Golden Double-Strand Ring Chains (5 Concentric Chains) */}
              {RING_SEGMENTS.map((seg) => (
                <g key={seg.key}>
                  <path d={seg.d} fill="none" stroke="#7d5616" strokeWidth="7.4" opacity="0.48" />
                  <path d={seg.d} fill="none" stroke="url(#stGoldLine)" strokeWidth="3.2" opacity="0.96" />
                  <path
                    d={seg.d}
                    fill="none"
                    stroke="#fff6d1"
                    strokeWidth="1.15"
                    strokeDasharray="8 6"
                    opacity="0.72"
                  />
                </g>
              ))}

              {/* Bottleneck Gold Bridges (5 -> 4 -> 3 -> 2 -> 1) with midpoint gold diamond */}
              {MAP.bridges.map((br: ShadowMapBridge) => {
                const a = NODE_MAP.get(br.from);
                const b = NODE_MAP.get(br.to);
                if (!a || !b) return null;
                const isFinalGate = br.to === MAP.centerNodeId;
                const mx = (a.x + b.x) / 2;
                const my = (a.y + b.y) / 2;
                return (
                  <g key={`${br.from}-${br.to}`}>
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={isFinalGate ? '#f59e0b' : '#8f6520'}
                      strokeWidth={isFinalGate ? 8.5 : 6.8}
                      strokeLinecap="round"
                      opacity={isFinalGate ? 0.65 : 0.52}
                    />
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={isFinalGate ? '#fef08a' : '#f1cb75'}
                      strokeWidth={isFinalGate ? 3.8 : 3.0}
                      strokeLinecap="round"
                    />
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke="#fffbe8"
                      strokeWidth="1.2"
                      strokeDasharray="3.5 4.5"
                      opacity="0.82"
                    />
                    {!isFinalGate && (
                      <rect
                        x={mx - 3}
                        y={my - 3}
                        width="6"
                        height="6"
                        transform={`rotate(45 ${mx} ${my})`}
                        fill="#fde68a"
                        stroke="#784e0d"
                        strokeWidth="0.9"
                      />
                    )}
                  </g>
                );
              })}

              {/* Highlighted Glowing CCW Move Path (curved arcs + bridge jumps) */}
              {highlightedPathSegments.map((seg) => (
                <g key={seg.key} filter="url(#stPathGlow)">
                  <path
                    d={seg.d}
                    fill="none"
                    stroke={seg.isBridge ? '#fb923c' : '#facc15'}
                    strokeWidth={seg.isBridge ? 10 : 9}
                    strokeLinecap="round"
                    opacity="0.58"
                  />
                  <path
                    d={seg.d}
                    fill="none"
                    stroke="#fffbeb"
                    strokeWidth="3.6"
                    strokeLinecap="round"
                    opacity="0.96"
                  />
                </g>
              ))}

              {/* Center Sanctuary Golden Mandala */}
              <g
                onClick={() => {
                  const centerMove = primaryHighlightMoves.find(
                    (m) => m.targetNodeId === MAP.centerNodeId
                  );
                  if (centerMove) handleChooseMove(centerMove);
                }}
                className={legalTargetSet.has(MAP.centerNodeId) ? 'cursor-pointer' : ''}
              >
                <CenterMandalaSvg cx={220} cy={220} />
                {legalTargetSet.has(MAP.centerNodeId) && (
                  <circle
                    cx="220"
                    cy="220"
                    r="34"
                    fill="none"
                    stroke="#fef08a"
                    strokeWidth="3"
                    strokeDasharray="8 4"
                    className="animate-spin"
                    style={{ transformOrigin: '220px 220px', animationDuration: '5s' }}
                  />
                )}
              </g>

              {/* Playable Ring Nodes */}
              {MAP.nodes
                .filter((n) => !n.isCenter)
                .map((node) => {
                  const isCloakNode = cloakNodeSet.has(node.id);
                  const isTarget = legalTargetSet.has(node.id);
                  const moveToHere =
                    primaryHighlightMoves.find((m) => m.targetNodeId === node.id) ??
                    legalMoves.find((m) => m.targetNodeId === node.id);
                  const nodePieces = piecesByNode.get(node.id) ?? [];
                  const isEatFlash = eatBanner?.nodeId === node.id;
                  const nodeRadius = node.ring === 4 ? 11.2 : node.ring === 3 ? 11.8 : 12.6;
                  const isBridgeSource = MAP.bridges.some((br) => br.from === node.id);

                  return (
                    <g
                      key={node.id}
                      data-testid={`shadow-node-${node.id}`}
                      onClick={() => {
                        if (isMyTurn && st.phase === 'awaiting_move') {
                          // If clicking one of my own movable pieces on this node, select it
                          const myMovableHere = nodePieces.find(
                            (p) => p.ownerUid === myUid && movablePieceIds.has(p.id)
                          );
                          if (moveToHere && isTarget) {
                            handleChooseMove(moveToHere);
                            return;
                          }
                          if (myMovableHere) {
                            setSelectedPieceId(myMovableHere.id);
                            return;
                          }
                          if (moveToHere) {
                            handleChooseMove(moveToHere);
                          }
                        }
                      }}
                      className={
                        isTarget || nodePieces.some((p) => p.ownerUid === myUid && movablePieceIds.has(p.id))
                          ? 'cursor-pointer'
                          : ''
                      }
                    >
                      {/* Destination target glow ring */}
                      {isTarget && (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={nodeRadius + 6.5}
                          fill="rgba(250, 204, 21, 0.25)"
                          stroke="#fde047"
                          strokeWidth="2.4"
                          className="animate-pulse"
                        />
                      )}

                      {/* Shatter flash on eat event */}
                      {isEatFlash && (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={nodeRadius + 11}
                          fill="rgba(244,63,94,0.3)"
                          stroke="#fda4af"
                          strokeWidth="2.8"
                          className="animate-ping"
                        />
                      )}

                      {/* Outer gold socket bezel (bright amber for bridge nodes) */}
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={nodeRadius + 1.5}
                        fill="#1f0d3b"
                        stroke={
                          isTarget
                            ? '#fef08a'
                            : isCloakNode
                              ? '#c084fc'
                              : isBridgeSource
                                ? '#fcd34d'
                                : '#e0b865'
                        }
                        strokeWidth={isTarget ? 2.4 : isBridgeSource ? 2.1 : 1.5}
                      />

                      {/* Spherical purple gem socket OR glowing cloak Eye sigil */}
                      {isCloakNode && nodePieces.length === 0 ? (
                        <EyeSigilSvg x={node.x} y={node.y} r={nodeRadius - 4} />
                      ) : (
                        <>
                          <circle
                            cx={node.x}
                            cy={node.y}
                            r={nodeRadius - 0.6}
                            fill="url(#stNodePurple)"
                          />
                          <ellipse
                            cx={node.x - 3}
                            cy={node.y - 4}
                            rx={nodeRadius * 0.34}
                            ry={nodeRadius * 0.2}
                            fill="#ffffff"
                            opacity="0.34"
                          />
                          {isCloakNode && (
                            <circle
                              cx={node.x}
                              cy={node.y}
                              r={nodeRadius + 4.5}
                              fill="none"
                              stroke="#c084fc"
                              strokeWidth="1.2"
                              strokeDasharray="3 3"
                              opacity="0.85"
                            />
                          )}
                        </>
                      )}

                      {/* Active pieces occupying this node */}
                      {nodePieces.slice(0, 1).map((pc) => {
                        const theme = COLOR_THEME[pc.color];
                        const isMine = pc.ownerUid === myUid;
                        const isMovable = isMine && movablePieceIds.has(pc.id);
                        const isSelected = pc.id === selectedPieceId;
                        const ownerCloak =
                          playersMeta[pc.ownerUid]?.cloakRollsRemaining ??
                          st.playerCloakRollsRemaining?.[pc.ownerUid] ??
                          0;
                        const renderAsGhost = ownerCloak > 0 && game.status !== 'finished';
                        const pieceR = nodeRadius - 1.2;

                        return (
                          <g key={pc.id}>
                            {(isSelected || isMovable) && (
                              <circle
                                cx={node.x}
                                cy={node.y}
                                r={pieceR + 4.8}
                                fill="none"
                                stroke={isSelected ? '#fef08a' : theme.light}
                                strokeWidth={isSelected ? 2.6 : 1.7}
                                opacity={isSelected ? 0.98 : 0.72}
                                filter={isSelected ? 'url(#stPathGlow)' : undefined}
                              />
                            )}
                            <circle
                              cx={node.x}
                              cy={node.y}
                              r={pieceR}
                              fill={renderAsGhost ? 'url(#stDiscGhost)' : theme.discFill}
                              stroke={renderAsGhost ? '#e9d5ff' : theme.discStroke}
                              strokeWidth="1.8"
                              opacity={renderAsGhost ? 0.85 : 1}
                            />
                            <ellipse
                              cx={node.x - 2.6}
                              cy={node.y - 3.6}
                              rx={pieceR * 0.36}
                              ry={pieceR * 0.22}
                              fill="#ffffff"
                              opacity="0.52"
                            />
                            {renderAsGhost && (
                              <text
                                x={node.x}
                                y={node.y + 3.2}
                                textAnchor="middle"
                                fontSize="8.5"
                                fontWeight="900"
                                fill="#2e1065"
                              >
                                {ownerCloak}
                              </text>
                            )}
                          </g>
                        );
                      })}

                      {/* Tiny stack count if player stacked >1 piece on same node */}
                      {nodePieces.length > 1 && (
                        <g>
                          <circle
                            cx={node.x + nodeRadius - 1}
                            cy={node.y - nodeRadius + 1}
                            r="6.2"
                            fill="#17082e"
                            stroke="#fde047"
                            strokeWidth="1.2"
                          />
                          <text
                            x={node.x + nodeRadius - 1}
                            y={node.y - nodeRadius + 4}
                            textAnchor="middle"
                            fontSize="8"
                            fontWeight="900"
                            fill="#fef08a"
                          >
                            {nodePieces.length}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
            </svg>

            {/* Bottom Row Corner Homes: Yellow/Gold (bottom-left) & Red (bottom-right) */}
            <div
              dir="ltr"
              className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between px-0.5"
            >
              <div className="pointer-events-auto">{renderHomeMedallion('yellow')}</div>
              <div className="pointer-events-auto">{renderHomeMedallion('red')}</div>
            </div>
          </div>

          {/* Movable Pieces Quick Selector Strip (helpful on mobile when multiple pieces can move) */}
          {isMyTurn && st.phase === 'awaiting_move' && legalMoves.length > 0 && (
            <div className="mt-1 flex max-w-full flex-wrap items-center justify-center gap-1.5 px-2">
              {Array.from(new Set(legalMoves.map((m) => m.pieceId))).map((pid, idx) => {
                const isSel = selectedPieceId === pid;
                const firstMove = legalMoves.find((m) => m.pieceId === pid)!;
                const pc = (st.piecesByUid?.[myUid] ?? []).find((p) => p.id === pid);
                const locLabel = pc?.location === 'inHome' ? 'من البيت' : `قطعة ${idx + 1}`;
                const movesCount = legalMoves.filter((m) => m.pieceId === pid).length;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => {
                      setSelectedPieceId(pid);
                      if (movesCount === 1) {
                        handleChooseMove(firstMove);
                      }
                    }}
                    className={`rounded-full border px-3 py-1 text-[11px] font-extrabold transition-all active:scale-95 ${
                      isSel
                        ? 'border-amber-200 bg-amber-400/25 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.4)]'
                        : 'border-amber-300/35 bg-[#261047]/85 text-purple-100/85 hover:border-amber-300/70'
                    }`}
                  >
                    {movesCount === 1 ? `حرّك ${locLabel}` : `اختر ${locLabel}`}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Central Ornate Golden Dice Medallion */}
        <div className="relative flex w-full shrink-0 items-center justify-center py-1">
          {/* Decorative horizontal gold wing lines */}
          <div
            aria-hidden="true"
            className="h-px flex-1 bg-gradient-to-l from-amber-300/75 via-amber-300/30 to-transparent"
          />
          <div className="relative mx-2 flex flex-col items-center">
            <button
              type="button"
              data-testid="shadow-roll-btn"
              disabled={!canRollNow}
              onClick={handleRollDice}
              aria-label="ارمِ النرد"
              className={`group relative flex h-[96px] w-[96px] sm:h-[106px] sm:w-[106px] flex-col items-center justify-center rounded-full border-[3px] transition-all active:scale-95 ${
                canRollNow
                  ? 'border-amber-200 shadow-[0_0_26px_rgba(251,191,36,0.58),inset_0_2px_10px_rgba(255,255,255,0.22)] cursor-pointer'
                  : 'border-amber-400/45 opacity-80 cursor-default'
              }`}
              style={{
                background: canRollNow
                  ? 'radial-gradient(circle at 50% 35%, #5b3878 0%, #3a205c 52%, #241042 100%)'
                  : 'radial-gradient(circle at 50% 35%, #3d2457 0%, #24113d 65%, #190a2e 100%)',
              }}
            >
              {/* Orbiting golden ring shimmer when it's your turn to roll */}
              {canRollNow && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-1.5 rounded-full border-2 border-dashed border-amber-300/60 animate-spin"
                  style={{ animationDuration: '9s' }}
                />
              )}

              {/* Inner fine gold bezel */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-[5px] rounded-full border border-amber-200/65"
              />

              {/* Upgraded 3D Beveled Royal Golden Die */}
              <RoyalDieSvg
                value={displayDieValue}
                rolling={rollingVisual}
                canRoll={canRollNow}
              />

              <span className="mt-0.5 text-[11.5px] font-black text-amber-100 drop-shadow">
                {actionBusy
                  ? 'جارٍ الرمي...'
                  : game.status === 'finished'
                    ? 'انتهت'
                    : isMyTurn && st.phase === 'awaiting_move'
                      ? `تحرك (${st.lastRoll ?? ''})`
                      : 'ارمِ النرد'}
              </span>
            </button>

            {/* Bottom counter badge (cloak remaining rolls or roll value) */}
            <span
              data-testid="shadow-dice-badge"
              className="font-mono-num -mt-3 relative z-10 flex h-7 w-7 items-center justify-center rounded-full border border-amber-300/80 bg-[#220e40] text-xs font-black text-amber-100 shadow-[0_2px_8px_rgba(0,0,0,0.75)]"
            >
              {badgeNumber}
            </span>
          </div>
          <div
            aria-hidden="true"
            className="h-px flex-1 bg-gradient-to-r from-amber-300/75 via-amber-300/30 to-transparent"
          />
        </div>

        {/* Bottom Voice Room Bar + Timer + Quick Chat */}
        <footer
          dir="ltr"
          className="flex w-full shrink-0 items-center justify-between gap-2 pt-0.5"
        >
          {/* Circular 0:15 Countdown Timer */}
          <div
            data-testid="shadow-turn-timer"
            className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1b0b36]/90 shadow-md"
          >
            <svg viewBox="0 0 42 42" className="h-11 w-11 -rotate-90" aria-hidden="true">
              <circle
                cx="21"
                cy="21"
                r="18"
                fill="none"
                stroke="rgba(251,191,36,0.2)"
                strokeWidth="2.4"
              />
              <circle
                cx="21"
                cy="21"
                r="18"
                fill="none"
                stroke={secondsLeft <= 5 ? '#f87171' : '#f4cf75'}
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeDasharray="113.1"
                strokeDashoffset={timerDashOffset}
                style={{ transition: 'stroke-dashoffset 0.2s linear' }}
              />
            </svg>
            <span
              className={`font-mono-num absolute text-[11px] font-black ${
                secondsLeft <= 5 ? 'text-rose-300' : 'text-amber-100'
              }`}
            >
              {formattedTimer}
            </span>
          </div>

          {/* Voice Room Pill: avatars + waveform + mic + speaker */}
          <div className="flex h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border border-amber-300/45 bg-[#231042]/92 px-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_6px_16px_rgba(0,0,0,0.45)]">
            <div className="flex shrink-0 items-center -space-x-2">
              {game.players.slice(0, 3).map((p) => {
                const speaking = activeSpeakerSet.has(p.uid);
                return (
                  <button
                    key={p.uid}
                    type="button"
                    onClick={() => onSelectPlayer?.(p)}
                    aria-label={p.displayName}
                    className={`relative h-7 w-7 overflow-hidden rounded-full border-2 bg-[#371b68] transition-transform hover:scale-105 ${
                      speaking
                        ? 'border-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.8)]'
                        : 'border-amber-200/55'
                    }`}
                  >
                    {p.avatarUrl ? (
                      <img
                        src={p.avatarUrl}
                        alt={p.displayName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-[10px] font-black text-amber-100">
                        {(p.displayName || 'ل').slice(0, 1)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Equalizer Waveform */}
            <div
              className="flex h-7 flex-1 items-center justify-center gap-[2px] overflow-hidden"
              aria-hidden="true"
            >
              {[18, 34, 24, 48, 32, 72, 92, 62, 100, 74, 52, 82, 42, 60, 28, 38, 22, 16].map(
                (h, idx) => (
                  <span
                    key={idx}
                    className={`w-[2.2px] rounded-full transition-all duration-300 ${
                      anySpeaking ? 'animate-pulse' : 'opacity-65'
                    }`}
                    style={{
                      height: `${Math.max(18, anySpeaking ? h : Math.round(h * 0.45))}%`,
                      background:
                        idx < 10
                          ? 'linear-gradient(180deg, #fce8a8 0%, #c8963e 100%)'
                          : 'linear-gradient(180deg, #c084fc 0%, #6b21a8 100%)',
                      animationDelay: `${idx * 65}ms`,
                    }}
                  />
                )
              )}
            </div>

            {/* Mic & Speaker Controls */}
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={!micEnabled}
                onClick={onToggleMic}
                aria-label={micActive ? 'كتم الميكروفون' : 'فتح الميكروفون'}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                  micActive
                    ? 'text-amber-300 hover:bg-amber-300/15'
                    : 'text-purple-200/55 hover:bg-white/10'
                } disabled:opacity-40`}
              >
                {micActive ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
              </button>
              <button
                type="button"
                disabled={!canToggleDeafen && !onToggleDeafen}
                onClick={onToggleDeafen}
                aria-label={isDeafened ? 'تشغيل صوت الغرفة' : 'كتم صوت الغرفة'}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                  !isDeafened
                    ? 'text-amber-300 hover:bg-amber-300/15'
                    : 'text-rose-300 hover:bg-rose-500/15'
                } disabled:opacity-40`}
              >
                {isDeafened ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Quick Chat Button */}
          <button
            type="button"
            disabled={!hasChatHandler}
            onClick={onToggleChat}
            aria-label="الدردشة السريعة"
            data-testid="shadow-chat-btn"
            className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-amber-300/55 bg-[#231042]/92 text-amber-200 shadow-md transition-transform hover:border-amber-200 active:scale-95 disabled:opacity-40"
          >
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
            {unreadChatCount > 0 && (
              <span className="font-mono-num absolute -top-1 -right-1 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-black text-white">
                {unreadChatCount > 9 ? '9+' : unreadChatCount}
              </span>
            )}
          </button>
        </footer>
      </main>

      {/* Finished Victory Overlay */}
      {game.status === 'finished' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="نتيجة مباراة خيوط الظل"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div className="flex w-full max-w-[340px] flex-col items-center gap-3 rounded-3xl border-2 border-amber-300/65 bg-gradient-to-b from-[#331663] via-[#1f0b40] to-[#120526] p-6 text-center shadow-2xl">
            <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-amber-200 bg-amber-400/20 text-amber-300">
              <Crown className="h-7 w-7" />
            </div>
            <h2 className="font-display text-xl font-black text-amber-200">
              {winnerPlayer?.uid === myUid
                ? 'أحسنت! فزت بالمباراة'
                : `فاز ${winnerPlayer?.displayName ?? 'المنافس'}`}
            </h2>
            <p className="text-xs font-bold text-purple-100/85">
              أول لاعب يدخل قطعه الثلاث (3/3) إلى الملاذ الأخير يحسم خيوط الظل.
            </p>
            <div className="mt-1 grid w-full grid-cols-1 gap-1.5">
              {game.players.map((p) => {
                const m = playersMeta[p.uid];
                const col = m?.color ?? st.playerColors?.[p.uid] ?? 'green';
                const theme = COLOR_THEME[col];
                return (
                  <div
                    key={p.uid}
                    className="flex items-center justify-between rounded-xl border border-amber-300/25 bg-black/25 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ background: theme.primary }}
                      />
                      <span className="font-bold text-white">{p.displayName}</span>
                    </div>
                    <span className="font-mono-num font-black text-amber-200">
                      {m?.finishedCount ?? 0}/3
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex w-full items-center gap-2">
              {onPlayAgain && (
                <button
                  type="button"
                  onClick={() => void onPlayAgain(game)}
                  className="luxe-gold-btn inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl text-xs font-black"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>العب مجدداً</span>
                </button>
              )}
              <button
                type="button"
                onClick={onLeaveRoom}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-amber-300/45 bg-white/10 text-xs font-extrabold text-amber-100 hover:bg-white/15"
              >
                <LogOut className="h-4 w-4" />
                <span>خروج</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact Settings / Rules Modal */}
      {settingsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="إعدادات خيوط الظل"
          onClick={() => setSettingsOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[330px] rounded-3xl border border-amber-300/50 bg-gradient-to-b from-[#2e1459] to-[#14062b] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-black text-amber-200">
                قواعد خيوط الظل
              </h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="إغلاق"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-amber-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-purple-100/90">
              <li>• 5 حلقات ذهبية مترابطة بجسور تتقلص تدريجياً (5 ← 4 ← 3 ← 2 ← بوابة واحدة للمركز).</li>
              <li>• تبدأ كل قطعة من أمام بيتها وتتحرك عكس عقارب الساعة بمقدار رقم النرد (1–6).</li>
              <li>• إذا وقفت القطعة على عقدة جسر، تعبر تلقائياً إلى السلسلة التالية.</li>
              <li>• إذا وقفت على قطعة خصم (ظاهرة أو مخفية بالتخمين) تعود فوراً إلى بيته ويُنكسر اختفاؤه.</li>
              <li>• الفوز لأول لاعب يُدخل قطعه الثلاث (3/3) إلى «الملاذ الأخير».</li>
            </ul>
            <button
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                onLeaveRoom();
              }}
              className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-rose-400/50 bg-rose-500/20 text-xs font-extrabold text-rose-200 hover:bg-rose-500/30"
            >
              <LogOut className="h-4 w-4" />
              <span>{amInGame && game.status === 'playing' ? 'مغادرة المباراة' : 'إغلاق'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
