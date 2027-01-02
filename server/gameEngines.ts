import { randomInt } from 'node:crypto';
import type {
  DominoMatchMode,
  DominoRoundRecord,
  GameScope,
  MatchPlayerOutcome,
  MatchSummaryResult,
  RoomGamePlayer,
  RoomGameState,
  RoomGameType,
  TukTukShoveState,
} from '../src/types.ts';
import {
  applyTukTukLaunch,
  createInitialTukTukState,
  getTukTukColorForSeat,
  getTukTukRankingScore,
} from '../src/game-engine/tukTukEngine.ts';

export interface GameActionResult {
  ok: boolean;
  game?: RoomGameState;
  error?: string;
  eventText?: string;
}

const PLAYER_COLORS: Array<'red' | 'green' | 'yellow' | 'blue'> = [
  'red',
  'green',
  'yellow',
  'blue',
];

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

export function getGameArabicTitle(gameType: RoomGameType): string {
  switch (gameType) {
    case 'domino':
      return 'الدومينو';
    case 'snakes_ladders':
      return 'الحية والدرج';
    case 'chess':
      return 'الشطرنج';
    case 'uno':
      return 'أونو';
    case 'tuk_tuk_shove':
      return 'دفرة التكتك';
  }
}

/* ============================================================================
 * 1. DOMINOES (الدومينو الكلاسيكية — دبل ستة 28 قطعة)
 * ========================================================================== */

export interface DominoTile {
  id: string;
  a: number;
  b: number;
}

export interface DominoPlacedTile {
  id: string;
  a: number;
  b: number;
  leftVal: number;
  rightVal: number;
  ownerUid: string;
}

export const DOMINO_TURN_TIMEOUT_MS = 30_000;

export function makeDominoTurnTiming(now: number): {
  turnStartsAt: number;
  turnDurationMs: number;
  turnDeadlineAt: number;
} {
  return {
    turnStartsAt: now,
    turnDurationMs: DOMINO_TURN_TIMEOUT_MS,
    turnDeadlineAt: now + DOMINO_TURN_TIMEOUT_MS,
  };
}

export interface DominoState {
  hands: Record<string, DominoTile[]>;
  handCounts?: Record<string, number>;
  boneyard: DominoTile[];
  boneyardCount?: number;
  chain: DominoPlacedTile[];
  leftEnd: number | null;
  rightEnd: number | null;
  consecutivePasses: number;
  roundNumber: number;
  matchMode?: DominoMatchMode;
  targetPoints?: number;
  roundScores?: Record<string, number>;
  roundsHistory?: DominoRoundRecord[];
  lastEvent: string;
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
}

export function normalizeDominoMatchConfig(
  matchMode?: unknown,
  targetPoints?: unknown
): { matchMode: DominoMatchMode; targetPoints: number } {
  if (matchMode === 'single_round') {
    return { matchMode: 'single_round', targetPoints: 0 };
  }
  const num = Number(targetPoints);
  if (num === 201) {
    return { matchMode: 'points', targetPoints: 201 };
  }
  return { matchMode: 'points', targetPoints: 101 };
}

function buildDominoDeck(): DominoTile[] {
  const tiles: DominoTile[] = [];
  for (let a = 0; a <= 6; a++) {
    for (let b = a; b <= 6; b++) {
      tiles.push({ id: `dom_${a}_${b}`, a, b });
    }
  }
  return shuffleWithCrypto(tiles);
}

function dealDominoRound(players: RoomGamePlayer[]): {
  hands: Record<string, DominoTile[]>;
  boneyard: DominoTile[];
  starterUid: string;
} {
  const deck = buildDominoDeck();
  const hands: Record<string, DominoTile[]> = {};
  const perPlayer = 7;
  let cursor = 0;
  for (const p of players) {
    hands[p.uid] = deck.slice(cursor, cursor + perPlayer);
    cursor += perPlayer;
  }
  const boneyard = deck.slice(cursor);

  // Pick player with highest double (or highest pip tile) as starter
  let starterUid = players[0]?.uid ?? '';
  let bestDouble = -1;
  let bestSum = -1;
  for (const p of players) {
    for (const t of hands[p.uid] ?? []) {
      if (t.a === t.b && t.a > bestDouble) {
        bestDouble = t.a;
        starterUid = p.uid;
      } else if (bestDouble === -1 && t.a + t.b > bestSum) {
        bestSum = t.a + t.b;
        starterUid = p.uid;
      }
    }
  }

  return { hands, boneyard, starterUid };
}

export function getDominoPlayableSides(
  tile: DominoTile,
  leftEnd: number | null,
  rightEnd: number | null
): Array<'left' | 'right'> {
  if (leftEnd === null || rightEnd === null) return ['right'];
  const sides: Array<'left' | 'right'> = [];
  if (tile.a === leftEnd || tile.b === leftEnd) sides.push('left');
  if (tile.a === rightEnd || tile.b === rightEnd) sides.push('right');
  return sides;
}

export function createDominoGame(
  id: string,
  scope: GameScope,
  host: RoomGamePlayer,
  roomId?: string,
  matchConfig?: { matchMode?: DominoMatchMode; targetPoints?: number }
): RoomGameState {
  const now = Date.now();
  const cfg = normalizeDominoMatchConfig(matchConfig?.matchMode, matchConfig?.targetPoints);
  return {
    id,
    scope,
    roomId,
    gameType: 'domino',
    matchMode: cfg.matchMode,
    targetPoints: cfg.targetPoints,
    status: 'waiting',
    hostUid: host.uid,
    players: [{ ...host, seat: 0, color: 'red' }],
    currentTurnUid: host.uid,
    state: {
      hands: { [host.uid]: [] },
      handCounts: { [host.uid]: 0 },
      boneyard: [],
      boneyardCount: 28,
      chain: [],
      leftEnd: null,
      rightEnd: null,
      consecutivePasses: 0,
      roundNumber: 1,
      matchMode: cfg.matchMode,
      targetPoints: cfg.targetPoints,
      roundScores: { [host.uid]: 0 },
      roundsHistory: [],
      lastEvent: 'بانتظار انضمام اللاعبين وبدء الدومينو',
    } satisfies DominoState as unknown as Record<string, unknown>,
    createdAt: now,
    updatedAt: now,
  };
}

export function getActivePlayers(
  game: Pick<RoomGameState, 'players' | 'forfeitedUids'>
): RoomGamePlayer[] {
  const forfeited = new Set(game.forfeitedUids ?? []);
  return game.players.filter((p) => !forfeited.has(p.uid));
}

export function getNextActivePlayerUid(
  game: Pick<RoomGameState, 'players' | 'forfeitedUids'>,
  fromUid: string
): string {
  const forfeited = new Set(game.forfeitedUids ?? []);
  const total = game.players.length;
  if (total === 0) return fromUid;
  const startIdx = Math.max(0, game.players.findIndex((p) => p.uid === fromUid));
  for (let offset = 1; offset <= total; offset++) {
    const candidate = game.players[(startIdx + offset) % total];
    if (candidate && !forfeited.has(candidate.uid)) {
      return candidate.uid;
    }
  }
  return fromUid;
}

