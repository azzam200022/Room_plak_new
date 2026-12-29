import { randomInt } from 'node:crypto';
import type { RoomGamePlayer, RoomGameState } from '../src/types.ts';
import {
  getDominoPlayableSides,
  getLegalChessMoves,
  isUnoCardPlayable,
  type ChessPieceCode,
  type ChessState,
  type DominoState,
  type UnoColor,
  type UnoState,
} from './gameEngines.ts';
import { pickShadowThreadsBotAction } from '../games/shadow_threads/engine.ts';

export const PRACTICE_BOT_UID = 'bot_practice_1';

export const PRACTICE_BOT_PLAYER: RoomGamePlayer = {
  uid: PRACTICE_BOT_UID,
  displayName: 'منافس تجريبي 🤖',
  avatarUrl: '',
  seat: 1,
};

export const PRACTICE_BOT_PLAYERS: RoomGamePlayer[] = [
  PRACTICE_BOT_PLAYER,
  {
    uid: 'bot_practice_2',
    displayName: 'بوت التحدي 🎯',
    avatarUrl: '',
    seat: 2,
  },
  {
    uid: 'bot_practice_3',
    displayName: 'بوت المحترف 👑',
    avatarUrl: '',
    seat: 3,
  },
];

export function isPracticeBotUid(uid: string | undefined | null): boolean {
  return Boolean(uid && uid.startsWith('bot_practice_'));
}

const CHESS_PIECE_VALUE: Record<string, number> = {
  P: 100,
  N: 320,
  B: 330,
  R: 500,
  Q: 900,
  K: 20000,
};

function pickChessBotMove(st: ChessState): {
  type: 'move';
  from: [number, number];
  to: [number, number];
  promotion?: 'Q';
} | null {
  const candidates: Array<{
    from: [number, number];
    to: [number, number];
    promotion?: 'Q';
    score: number;
  }> = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = st.board[r]?.[c];
      if (!piece || piece[0] !== st.turnColor) continue;
      const moves = getLegalChessMoves(st, r, c);
      for (const [tr, tc] of moves) {
        let score = randomInt(0, 14);
        const target = st.board[tr]?.[tc] as ChessPieceCode | null;
        if (target) {
          score += CHESS_PIECE_VALUE[target[1]] ?? 100;
          score -= Math.floor((CHESS_PIECE_VALUE[piece[1]] ?? 100) * 0.15);
        }
        // Favor center control & piece development
        const centerDist = Math.abs(tr - 3.5) + Math.abs(tc - 3.5);
        score += Math.round((7 - centerDist) * 3.5);

        const isPromo =
          piece[1] === 'P' &&
          ((piece[0] === 'w' && tr === 0) || (piece[0] === 'b' && tr === 7));
        if (isPromo) score += 800;

        candidates.push({
          from: [r, c],
          to: [tr, tc],
          promotion: isPromo ? 'Q' : undefined,
          score,
        });
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  const bestScore = candidates[0].score;
  const topTier = candidates.filter((m) => m.score >= bestScore - 18);
  const chosen = topTier[randomInt(0, topTier.length)];
  return {
    type: 'move',
    from: chosen.from,
    to: chosen.to,
    ...(chosen.promotion ? { promotion: chosen.promotion } : {}),
  };
}

function pickDominoBotMove(st: DominoState, botUid: string): Record<string, unknown> {
  const hand = st.hands[botUid] ?? [];
  const playable: Array<{ tileId: string; side: 'left' | 'right'; weight: number }> = [];

  for (const tile of hand) {
    const sides = getDominoPlayableSides(tile, st.leftEnd, st.rightEnd);
    for (const side of sides) {
      const doubleBonus = tile.a === tile.b ? 6 : 0;
      playable.push({
        tileId: tile.id,
        side,
        weight: tile.a + tile.b + doubleBonus,
      });
    }
  }

  if (playable.length > 0) {
    playable.sort((a, b) => b.weight - a.weight);
    return {
      type: 'play_tile',
      tileId: playable[0].tileId,
      side: playable[0].side,
    };
  }

  if ((st.boneyard?.length ?? 0) > 0) {
    return { type: 'draw' };
  }
  return { type: 'pass' };
}

function pickBestUnoColor(hand: UnoState['hands'][string]): UnoColor {
  const counts: Record<UnoColor, number> = {
    red: 0,
    yellow: 0,
    green: 0,
    blue: 0,
  };
  for (const c of hand) {
    if (c.color !== 'wild') {
      counts[c.color]++;
    }
  }
  const ordered = (Object.entries(counts) as Array<[UnoColor, number]>).sort(
    (a, b) => b[1] - a[1]
  );
  return ordered[0][1] > 0 ? ordered[0][0] : (['red', 'blue', 'green', 'yellow'] as UnoColor[])[randomInt(0, 4)];
}

function pickUnoBotMove(st: UnoState, botUid: string): Record<string, unknown> {
  const hand = st.hands[botUid] ?? [];

  if (hand.length === 2 && !st.unoCalledBy[botUid]) {
    const hasPlayable = hand.some((c) => isUnoCardPlayable(c, st.topCard, st.activeColor));
    if (hasPlayable) {
      return { type: 'call_uno' };
    }
  }

  if (st.phase === 'drawn_playable' && st.drawnCardId) {
    const drawn = hand.find((c) => c.id === st.drawnCardId);
    if (drawn && isUnoCardPlayable(drawn, st.topCard, st.activeColor)) {
      return {
        type: 'play_card',
        cardId: drawn.id,
        ...(drawn.color === 'wild' ? { chosenColor: pickBestUnoColor(hand) } : {}),
      };
    }
    return { type: 'pass_turn' };
  }

  const playable = hand.filter((c) => isUnoCardPlayable(c, st.topCard, st.activeColor));
  if (playable.length > 0) {
    // Prefer colored action/number cards before wild cards
    playable.sort((a, b) => {
      const aWild = a.color === 'wild' ? 1 : 0;
      const bWild = b.color === 'wild' ? 1 : 0;
      if (aWild !== bWild) return aWild - bWild;
      const aImpact = a.value === 'draw2' || a.value === 'skip' || a.value === 'reverse' ? 1 : 0;
      const bImpact = b.value === 'draw2' || b.value === 'skip' || b.value === 'reverse' ? 1 : 0;
      return bImpact - aImpact;
    });
    const chosen = playable[0];
    return {
      type: 'play_card',
      cardId: chosen.id,
      ...(chosen.color === 'wild'
        ? { chosenColor: pickBestUnoColor(hand.filter((c) => c.id !== chosen.id)) }
        : {}),
    };
  }

  return { type: 'draw_card' };
}

export function pickBotAction(
  game: RoomGameState,
  botUid: string,
  options?: { allowAutoPlayHuman?: boolean }
): Record<string, unknown> | null {
  if (
    game.status !== 'playing' ||
    game.currentTurnUid !== botUid ||
    (!isPracticeBotUid(botUid) && !options?.allowAutoPlayHuman)
  ) {
    return null;
  }

  switch (game.gameType) {
    case 'chess':
      return pickChessBotMove(game.state as unknown as ChessState);
    case 'domino': {
      const dst = game.state as unknown as DominoState;
      if (dst.phase === 'round_summary') return null;
      return pickDominoBotMove(dst, botUid);
    }
    case 'snakes_ladders':
      return { type: 'roll' };
    case 'uno':
      return pickUnoBotMove(game.state as unknown as UnoState, botUid);
    case 'shadow_threads':
      return pickShadowThreadsBotAction(game, botUid);
  }
}
