import { randomInt } from 'node:crypto';
import type { RoomGamePlayer, RoomGameState, RoomGameType } from '../src/types';

export interface GameActionResult {
  ok: boolean;
  game?: RoomGameState;
  error?: string;
  eventText?: string;
}

/* ============================================================================
 * 1. DICE RACE (الزهر الملكي)
 * ========================================================================== */

export interface DiceState {
  targetScore: number;
  scores: Record<string, number>;
  lastRoll: [number, number] | null;
  lastRollerUid: string | null;
  lastBonusLabel: string;
  streakSixes: number;
  round: number;
}

export function createDiceGame(
  id: string,
  roomId: string,
  host: RoomGamePlayer
): RoomGameState {
  const now = Date.now();
  return {
    id,
    roomId,
    gameType: 'dice',
    status: 'waiting',
    hostUid: host.uid,
    players: [{ ...host, seat: 0, color: 'red' }],
    currentTurnUid: host.uid,
    state: {
      targetScore: 50,
      scores: { [host.uid]: 0 },
      lastRoll: null,
      lastRollerUid: null,
      lastBonusLabel: '',
      streakSixes: 0,
      round: 1,
    } satisfies DiceState as unknown as Record<string, unknown>,
    createdAt: now,
    updatedAt: now,
  };
}

export function applyDiceAction(
  game: RoomGameState,
  actorUid: string,
  action: { type: string }
): GameActionResult {
  if (game.status !== 'playing') {
    return { ok: false, error: 'اللعبة ليست قيد اللعب حالياً.' };
  }
  if (game.currentTurnUid !== actorUid) {
    return { ok: false, error: 'ليس دورك الآن.' };
  }
  if (action.type !== 'roll') {
    return { ok: false, error: 'إجراء غير مدعوم في لعبة الزهر.' };
  }

  const st = game.state as unknown as DiceState;
  const d1 = randomInt(1, 7);
  const d2 = randomInt(1, 7);
  const sum = d1 + d2;
  let bonus = 0;
  let bonusLabel = '';
  let extraTurn = false;

  if (d1 === d2) {
    bonus += 5;
    bonusLabel = 'دبل! +5 ورمية إضافية';
    extraTurn = true;
  } else if (sum === 7) {
    bonus += 4;
    bonusLabel = 'مجموع 7 الذهبي (+4)';
  }
  if (sum === 12) {
    bonus += 3;
    bonusLabel = 'ضربة 12 الملكية!';
  }

  const gained = sum + bonus;
  const prevScore = st.scores[actorUid] ?? 0;
  const newScore = prevScore + gained;
  const nextScores = { ...st.scores, [actorUid]: newScore };

  const actorPlayer = game.players.find((p) => p.uid === actorUid);
  const won = newScore >= st.targetScore;
  const idx = game.players.findIndex((p) => p.uid === actorUid);
  const nextIdx = (idx + 1) % game.players.length;
  const nextTurnUid = won ? actorUid : extraTurn ? actorUid : game.players[nextIdx].uid;

  const updated: RoomGameState = {
    ...game,
    status: won ? 'finished' : 'playing',
    currentTurnUid: nextTurnUid,
    winnerUid: won ? actorUid : undefined,
    winnerName: won ? actorPlayer?.displayName : undefined,
    state: {
      ...st,
      scores: nextScores,
      lastRoll: [d1, d2],
      lastRollerUid: actorUid,
      lastBonusLabel: bonusLabel,
      streakSixes: extraTurn ? st.streakSixes + 1 : 0,
      round: nextIdx === 0 && !extraTurn ? st.round + 1 : st.round,
    } satisfies DiceState as unknown as Record<string, unknown>,
    updatedAt: Date.now(),
  };

  return {
    ok: true,
    game: updated,
    eventText: `${actorPlayer?.displayName ?? 'لاعب'} رمى (${d1} + ${d2}) وحقق +${gained} نقطة${bonusLabel ? ` (${bonusLabel})` : ''}`,
  };
}

/* ============================================================================
 * 2. LUDO (اللودو الملكية)
 * ========================================================================== */