export function applyDominoAction(
  game: RoomGameState,
  actorUid: string,
  action: { type: string; tileId?: string; side?: 'left' | 'right'; enabled?: boolean }
): GameActionResult {
  if (game.status !== 'playing') {
    return { ok: false, error: 'مباراة الدومينو ليست قيد التشغيل.' };
  }
  if ((game.forfeitedUids ?? []).includes(actorUid)) {
    return { ok: false, error: 'لقد انسحبت من هذه الجولة بالفعل.' };
  }
  const st = game.state as unknown as DominoState;
  const actorIdx = game.players.findIndex((p) => p.uid === actorUid);
  if (actorIdx < 0) return { ok: false, error: 'أنت لست لاعباً في هذه الطاولة.' };
  const actor = game.players[actorIdx];

  if (action.type === 'toggle_auto') {
    const prevAuto = st.autoPlayByUid ?? {};
    const nextEnabled =
      typeof action.enabled === 'boolean' ? action.enabled : !Boolean(prevAuto[actorUid]);
    const nextAutoPlay = { ...prevAuto, [actorUid]: nextEnabled };
    const now = Date.now();
    const refreshTurnTiming =
      !nextEnabled && game.currentTurnUid === actorUid && st.phase !== 'round_summary';
    const eventText = nextEnabled
      ? `فعّل ${actor.displayName} اللعب التلقائي`
      : `عاد ${actor.displayName} للعب اليدوي`;
    const updated: RoomGameState = {
      ...game,
      state: {
        ...st,
        autoPlayByUid: nextAutoPlay,
        ...(refreshTurnTiming ? makeDominoTurnTiming(now) : {}),
        lastEvent: eventText,
      } satisfies DominoState as unknown as Record<string, unknown>,
      updatedAt: now,
    };
    return { ok: true, game: updated, eventText };
  }

  if (action.type === 'timeout') {
    if (st.phase === 'round_summary') {
      return { ok: true, game };
    }
    if (game.currentTurnUid !== actorUid) {
      return { ok: true, game };
    }
    const now = Date.now();
    const nextAutoPlay = { ...(st.autoPlayByUid ?? {}), [actorUid]: true };
    const updated: RoomGameState = {
      ...game,
      state: {
        ...st,
        autoPlayByUid: nextAutoPlay,
        lastEvent: '',
      } satisfies DominoState as unknown as Record<string, unknown>,
      updatedAt: now,
    };
    return { ok: true, game: updated, eventText: '' };
  }

  if (action.type === 'next_round') {
    if (st.phase !== 'round_summary') {
      return { ok: true, game };
    }
    const activePlayers = getActivePlayers(game);
    const roundParticipants = activePlayers.length >= 2 ? activePlayers : game.players;
    const nextRoundNum = (st.roundNumber || 1) + 1;
    const dealt = dealDominoRound(roundParticipants);
    const starterName =
      roundParticipants.find((p) => p.uid === dealt.starterUid)?.displayName ?? actor.displayName;
    const eventText = `بدأت الجولة ${nextRoundNum} — يبدأ ${starterName}`;

    const now = Date.now();
    const updated: RoomGameState = {
      ...game,
      status: 'playing',
      currentTurnUid: dealt.starterUid,
      state: {
        ...st,
        hands: dealt.hands,
        boneyard: dealt.boneyard,
        boneyardCount: dealt.boneyard.length,
        chain: [],
        leftEnd: null,
        rightEnd: null,
        consecutivePasses: 0,
        roundNumber: nextRoundNum,
        pipTotals: undefined,
        phase: 'playing',
        roundSummaryEndsAt: undefined,
        pendingRoundWinnerUid: undefined,
        lastPassedUid: undefined,
        lastPassedAt: undefined,
        ...makeDominoTurnTiming(now),
        lastEvent: eventText,
      } satisfies DominoState as unknown as Record<string, unknown>,
      updatedAt: now,
    };
    return { ok: true, game: updated, eventText };
  }

  if (st.phase === 'round_summary') {
    return { ok: false, error: 'يتم عرض نتيجة الجولة الحالية — اضغط بدء الجولة التالية.' };
  }

  if (game.currentTurnUid !== actorUid) {
    return { ok: false, error: 'ليس دورك الآن.' };
  }

  const nextUid = getNextActivePlayerUid(game, actorUid);
  const myHand = [...(st.hands[actorUid] ?? [])];

  const resolveDominoRoundEnd = (
    winner: RoomGamePlayer,
    reason: 'domino' | 'blocked',
    handsMap: Record<string, DominoTile[]>,
    pipTotals: Record<string, number>,
    nextChain: DominoPlacedTile[],
    nextLeftEnd: number | null,
    nextRightEnd: number | null,
    passesCount: number
  ): GameActionResult => {
    const mode: DominoMatchMode = st.matchMode ?? game.matchMode ?? 'points';
    const targetPts =
      mode === 'single_round' ? 0 : st.targetPoints ?? game.targetPoints ?? 101;
    const activePlayers = getActivePlayers(game);
    const activeSet = new Set(activePlayers.map((p) => p.uid));

    const winnerPips = pipTotals[winner.uid] ?? 0;
    const opponentsPips = game.players.reduce((sum, p) => {
      if (p.uid === winner.uid) return sum;
      if (activeSet.size > 0 && !activeSet.has(p.uid)) return sum;
      return sum + (pipTotals[p.uid] ?? 0);
    }, 0);
    const rawDiff = reason === 'domino' ? opponentsPips : opponentsPips - winnerPips;
    const pointsAwarded = Math.max(1, rawDiff);

    const nextScores: Record<string, number> = { ...(st.roundScores ?? {}) };
    for (const p of game.players) {
      if (typeof nextScores[p.uid] !== 'number') {
        nextScores[p.uid] = 0;
      }
    }
    nextScores[winner.uid] = (nextScores[winner.uid] ?? 0) + pointsAwarded;

    const handsSnapshot: Record<string, DominoTile[]> = {};
    for (const p of game.players) {
      handsSnapshot[p.uid] = [...(handsMap[p.uid] ?? [])];
    }

    const roundRec: DominoRoundRecord = {
      roundNumber: st.roundNumber || 1,
      winnerUid: winner.uid,
      winnerName: winner.displayName,
      pointsAwarded,
      reason,
      scoresSnapshot: { ...nextScores },
      pipTotals: { ...pipTotals },
      handsSnapshot,
      endedAt: Date.now(),
    };
    const nextHistory = [...(st.roundsHistory ?? []), roundRec];

    const matchFinished =
      mode === 'single_round' || (nextScores[winner.uid] ?? 0) >= targetPts;

    if (matchFinished) {
      const eventText =
        mode === 'single_round'
          ? reason === 'domino'
            ? `أنهى ${winner.displayName} جميع قطعه وفاز بالجولة الحاسمة!`
            : `أُغلقت السلسلة! فاز ${winner.displayName} بأقل نقاط (${winnerPips})`
          : `فاز ${winner.displayName} بالمباراة بعد بلوغ ${nextScores[winner.uid]} / ${targetPts} نقطة!`;

      const updated: RoomGameState = {
        ...game,
        status: 'finished',
        currentTurnUid: winner.uid,
        winnerUid: winner.uid,
        winnerName: winner.displayName,
        state: {
          ...st,
          hands: handsMap,
          chain: nextChain,
          leftEnd: nextLeftEnd,
          rightEnd: nextRightEnd,
          consecutivePasses: passesCount,
          roundScores: nextScores,
          roundsHistory: nextHistory,
          pipTotals,
          phase: 'playing',
          roundSummaryEndsAt: undefined,
          pendingRoundWinnerUid: undefined,
          lastEvent: eventText,
        } satisfies DominoState as unknown as Record<string, unknown>,
        updatedAt: Date.now(),
      };
      return { ok: true, game: updated, eventText };
    }

    // Multi-round points mode: pause cleanly in round_summary so every player sees remaining tiles & earned points before the next round starts
    const eventText = `انتهت الجولة ${roundRec.roundNumber}! فاز ${winner.displayName} (+${pointsAwarded} نقطة)`;
    const updated: RoomGameState = {
      ...game,
      status: 'playing',
      currentTurnUid: winner.uid,
      state: {
        ...st,
        hands: handsMap,
        chain: nextChain,
        leftEnd: nextLeftEnd,
        rightEnd: nextRightEnd,
        consecutivePasses: passesCount,
        roundScores: nextScores,
        roundsHistory: nextHistory,
        pipTotals,
        phase: 'round_summary',
        roundSummaryEndsAt: Date.now() + 8500,
        pendingRoundWinnerUid: winner.uid,
        lastEvent: eventText,
      } satisfies DominoState as unknown as Record<string, unknown>,
      updatedAt: Date.now(),
    };
    return { ok: true, game: updated, eventText };
  };

  if (action.type === 'play_tile') {
    const tileIdx = myHand.findIndex((t) => t.id === action.tileId);
    if (tileIdx < 0) {
      return { ok: false, error: 'هذه القطعة غير موجودة في يدك.' };
    }
    const tile = myHand[tileIdx];
    const validSides = getDominoPlayableSides(tile, st.leftEnd, st.rightEnd);
    if (validSides.length === 0) {
      return { ok: false, error: 'لا تطابق هذه القطعة طرفي السلسلة حالياً.' };
    }

    const chosenSide: 'left' | 'right' =
      st.chain.length === 0
        ? 'right'
        : action.side && validSides.includes(action.side)
          ? action.side
          : validSides[0];

    let placed: DominoPlacedTile;
    let nextLeftEnd = st.leftEnd;
    let nextRightEnd = st.rightEnd;
    const nextChain = [...st.chain];

    if (st.chain.length === 0 || st.leftEnd === null || st.rightEnd === null) {
      placed = {
        id: tile.id,
        a: tile.a,
        b: tile.b,
        leftVal: tile.a,
        rightVal: tile.b,
        ownerUid: actorUid,
      };
      nextLeftEnd = tile.a;
      nextRightEnd = tile.b;
      nextChain.push(placed);
    } else if (chosenSide === 'left') {
      const target = st.leftEnd;
      const leftVal = tile.b === target ? tile.a : tile.b;
      const rightVal = target;
      placed = {
        id: tile.id,
        a: tile.a,
        b: tile.b,
        leftVal,
        rightVal,
        ownerUid: actorUid,
      };
      nextLeftEnd = leftVal;
      nextChain.unshift(placed);
    } else {
      const target = st.rightEnd;
      const leftVal = target;
      const rightVal = tile.a === target ? tile.b : tile.a;
      placed = {
        id: tile.id,
        a: tile.a,
        b: tile.b,
        leftVal,
        rightVal,
        ownerUid: actorUid,
      };
      nextRightEnd = rightVal;
      nextChain.push(placed);
    }

    myHand.splice(tileIdx, 1);
    const nextHands: Record<string, DominoTile[]> = { ...st.hands, [actorUid]: myHand };
    const wonRound = myHand.length === 0;
    const pipTotals: Record<string, number> = {};
    for (const p of game.players) {
      pipTotals[p.uid] = (nextHands[p.uid] ?? []).reduce((sum, t) => sum + t.a + t.b, 0);
    }

    if (wonRound) {
      return resolveDominoRoundEnd(
        actor,
        'domino',
        nextHands,
        pipTotals,
        nextChain,
        nextLeftEnd,
        nextRightEnd,
        0
      );
    }

    const eventText = `${actor.displayName} لعب [${tile.a}|${tile.b}]`;

    const now = Date.now();
    const updated: RoomGameState = {
      ...game,
      status: 'playing',
      currentTurnUid: nextUid,
      state: {
        ...st,
        hands: nextHands,
        chain: nextChain,
        leftEnd: nextLeftEnd,
        rightEnd: nextRightEnd,
        consecutivePasses: 0,
        lastEvent: eventText,
        pipTotals: undefined,
        lastPassedUid: undefined,
        lastPassedAt: undefined,
        ...makeDominoTurnTiming(now),
      } satisfies DominoState as unknown as Record<string, unknown>,
      updatedAt: now,
    };
    return { ok: true, game: updated, eventText };
  }

  if (action.type === 'draw') {
    const hasPlayable = myHand.some(
      (t) => getDominoPlayableSides(t, st.leftEnd, st.rightEnd).length > 0
    );
    if (hasPlayable) {
      return { ok: false, error: 'لديك قطعة صالحة للعب؛ لا يمكنك السحب من الساحة.' };
    }
    if (st.boneyard.length === 0) {
      return { ok: false, error: 'الساحة فارغة — اضغط تمرير الدور.' };
    }

    const now = Date.now();
    const nextBoneyard = [...st.boneyard];
    const drawn = nextBoneyard.shift()!;
    const nextHands = { ...st.hands, [actorUid]: [...myHand, drawn] };
    const eventText = `${actor.displayName} سحب قطعة من الساحة`;

    const updated: RoomGameState = {
      ...game,
      state: {
        ...st,
        hands: nextHands,
        boneyard: nextBoneyard,
        boneyardCount: nextBoneyard.length,
        consecutivePasses: 0,
        lastEvent: eventText,
        // Keep enough time so drawing multiple unplayable tiles sequentially never triggers a false timeout
        turnDeadlineAt: Math.max(st.turnDeadlineAt ?? 0, now + 6000),
      } satisfies DominoState as unknown as Record<string, unknown>,
      updatedAt: now,
    };
    return { ok: true, game: updated, eventText };
  }

  if (action.type === 'pass') {
    const hasPlayable = myHand.some(
      (t) => getDominoPlayableSides(t, st.leftEnd, st.rightEnd).length > 0
    );
    if (hasPlayable) {
      return { ok: false, error: 'لديك قطعة صالحة للعب حالياً.' };
    }
    if (st.boneyard.length > 0) {
      return { ok: false, error: 'لا تزال هناك قطع في الساحة، يجب السحب أولاً.' };
    }

    const passes = st.consecutivePasses + 1;
    const activePlayers = getActivePlayers(game);
    const isBlocked = passes >= Math.max(1, activePlayers.length);
    if (isBlocked) {
      const pipTotals: Record<string, number> = {};
      for (const p of game.players) {
        pipTotals[p.uid] = (st.hands[p.uid] ?? []).reduce((sum, t) => sum + t.a + t.b, 0);
      }
      const candidates = activePlayers.length > 0 ? activePlayers : game.players;
      let bestPlayer = candidates[0];
      let minPips = Number.POSITIVE_INFINITY;
      let minTiles = Number.POSITIVE_INFINITY;
      for (const p of candidates) {
        const total = pipTotals[p.uid] ?? 0;
        const count = (st.hands[p.uid] ?? []).length;
        if (total < minPips || (total === minPips && count < minTiles)) {
          minPips = total;
          minTiles = count;
          bestPlayer = p;
        }
      }
      return resolveDominoRoundEnd(
        bestPlayer,
        'blocked',
        st.hands,
        pipTotals,
        st.chain,
        st.leftEnd,
        st.rightEnd,
        passes
      );
    }

    const now = Date.now();
    const eventText = `${actor.displayName} مرّر الدور`;
    const updated: RoomGameState = {
      ...game,
      currentTurnUid: nextUid,
      state: {
        ...st,
        consecutivePasses: passes,
        lastPassedUid: actorUid,
        lastPassedAt: now,
        ...makeDominoTurnTiming(now),
        lastEvent: eventText,
      } satisfies DominoState as unknown as Record<string, unknown>,
      updatedAt: now,
    };
    return { ok: true, game: updated, eventText };
  }

  return { ok: false, error: 'إجراء غير مدعوم في لعبة الدومينو.' };
}

/* ============================================================================
 * 2. SNAKES & LADDERS (الحية والدرج — السلم والثعبان 1..100)
 * ========================================================================== */

export const SNAKES_LADDERS_LADDERS: Record<number, number> = {
  4: 25,
  13: 46,
  33: 49,
  42: 63,
  50: 69,
  62: 81,
  74: 92,
};

export const SNAKES_LADDERS_SNAKES: Record<number, number> = {
  27: 5,
  40: 3,
  43: 18,
  54: 31,
  66: 45,
  76: 58,
  89: 53,
  99: 41,
};

export const SNAKES_TURN_TIMEOUT_MS = 15_000;
export const SNAKES_AUTO_ROLL_DELAY_MS = 2600;

export function estimateSnakesMoveAnimationMs(
  lastMove: SnakesLaddersMoveRecord | null | undefined
): number {
  if (!lastMove) return 0;
  const fromSq = lastMove.from ?? 0;
  const landedSq = lastMove.landed ?? 0;
  const finalSq = lastMove.finalPos ?? 0;
  const stepsMs =
    fromSq === 0 && finalSq === 1
      ? 480
      : landedSq > fromSq
        ? (landedSq - fromSq) * 360
        : lastMove.transitionType === 'overshoot'
          ? 420
          : 0;
  const slideMs = fromSq >= 1 && landedSq !== finalSq ? 1140 : 0;
  return Math.min(6000, 1620 + 150 + stepsMs + slideMs + 200);
}

export interface SnakesLaddersMoveRecord {
  uid: string;
  roll: number;
  from: number;
  landed: number;
  finalPos: number;
  transitionType: 'normal' | 'ladder' | 'snake' | 'overshoot';
  timestamp: number;
}

