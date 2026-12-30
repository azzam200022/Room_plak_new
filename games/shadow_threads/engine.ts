import { randomInt } from 'node:crypto';
import mapData from './map.json' with { type: 'json' };
import type {
  GameScope,
  RoomGamePlayer,
  RoomGameState,
} from '../../src/types.ts';

export type ShadowColor = 'green' | 'blue' | 'red' | 'yellow';

export interface ShadowMapNode {
  id: string;
  ring: number;
  index: number;
  angle?: number;
  x: number;
  y: number;
  isCenter?: boolean;
  cloakEligible?: boolean;
}

export interface ShadowMapEdge {
  from: string;
  to: string;
  kind: 'ring' | 'bridge';
}

export interface ShadowMapHome {
  color: ShadowColor;
  label: string;
  corner: 'top-left' | 'top-right' | 'bottom-right' | 'bottom-left';
  entryNodeId: string;
  x: number;
  y: number;
}

export interface ShadowMapBridge {
  from: string;
  to: string;
  fromRing: number;
  toRing: number;
}

export interface ShadowMapDefinition {
  id: string;
  title: string;
  viewBox: { width: number; height: number; centerX: number; centerY: number };
  ringRadii: Record<string, number>;
  centerNodeId: string;
  piecesPerPlayer: number;
  cloakRolls: number;
  defaultCloakNodeCount: number;
  cloakRotateEveryRolls?: number;
  bridgeCounts: Record<string, number>;
  homes: Record<ShadowColor, ShadowMapHome>;
  bridges: ShadowMapBridge[];
  nodes: ShadowMapNode[];
  edges: ShadowMapEdge[];
}

export interface ShadowPiece {
  id: string;
  ownerUid: string;
  color: ShadowColor;
  slotIndex: number; // 0, 1, 2
  location: 'inHome' | 'onBoard' | 'finished';
  nodeId: string | null;
  isHidden?: boolean;
}

export interface ShadowLegalMove {
  pieceId: string;
  targetNodeId: string;
  path: string[];
  willFinish: boolean;
  willTriggerCloak: boolean;
  willCrossBridge?: boolean;
  willCaptureExposed?: boolean;
}

export interface ShadowEatEvent {
  id: string;
  attackerUid: string;
  attackerName: string;
  victimUid: string;
  victimName: string;
  nodeId: string;
  pieceCount: number;
  brokeCloak: boolean;
  createdAt: number;
}

export interface ShadowPlayerMeta {
  color: ShadowColor;
  cloakRollsRemaining: number;
  inHomeCount: number;
  onBoardCount: number;
  finishedCount: number;
  isCloaked: boolean;
}

export interface ShadowThreadsState {
  mapId: string;
  centerNodeId: string;
  phase: 'awaiting_roll' | 'awaiting_move' | 'finished';
  roundRollCount: number;
  turnNumber: number;
  lastRoll: number | null;
  lastRollerUid: string | null;
  cloakNodeIds: string[];
  piecesByUid: Record<string, ShadowPiece[]>;
  playerCloakRollsRemaining: Record<string, number>;
  playerColors: Record<string, ShadowColor>;
  playersMeta?: Record<string, ShadowPlayerMeta>;
  legalMoves: ShadowLegalMove[];
  selectedPieceId: string | null;
  lastMovePath: string[] | null;
  lastMovedUid: string | null;
  lastEatEvent: ShadowEatEvent | null;
  lastCloakEvent: { uid: string; name: string; nodeId: string; rolls: number; createdAt: number } | null;
  processedActionIds?: string[];
  turnStartsAt: number;
  turnDurationMs: number;
  turnDeadlineAt: number;
  lastEvent: string;
}

export interface ShadowActionResult {
  ok: boolean;
  game?: RoomGameState;
  error?: string;
  eventText?: string;
  duplicate?: boolean;
}

export const SHADOW_THREADS_MAP = mapData as unknown as ShadowMapDefinition;
export const SHADOW_COLORS_BY_SEAT: ShadowColor[] = ['green', 'blue', 'red', 'yellow'];
export const SHADOW_TURN_TIMEOUT_MS = 15_000;
export const SHADOW_BOT_ACTION_DELAY_MS = 750;
export const SHADOW_CLOAK_ROLLS = SHADOW_THREADS_MAP.cloakRolls || 3;
export const SHADOW_CLOAK_NODE_COUNT = SHADOW_THREADS_MAP.defaultCloakNodeCount || 2;
export const SHADOW_CLOAK_ROTATE_EVERY_ROLLS = SHADOW_THREADS_MAP.cloakRotateEveryRolls || 8;
export const SHADOW_PIECES_PER_PLAYER = SHADOW_THREADS_MAP.piecesPerPlayer || 3;
export const SHADOW_CENTER_NODE_ID = SHADOW_THREADS_MAP.centerNodeId || 'CENTER_GOLD';

const MAX_PROCESSED_ACTION_IDS = 250;

const nodeById = new Map<string, ShadowMapNode>();
const adjacencyById = new Map<string, ShadowMapEdge[]>();
const ringNextCCWById = new Map<string, string>();
const bridgeByFrom = new Map<string, ShadowMapBridge>();

for (const node of SHADOW_THREADS_MAP.nodes) {
  nodeById.set(node.id, node);
  adjacencyById.set(node.id, []);
}
for (const edge of SHADOW_THREADS_MAP.edges) {
  const list = adjacencyById.get(edge.from);
  if (list) list.push(edge);
  if (edge.kind === 'ring' && !ringNextCCWById.has(edge.from)) {
    ringNextCCWById.set(edge.from, edge.to);
  }
}
for (const bridge of SHADOW_THREADS_MAP.bridges) {
  if (!bridgeByFrom.has(bridge.from)) {
    bridgeByFrom.set(bridge.from, bridge);
  }
}