const LUDO_SAFE_GLOBAL = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
const LUDO_COLORS: Array<'red' | 'green' | 'yellow' | 'blue'> = ['red', 'green', 'yellow', 'blue'];
const LUDO_START_OFFSETS = [0, 13, 26, 39];

export interface LudoState {
  // Each player has 4 tokens. -1 = base, 0..50 = ring progress, 51..56 = home lane, 57 = finished
  tokens: Record<string, number[]>;
  phase: 'await_roll' | 'await_move';
  diceValue: number | null;
  consecutiveSixes: number;
  lastEvent: string;
}

export function createLudoGame(
  id: string,
  roomId: string,
  host: RoomGamePlayer
): RoomGameState {
  const now = Date.now();
  return {
    id,
    roomId,
    gameType: 'ludo',
    status: 'waiting',
    hostUid: host.uid,
    players: [{ ...host, seat: 0, color: 'red' }],
    currentTurnUid: host.uid,
    state: {
      tokens: { [host.uid]: [-1, -1, -1, -1] },
      phase: 'await_roll',
      diceValue: null,
      consecutiveSixes: 0,
      lastEvent: 'بانتظار انضمام اللاعبين وبدء الجولة',
    } satisfies LudoState as unknown as Record<string, unknown>,
    createdAt: now,
    updatedAt: now,
  };
}

export function getLudoLegalTokenIndices(playerTokens: number[], roll: number): number[] {
  const indices: number[] = [];
  for (let i = 0; i < playerTokens.length; i++) {
    const pos = playerTokens[i];
    if (pos === 57) continue;
    if (pos === -1) {
      if (roll === 6) indices.push(i);
    } else if (pos + roll <= 57) {
      indices.push(i);
    }
  }
  return indices;
}

function toGlobalRingIndex(seatIdx: number, relPos: number): number | null {
  if (relPos < 0 || relPos > 50) return null;
  const offset = LUDO_START_OFFSETS[seatIdx % 4];
  return (offset + relPos) % 52;
}