export interface SnakesLaddersState {
  positions: Record<string, number>;
  ladders: Record<number, number>;
  snakes: Record<number, number>;
  lastRoll: number | null;
  lastRollerUid: string | null;
  lastMove: SnakesLaddersMoveRecord | null;
  consecutiveSixes: number;
  lastEvent: string;
  autoPlayByUid?: Record<string, boolean>;
  turnStartsAt?: number;
  turnDurationMs?: number;
  turnDeadlineAt?: number;
}

export function createSnakesLaddersGame(
  id: string,
  scope: GameScope,
  host: RoomGamePlayer,
  roomId?: string
): RoomGameState {
  const now = Date.now();
  return {
    id,
    scope,
    roomId,
    gameType: 'snakes_ladders',
    status: 'waiting',
    hostUid: host.uid,
    players: [{ ...host, seat: 0, color: 'red' }],
    currentTurnUid: host.uid,
    state: {
      positions: { [host.uid]: 0 },
      ladders: SNAKES_LADDERS_LADDERS,
      snakes: SNAKES_LADDERS_SNAKES,
      lastRoll: null,
      lastRollerUid: null,
      lastMove: null,
      consecutiveSixes: 0,
      autoPlayByUid: {},
      lastEvent: 'بانتظار انضمام اللاعبين لسباق الحية والدرج',
    } satisfies SnakesLaddersState as unknown as Record<string, unknown>,
    createdAt: now,
    updatedAt: now,
  };
}

function computeNextSnakesTiming(
  now: number,
  animMs: number,
  nextTurnUid: string,
  autoPlayByUid: Record<string, boolean>
): { turnStartsAt: number; turnDurationMs: number; turnDeadlineAt: number } {
  const isBotOrAuto =
    nextTurnUid.startsWith('bot_practice_') || Boolean(autoPlayByUid[nextTurnUid]);
  const turnStartsAt = now + animMs;
  const turnDurationMs = isBotOrAuto ? SNAKES_AUTO_ROLL_DELAY_MS : SNAKES_TURN_TIMEOUT_MS;
  return {
    turnStartsAt,
    turnDurationMs,
    turnDeadlineAt: turnStartsAt + turnDurationMs,
  };
}

export function applySnakesLaddersAction(
  game: RoomGameState,
  actorUid: string,
  action: { type: string; isAuto?: boolean; enabled?: boolean }
): GameActionResult {
  if (game.status !== 'playing') {
    return { ok: false, error: 'مباراة الحية والدرج ليست قيد التشغيل.' };
  }
  if ((game.forfeitedUids ?? []).includes(actorUid)) {
    return { ok: false, error: 'لقد انسحبت من هذه الجولة بالفعل.' };
  }

  const st = game.state as unknown as SnakesLaddersState;
  const actorIdx = game.players.findIndex((p) => p.uid === actorUid);
  if (actorIdx < 0) return { ok: false, error: 'أنت لست لاعباً في هذه الطاولة.' };
  const actor = game.players[actorIdx];

  if (action.type === 'toggle_auto') {
    const now = Date.now();
    const prevAuto = st.autoPlayByUid ?? {};
    const nextEnabled =
      typeof action.enabled === 'boolean' ? action.enabled : !Boolean(prevAuto[actorUid]);
    const nextAutoPlay = { ...prevAuto, [actorUid]: nextEnabled };
    let nextTurnStartsAt = st.turnStartsAt ?? now;
    let nextTurnDurationMs = st.turnDurationMs ?? SNAKES_TURN_TIMEOUT_MS;
    let nextTurnDeadlineAt = st.turnDeadlineAt ?? (nextTurnStartsAt + nextTurnDurationMs);

    if (game.currentTurnUid === actorUid && !actorUid.startsWith('bot_practice_')) {
      nextTurnStartsAt = Math.max(now, st.turnStartsAt ?? now);
      nextTurnDurationMs = nextEnabled ? SNAKES_AUTO_ROLL_DELAY_MS : SNAKES_TURN_TIMEOUT_MS;
      nextTurnDeadlineAt = nextTurnStartsAt + nextTurnDurationMs;
    }

    const eventText = nextEnabled
      ? `فعّل ${actor.displayName} اللعب التلقائي`
      : `عاد ${actor.displayName} للعب اليدوي`;

    const updated: RoomGameState = {
      ...game,
      state: {
        ...st,
        autoPlayByUid: nextAutoPlay,
        turnStartsAt: nextTurnStartsAt,
        turnDurationMs: nextTurnDurationMs,
        turnDeadlineAt: nextTurnDeadlineAt,
        lastEvent: eventText,
      } satisfies SnakesLaddersState as unknown as Record<string, unknown>,
      updatedAt: now,
    };
    return { ok: true, game: updated, eventText };
  }

  if (game.currentTurnUid !== actorUid) {
    return { ok: false, error: 'ليس دورك الآن.' };
  }
  if (action.type !== 'roll') {
    return { ok: false, error: 'إجراء غير مدعوم في لعبة الحية والدرج.' };
  }

  const nextUid = getNextActivePlayerUid(game, actorUid);
  const now = Date.now();
  const moveTs = Math.max(now, (st.lastMove?.timestamp ?? 0) + 1);
  const nextAutoPlay: Record<string, boolean> = { ...(st.autoPlayByUid ?? {}) };
  const isAutoRoll = Boolean(action.isAuto);
  if (!actorUid.startsWith('bot_practice_')) {
    nextAutoPlay[actorUid] = isAutoRoll;
  }

  const roll = randomInt(1, 7);
  const currentPos = st.positions[actorUid] ?? 0;
  const nextSixStreak = roll === 6 ? st.consecutiveSixes + 1 : 0;

  let landed = currentPos;
  let finalPos = currentPos;
  let transitionType: SnakesLaddersMoveRecord['transitionType'] = 'normal';
  let eventText = '';

  if (nextSixStreak >= 3) {
    landed = currentPos;
    finalPos = currentPos;
    transitionType = 'overshoot';
    const moveRecord: SnakesLaddersMoveRecord = {
      uid: actorUid,
      roll,
      from: currentPos,
      landed,
      finalPos,
      transitionType,
      timestamp: moveTs,
    };
    const animMs = estimateSnakesMoveAnimationMs(moveRecord);
    const timing = computeNextSnakesTiming(now, animMs, nextUid, nextAutoPlay);
    eventText = `${isAutoRoll ? '(تلقائي) ' : ''}${actor.displayName} رمى 6 ثلاث مرات متتالية — ينتقل الدور`;
    const updated: RoomGameState = {
      ...game,
      currentTurnUid: nextUid,
      state: {
        ...st,
        lastRoll: roll,
        lastRollerUid: actorUid,
        consecutiveSixes: 0,
        autoPlayByUid: nextAutoPlay,
        turnStartsAt: timing.turnStartsAt,
        turnDurationMs: timing.turnDurationMs,
        turnDeadlineAt: timing.turnDeadlineAt,
        lastMove: moveRecord,
        lastEvent: eventText,
      } satisfies SnakesLaddersState as unknown as Record<string, unknown>,
      updatedAt: now,
    };
    return { ok: true, game: updated, eventText };
  }

  let enteredStartOnSix = false;
  if (currentPos === 0) {
    if (roll === 6) {
      landed = 1;
      finalPos = 1;
      enteredStartOnSix = true;
      eventText = `${actor.displayName} رمى 6 ووضع قطعته على البداية (1)! له رمية إضافية`;
    } else {
      landed = 0;
      finalPos = 0;
      eventText = `${actor.displayName} رمى ${roll} — يجب ظهور الرقم 6 للبدء`;
    }
  } else {
    const rawTarget = currentPos + roll;
    landed = rawTarget;
    finalPos = rawTarget;

    if (rawTarget > 100) {
      landed = currentPos;
      finalPos = currentPos;
      transitionType = 'overshoot';
      eventText = `${actor.displayName} رمى ${roll} ويحتاج ${100 - currentPos} بالضبط للوصول إلى 100`;
    } else if (st.ladders[rawTarget]) {
      finalPos = st.ladders[rawTarget];
      transitionType = 'ladder';
      eventText = `${actor.displayName} رمى ${roll} وصعد الدرج من ${rawTarget} إلى ${finalPos}!`;
    } else if (st.snakes[rawTarget]) {
      finalPos = st.snakes[rawTarget];
      transitionType = 'snake';
      eventText = `${actor.displayName} رمى ${roll} وهبط عبر الحية من ${rawTarget} إلى ${finalPos}!`;
    } else {
      eventText = `${actor.displayName} رمى ${roll} وتقدم إلى الخانة ${finalPos}`;
    }
  }

  const nextPositions = { ...st.positions, [actorUid]: finalPos };
  const won = finalPos === 100;
  const bonusTurn = !won && roll === 6 && transitionType !== 'overshoot';
  if (won) {
    eventText = `وصل ${actor.displayName} إلى الخانة 100 وفاز بسباق الحية والدرج!`;
  } else if (bonusTurn && !enteredStartOnSix) {
    eventText += ' (رمية إضافية للـ 6!)';
  }
  if (isAutoRoll && !won) {
    eventText = `لعب تلقائي · ${eventText}`;
  }

  const nextTurnUid = won ? actorUid : bonusTurn ? actorUid : nextUid;
  const moveRecord: SnakesLaddersMoveRecord = {
    uid: actorUid,
    roll,
    from: currentPos,
    landed,
    finalPos,
    transitionType,
    timestamp: moveTs,
  };
  const animMs = estimateSnakesMoveAnimationMs(moveRecord);
  const timing = won
    ? { turnStartsAt: now, turnDurationMs: 0, turnDeadlineAt: now }
    : computeNextSnakesTiming(now, animMs, nextTurnUid, nextAutoPlay);

  const updated: RoomGameState = {
    ...game,
    status: won ? 'finished' : 'playing',
    currentTurnUid: nextTurnUid,
    winnerUid: won ? actorUid : undefined,
    winnerName: won ? actor.displayName : undefined,
    state: {
      ...st,
      positions: nextPositions,
      lastRoll: roll,
      lastRollerUid: actorUid,
      consecutiveSixes: bonusTurn ? nextSixStreak : 0,
      autoPlayByUid: nextAutoPlay,
      turnStartsAt: timing.turnStartsAt,
      turnDurationMs: timing.turnDurationMs,
      turnDeadlineAt: timing.turnDeadlineAt,
      lastMove: moveRecord,
      lastEvent: eventText,
    } satisfies SnakesLaddersState as unknown as Record<string, unknown>,
    updatedAt: now,
  };

  return { ok: true, game: updated, eventText };
}

/* ============================================================================
 * 3. CHESS (الشطرنج الاحترافي)
 * ========================================================================== */

export type ChessPieceCode =
  | 'wP' | 'wN' | 'wB' | 'wR' | 'wQ' | 'wK'
  | 'bP' | 'bN' | 'bB' | 'bR' | 'bQ' | 'bK';

export interface ChessCastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export const CHESS_TURN_DURATION_MS = 30_000;

function makeChessTurnTiming(now: number): {
  turnStartsAt: number;
  turnDurationMs: number;
  turnDeadlineAt: number;
} {
  return {
    turnStartsAt: now,
    turnDurationMs: CHESS_TURN_DURATION_MS,
    turnDeadlineAt: now + CHESS_TURN_DURATION_MS,
  };
}

export interface ChessState {
  board: (ChessPieceCode | null)[][];
  turnColor: 'w' | 'b';
  castling: ChessCastlingRights;
  enPassant: [number, number] | null;
  inCheck: 'w' | 'b' | null;
  lastMove: { from: [number, number]; to: [number, number] } | null;
  moveHistory: string[];
  capturedByWhite?: ChessPieceCode[];
  capturedByBlack?: ChessPieceCode[];
  turnStartsAt?: number;
  turnDurationMs?: number;
  turnDeadlineAt?: number;
  outcome: 'ongoing' | 'checkmate' | 'stalemate' | 'resigned' | 'timeout';
}

function initialChessBoard(): (ChessPieceCode | null)[][] {
  return [
    ['bR', 'bN', 'bB', 'bQ', 'bK', 'bB', 'bN', 'bR'],
    ['bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP'],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    ['wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP'],
    ['wR', 'wN', 'wB', 'wQ', 'wK', 'wB', 'wN', 'wR'],
  ];
}