export function getShadowNode(nodeId: string): ShadowMapNode | undefined {
  return nodeById.get(nodeId);
}

export function getShadowHomeByColor(color: ShadowColor): ShadowMapHome {
  return SHADOW_THREADS_MAP.homes[color] ?? SHADOW_THREADS_MAP.homes.green;
}

export function assignShadowColor(seatIndex: number): ShadowColor {
  return SHADOW_COLORS_BY_SEAT[seatIndex % SHADOW_COLORS_BY_SEAT.length];
}

function makeTiming(now: number, turnUid: string): {
  turnStartsAt: number;
  turnDurationMs: number;
  turnDeadlineAt: number;
} {
  const isBot = turnUid.startsWith('bot_practice_');
  const turnDurationMs = isBot ? SHADOW_BOT_ACTION_DELAY_MS : SHADOW_TURN_TIMEOUT_MS;
  return {
    turnStartsAt: now,
    turnDurationMs,
    turnDeadlineAt: now + turnDurationMs,
  };
}

function shuffleWithCrypto<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function pickRandomCloakNodes(
  count = SHADOW_CLOAK_NODE_COUNT,
  avoidOccupied?: Set<string>
): string[] {
  const allEligible = SHADOW_THREADS_MAP.nodes
    .filter((n) => Boolean(n.cloakEligible) && !n.isCenter && n.ring >= 1 && n.ring <= 3)
    .map((n) => n.id);
  const unoccupied = avoidOccupied
    ? allEligible.filter((id) => !avoidOccupied.has(id))
    : allEligible;
  const candidates = unoccupied.length >= count ? unoccupied : allEligible;

  // Spread stealth nodes across distinct rings (Rings 1, 2, 3)
  const byRing = new Map<number, string[]>();
  for (const id of shuffleWithCrypto(candidates)) {
    const r = nodeById.get(id)?.ring ?? 1;
    const group = byRing.get(r) ?? [];
    group.push(id);
    byRing.set(r, group);
  }

  const chosen: string[] = [];
  for (const ring of shuffleWithCrypto([1, 2, 3])) {
    const pool = byRing.get(ring) ?? [];
    if (pool.length > 0 && chosen.length < count) {
      chosen.push(pool.shift()!);
    }
  }
  const leftovers = shuffleWithCrypto(
    Array.from(byRing.values()).flat().filter((id) => !chosen.includes(id))
  );
  while (chosen.length < count && leftovers.length > 0) {
    chosen.push(leftovers.shift()!);
  }
  return chosen;
}

function getOccupiedNodeIds(piecesByUid: Record<string, ShadowPiece[]>): Set<string> {
  const occupied = new Set<string>();
  for (const pieces of Object.values(piecesByUid ?? {})) {
    for (const pc of pieces) {
      if (pc.location === 'onBoard' && pc.nodeId) {
        occupied.add(pc.nodeId);
      }
    }
  }
  return occupied;
}