export function applyLudoAction(
  game: RoomGameState,
  actorUid: string,
  action: { type: string; tokenIndex?: number }
): GameActionResult {
  if (game.status !== 'playing') {
    return { ok: false, error: 'لعبة اللودو ليست قيد التشغيل.' };
  }
  if (game.currentTurnUid !== actorUid) {
    return { ok: false, error: 'ليس دورك الآن.' };
  }
  const st = game.state as unknown as LudoState;
  const playerIdx = game.players.findIndex((p) => p.uid === actorUid);
  const player = game.players[playerIdx];
  const playerTokens = [...(st.tokens[actorUid] ?? [-1, -1, -1, -1])];
  const nextIdx = (playerIdx + 1) % game.players.length;
  const nextUid = game.players[nextIdx].uid;

  if (action.type === 'roll') {
    if (st.phase !== 'await_roll') {
      return { ok: false, error: 'اختر القطعة التي تريد تحريكها أولاً.' };
    }
    const roll = randomInt(1, 7);
    const sixCount = roll === 6 ? st.consecutiveSixes + 1 : 0;
    if (sixCount >= 3) {
      const updated: RoomGameState = {
        ...game,
        currentTurnUid: nextUid,
        state: {
          ...st,
          phase: 'await_roll',
          diceValue: roll,
          consecutiveSixes: 0,
          lastEvent: `${player.displayName} حصل على ثلاثة 6 متتالية — ينتقل الدور`,
        } satisfies LudoState as unknown as Record<string, unknown>,
        updatedAt: Date.now(),
      };
      return { ok: true, game: updated, eventText: (updated.state as unknown as LudoState).lastEvent };
    }

    const legal = getLudoLegalTokenIndices(playerTokens, roll);
    if (legal.length === 0) {
      const updated: RoomGameState = {
        ...game,
        currentTurnUid: nextUid,
        state: {
          ...st,
          phase: 'await_roll',
          diceValue: roll,
          consecutiveSixes: 0,
          lastEvent: `${player.displayName} رمى ${roll} ولا توجد حركة متاحة`,
        } satisfies LudoState as unknown as Record<string, unknown>,
        updatedAt: Date.now(),
      };
      return { ok: true, game: updated, eventText: (updated.state as unknown as LudoState).lastEvent };
    }

    const updated: RoomGameState = {
      ...game,
      state: {
        ...st,
        phase: 'await_move',
        diceValue: roll,
        consecutiveSixes: sixCount,
        lastEvent: `${player.displayName} رمى ${roll} — اختر قطعة للتحريك`,
      } satisfies LudoState as unknown as Record<string, unknown>,
      updatedAt: Date.now(),
    };
    return { ok: true, game: updated };
  }

  if (action.type === 'move_token') {
    if (st.phase !== 'await_move' || st.diceValue === null) {
      return { ok: false, error: 'قم برمي النرد أولاً.' };
    }
    const tokenIdx = Number(action.tokenIndex);
    const roll = st.diceValue;
    const legal = getLudoLegalTokenIndices(playerTokens, roll);
    if (!legal.includes(tokenIdx)) {
      return { ok: false, error: 'هذه القطعة لا يمكن تحريكها بهذا الرقم.' };
    }

    const oldPos = playerTokens[tokenIdx];
    const newPos = oldPos === -1 ? 0 : oldPos + roll;
    playerTokens[tokenIdx] = newPos;

    const nextTokens: Record<string, number[]> = { ...st.tokens, [actorUid]: playerTokens };
    let capturedSomeone = false;

    const myGlobal = toGlobalRingIndex(player.seat, newPos);
    if (myGlobal !== null && !LUDO_SAFE_GLOBAL.has(myGlobal)) {
      for (const other of game.players) {
        if (other.uid === actorUid) continue;
        const otherTokens = [...(nextTokens[other.uid] ?? [])];
        let changed = false;
        for (let t = 0; t < otherTokens.length; t++) {
          const otherGlobal = toGlobalRingIndex(other.seat, otherTokens[t]);
          if (otherGlobal !== null && otherGlobal === myGlobal) {
            otherTokens[t] = -1;
            changed = true;
            capturedSomeone = true;
          }
        }
        if (changed) nextTokens[other.uid] = otherTokens;
      }
    }

    const reachedHome = newPos === 57;
    const won = playerTokens.every((p) => p === 57);
    const bonusTurn = !won && (roll === 6 || capturedSomeone || reachedHome);
    const nextTurnUid = won ? actorUid : bonusTurn ? actorUid : nextUid;
    const eventText = won
      ? `فاز ${player.displayName} في لعبة اللودو!`
      : capturedSomeone
        ? `${player.displayName} أكل قطعة خصم وحصل على رمية إضافية!`
        : reachedHome
          ? `${player.displayName} أدخل قطعة إلى البيت!`
          : `${player.displayName} حرك قطعة (${roll} خطوات)`;

    const updated: RoomGameState = {
      ...game,
      status: won ? 'finished' : 'playing',
      currentTurnUid: nextTurnUid,
      winnerUid: won ? actorUid : undefined,
      winnerName: won ? player.displayName : undefined,
      state: {
        tokens: nextTokens,
        phase: 'await_roll',
        diceValue: roll,
        consecutiveSixes: bonusTurn && roll === 6 ? st.consecutiveSixes : 0,
        lastEvent: eventText,
      } satisfies LudoState as unknown as Record<string, unknown>,
      updatedAt: Date.now(),
    };
    return { ok: true, game: updated, eventText };
  }

  return { ok: false, error: 'إجراء غير صالح.' };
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

export interface ChessState {
  board: (ChessPieceCode | null)[][];
  turnColor: 'w' | 'b';
  castling: ChessCastlingRights;
  enPassant: [number, number] | null;
  inCheck: 'w' | 'b' | null;
  lastMove: { from: [number, number]; to: [number, number] } | null;
  moveHistory: string[];
  outcome: 'ongoing' | 'checkmate' | 'stalemate' | 'resigned';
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
  roomId: string,
  host: RoomGamePlayer
): RoomGameState {
  const now = Date.now();
  return {
    id,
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
  // Pawn attacks
  const pawnDir = byColor === 'w' ? 1 : -1;
  for (const dc of [-1, 1]) {
    const pr = targetR + pawnDir;
    const pc = targetC + dc;
    if (inBounds(pr, pc) && board[pr][pc] === `${byColor}P`) return true;
  }
  // Knight attacks
  const knightSteps = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, dc] of knightSteps) {
    const nr = targetR + dr;
    const nc = targetC + dc;
    if (inBounds(nr, nc) && board[nr][nc] === `${byColor}N`) return true;
  }
  // King attacks
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const kr = targetR + dr;
      const kc = targetC + dc;
      if (inBounds(kr, kc) && board[kr][kc] === `${byColor}K`) return true;
    }
  }
  // Rook / Queen orthogonal rays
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
  // Bishop / Queen diagonal rays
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
): { board: (ChessPieceCode | null)[][]; nextEnPassant: [number, number] | null; castling: ChessCastlingRights } {
  const board = cloneBoard(st.board);
  const [fr, fc] = from;
  const [tr, tc] = to;
  const piece = board[fr][fc]!;
  const color = piece[0] as 'w' | 'b';
  const kind = piece[1];
  const castling = { ...st.castling };
  let nextEnPassant: [number, number] | null = null;

  // En passant capture
  if (kind === 'P' && st.enPassant && tr === st.enPassant[0] && tc === st.enPassant[1] && !board[tr][tc]) {
    board[fr][tc] = null;
  }

  // Double pawn push sets en passant
  if (kind === 'P' && Math.abs(tr - fr) === 2) {
    nextEnPassant = [(fr + tr) / 2, fc];
  }

  // Castling rook shift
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

  // Pawn promotion
  if (kind === 'P' && (tr === 0 || tr === 7)) {
    board[tr][tc] = `${color}${promotion}` as ChessPieceCode;
  }

  // Update castling rights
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

  return { board, nextEnPassant, castling };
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

  const nextState: ChessState = {
    board: sim.board,
    turnColor: nextTurnColor,
    castling: sim.castling,
    enPassant: sim.nextEnPassant,
    inCheck: nextInCheck,
    lastMove: { from: [fr, fc], to: [tr, tc] },
    moveHistory: [...st.moveHistory, notation],
    outcome: 'ongoing',
  };

  const oppHasMoves = hasAnyLegalChessMove(nextState);
  let finished = false;
  let winnerUid: string | undefined;
  let winnerName: string | undefined;

  if (!oppHasMoves) {
    finished = true;
    if (nextInCheck) {
      nextState.outcome = 'checkmate';
      winnerUid = actorUid;
      winnerName = actorPlayer.displayName;
    } else {
      nextState.outcome = 'stalemate';
      winnerName = 'تعادل (Stalemate)';
    }
  }

  const otherPlayer = game.players.find((p) => p.uid !== actorUid) ?? actorPlayer;
  const updated: RoomGameState = {
    ...game,
    status: finished ? 'finished' : 'playing',
    currentTurnUid: finished ? actorUid : otherPlayer.uid,
    winnerUid,
    winnerName,
    state: nextState as unknown as Record<string, unknown>,
    updatedAt: Date.now(),
  };

  const eventText =
    nextState.outcome === 'checkmate'
      ? `كش ملك! فاز ${actorPlayer.displayName}`
      : nextState.outcome === 'stalemate'
        ? 'انتهت المباراة بالتعادل'
        : nextInCheck
          ? `${actorPlayer.displayName} لعب ${notation} (كش!)`
          : `${actorPlayer.displayName} لعب ${notation}`;

  return { ok: true, game: updated, eventText };
}

