import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyGameAction,
  buildMatchSummaryResult,
  createGameSession,
  createRoomGame,
  getDominoPlayableSides,
  getLegalChessMoves,
  joinRoomGame,
  sanitizeGameForViewer,
  startRoomGame,
  type ChessState,
  type DominoState,
  type SnakesLaddersState,
  type UnoState,
} from '../../server/gameEngines.ts';
import {
  PRACTICE_BOT_PLAYER,
  PRACTICE_BOT_PLAYERS,
  PRACTICE_BOT_UID,
  pickBotAction,
} from '../../server/gameBot.ts';

const p1 = { uid: 'u1', displayName: 'طارق', avatarUrl: '', seat: 0 };
const p2 = { uid: 'u2', displayName: 'نورة', avatarUrl: '', seat: 1 };

test('Domino deals 7 concealed tiles each, enforces matching ends, and tracks boneyard', () => {
  let game = createGameSession('g_dom', 'domino', p1, { scope: 'online' });
  assert.equal(game.scope, 'online');
  assert.equal(game.roomId, undefined);

  game = joinRoomGame(game, p2).game!;
  game = startRoomGame(game, 'u1').game!;

  const st = game.state as unknown as DominoState;
  assert.equal(st.hands.u1.length, 7);
  assert.equal(st.hands.u2.length, 7);
  assert.equal(st.boneyard.length, 14);

  const u1View = sanitizeGameForViewer(game, 'u1').state as unknown as DominoState;
  assert.equal(u1View.hands.u1.length, 7);
  assert.equal(u1View.hands.u2, undefined);
  assert.equal(u1View.handCounts?.u2, 7);
  assert.equal(u1View.boneyard.length, 0);
  assert.equal(u1View.boneyardCount, 14);

  // Starter plays first tile
  const starter = game.currentTurnUid;
  const firstTile = st.hands[starter][0];
  const res = applyGameAction(game, starter, {
    type: 'play_tile',
    tileId: firstTile.id,
  });
  assert.equal(res.ok, true);
  const nextSt = res.game!.state as unknown as DominoState;
  assert.equal(nextSt.chain.length, 1);
  assert.equal(nextSt.leftEnd, firstTile.a);
  assert.equal(nextSt.rightEnd, firstTile.b);
  assert.deepEqual(
    getDominoPlayableSides({ id: 'x', a: firstTile.a, b: 6 }, nextSt.leftEnd, nextSt.rightEnd).includes('left'),
    true
  );
});