function chooseBestAutoMove(
  moves: ShadowLegalMove[],
  state: ShadowThreadsState,
  uid: string
): ShadowLegalMove {
  const scored = moves.map((m) => {
    let score = 0;
    if (m.willFinish) score += 500;
    if (m.willCaptureExposed) score += 260;
    if (m.willTriggerCloak && (state.playerCloakRollsRemaining[uid] ?? 0) === 0) score += 140;
    if (m.willCrossBridge) score += 90;
    const targetRing = nodeById.get(m.targetNodeId)?.ring ?? 1;
    score += targetRing * 45;
    return { move: m, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0].move;
}

export function createInitialPiecesForPlayer(uid: string, color: ShadowColor): ShadowPiece[] {
  return Array.from({ length: SHADOW_PIECES_PER_PLAYER }, (_, idx) => ({
    id: `${uid}_p${idx}`,
    ownerUid: uid,
    color,
    slotIndex: idx,
    location: 'inHome' as const,
    nodeId: null,
  }));
}

export function buildPlayersMeta(st: ShadowThreadsState, players: RoomGamePlayer[]): Record<string, ShadowPlayerMeta> {
  const meta: Record<string, ShadowPlayerMeta> = {};
  for (const p of players) {
    const pieces = st.piecesByUid[p.uid] ?? [];
    const cloak = Math.max(0, Math.floor(Number(st.playerCloakRollsRemaining[p.uid]) || 0));
    meta[p.uid] = {
      color: st.playerColors[p.uid] ?? assignShadowColor(p.seat),
      cloakRollsRemaining: cloak,
      isCloaked: cloak > 0,
      inHomeCount: pieces.filter((pc) => pc.location === 'inHome').length,
      onBoardCount: pieces.filter((pc) => pc.location === 'onBoard').length,
      finishedCount: pieces.filter((pc) => pc.location === 'finished').length,
    };
  }
  return meta;
}

export function createShadowThreadsGame(
  id: string,
  scope: GameScope,
  host: RoomGamePlayer,
  roomId?: string
): RoomGameState {
  const now = Date.now();
  const hostColor = assignShadowColor(0);
  const cloakNodeIds = pickRandomCloakNodes();
  const piecesByUid: Record<string, ShadowPiece[]> = {
    [host.uid]: createInitialPiecesForPlayer(host.uid, hostColor),
  };
  const playerCloakRollsRemaining: Record<string, number> = {
    [host.uid]: 0,
  };
  const playerColors: Record<string, ShadowColor> = {
    [host.uid]: hostColor,
  };

  const state: ShadowThreadsState = {
    mapId: SHADOW_THREADS_MAP.id,
    centerNodeId: SHADOW_CENTER_NODE_ID,
    phase: 'awaiting_roll',
    roundRollCount: 0,
    turnNumber: 1,
    lastRoll: null,
    lastRollerUid: null,
    cloakNodeIds,
    piecesByUid,
    playerCloakRollsRemaining,
    playerColors,
    legalMoves: [],
    selectedPieceId: null,
    lastMovePath: null,
    lastMovedUid: null,
    lastEatEvent: null,
    lastCloakEvent: null,
    processedActionIds: [],
    ...makeTiming(now, host.uid),
    lastEvent: `أنشأ ${host.displayName} طاولة خيوط الظل — بانتظار انضمام اللاعبين`,
  };
  state.playersMeta = buildPlayersMeta(state, [{ ...host, color: hostColor }]);

  return {
    id,
    scope,
    roomId,
    gameType: 'shadow_threads',
    status: 'waiting',
    hostUid: host.uid,
    players: [{ ...host, seat: 0, color: hostColor }],
    currentTurnUid: host.uid,
    state: state as unknown as Record<string, unknown>,
    createdAt: now,
    updatedAt: now,
  };
}

export function addPlayerToShadowThreadsState(
  state: ShadowThreadsState,
  player: RoomGamePlayer,
  playersAfterJoin: RoomGamePlayer[]
): ShadowThreadsState {
  const color = assignShadowColor(player.seat);
  const next: ShadowThreadsState = {
    ...state,
    piecesByUid: {
      ...state.piecesByUid,
      [player.uid]: createInitialPiecesForPlayer(player.uid, color),
    },
    playerCloakRollsRemaining: {
      ...state.playerCloakRollsRemaining,
      [player.uid]: 0,
    },
    playerColors: {
      ...state.playerColors,
      [player.uid]: color,
    },
  };
  next.playersMeta = buildPlayersMeta(next, playersAfterJoin);
  return next;
}

export function startShadowThreadsState(
  state: ShadowThreadsState,
  players: RoomGamePlayer[],
  firstTurnUid: string,
  now = Date.now()
): ShadowThreadsState {
  const piecesByUid: Record<string, ShadowPiece[]> = {};
  const playerCloakRollsRemaining: Record<string, number> = {};
  const playerColors: Record<string, ShadowColor> = {};

  for (const p of players) {
    const color = assignShadowColor(p.seat);
    playerColors[p.uid] = color;
    piecesByUid[p.uid] = createInitialPiecesForPlayer(p.uid, color);
    playerCloakRollsRemaining[p.uid] = 0;
  }

  const starterName =
    players.find((p) => p.uid === firstTurnUid)?.displayName ?? players[0]?.displayName ?? 'اللاعب';

  const next: ShadowThreadsState = {
    ...state,
    mapId: SHADOW_THREADS_MAP.id,
    centerNodeId: SHADOW_CENTER_NODE_ID,
    phase: 'awaiting_roll',
    roundRollCount: 0,
    turnNumber: 1,
    lastRoll: null,
    lastRollerUid: null,
    cloakNodeIds: pickRandomCloakNodes(),
    piecesByUid,
    playerCloakRollsRemaining,
    playerColors,
    legalMoves: [],
    selectedPieceId: null,
    lastMovePath: null,
    lastMovedUid: null,
    lastEatEvent: null,
    lastCloakEvent: null,
    processedActionIds: [],
    ...makeTiming(now, firstTurnUid),
    lastEvent: `بدأت خيوط الظل! دور ${starterName} — ارمِ النرد وتقدم بحذر`,
  };
  next.playersMeta = buildPlayersMeta(next, players);
  return next;
}

/**
 * Computes the deterministic COUNTER-CLOCKWISE path of `steps` along the current ring.
 * Rules:
 * - No splitting: one piece moves the full dice count `steps` CCW.
 * - If the piece STOPS on a node that has an inward bridge connecting to the next ring/chain,
 *   it automatically crosses that bridge onto the next ring (or CENTER_GOLD on the final gate).
 */
export function computePathsFromNode(
  startNodeId: string,
  steps: number
): Array<{ targetNodeId: string; path: string[]; crossedBridge: boolean }> {
  if (steps < 0 || startNodeId === SHADOW_CENTER_NODE_ID) return [];

  const path: string[] = [startNodeId];
  let currentId = startNodeId;

  for (let i = 0; i < steps; i++) {
    const nextId = ringNextCCWById.get(currentId);
    if (!nextId) return [];
    currentId = nextId;
    path.push(currentId);
  }

  let crossedBridge = false;
  const bridge = bridgeByFrom.get(currentId);
  if (bridge && nodeById.has(bridge.to)) {
    currentId = bridge.to;
    path.push(currentId);
    crossedBridge = true;
  }

  return [{ targetNodeId: currentId, path, crossedBridge }];
}

export function computeLegalMovesForPlayer(
  state: ShadowThreadsState,
  uid: string,
  diceValue: number
): ShadowLegalMove[] {
  if (diceValue < 1 || diceValue > 6) return [];
  const pieces = state.piecesByUid[uid] ?? [];
  const cloakSet = new Set(state.cloakNodeIds ?? []);
  const color = state.playerColors[uid] ?? 'green';
  const home = getShadowHomeByColor(color);
  const moves: ShadowLegalMove[] = [];

  for (const piece of pieces) {
    if (piece.location === 'finished') continue;

    if (piece.location === 'inHome') {
      // Exiting home strictly requires rolling a 6.
      if (diceValue !== 6) continue;
      // Places the piece directly on its Ring 1 entry node.
      const paths = computePathsFromNode(home.entryNodeId, 0);
      for (const p of paths) {
        const hasExposedOpponent =
          p.targetNodeId !== SHADOW_CENTER_NODE_ID &&
          hasExposedOpponentOnNode(state, uid, p.targetNodeId);
        moves.push({
          pieceId: piece.id,
          targetNodeId: p.targetNodeId,
          path: p.path,
          willFinish: p.targetNodeId === SHADOW_CENTER_NODE_ID,
          willTriggerCloak:
            p.targetNodeId !== SHADOW_CENTER_NODE_ID && cloakSet.has(p.targetNodeId),
          willCrossBridge: p.crossedBridge,
          willCaptureExposed: hasExposedOpponent,
        });
      }
      continue;
    }

    if (piece.location === 'onBoard' && piece.nodeId) {
      const paths = computePathsFromNode(piece.nodeId, diceValue);
      for (const p of paths) {
        const hasExposedOpponent =
          p.targetNodeId !== SHADOW_CENTER_NODE_ID &&
          hasExposedOpponentOnNode(state, uid, p.targetNodeId);
        moves.push({
          pieceId: piece.id,
          targetNodeId: p.targetNodeId,
          path: p.path,
          willFinish: p.targetNodeId === SHADOW_CENTER_NODE_ID,
          willTriggerCloak:
            p.targetNodeId !== SHADOW_CENTER_NODE_ID && cloakSet.has(p.targetNodeId),
          willCrossBridge: p.crossedBridge,
          willCaptureExposed: hasExposedOpponent,
        });
      }
    }
  }

  return moves;
}

function hasExposedOpponentOnNode(
  state: ShadowThreadsState,
  attackerUid: string,
  nodeId: string
): boolean {
  for (const [uid, pieces] of Object.entries(state.piecesByUid)) {
    if (uid === attackerUid) continue;
    const isCloaked = (state.playerCloakRollsRemaining[uid] ?? 0) > 0;
    if (isCloaked) continue;
    if (pieces.some((pc) => pc.location === 'onBoard' && pc.nodeId === nodeId)) {
      return true;
    }
  }
  return false;
}

function getNextActiveShadowUid(game: RoomGameState, currentUid: string): string {
  const forfeited = new Set(game.forfeitedUids ?? []);
  const ordered = game.players.filter((p) => !forfeited.has(p.uid));
  if (ordered.length === 0) return currentUid;
  const idx = ordered.findIndex((p) => p.uid === currentUid);
  return ordered[(idx + 1 + ordered.length) % ordered.length].uid;
}

function appendActionId(list: string[] | undefined, actionId: string | undefined): string[] {
  const prev = Array.isArray(list) ? list : [];
  if (!actionId) return prev;
  const next = [...prev, actionId];
  return next.length > MAX_PROCESSED_ACTION_IDS
    ? next.slice(next.length - MAX_PROCESSED_ACTION_IDS)
    : next;
}

function decrementAllCloaksByOne(
  current: Record<string, number>,
  skipUid?: string
): Record<string, number> {
  const next: Record<string, number> = { ...current };
  for (const [uid, val] of Object.entries(next)) {
    if (skipUid && uid === skipUid) continue;
    if (val > 0) {
      next[uid] = Math.max(0, val - 1);
    }
  }
  return next;
}

export function applyShadowThreadsAction(
  game: RoomGameState,
  actorUid: string,
  action: {
    type: string;
    actionId?: string;
    pieceId?: string;
    targetNodeId?: string;
    isAuto?: boolean;
    /** Internal test-only override — rejected if passed from HTTP routes! */
    _forcedRoll?: number;
  },
  options?: { allowForcedRollForTest?: boolean; now?: number }
): ShadowActionResult {
  if (game.status !== 'playing') {
    return { ok: false, error: 'المباراة ليست قيد اللعب.' };
  }
  const actor = game.players.find((p) => p.uid === actorUid);
  if (!actor) {
    return { ok: false, error: 'أنت لست لاعباً في هذه الطاولة.' };
  }
  const forfeited = new Set(game.forfeitedUids ?? []);
  if (forfeited.has(actorUid)) {
    return { ok: false, error: 'لقد انسحبت من هذه المباراة.' };
  }

  const st = game.state as unknown as ShadowThreadsState;
  const cleanActionId = typeof action.actionId === 'string' ? action.actionId.trim().slice(0, 120) : '';
  if (cleanActionId && (st.processedActionIds ?? []).includes(cleanActionId)) {
    return {
      ok: false,
      duplicate: true,
      error: 'تم تنفيذ هذه العملية مسبقاً.',
    };
  }

  const now = options?.now ?? Date.now();

  if (action.type === 'timeout') {
    if (game.currentTurnUid !== actorUid) {
      return { ok: false, error: 'ليس دور هذا اللاعب.' };
    }
    // If awaiting move with a legal move, execute the best safe legal move automatically
    if (st.phase === 'awaiting_move' && (st.legalMoves?.length ?? 0) > 0) {
      const autoMove = chooseBestAutoMove(st.legalMoves, st, actorUid);
      return applyShadowThreadsAction(
        game,
        actorUid,
        {
          type: 'move',
          actionId: cleanActionId || undefined,
          pieceId: autoMove.pieceId,
          targetNodeId: autoMove.targetNodeId,
          isAuto: true,
        },
        options
      );
    }

    const nextUid = getNextActiveShadowUid(game, actorUid);
    const nextName = game.players.find((p) => p.uid === nextUid)?.displayName ?? 'اللاعب التالي';
    const nextCloaks =
      st.phase === 'awaiting_roll'
        ? decrementAllCloaksByOne(st.playerCloakRollsRemaining)
        : { ...st.playerCloakRollsRemaining };

    const nextState: ShadowThreadsState = {
      ...st,
      phase: 'awaiting_roll',
      lastRoll: st.lastRoll,
      legalMoves: [],
      selectedPieceId: null,
      turnNumber: (st.turnNumber || 1) + 1,
      playerCloakRollsRemaining: nextCloaks,
      processedActionIds: appendActionId(st.processedActionIds, cleanActionId),
      ...makeTiming(now, nextUid),
      lastEvent: `انتهى وقت ${actor.displayName} — مرّر الدور تلقائياً إلى ${nextName}`,
    };
    nextState.playersMeta = buildPlayersMeta(nextState, game.players);

    return {
      ok: true,
      game: {
        ...game,
        currentTurnUid: nextUid,
        state: nextState as unknown as Record<string, unknown>,
        updatedAt: now,
      },
      eventText: nextState.lastEvent,
    };
  }

  if (game.currentTurnUid !== actorUid) {
    return { ok: false, error: 'انتظر دورك.' };
  }

  // ==================== ROLL DICE ====================
  if (action.type === 'roll') {
    if (st.phase !== 'awaiting_roll') {
      return { ok: false, error: 'تم رمي النرد بالفعل — اختر قطعة لتحريكها.' };
    }

    const roll =
      options?.allowForcedRollForTest &&
      typeof action._forcedRoll === 'number' &&
      action._forcedRoll >= 1 &&
      action._forcedRoll <= 6
        ? Math.floor(action._forcedRoll)
        : randomInt(1, 7);

    const legalMoves = computeLegalMovesForPlayer(st, actorUid, roll);
    const roundRollCount = (st.roundRollCount || 0) + 1;

    // If NO legal moves exist -> auto-pass turn and tick down cloaks by 1 roll
    if (legalMoves.length === 0) {
      const nextUid = getNextActiveShadowUid(game, actorUid);
      const nextName = game.players.find((p) => p.uid === nextUid)?.displayName ?? 'اللاعب التالي';
      const nextCloaks = decrementAllCloaksByOne(st.playerCloakRollsRemaining);
      const actorPieces = st.piecesByUid[actorUid] ?? [];
      const onlyInHome =
        roll !== 6 &&
        actorPieces.some((pc) => pc.location === 'inHome') &&
        !actorPieces.some((pc) => pc.location === 'onBoard');
      const noMoveMsg = onlyInHome
        ? `رمى ${actor.displayName} النرد (${roll}) — يحتاج رقم 6 للخروج من البيت، مرّر الدور إلى ${nextName}`
        : `رمى ${actor.displayName} النرد (${roll}) — لا توجد حركة قانونية، مرّر الدور إلى ${nextName}`;
      const nextState: ShadowThreadsState = {
        ...st,
        phase: 'awaiting_roll',
        roundRollCount,
        turnNumber: (st.turnNumber || 1) + 1,
        lastRoll: roll,
        lastRollerUid: actorUid,
        legalMoves: [],
        selectedPieceId: null,
        playerCloakRollsRemaining: nextCloaks,
        processedActionIds: appendActionId(st.processedActionIds, cleanActionId),
        ...makeTiming(now, nextUid),
        lastEvent: noMoveMsg,
      };
      nextState.playersMeta = buildPlayersMeta(nextState, game.players);

      return {
        ok: true,
        game: {
          ...game,
          currentTurnUid: nextUid,
          state: nextState as unknown as Record<string, unknown>,
          updatedAt: now,
        },
        eventText: nextState.lastEvent,
      };
    }

    const defaultSelected = legalMoves[0]?.pieceId ?? null;
    const canExitHomeNow =
      roll === 6 &&
      legalMoves.some((m) =>
        (st.piecesByUid[actorUid] ?? []).some((pc) => pc.id === m.pieceId && pc.location === 'inHome')
      );
    const rollMsg = canExitHomeNow
      ? `رمى ${actor.displayName} النرد وحصل على (6) — يمكنه إخراج شبح من البيت أو تحريك شبح بالرقعة`
      : `رمى ${actor.displayName} النرد وحصل على (${roll}) — اختر الشبح الذي تريد تحريكه`;
    const nextState: ShadowThreadsState = {
      ...st,
      phase: 'awaiting_move',
      roundRollCount,
      lastRoll: roll,
      lastRollerUid: actorUid,
      legalMoves,
      selectedPieceId: defaultSelected,
      processedActionIds: appendActionId(st.processedActionIds, cleanActionId),
      ...makeTiming(now, actorUid),
      lastEvent: rollMsg,
    };
    nextState.playersMeta = buildPlayersMeta(nextState, game.players);

    return {
      ok: true,
      game: {
        ...game,
        state: nextState as unknown as Record<string, unknown>,
        updatedAt: now,
      },
      eventText: nextState.lastEvent,
    };
  }

  // ==================== MOVE PIECE ====================
  if (action.type === 'move') {
    if (st.phase !== 'awaiting_move' || st.lastRoll === null) {
      return { ok: false, error: 'يجب رمي النرد أولاً قبل تحريك أي قطعة.' };
    }
    const pieceId = String(action.pieceId || '').trim();
    const targetNodeId = String(action.targetNodeId || '').trim();
    if (!pieceId || !targetNodeId) {
      return { ok: false, error: 'اختر قطعة وعقدة وجهة صحيحة.' };
    }

    const chosenMove = (st.legalMoves ?? []).find(
      (m) => m.pieceId === pieceId && m.targetNodeId === targetNodeId
    );
    if (!chosenMove) {
      return { ok: false, error: 'هذه الحركة غير قانونية وفق نتيجة النرد.' };
    }

    const nextPiecesByUid: Record<string, ShadowPiece[]> = {};
    for (const [uid, list] of Object.entries(st.piecesByUid)) {
      nextPiecesByUid[uid] = list.map((pc) => ({ ...pc }));
    }

    const actorPieces = nextPiecesByUid[actorUid];
    const movingPiece = actorPieces?.find((pc) => pc.id === pieceId);
    if (!movingPiece) {
      return { ok: false, error: 'القطعة غير موجودة.' };
    }

    const wasInHome = movingPiece.location === 'inHome';
    const landedCenter = targetNodeId === SHADOW_CENTER_NODE_ID;
    movingPiece.location = landedCenter ? 'finished' : 'onBoard';
    movingPiece.nodeId = landedCenter ? SHADOW_CENTER_NODE_ID : targetNodeId;

    // 1. Check captures (works on BOTH exposed AND cloaked opponents by guessing!)
    let eatEvent: ShadowEatEvent | null = null;
    const brokeCloakUids = new Set<string>();
    const nextCloaks = { ...st.playerCloakRollsRemaining };

    if (!landedCenter) {
      for (const opponent of game.players) {
        if (opponent.uid === actorUid) continue;
        const oppPieces = nextPiecesByUid[opponent.uid] ?? [];
        const victimsOnNode = oppPieces.filter(
          (pc) => pc.location === 'onBoard' && pc.nodeId === targetNodeId
        );
        if (victimsOnNode.length > 0) {
          for (const vp of victimsOnNode) {
            vp.location = 'inHome';
            vp.nodeId = null;
          }
          const wasCloaked = (nextCloaks[opponent.uid] ?? 0) > 0;
          if (wasCloaked) {
            nextCloaks[opponent.uid] = 0; // Break cloak across ALL 3 pieces immediately!
            brokeCloakUids.add(opponent.uid);
          }
          eatEvent = {
            id: `eat_${now}_${randomInt(100, 999)}`,
            attackerUid: actorUid,
            attackerName: actor.displayName,
            victimUid: opponent.uid,
            victimName: opponent.displayName,
            nodeId: targetNodeId,
            pieceCount: victimsOnNode.length,
            brokeCloak: wasCloaked,
            createdAt: now,
          };
        }
      }
    }

    // 2. Tick down existing cloaks by 1 completed roll (except if the actor is freshly activating cloak right now)
    const cloakNodeSet = new Set(st.cloakNodeIds ?? []);
    const triggeredCloak = !landedCenter && cloakNodeSet.has(targetNodeId);
    for (const [uid, val] of Object.entries(nextCloaks)) {
      if (brokeCloakUids.has(uid)) continue;
      if (triggeredCloak && uid === actorUid) continue;
      if (val > 0) {
        nextCloaks[uid] = Math.max(0, val - 1);
      }
    }

    let lastCloakEvent = st.lastCloakEvent;
    if (triggeredCloak) {
      nextCloaks[actorUid] = SHADOW_CLOAK_ROLLS;
      lastCloakEvent = {
        uid: actorUid,
        name: actor.displayName,
        nodeId: targetNodeId,
        rolls: SHADOW_CLOAK_ROLLS,
        createdAt: now,
      };
    }

    // 3. Check win condition (3/3 pieces in CENTER_GOLD)
    const finishedCount = actorPieces.filter((pc) => pc.location === 'finished').length;
    const isWin = finishedCount >= SHADOW_PIECES_PER_PLAYER;

    const statusBits: string[] = [];
    if (landedCenter) {
      statusBits.push(`أدخل ${actor.displayName} قطعة إلى الملاذ الأخير (${finishedCount}/${SHADOW_PIECES_PER_PLAYER})`);
    } else if (wasInHome) {
      statusBits.push(`أخرج ${actor.displayName} شبحاً من البيت بعد حصوله على (6)`);
    } else if (chosenMove.willCrossBridge) {
      statusBits.push(`حرّك ${actor.displayName} قطعة ${st.lastRoll} خطوات وعبرت الجسر للسلسلة التالية`);
    } else {
      statusBits.push(`حرّك ${actor.displayName} قطعة ${st.lastRoll} خطوات عكس عقارب الساعة`);
    }
    if (eatEvent) {
      statusBits.push(
        eatEvent.brokeCloak
          ? `وأكل قطعة ${eatEvent.victimName} المخفية وكسر اختفاء جميع قطعه!`
          : `وأكل قطعة ${eatEvent.victimName} وأعادها إلى بيته!`
      );
    }
    if (triggeredCloak) {
      statusBits.push(`واختفت جميع قطعه الثلاث لـ ${SHADOW_CLOAK_ROLLS} رميات!`);
    }

    if (isWin) {
      const nextState: ShadowThreadsState = {
        ...st,
        phase: 'finished',
        piecesByUid: nextPiecesByUid,
        playerCloakRollsRemaining: nextCloaks,
        legalMoves: [],
        selectedPieceId: null,
        lastMovePath: chosenMove.path,
        lastMovedUid: actorUid,
        lastEatEvent: eatEvent ?? st.lastEatEvent,
        lastCloakEvent,
        processedActionIds: appendActionId(st.processedActionIds, cleanActionId),
        turnStartsAt: now,
        turnDurationMs: SHADOW_TURN_TIMEOUT_MS,
        turnDeadlineAt: now,
        lastEvent: `🏆 فاز ${actor.displayName} بعد إدخال جميع قطعه (3/3) إلى الملاذ الأخير!`,
      };
      nextState.playersMeta = buildPlayersMeta(nextState, game.players);

      return {
        ok: true,
        game: {
          ...game,
          status: 'finished',
          winnerUid: actorUid,
          winnerName: actor.displayName,
          state: nextState as unknown as Record<string, unknown>,
          updatedAt: now,
        },
        eventText: nextState.lastEvent,
      };
    }

    const nextUid = getNextActiveShadowUid(game, actorUid);
    const nextName = game.players.find((p) => p.uid === nextUid)?.displayName ?? 'اللاعب التالي';
    // Periodically rotate the 2 active stealth nodes across Rings 1–3
    const shouldRotateCloaks =
      SHADOW_CLOAK_ROTATE_EVERY_ROLLS > 0 &&
      (st.roundRollCount || 0) > 0 &&
      (st.roundRollCount || 0) % SHADOW_CLOAK_ROTATE_EVERY_ROLLS === 0;
    const nextCloakNodeIds = shouldRotateCloaks
      ? pickRandomCloakNodes(SHADOW_CLOAK_NODE_COUNT, getOccupiedNodeIds(nextPiecesByUid))
      : st.cloakNodeIds;
    const rotateNotice = shouldRotateCloaks ? ' • تجددت مواقع عقدتي الاختفاء' : '';

    const nextState: ShadowThreadsState = {
      ...st,
      phase: 'awaiting_roll',
      turnNumber: (st.turnNumber || 1) + 1,
      cloakNodeIds: nextCloakNodeIds,
      piecesByUid: nextPiecesByUid,
      playerCloakRollsRemaining: nextCloaks,
      legalMoves: [],
      selectedPieceId: null,
      lastMovePath: chosenMove.path,
      lastMovedUid: actorUid,
      lastEatEvent: eatEvent ?? st.lastEatEvent,
      lastCloakEvent,
      processedActionIds: appendActionId(st.processedActionIds, cleanActionId),
      ...makeTiming(now, nextUid),
      lastEvent: `${statusBits.join(' ')}${rotateNotice} — دور ${nextName}`,
    };
    nextState.playersMeta = buildPlayersMeta(nextState, game.players);

    return {
      ok: true,
      game: {
        ...game,
        currentTurnUid: nextUid,
        state: nextState as unknown as Record<string, unknown>,
        updatedAt: now,
      },
      eventText: nextState.lastEvent,
    };
  }

  return { ok: false, error: 'إجراء غير مدعوم.' };
}

/**
 * Security-critical server sanitizer:
 * For any player who is currently cloaked (`cloakRollsRemaining > 0`)
 * AND is NOT the viewerUid (and game is not finished), their on-board
 * piece coordinates (`nodeId`) are STRICTLY stripped to `null` with `isHidden: true`.
 * Opponents still see: dice value, cloak countdown, and piece counts (inHome/onBoard/finished).
 */
export function sanitizeShadowThreadsForViewer(
  game: RoomGameState,
  viewerUid: string
): RoomGameState {
  const st = game.state as unknown as ShadowThreadsState;
  const playersMeta = buildPlayersMeta(st, game.players);
  const sanitizedPiecesByUid: Record<string, ShadowPiece[]> = {};

  for (const [uid, pieces] of Object.entries(st.piecesByUid ?? {})) {
    const cloak = playersMeta[uid]?.cloakRollsRemaining ?? 0;
    const hideFromViewer =
      game.status !== 'finished' && cloak > 0 && uid !== viewerUid;

    sanitizedPiecesByUid[uid] = pieces.map((pc) => {
      if (hideFromViewer && pc.location === 'onBoard') {
        return {
          ...pc,
          nodeId: null,
          isHidden: true,
        };
      }
      return {
        ...pc,
        isHidden: cloak > 0 && pc.location === 'onBoard',
      };
    });
  }

  const isCurrentTurnViewer = game.currentTurnUid === viewerUid || game.status === 'finished';
  const visibleLegalMoves = isCurrentTurnViewer ? (st.legalMoves ?? []) : [];

  // Hide exact nodeId of lastMovePath if the last mover is currently cloaked from viewer
  const lastMoverCloak = st.lastMovedUid
    ? playersMeta[st.lastMovedUid]?.cloakRollsRemaining ?? 0
    : 0;
  const hideLastPath =
    game.status !== 'finished' &&
    Boolean(st.lastMovedUid) &&
    st.lastMovedUid !== viewerUid &&
    lastMoverCloak > 0;

  return {
    ...game,
    state: {
      ...st,
      piecesByUid: sanitizedPiecesByUid,
      playersMeta,
      legalMoves: visibleLegalMoves,
      lastMovePath: hideLastPath ? null : st.lastMovePath,
      // Never expose internal idempotency action log to clients
      processedActionIds: undefined,
    } as unknown as Record<string, unknown>,
  };
}

export interface ShadowThreadsPublicDoc {
  gameId: string;
  roomId?: string;
  status: RoomGameState['status'];
  mapId: string;
  currentTurnUid: string;
  winnerUid?: string;
  winnerName?: string;
  phase: ShadowThreadsState['phase'];
  turnNumber: number;
  roundRollCount: number;
  lastRoll: number | null;
  lastRollerUid: string | null;
  cloakNodeIds: string[];
  playerCloakRollsRemaining: Record<string, number>;
  playerColors: Record<string, ShadowColor>;
  playersMeta: Record<string, ShadowPlayerMeta>;
  visiblePiecesByUid: Record<string, ShadowPiece[]>;
  lastEatEvent: ShadowEatEvent | null;
  lastCloakEvent: ShadowThreadsState['lastCloakEvent'];
  lastEvent: string;
  turnStartsAt: number;
  turnDurationMs: number;
  turnDeadlineAt: number;
  updatedAt: number;
}

export interface ShadowThreadsPrivatePositionsDoc {
  uid: string;
  gameId: string;
  pieces: ShadowPiece[];
  legalMoves: ShadowLegalMove[];
  cloakRollsRemaining: number;
  updatedAt: number;
}

/**
 * Splits authoritative game state into:
 * 1) `publicState`: readable by all room members (cloaked opponents' `nodeId` strictly stripped to `null`).
 * 2) `privatePositionsByUid`: one document per player readable ONLY by `request.auth.uid == uid`.
 */
export function buildFirebaseSplitStates(game: RoomGameState): {
  publicState: ShadowThreadsPublicDoc;
  privatePositionsByUid: Record<string, ShadowThreadsPrivatePositionsDoc>;
} {
  const st = game.state as unknown as ShadowThreadsState;
  const playersMeta = buildPlayersMeta(st, game.players);
  const visiblePiecesByUid: Record<string, ShadowPiece[]> = {};
  const privatePositionsByUid: Record<string, ShadowThreadsPrivatePositionsDoc> = {};

  for (const [uid, pieces] of Object.entries(st.piecesByUid ?? {})) {
    const cloak = playersMeta[uid]?.cloakRollsRemaining ?? 0;
    const hideInPublic = game.status !== 'finished' && cloak > 0;

    visiblePiecesByUid[uid] = pieces.map((pc) => ({
      ...pc,
      nodeId: hideInPublic && pc.location === 'onBoard' ? null : pc.nodeId,
      isHidden: cloak > 0 && pc.location === 'onBoard',
    }));

    privatePositionsByUid[uid] = {
      uid,
      gameId: game.id,
      pieces: pieces.map((pc) => ({
        ...pc,
        isHidden: cloak > 0 && pc.location === 'onBoard',
      })),
      legalMoves: game.currentTurnUid === uid ? (st.legalMoves ?? []) : [],
      cloakRollsRemaining: cloak,
      updatedAt: game.updatedAt,
    };
  }

  return {
    publicState: {
      gameId: game.id,
      roomId: game.roomId,
      status: game.status,
      mapId: st.mapId,
      currentTurnUid: game.currentTurnUid,
      winnerUid: game.winnerUid,
      winnerName: game.winnerName,
      phase: st.phase,
      turnNumber: st.turnNumber,
      roundRollCount: st.roundRollCount,
      lastRoll: st.lastRoll,
      lastRollerUid: st.lastRollerUid,
      cloakNodeIds: [...(st.cloakNodeIds ?? [])],
      playerCloakRollsRemaining: { ...(st.playerCloakRollsRemaining ?? {}) },
      playerColors: { ...(st.playerColors ?? {}) },
      playersMeta,
      visiblePiecesByUid,
      lastEatEvent: st.lastEatEvent ?? null,
      lastCloakEvent: st.lastCloakEvent ?? null,
      lastEvent: st.lastEvent,
      turnStartsAt: st.turnStartsAt,
      turnDurationMs: st.turnDurationMs,
      turnDeadlineAt: st.turnDeadlineAt,
      updatedAt: game.updatedAt,
    },
    privatePositionsByUid,
  };
}

export function scoreShadowPlayerProgress(game: RoomGameState, uid: string): number {
  const st = game.state as unknown as ShadowThreadsState;
  const pieces = st.piecesByUid?.[uid] ?? [];
  let score = 0;
  for (const pc of pieces) {
    if (pc.location === 'finished') {
      score += 1000;
    } else if (pc.location === 'onBoard' && pc.nodeId) {
      const ring = nodeById.get(pc.nodeId)?.ring ?? 1;
      score += ring * 100;
    }
  }
  return score;
}

export function pickShadowThreadsBotAction(
  game: RoomGameState,
  botUid: string
): Record<string, unknown> | null {
  if (game.status !== 'playing' || game.currentTurnUid !== botUid) return null;
  const st = game.state as unknown as ShadowThreadsState;
  const actionId = `bot_${Date.now()}_${randomInt(1000, 9999)}`;

  if (st.phase === 'awaiting_roll') {
    return { type: 'roll', actionId };
  }
  if (st.phase === 'awaiting_move' && (st.legalMoves?.length ?? 0) > 0) {
    const scored = st.legalMoves.map((m) => {
      let score = randomInt(0, 12);
      if (m.willFinish) score += 500;
      if (m.willCaptureExposed) score += 260;
      if (m.willTriggerCloak && (st.playerCloakRollsRemaining[botUid] ?? 0) === 0) score += 140;
      if (m.willCrossBridge) score += 85;
      const targetRing = nodeById.get(m.targetNodeId)?.ring ?? 1;
      score += targetRing * 45;
      return { move: m, score };
    });
    scored.sort((a, b) => b.score - a.score);
    const best = scored[0].move;
    return {
      type: 'move',
      actionId,
      pieceId: best.pieceId,
      targetNodeId: best.targetNodeId,
    };
  }
  return { type: 'timeout', actionId };
}
