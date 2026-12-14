import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyGameAction,
  createRoomGame,
  getLegalChessMoves,
  getLudoLegalTokenIndices,
  joinRoomGame,
  sanitizeGameForViewer,
  startRoomGame,
  type ChessState,
  type DiceState,
  type LudoState,
  type TarneebState,
} from '../../server/gameEngines';

const p1 = { uid: 'u1', displayName: 'طارق', avatarUrl: '', seat: 0 };
const p2 = { uid: 'u2', displayName: 'نورة', avatarUrl: '', seat: 1 };

test('Dice Race initializes, enforces turn order, rolls 2d6, and completes at target score', () => {
  let game = createRoomGame('g_dice', 'room_1', 'dice', p1);
  assert.equal(game.status, 'waiting');
  const joined = joinRoomGame(game, p2);
  assert.equal(joined.ok, true);
  game = joined.game!;

  const started = startRoomGame(game, 'u1');
  assert.equal(started.ok, true);
  game = started.game!;

  // Out-of-turn player is rejected
  const wrongTurn = applyGameAction(game, 'u2', { type: 'roll' });
  assert.equal(wrongTurn.ok, false);

  // Play turns until someone wins
  let guard = 0;
  while (game.status === 'playing' && guard < 80) {
    const res = applyGameAction(game, game.currentTurnUid, { type: 'roll' });
    assert.equal(res.ok, true);
    game = res.game!;
    const st = game.state as unknown as DiceState;
    assert.ok(st.lastRoll !== null);
    assert.ok(st.lastRoll![0] >= 1 && st.lastRoll![0] <= 6);
    assert.ok(st.lastRoll![1] >= 1 && st.lastRoll![1] <= 6);
    guard++;
  }
  assert.equal(game.status, 'finished');
  assert.ok(game.winnerUid === 'u1' || game.winnerUid === 'u2');
});

test('Chess enforces legal moves, blocks illegal moves, and detects Fool Mate checkmate', () => {
  let game = createRoomGame('g_chess', 'room_1', 'chess', p1);
  game = joinRoomGame(game, p2).game!;
  game = startRoomGame(game, 'u1').game!;

  // Illegal pawn move (jumping 3 squares)
  const illegal = applyGameAction(game, 'u1', {
    type: 'move',
    from: [6, 5],
    to: [3, 5],
  });
  assert.equal(illegal.ok, false);

  // Fool's mate sequence: 1. f3 e5 2. g4 Qh4#
  let res = applyGameAction(game, 'u1', { type: 'move', from: [6, 5], to: [5, 5] }); // f3
  assert.equal(res.ok, true);
  game = res.game!;

  res = applyGameAction(game, 'u2', { type: 'move', from: [1, 4], to: [3, 4] }); // e5
  assert.equal(res.ok, true);
  game = res.game!;

  res = applyGameAction(game, 'u1', { type: 'move', from: [6, 6], to: [4, 6] }); // g4
  assert.equal(res.ok, true);
  game = res.game!;

  const queenMoves = getLegalChessMoves(game.state as unknown as ChessState, 0, 3);
  assert.ok(queenMoves.some(([r, c]) => r === 4 && c === 7));

  res = applyGameAction(game, 'u2', { type: 'move', from: [0, 3], to: [4, 7] }); // Qh4#
  assert.equal(res.ok, true);
  game = res.game!;

  const finalState = game.state as unknown as ChessState;
  assert.equal(game.status, 'finished');
  assert.equal(finalState.outcome, 'checkmate');
  assert.equal(game.winnerUid, 'u2');
});

test('Ludo unlocks tokens only on 6, tracks captures on non-safe squares, and prevents invalid moves', () => {
  assert.deepEqual(getLudoLegalTokenIndices([-1, -1, -1, -1], 4), []);
  assert.deepEqual(getLudoLegalTokenIndices([-1, -1, -1, -1], 6), [0, 1, 2, 3]);
  assert.deepEqual(getLudoLegalTokenIndices([54, 57, -1, 10], 4), [3]);

  let game = createRoomGame('g_ludo', 'room_1', 'ludo', p1);
  game = joinRoomGame(game, p2).game!;
  game = startRoomGame(game, 'u1').game!;

  // Deterministic state injection to verify capture logic directly
  const customState: LudoState = {
    tokens: {
      u1: [12, -1, -1, -1], // u1 seat 0 + 12 = 12; roll 4 -> global 16 (not safe!)
      u2: [3, -1, -1, -1],  // u2 seat 1 offset 13 + 3 = global 16!
    },
    phase: 'await_move',
    diceValue: 4,
    consecutiveSixes: 0,
    lastEvent: '',
  };
  game = { ...game, state: customState as unknown as Record<string, unknown> };

  const captureMove = applyGameAction(game, 'u1', { type: 'move_token', tokenIndex: 0 });
  assert.equal(captureMove.ok, true);
  const afterState = captureMove.game!.state as unknown as LudoState;
  assert.equal(afterState.tokens.u1[0], 16);
  assert.equal(afterState.tokens.u2[0], -1); // Captured opponent token returned to base
  assert.equal(captureMove.game!.currentTurnUid, 'u1'); // Bonus turn on capture
});

test('Tarneeb deals hidden hands, validates bids, enforces suit following, and sanitizes opponent hands', () => {
  let game = createRoomGame('g_tarneeb', 'room_1', 'tarneeb', p1);
  game = joinRoomGame(game, p2).game!;
  game = startRoomGame(game, 'u1').game!;

  const u1View = sanitizeGameForViewer(game, 'u1').state as unknown as TarneebState;
  assert.equal(u1View.hands.u1.length, 13);
  assert.equal(u1View.hands.u2, undefined);

  // Bid 6 is rejected (min is 7)
  assert.equal(applyGameAction(game, 'u1', { type: 'bid', bid: 6 }).ok, false);

  // u1 bids 8, u2 passes -> choose_trump
  game = applyGameAction(game, 'u1', { type: 'bid', bid: 8 }).game!;
  game = applyGameAction(game, 'u2', { type: 'pass' }).game!;
  assert.equal((game.state as unknown as TarneebState).phase, 'choose_trump');
  assert.equal(game.currentTurnUid, 'u1');

  // u1 chooses spades trump
  game = applyGameAction(game, 'u1', { type: 'set_trump', suit: 'spades' }).game!;
  const playState = game.state as unknown as TarneebState;
  assert.equal(playState.phase, 'playing');
  assert.equal(playState.trumpSuit, 'spades');

  // u1 plays first card, u2 must follow suit if u2 has that suit
  const firstCard = playState.hands.u1[0];
  game = applyGameAction(game, 'u1', { type: 'play_card', cardId: firstCard.id }).game!;
  const u2Hand = (game.state as unknown as TarneebState).hands.u2;
  const matching = u2Hand.find((c) => c.suit === firstCard.suit);
  const nonMatching = u2Hand.find((c) => c.suit !== firstCard.suit);
  if (matching && nonMatching) {
    assert.equal(
      applyGameAction(game, 'u2', { type: 'play_card', cardId: nonMatching.id }).ok,
      false
    );
  }
});