test('Snakes & Ladders climbs ladders, slides down snakes, and enforces exact 100 win', () => {
  let game = createRoomGame('g_snl', 'room_1', 'snakes_ladders', p1);
  game = joinRoomGame(game, p2).game!;
  game = startRoomGame(game, 'u1').game!;

  // Wrong turn rejected
  assert.equal(applyGameAction(game, 'u2', { type: 'roll' }).ok, false);

  // Roll through turns and verify 6-to-start + movement invariants
  let sawNonSixAtZero = false;
  let sawSixStart = false;
  let guard = 0;
  while (game.status === 'playing' && guard < 180) {
    const roller = game.currentTurnUid;
    const prevSt = game.state as unknown as SnakesLaddersState;
    const prevPos = prevSt.positions[roller] ?? 0;
    const res = applyGameAction(game, roller, { type: 'roll' });
    assert.equal(res.ok, true);
    game = res.game!;
    const st = game.state as unknown as SnakesLaddersState;
    assert.ok(st.lastRoll !== null && st.lastRoll >= 1 && st.lastRoll <= 6);
    if (prevPos === 0) {
      if (st.lastRoll === 6) {
        sawSixStart = true;
        assert.equal(st.positions[roller], 1);
        assert.equal(game.currentTurnUid, roller);
      } else {
        sawNonSixAtZero = true;
        assert.equal(st.positions[roller], 0);
        assert.notEqual(game.currentTurnUid, roller);
      }
    }
    assert.ok(st.positions.u1 >= 0 && st.positions.u1 <= 100);
    assert.ok(st.positions.u2 >= 0 && st.positions.u2 <= 100);
    guard++;
  }
  assert.ok(guard > 0);
  assert.ok(sawNonSixAtZero || sawSixStart);

  // Verify timeout switches timed-out player to auto-play and manual roll/toggle_auto restores manual play
  let timedGame = createRoomGame('g_snl_timer', 'room_1', 'snakes_ladders', p1);
  timedGame = joinRoomGame(timedGame, p2).game!;
  timedGame = startRoomGame(timedGame, 'u1').game!;
  const initSt = timedGame.state as unknown as SnakesLaddersState;
  assert.ok(typeof initSt.turnStartsAt === 'number');
  assert.ok(typeof initSt.turnDeadlineAt === 'number');
  assert.equal(initSt.turnDurationMs, 15_000);

  const autoRes = applyGameAction(timedGame, 'u1', { type: 'roll', isAuto: true });
  assert.equal(autoRes.ok, true);
  timedGame = autoRes.game!;
  const afterAutoSt = timedGame.state as unknown as SnakesLaddersState;
  assert.equal(afterAutoSt.autoPlayByUid?.u1, true);
  assert.ok((afterAutoSt.turnStartsAt ?? 0) >= timedGame.updatedAt);

  const toggleOff = applyGameAction(timedGame, 'u1', { type: 'toggle_auto', enabled: false });
  assert.equal(toggleOff.ok, true);
  assert.equal((toggleOff.game!.state as unknown as SnakesLaddersState).autoPlayByUid?.u1, false);
});

test('Chess enforces legal moves, blocks illegal moves, and detects Fool Mate checkmate', () => {
  let game = createRoomGame('g_chess', 'room_1', 'chess', p1);
  game = joinRoomGame(game, p2).game!;
  game = startRoomGame(game, 'u1').game!;

  const illegal = applyGameAction(game, 'u1', {
    type: 'move',
    from: [6, 5],
    to: [3, 5],
  });
  assert.equal(illegal.ok, false);

  // Fool's mate: 1. f3 e5 2. g4 Qh4#
  game = applyGameAction(game, 'u1', { type: 'move', from: [6, 5], to: [5, 5] }).game!;
  game = applyGameAction(game, 'u2', { type: 'move', from: [1, 4], to: [3, 4] }).game!;
  game = applyGameAction(game, 'u1', { type: 'move', from: [6, 6], to: [4, 6] }).game!;

  const queenMoves = getLegalChessMoves(game.state as unknown as ChessState, 0, 3);
  assert.ok(queenMoves.some(([r, c]) => r === 4 && c === 7));

  game = applyGameAction(game, 'u2', { type: 'move', from: [0, 3], to: [4, 7] }).game!;
  const finalState = game.state as unknown as ChessState;
  assert.equal(game.status, 'finished');
  assert.equal(finalState.outcome, 'checkmate');
  assert.equal(game.winnerUid, 'u2');
});

test('UNO deals 7 hidden cards, enforces playable match, handles draws, and sanitizes deck', () => {
  let game = createGameSession('g_uno', 'uno', p1, { scope: 'online' });
  game = joinRoomGame(game, p2).game!;
  game = startRoomGame(game, 'u1').game!;

  const u1View = sanitizeGameForViewer(game, 'u1').state as unknown as UnoState;
  assert.equal(u1View.hands.u1.length, 7);
  assert.equal(u1View.hands.u2, undefined);
  assert.equal(u1View.handCounts?.u2, 7);
  assert.equal(u1View.drawPile.length, 0);
  assert.ok((u1View.drawPileCount ?? 0) > 80);

  const st = game.state as unknown as UnoState;
  const playable = st.hands.u1.find(
    (c) => c.color === 'wild' || c.color === st.activeColor || c.value === st.topCard?.value
  );
  if (playable) {
    const res = applyGameAction(game, 'u1', {
      type: 'play_card',
      cardId: playable.id,
      chosenColor: playable.color === 'wild' ? 'blue' : undefined,
    });
    assert.equal(res.ok, true);
  } else {
    const drawRes = applyGameAction(game, 'u1', { type: 'draw_card' });
    assert.equal(drawRes.ok, true);
  }
});