export function createChessGame(
  id: string,
  scope: GameScope,
  host: RoomGamePlayer,
  roomId?: string
): RoomGameState {
  const now = Date.now();
  return {
    id,
    scope,
    roomId,
    gameType: 'chess',
    status: 'waiting',
    hostUid: host.uid,
    players: [{ ...host, seat: 0, color: 'white' }],
    currentTurnUid: host.uid,
    state: {
      board: initialChessBoard(),
      turnColor: 'w',
      castling: { wK: true, wQ: true, bK: true, bQ: true },
      enPassant: null,
      inCheck: null,
      lastMove: null,
      moveHistory: [],
      capturedByWhite: [],
      capturedByBlack: [],
      ...makeChessTurnTiming(now),
      outcome: 'ongoing',
    } satisfies ChessState as unknown as Record<string, unknown>,
    createdAt: now,
    updatedAt: now,
  };
}

function pieceColor(p: ChessPieceCode | null): 'w' | 'b' | null {
  if (!p) return null;
  return p[0] as 'w' | 'b';
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function cloneBoard(b: (ChessPieceCode | null)[][]): (ChessPieceCode | null)[][] {
  return b.map((row) => [...row]);
}

function isSquareAttacked(
  board: (ChessPieceCode | null)[][],
  targetR: number,
  targetC: number,
  byColor: 'w' | 'b'
): boolean {
  const pawnDir = byColor === 'w' ? 1 : -1;
  for (const dc of [-1, 1]) {
    const pr = targetR + pawnDir;
    const pc = targetC + dc;
    if (inBounds(pr, pc) && board[pr][pc] === `${byColor}P`) return true;
  }
  const knightSteps = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, dc] of knightSteps) {
    const nr = targetR + dr;
    const nc = targetC + dc;
    if (inBounds(nr, nc) && board[nr][nc] === `${byColor}N`) return true;
  }
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const kr = targetR + dr;
      const kc = targetC + dc;
      if (inBounds(kr, kc) && board[kr][kc] === `${byColor}K`) return true;
    }
  }
  const ortho = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of ortho) {
    let r = targetR + dr;
    let c = targetC + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p === `${byColor}R` || p === `${byColor}Q`) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }
  const diag = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [dr, dc] of diag) {
    let r = targetR + dr;
    let c = targetC + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p === `${byColor}B` || p === `${byColor}Q`) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }
  return false;
}

function findKing(board: (ChessPieceCode | null)[][], color: 'w' | 'b'): [number, number] | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c] === `${color}K`) return [r, c];
    }
  }
  return null;
}

function isKingInCheck(board: (ChessPieceCode | null)[][], color: 'w' | 'b'): boolean {
  const kp = findKing(board, color);
  if (!kp) return false;
  const opp: 'w' | 'b' = color === 'w' ? 'b' : 'w';
  return isSquareAttacked(board, kp[0], kp[1], opp);
}

function generatePseudoMoves(
  st: ChessState,
  r: number,
  c: number
): Array<[number, number]> {
  const piece = st.board[r][c];
  if (!piece) return [];
  const color = piece[0] as 'w' | 'b';
  const kind = piece[1];
  const opp: 'w' | 'b' = color === 'w' ? 'b' : 'w';
  const moves: Array<[number, number]> = [];

  if (kind === 'P') {
    const dir = color === 'w' ? -1 : 1;
    const startRow = color === 'w' ? 6 : 1;
    if (inBounds(r + dir, c) && !st.board[r + dir][c]) {
      moves.push([r + dir, c]);
      if (r === startRow && !st.board[r + 2 * dir][c]) {
        moves.push([r + 2 * dir, c]);
      }
    }
    for (const dc of [-1, 1]) {
      const nr = r + dir;
      const nc = c + dc;
      if (!inBounds(nr, nc)) continue;
      if (pieceColor(st.board[nr][nc]) === opp) {
        moves.push([nr, nc]);
      } else if (st.enPassant && st.enPassant[0] === nr && st.enPassant[1] === nc) {
        moves.push([nr, nc]);
      }
    }
  } else if (kind === 'N') {
    const steps = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
    for (const [dr, dc] of steps) {
      const nr = r + dr;
      const nc = c + dc;
      if (inBounds(nr, nc) && pieceColor(st.board[nr][nc]) !== color) moves.push([nr, nc]);
    }
  } else if (kind === 'B' || kind === 'R' || kind === 'Q') {
    const dirs: Array<[number, number]> = [];
    if (kind === 'B' || kind === 'Q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    if (kind === 'R' || kind === 'Q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc)) {
        const tc = pieceColor(st.board[nr][nc]);
        if (!tc) {
          moves.push([nr, nc]);
        } else {
          if (tc === opp) moves.push([nr, nc]);
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  } else if (kind === 'K') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(nr, nc) && pieceColor(st.board[nr][nc]) !== color) moves.push([nr, nc]);
      }
    }
    const baseRow = color === 'w' ? 7 : 0;
    if (r === baseRow && c === 4 && !isSquareAttacked(st.board, baseRow, 4, opp)) {
      const kRight = color === 'w' ? st.castling.wK : st.castling.bK;
      const qRight = color === 'w' ? st.castling.wQ : st.castling.bQ;
      if (
        kRight &&
        !st.board[baseRow][5] &&
        !st.board[baseRow][6] &&
        st.board[baseRow][7] === `${color}R` &&
        !isSquareAttacked(st.board, baseRow, 5, opp) &&
        !isSquareAttacked(st.board, baseRow, 6, opp)
      ) {
        moves.push([baseRow, 6]);
      }
      if (
        qRight &&
        !st.board[baseRow][3] &&
        !st.board[baseRow][2] &&
        !st.board[baseRow][1] &&
        st.board[baseRow][0] === `${color}R` &&
        !isSquareAttacked(st.board, baseRow, 3, opp) &&
        !isSquareAttacked(st.board, baseRow, 2, opp)
      ) {
        moves.push([baseRow, 2]);
      }
    }
  }

  return moves;
}

function executeBoardMove(
  st: ChessState,
  from: [number, number],
  to: [number, number],
  promotion: 'Q' | 'R' | 'B' | 'N' = 'Q'
): {
  board: (ChessPieceCode | null)[][];
  nextEnPassant: [number, number] | null;
  castling: ChessCastlingRights;
  capturedPiece: ChessPieceCode | null;
} {
  const board = cloneBoard(st.board);
  const [fr, fc] = from;
  const [tr, tc] = to;
  const piece = board[fr][fc]!;
  const color = piece[0] as 'w' | 'b';
  const kind = piece[1];
  const castling = { ...st.castling };
  let nextEnPassant: [number, number] | null = null;
  let capturedPiece: ChessPieceCode | null = board[tr][tc];

  if (kind === 'P' && st.enPassant && tr === st.enPassant[0] && tc === st.enPassant[1] && !board[tr][tc]) {
    capturedPiece = board[fr][tc];
    board[fr][tc] = null;
  }

  if (kind === 'P' && Math.abs(tr - fr) === 2) {
    nextEnPassant = [(fr + tr) / 2, fc];
  }

  if (kind === 'K' && Math.abs(tc - fc) === 2) {
    if (tc === 6) {
      board[tr][5] = board[tr][7];
      board[tr][7] = null;
    } else if (tc === 2) {
      board[tr][3] = board[tr][0];
      board[tr][0] = null;
    }
  }

  board[tr][tc] = piece;
  board[fr][fc] = null;

  if (kind === 'P' && (tr === 0 || tr === 7)) {
    board[tr][tc] = `${color}${promotion}` as ChessPieceCode;
  }

  if (piece === 'wK') {
    castling.wK = false;
    castling.wQ = false;
  }
  if (piece === 'bK') {
    castling.bK = false;
    castling.bQ = false;
  }
  if (fr === 7 && fc === 7) castling.wK = false;
  if (fr === 7 && fc === 0) castling.wQ = false;
  if (fr === 0 && fc === 7) castling.bK = false;
  if (fr === 0 && fc === 0) castling.bQ = false;
  if (tr === 7 && tc === 7) castling.wK = false;
  if (tr === 7 && tc === 0) castling.wQ = false;
  if (tr === 0 && tc === 7) castling.bK = false;
  if (tr === 0 && tc === 0) castling.bQ = false;

  return { board, nextEnPassant, castling, capturedPiece };
}

export function getLegalChessMoves(st: ChessState, r: number, c: number): Array<[number, number]> {
  const piece = st.board[r]?.[c];
  if (!piece || piece[0] !== st.turnColor) return [];
  const color = st.turnColor;
  return generatePseudoMoves(st, r, c).filter(([tr, tc]) => {
    const sim = executeBoardMove(st, [r, c], [tr, tc]);
    return !isKingInCheck(sim.board, color);
  });
}

function hasAnyLegalChessMove(st: ChessState): boolean {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (pieceColor(st.board[r][c]) === st.turnColor) {
        if (getLegalChessMoves(st, r, c).length > 0) return true;
      }
    }
  }
  return false;
}

export function applyChessAction(
  game: RoomGameState,
  actorUid: string,
  action: { type: string; from?: [number, number]; to?: [number, number]; promotion?: 'Q' | 'R' | 'B' | 'N' }
): GameActionResult {
  if (game.status !== 'playing') {
    return { ok: false, error: 'مباراة الشطرنج ليست قيد اللعب.' };
  }
  const st = game.state as unknown as ChessState;
  const actorPlayer = game.players.find((p) => p.uid === actorUid);
  if (!actorPlayer) return { ok: false, error: 'أنت لست لاعباً في هذه المباراة.' };

  if (action.type === 'resign') {
    const other = game.players.find((p) => p.uid !== actorUid);
    const updated: RoomGameState = {
      ...game,
      status: 'finished',
      winnerUid: other?.uid,
      winnerName: other?.displayName ?? 'المنافس',
      state: { ...st, outcome: 'resigned' } satisfies ChessState as unknown as Record<string, unknown>,
      updatedAt: Date.now(),
    };
    return {
      ok: true,
      game: updated,
      eventText: `${actorPlayer.displayName} انسحب — فاز ${other?.displayName ?? 'المنافس'}`,
    };
  }

  if (action.type === 'timeout') {
    if (game.currentTurnUid !== actorUid) {
      return { ok: false, error: 'انتهت المهلة ليست لهذا اللاعب.' };
    }
    const other = game.players.find((p) => p.uid !== actorUid);
    const now = Date.now();
    const updated: RoomGameState = {
      ...game,
      status: 'finished',
      winnerUid: other?.uid,
      winnerName: other?.displayName ?? 'المنافس',
      state: {
        ...st,
        turnStartsAt: now,
        turnDurationMs: 0,
        turnDeadlineAt: now,
        outcome: 'timeout',
      } satisfies ChessState as unknown as Record<string, unknown>,
      updatedAt: now,
    };
    return {
      ok: true,
      game: updated,
      eventText: `انتهى وقت دور ${actorPlayer.displayName} (30 ثانية) — فاز ${other?.displayName ?? 'المنافس'}!`,
    };
  }

  if (action.type !== 'move' || !action.from || !action.to) {
    return { ok: false, error: 'بيانات الحركة غير مكتملة.' };
  }
  if (game.currentTurnUid !== actorUid) {
    return { ok: false, error: 'ليس دورك الآن.' };
  }

  const [fr, fc] = action.from;
  const [tr, tc] = action.to;
  const legal = getLegalChessMoves(st, fr, fc);
  if (!legal.some(([lr, lc]) => lr === tr && lc === tc)) {
    return { ok: false, error: 'حركة شطرنج غير قانونية.' };
  }

  const sim = executeBoardMove(st, [fr, fc], [tr, tc], action.promotion ?? 'Q');
  const nextTurnColor: 'w' | 'b' = st.turnColor === 'w' ? 'b' : 'w';
  const nextInCheck = isKingInCheck(sim.board, nextTurnColor) ? nextTurnColor : null;
  const cols = 'abcdefgh';
  const notation = `${cols[fc]}${8 - fr}→${cols[tc]}${8 - tr}`;
  const prevCapturedWhite = st.capturedByWhite ?? [];
  const prevCapturedBlack = st.capturedByBlack ?? [];
  const nextCapturedWhite =
    sim.capturedPiece && st.turnColor === 'w'
      ? [...prevCapturedWhite, sim.capturedPiece]
      : prevCapturedWhite;
  const nextCapturedBlack =
    sim.capturedPiece && st.turnColor === 'b'
      ? [...prevCapturedBlack, sim.capturedPiece]
      : prevCapturedBlack;
  const nextState: ChessState = {
    board: sim.board,
    turnColor: nextTurnColor,
    castling: sim.castling,
    enPassant: sim.nextEnPassant,
    inCheck: nextInCheck,
    lastMove: { from: [fr, fc], to: [tr, tc] },
    moveHistory: [...st.moveHistory, notation],
    capturedByWhite: nextCapturedWhite,
    capturedByBlack: nextCapturedBlack,
    ...makeChessTurnTiming(Date.now()),
    outcome: 'ongoing',
  };

  const oppHasMoves = hasAnyLegalChessMove(nextState);
  let outcome: ChessState['outcome'] = 'ongoing';
  let status: RoomGameState['status'] = 'playing';
  let winnerUid: string | undefined;
  let winnerName: string | undefined;
  let eventText = `${actorPlayer.displayName}: ${notation}`;

  if (!oppHasMoves) {
    status = 'finished';
    if (nextInCheck) {
      outcome = 'checkmate';
      winnerUid = actorUid;
      winnerName = actorPlayer.displayName;
      eventText = `كش ملك! فاز ${actorPlayer.displayName} (${notation})`;
    } else {
      outcome = 'stalemate';
      eventText = `انتهت مباراة الشطرنج بالتعادل (Stalemate)`;
    }
  } else if (nextInCheck) {
    eventText = `كش! ${actorPlayer.displayName}: ${notation}`;
  }

  nextState.outcome = outcome;
  const nextPlayer = game.players.find((p) => p.uid !== actorUid) ?? actorPlayer;
  const updated: RoomGameState = {
    ...game,
    status,
    currentTurnUid: status === 'finished' ? actorUid : nextPlayer.uid,
    winnerUid,
    winnerName,
    state: nextState as unknown as Record<string, unknown>,
    updatedAt: Date.now(),
  };
  return { ok: true, game: updated, eventText };
}

