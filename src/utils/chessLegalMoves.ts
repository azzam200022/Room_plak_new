export type ChessPieceCode =
  | 'wP' | 'wN' | 'wB' | 'wR' | 'wQ' | 'wK'
  | 'bP' | 'bN' | 'bB' | 'bR' | 'bQ' | 'bK';

export interface ChessCastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export interface ChessBoardSnapshot {
  board: (ChessPieceCode | string | null)[][];
  turnColor: 'w' | 'b';
  castling?: ChessCastlingRights;
  enPassant?: [number, number] | null;
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function pieceColor(p: string | null | undefined): 'w' | 'b' | null {
  if (!p) return null;
  return p[0] === 'w' ? 'w' : p[0] === 'b' ? 'b' : null;
}

function cloneBoard(b: (string | null)[][]): (string | null)[][] {
  return b.map((row) => [...row]);
}

export function isChessSquareAttacked(
  board: (string | null)[][],
  targetR: number,
  targetC: number,
  byColor: 'w' | 'b'
): boolean {
  const pawnDir = byColor === 'w' ? 1 : -1;
  for (const dc of [-1, 1]) {
    const pr = targetR + pawnDir;
    const pc = targetC + dc;
    if (inBounds(pr, pc) && board[pr]?.[pc] === `${byColor}P`) return true;
  }
  const knightSteps = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, dc] of knightSteps) {
    const nr = targetR + dr;
    const nc = targetC + dc;
    if (inBounds(nr, nc) && board[nr]?.[nc] === `${byColor}N`) return true;
  }
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const kr = targetR + dr;
      const kc = targetC + dc;
      if (inBounds(kr, kc) && board[kr]?.[kc] === `${byColor}K`) return true;
    }
  }
  const ortho = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of ortho) {
    let r = targetR + dr;
    let c = targetC + dc;
    while (inBounds(r, c)) {
      const p = board[r]?.[c];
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
      const p = board[r]?.[c];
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

export function isChessKingInCheck(board: (string | null)[][], color: 'w' | 'b'): boolean {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r]?.[c] === `${color}K`) {
        return isChessSquareAttacked(board, r, c, color === 'w' ? 'b' : 'w');
      }
    }
  }
  return false;
}

function generatePseudoMovesClient(
  st: ChessBoardSnapshot,
  r: number,
  c: number
): Array<[number, number]> {
  const piece = st.board[r]?.[c];
  if (!piece) return [];
  const color = piece[0] as 'w' | 'b';
  const kind = piece[1];
  const opp: 'w' | 'b' = color === 'w' ? 'b' : 'w';
  const moves: Array<[number, number]> = [];

  if (kind === 'P') {
    const dir = color === 'w' ? -1 : 1;
    const startRow = color === 'w' ? 6 : 1;
    if (inBounds(r + dir, c) && !st.board[r + dir]?.[c]) {
      moves.push([r + dir, c]);
      if (r === startRow && !st.board[r + 2 * dir]?.[c]) {
        moves.push([r + 2 * dir, c]);
      }
    }
    for (const dc of [-1, 1]) {
      const nr = r + dir;
      const nc = c + dc;
      if (!inBounds(nr, nc)) continue;
      if (pieceColor(st.board[nr]?.[nc]) === opp) {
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
      if (inBounds(nr, nc) && pieceColor(st.board[nr]?.[nc]) !== color) moves.push([nr, nc]);
    }
  } else if (kind === 'B' || kind === 'R' || kind === 'Q') {
    const dirs: Array<[number, number]> = [];
    if (kind === 'B' || kind === 'Q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    if (kind === 'R' || kind === 'Q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    for (const [dr, dc] of dirs) {
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc)) {
        const tc = pieceColor(st.board[nr]?.[nc]);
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
        if (inBounds(nr, nc) && pieceColor(st.board[nr]?.[nc]) !== color) moves.push([nr, nc]);
      }
    }
    const baseRow = color === 'w' ? 7 : 0;
    const castling = st.castling ?? { wK: true, wQ: true, bK: true, bQ: true };
    if (r === baseRow && c === 4 && !isChessSquareAttacked(st.board, baseRow, 4, opp)) {
      const kRight = color === 'w' ? castling.wK : castling.bK;
      const qRight = color === 'w' ? castling.wQ : castling.bQ;
      if (
        kRight &&
        !st.board[baseRow]?.[5] &&
        !st.board[baseRow]?.[6] &&
        st.board[baseRow]?.[7] === `${color}R` &&
        !isChessSquareAttacked(st.board, baseRow, 5, opp) &&
        !isChessSquareAttacked(st.board, baseRow, 6, opp)
      ) {
        moves.push([baseRow, 6]);
      }
      if (
        qRight &&
        !st.board[baseRow]?.[3] &&
        !st.board[baseRow]?.[2] &&
        !st.board[baseRow]?.[1] &&
        st.board[baseRow]?.[0] === `${color}R` &&
        !isChessSquareAttacked(st.board, baseRow, 3, opp) &&
        !isChessSquareAttacked(st.board, baseRow, 2, opp)
      ) {
        moves.push([baseRow, 2]);
      }
    }
  }

  return moves;
}

function simulateBoardMove(
  st: ChessBoardSnapshot,
  from: [number, number],
  to: [number, number]
): (string | null)[][] {
  const board = cloneBoard(st.board);
  const [fr, fc] = from;
  const [tr, tc] = to;
  const piece = board[fr][fc]!;
  const kind = piece[1];

  if (kind === 'P' && st.enPassant && tr === st.enPassant[0] && tc === st.enPassant[1] && !board[tr][tc]) {
    board[fr][tc] = null;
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
  return board;
}

export function computeExactLegalChessMoves(
  st: ChessBoardSnapshot,
  r: number,
  c: number
): Array<[number, number]> {
  const piece = st.board?.[r]?.[c];
  if (!piece || piece[0] !== st.turnColor) return [];
  const color = st.turnColor;
  return generatePseudoMovesClient(st, r, c).filter(([tr, tc]) => {
    const nextBoard = simulateBoardMove(st, [r, c], [tr, tc]);
    return !isChessKingInCheck(nextBoard, color);
  });
}