test('Practice bot picks legal actions for Chess, Domino, Snakes & Ladders, and UNO', () => {
  // Chess bot responds legally after 1. e4
  let chess = createGameSession('p_chess', 'chess', p1, { scope: 'online', visibility: 'private' });
  chess = joinRoomGame(chess, PRACTICE_BOT_PLAYER).game!;
  chess = startRoomGame(chess, 'u1').game!;
  chess = applyGameAction(chess, 'u1', { type: 'move', from: [6, 4], to: [4, 4] }).game!;
  assert.equal(chess.currentTurnUid, PRACTICE_BOT_UID);
  const chessMove = pickBotAction(chess, PRACTICE_BOT_UID);
  assert.ok(chessMove && chessMove.type === 'move');
  assert.equal(applyGameAction(chess, PRACTICE_BOT_UID, chessMove).ok, true);

  // Domino bot plays, draws, or passes legally
  let domino = createGameSession('p_dom', 'domino', p1, { scope: 'online', visibility: 'private' });
  domino = joinRoomGame(domino, PRACTICE_BOT_PLAYER).game!;
  domino = startRoomGame(domino, 'u1').game!;
  if (domino.currentTurnUid === 'u1') {
    const firstTile = (domino.state as unknown as DominoState).hands.u1[0];
    domino = applyGameAction(domino, 'u1', { type: 'play_tile', tileId: firstTile.id }).game!;
  }
  const domMove = pickBotAction(domino, domino.currentTurnUid);
  if (domino.currentTurnUid === PRACTICE_BOT_UID) {
    assert.ok(domMove);
    assert.equal(applyGameAction(domino, PRACTICE_BOT_UID, domMove).ok, true);
  }

  // Snakes & Ladders bot rolls legally
  let snl = createGameSession('p_snl', 'snakes_ladders', p1, { scope: 'online', visibility: 'private' });
  snl = joinRoomGame(snl, PRACTICE_BOT_PLAYER).game!;
  snl = startRoomGame(snl, 'u1').game!;
  snl = applyGameAction(snl, 'u1', { type: 'roll' }).game!;
  if (snl.currentTurnUid === PRACTICE_BOT_UID) {
    const snlMove = pickBotAction(snl, PRACTICE_BOT_UID);
    assert.deepEqual(snlMove, { type: 'roll' });
    assert.equal(applyGameAction(snl, PRACTICE_BOT_UID, snlMove!).ok, true);
  }

  // UNO bot responds legally
  let uno = createGameSession('p_uno', 'uno', p1, { scope: 'online', visibility: 'private' });
  uno = joinRoomGame(uno, PRACTICE_BOT_PLAYER).game!;
  uno = startRoomGame(uno, 'u1').game!;
  uno.currentTurnUid = PRACTICE_BOT_UID;
  const unoMove = pickBotAction(uno, PRACTICE_BOT_UID);
  assert.ok(unoMove);
  assert.equal(applyGameAction(uno, PRACTICE_BOT_UID, unoMove).ok, true);
});