/* ============================================================================
 * 4. UNO (أونو — مجموعة 108 بطاقة كاملة)
 * ========================================================================== */

export type UnoColor = 'red' | 'yellow' | 'green' | 'blue';
export type UnoCardColor = UnoColor | 'wild';
export type UnoCardValue =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
  | 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4';

export interface UnoCard {
  id: string;
  color: UnoCardColor;
  value: UnoCardValue;
}

export interface UnoState {
  hands: Record<string, UnoCard[]>;
  handCounts?: Record<string, number>;
  drawPile: UnoCard[];
  drawPileCount?: number;
  discardPile: UnoCard[];
  topCard: UnoCard | null;
  activeColor: UnoColor;
  direction: 1 | -1;
  phase: 'play_or_draw' | 'drawn_playable';
  drawnCardId: string | null;
  unoCalledBy: Record<string, boolean>;
  autoPlayByUid?: Record<string, boolean>;
  lastEvent: string;
  turnStartsAt?: number;
  turnDurationMs?: number;
  turnDeadlineAt?: number;
}

const UNO_COLORS: UnoColor[] = ['red', 'yellow', 'green', 'blue'];
const UNO_TURN_DURATION_MS = 25_000;

function makeUnoTurnTiming(now: number): {
  turnStartsAt: number;
  turnDurationMs: number;
  turnDeadlineAt: number;
} {
  return {
    turnStartsAt: now,
    turnDurationMs: UNO_TURN_DURATION_MS,
    turnDeadlineAt: now + UNO_TURN_DURATION_MS,
  };
}

function buildUnoDeck(): UnoCard[] {
  const deck: UnoCard[] = [];
  let seq = 0;
  for (const color of UNO_COLORS) {
    deck.push({ id: `u_${seq++}_${color}_0`, color, value: '0' });
    const doubled: UnoCardValue[] = [
      '1', '2', '3', '4', '5', '6', '7', '8', '9',
      'skip', 'reverse', 'draw2',
    ];
    for (const val of doubled) {
      deck.push({ id: `u_${seq++}_${color}_${val}`, color, value: val });
      deck.push({ id: `u_${seq++}_${color}_${val}`, color, value: val });
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ id: `u_${seq++}_wild`, color: 'wild', value: 'wild' });
    deck.push({ id: `u_${seq++}_wild4`, color: 'wild', value: 'wild4' });
  }
  return shuffleWithCrypto(deck);
}

function drawCardsFromDeck(
  drawPile: UnoCard[],
  discardPile: UnoCard[],
  count: number
): { drawn: UnoCard[]; nextDrawPile: UnoCard[]; nextDiscardPile: UnoCard[] } {
  let pool = [...drawPile];
  let discard = [...discardPile];
  const drawn: UnoCard[] = [];

  for (let i = 0; i < count; i++) {
    if (pool.length === 0 && discard.length > 1) {
      const top = discard[discard.length - 1];
      const recycled = shuffleWithCrypto(discard.slice(0, -1));
      pool = recycled;
      discard = [top];
    }
    const card = pool.shift();
    if (card) drawn.push(card);
  }
  return { drawn, nextDrawPile: pool, nextDiscardPile: discard };
}

function dealUnoMatch(players: RoomGamePlayer[]): {
  hands: Record<string, UnoCard[]>;
  drawPile: UnoCard[];
  discardPile: UnoCard[];
  topCard: UnoCard;
  activeColor: UnoColor;
} {
  const deck = buildUnoDeck();
  const hands: Record<string, UnoCard[]> = {};
  let cursor = 0;
  for (const p of players) {
    hands[p.uid] = deck.slice(cursor, cursor + 7);
    cursor += 7;
  }
  const remaining = deck.slice(cursor);
  // Start with a numbered colored card so opening turn is intuitive
  const startIdx = remaining.findIndex(
    (c) => c.color !== 'wild' && /^[0-9]$/.test(c.value)
  );
  const pickedIdx = startIdx >= 0 ? startIdx : 0;
  const topCard = remaining[pickedIdx];
  const drawPile = remaining.filter((_, i) => i !== pickedIdx);
  const activeColor: UnoColor =
    topCard.color === 'wild' ? 'red' : topCard.color;

  return {
    hands,
    drawPile,
    discardPile: [topCard],
    topCard,
    activeColor,
  };
}

export function isUnoCardPlayable(
  card: UnoCard,
  topCard: UnoCard | null,
  activeColor: UnoColor
): boolean {
  if (card.color === 'wild') return true;
  if (card.color === activeColor) return true;
  if (topCard && card.value === topCard.value) return true;
  return false;
}

function unoColorArabic(color: UnoColor): string {
  switch (color) {
    case 'red':
      return 'الأحمر';
    case 'yellow':
      return 'الأصفر';
    case 'green':
      return 'الأخضر';
    case 'blue':
      return 'الأزرق';
  }
}

export function createUnoGame(
  id: string,
  scope: GameScope,
  host: RoomGamePlayer,
  roomId?: string
): RoomGameState {
  const now = Date.now();
  return {
    id,
    scope,
    roomId,
    gameType: 'uno',
    status: 'waiting',
    hostUid: host.uid,
    players: [{ ...host, seat: 0, color: 'red' }],
    currentTurnUid: host.uid,
    state: {
      hands: { [host.uid]: [] },
      handCounts: { [host.uid]: 0 },
      drawPile: [],
      drawPileCount: 108,
      discardPile: [],
      topCard: null,
      activeColor: 'red',
      direction: 1,
      phase: 'play_or_draw',
      drawnCardId: null,
      unoCalledBy: {},
      lastEvent: 'بانتظار انضمام اللاعبين لبدء جولة أونو',
    } satisfies UnoState as unknown as Record<string, unknown>,
    createdAt: now,
    updatedAt: now,
  };
}

function stepUnoActivePlayerIndex(
  game: Pick<RoomGameState, 'players' | 'forfeitedUids'>,
  currentIdx: number,
  direction: 1 | -1,
  steps = 1
): number {
  const total = game.players.length;
  if (total === 0) return 0;
  const forfeited = new Set(game.forfeitedUids ?? []);
  const activeCount = game.players.filter((p) => !forfeited.has(p.uid)).length;
  if (activeCount <= 0) return currentIdx;
  let idx = currentIdx;
  let remaining = Math.max(1, steps);
  let guard = 0;
  while (remaining > 0 && guard < total * 8) {
    idx = (idx + direction + total * 8) % total;
    if (!forfeited.has(game.players[idx].uid)) {
      remaining--;
    }
    guard++;
  }
  return idx;
}