/* ============================================================================
 * 4. TARNEEB (الطرنيب العربي)
 * ========================================================================== */

export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export interface Card {
  id: string;
  suit: Suit;
  rank: number; // 2..14 (14=Ace)
}

export interface TarneebState {
  phase: 'bidding' | 'choose_trump' | 'playing';
  targetScore: number;
  teamScores: [number, number]; // Team 0 vs Team 1
  roundTricks: [number, number];
  hands: Record<string, Card[]>;
  highestBid: number;
  bidderUid: string | null;
  passedUids: string[];
  trumpSuit: Suit | null;
  currentTrick: Array<{ uid: string; card: Card }>;
  leadSuit: Suit | null;
  lastTrickWinnerName: string | null;
  roundNumber: number;
}

const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];

function buildShuffledDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (let rank = 2; rank <= 14; rank++) {
      deck.push({ id: `${suit}_${rank}`, suit, rank });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function dealTarneebHands(players: RoomGamePlayer[]): Record<string, Card[]> {
  const deck = buildShuffledDeck();
  const cardsPerPlayer = players.length === 4 ? 13 : players.length === 3 ? 17 : 13;
  const hands: Record<string, Card[]> = {};
  players.forEach((p, idx) => {
    const slice = deck.slice(idx * cardsPerPlayer, (idx + 1) * cardsPerPlayer);
    slice.sort((a, b) => (a.suit === b.suit ? b.rank - a.rank : a.suit.localeCompare(b.suit)));
    hands[p.uid] = slice;
  });
  return hands;
}

export function createTarneebGame(
  id: string,
  roomId: string,
  host: RoomGamePlayer
): RoomGameState {
  const now = Date.now();
  return {
    id,
    roomId,
    gameType: 'tarneeb',
    status: 'waiting',
    hostUid: host.uid,
    players: [{ ...host, seat: 0, team: 0 }],
    currentTurnUid: host.uid,
    state: {
      phase: 'bidding',
      targetScore: 31,
      teamScores: [0, 0],
      roundTricks: [0, 0],
      hands: {},
      highestBid: 0,
      bidderUid: null,
      passedUids: [],
      trumpSuit: null,
      currentTrick: [],
      leadSuit: null,
      lastTrickWinnerName: null,
      roundNumber: 1,
    } satisfies TarneebState as unknown as Record<string, unknown>,
    createdAt: now,
    updatedAt: now,
  };
}

export function applyTarneebAction(
  game: RoomGameState,
  actorUid: string,
  action: { type: string; bid?: number; suit?: Suit; cardId?: string }
): GameActionResult {
  if (game.status !== 'playing') {
    return { ok: false, error: 'جولة الطرنيب ليست قيد اللعب.' };
  }
  if (game.currentTurnUid !== actorUid) {
    return { ok: false, error: 'ليس دورك الآن.' };
  }

  const st = game.state as unknown as TarneebState;
  const actorIdx = game.players.findIndex((p) => p.uid === actorUid);
  const actor = game.players[actorIdx];

  if (st.phase === 'bidding') {
    if (action.type === 'pass') {
      const passedUids = Array.from(new Set([...st.passedUids, actorUid]));
      const activeBidders = game.players.filter((p) => !passedUids.includes(p.uid));

      // If everyone passed with no bid -> default 7 to host
      if (activeBidders.length === 0 && !st.bidderUid) {
        const chosenBidder = game.players[0].uid;
        const updated: RoomGameState = {
          ...game,
          currentTurnUid: chosenBidder,
          state: {
            ...st,
            phase: 'choose_trump',
            highestBid: 7,
            bidderUid: chosenBidder,
            passedUids,
          } satisfies TarneebState as unknown as Record<string, unknown>,
          updatedAt: Date.now(),
        };
        return { ok: true, game: updated, eventText: 'الجميع مرّر — تم اعتماد طلب 7 تلقائياً' };
      }

      if (activeBidders.length === 1 && st.bidderUid && activeBidders[0].uid === st.bidderUid) {
        const updated: RoomGameState = {
          ...game,
          currentTurnUid: st.bidderUid,
          state: {
            ...st,
            phase: 'choose_trump',
            passedUids,
          } satisfies TarneebState as unknown as Record<string, unknown>,
          updatedAt: Date.now(),
        };
        return { ok: true, game: updated, eventText: 'انتهت المزايدة — حان وقت اختيار الطرنيب' };
      }

      // Advance to next non-passed player
      let nextPlayer = game.players[(actorIdx + 1) % game.players.length];
      for (let step = 1; step <= game.players.length; step++) {
        const cand = game.players[(actorIdx + step) % game.players.length];
        if (!passedUids.includes(cand.uid)) {
          nextPlayer = cand;
          break;
        }
      }
      const updated: RoomGameState = {
        ...game,
        currentTurnUid: nextPlayer.uid,
        state: {
          ...st,
          passedUids,
        } satisfies TarneebState as unknown as Record<string, unknown>,
        updatedAt: Date.now(),
      };
      return { ok: true, game: updated, eventText: `${actor.displayName} قال: بس (تمرير)` };
    }

    if (action.type === 'bid') {
      const bid = Number(action.bid);
      if (!Number.isInteger(bid) || bid < 7 || bid > 13) {
        return { ok: false, error: 'الطلب يجب أن يكون بين 7 و 13.' };
      }
      if (bid <= st.highestBid) {
        return { ok: false, error: `يجب أن يكون الطلب أعلى من ${st.highestBid}.` };
      }
      if (bid === 13) {
        const updated: RoomGameState = {
          ...game,
          currentTurnUid: actorUid,
          state: {
            ...st,
            phase: 'choose_trump',
            highestBid: 13,
            bidderUid: actorUid,
          } satisfies TarneebState as unknown as Record<string, unknown>,
          updatedAt: Date.now(),
        };
        return { ok: true, game: updated, eventText: `${actor.displayName} طلب 13 (كبّوت)!` };
      }

      let nextPlayer = game.players[(actorIdx + 1) % game.players.length];
      for (let step = 1; step <= game.players.length; step++) {
        const cand = game.players[(actorIdx + step) % game.players.length];
        if (!st.passedUids.includes(cand.uid)) {
          nextPlayer = cand;
          break;
        }
      }

      const updated: RoomGameState = {
        ...game,
        currentTurnUid: nextPlayer.uid,
        state: {
          ...st,
          highestBid: bid,
          bidderUid: actorUid,
        } satisfies TarneebState as unknown as Record<string, unknown>,
        updatedAt: Date.now(),
      };
      return { ok: true, game: updated, eventText: `${actor.displayName} طلب ${bid}` };
    }
    return { ok: false, error: 'أنت في مرحلة المزايدة حالياً.' };
  }

  if (st.phase === 'choose_trump') {
    if (action.type !== 'set_trump' || !action.suit || !SUITS.includes(action.suit)) {
      return { ok: false, error: 'اختر نوع الطرنيب الصحيح.' };
    }
    const updated: RoomGameState = {
      ...game,
      currentTurnUid: actorUid,
      state: {
        ...st,
        phase: 'playing',
        trumpSuit: action.suit,
      } satisfies TarneebState as unknown as Record<string, unknown>,
      updatedAt: Date.now(),
    };
    return { ok: true, game: updated, eventText: `${actor.displayName} اختار الطرنيب` };
  }

  if (st.phase === 'playing') {
    if (action.type !== 'play_card' || !action.cardId) {
      return { ok: false, error: 'اختر ورقة صالحة للعب.' };
    }
    const hand = st.hands[actorUid] ?? [];
    const card = hand.find((c) => c.id === action.cardId);
    if (!card) {
      return { ok: false, error: 'هذه الورقة ليست في يدك.' };
    }
    if (st.leadSuit && card.suit !== st.leadSuit && hand.some((c) => c.suit === st.leadSuit)) {
      return { ok: false, error: 'يجب اتباع نوع الورقة المطروحة أولاً.' };
    }

    const nextHand = hand.filter((c) => c.id !== card.id);
    const nextHands = { ...st.hands, [actorUid]: nextHand };
    const nextTrick = [...st.currentTrick, { uid: actorUid, card }];
    const leadSuit = st.leadSuit ?? card.suit;

    if (nextTrick.length < game.players.length) {
      const nextUid = game.players[(actorIdx + 1) % game.players.length].uid;
      const updated: RoomGameState = {
        ...game,
        currentTurnUid: nextUid,
        state: {
          ...st,
          hands: nextHands,
          currentTrick: nextTrick,
          leadSuit,
        } satisfies TarneebState as unknown as Record<string, unknown>,
        updatedAt: Date.now(),
      };
      return { ok: true, game: updated };
    }

    // Evaluate completed trick
    let winningEntry = nextTrick[0];
    for (const entry of nextTrick.slice(1)) {
      const isTrump = entry.card.suit === st.trumpSuit;
      const winIsTrump = winningEntry.card.suit === st.trumpSuit;
      if (isTrump && !winIsTrump) {
        winningEntry = entry;
      } else if (isTrump === winIsTrump && entry.card.suit === winningEntry.card.suit) {
        if (entry.card.rank > winningEntry.card.rank) {
          winningEntry = entry;
        }
      }
    }

    const winnerPlayer = game.players.find((p) => p.uid === winningEntry.uid)!;
    const winnerTeam = winnerPlayer.team ?? (winnerPlayer.seat % 2);
    const roundTricks: [number, number] = [...st.roundTricks] as [number, number];
    roundTricks[winnerTeam] += 1;

    const handEmpty = Object.values(nextHands).every((h) => h.length === 0);
    if (!handEmpty) {
      const updated: RoomGameState = {
        ...game,
        currentTurnUid: winnerPlayer.uid,
        state: {
          ...st,
          hands: nextHands,
          roundTricks,
          currentTrick: [],
          leadSuit: null,
          lastTrickWinnerName: winnerPlayer.displayName,
        } satisfies TarneebState as unknown as Record<string, unknown>,
        updatedAt: Date.now(),
      };
      return {
        ok: true,
        game: updated,
        eventText: `${winnerPlayer.displayName} حصد الأكلة`,
      };
    }

    // End of round scoring
    const bidderPlayer = game.players.find((p) => p.uid === st.bidderUid) ?? game.players[0];
    const bidderTeam = bidderPlayer.team ?? (bidderPlayer.seat % 2);
    const oppTeam = bidderTeam === 0 ? 1 : 0;
    const teamScores: [number, number] = [...st.teamScores] as [number, number];
    if (roundTricks[bidderTeam] >= st.highestBid) {
      teamScores[bidderTeam] += roundTricks[bidderTeam];
    } else {
      teamScores[bidderTeam] -= st.highestBid;
      teamScores[oppTeam] += roundTricks[oppTeam];
    }

    const matchFinished =
      teamScores[0] >= st.targetScore || teamScores[1] >= st.targetScore;

    if (matchFinished) {
      const winTeamIdx = teamScores[0] >= teamScores[1] ? 0 : 1;
      const teamWinner = game.players.find((p) => (p.team ?? p.seat % 2) === winTeamIdx);
      const updated: RoomGameState = {
        ...game,
        status: 'finished',
        currentTurnUid: teamWinner?.uid ?? actorUid,
        winnerUid: teamWinner?.uid,
        winnerName: `الفريق ${winTeamIdx + 1} (${teamWinner?.displayName ?? ''})`,
        state: {
          ...st,
          teamScores,
          roundTricks,
          hands: nextHands,
          currentTrick: [],
          leadSuit: null,
          lastTrickWinnerName: winnerPlayer.displayName,
        } satisfies TarneebState as unknown as Record<string, unknown>,
        updatedAt: Date.now(),
      };
      return {
        ok: true,
        game: updated,
        eventText: `انتهت مباراة الطرنيب بفوز ${updated.winnerName}!`,
      };
    }

    // Deal fresh round
    const nextHandsRound = dealTarneebHands(game.players);
    const updated: RoomGameState = {
      ...game,
      currentTurnUid: game.players[0].uid,
      state: {
        ...st,
        phase: 'bidding',
        teamScores,
        roundTricks: [0, 0],
        hands: nextHandsRound,
        highestBid: 0,
        bidderUid: null,
        passedUids: [],
        trumpSuit: null,
        currentTrick: [],
        leadSuit: null,
        lastTrickWinnerName: winnerPlayer.displayName,
        roundNumber: st.roundNumber + 1,
      } satisfies TarneebState as unknown as Record<string, unknown>,
      updatedAt: Date.now(),
    };
    return {
      ok: true,
      game: updated,
      eventText: `انتهت الجولة — النتيجة: فريق 1 (${teamScores[0]}) / فريق 2 (${teamScores[1]})`,
    };
  }

  return { ok: false, error: 'مرحلة غير صالحة.' };
}

/* ============================================================================
 * UNIFIED MATCH LIFECYCLE HELPERS
 * ========================================================================== */

export function createRoomGame(
  id: string,
  roomId: string,
  gameType: RoomGameType,
  host: RoomGamePlayer
): RoomGameState {
  switch (gameType) {
    case 'dice':
      return createDiceGame(id, roomId, host);
    case 'ludo':
      return createLudoGame(id, roomId, host);
    case 'chess':
      return createChessGame(id, roomId, host);
    case 'tarneeb':
      return createTarneebGame(id, roomId, host);
  }
}

export function joinRoomGame(
  game: RoomGameState,
  player: RoomGamePlayer
): GameActionResult {
  if (game.status !== 'waiting') {
    return { ok: false, error: 'بدأت اللعبة بالفعل.' };
  }
  if (game.players.some((p) => p.uid === player.uid)) {
    return { ok: true, game };
  }
  const maxPlayers = game.gameType === 'chess' ? 2 : 4;
  if (game.players.length >= maxPlayers) {
    return { ok: false, error: 'طاولة اللعب مكتملة العدد.' };
  }

  const seat = game.players.length;
  const color =
    game.gameType === 'chess'
      ? 'black'
      : game.gameType === 'ludo' || game.gameType === 'dice'
        ? LUDO_COLORS[seat % 4]
        : undefined;
  const team = game.gameType === 'tarneeb' ? seat % 2 : undefined;

  const newPlayer: RoomGamePlayer = { ...player, seat, color, team };
  const nextPlayers = [...game.players, newPlayer];
  const nextState = { ...game.state };

  if (game.gameType === 'dice') {
    const st = nextState as unknown as DiceState;
    nextState.scores = { ...st.scores, [player.uid]: 0 };
  } else if (game.gameType === 'ludo') {
    const st = nextState as unknown as LudoState;
    nextState.tokens = { ...st.tokens, [player.uid]: [-1, -1, -1, -1] };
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
    return { ok: false, error: 'بدأت اللعبة بالفعل.' };
  }
  if (game.players.length < 2) {
    return { ok: false, error: 'يلزم انضمام لاعبين اثنين على الأقل لبدء المباراة.' };
  }

  let nextState = { ...game.state };
  if (game.gameType === 'tarneeb') {
    const st = nextState as unknown as TarneebState;
    nextState = {
      ...st,
      phase: 'bidding',
      hands: dealTarneebHands(game.players),
    } as unknown as Record<string, unknown>;
  } else if (game.gameType === 'ludo') {
    const st = nextState as unknown as LudoState;
    nextState = {
      ...st,
      lastEvent: `بدأت لعبة اللودو! دور ${game.players[0].displayName}`,
    } as unknown as Record<string, unknown>;
  }

  return {
    ok: true,
    game: {
      ...game,
      status: 'playing',
      currentTurnUid: game.players[0].uid,
      state: nextState,
      updatedAt: Date.now(),
    },
    eventText: 'بدأت المباراة الآن!',
  };
}

export function applyGameAction(
  game: RoomGameState,
  actorUid: string,
  action: Record<string, unknown>
): GameActionResult {
  switch (game.gameType) {
    case 'dice':
      return applyDiceAction(game, actorUid, { type: String(action.type || '') });
    case 'ludo':
      return applyLudoAction(game, actorUid, {
        type: String(action.type || ''),
        tokenIndex: action.tokenIndex !== undefined ? Number(action.tokenIndex) : undefined,
      });
    case 'chess':
      return applyChessAction(game, actorUid, {
        type: String(action.type || ''),
        from: action.from as [number, number] | undefined,
        to: action.to as [number, number] | undefined,
        promotion: action.promotion as 'Q' | 'R' | 'B' | 'N' | undefined,
      });
    case 'tarneeb':
      return applyTarneebAction(game, actorUid, {
        type: String(action.type || ''),
        bid: action.bid !== undefined ? Number(action.bid) : undefined,
        suit: action.suit as Suit | undefined,
        cardId: action.cardId ? String(action.cardId) : undefined,
      });
  }
}

export function sanitizeGameForViewer(game: RoomGameState, viewerUid: string): RoomGameState {
  if (game.gameType !== 'tarneeb') return game;
  const st = game.state as unknown as TarneebState;
  const handCounts: Record<string, number> = {};
  const visibleHands: Record<string, Card[]> = {};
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
    } as unknown as Record<string, unknown>,
  };
}