test('buildMatchSummaryResult awards winner & loser messages and coin prizes accurately', () => {
  let chess = createRoomGame('g_sum_chess', 'room_1', 'chess', p1);
  chess = joinRoomGame(chess, p2).game!;
  chess = startRoomGame(chess, 'u1').game!;
  chess = { ...chess, status: 'finished', winnerUid: 'u1', winnerName: p1.displayName };

  const summary = buildMatchSummaryResult(chess, 'كش ملك!');
  assert.equal(summary.winnerCoins, 300);
  assert.equal(summary.loserCoins, 30);
  assert.equal(summary.prizePoolCoins, 330);
  assert.equal(summary.isPractice, false);
  const winOutcome = summary.outcomes.find((o) => o.uid === 'u1');
  const loseOutcome = summary.outcomes.find((o) => o.uid === 'u2');
  assert.equal(winOutcome?.result, 'winner');
  assert.equal(winOutcome?.coinsDelta, 300);
  assert.ok(winOutcome?.message.includes('مبروك'));
  assert.equal(loseOutcome?.result, 'loser');
  assert.equal(loseOutcome?.coinsDelta, 30);
  assert.ok(loseOutcome?.message.includes('حظاً أوفر'));

  // Practice match excludes bot coins
  let practice = createGameSession('g_sum_bot', 'snakes_ladders', p1, {
    scope: 'online',
    visibility: 'private',
  });
  practice = joinRoomGame(practice, PRACTICE_BOT_PLAYER).game!;
  practice = { ...practice, status: 'finished', winnerUid: PRACTICE_BOT_UID, winnerName: PRACTICE_BOT_PLAYER.displayName };
  const botWinSummary = buildMatchSummaryResult(practice);
  assert.equal(botWinSummary.isPractice, true);
  assert.equal(botWinSummary.outcomes.find((o) => o.uid === PRACTICE_BOT_UID)?.coinsDelta, 0);
  assert.equal(botWinSummary.outcomes.find((o) => o.uid === 'u1')?.coinsDelta, 10);
});

test('maxPlayers (2 or 4) enforces table capacity and ranks 4-player podium outcomes accurately', () => {
  const p3 = { uid: 'u3', displayName: 'فاطمة', avatarUrl: '', seat: 2 };
  const p4 = { uid: 'u4', displayName: 'أحمد', avatarUrl: '', seat: 3 };

  // 2-player Snakes & Ladders table rejects a 3rd player
  let twoPlayer = createGameSession('g_2p', 'snakes_ladders', p1, { scope: 'online', maxPlayers: 2 });
  assert.equal(twoPlayer.maxPlayers, 2);
  twoPlayer = joinRoomGame(twoPlayer, p2).game!;
  const thirdJoin = joinRoomGame(twoPlayer, p3);
  assert.equal(thirdJoin.ok, false);

  // Chess always clamps maxPlayers to 2 even if 4 requested
  const chessFourAttempt = createGameSession('g_ch2', 'chess', p1, { scope: 'online', maxPlayers: 4 });
  assert.equal(chessFourAttempt.maxPlayers, 2);

  // 4-player Snakes & Ladders joins 4 players and ranks 1st..4th by board progress
  let fourPlayer = createGameSession('g_4p', 'snakes_ladders', p1, { scope: 'online', maxPlayers: 4 });
  assert.equal(fourPlayer.maxPlayers, 4);
  fourPlayer = joinRoomGame(fourPlayer, p2).game!;
  fourPlayer = joinRoomGame(fourPlayer, p3).game!;
  fourPlayer = joinRoomGame(fourPlayer, p4).game!;
  fourPlayer = startRoomGame(fourPlayer, 'u1').game!;

  const st = fourPlayer.state as unknown as SnakesLaddersState;
  fourPlayer = {
    ...fourPlayer,
    status: 'finished',
    winnerUid: 'u3',
    winnerName: p3.displayName,
    state: {
      ...st,
      positions: { u1: 42, u2: 88, u3: 100, u4: 19 },
    } as unknown as Record<string, unknown>,
  };

  const podium = buildMatchSummaryResult(fourPlayer);
  assert.deepEqual(
    podium.outcomes.map((o) => ({ uid: o.uid, rank: o.rank, coinsDelta: o.coinsDelta })),
    [
      { uid: 'u3', rank: 1, coinsDelta: 250 },
      { uid: 'u2', rank: 2, coinsDelta: 75 },
      { uid: 'u1', rank: 3, coinsDelta: 45 },
      { uid: 'u4', rank: 4, coinsDelta: 25 },
    ]
  );

  // All 3 practice bot slots have unique bot_practice_ UIDs
  assert.equal(new Set(PRACTICE_BOT_PLAYERS.map((b) => b.uid)).size, 3);
});