export function applyUnoAction(
  game: RoomGameState,
  actorUid: string,
  action: {
    type: string;
    cardId?: string;
    chosenColor?: UnoColor;
    targetUid?: string;
    enabled?: boolean;
  }
): GameActionResult {
  if (game.status !== 'playing') {
    return { ok: false, error: 'مباراة أونو ليست قيد التشغيل.' };
  }
  if ((game.forfeitedUids ?? []).includes(actorUid)) {
    return { ok: false, error: 'لقد انسحبت من هذه الجولة بالفعل.' };
  }
  const st = game.state as unknown as UnoState;
  const actorIdx = game.players.findIndex((p) => p.uid === actorUid);
  if (actorIdx < 0) return { ok: false, error: 'أنت لست لاعباً في هذه الطاولة.' };
  const actor = game.players[actorIdx];

  if (action.type === 'toggle_auto') {
    const prevAuto = st.autoPlayByUid ?? {};
    const nextEnabled =
      typeof action.enabled === 'boolean' ? action.enabled : !Boolean(prevAuto[actorUid]);
    const nextAutoPlay = { ...prevAuto, [actorUid]: nextEnabled };
    const now = Date.now();
    const refreshTurnTiming = !nextEnabled && game.currentTurnUid === actorUid;
    const updated: RoomGameState = {
      ...game,
      state: {
        ...st,
        autoPlayByUid: nextAutoPlay,
        ...(refreshTurnTiming ? makeUnoTurnTiming(now) : {}),
        lastEvent: st.lastEvent,
      } satisfies UnoState as unknown as Record<string, unknown>,
      updatedAt: now,
    };
    return { ok: true, game: updated };
  }

  if (action.type === 'timeout') {
    if (game.currentTurnUid !== actorUid) {
      return { ok: true, game };
    }
    const now = Date.now();
    const nextAutoPlay = { ...(st.autoPlayByUid ?? {}), [actorUid]: true };
    const updated: RoomGameState = {
      ...game,
      state: {
        ...st,
        autoPlayByUid: nextAutoPlay,
        lastEvent: st.lastEvent,
      } satisfies UnoState as unknown as Record<string, unknown>,
      updatedAt: now,
    };
    return { ok: true, game: updated };
  }

  // Any active participant can call UNO or catch someone with 1 card who forgot!
  if (action.type === 'call_uno') {
    const myHand = st.hands[actorUid] ?? [];
    if (myHand.length > 2) {
      return { ok: false, error: 'يمكن إعلان أونو عندما يتبقى لديك بطاقة أو بطاقتان فقط.' };
    }
    const updated: RoomGameState = {
      ...game,
      state: {
        ...st,
        unoCalledBy: { ...st.unoCalledBy, [actorUid]: true },
        lastEvent: `${actor.displayName} أعلن: أونو!`,
      } satisfies UnoState as unknown as Record<string, unknown>,
      updatedAt: Date.now(),
    };
    return { ok: true, game: updated, eventText: `${actor.displayName} صاح أونو!` };
  }

  if (action.type === 'catch_uno') {
    const targetUid = action.targetUid;
    if (!targetUid || targetUid === actorUid) {
      return { ok: false, error: 'اختر لاعباً آخر للتحقق منه.' };
    }
    const targetPlayer = game.players.find((p) => p.uid === targetUid);
    const targetHand = st.hands[targetUid] ?? [];
    if (
      !targetPlayer ||
      (game.forfeitedUids ?? []).includes(targetUid) ||
      targetHand.length !== 1 ||
      st.unoCalledBy[targetUid]
    ) {
      return { ok: false, error: 'هذا اللاعب لا ينطبق عليه عقاب نسيان أونو.' };
    }
    const drawRes = drawCardsFromDeck(st.drawPile, st.discardPile, 2);
    const nextHands = {
      ...st.hands,
      [targetUid]: [...targetHand, ...drawRes.drawn],
    };
    const eventText = `${actor.displayName} كشف ${targetPlayer.displayName} (نسي أونو!) — سحب بطاقتين عقوبة`;
    const updated: RoomGameState = {
      ...game,
      state: {
        ...st,
        hands: nextHands,
        drawPile: drawRes.nextDrawPile,
        drawPileCount: drawRes.nextDrawPile.length,
        discardPile: drawRes.nextDiscardPile,
        unoCalledBy: { ...st.unoCalledBy, [targetUid]: false },
        lastEvent: eventText,
      } satisfies UnoState as unknown as Record<string, unknown>,
      updatedAt: Date.now(),
    };
    return { ok: true, game: updated, eventText };
  }

  if (game.currentTurnUid !== actorUid) {
    return { ok: false, error: 'ليس دورك الآن.' };
  }

  const myHand = [...(st.hands[actorUid] ?? [])];

  if (action.type === 'draw_card') {
    if (st.phase === 'drawn_playable') {
      return { ok: false, error: 'لقد سحبت بطاقة صالحة للعب؛ العبها أو اختر تمرير.' };
    }
    const drawRes = drawCardsFromDeck(st.drawPile, st.discardPile, 1);
    if (drawRes.drawn.length === 0) {
      const nextIdx = stepUnoActivePlayerIndex(game, actorIdx, st.direction, 1);
      const now = Date.now();
      const updated: RoomGameState = {
        ...game,
        currentTurnUid: game.players[nextIdx].uid,
        state: {
          ...st,
          phase: 'play_or_draw',
          drawnCardId: null,
          ...makeUnoTurnTiming(now),
          lastEvent: `${actor.displayName} لم يجد أوراقاً للسحب ومرر الدور`,
        } satisfies UnoState as unknown as Record<string, unknown>,
        updatedAt: now,
      };
      return { ok: true, game: updated };
    }

    const drawnCard = drawRes.drawn[0];
    const nextHands = { ...st.hands, [actorUid]: [...myHand, drawnCard] };
    const nextUnoMap = { ...st.unoCalledBy, [actorUid]: false };

    if (isUnoCardPlayable(drawnCard, st.topCard, st.activeColor)) {
      const now = Date.now();
      const updated: RoomGameState = {
        ...game,
        state: {
          ...st,
          hands: nextHands,
          drawPile: drawRes.nextDrawPile,
          drawPileCount: drawRes.nextDrawPile.length,
          discardPile: drawRes.nextDiscardPile,
          phase: 'drawn_playable',
          drawnCardId: drawnCard.id,
          unoCalledBy: nextUnoMap,
          ...makeUnoTurnTiming(now),
          lastEvent: `${actor.displayName} سحب بطاقة صالحة للعب`,
        } satisfies UnoState as unknown as Record<string, unknown>,
        updatedAt: now,
      };
      return { ok: true, game: updated };
    }

    const nextIdx = stepUnoActivePlayerIndex(game, actorIdx, st.direction, 1);
    const eventText = `${actor.displayName} سحب بطاقة وانتقل الدور`;
    const now = Date.now();
    const updated: RoomGameState = {
      ...game,
      currentTurnUid: game.players[nextIdx].uid,
      state: {
        ...st,
        hands: nextHands,
        drawPile: drawRes.nextDrawPile,
        drawPileCount: drawRes.nextDrawPile.length,
        discardPile: drawRes.nextDiscardPile,
        phase: 'play_or_draw',
        drawnCardId: null,
        unoCalledBy: nextUnoMap,
        ...makeUnoTurnTiming(now),
        lastEvent: eventText,
      } satisfies UnoState as unknown as Record<string, unknown>,
      updatedAt: now,
    };
    return { ok: true, game: updated, eventText };
  }

  if (action.type === 'pass_turn') {
    if (st.phase !== 'drawn_playable') {
      return { ok: false, error: 'اسحب بطاقة أولاً قبل تمرير الدور.' };
    }
    const nextIdx = stepUnoActivePlayerIndex(game, actorIdx, st.direction, 1);
    const now = Date.now();
    const updated: RoomGameState = {
      ...game,
      currentTurnUid: game.players[nextIdx].uid,
      state: {
        ...st,
        phase: 'play_or_draw',
        drawnCardId: null,
        ...makeUnoTurnTiming(now),
        lastEvent: `${actor.displayName} احتفظ بالبطاقة ومرر الدور`,
      } satisfies UnoState as unknown as Record<string, unknown>,
      updatedAt: now,
    };
    return { ok: true, game: updated };
  }

  if (action.type === 'play_card') {
    const cardIdx = myHand.findIndex((c) => c.id === action.cardId);
    if (cardIdx < 0) return { ok: false, error: 'البطاقة غير موجودة في يدك.' };
    const card = myHand[cardIdx];
    if (st.phase === 'drawn_playable' && st.drawnCardId && card.id !== st.drawnCardId) {
      return { ok: false, error: 'بعد السحب يمكنك لعب البطاقة المسحوبة فقط أو التمرير.' };
    }
    if (!isUnoCardPlayable(card, st.topCard, st.activeColor)) {
      return { ok: false, error: 'هذه البطاقة لا تطابق اللون أو الرمز الحالي.' };
    }

    let nextColor: UnoColor = st.activeColor;
    if (card.color === 'wild') {
      if (!action.chosenColor || !UNO_COLORS.includes(action.chosenColor)) {
        return { ok: false, error: 'اختر اللون الجديد لبطاقة الجوكر.' };
      }
      nextColor = action.chosenColor;
    } else {
      nextColor = card.color;
    }

    myHand.splice(cardIdx, 1);
    const nextHands: Record<string, UnoCard[]> = { ...st.hands, [actorUid]: myHand };
    let nextDrawPile = [...st.drawPile];
    let nextDiscardPile = [...st.discardPile, card];
    let nextDirection: 1 | -1 = st.direction;
    let stepCount = 1;
    let extraNote = '';

    const won = myHand.length === 0;
    const activePlayers = getActivePlayers(game);
    if (!won) {
      if (card.value === 'reverse') {
        if (activePlayers.length === 2) {
          stepCount = 2; // In 2-active-player UNO, Reverse acts like Skip
          extraNote = ' (عكس/دور إضافي)';
        } else {
          nextDirection = st.direction === 1 ? -1 : 1;
          extraNote = ' (تم عكس الاتجاه)';
        }
      } else if (card.value === 'skip') {
        stepCount = 2;
        extraNote = ' (تخطي اللاعب التالي)';
      } else if (card.value === 'draw2') {
        const victimIdx = stepUnoActivePlayerIndex(game, actorIdx, nextDirection, 1);
        const victim = game.players[victimIdx];
        const penalty = drawCardsFromDeck(nextDrawPile, nextDiscardPile, 2);
        nextDrawPile = penalty.nextDrawPile;
        nextDiscardPile = penalty.nextDiscardPile;
        nextHands[victim.uid] = [...(nextHands[victim.uid] ?? []), ...penalty.drawn];
        stepCount = 2;
        extraNote = ` (${victim.displayName} سحب +2)`;
      } else if (card.value === 'wild4') {
        const victimIdx = stepUnoActivePlayerIndex(game, actorIdx, nextDirection, 1);
        const victim = game.players[victimIdx];
        const penalty = drawCardsFromDeck(nextDrawPile, nextDiscardPile, 4);
        nextDrawPile = penalty.nextDrawPile;
        nextDiscardPile = penalty.nextDiscardPile;
        nextHands[victim.uid] = [...(nextHands[victim.uid] ?? []), ...penalty.drawn];
        stepCount = 2;
        extraNote = ` (${victim.displayName} سحب +4 واللون ${unoColorArabic(nextColor)})`;
      } else if (card.value === 'wild') {
        extraNote = ` (اللون الآن ${unoColorArabic(nextColor)})`;
      }
    }

    const nextIdx = stepUnoActivePlayerIndex(game, actorIdx, nextDirection, stepCount);
    const nextUnoMap = {
      ...st.unoCalledBy,
      [actorUid]: myHand.length === 1 ? Boolean(st.unoCalledBy[actorUid]) : false,
    };

    const eventText = won
      ? `أفرغ ${actor.displayName} جميع أوراقه وفاز بمباراة أونو!`
      : `${actor.displayName} لعب [${card.value}]${extraNote}`;

    const now = Date.now();
    const updated: RoomGameState = {
      ...game,
      status: won ? 'finished' : 'playing',
      currentTurnUid: won ? actorUid : game.players[nextIdx].uid,
      winnerUid: won ? actorUid : undefined,
      winnerName: won ? actor.displayName : undefined,
      state: {
        ...st,
        hands: nextHands,
        drawPile: nextDrawPile,
        drawPileCount: nextDrawPile.length,
        discardPile: nextDiscardPile,
        topCard: card,
        activeColor: nextColor,
        direction: nextDirection,
        phase: 'play_or_draw',
        drawnCardId: null,
        unoCalledBy: nextUnoMap,
        ...(won
          ? { turnStartsAt: now, turnDurationMs: 0, turnDeadlineAt: now }
          : makeUnoTurnTiming(now)),
        lastEvent: eventText,
      } satisfies UnoState as unknown as Record<string, unknown>,
      updatedAt: now,
    };
    return { ok: true, game: updated, eventText };
  }

  return { ok: false, error: 'إجراء غير مدعوم في لعبة أونو.' };
}

/* ============================================================================
 * UNIFIED MATCH LIFECYCLE HELPERS
 * ========================================================================== */

export function normalizeMaxPlayers(
  gameType: RoomGameType,
  requested?: unknown
): 2 | 4 {
  if (gameType === 'chess') return 2;
  if (requested === 2 || requested === '2') return 2;
  return 4;
}

export function getEffectiveMaxPlayers(game: Pick<RoomGameState, 'gameType' | 'maxPlayers'>): 2 | 4 {
  if (game.gameType === 'chess') return 2;
  return game.maxPlayers === 2 ? 2 : 4;
}

export function createGameSession(
  id: string,
  gameType: RoomGameType,
  host: RoomGamePlayer,
  options?: {
    scope?: GameScope;
    roomId?: string;
    visibility?: 'public' | 'friends' | 'private';
    invitedUids?: string[];
    maxPlayers?: 2 | 4;
    teamMode?: 'solo' | 'teams';
    matchMode?: DominoMatchMode;
    targetPoints?: number;
    tukTukMode?: 'fast' | 'classic';
  }
): RoomGameState {
  const scope: GameScope = options?.scope ?? (options?.roomId ? 'room' : 'online');
  const maxPlayers = normalizeMaxPlayers(gameType, options?.maxPlayers);
  const teamMode: 'solo' | 'teams' =
    maxPlayers === 4 && options?.teamMode === 'teams' ? 'teams' : 'solo';
  const tukTukMode: 'fast' | 'classic' =
    options?.tukTukMode === 'classic' ? 'classic' : 'fast';
  const hostWithTeam: RoomGamePlayer = {
    ...host,
    team: teamMode === 'teams' ? 1 : undefined,
  };
  let base: RoomGameState;
  switch (gameType) {
    case 'domino':
      base = createDominoGame(id, scope, hostWithTeam, options?.roomId, {
        matchMode: options?.matchMode,
        targetPoints: options?.targetPoints,
      });
      break;
    case 'snakes_ladders':
      base = createSnakesLaddersGame(id, scope, hostWithTeam, options?.roomId);
      break;
    case 'chess':
      base = createChessGame(id, scope, hostWithTeam, options?.roomId);
      break;
    case 'uno':
      base = createUnoGame(id, scope, hostWithTeam, options?.roomId);
      break;
    case 'tuk_tuk_shove':
      base = {
        id,
        scope,
        roomId: options?.roomId,
        gameType: 'tuk_tuk_shove',
        tukTukMode,
        status: 'waiting',
        hostUid: hostWithTeam.uid,
        players: [{ ...hostWithTeam, seat: 0, color: getTukTukColorForSeat(0) }],
        currentTurnUid: hostWithTeam.uid,
        state: createInitialTukTukState([hostWithTeam], Date.now(), tukTukMode) as unknown as Record<string, unknown>,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      break;
  }
  return {
    ...base,
    players: base.players.map((p, idx) => ({
      ...p,
      team: teamMode === 'teams' ? (idx % 2 === 0 ? 1 : 2) : undefined,
    })),
    maxPlayers,
    teamMode,
    ...(gameType === 'tuk_tuk_shove' ? { tukTukMode } : {}),
    visibility: options?.visibility,
    invitedUids: options?.invitedUids,
  };
}

export function createRoomGame(
  id: string,
  roomId: string,
  gameType: RoomGameType,
  host: RoomGamePlayer,
  maxPlayers?: 2 | 4,
  matchMode?: DominoMatchMode,
  targetPoints?: number,
  teamMode?: 'solo' | 'teams',
  tukTukMode?: 'fast' | 'classic'
): RoomGameState {
  return createGameSession(id, gameType, host, {
    scope: 'room',
    roomId,
    maxPlayers,
    teamMode,
    matchMode,
    targetPoints,
    tukTukMode,
  });
}

export function joinRoomGame(
  game: RoomGameState,
  player: RoomGamePlayer
): GameActionResult {
  if (game.status !== 'waiting') {
    return { ok: false, error: 'بدأت المباراة بالفعل.' };
  }
  if (game.players.some((p) => p.uid === player.uid)) {
    return { ok: true, game };
  }
  const maxPlayers = getEffectiveMaxPlayers(game);
  if (game.players.length >= maxPlayers) {
    return { ok: false, error: 'طاولة اللعب مكتملة العدد.' };
  }

  const seat = game.players.length;
  const color =
    game.gameType === 'chess'
      ? 'black'
      : PLAYER_COLORS[seat % PLAYER_COLORS.length];

  const team = game.teamMode === 'teams' ? (seat % 2 === 0 ? 1 : 2) : undefined;
  const newPlayer: RoomGamePlayer = { ...player, seat, color, team };
  const nextPlayers = [...game.players, newPlayer];
  let nextState = { ...game.state };

  if (game.gameType === 'snakes_ladders') {
    const st = nextState as unknown as SnakesLaddersState;
    nextState.positions = { ...st.positions, [player.uid]: 0 };
  } else if (game.gameType === 'domino') {
    const st = nextState as unknown as DominoState;
    nextState.hands = { ...st.hands, [player.uid]: [] };
  } else if (game.gameType === 'uno') {
    const st = nextState as unknown as UnoState;
    nextState.hands = { ...st.hands, [player.uid]: [] };
  } else if (game.gameType === 'tuk_tuk_shove') {
    nextState = createInitialTukTukState(
      nextPlayers,
      Date.now(),
      game.tukTukMode === 'classic' ? 'classic' : 'fast'
    ) as unknown as Record<string, unknown>;
  }

  return {
    ok: true,
    game: {
      ...game,
      players: nextPlayers,
      state: nextState,
      updatedAt: Date.now(),
    },
    eventText: `انضم ${player.displayName} إلى طاولة اللعب`,
  };
}

export function startRoomGame(game: RoomGameState, actorUid: string): GameActionResult {
  if (game.hostUid !== actorUid) {
    return { ok: false, error: 'منشئ الطاولة فقط يمكنه بدء اللعب.' };
  }
  if (game.status !== 'waiting') {
    return { ok: false, error: 'بدأت المباراة بالفعل.' };
  }
  if (game.players.length < 2) {
    return { ok: false, error: 'يلزم انضمام لاعبين اثنين على الأقل لبدء المباراة.' };
  }

  let nextState = { ...game.state };
  let firstTurnUid = game.players[0].uid;

  if (game.gameType === 'domino') {
    const st = nextState as unknown as DominoState;
    const dealt = dealDominoRound(game.players);
    firstTurnUid = dealt.starterUid;
    const starterName =
      game.players.find((p) => p.uid === firstTurnUid)?.displayName ?? game.players[0].displayName;
    const roundScores: Record<string, number> = {};
    for (const p of game.players) roundScores[p.uid] = st.roundScores?.[p.uid] ?? 0;
    const cfg = normalizeDominoMatchConfig(st.matchMode ?? game.matchMode, st.targetPoints ?? game.targetPoints);
    const startNow = Date.now();
    nextState = {
      ...st,
      hands: dealt.hands,
      boneyard: dealt.boneyard,
      boneyardCount: dealt.boneyard.length,
      chain: [],
      leftEnd: null,
      rightEnd: null,
      consecutivePasses: 0,
      roundNumber: st.roundNumber || 1,
      matchMode: cfg.matchMode,
      targetPoints: cfg.targetPoints,
      roundScores,
      roundsHistory: st.roundsHistory ?? [],
      ...makeDominoTurnTiming(startNow),
      lastEvent: `بدأت الدومينو! يبدأ ${starterName}`,
    } as unknown as Record<string, unknown>;
  } else if (game.gameType === 'snakes_ladders') {
    const st = nextState as unknown as SnakesLaddersState;
    const positions: Record<string, number> = {};
    for (const p of game.players) positions[p.uid] = 0;
    const startNow = Date.now();
    const firstIsBot = firstTurnUid.startsWith('bot_practice_');
    const turnDurationMs = firstIsBot ? SNAKES_AUTO_ROLL_DELAY_MS : SNAKES_TURN_TIMEOUT_MS;
    nextState = {
      ...st,
      positions,
      lastRoll: null,
      lastRollerUid: null,
      lastMove: null,
      consecutiveSixes: 0,
      autoPlayByUid: {},
      turnStartsAt: startNow,
      turnDurationMs,
      turnDeadlineAt: startNow + turnDurationMs,
      lastEvent: `بدأ سباق الحية والدرج! دور ${game.players[0].displayName}`,
    } as unknown as Record<string, unknown>;
  } else if (game.gameType === 'uno') {
    const st = nextState as unknown as UnoState;
    const dealt = dealUnoMatch(game.players);
    const startNow = Date.now();
    nextState = {
      ...st,
      hands: dealt.hands,
      drawPile: dealt.drawPile,
      drawPileCount: dealt.drawPile.length,
      discardPile: dealt.discardPile,
      topCard: dealt.topCard,
      activeColor: dealt.activeColor,
      direction: 1,
      phase: 'play_or_draw',
      drawnCardId: null,
      unoCalledBy: {},
      ...makeUnoTurnTiming(startNow),
      lastEvent: `بدأت جولة أونو! دور ${game.players[0].displayName}`,
    } as unknown as Record<string, unknown>;
  } else if (game.gameType === 'chess') {
    nextState = {
      ...nextState,
      ...makeChessTurnTiming(Date.now()),
    };
  } else if (game.gameType === 'tuk_tuk_shove') {
    nextState = createInitialTukTukState(
      game.players,
      Date.now(),
      game.tukTukMode === 'classic' ? 'classic' : 'fast'
    ) as unknown as Record<string, unknown>;
  }

  return {
    ok: true,
    game: {
      ...game,
      status: 'playing',
      currentTurnUid: firstTurnUid,
      state: nextState,
      updatedAt: Date.now(),
    },
    eventText: 'بدأت المباراة الآن!',
  };
}

export function applyForfeitAction(
  game: RoomGameState,
  actorUid: string
): GameActionResult {
  if (game.status !== 'playing') {
    return { ok: false, error: 'المباراة ليست قيد اللعب.' };
  }
  const actor = game.players.find((p) => p.uid === actorUid);
  if (!actor) {
    return { ok: false, error: 'أنت لست لاعباً في هذه الطاولة.' };
  }
  const prevForfeited = game.forfeitedUids ?? [];
  if (prevForfeited.includes(actorUid)) {
    return { ok: false, error: 'لقد انسحبت من هذه الجولة بالفعل.' };
  }

  const now = Date.now();
  const nextForfeitedUids = [...prevForfeited, actorUid];
  const remainingActive = game.players.filter((p) => !nextForfeitedUids.includes(p.uid));
  const remainingHumans = remainingActive.filter((p) => !p.uid.startsWith('bot_practice_'));

  // End match for everyone if <= 1 active player remains OR only bots remain OR (in 2v2 teams) only 1 team remains
  const remainingTeams =
    game.teamMode === 'teams'
      ? new Set(remainingActive.map((p) => p.team).filter((t): t is number => typeof t === 'number'))
      : null;
  const shouldFinishAll =
    remainingActive.length <= 1 ||
    remainingHumans.length === 0 ||
    (remainingTeams !== null && remainingTeams.size <= 1);

  if (shouldFinishAll) {
    const rankedRemaining = [...remainingActive].sort((a, b) => {
      const diff =
        scorePlayerProgressForRanking({ ...game, forfeitedUids: nextForfeitedUids }, b) -
        scorePlayerProgressForRanking({ ...game, forfeitedUids: nextForfeitedUids }, a);
      return diff !== 0 ? diff : a.seat - b.seat;
    });
    const winner = rankedRemaining[0] ?? game.players.find((p) => p.uid !== actorUid) ?? actor;
    const teamSuffix =
      game.teamMode === 'teams' && typeof winner.team === 'number'
        ? ` (فريق ${winner.team})`
        : '';
    const eventText = `${actor.displayName} انسحب من الجولة — فاز ${winner.displayName}${teamSuffix}!`;
    const nextState: Record<string, unknown> = {
      ...game.state,
      lastEvent: eventText,
      ...(game.gameType === 'chess' ? { outcome: 'resigned' } : {}),
    };

    const updated: RoomGameState = {
      ...game,
      status: 'finished',
      currentTurnUid: winner.uid,
      winnerUid: winner.uid,
      winnerName: winner.displayName,
      forfeitedUids: nextForfeitedUids,
      state: nextState,
      updatedAt: now,
    };
    return { ok: true, game: updated, eventText };
  }

  // Partial withdrawal in a 3-4 player game: leaver loses & sees podium, remaining players continue!
  let nextTurnUid = game.currentTurnUid;
  const nextState: Record<string, unknown> = { ...game.state };
  const turnShifted = game.currentTurnUid === actorUid;

  if (turnShifted) {
    nextTurnUid = getNextActivePlayerUid({ ...game, forfeitedUids: nextForfeitedUids }, actorUid);
    if (game.gameType === 'snakes_ladders') {
      const st = game.state as unknown as SnakesLaddersState;
      const timing = computeNextSnakesTiming(now, 0, nextTurnUid, st.autoPlayByUid ?? {});
      nextState.turnStartsAt = timing.turnStartsAt;
      nextState.turnDurationMs = timing.turnDurationMs;
      nextState.turnDeadlineAt = timing.turnDeadlineAt;
      nextState.consecutiveSixes = 0;
    } else if (game.gameType === 'uno') {
      const timing = makeUnoTurnTiming(now);
      nextState.phase = 'play_or_draw';
      nextState.drawnCardId = null;
      nextState.turnStartsAt = timing.turnStartsAt;
      nextState.turnDurationMs = timing.turnDurationMs;
      nextState.turnDeadlineAt = timing.turnDeadlineAt;
    } else if (game.gameType === 'domino') {
      const timing = makeDominoTurnTiming(now);
      nextState.turnStartsAt = timing.turnStartsAt;
      nextState.turnDurationMs = timing.turnDurationMs;
      nextState.turnDeadlineAt = timing.turnDeadlineAt;
    }
  }
  if (game.gameType === 'tuk_tuk_shove') {
    const tst = nextState as unknown as TukTukShoveState;
    if (tst.entities?.[actorUid] && tst.entities[actorUid].alive) {
      nextState.entities = {
        ...tst.entities,
        [actorUid]: {
          ...tst.entities[actorUid],
          alive: false,
          eliminatedAt: now,
        },
      };
      nextState.eliminatedOrder = [...(tst.eliminatedOrder ?? []), actorUid];
    }
  }

  const nextPlayerName =
    game.players.find((p) => p.uid === nextTurnUid)?.displayName ?? 'اللاعب التالي';
  const eventText = turnShifted
    ? `انسحب ${actor.displayName} (خسارة) — يستمر اللعب، دور ${nextPlayerName}`
    : `انسحب ${actor.displayName} (خسارة) — يستمر باقي اللاعبين في الجولة`;
  nextState.lastEvent = eventText;

  const gameWithForfeit: RoomGameState = {
    ...game,
    forfeitedUids: nextForfeitedUids,
    currentTurnUid: nextTurnUid,
    state: nextState,
    updatedAt: now,
  };

  // Build personal loser podium result snapshot for the withdrawing player
  const sortedActive = [...remainingActive].sort((a, b) => {
    const diff =
      scorePlayerProgressForRanking(gameWithForfeit, b) -
      scorePlayerProgressForRanking(gameWithForfeit, a);
    return diff !== 0 ? diff : a.seat - b.seat;
  });
  const sortedForfeited = [...nextForfeitedUids]
    .reverse()
    .map((uid) => game.players.find((p) => p.uid === uid))
    .filter((p): p is RoomGamePlayer => Boolean(p));

  const podiumOrdered = [...sortedActive, ...sortedForfeited];
  const personalOutcomes: MatchPlayerOutcome[] = podiumOrdered.map((p, idx) => {
    const rank = idx + 1;
    const isForfeited = nextForfeitedUids.includes(p.uid);
    if (isForfeited) {
      return {
        uid: p.uid,
        displayName: p.displayName,
        avatarUrl: p.avatarUrl,
        result: 'loser',
        rank,
        coinsDelta: 0,
        message: 'انسحبت من هذه الجولة وتُحتسب خسارة عليك.',
      };
    }
    return {
      uid: p.uid,
      displayName: p.displayName,
      avatarUrl: p.avatarUrl,
      result: rank === 1 ? 'winner' : 'loser',
      rank,
      coinsDelta: 0,
      message: 'يستمر باقي اللاعبين لإكمال هذه الجولة.',
    };
  });

  const personalSummary: MatchSummaryResult = {
    prizePoolCoins: 0,
    winnerCoins: 0,
    loserCoins: 0,
    winnerMessage: 'يستمر باقي اللاعبين لإكمال هذه الجولة.',
    loserMessage: 'انسحبت من هذه الجولة وتُحتسب خسارة عليك.',
    reasonText: 'انسحاب من الجولة — خسر المنسحب ويستمر الباقون',
    isPractice: game.players.some((p) => p.uid.startsWith('bot_practice_')),
    outcomes: personalOutcomes,
    awardedAt: now,
  };

  return {
    ok: true,
    game: {
      ...gameWithForfeit,
      forfeitResults: {
        ...(game.forfeitResults ?? {}),
        [actorUid]: personalSummary,
      },
    },
    eventText,
  };
}

export function applyGameAction(
  game: RoomGameState,
  actorUid: string,
  action: Record<string, unknown>
): GameActionResult {
  const actionType = String(action.type || '');
  if (actionType === 'forfeit' || actionType === 'resign') {
    return applyForfeitAction(game, actorUid);
  }

  switch (game.gameType) {
    case 'domino':
      return applyDominoAction(game, actorUid, {
        type: actionType,
        tileId: action.tileId ? String(action.tileId) : undefined,
        side:
          action.side === 'left' || action.side === 'right'
            ? action.side
            : undefined,
        enabled: typeof action.enabled === 'boolean' ? action.enabled : undefined,
      });
    case 'snakes_ladders':
      return applySnakesLaddersAction(game, actorUid, {
        type: actionType,
        isAuto: Boolean(action.isAuto),
        enabled: typeof action.enabled === 'boolean' ? action.enabled : undefined,
      });
    case 'chess':
      return applyChessAction(game, actorUid, {
        type: actionType,
        from: action.from as [number, number] | undefined,
        to: action.to as [number, number] | undefined,
        promotion: action.promotion as 'Q' | 'R' | 'B' | 'N' | undefined,
      });
    case 'uno':
      return applyUnoAction(game, actorUid, {
        type: actionType,
        cardId: action.cardId ? String(action.cardId) : undefined,
        chosenColor: UNO_COLORS.includes(action.chosenColor as UnoColor)
          ? (action.chosenColor as UnoColor)
          : undefined,
        targetUid: action.targetUid ? String(action.targetUid) : undefined,
      });
    case 'tuk_tuk_shove': {
      if (game.status !== 'playing') {
        return { ok: false, error: 'المباراة ليست قيد اللعب.' };
      }
      if (actionType !== 'launch') {
        return { ok: false, error: 'حركة غير صالحة.' };
      }
      const st = game.state as unknown as TukTukShoveState;
      const launchRes = applyTukTukLaunch(st, actorUid, action.dx, action.dy, action.power, Date.now());
      if (!launchRes.ok || !launchRes.state) {
        return { ok: false, error: launchRes.error ?? 'تعذّر إطلاق التكتك.' };
      }
      return {
        ok: true,
        game: {
          ...game,
          state: launchRes.state as unknown as Record<string, unknown>,
          updatedAt: Date.now(),
        },
      };
    }
  }
}

export function sanitizeGameForViewer(game: RoomGameState, viewerUid: string): RoomGameState {
  if (game.gameType === 'domino') {
    const st = game.state as unknown as DominoState;
    const handCounts: Record<string, number> = {};
    const visibleHands: Record<string, DominoTile[]> = {};
    for (const [uid, tiles] of Object.entries(st.hands ?? {})) {
      handCounts[uid] = tiles.length;
      if (uid === viewerUid || game.status === 'finished' || st.phase === 'round_summary') {
        visibleHands[uid] = tiles;
      }
    }
    return {
      ...game,
      state: {
        ...st,
        hands: visibleHands,
        handCounts,
        boneyard: [],
        boneyardCount: st.boneyard?.length ?? st.boneyardCount ?? 0,
      } as unknown as Record<string, unknown>,
    };
  }

  if (game.gameType === 'uno') {
    const st = game.state as unknown as UnoState;
    const handCounts: Record<string, number> = {};
    const visibleHands: Record<string, UnoCard[]> = {};
    for (const [uid, cards] of Object.entries(st.hands ?? {})) {
      handCounts[uid] = cards.length;
      if (uid === viewerUid || game.status === 'finished') {
        visibleHands[uid] = cards;
      }
    }
    return {
      ...game,
      state: {
        ...st,
        hands: visibleHands,
        handCounts,
        drawPile: [],
        drawPileCount: st.drawPile?.length ?? st.drawPileCount ?? 0,
        discardPile: st.topCard ? [st.topCard] : [],
      } as unknown as Record<string, unknown>,
    };
  }

  return game;
}

function scorePlayerProgressForRanking(game: RoomGameState, player: RoomGamePlayer): number {
  const forfeited = game.forfeitedUids ?? [];
  const forfeitIdx = forfeited.indexOf(player.uid);
  if (forfeitIdx >= 0) {
    // Earlier leavers rank lower (e.g. 1st leaver gets lowest rank #4)
    return -1_000_000 + forfeitIdx;
  }
  if (game.winnerUid && player.uid === game.winnerUid) {
    return 1_000_000;
  }
  if (game.gameType === 'snakes_ladders') {
    const st = game.state as unknown as SnakesLaddersState;
    return st.positions?.[player.uid] ?? 0;
  }
  if (game.gameType === 'domino') {
    const st = game.state as unknown as DominoState;
    const matchPts = st.roundScores?.[player.uid] ?? 0;
    const count = st.hands?.[player.uid]?.length ?? st.handCounts?.[player.uid] ?? 7;
    const pips =
      st.pipTotals?.[player.uid] ??
      (st.hands?.[player.uid] ?? []).reduce((sum, t) => sum + t.a + t.b, 0);
    return matchPts * 1000 + (10_000 - count * 200 - pips);
  }
  if (game.gameType === 'uno') {
    const st = game.state as unknown as UnoState;
    const count = st.hands?.[player.uid]?.length ?? st.handCounts?.[player.uid] ?? 7;
    return 10_000 - count * 100;
  }
  if (game.gameType === 'tuk_tuk_shove') {
    return getTukTukRankingScore(game.state as unknown as TukTukShoveState, player.uid);
  }
  return 100 - player.seat;
}

export function buildMatchSummaryResult(
  game: RoomGameState,
  reasonText?: string,
  now = Date.now()
): MatchSummaryResult {
  const isPractice = game.players.some((p) => p.uid.startsWith('bot_practice_'));
  const isDraw = !game.winnerUid;
  const forfeitedSet = new Set(game.forfeitedUids ?? []);

  const baseWinCoins = isPractice ? 60 : game.gameType === 'chess' ? 300 : 250;
  const baseLoseCoins = isPractice ? 10 : game.gameType === 'chess' ? 30 : 25;
  const baseDrawCoins = isPractice ? 25 : game.gameType === 'chess' ? 120 : 100;

  const winnerMessage = isDraw
    ? 'تعادل متكافئ وممتع — أحسنتما الأداء!'
    : isPractice
      ? 'مبروك الفوز في الجولة التدريبية! استعد للتحديات الأونلاين.'
      : 'مبروك الفوز المستحق! لقد حسمت المباراة ببراعة.';
  const loserMessage = isDraw
    ? 'انتهت المواجهة بالتعادل، والفرصة مفتوحة لجولة حاسمة!'
    : isPractice
      ? 'حاول مجدداً! كل جولة تقرّبك أكثر من إتقان اللعب.'
      : 'حظاً أوفر في الجولة القادمة — قدّمت منافسة قوية!';

  const orderedPlayers = [...game.players].sort((a, b) => {
    const diff = scorePlayerProgressForRanking(game, b) - scorePlayerProgressForRanking(game, a);
    return diff !== 0 ? diff : a.seat - b.seat;
  });

  const winnerPlayer = game.winnerUid
    ? game.players.find((p) => p.uid === game.winnerUid)
    : undefined;
  const winningTeam =
    game.teamMode === 'teams' && typeof winnerPlayer?.team === 'number'
      ? winnerPlayer.team
      : null;

  const isMultiTable = game.players.length > 2;
  const outcomes: MatchPlayerOutcome[] = orderedPlayers.map((player, idx) => {
    const rank = idx + 1;
    const isBot = player.uid.startsWith('bot_practice_');
    const isForfeited = forfeitedSet.has(player.uid);
    const isWinnerBySelfOrTeam =
      !isDraw &&
      (winningTeam !== null
        ? player.team === winningTeam
        : !isForfeited && player.uid === game.winnerUid);
    const result: MatchPlayerOutcome['result'] = isDraw
      ? 'draw'
      : isWinnerBySelfOrTeam
        ? 'winner'
        : 'loser';

    let coinsDelta = 0;
    if (!isBot && (!isForfeited || winningTeam !== null && player.team === winningTeam)) {
      if (result === 'winner') {
        coinsDelta = baseWinCoins;
      } else if (result === 'draw') {
        coinsDelta = baseDrawCoins;
      } else if (isMultiTable) {
        if (rank === 2) coinsDelta = isPractice ? 25 : 75;
        else if (rank === 3) coinsDelta = isPractice ? 15 : 45;
        else coinsDelta = isPractice ? 10 : 25;
      } else {
        coinsDelta = baseLoseCoins;
      }
    }

    const message = isForfeited
      ? 'انسحبت من هذه الجولة وتُحتسب خسارة عليك.'
      : result === 'winner' || result === 'draw'
        ? winnerMessage
        : rank === 2 && isMultiTable
          ? 'مركز وصافة مميز — كنت قريباً جداً من القمة!'
          : loserMessage;

    return {
      uid: player.uid,
      displayName: player.displayName,
      avatarUrl: player.avatarUrl,
      result,
      rank,
      coinsDelta,
      message,
    };
  });

  const prizePoolCoins = outcomes.reduce((sum, o) => sum + o.coinsDelta, 0);
  return {
    prizePoolCoins,
    winnerCoins: isDraw ? baseDrawCoins : baseWinCoins,
    loserCoins: isDraw ? baseDrawCoins : baseLoseCoins,
    winnerMessage,
    loserMessage,
    reasonText,
    isPractice,
    outcomes,
    awardedAt: now,
  };
}
